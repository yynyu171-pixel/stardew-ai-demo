// 中英介面切換。文字裡的 {n} 會換成目前角色的名字（中文或英文）
let LANG = 'zh';
try { if (localStorage.getItem('shane_lang') === 'en') LANG = 'en'; } catch (e) {}
// 角色資料還沒載入時（音效模組在載入階段就會用到 L），用通用稱呼
function npcLabel() {
  if (typeof activeDef !== 'function') return LANG === 'en' ? 'Character' : '角色';
  const d = activeDef();
  return LANG === 'en' ? d.en : d.zh;
}
function fillName(s) { return s.replace(/\{n\}/g, npcLabel()); }
const L = (zh, en) => fillName(LANG === 'en' ? en : zh);
const EN = {
 "春": "Spring",
 "夏": "Summer",
 "秋": "Fall",
 "冬": "Winter",
 "週一": "Mon",
 "週二": "Tue",
 "週三": "Wed",
 "週四": "Thu",
 "週五": "Fri",
 "週六": "Sat",
 "週日": "Sun",
 "陌生": "Stranger",
 "認識": "Acquaintance",
 "熟悉": "Familiar",
 "信任": "Trusted",
 "親近": "Close",
 "不滿": "Resentment",
 "開心": "Happy",
 "難過": "Sad",
 "生氣": "Angry",
 "失望": "Disappointed",
 "放鬆": "Relaxed",
 "孤獨": "Lonely",
 "安心": "At ease",
 "平靜": "Calm",
 "思考中": "Thinking",
 "關心": "Care",
 "陪伴": "Company",
 "傷人": "Hurtful",
 "冷淡": "Dismissive",
 "道歉": "Apology",
 "玩笑": "Joking",
 "普通": "Neutral",
 "輕微": "mild",
 "一般": "normal",
 "強烈": "strong",
 "對話": "Conversation",
 "行為": "Action",
 "共同經歷": "Experience",
 "玩家說了傷人的話，兩人起了爭執": "Hurtful words led to a fight",
 "玩家道歉並持續努力，兩人和解了": "You apologized, kept trying, and made up",
 "對方目前沒有不滿，道歉沒有改變任何數值。": "They aren’t upset, so the apology changed nothing.",
 "傷人當天就道歉，對方還在氣頭上，效果減半。": "Same-day apology: they’re still angry, so half effect.",
 "今天道歉與修復的效果已達上限。": "Today’s repair limit reached.",
 "對方還有芥蒂，信任恢復得比較慢。": "They’re still wary, so trust recovers slowly.",
 "今天信任度的增加已達上限。": "Today’s trust limit reached.",
 "今天熟悉度的增加已達上限。": "Today’s familiarity limit reached."
};
function T(s) {
  s = s.replace(/\{n\}/g, activeDef().zh);     // 先把中文名放回去，英文時再對應到英文名
  if (LANG !== 'en') return s;
  const enName = (z) => { const d = NPC_LIST.find((x) => x.zh === z); return d ? d.en : z; };
  let m;
  if ((m = /^已經 (\d+) 天沒有互動/.exec(s))) return `${m[1]} days without contact: trust and familiarity -1`;
  if ((m = /^不滿自然消退 ([\d.]+)/.exec(s))) return `resentment faded by ${m[1]}`;
  if ((m = /^玩家第一次和(.+)聊天$/.exec(s))) return `First chat with ${enName(m[1])}`;
  if ((m = /^玩家第一次主動關心(.+)$/.exec(s))) return `First time you showed ${enName(m[1])} you care`;
  if ((m = /^(.+)心情低落時，玩家陪在對方身邊$/.exec(s))) return `You stayed with ${enName(m[1])} when they were down`;
  return EN[s] || s;
}
function applyLang() {
  document.documentElement.lang = L('zh-Hant', 'en');
  document.title = L('星谷小鎮：與{n}對話（非官方同人作品）', 'Chat with {n} (unofficial fan work)');
  // 文字沒有變就不重新寫入（重寫會讓瀏覽器重排整個介面，換角色時很耗時）
  document.querySelectorAll('[data-en]').forEach((el) => {
    if (el.dataset.zh === undefined) el.dataset.zh = el.textContent;
    const t = L(el.dataset.zh, el.dataset.en);
    if (el.textContent !== t) el.textContent = t;
  });
  const ph = L('輸入訊息', 'Type a message');
  if (document.getElementById('input').placeholder !== ph) document.getElementById('input').placeholder = ph;
  const lb = L('English', '中文');
  if (document.getElementById('langBtn').textContent !== lb) document.getElementById('langBtn').textContent = lb;
}
