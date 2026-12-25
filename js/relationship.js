// =====================================================
// 關係與信任系統、共同回憶、關係修復、主動互動條件
// （規格與 Mod 的 C# 版本一致）
// Gemini 只負責標籤，所有數值、階段、冷卻都由這裡的程式決定
// =====================================================

// ----- 關係階段（升階需要多項條件同時成立，不是只看聊天次數）-----
const REL_STAGES = [
  { id: 'stranger',     name: '陌生', req: null },
  { id: 'acquaintance', name: '認識', req: { familiarity: 15, talkDays: 2 } },
  { id: 'familiar',     name: '熟悉', req: { familiarity: 35, trust: 20, talkDays: 3 } },
  { id: 'trusted',      name: '信任', req: { familiarity: 50, trust: 45, resentmentMax: 30, positives: 2, talkDays: 5 } },
  { id: 'close',        name: '親近', req: { familiarity: 65, trust: 65, resentmentMax: 20, positives: 3, talkDays: 8 } }
];

// 每個標籤對關係數值的基礎影響（再乘上強度與連續遞減）
const REL_DELTAS = {
  care:          { trust: 2, familiarity: 2, resentment: -0.5 },
  companionship: { trust: 3, familiarity: 2, resentment: -0.75 },
  hurtful:       { trust: -6, resentment: 10 },
  dismissive:    { trust: -2, resentment: 3 },
  joking:        { familiarity: 1 },
  neutral:       { familiarity: 1 }
};
// 每天正向增加的上限（避免靠大量聊天刷關係）
const REL_CAPS = { trust: 6, familiarity: 8, neutralFam: 3, relief: 4 };
const REL_MAX_STEP = 10;
const APOLOGY_BASE = 3;               // 一次道歉最多減少的不滿
const APOLOGY_SAME_DAY = 0.5;         // 傷人當天就道歉，效果減半
const RESENT_DAILY_DECAY = 0.5;       // 不滿每天自然減少
const RESENT_DAILY_POSITIVE = 0.5;      // 當天有關心或陪伴，不滿額外再減少
const ABSENCE_DAYS = 3;               // 連續幾天沒互動，信任與熟悉開始下降
const STAGE_DEMOTE_MARGIN = 8;        // 降階要低於門檻 8 以上，避免階段來回跳動

// 主動互動的冷卻（遊戲天數），依關係階段而不同
const INITIATIVE_COOLDOWN = [999, 4, 3, 2, 2];
const FESTIVALS = { 13: '蛋節', 24: '花舞節' };   // 只在春季
const RECALL_MIN_TURNS = 5;           // 至少再聊 5 句才可能再自然提起共同回憶
const RECALL_CHANCE = 0.3;
const RECALL_COOLDOWN_DAYS = 3;

// 共同回憶（里程碑）：每種只會記錄一次
// {n} 會換成角色的中文名（存進記憶時已換好，英文介面由 T() 另外翻譯）
const MILESTONES = {
  first_chat: { text: '玩家第一次和{n}聊天', importance: 3, emotion: 'none',        keywords: ['第一次', '聊天'], positive: true },
  first_care: { text: '玩家第一次主動關心{n}', importance: 4, emotion: 'comfortable', keywords: ['關心', '第一次'], positive: true },
  comforted:  { text: '{n}心情低落時，玩家陪在對方身邊', importance: 4, emotion: 'comfortable', keywords: ['陪伴', '低落'], positive: true },
  conflict:   { text: '玩家說了傷人的話，兩人起了爭執', importance: 4, emotion: 'angry', keywords: ['爭執', '傷人'], positive: false },
  reconcile:  { text: '玩家道歉並持續努力，兩人和解了', importance: 5, emotion: 'relaxed', keywords: ['和解', '道歉'], positive: true }
};

let R = {};

function newDayInfo() {
  return { trustGain: 0, famGain: 0, neutralFam: 0, relief: 0, hurtToday: false, positiveToday: false, talkedToday: false };
}
function newRel() {
  return {
    trust: 5, familiarity: 0, resentment: 0, stage: 0,
    milestones: {}, lastTalkDay: 0, talkDays: 0, dayInfo: newDayInfo(),
    lastPromoteDay: -99, lastInitiativeDay: -99, pending: null,
    turnsSinceRecall: 0, repeat: { intent: null, count: 0 },
    romance: null            // null／'dating'／'engaged'／'married'（目前只有示範面板能切換，僅影響愛心顏色）
  };
}
function resetRel() { R = newRel(); }

const isNum = (x) => typeof x === 'number' && isFinite(x);

