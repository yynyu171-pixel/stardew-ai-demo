// =====================================================
// 長期記憶系統（規格與 Mod 的 C# 版本一致）
// Gemini 只提出「這句話可能值得記住」的候選，
// 要不要保存、重要程度、合併、淡化、淘汰、檢索，全部由這裡的程式決定
// =====================================================

const MEMORY_TYPES = { conversation: '對話', behavior: '行為', shared: '共同經歷' };
const TYPE_BASE = { conversation: 2, behavior: 3, shared: 3 };   // 類型的基礎分數
const MIN_IMPORTANCE = 3;        // 重要程度低於 3 不保存
const MAX_MEMORIES = 30;         // 最多保存 30 筆
const MAX_PROMPT_MEMORIES = 3;   // 每次最多只給 Gemini 3 筆
const RECALL_WORDS = ['記得', '之前', '上次', '以前', '還記', '聊過', '說過', '告訴過', '那時', 'remember', 'last time', 'before', 'told you'];

let memories = [];
let nextMemoryId = 1;

function resetMemories() {
  memories = [];
  nextMemoryId = 1;
}

// 從存檔讀回記憶：逐筆檢查，壞掉的資料直接略過，不讓整個讀檔失敗
function loadMemories(arr, savedNextId) {
  resetMemories();
  if (!Array.isArray(arr)) return;
  arr.forEach((m) => {
    if (!m || typeof m !== 'object') return;
    if (!MEMORY_TYPES[m.type]) return;
    if (typeof m.summary !== 'string' || m.summary.length < 2) return;
    const keywords = (Array.isArray(m.keywords) ? m.keywords : []).filter((k) => typeof k === 'string').slice(0, 6);
    if (!keywords.length) return;
    memories.push({
      id: Number.isFinite(m.id) ? m.id : nextMemoryId,
      type: m.type,
      summary: m.summary.slice(0, 160),
      keywords,
      emotion: NAME[m.emotion] ? m.emotion : 'none',
      importance: clamp(Math.round(Number(m.importance) || 3), 1, 5),
      day: Number.isFinite(m.day) ? m.day : 1,
      strength: clamp(Number.isFinite(m.strength) ? m.strength : 1, 0, 1),
      valid: true,
      milestone: typeof m.milestone === 'string' ? m.milestone : '',
      recallDay: Number.isFinite(m.recallDay) ? m.recallDay : 0,
      followedUp: m.followedUp === true
    });
  });
  const maxId = memories.reduce((a, m) => Math.max(a, m.id), 0);
  nextMemoryId = Math.max(Number.isFinite(savedNextId) ? savedNextId : 1, maxId + 1);
}

// 檢查 AI 給的記憶候選
function cleanCandidate(c) {
  if (!c || typeof c !== 'object') return null;
  if (!MEMORY_TYPES[c.type]) return null;
  const summary = typeof c.summary === 'string' ? c.summary.trim().slice(0, 160) : '';
  if (summary.length < 2) return null;
  const keywords = (Array.isArray(c.keywords) ? c.keywords : [])
    .filter((k) => typeof k === 'string').map((k) => k.trim()).filter((k) => k.length > 0).slice(0, 4);
  if (!keywords.length) return null;
  const sig = [1, 2, 3].includes(Number(c.significance)) ? Number(c.significance) : 2;
  return { type: c.type, summary, keywords, emotion: NAME[c.emotion] ? c.emotion : 'none', significance: sig };
}

function keywordOverlap(a, b) {
  const la = a.map((k) => k.toLowerCase());
  return b.filter((k) => la.some((x) => x === k.toLowerCase() || x.includes(k.toLowerCase()) || k.toLowerCase().includes(x))).length;
}

