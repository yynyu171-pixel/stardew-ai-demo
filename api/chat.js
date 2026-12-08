// Vercel 後端函式：網址是 /api/chat
// 負責把玩家的對話送給 Gemini，並把「謝恩的回應」和「AI 對玩家話語的標籤」傳回網頁。
// 情緒數值由網頁端的程式計算，這裡只負責把目前的情緒摘要放進 prompt。
// API Key 只存在 Vercel 的環境變數，不會出現在網頁或 GitHub。

const { buildSystemPrompt, INTENTS } = require('./_shane.js');

// ===== 設定值（模型名稱放在環境變數，不寫死）=====
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const MAX_MESSAGES = 10;      // 最多帶入最近 10 則訊息當前文
const MAX_CHARS = 200;        // 每則訊息最多 200 字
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
      return { reply: obj.reply.trim(), playerIntent: intent, intensity };
    }
  } catch (e) { /* 往下走備用方案 */ }
  if (t && !t.startsWith('{')) {
    return { reply: t, playerIntent: 'neutral', intensity: 2 };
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

  // 必須從玩家的話開始，且最後一則必須是玩家的話
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'bad_request' });
  }

  const contents = messages.map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.text }],
  }));

  const payload = {
    systemInstruction: { parts: [{ text: buildSystemPrompt(body.moodSummary) }] },
    contents,
    generationConfig: {
      temperature: 0.9,
      maxOutputTokens: 1024,
      responseMimeType: 'application/json',
    },
  };

  // ----- 呼叫 Gemini -----
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!r.ok) {
      let detail = '';
      try { detail = (await r.text()).slice(0, 300); } catch (e) {}
      console.error('Gemini 回應錯誤', r.status, detail);
      if (r.status === 429) return res.status(429).json({ error: 'quota' });
      if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 404) {
        return res.status(502).json({ error: 'config' });
      }
      return res.status(502).json({ error: 'upstream' });
    }

    const data = await r.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p) => p.text).filter(Boolean).join('').trim();
    const parsed = parseModelText(text);

    if (!parsed) {
      return res.status(502).json({ error: 'empty' });
    }
    return res.status(200).json(parsed);
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return res.status(504).json({ error: 'timeout' });
    }
    console.error('呼叫 Gemini 失敗', err && err.message);
    return res.status(502).json({ error: 'network' });
  } finally {
    clearTimeout(timer);
  }
};
