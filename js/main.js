// =====================================================
// 主程式：存檔、時鐘、對話、主動互動、畫面更新
// =====================================================

const MAX_USER_TURNS = 50;
const REQUEST_TIMEOUT = 25000;
const SAVE_KEY = 'shane_save_v2_slot';
const SLOT_KEY = 'shane_current_slot';
const START_MINUTES = 6 * 60;       // 每天早上 6:00 開始
const END_MINUTES = 24 * 60;        // 午夜自動睡覺
const REAL_SECONDS_PER_TICK = 7;    // 現實 7 秒 = 遊戲內 10 分鐘（像原作一樣）
const MAX_INITIATIVE_PER_DAY = 3;   // 所有角色加起來，一天最多幾位會主動開口（與 Mod 相同）

// 介面文字（與 Mod 共用同樣的句子）
const TEXT_ZH = {
  thinking: '{n}正在思考……',
  failed: '目前無法取得回應',
  timeout: '回應逾時，請重新連線。',
  quota: 'AI 額度可能暫時用完了，請稍後再試。',
  toofast: '傳送太頻繁了，請稍等一下再試。',
  config: '伺服器設定有問題，請通知開發者。',
  limit: '本次對話已達上限，請關閉對話後重新開啟。',
  opening: '（{n}抬頭看了你一眼。）',
  openingInitiative: '（{n}似乎有話想對你說。）'
};

const TEXT_EN = {
  thinking: '{n} is thinking…', failed: 'Couldn’t get a reply', timeout: 'The reply timed out. Please reconnect.',
  quota: 'The AI quota may be used up. Try again later.', toofast: 'Too many messages. Wait a moment.',
  config: 'Server setup problem. Please tell the developer.', limit: 'Chat limit reached. Close and reopen the chat.',
  opening: '({n} glances up at you.)', openingInitiative: '({n} seems to have something to say.)'
};
const TEXT = new Proxy({}, { get: (_, k) => fillName((LANG === 'en' ? TEXT_EN : TEXT_ZH)[k] || '') });
let whyFn = () => L('尚未互動。走到一位角色旁邊，按 E 開始對話。', 'Nothing yet. Walk up to someone and press E.');
// 換成新的內容時播放入場動畫；切換語言等重新整理則不動
function setWhy(fn) { const fresh = fn !== whyFn; whyFn = fn; renderWhyBox($why, fn(), fresh); }
// 節日（季節索引-日期）。今天是節日、或明天是節日時，每日提示框會多一則提醒
const SPECIAL_DAYS = {
  '0-13': ['蛋節', 'Egg Festival'],
  '0-24': ['花舞節', 'Flower Dance'],
  '1-11': ['夏威夷宴會', 'Luau'],
  '1-28': ['月光水母之舞', 'Dance of the Moonlight Jellies'],
  '2-16': ['星露谷展覽會', 'Stardew Valley Fair'],
  '2-27': ['精靈的夜晚', 'Spirit’s Eve'],
  '3-8': ['冰雪節', 'Festival of Ice'],
  '3-25': ['冬日星盛宴', 'Feast of the Winter Star']
};
// 十二位角色的生日也列在行事曆上（與 js/npcs.js 同步）
function specialOf(seasonIdx, dom) {
  const fixed = SPECIAL_DAYS[`${seasonIdx}-${dom}`];
  if (fixed) return fixed;
  const d = NPC_LIST.find((x) => x.birthday.season === seasonIdx && x.birthday.day === dom);
  return d ? [`${d.zh}的生日`, `${d.en}’s birthday`] : null;
}
// 回傳 { today, tomorrow }（沒有就是 null）
function specialNotes(dp) {
  const nextDay = dp.dom === 28 ? { s: (dp.seasonIdx + 1) % 4, d: 1 } : { s: dp.seasonIdx, d: dp.dom + 1 };
  return { today: specialOf(dp.seasonIdx, dp.dom), tomorrow: specialOf(nextDay.s, nextDay.d) };
}
const dateText = (dp) => L(`${dp.season}季 ${dp.dom} 日`, `${T(dp.season)} ${dp.dom}`);

// ----- 存檔狀態 -----
let slot = 1;
let S = { day: 1, minutes: START_MINUTES };
let clockAccum = 0;

// ----- 對話狀態 -----
let history = [];
let busy = false;
let lastFailed = false;
let dialogOpen = false;
let dialogSession = 0;               // 每次開關對話就加一，用來丟掉過期的回應
const keys = new Set();

const $ = (id) => document.getElementById(id);
const $log = $('log'), $input = $('input'), $send = $('send'), $status = $('status'),
      $retry = $('retry'), $why = $('why'), $dialog = $('dialog');

// =====================================================
// 一、日期與時間（假日期）
// =====================================================
const SEASONS = ['春', '夏', '秋', '冬'];
const WEEKDAYS = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'];
const pad = (n) => String(n).padStart(2, '0');

function dateParts(day) {
  const seasonIdx = Math.floor((day - 1) / 28) % 4;
  return { seasonIdx, season: SEASONS[seasonIdx], dom: ((day - 1) % 28) + 1, weekday: WEEKDAYS[(day - 1) % 7] };
}
function timeText(m) {
  const h = Math.floor(m / 60), mm = m % 60;
  const period = h < 12 ? '上午' : '下午';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return L(`${period} ${h12}:${pad(mm)}`, `${h12}:${pad(mm)} ${h < 12 || h >= 24 ? 'AM' : 'PM'}`);
}
function renderHud() {
  const d = dateParts(S.day);
  $('hudWeekday').textContent = L(`${d.weekday} ${d.dom} 日`, `${T(d.weekday)} ${d.dom}`);
  $('hudSeason').textContent = L(`${d.season}季 · 第 ${S.day} 天`, `${T(d.season)} · Day ${S.day}`);
  $('hudTime').textContent = timeText(S.minutes);
}

// 通知改成左上角的星露谷風格提示框（可以疊好幾個）
function showToast(text, icon, opts) { Notify.push(text, icon || 'info', opts); }

