// 手機版：讓對話框跟著鍵盤彈出後的「可見區域」調整大小
(function () {
  const vv = window.visualViewport;
  const input = $('input');
  // 點「傳送」時不讓輸入框失焦，鍵盤才不會收起
  $('send').addEventListener('pointerdown', (e) => e.preventDefault());
  $('closeDialog').addEventListener('click', () => input.blur());
  if (!vv) return;
  const root = document.documentElement;
  function fit() {
    root.style.setProperty('--vvh', `${vv.height}px`);
    root.style.setProperty('--vvt', `${vv.offsetTop}px`);
    // 可見高度偏矮（鍵盤開啟）時改用精簡版面
    document.body.classList.toggle('kb', document.activeElement === input && vv.height < 520);
    $('log').scrollTop = $('log').scrollHeight;
  }
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  input.addEventListener('focus', fit);
  input.addEventListener('blur', fit);
  fit();
})();
