// 中英介面切換
let LANG = 'zh';
try { if (localStorage.getItem('shane_lang') === 'en') LANG = 'en'; } catch (e) {}
const L = (zh, en) => (LANG === 'en' ? en : zh);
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
 "玩家第一次和謝恩聊天": "First chat with Shane",
 "玩家第一次主動關心謝恩": "First time you showed Shane you care",
 "謝恩心情低落時，玩家陪在他身邊": "You stayed with Shane when he was down",
 "玩家說了傷人的話，兩人起了爭執": "Hurtful words led to a fight",
 "玩家道歉並持續努力，兩人和解了": "You apologized, kept trying, and made up",
 "謝恩目前沒有不滿，道歉沒有改變任何數值。": "Shane isn’t upset, so the apology changed nothing.",
 "傷人當天就道歉，謝恩還在氣頭上，效果減半。": "Same-day apology: he’s still angry, so half effect.",
 "今天道歉與修復的效果已達上限。": "Today’s repair limit reached.",
 "謝恩還有芥蒂，信任恢復得比較慢。": "He’s still wary, so trust recovers slowly.",
 "今天信任度的增加已達上限。": "Today’s trust limit reached.",
 "今天熟悉度的增加已達上限。": "Today’s familiarity limit reached."
};
function T(s) {
  if (LANG !== 'en') return s;
  let m;
  if ((m = /^已經 (\d+) 天沒有互動/.exec(s))) return `${m[1]} days without contact: trust and familiarity -1`;
  if ((m = /^不滿自然消退 ([\d.]+)/.exec(s))) return `resentment faded by ${m[1]}`;
  return EN[s] || s;
}
function applyLang() {
  document.documentElement.lang = L('zh-Hant', 'en');
  document.title = L('星谷小鎮：與謝恩對話（非官方同人作品）', 'Chat with Shane (unofficial fan work)');
  document.querySelectorAll('[data-en]').forEach((el) => {
    if (el.dataset.zh === undefined) el.dataset.zh = el.textContent;
    el.textContent = L(el.dataset.zh, el.dataset.en);
  });
  document.getElementById('input').placeholder = L('輸入訊息', 'Type a message');
  document.getElementById('langBtn').textContent = L('English', '中文');
}