// 新的一天：關係自然變化、情緒恢復 30%、記憶淡化、檢查謝恩要不要主動開口
// quiet 為 true 時不顯示提示、不存檔（示範面板連續快轉用）
function newDay(reasonText, quiet) {
  const nextDay = S.day + 1;
  S.day = nextDay;
  S.minutes = START_MINUTES;
  const dp = dateParts(S.day);
  const focusId = activeNpc;
  const info = [];
  let initiatives = 0;

  // 每位角色各自結算；主動開口的人數全部加起來，一天最多 MAX_INITIATIVE_PER_DAY 位
  forEachNpc((def) => {
    const relLines = relationshipDaily(nextDay);
    recoverMood(DAY_RECOVER);
    repeat = { intent: null, count: 0 };
    const lost = fadeMemories();
    const hadPending = !!R.pending;
    R.pending = null;                          // 前一天沒理會的主動互動，隔天就過期
    const st = updateStage(S.day);
    let init = null;
    if (initiatives < MAX_INITIATIVE_PER_DAY) {
      init = checkInitiative(S.day, dp.seasonIdx, dp.dom);
      if (init) initiatives += 1;
    }
    info.push({ def, relLines, lost, hadPending, st, init });
  });

  if (quiet) return info;

  // 換日轉場：畫面暗下來、顯示日期，再一則一則跳出通知
  const sp = specialNotes(dp);
  dayTransition(L(`${dp.season}季 ${dp.dom} 日`, `${T(dp.season)} ${dp.dom}`), L(`${dp.weekday} · 第 ${S.day} 天`, `${T(dp.weekday)} · Day ${S.day}`) + (sp.today ? ' · ' + L(sp.today[0], sp.today[1]) : ''));
  Sound.play('newDay');
  const notes = [[reasonText() + L(`現在是${dateText(dp)}。`, ` It’s ${dateText(dp)}.`), 'sun', { sound: false }]];
  if (sp.today) notes.push([L(`今天是${sp.today[0]}！`, `Today is ${sp.today[1]}!`), 'star', { sound: 'stageUp' }]);
  else if (sp.tomorrow) notes.push([L(`明天是${sp.tomorrow[0]}。`, `Tomorrow is ${sp.tomorrow[1]}.`), 'star']);
  info.forEach((x) => {
    const tag = L(`${x.def.zh}：`, `${x.def.en}: `);
    if (x.lost) notes.push([tag + L(`淡忘了 ${x.lost} 件小事。`, `forgot ${x.lost} small thing(s).`), 'memory']);
    if (x.st.to > x.st.from) notes.push([tag + L(`關係變成「${REL_STAGES[x.st.to].name}」！`, `Bond is now “${T(REL_STAGES[x.st.to].name)}”!`), 'heart', { sound: 'stageUp' }]);
    if (x.st.to < x.st.from) notes.push([tag + L(`關係退回「${REL_STAGES[x.st.to].name}」……`, `Bond fell to “${T(REL_STAGES[x.st.to].name)}”…`), 'broken', { sound: 'heartDown' }]);
    if (x.init) notes.push([tag + L('好像有話想對你說。', 'seems to have something to say.'), 'speech']);
  });
  notes.forEach((n, i) => setTimeout(() => showToast(n[0], n[1], n[2]), (REDUCED ? 0 : 900) + i * 450));

  // 「這一輪」只說明目前這位角色
  const focus = info.find((x) => x.def.id === focusId) || info[0];
  setWhy(() => {
    let why = L('新的一天開始了：情緒往基準值回復 30%，普通的記憶變模糊。', 'A new day: moods recover 30% toward baseline and ordinary memories fade.');
    if (focus.relLines.length) why += L('\n關係：', '\nBond: ') + focus.relLines.map(T).join(L('；', '; ')) + L('。', '.');
    if (focus.hadPending) why += L('\n昨天想說的話，你沒有理會，對方就沒再提了（不會被懲罰）。', '\nYou didn’t hear them out yesterday, so they dropped it (no penalty).');
    if (focus.init) why += L('\n主動互動：符合條件，頭上出現「！」。你按 E 同意之後才會呼叫 AI。', '\nA “!” appears overhead. The AI is only called after you press E.');
    return why;
  });
  saveState();
  renderAll();
  return info;
}

// 遊戲內時間前進（對話中暫停）
function tickClock(dt) {
  clockAccum += dt;
  while (clockAccum >= REAL_SECONDS_PER_TICK) {
    clockAccum -= REAL_SECONDS_PER_TICK;
    S.minutes += 10;
    if (S.minutes % 60 === 0) recoverMood(HOUR_RECOVER);   // 每個整點，情緒往基準值回 3%
    if (S.minutes >= END_MINUTES) { newDay(() => L('夜深了，你睡著了。', 'It got late and you fell asleep.')); return; }
    renderHud();
    if (S.minutes % 60 === 0) { saveState(); renderMood(); }
  }
}

// =====================================================
// 二、存檔與讀檔（每個存檔欄位各自獨立）
// =====================================================
function saveState() {
  try {
    captureActive();
    const npcs = {};
    NPC_LIST.forEach((d) => {
      const st = NPC_STATES[d.id];
      npcs[d.id] = { mood: st.mood, memories: st.memories, nextId: st.nextId, rel: st.rel };
    });
    localStorage.setItem(SAVE_KEY + slot, JSON.stringify({
      v: 4, day: S.day, minutes: S.minutes, focus: activeNpc, npcs
    }));
    localStorage.setItem(SLOT_KEY, String(slot));
  } catch (e) { /* 存不了就算了，不影響遊玩 */ }
}

function loadSlot(n) {
  slot = n;
  S = { day: 1, minutes: START_MINUTES };
  clockAccum = 0;
  let d = null;
  try {
    const raw = localStorage.getItem(SAVE_KEY + n);
    if (raw) d = JSON.parse(raw);             // 壞掉的 JSON 會跳到 catch，改用預設值
  } catch (e) {
    d = null;
    showToast(L('這個存檔讀取失敗，已使用全新的存檔。', 'Couldn’t load this save, so a new one was started.'));
  }
  // 第 3 版存檔只有一位角色（謝恩），搬到他的欄位裡
  const npcs = d && d.v === 4 && d.npcs ? d.npcs : (d && d.v === 3 ? { Shane: d } : {});
  resetAllStates(NPC_BY_ID[d && d.focus] ? d.focus : NPC_LIST[0].id);
  try {
    if (d && Number.isFinite(d.day) && d.day >= 1) S.day = Math.floor(d.day);
    if (d && Number.isFinite(d.minutes) && d.minutes >= START_MINUTES && d.minutes < END_MINUTES) S.minutes = d.minutes;
    NPC_LIST.forEach((def) => {
      const sv = npcs[def.id];
      if (!sv) return;
      activate(def.id);
      loadMood(sv.mood);
      loadMemories(sv.memories, sv.nextId);
      loadRel(sv.rel);
    });
  } catch (e) {
    resetAllStates(NPC_LIST[0].id);
    S = { day: 1, minutes: START_MINUTES };
    showToast(L('這個存檔讀取失敗，已使用全新的存檔。', 'Couldn’t load this save, so a new one was started.'));
  }
  activate(NPC_BY_ID[d && d.focus] ? d.focus : NPC_LIST[0].id);
}

