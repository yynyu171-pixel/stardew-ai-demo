// =====================================================
// 隨機句子：依目前任務挑一句適合的話，同一類不會重複（直到用完一輪）。
// 只把句子填進輸入框，由玩家自己決定要不要送出。
// =====================================================
const SENTENCE_POOLS = {
  general: [
    { zh: '嗨，今天過得怎麼樣？', en: 'Hi, how has your day been?' },
    { zh: '早安！你今天要去哪裡？', en: 'Good morning! Where are you headed today?' },
    { zh: '最近鎮上有什麼好玩的事嗎？', en: 'Anything fun happening around town lately?' },
    { zh: '天氣真好，適合出去走走。', en: 'The weather is nice. Good for a walk.' },
    { zh: '你平常都做些什麼消遣？', en: 'What do you usually do for fun?' },
    { zh: '剛剛在河邊看到一隻小鴨子，超可愛。', en: 'I just saw a little duckling by the river. So cute.' },
    { zh: '今天的農作物收成還不錯吧？', en: 'Did your crops do well today?' },
    { zh: '你吃過午餐了嗎？', en: 'Have you had lunch yet?' },
    { zh: '我在想晚上要煮什麼。', en: 'I’m thinking about what to make for dinner tonight.' },
    { zh: '這附近哪裡可以買到種子？', en: 'Where can I buy seeds around here?' },
    { zh: '你覺得這個小鎮怎麼樣？', en: 'What do you think of this town?' },
    { zh: '如果有一整天的空閒，你想做什麼？', en: 'If you had a free day, what would you do?' },
    { zh: '市集今天有很多新鮮的水果。', en: 'The market had lots of fresh fruit today.' },
    { zh: '我可以在你旁邊坐一下嗎？', en: 'Mind if I sit with you for a bit?' }
  ],
  care: [
    { zh: '你今天看起來很累，還好嗎？', en: 'You look tired today. Are you okay?' },
    { zh: '最近有好好休息嗎？', en: 'Have you been getting enough rest?' },
    { zh: '你還好嗎？有什麼事都可以跟我說。', en: 'How are you doing? You can tell me anything.' },
    { zh: '你好像有點心事，需要我陪你聊聊嗎？', en: 'You seem a bit troubled. Want to talk about it?' },
    { zh: '別太勉強自己，記得吃點東西。', en: 'Don’t push yourself too hard. Remember to eat something.' },
    { zh: '今天辛苦了，哪裡有不舒服嗎？', en: 'You worked hard today. Is anything hurting?' },
    { zh: '不管發生什麼事，我都希望你會好好的。', en: 'Whatever happens, I hope you’ll be okay.' },
    { zh: '你是不是又沒睡好？', en: 'Did you not sleep well again?' },
    { zh: '如果需要幫忙，儘管開口。', en: 'If you need a hand, just ask.' },
    { zh: '我很在意你，所以想問問你過得好不好。', en: 'I care about you, so I wanted to check how you’re doing.' },
    { zh: '天氣轉涼了，記得多穿一點。', en: 'It’s getting cooler. Remember to bundle up.' },
    { zh: '你今天心情怎麼樣？', en: 'How are you feeling today?' }
  ],
  worry: [
    { zh: '最近專題壓力很大，每天都睡不好。', en: 'I’ve been really stressed about my school project. I can’t sleep well.' },
    { zh: '我最近跟家人吵了一架，心裡一直不舒服。', en: 'I had a fight with my family recently, and it’s still bothering me.' },
    { zh: '我有點擔心下個月的考試，怕考不好。', en: 'I’m worried about my exam next month. I’m scared I’ll fail.' },
    { zh: '工作上遇到一些困難，我不知道該怎麼辦。', en: 'Work has been hard lately, and I don’t know what to do.' },
    { zh: '我一直想換工作，但還是很猶豫。', en: 'I keep thinking about changing jobs, but I’m not sure yet.' },
    { zh: '我養的寵物生病了，我很擔心牠。', en: 'My pet got sick, and I’m really worried about it.' },
    { zh: '我答應朋友要幫忙搬家，但我其實很怕麻煩。', en: 'I promised a friend I’d help them move, but I really hate moving.' },
    { zh: '我最近常常覺得很孤單，不知道為什麼。', en: 'Lately I often feel lonely, and I don’t know why.' },
    { zh: '我想學畫畫，但不確定自己能不能堅持下去。', en: 'I want to learn painting, but I’m not sure I can stick with it.' },
    { zh: '我存錢想買一台新電腦，已經存了半年。', en: 'I’ve been saving for half a year to buy a new computer.' },
    { zh: '我把奶奶給我的戒指弄丟了，一直很自責。', en: 'I lost the ring my grandma gave me, and I keep blaming myself.' },
    { zh: '我在大家面前說話很緊張，每次都怕出錯。', en: 'I get so nervous speaking in front of people.' }
  ],
  joke: [
    { zh: '我剛剛被自己的影子嚇到，結果它比我先到家。', en: 'I got scared by my own shadow, and it still beat me home.' },
    { zh: '我今天早上跟鬧鐘談判，結果輸了。', en: 'I negotiated with my alarm clock this morning. I lost.' },
    { zh: '聽說這裡的雞比我還早起，我有點壓力。', en: 'I heard the chickens here wake up earlier than I do. I feel pressured.' },
    { zh: '我的植物比我還自律，每天都按時喝水。', en: 'My houseplant has better habits than me. It drinks water on schedule.' },
    { zh: '我昨天想減肥，結果先去吃了一大碗麵。', en: 'I tried to start a diet yesterday, and first I ate a whole bowl of noodles.' },
    { zh: '你知道嗎？我的冰箱只剩一顆蛋，它很寂寞。', en: 'Did you know my fridge has only one egg left? It must be lonely.' },
    { zh: '我跟石頭打招呼，它居然不理我，真沒禮貌。', en: 'I said hi to a rock, and it didn’t even answer. Rude.' },
    { zh: '我今天襪子穿反了，但我決定把它當成時尚。', en: 'I put my socks on inside out today, but I’m calling it a fashion choice.' },
    { zh: '我想當農夫，但我的作物好像想當野草。', en: 'I want to be a farmer, but my crops seem to want to be weeds.' },
    { zh: '我在路上踩到一顆蘋果，它竟然比我先摔倒。', en: 'I stepped on an apple on the road, and it fell over faster than I did.' },
    { zh: '我跟貓玩躲貓貓，結果躲在櫃子裡躲了三十分鐘。', en: 'I played hide and seek with my cat, and I hid in the closet for half an hour.' }
  ],
  recall: [
    { zh: '你還記得我之前跟你說過的事嗎？', en: 'Do you remember what I told you earlier?' },
    { zh: '你還記得我上次說過什麼嗎？', en: 'Do you remember what I said last time?' },
    { zh: '我之前跟你提過我的煩惱，你還有印象嗎？', en: 'I told you about my worries before. Do you remember?' },
    { zh: '你還記得我們第一次聊天時，我說了什麼嗎？', en: 'Do you remember what we talked about the first time we met?' },
    { zh: '前幾天我跟你說過一件事，你記得嗎？', en: 'A few days ago I told you something. Do you remember it?' },
    { zh: '你還記不記得我之前提到的那件事？', en: 'Do you remember the thing I mentioned before?' },
    { zh: '我上次說過我想學的東西，你還記得嗎？', en: 'I said I wanted to learn something last time. Do you remember?' },
    { zh: '你還記得我之前為什麼那麼煩嗎？', en: 'Do you remember what I was so stressed about before?' },
    { zh: '我們之前聊過的那些事，你記得嗎？', en: 'Do you remember what we talked about before?' },
    { zh: '我之前是不是跟你說過一件讓我擔心的事？', en: 'Did I tell you about something that worried me before? Do you remember?' }
  ],
  apology: [
    { zh: '剛剛我說的話太過分了，對不起。', en: 'I’m sorry. What I said earlier was way out of line.' },
    { zh: '對不起，我不該那樣跟你說話。', en: 'I’m sorry. I shouldn’t have talked to you like that.' },
    { zh: '我很抱歉之前傷了你的心，我會改進。', en: 'I really regret hurting you before. I’ll do better.' },
    { zh: '剛才是我太衝動了，希望你能原諒我。', en: 'I was too impulsive just now. Can you forgive me?' },
    { zh: '我知道我的話讓你難過了，真的很抱歉。', en: 'I know my words made you sad. I’m really sorry.' },
    { zh: '對不起，我沒有考慮你的感受。', en: 'I’m sorry. I didn’t think about how you felt.' },
    { zh: '之前那件事是我做錯了，很抱歉。', en: 'What I did before was wrong. I’m sorry.' },
    { zh: '我不該拿你開玩笑的，對不起。', en: 'I shouldn’t have made fun of you. I’m sorry.' },
    { zh: '這次是認真的：對不起，我會努力不再犯同樣的錯。', en: 'I’m serious this time: I’m sorry, and I’ll work hard not to repeat it.' },
    { zh: '對不起，剛剛我的態度很差，請你原諒我。', en: 'I’m sorry. My attitude was bad just now. Please forgive me.' },
    { zh: '我真心向你道歉，希望我們能和好。', en: 'I sincerely apologize. I hope we can make up.' }
  ]
};