// 從存檔讀回（欄位缺少或格式錯誤就用預設值）
function loadRel(d) {
  resetRel();
  if (!d || typeof d !== 'object') return;
  ['trust', 'familiarity', 'resentment'].forEach((k) => { if (isNum(d[k])) R[k] = clamp(d[k], 0, 100); });
  if (Number.isInteger(d.stage) && d.stage >= 0 && d.stage < REL_STAGES.length) R.stage = d.stage;
  if (['dating', 'engaged', 'married'].includes(d.romance)) R.romance = d.romance;
  if (d.milestones && typeof d.milestones === 'object') {
    Object.keys(MILESTONES).forEach((k) => { if (isNum(d.milestones[k])) R.milestones[k] = d.milestones[k]; });
  }
  if (isNum(d.lastTalkDay)) R.lastTalkDay = d.lastTalkDay;
  if (isNum(d.talkDays)) R.talkDays = Math.max(0, Math.floor(d.talkDays));
  if (isNum(d.lastPromoteDay)) R.lastPromoteDay = d.lastPromoteDay;
  if (isNum(d.lastInitiativeDay)) R.lastInitiativeDay = d.lastInitiativeDay;
  if (isNum(d.turnsSinceRecall)) R.turnsSinceRecall = Math.max(0, Math.floor(d.turnsSinceRecall));
  if (d.dayInfo && typeof d.dayInfo === 'object') {
    const di = newDayInfo();
    ['trustGain', 'famGain', 'neutralFam', 'relief'].forEach((k) => { if (isNum(d.dayInfo[k])) di[k] = d.dayInfo[k]; });
    ['hurtToday', 'positiveToday', 'talkedToday'].forEach((k) => { di[k] = d.dayInfo[k] === true; });
    R.dayInfo = di;
  }
  const p = d.pending;
  if (p && typeof p === 'object' && ['absence', 'followup', 'reminisce', 'festival'].includes(p.topic)) {
    R.pending = {
      topic: p.topic,
      memId: isNum(p.memId) ? p.memId : null,
      name: typeof p.name === 'string' ? p.name : '',
      gap: isNum(p.gap) ? p.gap : 0
    };
  }
}

// ----- 階段 -----
function positiveCount() {
  return Object.keys(MILESTONES).filter((k) => MILESTONES[k].positive && R.milestones[k] !== undefined).length;
}

// 回傳尚未達成的條件；margin 用於降階判斷
function unmetReq(req, margin) {
  const out = [];
  const m = margin || 0;
  if (!req) return out;
  if (req.familiarity !== undefined && R.familiarity < req.familiarity - m) out.push({ k: 'familiarity', need: req.familiarity, have: R.familiarity });
  if (req.trust !== undefined && R.trust < req.trust - m) out.push({ k: 'trust', need: req.trust, have: R.trust });
  if (req.resentmentMax !== undefined && R.resentment > req.resentmentMax + m) out.push({ k: 'resentment', need: req.resentmentMax, have: R.resentment });
  if (req.positives !== undefined && positiveCount() < req.positives) out.push({ k: 'positives', need: req.positives, have: positiveCount() });
  if (req.talkDays !== undefined && R.talkDays < req.talkDays) out.push({ k: 'talkDays', need: req.talkDays, have: R.talkDays });
  return out;
}

// 一次最多升一階，而且同一天最多升一階
function updateStage(today) {
  const from = R.stage;
  let promoted = false;
  if (R.stage < REL_STAGES.length - 1 && R.lastPromoteDay !== today) {
    if (unmetReq(REL_STAGES[R.stage + 1].req, 0).length === 0) {
      R.stage += 1;
      R.lastPromoteDay = today;
      promoted = true;
    }
  }
  if (!promoted && R.stage > 0 && unmetReq(REL_STAGES[R.stage].req, STAGE_DEMOTE_MARGIN).length > 0) {
    R.stage -= 1;
  }
  return { from, to: R.stage };
}

