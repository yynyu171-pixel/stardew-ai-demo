// =====================================================
// 主程式：存檔、時鐘、對話、畫面更新
// =====================================================

const MAX_USER_TURNS = 12;
const REQUEST_TIMEOUT = 25000;
const SAVE_KEY = 'shane_save_v2_slot';
const SLOT_KEY = 'shane_current_slot';
const START_MINUTES = 6 * 60;       // 每天早上 6:00 開始
const END_MINUTES = 24 * 60;        // 午夜自動睡覺
const REAL_SECONDS_PER_TICK = 7;    // 現實 7 秒 = 遊戲內 10 分鐘（像原作一樣）

// 介面文字（與 Mod 共用同樣的句子）
const TEXT = {
  thinking: '謝恩正在思考……',
  failed: '目前無法取得回應',
  timeout: '回應逾時，請重新連線。',
  quota: 'AI 額度可能暫時用完了，請稍後再試。',
  toofast: '傳送太頻繁了，請稍等一下再試。',
  config: '伺服器設定有問題，請通知開發者。',
  limit: '本次對話已達上限，請關閉對話後重新開啟。',
  opening: '（謝恩抬頭看了你一眼。）'
};

// ----- 存檔狀態 -----
let slot = 1;
let S = { day: 1, minutes: START_MINUTES };
let clockAccum = 0;

// ----- 對話狀態 -----
let history = [];
let busy = false;
let lastFailed = false;
let dialogOpen = false;
const keys = new Set();

const $ = (id) => document.getElementById(id);
const $log = $('log'), $input = $('input'), $send = $('send'), $status = $('status'),
      $retry = $('retry'), $why = $('why'), $dialog = $('dialog'), $toast = $('toast');

// =====================================================
// 一、日期與時間（假日期）
// =====================================================
const SEASONS = ['春', '夏', '秋', '冬'];
const WEEKDAYS = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'];
const pad = (n) => String(n).padStart(2, '0');