function resetCurrentSlot() {
  const focus = activeNpc;
  S = { day: 1, minutes: START_MINUTES };
  clockAccum = 0;
  resetAllStates(focus);
  relPrev = null;
  saveState();
  setWhy(() => L(`存檔 ${slot} 已重設。`, `Save ${slot} was reset.`));
  renderAll();
  if (window.Quests) Quests.emit('reset');
}

// =====================================================
// 三、玩家的一次互動：情緒、關係、共同回憶（真實對話與示範面板共用同一套規則）
// =====================================================
function processPlayerIntent(intent, intensity) {
  const pre = Object.assign({}, mood);
  const moodChanges = applyIntent(intent, intensity);
  const rel = applyRelationship(intent, intensity);
  R.lastTalkDay = S.day;
  const ms = detectMilestones(intent, intensity, pre, S.day);
  const st = updateStage(S.day);
  if (window.Quests) Quests.emit('intent', { intent, intensity });
  return { intent, intensity, moodChanges, rel, ms, st };
}

// 說明這一輪發生了什麼（HAII：讓使用者看得到 AI 與程式各做了什麼）
function explain(res, mem, demo) {
  const memSummary = mem && mem.memory ? mem.memory.summary : '';
  setWhy(() => {
    const sep = L('、', ', '), end = L('。', '.');
    const delta = (c, name) => `${T(name)} ${c.d > 0 ? '+' : ''}${c.d}`;
    const RN = { trust: '信任', familiarity: '熟悉', resentment: '不滿' };
    const lines = [(demo ? L('（示範）', '(Demo) ') : 'AI ') + L(`對這句話的判斷：${INTENT_NAME[res.intent]}（${INTENSITY_NAME[res.intensity]}）。`, `read this as: ${T(INTENT_NAME[res.intent])} (${T(INTENSITY_NAME[res.intensity])}).`)];
    lines.push(res.moodChanges.length ? L('情緒：', 'Mood: ') + res.moodChanges.map((c) => delta(c, NAME[c.k])).join(sep) + end : L('情緒：這類互動不會改變情緒數值。', 'Mood: no change.'));
    lines.push(res.rel.changes.length ? L('關係：', 'Bond: ') + res.rel.changes.map((c) => delta(c, RN[c.k])).join(sep) + end : L('關係：數值沒有變化。', 'Bond: no change.'));
    res.rel.notes.forEach((n) => lines.push('　' + T(n)));
    const from = T(REL_STAGES[res.st.from].name), to = T(REL_STAGES[res.st.to].name);
    if (res.st.to > res.st.from) lines.push(L('關係階段升級：', 'Bond level up: ') + `${from} → ${to}`);
    if (res.st.to < res.st.from) lines.push(L('關係階段下降：', 'Bond level down: ') + `${from} → ${to}`);
    res.ms.forEach((x) => lines.push(L('新的共同回憶：', 'New shared moment: ') + `「${T(x.text)}」`));
    if (mem) {
      const imp = mem.importance;
      if (mem.action === 'saved') lines.push(L(`記憶：新增（重要度 ${imp}）`, `Memory: saved (importance ${imp}) `) + `「${memSummary}」`);
      else if (mem.action === 'merged') lines.push(L(`記憶：與舊記憶合併並更新（重要度 ${imp}）`, `Memory: merged (importance ${imp}) `) + `「${memSummary}」`);
      else if (mem.action === 'skipped') lines.push(L(`記憶：AI 提出候選，但程式判斷重要度只有 ${imp}，不值得保存。`, `Memory: suggested by AI, but importance ${imp} is too low to keep.`));
      else lines.push(L('記憶：這句話沒有需要記住的內容。', 'Memory: nothing to remember.'));
    }
    return lines.join('\n');
  });
  reactFx(res, mem);
}

// 這一輪的聲音、通知、謝恩頭上的表情、分頁提醒點
const INTENT_EMOTE = { care: 'love', companionship: 'love', apology: 'spark', hurtful: 'hurt', dismissive: 'sad', joking: 'note' };
function reactFx(res, mem) {
  const up = res.st.to > res.st.from, down = res.st.to < res.st.from;
  if (INTENT_EMOTE[res.intent]) World.emote(up ? 'levelup' : INTENT_EMOTE[res.intent]);
  const gained = res.rel.changes.some((c) => c.k !== 'resentment' && c.d > 0);
  const hurt = res.rel.changes.some((c) => (c.k === 'resentment' && c.d > 0) || (c.k !== 'resentment' && c.d < 0));
  if (!up && !down) { if (hurt) Sound.play('heartDown'); else if (gained) Sound.play('heartUp'); }
  if (up) showToast(L(`關係變成「${REL_STAGES[res.st.to].name}」！`, `Bond is now “${T(REL_STAGES[res.st.to].name)}”!`), 'heart', { sound: 'stageUp', hold: 6000 });
  if (down) showToast(L(`關係退回「${REL_STAGES[res.st.to].name}」……`, `Bond fell to “${T(REL_STAGES[res.st.to].name)}”…`), 'broken', { sound: 'heartDown', hold: 6000 });
  res.ms.forEach((x, i) => setTimeout(() => showToast(L('新的共同回憶：', 'New shared moment: ') + `「${T(x.text)}」`, MILESTONES[x.id].positive ? 'star' : 'broken', { sound: 'memory' }), 350 * (i + 1)));
  if (mem && (mem.action === 'saved' || mem.action === 'merged')) {
    setTimeout(() => showToast(L('{n}記住了：', '{n} will remember: ') + `「${mem.memory.summary}」`, 'memory', { sound: 'memory' }), 350 * (res.ms.length + 1));
    pingTab('mem');
  }
  if (res.ms.length) pingTab('mem');
  if (res.rel.changes.length || up || down) pingTab('rel');
  if (res.moodChanges.length) pingTab('mood');
}

