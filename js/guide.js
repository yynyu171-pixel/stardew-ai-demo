// 開場卡、新手引導、觸控方向鍵
(function () {
  const intro = $('intro'), card = $('guide'), side = document.querySelector('.side');
  const mobile = window.matchMedia('(max-width: 800px) and (min-height: 501px), (max-height: 500px) and (orientation: landscape)');
  const tab = (k) => document.querySelector(`[data-tab="${k}"]`);
  let step = -1, seen = new Set(), weekDone = false, marked = [], dayAtStep = 0;

  const STEPS = [
    { text: () => L('歡迎！先走到一位角色旁邊。用鍵盤的 WASD 或方向鍵移動；手機請按畫面上的方向鈕。', 'Welcome! First, walk up to someone. Use WASD or the arrow keys; on a phone, use the on-screen buttons.'),
      done: () => World.nearestNpc() !== null || dialogOpen },
    { text: () => L('靠近之後，按鍵盤的 E（或畫面上的「對話」按鈕），就能和對方說話。', 'When you are close, press E (or the Talk button) to start talking.'),
      hl: () => ['#talkBtn'], done: () => dialogOpen },
    { text: () => L('像跟朋友聊天一樣打字就好，不用想太多。第一次可以按「帶入範例句」，再按「傳送」。AI 連不上的話，按「下一步」。', 'Just type like you would to a friend. For your first time, press “Use an example”, then Send. If the AI can’t connect, press Next.'), hl: () => ['#input'],
      done: () => history.some((m) => m.role === 'user') && history[history.length - 1].role === 'npc' },
    { text: () => L('看頭像旁邊的小愛心：它是「好感度」，從灰色開始，最多 10 顆。你對對方越好，愛心就越大、顏色也會變（灰→黃→綠→粉紅）。', 'See the small heart by their portrait: that is “Affection”, up to 10. The kinder you are, the bigger it grows and its color changes (gray → yellow → green → pink).'),
      hl: () => ['#mdot'] },
    { text: () => mobile.matches ? L('關閉對話，點上方的「本輪」，可以看到這一句話造成了什麼變化。', 'Close the chat and open “Turn” to see what your message changed.') : L('看右下角「這一輪發生了什麼」，它會告訴你剛剛那句話造成了什麼變化。', 'Check “What happened this turn” at the bottom right to see what your message changed.'),
      hl: () => [mobile.matches ? '[data-tab="why"]' : '.whybox'] },
    { text: () => L('點「關係」分頁：這裡的 10 顆心就是好感度，和頭像旁的愛心數量、顏色都一樣。再點一下「情緒」和「記憶」分頁，看看對方的心情，以及對方記住了什麼。', 'Open the Bond tab: its 10 hearts are the same Affection as the portrait heart (same count, same color). Then open Mood and Memory to see how they feel and what they remember.'),
      hl: () => ['[data-tab="rel"]', '[data-tab="mood"]', '[data-tab="mem"]'], done: () => seen.has('rel') && seen.has('mood') && seen.has('mem') },
    { text: () => L('好感度要慢慢累積，每天有上限，所以別急。聊完可以按「睡覺」跳到隔天，明天再來找對方聊。', 'Affection builds slowly, with a daily limit, so no rush. When you finish, press Sleep to skip to the next day and visit them again.'),
      hl: () => ['#sleep'], done: () => S.day > dayAtStep },
    { text: () => L('（選擇性）想快點看到成長？關閉對話，到「示範」分頁按「示範 7 天」。這會改變目前存檔，之後可在「記憶」分頁重設。不想試就按「下一步」。', '(Optional) Want to see growth faster? Close the chat, open Demo and press “Demo 7 days”. This changes the current save; you can reset it in Memory. Press Next to skip.'),
      hl: () => ['[data-tab="demo"]', '#demoWeek'], done: () => weekDone },
    { text: () => L('完成！按「完成」之後，左上角會出現任務欄，帶你試試剛剛沒提到的功能。想重看說明，隨時按右上角的「？」。', 'Done! After you press Finish, a quest list appears at the top left with things the guide didn’t cover. Press “？” any time to replay this.'), hl: () => ['#helpBtn'] }
  ];

  function clearMarks() { marked.forEach((el) => el.classList.remove('hl')); marked = []; }
  function end(toQuests) { step = -1; $('helpBtn').disabled = false; clearMarks(); card.classList.add('hidden'); document.body.classList.remove('guiding'); if (toQuests === true && window.Quests) Quests.open(true); }
  function go(n) {
    if (n >= STEPS.length) { try { localStorage.setItem('shane_guide_done', '1'); } catch (e) {} return end(true); }
    step = n; seen = new Set(); weekDone = false; dayAtStep = S.day;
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
    $('helpBtn').disabled = last;   // 最後一步先按「完成」；「？」只是提示位置，這時不能點，免得跳出新視窗
    clearMarks();
    marked = (s.hl ? s.hl() : []).map((q) => document.querySelector(q)).filter(Boolean);
    marked.forEach((el) => el.classList.add('hl'));
  }
  setInterval(() => {
    if (step < 0 || intro.open) return;
    if (STEPS[step].done && STEPS[step].done()) { Sound.play('pip'); go(step + 1); } else render();
  }, 300);

  $('guideNext').addEventListener('click', () => go(step + 1));
  $('guideEnd').addEventListener('click', () => end(true));
  $('guideFill').addEventListener('click', () => {
    $('input').value = L('你今天看起來很累，還好嗎？', 'You look tired today. Are you okay?');
    $('input').focus();
  });
  $('demoWeek').addEventListener('click', () => { weekDone = true; });

  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    side.dataset.view = b.dataset.tab; seen.add(b.dataset.tab);
  }));
  mobile.addEventListener('change', () => { if (!mobile.matches && side.dataset.view === 'why') tab('rel').click(); });

  function openIntro() { end(false); if (dialogOpen) closeDialog(); keys.clear(); intro.showModal(); }
  intro.addEventListener('close', () => { try { localStorage.setItem('shane_intro_seen', '1'); } catch (e) {} if (step < 0 && window.Quests) Quests.open(true); });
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
  if (firstVisit) openIntro(); else if (window.Quests) Quests.open(false);
})();