// 任務 id → 句子類別（沒列出的任務用一般閒聊）
const QUEST_POOL = {
  care: 'care', heart: 'care',
  mem: 'worry',
  joke: 'joke',
  recall: 'recall',
  apology: 'apology', reconcile: 'apology'
};

const sentenceUsed = {};   // 類別 → 已經用過的句子編號
const sentenceLast = {};   // 類別 → 上一句的編號（用完一輪後避免立刻重複）

// 依目前任務挑一句（questId 為 null 時用一般閒聊）。回傳 { cat, text }
function pickSentence(questId) {
  const cat = QUEST_POOL[questId] || 'general';
  const pool = SENTENCE_POOLS[cat];
  if (!sentenceUsed[cat]) sentenceUsed[cat] = new Set();
  const used = sentenceUsed[cat];

  let left = pool.map((_, i) => i).filter((i) => !used.has(i));
  if (!left.length) {                       // 這一類用完了：開始新的一輪，但不要連續兩次一樣
    used.clear();
    left = pool.map((_, i) => i).filter((i) => i !== sentenceLast[cat]);
  }
  const i = left[Math.floor(Math.random() * left.length)];
  used.add(i);
  sentenceLast[cat] = i;
  return { cat, text: LANG === 'en' ? pool[i].en : pool[i].zh };
}

// 按鈕：依目前任務挑一句，填進輸入框（不會自動送出）
(function () {
  const btn = $('randomLine');
  btn.addEventListener('click', () => {
    if (busy || !dialogOpen) return;
    const questId = window.Quests && Quests.currentId ? Quests.currentId() : null;
    const pick = pickSentence(questId);
    const input = $('input');
    input.value = pick.text.slice(0, 200);
    input.focus();
  });
})();
