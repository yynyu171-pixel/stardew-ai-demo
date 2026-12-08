// Vercel 後端函式：網址是 /api/chat
// 負責把玩家的對話、目前情緒摘要、關係階段、相關記憶（或主動互動主題）送給 Gemini，
// 並把「謝恩的回應」「AI 對玩家話語的標籤」「是否有值得記住的內容」傳回網頁。
// 情緒、關係數值與記憶的保存、淘汰、檢索，全部由網頁端的程式決定，AI 不能修改。
// API Key 只存在 Vercel 的環境變數，不會出現在網頁或 GitHub。

const { buildSystemPrompt, cleanInitiative, INTENTS, MEMORY_TYPES, EMOTION_NAMES } = require('./_shane.js');

// ===== 設定值（模型名稱放在環境變數，不寫死）=====
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const MAX_MESSAGES = 10;      // 最多帶入最近 10 則訊息當前文
const MAX_CHARS = 400;        // 每則訊息最多 200 字
const TIMEOUT_MS = 20000;     // 20 秒逾時
const MAX_PER_MINUTE = 8;     // 同一個來源每分鐘最多 8 次（簡易保護）

const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  return list.length > MAX_PER_MINUTE;
}

// 檢查 Gemini 給的記憶候選，不合格就丟掉（回傳 null）
function cleanMemory(m) {
  if (!m || typeof m !== 'object') return null;
  if (!MEMORY_TYPES.includes(m.type)) return null;
  const summary = typeof m.summary === 'string' ? m.summary.replace(/[\r\n]+/g, ' ').trim().slice(0, 160) : '';
  if (summary.length < 2) return null;
  const keywords = (Array.isArray(m.keywords) ? m.keywords : [])
    .filter((k) => typeof k === 'string')
    .map((k) => k.trim().slice(0, 24))
    .filter((k) => k.length > 0)
    .slice(0, 4);
  if (!keywords.length) return null;
  const emotion = (EMOTION_NAMES[m.emotion] ? m.emotion : 'none');
  let significance = Number(m.significance);
  if (![1, 2, 3].includes(significance)) significance = 2;
  return { type: m.type, summary, keywords, emotion, significance };
}

// 解析 Gemini 回傳的 JSON；失敗時退回「純文字回應＋普通標籤」，不讓對話中斷
function parseModelText(text) {
  let t = String(text || '').trim();
  t = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    const obj = JSON.parse(t);
    if (obj && typeof obj.reply === 'string' && obj.reply.trim()) {
      const intent = INTENTS.includes(obj.playerIntent) ? obj.playerIntent : 'neutral';
      let intensity = Number(obj.intensity);
      if (![1, 2, 3].includes(intensity)) intensity = 2;
      return { reply: obj.reply.trim(), playerIntent: intent, intensity, memory: cleanMemory(obj.memory) };
    }
  } catch (e) { /* 往下走備用方案 */ }
  if (t && !t.startsWith('{')) {
    return { reply: t, playerIntent: 'neutral', intensity: 2, memory: null };
  }
  return null;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('GEMINI_API_KEY 尚未設定');
    return res.status(500).json({ error: 'config' });
  }

  const ip = (req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  if (tooMany(ip)) {
    return res.status(429).json({ error: 'toofast' });
  }

  // ----- 檢查並整理玩家送來的對話 -----
  const body = req.body || {};
  const raw = Array.isArray(body.messages) ? body.messages : [];
  let messages = raw
    .filter((m) => m && typeof m.text === 'string' && (m.role === 'user' || m.role === 'npc'))
    .map((m) => ({ role: m.role, text: m.text.trim().slice(0, MAX_CHARS) }))
    .filter((m) => m.text.length > 0)
    .slice(-MAX_MESSAGES);

  // 主動互動：謝恩先開口，玩家還沒說話
  const initiative = cleanInitiative(body.initiative);
  const OPENING_USER_TURN = '（玩家走近了你。）';

  // 對話必須從玩家的話開始：若開頭是謝恩的話（主動互動的開場白），補上一句玩家走近的描述
  if (messages.length && messages[0].role === 'npc') {
    messages.unshift({ role: 'user', text: OPENING_USER_TURN });
  }
  if (!messages.length && initiative) {
    messages = [{ role: 'user', text: OPENING_USER_TURN }];
  }
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'bad_request' });
  }

  const contents = messages.map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.text }],
  }));

  const payload = {
    systemInstruction: { parts: [{ text: buildSystemPrompt(body.moodSummary, body.memories, body.relationship, initiative) +
      (body.lang === 'en' ? '\n\n[LANGUAGE OVERRIDE] This replaces the Chinese language rules above: write reply, memory.summary (under 20 words) and memory.keywords in natural English. Stay in character as Shane.' : '') }] },
    contents,
    generationConfig: {
      temperature: 0.9,
      maxOutputTokens: 1024,
      responseMimeType: 'application/json',
    },
  };

  // ----- 呼叫 Gemini -----
  
  // ----- 呼叫 Gemini：加入 503 自動重試 -----
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  const startedAt = Date.now();

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;

    let r = null;

    // 最多呼叫 3 次（第一次 + 2 次重試）
    for (let attempt = 0; attempt < 3; attempt++) {

      console.log(`[CHAT] Gemini attempt ${attempt + 1}/3`);

      r = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      console.log(
        '[CHAT] Gemini status:',
        r.status,
        'Elapsed:',
        Date.now() - startedAt,
        'ms'
      );

      // 503：服務暫時過載，稍後重試
      if (r.status === 503 && attempt < 2) {

        const retryAfter = Number(r.headers.get('Retry-After'));

        const delay = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 5000)
          : 800 * Math.pow(2, attempt);

        console.log(`[CHAT] Gemini 503, retry in ${delay}ms`);

        await new Promise((resolve, reject) => {
          const onAbort = () => {
            clearTimeout(waitTimer);
            reject(new Error('Retry aborted'));
          };

          const waitTimer = setTimeout(() => {
            controller.signal.removeEventListener('abort', onAbort);
            resolve();
          }, delay);

          controller.signal.addEventListener('abort', onAbort, { once: true });

          if (controller.signal.aborted) onAbort();
        });

        continue;
      }

      break;
    }

    if (!r.ok) {
      let detail = '';

      try {
        detail = (await r.text()).slice(0, 1000);
      } catch (e) {}

      console.error('[CHAT] Gemini error:', r.status, detail);

      if (r.status === 429) {
        return res.status(429).json({ error: 'quota' });
      }

      if (r.status === 503) {
        return res.status(503).json({ error: 'unavailable' });
      }

      if ([400, 401, 403, 404].includes(r.status)) {
        return res.status(502).json({ error: 'config' });
      }

      return res.status(502).json({ error: 'upstream' });
    }

    const data = await r.json();

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map(p => p.text).filter(Boolean).join('').trim();

    const parsed = parseModelText(text);

    if (!parsed) {
      return res.status(502).json({ error: 'empty' });
    }

    console.log(
      '[CHAT] Success:',
      Date.now() - startedAt,
      'ms'
    );

    return res.status(200).json(parsed);

  } catch (err) {

    console.error('[CHAT] Request failed:', {
      name: err?.name,
      message: err?.message,
      elapsed: Date.now() - startedAt
    });

    if (err?.name === 'AbortError' || controller.signal.aborted) {
      return res.status(504).json({ error: 'timeout' });
    }

    return res.status(502).json({ error: 'network' });

  } finally {
    clearTimeout(timer);
  }
 {
    clearTimeout(timer);
  }
};