// ----- 玩家互動對關係的影響 -----
// 回傳 { changes: [{k, d}], notes: [文字] }
function applyRelationship(intent, intensity) {
  const di = R.dayInfo;
  const notes = [];
  const changes = [];
  const before = { trust: R.trust, familiarity: R.familiarity, resentment: R.resentment };

  // 玩家有互動：記錄今天有沒有聊過
  if (!di.talkedToday) { di.talkedToday = true; R.talkDays += 1; }

  // 連續同類互動，效果遞減
  R.repeat = (R.repeat.intent === intent) ? { intent, count: R.repeat.count + 1 } : { intent, count: 0 };
  const rf = REPEAT_FACTOR[Math.min(R.repeat.count, REPEAT_FACTOR.length - 1)];
  const mult = INTENSITY_MULT[intensity] || 1;

  if (intent === 'apology') {
    // 道歉：只有在謝恩真的有不滿時才有效，而且只會小幅減少不滿
    if (R.resentment < 1) {
      notes.push('對方目前沒有不滿，道歉沒有改變任何數值。');
    } else {
      let relief = APOLOGY_BASE * mult * rf * (di.hurtToday ? APOLOGY_SAME_DAY : 1);
      if (di.hurtToday) notes.push('傷人當天就道歉，對方還在氣頭上，效果減半。');
      const room = Math.max(0, REL_CAPS.relief - di.relief);
      if (relief > room) { relief = room; notes.push('今天道歉與修復的效果已達上限。'); }
      di.relief += relief;
      R.resentment = clamp(round1(R.resentment - relief), 0, 100);
    }
  } else {
    const table = REL_DELTAS[intent] || {};
    const gainScale = 1 - Math.min(R.resentment, 60) / 120;     // 不滿越高，信任越難恢復
    Object.keys(table).forEach((k) => {
      let d = table[k] * mult * rf;
      if (k === 'trust' && d > 0) {
        d *= gainScale;
        if (gainScale < 0.95) notes.push('對方還有芥蒂，信任恢復得比較慢。');
        const room = Math.max(0, REL_CAPS.trust - di.trustGain);
        if (d > room) { d = room; notes.push('今天信任度的增加已達上限。'); }
        di.trustGain += Math.max(d, 0);
      } else if (k === 'familiarity' && d > 0) {
        const cap = (intent === 'neutral' || intent === 'joking')
          ? Math.min(REL_CAPS.familiarity - di.famGain, REL_CAPS.neutralFam - di.neutralFam)
          : REL_CAPS.familiarity - di.famGain;
        const room = Math.max(0, cap);
        if (d > room) { d = room; notes.push('今天熟悉度的增加已達上限。'); }
        di.famGain += Math.max(d, 0);
        if (intent === 'neutral' || intent === 'joking') di.neutralFam += Math.max(d, 0);
      } else if (k === 'resentment' && d < 0) {
        const room = Math.max(0, REL_CAPS.relief - di.relief);
        if (-d > room) { d = -room; }
        di.relief += -d;
      }
      d = clamp(round1(d), -REL_MAX_STEP, REL_MAX_STEP);
      R[k] = clamp(round1(R[k] + d), 0, 100);
    });
    if (intent === 'hurtful') di.hurtToday = true;
    if (intent === 'care' || intent === 'companionship') di.positiveToday = true;
  }

  ['trust', 'familiarity', 'resentment'].forEach((k) => {
    const real = round1(R[k] - before[k]);
    if (real !== 0) changes.push({ k, d: real });
  });
  return { changes, notes: Array.from(new Set(notes)) };
}

// ----- 新的一天：久未互動會退步，不滿隨時間慢慢消退 -----
// newDayNumber 是即將開始的那一天；回傳顯示用的變化
function relationshipDaily(newDayNumber) {
  const di = R.dayInfo;
  const lines = [];
  if (!di.talkedToday && R.lastTalkDay > 0) {
    const gap = newDayNumber - R.lastTalkDay;
    if (gap >= ABSENCE_DAYS) {
      R.trust = clamp(round1(R.trust - 1), 0, 100);
      R.familiarity = clamp(round1(R.familiarity - 1), 0, 100);
      lines.push(`已經 ${gap} 天沒有互動，信任與熟悉度各 -1`);
    }
  }
  if (R.resentment > 0) {
    const dec = RESENT_DAILY_DECAY + (di.positiveToday ? RESENT_DAILY_POSITIVE : 0);
    const before = R.resentment;
    R.resentment = clamp(round1(R.resentment - dec), 0, 100);
    if (before !== R.resentment) lines.push(`不滿自然消退 ${round1(before - R.resentment)}`);
  }
  R.dayInfo = newDayInfo();
  R.repeat = { intent: null, count: 0 };
  return lines;
}

// ----- 共同回憶（里程碑）偵測 -----
// pre：這一輪互動「之前」的情緒數值（用來判斷是不是在他低落時陪伴）
function detectMilestones(intent, intensity, pre, today) {
  const got = [];
  const add = (id) => {
    if (R.milestones[id] !== undefined) return;
    const d = MILESTONES[id];
    R.milestones[id] = today;
    const text = d.text.replace(/\{n\}/g, activeDef().zh);     // 存進記憶的是中文原文，名字要換成真的
    addMilestoneMemory(id, text, d.importance, d.emotion, d.keywords.slice(), today);
    got.push({ id, text: d.text });
  };
  add('first_chat');
  const caring = intent === 'care' || intent === 'companionship';
  if (caring && intensity >= 2) add('first_care');
  const low = (pre.sad - BASE.sad >= 10) || (pre.disappointed - BASE.disappointed >= 10) || pre.lonely >= 50;
  if (caring && low) add('comforted');
  if (intent === 'hurtful' && intensity >= 2) add('conflict');
  if (R.milestones.conflict !== undefined && R.milestones.reconcile === undefined &&
      (intent === 'apology' || caring) && R.resentment < 15 && today > R.milestones.conflict) {
    add('reconcile');
  }
  return got;
}

