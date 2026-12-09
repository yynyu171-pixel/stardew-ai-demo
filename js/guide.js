// 開場卡、新手引導、觸控方向鍵
(function () {
  const intro = $('intro'), card = $('guide'), side = document.querySelector('.side');
  const mobile = window.matchMedia('(max-width: 800px) and (min-height: 501px), (max-height: 500px) and (orientation: landscape)');
  const tab = (k) => document.querySelector(`[data-tab="${k}"]`);
  let step = -1, seen = new Set(), weekDone = false, marked = [];

  const STEPS = [
    { text: () => L('走到謝恩旁邊（WASD、方向鍵或畫面上的按鈕）。', 'Walk up to Shane (WASD, arrow keys or on-screen buttons).'),
      done: () => World.nearShane() || dialogOpen },
    { text: () => L('按 E 或「對話」按鈕開始聊天。', 'Press E or the Talk button.'), hl: () => ['#talkBtn'], done: () => dialogOpen },
    { text: () => L('試著關心他。AI 連不上的話，直接按「下一步」。', 'Show him you care. If the AI can’t connect, press Next.'), hl: () => ['#input'],
      done: () => history.some((m) => m.role === 'user') && history[history.length - 1].role === 'npc' },
    { text: () => mobile.matches ? L('關閉對話，點「本輪」看發生了什麼。', 'Close the chat and open “Turn” to see what happened.') : L('看右下角「這一輪發生了什麼」。', 'Check “What happened this turn” at the bottom right.'),
      hl: () => [mobile.matches ? '[data-tab="why"]' : '.whybox'] },
    { text: () => L('點「情緒」和「記憶」分頁，看看有什麼變化。', 'Open the Mood and Memory tabs to see changes.'),
      hl: () => ['[data-tab="mood"]', '[data-tab="mem"]'], done: () => seen.has('mood') && seen.has('mem') },
    { text: () => L('關閉對話，到「示範」分頁按「示範 7 天」。這會改變目前存檔，之後可在「記憶」分頁重設。', 'Close the chat, open Demo and press “Demo 7 days”. This changes the current save; you can reset it in Memory.'),
      hl: () => ['[data-tab="demo"]', '#demoWeek'], done: () => weekDone },
    { text: () => L('完成！到「關係」分頁看看成長。按「？」可以重看。', 'Done! See your progress in the Bond tab. Press “？” to replay.'), hl: () => ['[data-tab="rel"]'] }
  ];

  function clearMarks() { marked.forEach((el) => el.classList.remove('hl')); marked = []; }
  function end() { step = -1; clearMarks(); card.classList.add('hidden'); document.body.classList.remove('guiding'); }
  function go(n) {
    if (n >= STEPS.length) return end();
    step = n; seen = new Set(); weekDone = false;
    card.classList.remove('hidden'); document.body.classList.add('guiding');
    render();
  }
  function render() {
    const s = STEPS[step], last = step === STEPS.length - 1;
    const text = `${step + 1}/${STEPS.length}　${s.text()}`;
    if ($('guideText').textContent !== text) $('guideText').textContent = text;
    const labels = { guideFill: L('帶入範例句', 'Use an example'), guideNext: last ? L('完成', 'Finish') : L('下一步', 'Next'), guideEnd: L('跳過引導', 'Skip') };
    Object.keys(labels).forEach((id) => { if ($(id).textContent !== labels[id]) $(id).textContent = labels[id]; });
    $('guideFill').classList.toggle('hidden', step !== 2 || !dialogOpen);
    $('guideEnd').classList.toggle('hidden', last);
    clearMarks();
    marked = (s.hl ? s.hl() : []).map((q) => document.querySelector(q)).filter(Boolean);
    marked.forEach((el) => el.classList.add('hl'));
  }
  setInterval(() => {
    if (step < 0 || intro.open) return;
    if (STEPS[step].done && STEPS[step].done()) { Sound.play('pip'); go(step + 1); } else render();
  }, 300);

  $('guideNext').addEventListener('click', () => go(step + 1));
  $('guideEnd').addEventListener('click', end);
  $('guideFill').addEventListener('click', () => {
    $('input').value = L('你今天看起來很累，還好嗎？', 'You look tired today. Are you okay?');
    $('input').focus();
  });
  $('demoWeek').addEventListener('click', () => { weekDone = true; });

  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    side.dataset.view = b.dataset.tab; seen.add(b.dataset.tab);
  }));
  mobile.addEventListener('change', () => { if (!mobile.matches && side.dataset.view === 'why') tab('rel').click(); });

  function openIntro() { end(); if (dialogOpen) closeDialog(); keys.clear(); intro.showModal(); }
  intro.addEventListener('close', () => { try { localStorage.setItem('shane_intro_seen', '1'); } catch (e) {} });
  $('helpBtn').addEventListener('click', openIntro);
  $('startGuide').addEventListener('click', () => { intro.close(); go(0); });
  $('skipIntro').addEventListener('click', () => intro.close());
  $('introLang').addEventListener('click', () => $('langBtn').click());
  window.addEventListener('keydown', (e) => { if (intro.open) e.stopPropagation(); }, true);

  const dpad = document.querySelector('.dpad');
  if (dpad) {
    // 長按不要選取文字、不要跳出系統選單
    ['contextmenu', 'selectstart', 'dragstart'].forEach((t) => dpad.addEventListener(t, (e) => e.preventDefault()));
    dpad.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  }
  document.querySelectorAll('.dpad button').forEach((b) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) {} if (!dialogOpen) keys.add(b.dataset.key); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => b.addEventListener(t, () => keys.delete(b.dataset.key)));
  });

  let firstVisit = true;
  try { firstVisit = !localStorage.getItem('shane_intro_seen'); } catch (e) {}
  if (firstVisit) openIntro();
})();
