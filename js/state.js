// =====================================================
// 角色狀態管理：每位角色各自有情緒、記憶、關係與基準值。
// 情緒／記憶／關係模組仍然讀寫同一組全域變數（mood、memories、R…），
// 這裡負責在切換角色時把「目前這位」的資料存回去、把另一位的資料換進來。
// =====================================================
const NPC_STATES = {};
let activeNpc = null;      // 目前在看、正在互動的角色 id

function freshState(def) {
  return {
    mood: makeMood(def.base),
    repeat: { intent: null, count: 0 },
    memories: [],
    nextId: 1,
    rel: newRel()
  };
}

// 把目前全域變數的內容寫回這位角色的狀態
function captureActive() {
  if (!activeNpc) return;
  const s = NPC_STATES[activeNpc];
  s.mood = mood;
  s.repeat = repeat;
  s.memories = memories;
  s.nextId = nextMemoryId;
  s.rel = R;
}

// 切換到另一位角色（會先存好目前這位）
function activate(id) {
  if (!NPC_BY_ID[id] || id === activeNpc) return;
  captureActive();
  const def = NPC_BY_ID[id];
  const s = NPC_STATES[id];
  activeNpc = id;
  setBaseline(def.base);
  mood = s.mood;
  repeat = s.repeat;
  memories = s.memories;
  nextMemoryId = s.nextId;
  R = s.rel;
  setPortraitLook(def.look);
  lastExpr = null;
}

function resetAllStates(focusId) {
  activeNpc = null;
  NPC_LIST.forEach((d) => { NPC_STATES[d.id] = freshState(d); });
  activate(focusId || NPC_LIST[0].id);
}

// 依序處理每一位角色（例如每日結算），結束後回到原本在看的角色
function forEachNpc(fn) {
  const focus = activeNpc;
  NPC_LIST.forEach((d) => { activate(d.id); fn(d); });
  activate(focus || NPC_LIST[0].id);
}

function activeDef() { return NPC_BY_ID[activeNpc] || NPC_LIST[0]; }

// 這位角色是否在等待主動開口（頭上的「！」）
function pendingOf(id) {
  if (id === activeNpc) return R.pending;
  const s = NPC_STATES[id];
  return s && s.rel ? s.rel.pending : null;
}