// ----- 自然回憶：偶爾（有冷卻）挑一件重要的共同回憶，讓謝恩可以順口提起 -----
function pickRecallMoment(today) {
  if (R.stage < 2 || R.turnsSinceRecall < RECALL_MIN_TURNS) return null;
  if (Math.random() >= RECALL_CHANCE) return null;
  const list = memories.filter((m) => m.milestone && m.valid && (m.recallDay || 0) <= today - RECALL_COOLDOWN_DAYS);
  if (!list.length) return null;
  const positive = list.filter((m) => MILESTONES[m.milestone] && MILESTONES[m.milestone].positive);
  const pool = positive.length ? positive : list;
  const m = pool[Math.floor(Math.random() * pool.length)];
  m.recallDay = today;
  R.turnsSinceRecall = 0;
  return m;
}

// ----- 主動互動：只在「新的一天」檢查，不做背景輪詢 -----
// 符合條件時只會留下一個待處理的主題（角色頭上出現「！」），
// 玩家按 E 同意之後才會呼叫 Gemini。
function checkInitiative(today, seasonIndex, dayOfSeason) {
  if (R.pending) return null;
  if (R.stage < 1) return null;
  if (R.resentment >= 40) return null;                         // 還在氣頭上，不會主動靠近
  if (mood.angry - BASE.angry >= 15) return null;
  if (today - R.lastInitiativeDay < INITIATIVE_COOLDOWN[R.stage]) return null;

  let found = null;
  if (R.stage >= 2 && seasonIndex === 0 && FESTIVALS[dayOfSeason]) {
    found = { topic: 'festival', name: FESTIVALS[dayOfSeason], memId: null, gap: 0 };
  }
  const gap = today - R.lastTalkDay;
  if (!found && R.lastTalkDay > 0 && gap >= ABSENCE_DAYS) {
    found = { topic: 'absence', name: '', memId: null, gap };
  }
  if (!found) {
    const m = memories.find((x) => x.valid && x.type === 'conversation' && !x.milestone && x.importance >= 3 &&
      !x.followedUp && x.day <= today - 2 && x.strength >= 0.5);
    if (m) found = { topic: 'followup', name: '', memId: m.id, gap: 0 };
  }
  if (!found && R.stage >= 3) {
    const m = memories.find((x) => x.valid && x.milestone && MILESTONES[x.milestone] && MILESTONES[x.milestone].positive &&
      (x.recallDay || 0) <= today - 5);
    if (m) found = { topic: 'reminisce', name: '', memId: m.id, gap: 0 };
  }
  if (found) {
    R.pending = found;
    R.lastInitiativeDay = today;           // 冷卻從觸發那天開始算，玩家沒理會也一樣
  }
  return found;
}

// ----- 傳給後端的摘要（只有階段與等級，沒有數值）-----
function relationshipSummary() {
  const t = R.trust;
  const r = R.resentment;
  return {
    stage: REL_STAGES[R.stage].id,
    trust: t < 20 ? 'low' : t < 50 ? 'mid' : t < 75 ? 'high' : 'very_high',
    resentment: r < 10 ? 'none' : r < 30 ? 'slight' : r < 55 ? 'clear' : 'strong'
  };
}


// ----- 好感度愛心（頭像旁）：0–10 顆，由信任與熟悉度的平均換算（每 10 點 1 顆）-----
function affectionHearts() {
  return Math.max(0, Math.min(10, Math.floor((R.trust + R.familiarity) / 2 / 10)));
}
// 顏色：0–1 灰、2–3 黃、4–6 綠、7 以上粉紅；交往中洋紅；訂婚、結婚紅
function affectionTier() {
  if (R.romance === 'dating') return { key: 'dating', f: '#d4119e', d: '#97086f', zh: '交往中', en: 'Dating' };
  if (R.romance === 'engaged') return { key: 'engaged', f: '#e02020', d: '#a01212', zh: '訂婚', en: 'Engaged' };
  if (R.romance === 'married') return { key: 'married', f: '#e02020', d: '#a01212', zh: '結婚', en: 'Married' };
  const h = affectionHearts();
  if (h <= 1) return { key: 'gray', f: '#b9b3a8', d: '#8f897f', zh: '灰', en: 'gray' };
  if (h <= 3) return { key: 'yellow', f: '#f4c430', d: '#c99a1a', zh: '黃', en: 'yellow' };
  if (h <= 6) return { key: 'green', f: '#5fd35f', d: '#3a9b3a', zh: '綠', en: 'green' };
  return { key: 'pink', f: '#ff7fb0', d: '#d9487f', zh: '粉紅', en: 'pink' };
}