// =====================================================
// 四、畫面更新
// =====================================================
let moodOwner = null;          // 上一次畫面上顯示的是哪位角色（換角色時不做跳動動畫）
function renderMood() {
  const box = $('mood');
  const animate = moodOwner === activeNpc;
  moodOwner = activeNpc;
  if (box.children.length !== EMOTIONS.length * 3) {
    box.innerHTML = '';
    EMOTIONS.forEach(([k, n, b]) => {
      const label = document.createElement('div');
      const bar = document.createElement('div'); bar.className = 'bar';
      const fill = document.createElement('div'); fill.className = 'fill'; fill.style.width = mood[k] + '%';
      const base = document.createElement('div'); base.className = 'base'; base.style.left = b + '%';
      bar.appendChild(fill); bar.appendChild(base);
      const val = document.createElement('div'); val.className = 'val';
      box.appendChild(label); box.appendChild(bar); box.appendChild(val);
    });
  }
  // 沿用同一組元素，數值改變時長條會平滑滑動，變動的數字會跳一下
  EMOTIONS.forEach(([k, n], i) => {
    const label = box.children[i * 3], fill = box.children[i * 3 + 1].firstChild, val = box.children[i * 3 + 2];
    label.textContent = T(n);
    fill.style.width = mood[k] + '%';
    const v = String(Math.round(mood[k]));
    if (animate && val.textContent && val.textContent !== v && !REDUCED) {
      val.classList.remove('bump', 'up', 'down'); void val.offsetWidth;
      val.classList.add('bump', +v > +val.textContent ? 'up' : 'down');
    }
    val.textContent = v;
  });
  const expr = currentExpression();
  $('moodLabel').textContent = L('目前心情：', 'Mood: ') + T(EXPR_LABEL[expr]);
  if (!busy) drawAvatar(expr);
}

const UNMET_TEXT = {
  familiarity: (u) => L(`熟悉度到 ${u.need}（目前 ${Math.round(u.have)}）`, `familiarity ${u.need} (now ${Math.round(u.have)})`),
  trust: (u) => L(`信任度到 ${u.need}（目前 ${Math.round(u.have)}）`, `trust ${u.need} (now ${Math.round(u.have)})`),
  resentment: (u) => L(`不滿降到 ${u.need} 以下（目前 ${Math.round(u.have)}）`, `resentment ${u.need} or less (now ${Math.round(u.have)})`),
  positives: (u) => L(`正向的共同回憶 ${u.need} 件（目前 ${u.have}）`, `${u.need} positive moments (now ${u.have})`),
  talkDays: (u) => L(`有互動的天數 ${u.need} 天（目前 ${u.have}）`, `${u.need} days of interaction (now ${u.have})`)
};

let relPrev = null;          // 上一次畫面上的數值，用來決定哪幾顆心要跳動
// 頭像名牌上的好感度愛心：顏色看階段／戀愛狀態，好感度越高愛心越大
let affPrev = null;
function renderAffHeart() {
  const el = $('mdot');
  if (!el) return;
  const hearts = affectionHearts(), tier = affectionTier();
  el.innerHTML = Pix.heart(tier.f, tier.d);
  el.style.setProperty('--hs', hearts);
  const label = tier.key === 'dating' || tier.key === 'engaged' || tier.key === 'married'
    ? L(`好感度 ${hearts}／10 · ${tier.zh}`, `Affection ${hearts}/10 · ${tier.en}`)
    : L(`好感度 ${hearts}／10`, `Affection ${hearts}/10`);
  el.title = label; el.setAttribute('aria-label', label);
  const sig = hearts + '|' + tier.key;
  if (affPrev !== null && affPrev !== sig && !REDUCED) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  affPrev = sig;
}

function renderRelationship() {
  const box = $('rel');
  box.innerHTML = '';

  const head = document.createElement('div'); head.className = 'relhead';
  const name = document.createElement('div'); name.className = 'stagename';
  name.textContent = T(REL_STAGES[R.stage].name);
  // 關係階段：只顯示文字（愛心統一留給「好感度」，共 10 顆）
  const prev = relPrev;
  const stageNo = document.createElement('div'); stageNo.className = 'small';
  stageNo.textContent = L(`第 ${R.stage + 1}／${REL_STAGES.length} 階`, `Level ${R.stage + 1} of ${REL_STAGES.length}`);
  stageNo.title = REL_STAGES.map((s) => T(s.name)).join(' → ');
  head.appendChild(name); head.appendChild(stageNo);
  box.appendChild(head);

  // 好感度：10 顆心，數量與顏色跟頭像旁的愛心完全相同
  const hearts = affectionHearts(), tier = affectionTier();
  const rows = document.createElement('div'); rows.className = 'heartgrid';
  const al = document.createElement('div'); al.className = 'hlabel aff-label'; al.textContent = L('好感度', 'Affection');
  const ar = heartRow('affection', hearts * 10, prev ? prev.aff * 10 : null, false, [tier.f, tier.d]);
  ar.id = 'affRow';
  ar.setAttribute('role', 'img');
  ar.setAttribute('aria-label', L(`好感度 ${hearts}／10`, `Affection ${hearts}/10`));
  const av = document.createElement('div'); av.className = 'val aff-label'; av.id = 'affVal';
  av.textContent = `${hearts}／10`;
  rows.appendChild(al); rows.appendChild(ar); rows.appendChild(av);

  const sub = document.createElement('div'); sub.className = 'small subhead';
  sub.textContent = L('好感度由下面兩項平均而來（每顆心 10 點）', 'Affection is the average of the two below (10 points per heart)');
  rows.appendChild(sub);

  // 信任、熟悉用同一種顏色；不滿用紫色的碎心表示
  [['trust', '信任'], ['familiarity', '熟悉'], ['resentment', '不滿']].forEach(([k, n]) => {
    const l = document.createElement('div'); l.className = 'hlabel'; l.textContent = T(n);
    const hr = heartRow(k, R[k], prev ? prev[k] : null, false, k === 'resentment' ? null : [tier.f, tier.d]);
    hr.setAttribute('role', 'img');
    hr.setAttribute('aria-label', `${T(n)} ${Math.round(R[k])} / 100`);
    const v = document.createElement('div'); v.className = 'val'; v.textContent = Math.round(R[k]);
    rows.appendChild(l); rows.appendChild(hr); rows.appendChild(v);
  });
  box.appendChild(rows);
  const legend = document.createElement('div'); legend.className = 'small';
  legend.textContent = L('好感度共 10 顆心，和頭像旁的愛心一樣。顏色代表階段：0–1 顆灰、2–3 顆黃、4–6 顆綠、7 顆以上粉紅；交往中洋紅，訂婚與結婚紅。',
    'Affection has 10 hearts, the same as the heart by the portrait. Color shows the stage: 0–1 gray, 2–3 yellow, 4–6 green, 7+ pink; dating magenta, engaged/married red.');
  box.appendChild(legend);
  relPrev = { aff: hearts, stage: R.stage, trust: R.trust, familiarity: R.familiarity, resentment: R.resentment };

  const next = document.createElement('div'); next.className = 'small';
  if (R.stage < REL_STAGES.length - 1) {
    const target = REL_STAGES[R.stage + 1];
    const um = unmetReq(target.req, 0);
    next.textContent = um.length
      ? L(`升到「${target.name}」還需要：`, `To reach “${T(target.name)}”: `) + um.map((u) => UNMET_TEXT[u.k](u)).join(L('；', '; ')) + L('。', '.')
      : L(`升到「${target.name}」的條件已達成（每天最多升一階）。`, `Ready for “${T(target.name)}” (one level per day).`);
  } else {
    next.textContent = L('已經是最高階段。關係仍可能因為長期忽視或衝突而下降。', 'Highest level. Neglect or conflict can still lower it.');
  }
  box.appendChild(next);

  const di = R.dayInfo;
  const caps = document.createElement('div'); caps.className = 'small';
  caps.textContent = L(`今天已增加：信任 ${round1(di.trustGain)}／${REL_CAPS.trust}、熟悉 ${round1(di.famGain)}／${REL_CAPS.familiarity}（每天都有上限，避免刷關係）`, `Gained today: trust ${round1(di.trustGain)}/${REL_CAPS.trust}, familiarity ${round1(di.famGain)}/${REL_CAPS.familiarity} (daily cap)`);
  box.appendChild(caps);

  const ms = document.createElement('div'); ms.className = 'milestones';
  Object.keys(MILESTONES).forEach((id) => {
    const b = document.createElement('span');
    const got = R.milestones[id] !== undefined;
    b.className = 'badge' + (got ? ' got' : '');
    b.textContent = got ? `✓ ${T(MILESTONES[id].text)}` + L(`（第 ${R.milestones[id]} 天）`, ` (day ${R.milestones[id]})`) : L('？ 尚未發生', '? Not yet');
    ms.appendChild(b);
  });
  box.appendChild(ms);
}