// 決定要不要保存。回傳 { action: 'saved' | 'merged' | 'skipped' | 'none', memory, importance }
function considerMemory(candidate, intensity, changes, today) {
  const c = cleanCandidate(candidate);
  if (!c) return { action: 'none' };

  // 重要程度由程式計算：類型基礎分 + AI 建議 + 強烈互動 + 情緒變化大
  const maxChange = (changes || []).reduce((a, x) => Math.max(a, Math.abs(x.d)), 0);
  const score = TYPE_BASE[c.type] + (c.significance - 1) + (intensity === 3 ? 1 : 0) + (maxChange >= 6 ? 1 : 0);
  const importance = clamp(score, 1, 5);
  if (importance < MIN_IMPORTANCE) return { action: 'skipped', importance, summary: c.summary };

  // 避免重複：同類型、關鍵字重疊過半就合併
  const dup = memories.find((m) =>
    m.valid && m.type === c.type &&
    keywordOverlap(m.keywords, c.keywords) >= Math.max(1, Math.ceil(Math.min(m.keywords.length, c.keywords.length) / 2)));
  if (dup) {
    dup.summary = c.summary;
    dup.importance = Math.max(dup.importance, importance);
    dup.day = today;
    dup.strength = 1;
    dup.emotion = c.emotion;
    c.keywords.forEach((k) => { if (dup.keywords.length < 6 && !dup.keywords.includes(k)) dup.keywords.push(k); });
    return { action: 'merged', memory: dup, importance: dup.importance };
  }

  const m = {
    id: nextMemoryId++, type: c.type, summary: c.summary, keywords: c.keywords,
    emotion: c.emotion, importance, day: today, strength: 1, valid: true,
    milestone: '', recallDay: 0, followedUp: false
  };
  memories.push(m);
  pruneMemories();
  return { action: 'saved', memory: m, importance };
}

// 超過上限時，移除最不重要、最舊的
function pruneMemories() {
  while (memories.length > MAX_MEMORIES) {
    let idx = 0;
    for (let i = 1; i < memories.length; i++) {
      const a = memories[i], b = memories[idx];
      if (a.importance < b.importance || (a.importance === b.importance && a.day < b.day)) idx = i;
    }
    memories.splice(idx, 1);
  }
}

// 每過一天：普通記憶淡化，重要共同經歷不容易消失，重要程度 5 永遠不會淡化
function fadeMemories() {
  const removed = [];
  memories.forEach((m) => {
    if (m.importance >= 5) return;
    let rate = m.importance === 4 ? 0.02 : 0.05;
    if (m.type === 'conversation') rate += 0.02;
    m.strength = Math.max(0, Math.round((m.strength - rate) * 100) / 100);
  });
  memories = memories.filter((m) => {
    if (m.strength < 0.2) { removed.push(m); return false; }
    return true;
  });
  return removed;
}

// 根據玩家這句話找出最相關的記憶（最多 3 筆），只回傳需要的欄位
function retrieveMemories(text, today) {
  const t = String(text || '').toLowerCase();
  const recall = RECALL_WORDS.some((w) => t.includes(w));
  const scored = [];
  memories.forEach((m) => {
    if (!m.valid) return;
    const hits = m.keywords.filter((k) => t.includes(k.toLowerCase())).length;
    let score = 0;
    if (hits > 0) score = hits * 3 + m.importance;
    else if (recall) score = m.importance * 0.5;
    if (score > 0) scored.push({ m, score: score * m.strength });
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, MAX_PROMPT_MEMORIES).map(({ m }) => ({
    id: m.id,
    summary: m.summary,
    daysAgo: Math.max(0, today - m.day),
    emotion: m.emotion
  }));
}

function removeMemory(id) {
  memories = memories.filter((m) => m.id !== id);
}

// 共同回憶（里程碑）：由程式依規則建立，不經過 Gemini，所以不會虛構。
// 同一個里程碑只會記一次。
function addMilestoneMemory(milestoneId, summary, importance, emotion, keywords, today) {
  if (memories.some((m) => m.milestone === milestoneId)) return null;
  const m = {
    id: nextMemoryId++, type: 'shared', summary, keywords, emotion, importance,
    day: today, strength: 1, valid: true, milestone: milestoneId, recallDay: 0, followedUp: false
  };
  memories.push(m);
  pruneMemories();
  return m;
}
