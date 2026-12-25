// =====================================================
// 原創像素頭像（非原作素材），依角色外觀與情緒切換表情
//   [x, y, 寬, 高, 顏色]
// =====================================================
const FACE_C = { eye: '#3b2a1a', brow: '#5a3a22', mouth: '#8a3b2b', blush: '#e58a8a', tear: '#4f8fd6' };
// 頭部與衣服的形狀依角色外觀而定（look.style），臉與表情共用
let portraitLook = null;
function setPortraitLook(look) { portraitLook = look; }
function portraitShapes(l) {
  const hair = l.hair, skin = l.skin;
  let head;
  switch (l.style) {
    case 'short':    head = [[3,1,10,3,hair],[3,4,1,3,hair],[12,4,1,3,hair]]; break;
    case 'bob':      head = [[3,1,10,3,hair],[2,3,1,8,hair],[13,3,1,8,hair],[3,4,1,3,hair],[12,4,1,3,hair]]; break;
    case 'bun':      head = [[5,0,6,2,hair],[3,2,10,2,hair],[3,4,1,3,hair],[12,4,1,3,hair]]; break;
    case 'ponytail': head = [[3,1,10,3,hair],[3,4,1,3,hair],[12,4,1,3,hair],[13,3,2,7,hair]]; break;
    default:         head = [[3,1,10,3,l.hat],[2,3,12,1,l.brim],[3,4,1,3,hair],[12,4,1,3,hair]];   // hat（謝恩）
  }
  return head.concat([
    [4, 4, 8, 8, skin],
    [3, 12, 10, 1, l.shirtHi || '#6cc3bd'],
    [3, 13, 10, 3, l.shirt]
  ]);
}

const EXPR = {
  neutral:      [[5,7,1,2,'eye'],[10,7,1,2,'eye'],[5,6,2,1,'brow'],[9,6,2,1,'brow'],[7,10,2,1,'mouth']],
  thinking:     [[5,6,1,1,'eye'],[10,6,1,1,'eye'],[5,5,2,1,'brow'],[9,5,2,1,'brow'],[7,10,1,1,'mouth']],
  happy:        [[5,7,2,1,'eye'],[9,7,2,1,'eye'],[6,9,1,1,'mouth'],[7,10,2,1,'mouth'],[9,9,1,1,'mouth']],
  sad:          [[5,7,1,2,'eye'],[10,7,1,2,'eye'],[5,6,1,1,'brow'],[6,5,1,1,'brow'],[10,6,1,1,'brow'],[9,5,1,1,'brow'],[7,10,2,1,'mouth'],[6,11,1,1,'mouth'],[9,11,1,1,'mouth'],[5,9,1,1,'tear']],
  angry:        [[5,7,1,1,'eye'],[10,7,1,1,'eye'],[5,5,1,1,'brow'],[6,6,1,1,'brow'],[10,5,1,1,'brow'],[9,6,1,1,'brow'],[6,10,4,1,'mouth']],
  disappointed: [[5,8,2,1,'eye'],[9,8,2,1,'eye'],[5,6,2,1,'brow'],[9,6,2,1,'brow'],[6,10,3,1,'mouth'],[9,11,1,1,'mouth']],
  relaxed:      [[5,8,2,1,'eye'],[9,8,2,1,'eye'],[7,10,2,1,'mouth'],[9,9,1,1,'mouth']],
  lonely:       [[5,8,1,1,'eye'],[10,8,1,1,'eye'],[5,6,1,1,'brow'],[10,6,1,1,'brow'],[7,10,2,1,'mouth']],
  comfortable:  [[5,7,2,1,'eye'],[9,7,2,1,'eye'],[4,9,2,1,'blush'],[10,9,2,1,'blush'],[7,10,2,1,'mouth']]
};
const EXPR_LABEL = {
  neutral: '平靜', thinking: '思考中', happy: '開心', sad: '難過', angry: '生氣',
  disappointed: '失望', relaxed: '放鬆', lonely: '孤獨', comfortable: '安心'
};