function dateParts(day) {
  return {
    season: SEASONS[Math.floor((day - 1) / 28) % 4],
    dom: ((day - 1) % 28) + 1,
    weekday: WEEKDAYS[(day - 1) % 7]
  };
}
function timeText(m) {
  const h = Math.floor(m / 60), mm = m % 60;
  const period = h < 12 ? '上午' : '下午';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${period} ${h12}:${pad(mm)}`;
}
function renderHud() {
  const d = dateParts(S.day);
  $('hudWeekday').textContent = `${d.weekday} ${d.dom} 日`;
  $('hudSeason').textContent = `${d.season}季 · 第 ${S.day} 天`;
  $('hudTime').textContent = timeText(S.minutes);
}

let toastTimer = null;
function showToast(text) {
  $toast.textContent = text;
  $toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.add('hidden'), 3500);
}

// 新的一天：情緒恢復 30%、記憶淡化、日期加一
function newDay(reasonText) {
  recoverMood(DAY_RECOVER);
  repeat = { intent: null, count: 0 };
  const lost = fadeMemories();
  S.day += 1;
  S.minutes = START_MINUTES;
  let msg = `${reasonText}現在是 ${dateParts(S.day).season}季 ${dateParts(S.day).dom} 日。`;
  if (lost.length) msg += `謝恩淡忘了 ${lost.length} 件小事。`;
  showToast(msg);
  $why.textContent = '新的一天開始了：各項情緒往平常的基準值回復了 30%，普通的記憶也變得比較模糊。';
  saveState();
  renderAll();
}

// 遊戲內時間前進（對話中暫停）
function tickClock(dt) {
  clockAccum += dt;
  while (clockAccum >= REAL_SECONDS_PER_TICK) {
    clockAccum -= REAL_SECONDS_PER_TICK;
    S.minutes += 10;
    if (S.minutes % 60 === 0) {
      recoverMood(HOUR_RECOVER);         // 每個整點，情緒往基準值回 3%
    }
    if (S.minutes >= END_MINUTES) {
      newDay('夜深了，你睡著了。');
      return;
    }
    renderHud();
    if (S.minutes % 60 === 0) { saveState(); renderMood(); }
  }
}

// =====================================================
// 二、存檔與讀檔（每個存檔欄位各自獨立）
// =====================================================
function saveState() {
  try {
    localStorage.setItem(SAVE_KEY + slot, JSON.stringify({
      v: 2, day: S.day, minutes: S.minutes, mood, memories, nextId: nextMemoryId
    }));
    localStorage.setItem(SLOT_KEY, String(slot));
  } catch (e) { /* 存不了就算了，不影響遊玩 */ }
}

function loadSlot(n) {
  slot = n;
  S = { day: 1, minutes: START_MINUTES };
  clockAccum = 0;
  resetMood();
  resetMemories();
  try {
    const raw = localStorage.getItem(SAVE_KEY + n);
    if (raw) {
      const d = JSON.parse(raw);                 // 壞掉的 JSON 會跳到 catch，改用預設值
      if (Number.isFinite(d.day) && d.day >= 1) S.day = Math.floor(d.day);
      if (Number.isFinite(d.minutes) && d.minutes >= START_MINUTES && d.minutes < END_MINUTES) S.minutes = d.minutes;
      loadMood(d.mood);
      loadMemories(d.memories, d.nextId);
    }
  } catch (e) {
    resetMood(); resetMemories();
    S = { day: 1, minutes: START_MINUTES };
    showToast('這個存檔讀取失敗，已使用全新的存檔。');
  }
}

function resetCurrentSlot() {
  S = { day: 1, minutes: START_MINUTES };
  clockAccum = 0;
  resetMood();
  resetMemories();
  saveState();
  $why.textContent = `存檔 ${slot} 已重設。`;
  renderAll();
}

// =====================================================
// 三、畫面更新
// =====================================================
function renderMood() {
  const box = $('mood');
  box.innerHTML = '';
  EMOTIONS.forEach(([k, n, b]) => {
    const label = document.createElement('div'); label.textContent = n;
    const bar = document.createElement('div'); bar.className = 'bar';
    const fill = document.createElement('div'); fill.className = 'fill'; fill.style.width = mood[k] + '%';
    const base = document.createElement('div'); base.className = 'base'; base.style.left = b + '%';
    bar.appendChild(fill); bar.appendChild(base);
    const val = document.createElement('div'); val.className = 'val'; val.textContent = Math.round(mood[k]);
    box.appendChild(label); box.appendChild(bar); box.appendChild(val);
  });
  const expr = currentExpression();
  $('moodLabel').textContent = '目前心情：' + EXPR_LABEL[expr];
  if (!busy) drawAvatar(expr);
}

function renderMemories() {
  const box = $('memories');
  box.innerHTML = '';
  $('memCount').textContent = `${memories.length} / ${MAX_MEMORIES}`;
  if (!memories.length) {
    const p = document.createElement('div');
    p.className = 'empty';
    p.textContent = '謝恩還沒有記住任何事。試著告訴他你的近況或煩惱。';
    box.appendChild(p);
    return;
  }
  const sorted = memories.slice().sort((a, b) => b.importance - a.importance || b.day - a.day);
  sorted.forEach((m) => {
    const item = document.createElement('div'); item.className = 'mem';
    const top = document.createElement('div'); top.className = 'memtop';
    const tag = document.createElement('span'); tag.className = 'tag';
    tag.textContent = MEMORY_TYPES[m.type];
    const stars = document.createElement('span'); stars.className = 'stars';
    stars.textContent = '★'.repeat(m.importance) + '☆'.repeat(5 - m.importance);
    const del = document.createElement('button'); del.className = 'del'; del.textContent = '刪除';
    del.addEventListener('click', () => { removeMemory(m.id); saveState(); renderMemories(); });
    top.appendChild(tag); top.appendChild(stars); top.appendChild(del);
    const text = document.createElement('div'); text.className = 'memtext'; text.textContent = m.summary;
    const meta = document.createElement('div'); meta.className = 'memmeta';
    const emo = NAME[m.emotion] ? `當時感受：${NAME[m.emotion]}　` : '';
    meta.textContent = `${emo}第 ${m.day} 天　清晰度 ${Math.round(m.strength * 100)}%`;
    item.appendChild(top); item.appendChild(text); item.appendChild(meta);
    box.appendChild(item);
  });
}

function renderAll() {
  renderHud();
  renderMood();
  renderMemories();
}

function addBubble(role, text) {
  const row = document.createElement('div');
  row.className = 'msg ' + role;
  const b = document.createElement('div');
  b.className = 'bubble';
  b.textContent = text;
  row.appendChild(b);
  $log.appendChild(row);
  $log.scrollTop = $log.scrollHeight;
}

function setStatus(text, isErr) {
  $status.textContent = text || '';
  $status.className = isErr ? 'err' : '';
}

function setBusy(v) {
  busy = v;
  $send.disabled = v;
  $input.disabled = v;
  drawAvatar(v ? 'thinking' : currentExpression());
  if (!v && dialogOpen) $input.focus();
}

// 說明這一輪發生了什麼（HAII：讓使用者看得到 AI 與程式各做了什麼）
function explain(intent, intensity, changes, mem) {
  let s = `AI 對你這句話的判斷：${INTENT_NAME[intent]}（${INTENSITY_NAME[intensity]}）。`;
  s += changes.length
    ? '程式依規則調整情緒：' + changes.map((c) => `${NAME[c.k]} ${c.d > 0 ? '+' : ''}${c.d}`).join('、') + '。'
    : '依規則，這類互動不會改變情緒數值。';
  if (mem.action === 'saved') s += `\n記憶：新增（重要度 ${mem.importance}）「${mem.memory.summary}」`;
  else if (mem.action === 'merged') s += `\n記憶：與舊記憶合併並更新（重要度 ${mem.importance}）「${mem.memory.summary}」`;
  else if (mem.action === 'skipped') s += `\n記憶：AI 提出候選，但程式判斷重要度只有 ${mem.importance}，不值得保存。`;
  else s += '\n記憶：這句話沒有需要記住的內容。';
  $why.textContent = s;
}

// =====================================================
// 四、對話
// =====================================================
function userTurns() { return history.filter((m) => m.role === 'user').length; }

async function requestReply() {
  setBusy(true);
  lastFailed = false;
  $retry.classList.add('hidden');
  setStatus(TEXT.thinking, false);

  const lastUserText = history[history.length - 1].text;
  const related = retrieveMemories(lastUserText, S.day);   // 程式先挑出最相關的最多 3 筆

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT);
  try {
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history, moodSummary: moodSummary(), memories: related }),
      signal: ctrl.signal
    });
    let data = {};
    try { data = await r.json(); } catch (e) {}
    if (r.ok && data.reply) {
      history.push({ role: 'npc', text: data.reply });
      addBubble('npc', data.reply);
      setStatus('', false);
      const intent = INTENT_NAME[data.playerIntent] ? data.playerIntent : 'neutral';
      const intensity = [1, 2, 3].includes(data.intensity) ? data.intensity : 2;
      const changes = applyIntent(intent, intensity);
      const mem = considerMemory(data.memory, intensity, changes, S.day);
      saveState();
      explain(intent, intensity, changes, mem);
      renderMemories();
    } else {
      fail(data.error);
    }
  } catch (e) {
    fail(e && e.name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
    setBusy(false);
    renderMood();
  }
}

function fail(code) {
  lastFailed = true;
  setStatus(TEXT[code] || TEXT.failed, true);
  $retry.classList.remove('hidden');
}

function send() {
  if (busy || !dialogOpen) return;
  const text = $input.value.trim();
  if (!text) return;
  if (userTurns() >= MAX_USER_TURNS) { setStatus(TEXT.limit, true); return; }
  $input.value = '';
  history.push({ role: 'user', text });
  addBubble('user', text);
  requestReply();
}

function openDialog() {
  if (dialogOpen) return;
  dialogOpen = true;
  keys.clear();
  history = [];
  $log.innerHTML = '';
  addBubble('sys', TEXT.opening);
  setStatus('', false);
  $retry.classList.add('hidden');
  $dialog.classList.remove('hidden');
  setBusy(false);
  $input.focus();
}

function closeDialog() {
  if (!dialogOpen) return;
  dialogOpen = false;
  history = [];                       // 關閉就清除短期對話紀錄（長期記憶與情緒會保留）
  $dialog.classList.add('hidden');
  drawAvatar(currentExpression());
}

// =====================================================
// 五、事件與主迴圈
// =====================================================
$send.addEventListener('click', send);
$input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); }
});
$retry.addEventListener('click', () => {
  if (!busy && lastFailed && history.length && history[history.length - 1].role === 'user') requestReply();
});
$('closeDialog').addEventListener('click', closeDialog);
$('talkBtn').addEventListener('click', () => { if (World.nearShane()) openDialog(); });
$('sleep').addEventListener('click', () => {
  if (dialogOpen) closeDialog();
  newDay('你上床睡覺了。');
});
$('resetSlot').addEventListener('click', () => {
  if (confirm(`確定要重設存檔 ${slot} 嗎？謝恩的情緒與記憶都會清除。`)) resetCurrentSlot();
});
$('slot').addEventListener('change', (e) => {
  if (dialogOpen) closeDialog();
  saveState();
  loadSlot(parseInt(e.target.value, 10));
  saveState();
  renderAll();
  $why.textContent = `已切換到存檔 ${slot}。每個存檔的情緒與記憶互相獨立。`;
  e.target.blur();
});

const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
window.addEventListener('keydown', (e) => {
  if (dialogOpen) {
    if (e.key === 'Escape') closeDialog();
    return;
  }
  if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
  if (MOVE_KEYS.includes(e.code)) { keys.add(e.code); e.preventDefault(); }
  if (e.code === 'KeyE' && World.nearShane()) { e.preventDefault(); openDialog(); }
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); });
window.addEventListener('blur', () => keys.clear());
window.addEventListener('beforeunload', saveState);
document.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') e.target.blur(); });

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!dialogOpen) {
    tickClock(dt);
    World.update(dt, keys);
  }
  World.draw(dialogOpen);
  $('talkBtn').disabled = dialogOpen || !World.nearShane();
  requestAnimationFrame(frame);
}

// ----- 啟動 -----
(function start() {
  let initial = 1;
  try { initial = parseInt(localStorage.getItem(SLOT_KEY), 10) || 1; } catch (e) {}
  if (![1, 2, 3].includes(initial)) initial = 1;
  $('slot').value = String(initial);
  loadSlot(initial);
  renderAll();
  requestAnimationFrame(frame);
})();