function renderMemories() {
  const box = $('memories');
  box.innerHTML = '';
  $('memCount').textContent = `${memories.length} / ${MAX_MEMORIES}`;
  if (!memories.length) {
    const p = document.createElement('div');
    p.className = 'empty';
    p.textContent = L('{n}還沒有記住任何事。試著告訴對方你的近況或煩惱。', '{n} remembers nothing yet. Try telling them what’s on your mind.');
    box.appendChild(p);
    return;
  }
  const sorted = memories.slice().sort((a, b) => b.importance - a.importance || b.day - a.day);
  sorted.forEach((m) => {
    const item = document.createElement('div'); item.className = 'mem';
    const top = document.createElement('div'); top.className = 'memtop';
    const tag = document.createElement('span'); tag.className = 'tag';
    tag.textContent = m.milestone ? L('共同回憶', 'Shared') : T(MEMORY_TYPES[m.type]);
    const stars = document.createElement('span'); stars.className = 'stars';
    stars.textContent = '★'.repeat(m.importance) + '☆'.repeat(5 - m.importance);
    const del = document.createElement('button'); del.className = 'del'; del.textContent = L('刪除', 'Delete');
    del.addEventListener('click', () => { removeMemory(m.id); saveState(); renderMemories(); renderRelationship(); if (window.Quests) Quests.emit('delmem'); });
    top.appendChild(tag); top.appendChild(stars); top.appendChild(del);
    const text = document.createElement('div'); text.className = 'memtext'; text.textContent = T(m.summary);
    const meta = document.createElement('div'); meta.className = 'memmeta';
    const emo = NAME[m.emotion] ? L(`當時感受：${NAME[m.emotion]}　`, `Felt: ${T(NAME[m.emotion])} · `) : '';
    meta.textContent = emo + L(`第 ${m.day} 天　清晰度 ${Math.round(m.strength * 100)}%`, `Day ${m.day} · clarity ${Math.round(m.strength * 100)}%`);
    item.appendChild(top); item.appendChild(text); item.appendChild(meta);
    box.appendChild(item);
  });
}

// 介面上的角色名字（對話標題、名牌、記憶標題）
let chromeKey = null;          // 上一次套用介面文字時的「角色｜語言」
function renderChrome() {
  const key = activeNpc + '|' + LANG;
  if (key !== chromeKey) { chromeKey = key; applyLang(); }   // 文字很多，只有換角色或換語言才重跑
  $('npcPick').value = activeNpc;
  $('npcPick').disabled = dialogOpen;
}

// 只畫目前看得到的分頁：關係面板最重，沒有打開時不重畫（切到該分頁時才畫）
function renderAll() {
  renderChrome();
  renderHud();
  renderAffHeart();
  renderMood();
  renderPanel(visibleTab());
}
function visibleTab() {
  const b = document.querySelector('[data-tab][aria-selected="true"]');
  return b ? b.dataset.tab : 'rel';
}
function renderPanel(tab) {
  if (tab === 'rel') renderRelationship();
  else if (tab === 'mem') renderMemories();
}

function addBubble(role, text, typed) {
  removeTyping();
  const row = document.createElement('div');
  row.className = 'msg ' + role;
  const b = document.createElement('div');
  b.className = 'bubble';
  row.appendChild(b);
  $log.appendChild(row);
  if (typed && !REDUCED) typeOut(b, text); else b.textContent = text;
  $log.scrollTop = $log.scrollHeight;
}

// 謝恩的話一個字一個字跳出來，配上低沉的「嗶嗶」聲；點一下對話框可以直接顯示全文
let typer = null;
function typeOut(el, text) {
  finishTyping();
  const chars = Array.from(text);
  let i = 0;
  const tick = () => {
    i += 1;
    el.textContent = chars.slice(0, i).join('');
    $log.scrollTop = $log.scrollHeight;
    const c = chars[i - 1];
    if (i % 2 === 1 && /[^\s，。！？、,.!?…（）()「」]/.test(c)) Sound.play('blip', 190);
    if (i >= chars.length) { typer = null; return; }
    typer.timer = setTimeout(tick, /[，。！？、,.!?…]/.test(c) ? 160 : 34);
  };
  typer = { el, text, timer: 0 };
  tick();
}
function finishTyping() {
  if (!typer) return;
  clearTimeout(typer.timer);
  typer.el.textContent = typer.text;
  typer = null;
  $log.scrollTop = $log.scrollHeight;
}
$log.addEventListener('click', finishTyping);

