// =====================================================
// 原創像素頭像（非原作素材），依情緒切換表情
//   [x, y, 寬, 高, 顏色]
// =====================================================
const FACE_C = { eye: '#3b2a1a', brow: '#5a3a22', mouth: '#8a3b2b', blush: '#e58a8a', tear: '#4f8fd6' };
const BASE_SHAPES = [
  [3, 1, 10, 3, '#d9783a'], [2, 3, 12, 1, '#b45f2a'],
  [3, 4, 1, 3, '#5a3a22'], [12, 4, 1, 3, '#5a3a22'],
  [4, 4, 8, 8, '#f2c7a0'],
  [3, 12, 10, 1, '#6cc3bd'], [3, 13, 10, 3, '#3f8f8a']
];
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
  const el = document.getElementById('avatar');
  if (lastExpr && lastExpr !== expr && expr !== 'thinking' && lastExpr !== 'thinking') {   // 表情改變時臉會彈一下
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
  lastExpr = expr;
  const rect = ([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${FACE_C[c] || c}"/>`;
  document.getElementById('avatar').innerHTML =
    `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">` +
    BASE_SHAPES.map(rect).join('') + feats.map(rect).join('') + `</svg>`;
}

function currentExpression() {
  const d = dominantList();
  return d.length ? d[0].emotion : 'neutral';
}
