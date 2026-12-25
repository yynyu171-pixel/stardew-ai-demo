// =====================================================
// 小鎮場景：用程式畫出的原創像素場景（非原作素材）
// WASD／方向鍵移動，靠近任一位角色可觸發對話（角色站位見 npcs.js）
// =====================================================
const World = (function () {
  const W = 384, H = 256;
  const canvas = document.getElementById('world');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // ----- 固定亂數（每次畫出來的草地都一樣）-----
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ----- 場景物件 -----
  const TREES = [[30, 46], [74, 30], [118, 58], [18, 116], [196, 34], [254, 24], [352, 160], [344, 214], [150, 224], [372, 96]];
  const HOUSE = { x: 288, y: 24, w: 80, h: 64 };
  const POND = { cx: 60, cy: 208, rx: 40, ry: 24 };
  const BENCH = { x: 200, y: 148, w: 28, h: 10 };

  // 不能走進去的區域（x, y, 寬, 高）
  const BLOCKS = [
    [HOUSE.x, HOUSE.y + 24, HOUSE.w, HOUSE.h - 24],
    [POND.cx - POND.rx + 4, POND.cy - POND.ry + 6, POND.rx * 2 - 8, POND.ry * 2 - 8],
    [BENCH.x, BENCH.y, BENCH.w, BENCH.h],
    [0, 238, W, 18]
  ];
  TREES.forEach(([x, y]) => BLOCKS.push([x - 4, y, 8, 6]));

  // 角色的站位與外觀來自 NPC_LIST（js/npcs.js）
  function focusPos() { return NPC_BY_ID[activeNpc || 'Shane'].home; }
  const player = { x: 150, y: 170, face: 'right', moving: false, t: 0 };
  const chicks = [];
  for (let i = 0; i < 3; i++) {
    chicks.push({ x: 130 + i * 30, y: 205 + (i % 2) * 12, tx: 150, ty: 215, wait: Math.random() * 2, dir: 1, hop: 0, peepAt: 0 });
  }

  // ----- 預先畫好背景 -----
  const bg = document.createElement('canvas');
  bg.width = W; bg.height = H;
  (function buildBackground() {
    const g = bg.getContext('2d');
    const rnd = mulberry32(7);
    g.fillStyle = '#79b55a';
    g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 16) {
      for (let x = 0; x < W; x += 16) {
        const r = rnd();
        if (r < 0.3) { g.fillStyle = '#70ad52'; g.fillRect(x, y, 16, 16); }
        else if (r < 0.4) { g.fillStyle = '#82bd63'; g.fillRect(x, y, 16, 16); }
      }
    }
    // 草叢小記號
    for (let i = 0; i < 140; i++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
      g.fillStyle = '#5e9a45';
      g.fillRect(x, y, 1, 3); g.fillRect(x + 2, y + 1, 1, 2);
    }
    // 泥土小路
    g.fillStyle = '#c9a56a';
    g.fillRect(0, 144, W, 32);
    g.fillRect(312, 88, 24, 60);
    g.fillStyle = '#b8935a';
    for (let i = 0; i < 90; i++) {
      g.fillRect(Math.floor(rnd() * W), 144 + Math.floor(rnd() * 32), 2, 1);
    }
    g.fillStyle = '#d8b97d';
    for (let i = 0; i < 40; i++) {
      g.fillRect(Math.floor(rnd() * W), 144 + Math.floor(rnd() * 32), 2, 1);
    }
    // 小花
    const flowerColors = ['#f4d35e', '#ee6c8b', '#ffffff', '#9b8cf2'];
    for (let i = 0; i < 45; i++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
      if (y > 140 && y < 180) continue;
      g.fillStyle = flowerColors[Math.floor(rnd() * flowerColors.length)];
      g.fillRect(x, y, 2, 2);
    }
    // 池塘
    g.fillStyle = '#4f8fc4';
    g.beginPath(); g.ellipse(POND.cx, POND.cy, POND.rx + 3, POND.ry + 3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5aa5de';
    g.beginPath(); g.ellipse(POND.cx, POND.cy, POND.rx, POND.ry, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8cc8f0';
    g.fillRect(POND.cx - 18, POND.cy - 8, 10, 2); g.fillRect(POND.cx + 6, POND.cy + 6, 12, 2);
    // 柵欄
    g.fillStyle = '#9a6a38';
    g.fillRect(0, 240, W, 3);
    g.fillRect(0, 246, W, 3);
    for (let x = 4; x < W; x += 16) g.fillRect(x, 236, 4, 16);
    g.fillStyle = '#b98348';
    for (let x = 4; x < W; x += 16) g.fillRect(x, 236, 4, 2);
    // 房子
    g.fillStyle = '#e8d2a0'; g.fillRect(HOUSE.x + 8, HOUSE.y + 24, 64, 40);
    g.fillStyle = '#d6bd88'; g.fillRect(HOUSE.x + 8, HOUSE.y + 60, 64, 4);
    g.fillStyle = '#a8523a'; g.fillRect(HOUSE.x, HOUSE.y + 4, 80, 26);
    g.fillStyle = '#8c4330'; g.fillRect(HOUSE.x, HOUSE.y + 26, 80, 4);
    g.fillStyle = '#b9644a'; g.fillRect(HOUSE.x + 6, HOUSE.y, 68, 6);
    g.fillStyle = '#7d7d7d'; g.fillRect(HOUSE.x + 58, HOUSE.y - 8, 8, 12);
    g.fillStyle = '#7a4a26'; g.fillRect(HOUSE.x + 32, HOUSE.y + 40, 16, 24);
    g.fillStyle = '#e8b45a'; g.fillRect(HOUSE.x + 44, HOUSE.y + 52, 2, 2);
    g.fillStyle = '#a9d4e8';
    g.fillRect(HOUSE.x + 14, HOUSE.y + 34, 12, 12); g.fillRect(HOUSE.x + 54, HOUSE.y + 34, 12, 12);
    g.fillStyle = '#7a4a26';
    g.fillRect(HOUSE.x + 19, HOUSE.y + 34, 2, 12); g.fillRect(HOUSE.x + 14, HOUSE.y + 39, 12, 2);
    g.fillRect(HOUSE.x + 59, HOUSE.y + 34, 2, 12); g.fillRect(HOUSE.x + 54, HOUSE.y + 39, 12, 2);
    // 長椅
    g.fillStyle = '#7a4a26'; g.fillRect(BENCH.x, BENCH.y + 6, BENCH.w, 4);
    g.fillStyle = '#a36b36'; g.fillRect(BENCH.x, BENCH.y, BENCH.w, 6);
    g.fillStyle = '#5e3818'; g.fillRect(BENCH.x + 2, BENCH.y + 9, 3, 3); g.fillRect(BENCH.x + BENCH.w - 5, BENCH.y + 9, 3, 3);
  })();

  // 樹會依季節換顏色，樹冠隨風輕輕擺動
  const TREE_PAL = [
    { a: '#3f8f4a', b: '#58a85a', dots: '#f5a9c4' },   // 春：點點粉花
    { a: '#2f8a3e', b: '#4ea852', dots: null },        // 夏
    { a: '#c0602a', b: '#e09a3a', dots: '#a8402a' },   // 秋
    { a: '#3d6b52', b: '#e8f0f4', dots: null }         // 冬：樹頂積雪
  ];
  function drawTree(x, y, i) {
    const p = TREE_PAL[season];
    const sway = REDUCED ? 0 : Math.round(Math.sin(clock * 1.3 + i * 1.7) * 0.8);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.ellipse(x, y + 6, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(x - 3, y - 4, 6, 10);
    ctx.fillStyle = p.a;
    ctx.beginPath(); ctx.ellipse(x + sway, y - 14, 15, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.b;
    ctx.beginPath(); ctx.ellipse(x - 4 + sway, y - 18 - (season === 3 ? 3 : 0), season === 3 ? 11 : 8, season === 3 ? 5 : 7, 0, 0, Math.PI * 2); ctx.fill();
    if (p.dots) {
      ctx.fillStyle = p.dots;
      [[-7, -12], [5, -20], [8, -9], [-2, -6], [-9, -21]].forEach(([dx, dy]) => ctx.fillRect(x + dx + sway, y + dy, 2, 2));
    }
  }

  // 畫人物：x, y 是腳底中心
  function drawPerson(x, y, pal, face, walkFrame, bob) {
    x = Math.round(x); y = Math.round(y - (bob || 0));
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(x, y, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
    const legOff = walkFrame ? 1 : 0;
    ctx.fillStyle = pal.pants;
    ctx.fillRect(x - 4, y - 5 - legOff, 3, 5 + legOff);
    ctx.fillRect(x + 1, y - 5 + legOff, 3, 5 - legOff);
    ctx.fillStyle = pal.shirt; ctx.fillRect(x - 5, y - 12, 10, 8);
    ctx.fillStyle = pal.skin;  ctx.fillRect(x - 4, y - 19, 8, 8);
    ctx.fillStyle = pal.hat;   ctx.fillRect(x - 5, y - 22, 10, 4);
    if (pal.style === 'hat') { ctx.fillStyle = pal.brim; ctx.fillRect(x - 6, y - 19, 12, 1); }
    else {
      ctx.fillStyle = pal.hair;
      if (pal.style === 'bob') { ctx.fillRect(x - 5, y - 19, 1, 7); ctx.fillRect(x + 4, y - 19, 1, 7); }
      if (pal.style === 'bun') ctx.fillRect(x - 2, y - 24, 4, 2);
      if (pal.style === 'ponytail') ctx.fillRect(x + 4, y - 19, 2, 7);
    }
    ctx.fillStyle = '#2b1d12';
    if (face === 'down') { ctx.fillRect(x - 3, y - 16, 1, 2); ctx.fillRect(x + 2, y - 16, 1, 2); }
    else if (face === 'left') { ctx.fillRect(x - 3, y - 16, 1, 2); }
    else if (face === 'right') { ctx.fillRect(x + 2, y - 16, 1, 2); }
    else { ctx.fillStyle = pal.hair; ctx.fillRect(x - 4, y - 18, 8, 6); }
  }
  const PLAYER_PAL = { style: 'hat', hat: '#e6c15a', brim: '#c79d3a', skin: '#f2c7a0', shirt: '#c9573f', pants: '#4a5fa8', hair: '#6b4a2a' };
  // 把角色外觀換成人物繪製用的顏色（非帽子款的頭髮畫在帽子的位置）
  function npcPal(look) {
    return {
      style: look.style,
      hat: look.style === 'hat' ? look.hat : look.hair,
      brim: look.brim || look.hair,
      skin: look.skin, shirt: look.shirt, pants: look.pants, hair: look.hair
    };
  }

  function drawChick(c) {
    const x = Math.round(c.x), y = Math.round(c.y - (c.hop > 0 ? Math.abs(Math.sin(c.hop * 14)) * 3 : 0));
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.ellipse(x, y + 1, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff8e6';
    ctx.beginPath(); ctx.ellipse(x, y - 3, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x + c.dir * 3, y - 8, 4, 4);
    ctx.fillStyle = '#e0453d'; ctx.fillRect(x + c.dir * 4, y - 9, 2, 2);
    ctx.fillStyle = '#f0a030'; ctx.fillRect(x + c.dir * 7 - (c.dir < 0 ? 2 : 0), y - 6, 2, 1);
    ctx.fillStyle = '#2b1d12'; ctx.fillRect(x + c.dir * 4, y - 7, 1, 1);
  }

  // ----- 碰撞 -----
  function hits(px, py) {
    const rx = px - 5, ry = py - 4, rw = 10, rh = 4;
    if (px < 8 || px > W - 8 || py < 30 || py > 234) return true;
    for (const [bx, by, bw, bh] of BLOCKS) {
      if (rx < bx + bw && rx + rw > bx && ry < by + bh && ry + rh > by) return true;
    }
    // 所有角色本人
    for (const d of NPC_LIST) {
      if (Math.abs(px - d.home.x) < 9 && Math.abs(py - d.home.y) < 6) return true;
    }
    return false;
  }

  // 離玩家最近、在對話距離內的角色 id（沒有就是 null）
  function nearestNpc() {
    let best = null, bestDist = 34;
    NPC_LIST.forEach((d) => {
      const dx = player.x - d.home.x, dy = player.y - d.home.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < bestDist) { bestDist = dist; best = d.id; }
    });
    return best;
  }

  let clock = 0;

  // ----- 滿版：地圖維持比例置中，四周延伸草地、小路與柵欄 -----
  const outer = document.createElement('canvas');
  let ox = 0, oy = 0;
  function resize() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!cw || !ch) return;
    const k = Math.min(cw / W, ch / H);
    canvas.width = outer.width = Math.round(cw / k);
    canvas.height = outer.height = Math.round(ch / k);
    ctx.imageSmoothingEnabled = false;
    ox = Math.floor((canvas.width - W) / 2);
    oy = Math.floor((canvas.height - H) / 2);
    const g = outer.getContext('2d');
    const rnd = mulberry32(11);
    for (let y = oy % 16 - 16; y < outer.height; y += 16) {
      for (let x = ox % 16 - 16; x < outer.width; x += 16) {
        const r = rnd();
        g.fillStyle = r < 0.3 ? '#70ad52' : r < 0.4 ? '#82bd63' : '#79b55a';
        g.fillRect(x, y, 16, 16);
      }
    }
    g.fillStyle = '#c9a56a'; g.fillRect(0, oy + 144, outer.width, 32);
    g.fillStyle = '#9a6a38';
    g.fillRect(0, oy + 240, outer.width, 3); g.fillRect(0, oy + 246, outer.width, 3);
    for (let x = (ox + 4) % 16; x < outer.width; x += 16) g.fillRect(x, oy + 236, 4, 16);
  }
  new ResizeObserver(resize).observe(canvas);

  function update(dt, keys, paused) {
    clock += dt;
    updateFx(dt);
    if (paused) return;
    let vx = 0, vy = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) vx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) vx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) vy -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) vy += 1;
    player.moving = vx !== 0 || vy !== 0;
    if (player.moving) {
      const len = Math.sqrt(vx * vx + vy * vy);
      const sp = 70 * dt;
      const nx = player.x + (vx / len) * sp;
      const ny = player.y + (vy / len) * sp;
      if (!hits(nx, player.y)) player.x = nx;
      if (!hits(player.x, ny)) player.y = ny;
      if (Math.abs(vx) >= Math.abs(vy) && vx !== 0) player.face = vx < 0 ? 'left' : 'right';
      else if (vy !== 0) player.face = vy < 0 ? 'up' : 'down';
      const before = Math.floor(player.t * 7);
      player.t += dt;
      const after = Math.floor(player.t * 7);
      if (after !== before && after % 2 === 0) {
        const g = groundAt(player.x, player.y);
        if (onStep) onStep(g);
        puff(player.x, player.y, g);
      }
    }
    // 小雞亂走
    chicks.forEach((c) => {
      c.hop = Math.max(0, c.hop - dt);
      const px = c.x - player.x, py = c.y - player.y, pd = Math.sqrt(px * px + py * py);
      if (pd < 16 && clock > c.peepAt) {                // 走太近，小雞嚇得跳開
        c.tx = Math.max(110, Math.min(230, c.x + (px / (pd || 1)) * 30));
        c.ty = Math.max(196, Math.min(230, c.y + (py / (pd || 1)) * 20));
        c.wait = 2; c.hop = 0.45; c.peepAt = clock + 2.5;
        if (onPeep) onPeep();
      }
      c.wait -= dt;
      if (c.wait <= 0) {
        c.tx = 110 + Math.random() * 120; c.ty = 196 + Math.random() * 34;
        c.wait = 1.5 + Math.random() * 3;
      }
      const dx = c.tx - c.x, dy = c.ty - c.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const sp = c.hop > 0 ? 45 : 14;
      if (d > 2) { c.x += (dx / d) * sp * dt; c.y += (dy / d) * sp * dt; c.dir = dx >= 0 ? 1 : -1; }
    });
  }

  function draw(dialogOpen) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (outer.width) ctx.drawImage(outer, 0, 0);
    ctx.translate(ox, oy);
    ctx.drawImage(bg, 0, 0);

    // 依腳底 y 排序，讓前後遮擋正確
    const items = [];
    TREES.forEach(([x, y], i) => items.push({ y: y + 6, fn: () => drawTree(x, y, i) }));
    dust.forEach((d) => items.push({ y: d.y - 20, fn: () => drawDust(d) }));
    chicks.forEach((c) => items.push({ y: c.y, fn: () => drawChick(c) }));
    NPC_LIST.forEach((d, i) => {
      const face = player.x < d.home.x ? 'left' : 'right';
      const bob = Math.sin(clock * 3 + i * 1.3) > 0.6 ? 1 : 0;
      items.push({ y: d.home.y, fn: () => drawPerson(d.home.x, d.home.y, npcPal(d.look), face, false, bob) });
    });
    const walkFrame = player.moving && Math.floor(player.t * 7) % 2 === 0;
    items.push({ y: player.y, fn: () => drawPerson(player.x, player.y, PLAYER_PAL, player.face, walkFrame, 0) });
    items.sort((a, b) => a.y - b.y).forEach((it) => it.fn());

    drawTint();
    drawWeather();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(ox, oy);

    // 角色思考中：頭上冒出思考泡泡，三個點輪流跳
    if (thinking) { drawThinking(); drawEmotes(); return; }

    // 提示泡泡：角色有話想說時顯示「！」；靠近時顯示「E」（可以按 E 對話）
    const near = nearestNpc();
    NPC_LIST.forEach((d) => {
      const alert = !!pendingOf(d.id);
      const isNear = near === d.id;
      if (dialogOpen || (!alert && !isNear)) return;
      const label = alert ? (isNear ? 'E!' : '!') : 'E';
      const w = label.length > 1 ? 24 : 16;
      const jump = REDUCED ? 0 : alert ? Math.round(Math.abs(Math.sin(clock * 5)) * 3) : Math.round(Math.sin(clock * 3));
      const bx = Math.round(d.home.x - w / 2), by = d.home.y - 42 - jump;
      ctx.fillStyle = '#8b5a2b'; ctx.fillRect(bx - 1, by - 1, w + 2, 16);
      ctx.fillStyle = alert ? '#ffe27a' : '#fff6d8'; ctx.fillRect(bx, by, w, 14);
      ctx.fillStyle = '#8b5a2b'; ctx.fillRect(d.home.x - 2, by + 14, 4, 3);
      ctx.fillStyle = '#5b3a1a';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, d.home.x, by + 8);
    });
    drawEmotes();
  }


  // =====================================================
  // 動畫效果：腳步塵土、天色、季節粒子、表情符號、思考泡泡
  // =====================================================
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let season = 0, minutes = 360, thinking = false, onStep = null, onPeep = null;
  const dust = [], weather = [], emotes = [];

  function groundAt(x, y) {
    return ((y >= 144 && y <= 178) || (x >= 312 && x <= 336 && y >= 88 && y <= 148)) ? 'path' : 'grass';
  }
  function puff(x, y, g) {
    if (REDUCED) return;
    for (let i = 0; i < 3; i++) {
      dust.push({ x: x + (Math.random() * 6 - 3), y: y - 1, vx: Math.random() * 16 - 8, vy: -Math.random() * 10 - 4, life: 0.35, max: 0.35,
        c: g === 'path' ? '#e4cb95' : (season === 3 ? '#f4f8fa' : '#a6d283') });
    }
  }
  function drawDust(d) {
    ctx.globalAlpha = Math.max(0, d.life / d.max);
    ctx.fillStyle = d.c;
    ctx.fillRect(Math.round(d.x), Math.round(d.y), 2, 2);
    ctx.globalAlpha = 1;
  }

  // ----- 季節粒子：春天花瓣、夏夜螢火蟲、秋天落葉、冬天下雪 -----
  function spawnWeather(initial) {
    const cw = canvas.width, ch = canvas.height;
    const p = { x: Math.random() * cw, y: initial ? Math.random() * ch : -6, t: Math.random() * 10, kind: season };
    if (season === 0) Object.assign(p, { vx: 8 + Math.random() * 6, vy: 10 + Math.random() * 6, c: Math.random() < 0.5 ? '#f7b8cf' : '#fde2ec' });
    if (season === 1) Object.assign(p, { y: Math.random() * ch, vx: 0, vy: 0, c: '#e8f77a' });
    if (season === 2) Object.assign(p, { vx: 6 + Math.random() * 8, vy: 14 + Math.random() * 8, c: ['#d8642a', '#e8a03a', '#b8402a'][Math.floor(Math.random() * 3)] });
    if (season === 3) Object.assign(p, { vx: -3 + Math.random() * 6, vy: 12 + Math.random() * 10, c: '#ffffff', s: Math.random() < 0.3 ? 2 : 1 });
    return p;
  }
  // 省效能模式：不畫天氣粒子與昼夜色調（電腦較慢時可開）
  let lowPower = false;
  function setLowPower(v) { lowPower = !!v; }
  function weatherCount() {
    if (REDUCED || lowPower) return 0;
    if (season === 1) return minutes >= 19 * 60 ? 14 : 0;
    return season === 3 ? 45 : 18;
  }
  function updateFx(dt) {
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]; d.life -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 30 * dt;
      if (d.life <= 0) dust.splice(i, 1);
    }
    const want = weatherCount();
    while (weather.length < want) weather.push(spawnWeather(weather.length < want && clock < 1));
    if (weather.length > want) weather.length = want;
    for (let i = 0; i < weather.length; i++) {
      const p = weather[i];
      if (p.kind !== season) { weather[i] = spawnWeather(true); continue; }
      p.t += dt;
      if (season === 1) { p.x += Math.sin(p.t * 1.3 + i) * 8 * dt; p.y += Math.cos(p.t * 1.1 + i * 2) * 6 * dt; }
      else { p.x += (p.vx + Math.sin(p.t * 2 + i) * 10) * dt; p.y += p.vy * dt; }
      if (p.y > canvas.height + 6 || p.x > canvas.width + 6 || p.x < -6) weather[i] = spawnWeather(false);
    }
    for (let i = emotes.length - 1; i >= 0; i--) { emotes[i].t += dt; if (emotes[i].t > emotes[i].dur) emotes.splice(i, 1); }
  }
  function drawWeather() {
    if (!weather.length) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    weather.forEach((p, i) => {
      const x = Math.round(p.x), y = Math.round(p.y);
      if (season === 1) {
        const a = (Math.sin(p.t * 3 + i) + 1) / 2;
        ctx.globalAlpha = 0.2 * a; ctx.fillStyle = p.c; ctx.fillRect(x - 2, y - 2, 5, 5);
        ctx.globalAlpha = 0.5 + 0.5 * a; ctx.fillRect(x, y, 1, 1);
      } else if (season === 3) {
        ctx.globalAlpha = 0.9; ctx.fillStyle = p.c; ctx.fillRect(x, y, p.s, p.s);
      } else {
        ctx.globalAlpha = 0.9; ctx.fillStyle = p.c;
        const flip = Math.sin(p.t * 4 + i) > 0;
        ctx.fillRect(x, y, flip ? 2 : 1, flip ? 1 : 2);
        if (season === 2) ctx.fillRect(x + 1, y + 1, 1, 1);
      }
    });
    ctx.restore();
  }

  // ----- 天色：傍晚變橘、晚上變暗，房子窗戶亮燈 -----
  const ramp = (a, b, v) => Math.max(0, Math.min(1, (v - a) / (b - a)));
  function drawTint() {
    if (lowPower) return;
    const h = minutes / 60;
    const dusk = ramp(16.5, 18.5, h) * (1 - ramp(19.5, 21, h)) * 0.22;
    const night = Math.max(ramp(18.5, 21.5, h) * 0.55, (1 - ramp(6, 7.5, h)) * 0.3);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (night > 0.01) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgba(${Math.round(255 - 200 * night)},${Math.round(255 - 180 * night)},${Math.round(255 - 90 * night)},1)`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (dusk > 0.01) { ctx.fillStyle = `rgba(255,140,60,${dusk})`; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.restore();
    if (night > 0.2) {
      const glow = Math.min(1, (night - 0.2) * 3);
      ctx.fillStyle = `rgba(255,214,110,${0.9 * glow})`;
      ctx.fillRect(HOUSE.x + 14, HOUSE.y + 34, 12, 12); ctx.fillRect(HOUSE.x + 54, HOUSE.y + 34, 12, 12);
      ctx.fillStyle = '#7a4a26';
      ctx.fillRect(HOUSE.x + 19, HOUSE.y + 34, 2, 12); ctx.fillRect(HOUSE.x + 14, HOUSE.y + 39, 12, 2);
      ctx.fillRect(HOUSE.x + 59, HOUSE.y + 34, 2, 12); ctx.fillRect(HOUSE.x + 54, HOUSE.y + 39, 12, 2);
      ctx.fillStyle = `rgba(255,214,110,${0.18 * glow})`;
      ctx.fillRect(HOUSE.x + 10, HOUSE.y + 30, 20, 20); ctx.fillRect(HOUSE.x + 50, HOUSE.y + 30, 20, 20);
    }
  }

  // ----- 目前在聊天的角色頭上的表情：愛心、心碎、音符、汗滴、星星 -----
  const HEART_PX = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  const BROKEN_PX = ['.##.##.', '###.###', '##.####', '.##.##.', '..#.#..', '...#...'];
  const NOTE_PX = ['..###', '..#.#', '..#.#', '###.#', '###..'];
  const DROP_PX = ['.#.', '.#.', '###', '###', '.#.'];
  const STAR_PX = ['..#..', '.###.', '#####', '.###.', '.#.#.'];
  function px(mask, x, y, c, edge) {
    mask.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') {
      ctx.fillStyle = edge; ctx.fillRect(x + i - 1, y + j, 3, 1); ctx.fillRect(x + i, y + j - 1, 1, 3);
    } });
    mask.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') { ctx.fillStyle = c; ctx.fillRect(x + i, y + j, 1, 1); } });
  }
  function emote(kind) {
    if (kind === 'love') for (let i = 0; i < 3; i++) emotes.push({ kind: 'heart', t: -i * 0.22, dur: 1.6, dx: (i - 1) * 7 });
    else if (kind === 'hurt') emotes.push({ kind: 'broken', t: 0, dur: 1.6, dx: 0 });
    else if (kind === 'note') for (let i = 0; i < 2; i++) emotes.push({ kind: 'note', t: -i * 0.3, dur: 1.5, dx: i ? 6 : -5 });
    else if (kind === 'sad') emotes.push({ kind: 'drop', t: 0, dur: 1.4, dx: 8 });
    else if (kind === 'spark') for (let i = 0; i < 4; i++) emotes.push({ kind: 'star', t: -i * 0.12, dur: 1.1, dx: Math.cos(i * 1.57) * 10 });
    else if (kind === 'levelup') for (let i = 0; i < 6; i++) emotes.push({ kind: i % 2 ? 'star' : 'heart', t: -i * 0.1, dur: 1.8, dx: (i - 2.5) * 6 });
  }
  function drawEmotes() {
    emotes.forEach((e) => {
      if (e.t < 0) return;
      const k = e.t / e.dur;
      const a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
      ctx.globalAlpha = Math.max(0, a);
      const rise = REDUCED ? 6 : k * 18;
      const x = Math.round(focusPos().x + e.dx - 3 + (REDUCED ? 0 : Math.sin(e.t * 5) * 2));
      const y = Math.round(focusPos().y - 52 - rise);
      if (e.kind === 'heart') px(HEART_PX, x, y, '#e0457b', '#5b2a1a');
      if (e.kind === 'broken') px(BROKEN_PX, x + (k < 0.4 && !REDUCED ? Math.round(Math.sin(e.t * 40)) : 0), Math.round(focusPos().y - 56), '#8a5ab0', '#2e1a3a');
      if (e.kind === 'note') px(NOTE_PX, x, y, '#4f8fc4', '#1e3a5a');
      if (e.kind === 'drop') px(DROP_PX, x, Math.round(focusPos().y - 54 + k * 6), '#6cb4e8', '#1e3a5a');
      if (e.kind === 'star') px(STAR_PX, x, y, '#f4c430', '#8b5a2b');
      ctx.globalAlpha = 1;
    });
  }
  function drawThinking() {
    const bx = focusPos().x - 14, by = focusPos().y - 46 + (REDUCED ? 0 : Math.round(Math.sin(clock * 2)));
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(bx - 1, by - 1, 30, 14);
    ctx.fillRect(focusPos().x - 5, by + 14, 4, 3); ctx.fillRect(focusPos().x - 2, by + 18, 2, 2);
    ctx.fillStyle = '#fff6d8';
    ctx.fillRect(bx, by, 28, 12);
    ctx.fillRect(focusPos().x - 4, by + 15, 2, 1);
    for (let i = 0; i < 3; i++) {
      const on = Math.floor(clock * 4) % 4 === i;
      ctx.fillStyle = on ? '#5b3a1a' : '#c9a26a';
      ctx.fillRect(bx + 6 + i * 7, by + 5 - (on && !REDUCED ? 2 : 0), 3, 3);
    }
  }

  function setEnv(m, s) { minutes = m; season = s; }
  function setThinking(v) { thinking = !!v; }

  return {
    update, draw, nearestNpc, setEnv, setThinking, emote, setLowPower,
    set onStep(fn) { onStep = fn; }, set onPeep(fn) { onPeep = fn; }
  };
})();