// 思考中：對話框裡出現三個點跳動的泡泡
function showTyping() {
  removeTyping();
  const row = document.createElement('div');
  row.className = 'msg npc typing';
  row.setAttribute('aria-label', TEXT.thinking);
  row.innerHTML = '<div class="bubble"><span class="dots"><i></i><i></i><i></i></span></div>';
  $log.appendChild(row);
  $log.scrollTop = $log.scrollHeight;
}
function removeTyping() { const t = $log.querySelector('.typing'); if (t) t.remove(); }

function setStatus(text, isErr) {
  $status.textContent = text || '';
  $status.className = isErr ? 'err' : (busy && text ? 'thinking' : '');
}

function setBusy(v) {
  busy = v;
  $send.disabled = v;
  drawAvatar(v ? 'thinking' : currentExpression());
  $('avatar').classList.toggle('thinking', v);
  World.setThinking(v);
  if (v) showTyping(); else removeTyping();
  if (!v && dialogOpen) $input.focus();
}

// =====================================================
// 五、對話與主動互動
// =====================================================
function userTurns() { return history.filter((m) => m.role === 'user').length; }

async function callApi(extra) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT);
  try {
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({
        npc: activeNpc, lang: LANG, messages: history, moodSummary: moodSummary(), relationship: relationshipSummary()
      }, extra)),
      signal: ctrl.signal
    });
    let data = {};
    try { data = await r.json(); } catch (e) {}
    return { ok: r.ok && !!data.reply, data };
  } catch (e) {
    return { ok: false, data: { error: e && e.name === 'AbortError' ? 'timeout' : 'network' } };
  } finally {
    clearTimeout(timer);
  }
}

function fail(code) {
  lastFailed = true;
  removeTyping();
  Sound.play('error');
  setStatus(TEXT[code] || TEXT.failed, true);
  $retry.classList.remove('hidden');
}

// 玩家說話 → 一般回應
let emoteIntensity = 2;
async function requestReply() {
  const sess = dialogSession;
  setBusy(true);
  lastFailed = false;
  $retry.classList.add('hidden');
  setStatus(TEXT.thinking, false);

  const lastUserText = history[history.length - 1].text;
  const related = retrieveMemories(lastUserText, S.day).map((m) => ({ summary: m.summary, daysAgo: m.daysAgo, emotion: m.emotion, id: m.id }));
  const moment = pickRecallMoment(S.day);       // 偶爾才會挑一件共同回憶，讓謝恩「可以」順口提起
  if (moment && !related.some((r) => r.id === moment.id)) {
    related.push({ summary: moment.summary, daysAgo: Math.max(0, S.day - moment.day), emotion: moment.emotion, optional: true });
  }
  const payloadMemories = related.map(({ summary, daysAgo, emotion, optional }) => ({ summary, daysAgo, emotion, optional }));

  const { ok, data } = await callApi({ memories: payloadMemories });
  if (sess !== dialogSession) { busy = false; $send.disabled = false; $input.disabled = false; return; }

  if (ok) {
    history.push({ role: 'npc', text: data.reply });
    addBubble('npc', data.reply, true);
    setStatus('', false);
    const intent = INTENT_NAME[data.playerIntent] ? data.playerIntent : 'neutral';
    const intensity = [1, 2, 3].includes(data.intensity) ? data.intensity : 2;
    emoteIntensity = intensity;
    const res = processPlayerIntent(intent, intensity);
    const mem = considerMemory(data.memory, intensity, res.moodChanges, S.day);
    saveState();
    explain(res, mem, false);
    renderRelationship();
    renderMemories();
    if (window.Quests) Quests.emit('chat', { intent, intensity, mem });
  } else {
    fail(data.error);
  }
  setBusy(false);
  renderMood();
  if (ok && dialogOpen) showEmote(currentExpression(), emoteIntensity);
}

// 謝恩主動開口：玩家按 E 同意之後才會呼叫 AI
async function requestInitiative() {
  const p = R.pending;
  if (!p) return;
  const init = { topic: p.topic, gap: p.gap, name: p.name, daysAgo: 0, summary: '' };
  let mem = null;
  if (p.topic === 'followup' || p.topic === 'reminisce') {
    mem = memories.find((m) => m.id === p.memId);
    if (!mem) {                                   // 那筆記憶已被刪除或淡忘，就不要硬提
      R.pending = null; saveState(); renderAll();
      setStatus('', false);
      return;
    }
    init.summary = mem.summary;
    init.daysAgo = Math.max(0, S.day - mem.day);
  }

  const sess = dialogSession;
  setBusy(true);
  lastFailed = false;
  $retry.classList.add('hidden');
  setStatus(TEXT.thinking, false);

  const { ok, data } = await callApi({ messages: [], memories: [], initiative: init });
  if (sess !== dialogSession) { busy = false; $send.disabled = false; $input.disabled = false; return; }

  if (ok) {
    history.push({ role: 'npc', text: data.reply });
    addBubble('npc', data.reply, true);
    setStatus('', false);
    World.emote('spark');
    if (mem) { if (p.topic === 'followup') mem.followedUp = true; if (p.topic === 'reminisce') mem.recallDay = S.day; }
    R.pending = null;                              // 主動互動只算一次，冷卻已從觸發那天開始計算
    saveState();
    setWhy(() => L('{n}主動開口（主動互動）。這一輪只是對方說話，不會改變情緒或關係數值。', '{n} spoke first. This turn changes no mood or bond values.'));
    renderAll();
    if (window.Quests) Quests.emit('initiative');
  } else {
    fail(data.error);
  }
  setBusy(false);
  renderMood();
  if (ok && dialogOpen) showEmote(currentExpression(), 1);
}

function send() {
  if (busy || !dialogOpen) return;
  const text = $input.value.trim();
  if (!text) return;
  if (userTurns() >= MAX_USER_TURNS) { setStatus(TEXT.limit, true); return; }
  $input.value = '';
  finishTyping();
  Sound.play('send');
  history.push({ role: 'user', text });
  addBubble('user', text);
  R.turnsSinceRecall += 1;
  requestReply();
}