let lastExpr = null;
function drawAvatar(expr) {
  const feats = EXPR[expr] || EXPR.neutral;
  const shapes = portraitShapes(portraitLook || NPC_BY_ID.Shane.look);
  const el = document.getElementById('avatar');
  if (lastExpr && lastExpr !== expr && expr !== 'thinking' && lastExpr !== 'thinking') {   // 表情改變時臉會彈一下
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
  lastExpr = expr;
  const rect = ([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${FACE_C[c] || c}"/>`;
  document.getElementById('avatar').innerHTML =
    `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">` +
    shapes.map(rect).join('') + feats.map(rect).join('') + `</svg>`;
}

function currentExpression() {
  const d = dominantList();
  return d.length ? d[0].emotion : 'neutral';
}


// =====================================================
// 情緒表演：角色回話後，頭像做一個小動畫，並在頭像上冒出小圖示與短文字
// =====================================================
const EMOTES = {
  happy:        { zh: '開心！', en: 'Yay!',   icon: 'star',   anim: 'em-hop' },
  comfortable:  { zh: '安心～', en: 'Safe~',  icon: 'heart',  anim: 'em-sway' },
  relaxed:      { zh: '呼～',   en: 'Phew~',  icon: 'note',   anim: 'em-sway' },
  sad:          { zh: '難過…', en: 'Sad…',   icon: 'broken', anim: 'em-droop' },
  angry:        { zh: '哼！',   en: 'Hmph!',  icon: 'warn',   anim: 'em-shake' },
  disappointed: { zh: '唉…',   en: 'Sigh…',  icon: 'broken', anim: 'em-sink' },
  lonely:       { zh: '孤單…', en: 'Alone…', icon: 'moon',   anim: 'em-fade' }
};
const EMOTE_ICON = {
  star: () => Pix.star(), heart: () => Pix.heart('#e0457b', '#b42c5e'), note: () => Pix.note(),
  broken: () => Pix.broken('#8a5ab0', '#5e3a80'), warn: () => Pix.warn(), moon: () => Pix.moon()
};
let emoteTimer = null;
function showEmote(expr, intensity) {
  const e = EMOTES[expr];
  const av = document.getElementById('avatar');
  const frame = av && av.closest('.frame');
  if (!e || !frame) return;                       // 平靜／思考中：不特別表演
  clearEmote();
  const n = Math.max(1, Math.min(3, intensity || 2));
  const box = document.createElement('div');
  box.className = 'emote em-' + expr;
  box.setAttribute('role', 'status');
  for (let i = 0; i < n; i++) {                   // 強度越高，冒出的小圖示越多
    const ic = document.createElement('span');
    ic.className = 'eic';
    ic.innerHTML = EMOTE_ICON[e.icon]();
    ic.style.left = (18 + i * 26 + (i % 2 ? 4 : 0)) + '%';
    ic.style.animationDelay = (i * 160) + 'ms';
    box.appendChild(ic);
  }
  const tx = document.createElement('span');
  tx.className = 'etx';
  tx.textContent = L(e.zh, e.en);
  box.appendChild(tx);
  frame.appendChild(box);
  if (!REDUCED) {
    av.classList.remove('em-hop', 'em-sway', 'em-droop', 'em-shake', 'em-sink', 'em-fade');
    void av.offsetWidth;
    av.classList.add(e.anim);
  }
  emoteTimer = setTimeout(clearEmote, 2600);
}
function clearEmote() {
  clearTimeout(emoteTimer);
  document.querySelectorAll('.frame .emote').forEach((x) => x.remove());
  const av = document.getElementById('avatar');
  if (av) av.classList.remove('em-hop', 'em-sway', 'em-droop', 'em-shake', 'em-sink', 'em-fade');
}
