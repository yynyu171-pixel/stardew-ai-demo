// =====================================================
// 情緒系統（規格與 Mod 的 C# 版本一致）
// AI 只負責標籤，數值怎麼變由這裡的程式決定
// =====================================================

// [代碼, 中文名, 基準值]
const EMOTIONS = [
  ['happy', '開心', 15],
  ['sad', '難過', 15],
  ['angry', '生氣', 5],
  ['disappointed', '失望', 10],
  ['relaxed', '放鬆', 20],
  ['lonely', '孤獨', 40],
  ['comfortable', '安心', 10]
];
const NAME = {};
// 目前角色的基準值（每位角色不同，切換角色時由 setBaseline 換掉）
const BASE = {};
EMOTIONS.forEach(([k, n, b]) => { NAME[k] = n; BASE[k] = b; });

function setBaseline(base) { EMOTIONS.forEach(([k]) => { BASE[k] = base[k]; }); }
function makeMood(base) { const m = {}; EMOTIONS.forEach(([k]) => { m[k] = base[k]; }); return m; }

const DELTAS = {
  care:          { lonely: -6, comfortable: 6, happy: 3, sad: -2 },
  companionship: { lonely: -8, comfortable: 5, relaxed: 3 },
  hurtful:       { angry: 6, disappointed: 6, sad: 3, comfortable: -5, happy: -3 },
  dismissive:    { disappointed: 4, lonely: 4, sad: 2, comfortable: -2 },
  apology:       { angry: -3, disappointed: -3, comfortable: 2 }
};
const INTENT_NAME = { care: '關心', companionship: '陪伴', hurtful: '傷人', dismissive: '冷淡', apology: '道歉', joking: '玩笑', neutral: '普通' };
const INTENSITY_NAME = { 1: '輕微', 2: '一般', 3: '強烈' };
const INTENSITY_MULT = { 1: 0.5, 2: 1, 3: 1.5 };
const REPEAT_FACTOR = [1, 0.7, 0.5];   // 連續同類互動，效果遞減
const MAX_STEP = 10;                   // 單次變動上限
const HOUR_RECOVER = 0.03;             // 每過一個遊戲小時，往基準值回 3%
const DAY_RECOVER = 0.3;               // 每過一天，往基準值回 30%

let mood = {};
let repeat = { intent: null, count: 0 };

function round1(x) { return Math.round(x * 10) / 10; }
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

function resetMood() {
  EMOTIONS.forEach(([k]) => { mood[k] = BASE[k]; });
  repeat = { intent: null, count: 0 };
}

// 從存檔讀回情緒（不合格的值就用基準值）
function loadMood(saved) {
  resetMood();
  if (saved && typeof saved === 'object') {
    EMOTIONS.forEach(([k]) => {
      if (typeof saved[k] === 'number' && isFinite(saved[k])) mood[k] = clamp(saved[k], 0, 100);
    });
  }
}

// 套用 AI 給的標籤，回傳實際變動的清單
function applyIntent(intent, intensity) {
  const table = DELTAS[intent];
  if (!table) {                         // 玩笑、普通：不改任何數值
    repeat = { intent: null, count: 0 };
    return [];
  }
  repeat = (repeat.intent === intent) ? { intent, count: repeat.count + 1 } : { intent, count: 0 };
  const rf = REPEAT_FACTOR[Math.min(repeat.count, REPEAT_FACTOR.length - 1)];
  const mult = INTENSITY_MULT[intensity] || 1;
  const changes = [];
  Object.keys(table).forEach((k) => {
    const d = clamp(round1(table[k] * mult * rf), -MAX_STEP, MAX_STEP);
    const before = mood[k];
    mood[k] = clamp(round1(before + d), 0, 100);
    const real = round1(mood[k] - before);
    if (real !== 0) changes.push({ k, d: real });
  });
  return changes;
}

// 時間流逝：每項情緒往基準值回復 fraction
function recoverMood(fraction) {
  EMOTIONS.forEach(([k]) => { mood[k] = round1(mood[k] + (BASE[k] - mood[k]) * fraction); });
}

// 找出目前最明顯的情緒（比基準值高出的幅度，至少 8 才算）
function dominantList() {
  return EMOTIONS
    .map(([k]) => ({ k, excess: mood[k] - BASE[k] }))
    .filter((x) => x.excess >= 8)
    .sort((a, b) => b.excess - a.excess)
    .slice(0, 2)
    .map((x) => ({ emotion: x.k, level: x.excess > 40 ? 'strong' : x.excess > 20 ? 'clear' : 'light', excess: x.excess }));
}

// 傳給後端的摘要（只有情緒代碼和等級，沒有任意文字，也沒有數值）
function moodSummary() {
  return dominantList().map(({ emotion, level }) => ({ emotion, level }));
}