const LAND_MQ = window.matchMedia('(max-height: 500px) and (orientation: landscape)');
const COARSE_MQ = window.matchMedia('(pointer: coarse)');
let tabBeforeChat = null;
function openDialog() {
  if (dialogOpen) return;
  const near = World.nearestNpc();
  if (!near) return;
  activate(near);                          // 聊天對象就是靠近的這一位
  lastNearest = near;
  renderAll();
  dialogOpen = true;
  document.body.classList.add('chatting');
  // 橫式：右邊分頁欄一直看得到，聊天時自動切到「本輪」，讓回饋即時顯示；關閉後切回原本的分頁
  if (LAND_MQ.matches) {
    const cur = document.querySelector('[data-tab][aria-selected="true"]');
    tabBeforeChat = cur && cur.dataset.tab !== 'why' ? cur.dataset.tab : null;
    const w = document.querySelector('[data-tab="why"]'); if (w) w.click();
  }
  dialogSession += 1;
  keys.clear();
  history = [];
  $log.innerHTML = '';
  addBubble('sys', R.pending ? TEXT.openingInitiative : TEXT.opening);
  $log.lastChild.dataset.key = R.pending ? 'openingInitiative' : 'opening';
  setStatus('', false);
  $retry.classList.add('hidden');
  $dialog.classList.remove('hidden', 'closing');
  Sound.play('open');
  setBusy(false);
  if (!(LAND_MQ.matches && COARSE_MQ.matches)) $input.focus();   // 橫式手機不自動跳出鍵盤，免得一開就蓋掉半個畫面
  if (R.pending) requestInitiative();
}

function closeDialog() {
  if (!dialogOpen) return;
  dialogOpen = false;
  document.body.classList.remove('chatting');
  clearEmote();
  if (tabBeforeChat) { const t = document.querySelector(`[data-tab="${tabBeforeChat}"]`); tabBeforeChat = null; if (t) t.click(); }
  dialogSession += 1;
  history = [];                       // 關閉就清除短期對話紀錄（長期記憶、情緒、關係會保留）
  finishTyping();
  Sound.play('close');
  if (REDUCED) $dialog.classList.add('hidden');
  else $dialog.classList.add('closing');      // 收起動畫播完才真的隱藏（見下方 animationend）
  busy = false;
  $('avatar').classList.remove('thinking');
  World.setThinking(false);
  $send.disabled = false; $input.disabled = false;
  drawAvatar(currentExpression());
}

// =====================================================
// 六、示範面板（只為了 Demo 能在短時間內展示長期變化，規則與真實對話完全相同）
// =====================================================
function demoIntent(intent, intensity) {
  if (dialogOpen) closeDialog();
  const res = processPlayerIntent(intent, intensity);
  saveState();
  explain(res, null, true);
  renderAll();
}
function demoGoodDay(quiet) {
  processPlayerIntent('care', 2);
  processPlayerIntent('companionship', 2);
  return newDay(() => L('（示範）度過了一個有互動的日子。', '(Demo) A day spent together.'), quiet);
}
$('demoSkip').addEventListener('click', () => { if (dialogOpen) closeDialog(); newDay(() => L('（示範）快轉一天，沒有互動。', '(Demo) Skipped a day.')); });
$('demoDay').addEventListener('click', () => { if (dialogOpen) closeDialog(); demoGoodDay(false); });
$('demoWeek').addEventListener('click', () => {
  if (dialogOpen) closeDialog();
  const start = R.stage;
  for (let i = 0; i < 7; i++) demoGoodDay(true);
  saveState();
  renderAll();
  const dp = dateParts(S.day);
  dayTransition(L(`${dp.season}季 ${dp.dom} 日`, `${T(dp.season)} ${dp.dom}`), L('一週過去了', 'A week later'));
  Sound.play('newDay');
  const grew = R.stage > start;
  setTimeout(() => showToast(L(`（示範）7 天後是${dateText(dp)}，關係：`, `(Demo) 7 days later: ${dateText(dp)}. Bond: `) + `${T(REL_STAGES[start].name)} → ${T(REL_STAGES[R.stage].name)}`, grew ? 'heart' : 'sun', { sound: grew ? 'stageUp' : 'notify', hold: 6000 }), REDUCED ? 0 : 900);
  if (grew) setTimeout(() => World.emote('levelup'), 1100);
  pingTab('rel');
  setWhy(() => L('（示範）連續 7 天，每天都有關心與陪伴。可以看到：信任與熟悉度每天都有增加上限，關係階段也是一階一階慢慢升上去。', '(Demo) 7 days of care and company. Trust and familiarity are capped daily, and the bond rises one level at a time.'));
});
$('demoRomance').addEventListener('click', () => {
  const order = [null, 'dating', 'engaged', 'married'];
  R.romance = order[(order.indexOf(R.romance) + 1) % order.length];
  const names = { dating: ['交往中（洋紅愛心）', 'Dating (magenta heart)'], engaged: ['訂婚（紅色愛心）', 'Engaged (red heart)'], married: ['結婚（紅色愛心）', 'Married (red heart)'] };
  saveState(); renderRelationship();
  if (window.Quests) Quests.emit('romance');
  setWhy(() => R.romance
    ? L(`（示範）戀愛狀態：${names[R.romance][0]}。目前只影響愛心顏色，不影響數值。`, `(Demo) Romance status: ${names[R.romance][1]}. Only changes the heart color, not any values.`)
    : L('（示範）戀愛狀態已取消，愛心依好感度顯示。', '(Demo) Romance status cleared; the heart follows affection.'));
});
$('demoHurt').addEventListener('click', () => demoIntent('hurtful', 3));
$('demoApology').addEventListener('click', () => demoIntent('apology', 2));

