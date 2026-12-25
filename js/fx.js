// =====================================================
// 畫面效果：像素小圖示、左上角通知框、愛心好感度、
// 「這一輪發生了什麼」入場動畫、分頁提醒點、換日轉場、聲音設定
// =====================================================
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const Pix = (function () {
  // 字元格子 → SVG（每格 1 單位，crispEdges 保持像素感）
  function grid(rows, pal) {
    const h = rows.length, w = rows[0].length;
    let r = '';
    rows.forEach((row, y) => {
      for (let x = 0; x < w; x++) {
        const c = pal[row[x]];
        if (c) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`;
      }
    });
    return `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${r}</svg>`;
  }
  // 由填色遮罩自動加上外框
  function outlined(mask, fillFn, outline) {
    const h = mask.length + 2, w = mask[0].length + 2;
    const at = (x, y) => y >= 0 && y < mask.length && x >= 0 && x < mask[0].length && mask[y][x] !== '.';
    const rows = [];
    for (let y = -1; y < h - 1; y++) {
      let row = '';
      for (let x = -1; x < w - 1; x++) {
        if (at(x, y)) row += fillFn(x, y);
        else row += (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) ? 'o' : '.';
      }
      rows.push(row);
    }
    return rows;
  }
  const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  const BROKEN = ['.XX.XX.', 'XXX.XXX', 'XX.XXXX', '.XX.XX.', '..X.X..', '...X...'];
  const heartRows = (mask) => outlined(mask, (x, y) => (x === 1 && y === 1 ? 'w' : (y >= 3 && (x <= 2 || y >= 4)) ? 'd' : 'f'), 'o');

  const S = {
    heart: (f, d) => grid(heartRows(HEART), { o: '#5b2a1a', f, d, w: '#fff6f0' }),
    heartEmpty: () => grid(heartRows(HEART), { o: '#8b5a2b', f: '#d9b97a', d: '#c9a26a', w: '#e8cf98' }),
    broken: (f, d) => grid(heartRows(BROKEN), { o: '#2e1a3a', f, d, w: '#f0e0ff' }),
    star: () => grid(['....o....', '...oYo...', 'oooYYYooo', 'oYYYWYYYo', '.oYYYYYo.', '..oYYYo..', '.oYYoYYo.', 'oYoo.ooYo', 'oo.....oo'],
      { o: '#8b5a2b', Y: '#f4c430', W: '#fff6d8' }),
    sun: () => grid(['....Y....', '.Y.....Y.', '...OOO...', '..OYYYO..', 'Y.OYWYO.Y', '..OYYYO..', '...OOO...', '.Y.....Y.', '....Y....'],
      { Y: '#f4c430', O: '#e08a2a', W: '#fff6d8' }),
    moon: () => grid(['..ooo..', '.oYYo..', 'oYYo...', 'oYYo...', 'oYYo...', '.oYYo..', '..ooo..'],
      { o: '#5b4a8a', Y: '#f2e29a' }),
    speech: () => grid(['.ooooooo.', 'oWWWWWWWo', 'oWkWkWkWo', 'oWWWWWWWo', '.oooWoooo', '...oWo...', '...oo....'],
      { o: '#8b5a2b', W: '#fff6d8', k: '#5b3a1a' }),
    note: () => grid(['oooooo..', 'oWWWWoo.', 'oWkkWWWo', 'oWWWWWWo', 'oWkkkkWo', 'oWWWWWWo', 'oWkkkWWo', 'oooooooo'],
      { o: '#8b5a2b', W: '#fff6d8', k: '#b08a5a' }),
    warn: () => grid(['..oo..', '.oRRo.', '.oWRo.', '.oWRo.', '.oRRo.', '..oo..', '.oRRo.', '..oo..'],
      { o: '#5b1a1a', R: '#d84a3a', W: '#ff9a8a' }),
    music: () => grid(['...oooo', '...oYYo', '...o..o', '...o..o', '.ooo.oo', 'oYYooYo', 'oYYo.o.', '.oo....'], { o: '#5b3a1a', Y: '#e8b45a' }),
    gear: () => grid(['...ooo...', '.oo.Y.oo.', '.oYYYYYo.', 'ooYYoYYoo', 'oYYo.oYYo', 'ooYYoYYoo', '.oYYYYYo.', '.oo.Y.oo.', '...ooo...'], { o: '#5b3a1a', Y: '#e8b45a' }),
    musicOff: () => grid(['R..oooo', '.R.oYYo', '..Ro..o', '...R..o', '.oooRoo', 'oYYooRo', 'oYYo.oR', '.oo....'], { o: '#5b3a1a', Y: '#e8b45a', R: '#d84a3a' })
  };
  return S;
})();

const HEART_COLORS = {
  trust: ['#e0457b', '#b42c5e'],
  familiarity: ['#f08a4b', '#c9642a'],
  resentment: ['#8a5ab0', '#5e3a80'],
  stage: ['#e0457b', '#b42c5e']
};

// ----- 愛心列：每顆心代表 10 點，最後一顆依像素欄位部分填滿 -----
// 像素圖示只在頁面裡定義一次（<symbol>），之後用 <use> 引用，避免每顆心都帶上一整串 SVG
const PIX_SYMBOLS = {};
let pixSheet = null;
function pixUse(markup) {
  if (!pixSheet) {
    pixSheet = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    pixSheet.setAttribute('width', '0'); pixSheet.setAttribute('height', '0');
    pixSheet.setAttribute('aria-hidden', 'true');
    pixSheet.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    document.body.appendChild(pixSheet);
  }
  const m = /^<svg viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>$/.exec(markup);
  if (!m) return markup;
  if (!PIX_SYMBOLS[markup]) {
    const id = 'pix' + Object.keys(PIX_SYMBOLS).length;
    PIX_SYMBOLS[markup] = id;
    pixSheet.insertAdjacentHTML('beforeend', `<symbol id="${id}" viewBox="${m[1]}">${m[2]}</symbol>`);
  }
  return `<svg viewBox="${m[1]}" shape-rendering="crispEdges" aria-hidden="true"><use href="#${PIX_SYMBOLS[markup]}"/></svg>`;
}

function heartRow(kind, value, prev, big, colors) {
  const row = document.createElement('div');
  row.className = 'hearts' + (big ? ' big' : '');
  const [f, d] = colors || HEART_COLORS[kind];
  const full = kind === 'resentment' ? Pix.broken(f, d) : Pix.heart(f, d);
  const empty = Pix.heartEmpty();
  const n = big ? REL_STAGES.length : 10;
  const unit = big ? 1 : 10;
  let stagger = 0;
  // 圖示只解析一次，之後每顆心用 cloneNode 複製（比每顆都重新解析 SVG 快很多）
  const tpl = document.createElement('template');
  tpl.innerHTML = `<span class="h-empty">${pixUse(empty)}</span><span class="h-full">${pixUse(full)}</span>`;
  for (let i = 0; i < n; i++) {
    const frac = (v) => Math.round(Math.max(0, Math.min(1, (v - i * unit) / unit)) * 9) / 9;
    const now = frac(value);
    const h = document.createElement('span');
    h.className = 'heart';
    h.appendChild(tpl.content.cloneNode(true));
    h.querySelector('.h-full').style.clipPath = `inset(0 ${((1 - now) * 100).toFixed(1)}% 0 0)`;
    if (prev !== null && prev !== undefined && !REDUCED) {
      const was = frac(prev);
      if (now > was) { h.classList.add('pop'); h.style.animationDelay = (stagger++ * 70) + 'ms'; }
      else if (now < was) { h.classList.add('shake'); h.style.animationDelay = (stagger++ * 50) + 'ms'; }
    }
    row.appendChild(h);
  }
  return row;
}

// ----- 左上角的星露谷風格通知框 -----
const Notify = (function () {
  const box = document.getElementById('notes');
  const ICONS = {
    heart: () => Pix.heart('#e0457b', '#b42c5e'), broken: () => Pix.broken('#8a5ab0', '#5e3a80'),
    star: Pix.star, sun: Pix.sun, moon: Pix.moon, speech: Pix.speech, memory: Pix.note, warn: Pix.warn, info: Pix.note
  };
  const MAX = 4, HOLD = 4600;
  function dismiss(el) {
    if (el.dataset.out) return;
    el.dataset.out = '1';
    el.classList.add('hn-out');
    setTimeout(() => el.remove(), REDUCED ? 0 : 320);
  }
  function push(text, icon, opts) {
    opts = opts || {};
    const el = document.createElement('div');
    el.className = 'hn hn-' + (icon || 'info');
    el.setAttribute('role', 'status');
    const ic = document.createElement('span'); ic.className = 'hn-ico'; ic.innerHTML = (ICONS[icon] || ICONS.info)();
    const tx = document.createElement('span'); tx.className = 'hn-text'; tx.textContent = text;
    el.appendChild(ic); el.appendChild(tx);
    el.addEventListener('click', () => dismiss(el));
    box.appendChild(el);
    const live = Array.from(box.children).filter((c) => !c.dataset.out);
    if (live.length > MAX) dismiss(live[0]);
    if (opts.sound !== false) Sound.play(opts.sound || 'notify');
    setTimeout(() => dismiss(el), opts.hold || HOLD);
  }
  // 引導卡也在左上角：引導進行時把通知往下推
  const guide = document.getElementById('guide');
  function syncGuide() {
    const on = !guide.classList.contains('hidden');
    document.documentElement.style.setProperty('--guide-h', on ? (guide.offsetHeight + 12) + 'px' : '0px');
  }
  new ResizeObserver(syncGuide).observe(guide);
  new MutationObserver(syncGuide).observe(guide, { attributes: true, attributeFilter: ['class'] });
  return { push };
})();

// ----- 「這一輪發生了什麼」：逐行滑入、數值上色、外框閃一下 -----
const GOOD_NAMES = ['開心', '放鬆', '安心', '信任', '熟悉', 'Happy', 'Relaxed', 'ease', 'Trusted', 'Familiar'];
function renderWhyBox(el, text, animate) {
  if (!animate || REDUCED) { el.textContent = text; }
  else {
    el.innerHTML = '';
    text.split('\n').forEach((line, i) => {
      const d = document.createElement('div');
      d.className = 'wl';
      if (/升級|level up/.test(line)) d.classList.add('wl-up');
      if (/下降|level down/.test(line)) d.classList.add('wl-down');
      if (/共同回憶|shared moment/.test(line)) d.classList.add('wl-star');
      d.style.animationDelay = (120 + i * 110) + 'ms';
      const re = /(\S+) ([+-]\d+(?:\.\d+)?)/g;
      let last = 0, m;
      while ((m = re.exec(line))) {
        const numAt = m.index + m[1].length + 1;
        d.appendChild(document.createTextNode(line.slice(last, numAt)));
        const s = document.createElement('span');
        const good = GOOD_NAMES.includes(m[1].split(/[：:、,]/).pop());
        const up = m[2][0] === '+';
        s.className = 'num ' + (good === up ? 'good' : 'bad');
        s.textContent = m[2];
        d.appendChild(s);
        last = numAt + m[2].length;
      }
      d.appendChild(document.createTextNode(line.slice(last)));
      el.appendChild(d);
    });
  }
  const fbText = document.getElementById('fbText');
  if (fbText && el.id === 'why') {
    fbText.textContent = text; fbText.scrollTop = 0;
    if (animate && !REDUCED) { const fb = document.getElementById('fb'); fb.classList.remove('fresh'); void fb.offsetWidth; fb.classList.add('fresh'); }
  }
  if (animate) {
    const box = el.closest('.whybox');
    box.classList.remove('fresh'); void box.offsetWidth; box.classList.add('fresh');
    pingTab('why');
  }
}

// ----- 分頁上的提醒小點（內容有變化、但玩家沒在看那一頁時）-----
function pingTab(name) {
  const b = document.querySelector(`[data-tab="${name}"]`);
  if (!b) return;
  const side = document.querySelector('.side');
  const viewing = name === 'why' ? side.dataset.view === 'why' : b.getAttribute('aria-selected') === 'true' && side.dataset.view !== 'why';
  if (viewing) return;
  if (name === 'why' && getComputedStyle(b).display === 'none') return;
  b.classList.remove('ping'); void b.offsetWidth; b.classList.add('ping');
}
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => b.classList.remove('ping')));

// ----- 換日轉場：畫面變暗、顯示日期、再亮起來 -----
function dayTransition(title, sub) {
  const ov = document.getElementById('dayfade');
  if (REDUCED) return;
  ov.querySelector('.df-title').textContent = title;
  ov.querySelector('.df-sub').textContent = sub || '';
  ov.classList.remove('run'); void ov.offsetWidth; ov.classList.add('run');
}

// ----- 聲音設定小視窗 -----
(function soundPanel() {
  const btn = document.getElementById('soundBtn'), panel = document.getElementById('soundPanel');
  const vm = document.getElementById('volMusic'), vs = document.getElementById('volSfx'), mute = document.getElementById('muteAll');
  const low = document.getElementById('lowFx');
  low.checked = (function () { try { return localStorage.getItem('shane_lowfx') === '1'; } catch (e) { return false; } })();
  low.addEventListener('change', () => {
    try { localStorage.setItem('shane_lowfx', low.checked ? '1' : '0'); } catch (e) {}
    World.setLowPower(low.checked);
  });
  function sync() {
    const p = Sound.prefs;
    vm.value = p.music; vs.value = p.sfx; mute.checked = p.muted;
    btn.innerHTML = Pix.gear();
    btn.setAttribute('aria-label', L('設定', 'Settings'));
    btn.classList.toggle('off', p.muted);
  }
  function setOpen(v) {
    panel.classList.toggle('hidden', !v);
    btn.setAttribute('aria-expanded', String(v));
  }
  // 字體大小：存在瀏覽器裡，全站共用
  const fsBtns = Array.from(document.querySelectorAll('#fsSeg button'));
  function setScale(v, save) {
    document.documentElement.style.setProperty('--ts', String(v));
    fsBtns.forEach((b) => { const on = +b.dataset.fs === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    if (save) try { localStorage.setItem('shane_fontscale', String(v)); } catch (e) {}
    window.dispatchEvent(new Event('resize'));
  }
  fsBtns.forEach((b) => b.addEventListener('click', () => setScale(+b.dataset.fs, true)));
  let fs0 = 1;
  try { const v = parseFloat(localStorage.getItem('shane_fontscale')); if (fsBtns.some((b) => +b.dataset.fs === v)) fs0 = v; } catch (e) {}
  setScale(fs0, false);
  btn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(panel.classList.contains('hidden')); });
  document.addEventListener('pointerdown', (e) => { if (!panel.contains(e.target) && e.target !== btn && !btn.contains(e.target)) setOpen(false); });
  vm.addEventListener('input', () => { Sound.set('music', +vm.value); sync(); });
  vs.addEventListener('input', () => { Sound.set('sfx', +vs.value); sync(); });
  vs.addEventListener('change', () => Sound.play('pip'));
  mute.addEventListener('change', () => { Sound.set('muted', mute.checked); sync(); });
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
    const m = Sound.toggleMute(); sync();
    Notify.push(m ? L('已靜音（按 M 恢復）', 'Muted (press M to undo)') : L('聲音已開啟', 'Sound on'), 'info', { sound: false, hold: 1800 });
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  sync();
  window.syncSoundButton = sync;
})();

// ----- 所有按鈕都有「喀」一聲（方向鍵按鈕改用腳步聲，所以不算）-----
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest && e.target.closest('button, select, input[type=checkbox]');
  if (b && !b.disabled && !b.closest('.dpad')) Sound.play('click');
});
