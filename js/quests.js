// 任務欄：引導結束後出現在畫面左上角，帶玩家實際體驗各項功能
// 看完新手引導的人只看到「引導沒教到的任務」；跳過引導的人才會多出 guide: true 的那幾項
(function () {
  const box = $('quests');
  const KEY = 'shane_quests_', GKEY = 'shane_quests_global';
  const mobile = window.matchMedia('(max-width: 800px) and (min-height: 501px), (max-height: 500px) and (orientation: landscape)');
  const has = (a, id) => a.indexOf(id) >= 0;
  const CAT = { chat: ['對話', 'Chat'], mood: ['情緒', 'Mood'], mem: ['記憶', 'Memory'], bond: ['關係', 'Bond'], ui: ['介面', 'Extras'] };

  // check：靠目前存檔狀態判斷（讀檔時會自動打勾）；tab：點分頁；global：不分存檔；其餘由事件觸發
  const QUESTS = [
    { id: 'near', guide: true, cat: 'chat', hl: ['#world'], check: () => World.nearestNpc() !== null || dialogOpen,
      zh: '走到角色旁邊', en: 'Walk up to someone',
      hz: () => '用 WASD／方向鍵移動；手機請按畫面上的方向鈕。', he: () => 'Move with WASD or the arrow keys; on a phone, use the on-screen buttons.' },
    { id: 'talk', guide: true, cat: 'chat', hl: ['#talkBtn'],
      zh: '和角色說句話', en: 'Say something to them',
      hz: () => '靠近後按 E（或「對話」鈕），輸入文字再傳送。', he: () => 'Press E (or Talk) when close, type, then Send.',
      xz: '嗨，今天過得怎麼樣？', xe: 'Hi, how was your day?' },
    { id: 'care', guide: true, cat: 'mood', hl: ['#input'],
      zh: '關心對方一下', en: 'Show them you care',
      hz: () => '說句關心對方的話，再看頭像旁的愛心。', he: () => 'Say something caring, then watch the heart by their portrait.',
      xz: '你今天看起來很累，還好嗎？', xe: 'You look tired today. Are you okay?' },
    { id: 'mood', guide: true, cat: 'mood', tab: 'mood', hl: ['[data-tab="mood"]'],
      zh: '看看對方的心情', en: 'Check their mood',
      hz: () => '點「情緒」分頁，看你剛剛的話讓對方心情怎麼變。', he: () => 'Open the Mood tab to see how your words changed their mood.' },
    { id: 'mem', cat: 'mem', hl: ['#input'],
      zh: '讓對方記住一件事', en: 'Let them remember something',
      hz: () => '告訴對方你的一件事或煩惱。閒聊不會被記住。', he: () => 'Tell them something about you or a worry. Small talk isn’t kept.',
      xz: '我最近學校專題壓力很大', xe: 'My school project is stressing me out lately.' },
    { id: 'memtab', guide: true, cat: 'mem', tab: 'mem', hl: ['[data-tab="mem"]'],
      zh: '看對方記住了什麼', en: 'See what they remember',
      hz: () => '點「記憶」分頁。不想留的記憶可以刪除。', he: () => 'Open the Memory tab. You can delete any memory you don’t want kept.' },
    { id: 'recall', cat: 'mem', hl: ['#input'],
      zh: '問對方還記不記得', en: 'Ask if they remember',
      hz: () => '再開啟對話，問對方還記不記得。對方只會根據真的存在的記憶回答。', he: () => 'Open the chat again and ask if they remember. They only answer from memories that really exist.',
      xz: '你還記得我之前說的事嗎？', xe: 'Do you remember what I told you earlier?' },
    { id: 'joke', cat: 'mood', hl: ['#input'],
      zh: '開個小玩笑', en: 'Crack a small joke',
      hz: () => '說句輕鬆的玩笑。玩笑和普通閒聊不會改變情緒數值，可以看「這一輪發生了什麼」。', he: () => 'Say something light. Jokes and small talk don’t change mood values; check “What happened this turn”.',
      xz: '我剛剛被自己的影子嚇到，結果它比我先到家。', xe: 'I got scared by my own shadow, and it still beat me home.' },
    { id: 'heart', guide: true, cat: 'bond', hl: ['#mdot', '[data-tab="rel"]'], check: () => affectionHearts() >= 2,
      zh: '讓愛心變黃', en: 'Turn the heart yellow',
      hz: () => '多關心、陪伴對方，好感度到 2 顆，愛心就從灰色變黃。', he: () => 'Keep caring. At 2 hearts of Affection, the heart turns from gray to yellow.' },
    { id: 'sleep', guide: true, cat: 'bond', hl: ['#sleep'],
      zh: '睡一覺，隔天再聊', en: 'Sleep, then chat again tomorrow',
      hz: () => st.slept ? '新的一天了！再去找角色說句話。' : '按「睡覺」跳到隔天，然後再找對方聊。',
      he: () => st.slept ? 'A new day! Go talk to them again.' : 'Press Sleep to skip to tomorrow, then talk to them again.' },
    { id: 'hurt', cat: 'mood', hl: ['[data-tab="demo"]', '#demoHurt'],
      zh: '看對方被傷到的反應', en: 'See how they react to hurt',
      hz: () => '不用真的說重話：到「示範」分頁按「說了傷人的話」，看情緒變化與不滿升高。', he: () => 'No need to be mean for real: open the Demo tab and press “say something hurtful” to see mood and resentment change.' },
    { id: 'apology', cat: 'bond', hl: ['[data-tab="demo"]', '#demoApology', '#input'],
      zh: '向對方道歉', en: 'Apologize to them',
      hz: () => '真心道歉（對話或示範分頁都可以）。道歉只會減少不滿，不會立刻被原諒，也不會直接增加信任。', he: () => 'Apologize sincerely (in chat or from the Demo tab). It lowers resentment but isn’t forgiven instantly and doesn’t add trust by itself.',
      xz: '對不起，剛剛我不該那樣說你。', xe: 'I’m sorry. I shouldn’t have said that to you.' },
    { id: 'reconcile', cat: 'bond', hl: ['[data-tab="demo"]', '#demoDay'], check: () => R.milestones && R.milestones.reconcile !== undefined,
      zh: '和對方和解', en: 'Make up with them',
      hz: () => '吵架後連續幾天關心與陪伴（可用「示範一天」），不滿降到夠低就會出現「和解」共同回憶。', he: () => 'After a fight, keep caring for a few days (try “Demo day”). Once resentment is low enough, a “reconciled” shared moment appears.' },
    { id: 'stage', cat: 'bond', hl: ['[data-tab="rel"]', '[data-tab="demo"]'], check: () => R.stage >= 1,
      zh: '和角色成為「認識」的朋友', en: 'Become “Acquaintance” with someone',
      hz: () => '連續幾天都聊聊，關係會一階一階往上升（一天最多升一階）。想快一點可用「示範」分頁。', he: () => 'Chat over a few days; the bond rises one level at a time (max one per day). The Demo tab can speed this up.' },
    { id: 'initiative', cat: 'bond', hl: ['#talkBtn', '[data-tab="demo"]', '#demoSkip'],
      zh: '讓角色主動開口', en: 'Let someone speak first',
      hz: () => '關係到「認識」後，好幾天沒互動（可用「快轉一天」），對方頭上會出現「！」，走近按 E 就能聽對方開口。', he: () => 'At “Acquaintance” or higher, skip a few days without talking (use “Skip a day”). A “!” appears over them; press E to hear them out.' },
    { id: 'delmem', cat: 'mem', hl: ['[data-tab="mem"]'],
      zh: '刪掉一則記憶', en: 'Delete a memory',
      hz: () => '到「記憶」分頁刪掉一則。你可以決定角色記得什麼。', he: () => 'Open the Memory tab and delete one. You decide what they remember.' },
    { id: 'romance', global: true, cat: 'bond', hl: ['[data-tab="demo"]', '#demoRomance'],
      zh: '切換戀愛狀態', en: 'Cycle romance status',
      hz: () => '到「示範」分頁按「切換戀愛狀態」，看頭像旁愛心變成洋紅、紅色。只影響顏色，不影響數值。', he: () => 'In the Demo tab press “cycle romance status” to turn the heart magenta, then red. Color only; no values change.' },
    { id: 'lang', global: true, cat: 'ui', hl: ['#langBtn'],
      zh: '切換成英文', en: 'Switch the language',
      hz: () => '按右上角的語言鈕，介面、說明與角色的台詞都會切換。', he: () => 'Press the language button at the top right to switch the UI and the characters’ lines.' },
    { id: 'sound', global: true, cat: 'ui', hl: ['#soundBtn'],
      zh: '調整設定', en: 'Open the settings',
      hz: () => '點右上角的齒輪圖示，可以調音樂、音效、全部靜音（M），也能改字體大小。', he: () => 'Click the gear icon at the top right to adjust music, effects, mute (M), or change the text size.' },
    { id: 'slot', global: true, cat: 'ui', hl: ['#slot'],
      zh: '換一個存檔欄位', en: 'Switch to another save slot',
      hz: () => '每個存檔的情緒、關係與記憶互相獨立，可以試試不同的相處方式。', he: () => 'Each save has its own mood, bond and memories, so you can try different ways of treating them.' }
  ];

  const guideDone = () => { try { return localStorage.getItem('shane_guide_done') === '1'; } catch (e) { return false; } };
  const list = () => QUESTS.filter((q) => !(q.guide && guideDone()));

  let st = { done: [], slept: false };
  let G = [];
  let curSlot = null, active = false, announced = false, expanded = null, quiet = true, hlTimer = null;
  const isDone = (id) => has(st.done, id) || has(G, id);

  function load() {
    st = { done: [], slept: false };
    const ok = (id) => QUESTS.some((q) => q.id === id);
    try {
      const d = JSON.parse(localStorage.getItem(KEY + slot) || 'null');
      if (d && Array.isArray(d.done)) st = { done: d.done.filter(ok), slept: !!d.slept };
      const g = JSON.parse(localStorage.getItem(GKEY) || 'null');
      G = Array.isArray(g) ? g.filter(ok) : [];
    } catch (e) { G = []; }
  }
  function save() {
    try { localStorage.setItem(KEY + slot, JSON.stringify(st)); localStorage.setItem(GKEY, JSON.stringify(G)); } catch (e) {}
  }
  const isExpanded = () => (expanded === null ? false : expanded);
  const current = () => list().find((q) => !isDone(q.id));

  function complete(id, silent) {
    if (!active || isDone(id)) return;
    const q = QUESTS.find((x) => x.id === id);
    if (!q) return;
    (q.global ? G : st.done).push(id); save();
    if (!list().some((x) => x.id === id)) return;   // 引導已教過的項目：只記錄，不通知
    if (!silent) {
      const all = list().every((x) => isDone(x.id));
      showToast(L('任務完成：', 'Quest complete: ') + L(q.zh, q.en), 'star', { sound: 'stageUp' });
      if (all) setTimeout(() => showToast(L('全部任務完成！你已經體驗過所有功能，接下來自由和角色相處吧。', 'All quests done! You’ve tried every feature. Enjoy your time with them.'), 'heart', { sound: 'stageUp', hold: 6000 }), 500);
    }
    render(id);
  }

  function pulse(q) {
    document.querySelectorAll('.hl.qhl').forEach((el) => el.classList.remove('hl', 'qhl'));
    clearTimeout(hlTimer);
    (q.hl || []).forEach((s) => { const el = document.querySelector(s); if (el && !el.classList.contains('hl')) el.classList.add('hl', 'qhl'); });
    hlTimer = setTimeout(() => document.querySelectorAll('.hl.qhl').forEach((el) => el.classList.remove('hl', 'qhl')), 2600);
  }

  function render(justDone) {
    if (!active) return;
    const vis = list(), n = vis.filter((q) => isDone(q.id)).length, total = vis.length, cur = current(), open = isExpanded();
    box.classList.toggle('min', !open);
    box.classList.toggle('alldone', !cur);
    box.innerHTML = '';
    const head = document.createElement('button');
    head.type = 'button'; head.className = 'q-head';
    head.setAttribute('aria-expanded', open ? 'true' : 'false');
    head.innerHTML = '<span class="q-title"></span><span class="q-count"></span><span class="q-tog" aria-hidden="true"></span>';
    head.children[0].textContent = L('任務', 'Quests');
    head.children[1].textContent = `${n}／${total}`;
    head.children[2].textContent = open ? '▾' : '▸';
    head.addEventListener('click', () => { expanded = !isExpanded(); render(); });
    const bar = document.createElement('div'); bar.className = 'q-bar';
    const rf = document.createElement('button');
    rf.type = 'button'; rf.className = 'q-refresh'; rf.textContent = '↻';
    rf.title = L('全部刷新（存檔、記憶、任務、引導），回到新手引導選擇', 'Reset everything (saves, memories, quests, tutorial) and go back to the tutorial choice');
    rf.setAttribute('aria-label', rf.title);
    rf.addEventListener('click', (e) => { e.stopPropagation(); restart(); });
    bar.appendChild(head); bar.appendChild(rf); box.appendChild(bar);

    const ul = document.createElement('ul'); ul.className = 'q-list';
    vis.forEach((q) => {
      const done = isDone(q.id), isCur = cur && cur.id === q.id;
      if (!open && !isCur) return;
      const li = document.createElement('li');
      li.className = (done ? 'done ' : '') + (isCur ? 'cur ' : '') + (justDone === q.id ? 'flash' : '');
      const mark = document.createElement('span'); mark.className = 'q-box'; mark.textContent = done ? '✓' : '';
      const body = document.createElement('div'); body.className = 'q-body';
      const name = document.createElement('div'); name.className = 'q-name';
      const tag = document.createElement('span'); tag.className = 'q-cat'; tag.textContent = L(CAT[q.cat][0], CAT[q.cat][1]);
      name.appendChild(tag); name.appendChild(document.createTextNode(L(q.zh, q.en)));
      body.appendChild(name);
      if (isCur) {
        const hint = document.createElement('div'); hint.className = 'q-hint'; hint.textContent = L(q.hz(), q.he());
        const skip = document.createElement('button'); skip.type = 'button'; skip.className = 'q-skip'; skip.textContent = L('略過', 'Skip');
        skip.addEventListener('click', (e) => { e.stopPropagation(); complete(q.id, true); });
        body.appendChild(hint);
        if (q.xz) {
          const ex = document.createElement('div'); ex.className = 'q-ex';
          ex.textContent = L('例：「' + q.xz + '」', 'e.g. “' + q.xe + '”');
          body.appendChild(ex);
        }
        body.appendChild(skip);
        li.title = L('點一下，標出要操作的位置', 'Click to highlight where to act');
        li.addEventListener('click', () => pulse(q));
      }
      li.appendChild(mark); li.appendChild(body);
      ul.appendChild(li);
    });
    if (!cur) {
      const done = document.createElement('li'); done.className = 'cur alldone-msg';
      done.textContent = L('全部完成！繼續和角色相處吧。', 'All done! Keep spending time with them.');
      ul.innerHTML = ''; if (open) ul.appendChild(done);
    }
    box.appendChild(ul);
    updateHeight();
  }

  // 刷新：全部重來——清掉所有存檔（3 個欄位的好感度、情緒、記憶）、任務進度與「看過引導」記錄，回到一開始的引導選擇
  function restart() {
    if (!confirm(L('要全部刷新嗎？\n所有存檔（存檔 1～3）的好感度、情緒、記憶，以及任務與新手引導進度都會清除，無法復原。', 'Reset everything?\nAll saves (1–3) — affection, mood and memories — plus quest and tutorial progress will be erased. This cannot be undone.'))) return;
    try {
      Object.keys(localStorage).filter((k) => k.indexOf('shane_save_v2_slot') === 0).forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
    if (typeof resetCurrentSlot === 'function') resetCurrentSlot();   // 目前存檔的記憶體資料也一併清空並重寫
    try {
      Object.keys(localStorage).filter((k) => k.indexOf(KEY) === 0 || k === GKEY).forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem('shane_guide_done');
    } catch (e) {}
    st = { done: [], slept: false }; G = [];
    active = false; announced = false; expanded = null; quiet = true;
    document.querySelectorAll('.hl.qhl').forEach((el) => el.classList.remove('hl', 'qhl'));
    box.classList.add('hidden'); box.innerHTML = '';
    document.documentElement.style.setProperty('--quest-h', '0px');
    $('helpBtn').click();   // 跳出「開始新手引導／直接玩」
  }

  function updateHeight() {
    const h = active && !box.classList.contains('hidden') && box.offsetParent !== null ? box.offsetHeight + 6 : 0;
    document.documentElement.style.setProperty('--quest-h', h + 'px');
  }

  function open(announce) {
    if (active) { render(); return; }
    active = true; curSlot = slot; load(); quiet = true;
    box.classList.remove('hidden');
    if (!REDUCED) { box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); }
    poll(); render();
    if (announce && !announced) {
      announced = true;
      setTimeout(() => showToast(guideDone()
        ? L('左上角出現了任務欄，帶你試試引導裡沒提到的功能。', 'A quest list appeared at the top left. It covers what the guide didn’t.')
        : L('左上角出現了任務欄。照著任務玩，就能體驗所有功能。', 'A quest list appeared at the top left. Follow it to try every feature.'), 'star', { sound: 'stageUp', hold: 6000 }), REDUCED ? 0 : 600);
    }
  }

  function poll() {
    if (!active) return;
    if (slot !== curSlot) { curSlot = slot; load(); quiet = true; render(); }
    let changed = false;
    QUESTS.forEach((q) => {
      if (q.check && !isDone(q.id) && q.check()) { complete(q.id, quiet); changed = true; }
    });
    // 讀檔時已經有進度的任務直接打勾（不跳通知）
    if (quiet) {
      if (!isDone('mem') && memories.length > 0) complete('mem', true);
      if (!isDone('romance') && R.romance) complete('romance', true);
    }
    quiet = false;
    updateHeight();
    if (changed) render();
  }

  const RECALL = /記得|之前|上次|以前|還記|聊過|說過|告訴過|remember|earlier|last time|before/i;
  function emit(type, d) {
    if (!active) return;
    if (type === 'intent') {
      if (d.intent === 'care' || d.intent === 'companionship') complete('care');
      if (d.intent === 'joking') complete('joke');
      if (d.intent === 'hurtful') complete('hurt');
      if (d.intent === 'apology') complete('apology');
    } else if (type === 'chat') {
      const wasSlept = st.slept;
      complete('talk');
      if (d && d.mem && (d.mem.action === 'saved' || d.mem.action === 'merged')) complete('mem');
      const last = history.slice().reverse().find((m) => m.role === 'user');
      if (last && RECALL.test(last.text) && memories.length > 0) complete('recall');
      if (wasSlept) complete('sleep');
    } else if (type === 'sleep') {
      st.slept = true; save(); render();
    } else if (type === 'initiative') complete('initiative');
    else if (type === 'delmem') complete('delmem');
    else if (type === 'romance') complete('romance');
    else if (type === 'reset') {
      st = { done: [], slept: false }; save(); quiet = true; render();
    }
  }

  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    if (!active) return;
    QUESTS.forEach((q) => { if (q.tab && q.tab === b.dataset.tab) complete(q.id); });
  }));
  $('langBtn').addEventListener('click', () => { complete('lang'); render(); });
  $('soundBtn').addEventListener('click', () => complete('sound'));
  $('slot').addEventListener('change', () => complete('slot'));
  mobile.addEventListener('change', () => { expanded = null; render(); });
  if (window.ResizeObserver) new ResizeObserver(updateHeight).observe(box);
  setInterval(poll, 400);

  // 目前要完成的任務 id（沒有或全部完成時為 null），給「隨機句子」按鈕用
  window.Quests = { open, emit, render, currentId: () => { const c = current(); return c ? c.id : null; } };
})();