// =====================================================
// 七、事件與主迴圈
// =====================================================
$send.addEventListener('click', send);
function doRetry() {
  if (busy || !lastFailed) return;
  if (!history.length && R.pending) requestInitiative();
  else if (history.length && history[history.length - 1].role === 'user') requestReply();
}
$input.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  // 連線失敗、輸入框是空的時，Enter = 重新連線；否則 Enter = 傳送
  if (!$input.value.trim() && !$retry.classList.contains('hidden')) doRetry();
  else send();
});
$retry.addEventListener('click', doRetry);
// 焦點不在輸入框／按鈕上時（例如點了對話紀錄），Enter 一樣可以重新連線或傳送
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || !dialogOpen) return;
  const t = e.target && e.target.tagName;
  if (t === 'INPUT' || t === 'BUTTON' || t === 'TEXTAREA' || t === 'SELECT') return;
  e.preventDefault();
  if (!$input.value.trim() && !$retry.classList.contains('hidden')) doRetry();
  else send();
  $input.focus();
});
// 鍵盤開著時，第一下按下去會先讓輸入框失焦、鍵盤收起、版面位移，click 就丟了。
// 所以在 pointerdown 就直接關掉視窗（同時不讓輸入框先失焦），再把鍵盤收起。
(function () {
  const btn = $('closeDialog');
  let byPointer = false;
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); byPointer = true; closeDialog(); $input.blur(); });
  btn.addEventListener('click', () => { if (byPointer) { byPointer = false; return; } closeDialog(); });   // 鍵盤（Enter／空白鍵）操作
})();
$dialog.addEventListener('animationend', (e) => {
  if (e.target === $dialog && $dialog.classList.contains('closing') && !dialogOpen) $dialog.classList.add('hidden');
});
$('talkBtn').addEventListener('click', () => { if (World.nearestNpc()) openDialog(); });
$('sleep').addEventListener('click', () => {
  if (dialogOpen) closeDialog();
  newDay(() => L('你上床睡覺了。', 'You went to bed.'));
  if (window.Quests) Quests.emit('sleep');
});
$('resetSlot').addEventListener('click', () => {
  if (confirm(L(`確定要重設存檔 ${slot} 嗎？所有角色的情緒、關係與記憶都會清除。`, `Reset save ${slot}? Every character’s mood, bond and memories will be erased.`))) resetCurrentSlot();
});
$('slot').addEventListener('change', (e) => {
  if (dialogOpen) closeDialog();
  saveState();
  loadSlot(parseInt(e.target.value, 10));
  relPrev = null;
  saveState();
  renderAll();
  setWhy(() => L(`已切換到存檔 ${slot}。每個存檔、每位角色的情緒、關係與記憶都互相獨立。`, `Switched to save ${slot}. Each save and each character is independent.`));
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
  if (e.code === 'KeyE' && World.nearestNpc()) { e.preventDefault(); openDialog(); }
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); });
window.addEventListener('blur', () => keys.clear());
window.addEventListener('beforeunload', saveState);
document.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') e.target.blur(); });

let lastTime = performance.now();
let lastNearest = null;      // 上一次離玩家最近的角色
let lastWorldDraw = 0;
let lowPower = false;
try { lowPower = localStorage.getItem('shane_lowfx') === '1'; } catch (e) {}
World.setLowPower(lowPower);
const worldDrawMs = () => (lowPower ? 1000 / 15 : 1000 / 30 - 2);
let nearCandidate = null, nearSince = 0;   // 正在靠近的角色與開始靠近的時間
let panelDirty = false, lastPanelAt = 0;
const NEAR_SETTLE_MS = 250;  // 站在某人旁邊這麼久才切換側欄
const PANEL_EVERY_MS = 200;  // 側欄最多每這麼久重畫一次
let lastTalkLabel = '';
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!dialogOpen) {
    tickClock(dt);
    // 走到誰旁邊，側欄就顯示誰的關係、情緒與記憶（只有「最近的人」換了才切換，手動選的會保留）
    const near = World.nearestNpc();
    if (near !== nearCandidate) { nearCandidate = near; nearSince = now; }
    if (near && near !== lastNearest && now - nearSince >= NEAR_SETTLE_MS) {
      lastNearest = near;
      activate(near);
      relPrev = null;                        // 換人了：心的跳動不要沿用上一個人的數字
      affPrev = null;
      panelDirty = true;
    }
  }
  // 面板更新放在走路停下來之後（最多每 200ms 一次），避免走路時一直重排
  if (panelDirty && !dialogOpen && now - lastPanelAt >= PANEL_EVERY_MS) {
    panelDirty = false;
    lastPanelAt = now;
    renderAll();
  }
  const dp = dateParts(S.day);
  World.setEnv(S.minutes + (dialogOpen ? 0 : clockAccum / REAL_SECONDS_PER_TICK * 10), dp.seasonIdx);
  World.update(dt, keys, dialogOpen);        // 對話時人物不動，但風、粒子、表情動畫照常
  Sound.setEnv(S.minutes, dp.seasonIdx, dialogOpen);
  Sound.tick(dt);
  // 場景最多每秒畫 30 次（像素風不需要更高）；移動、計時、音效仍然每幀更新
  if (now - lastWorldDraw >= worldDrawMs()) { lastWorldDraw = now; World.draw(dialogOpen); }
  $('talkBtn').disabled = dialogOpen || !World.nearestNpc();
  const label = L('對話 (E)', 'Talk (E)') + (R.pending ? ' ！' : '');
  if (label !== lastTalkLabel) { $('talkBtn').textContent = label; lastTalkLabel = label; }
  requestAnimationFrame(frame);
}

World.onStep = (ground) => Sound.play('step', ground);
World.onPeep = () => Sound.play('peep');

// ----- 角色選單（頂部）：手動切換側欄看的角色 -----
function buildNpcPicker() {
  const sel = $('npcPick');
  const cur = activeNpc || NPC_LIST[0].id;
  sel.innerHTML = '';
  NPC_LIST.forEach((d) => {
    const o = document.createElement('option');
    o.value = d.id;
    o.textContent = L(d.zh, d.en);
    sel.appendChild(o);
  });
  sel.value = cur;
}
$('npcPick').addEventListener('change', (e) => {
  if (dialogOpen) { e.target.value = activeNpc; return; }
  activate(e.target.value);
  relPrev = null;
  renderAll();
  e.target.blur();
});

// ----- 啟動 -----
(function start() {
  let initial = 1;
  try { initial = parseInt(localStorage.getItem(SLOT_KEY), 10) || 1; } catch (e) {}
  if (![1, 2, 3].includes(initial)) initial = 1;
  $('slot').value = String(initial);
  buildNpcPicker();
  loadSlot(initial);
  applyLang();
  renderAll();
  setWhy(whyFn);
  $('langBtn').addEventListener('click', () => {
    LANG = LANG === 'en' ? 'zh' : 'en';
    try { localStorage.setItem('shane_lang', LANG); } catch (e) {}
    applyLang();
    relPrev = null;
    renderAll();
    setWhy(whyFn);
    buildNpcPicker();
    window.syncSoundButton();
    $log.querySelectorAll('[data-key]').forEach((el) => { el.firstChild.textContent = TEXT[el.dataset.key]; });
    setStatus(busy ? TEXT.thinking : '', false);
  });
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', x === b));
    document.querySelectorAll('[data-page]').forEach((p) => { p.hidden = p.dataset.page !== b.dataset.tab; });
    renderPanel(b.dataset.tab);            // 切到的分頁要更新成目前這位角色的內容
  }));
  requestAnimationFrame(frame);
})();
