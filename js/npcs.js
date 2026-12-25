// =====================================================
// 十二位可攻略角色的外觀、生日、站位與基準情緒（原創像素外觀，非原作素材）
// 人設與說話方式在 api/_npcs.js；兩邊的 id 必須一致。
// season：0 春 1 夏 2 秋 3 冬
// =====================================================
const DEFAULT_BASE = { happy: 15, sad: 15, angry: 5, disappointed: 10, relaxed: 20, lonely: 40, comfortable: 10 };
const withBase = (over) => Object.assign({}, DEFAULT_BASE, over);

// look.style：hat（帽子）、short（短髮）、bob（齊肩）、bun（髮髻）、ponytail（馬尾）
const NPC_LIST = [
  { id: 'Shane', zh: '謝恩', en: 'Shane', female: false, birthday: { season: 0, day: 20 },
    base: withBase({}), home: { x: 244, y: 166 },
    look: { style: 'hat', hat: '#d9783a', brim: '#b45f2a', skin: '#f2c7a0', hair: '#5a3a22', shirt: '#3f8f8a', shirtHi: '#6cc3bd', pants: '#3b4a6b' } },
  { id: 'Sebastian', zh: '塞巴斯蒂安', en: 'Sebastian', female: false, birthday: { season: 3, day: 10 },
    base: withBase({ happy: 15, sad: 12, lonely: 30, relaxed: 25 }), home: { x: 60, y: 90 },
    look: { style: 'bob', hair: '#2b2b3a', skin: '#f2c7a0', shirt: '#4a4a5e', shirtHi: '#5c5c72', pants: '#2e3140' } },
  { id: 'Sam', zh: '山姆', en: 'Sam', female: false, birthday: { season: 1, day: 17 },
    base: withBase({ happy: 30, sad: 8, lonely: 15, relaxed: 30, comfortable: 15 }), home: { x: 150, y: 96 },
    look: { style: 'short', hair: '#e8c547', skin: '#f2c7a0', shirt: '#e35d3d', shirtHi: '#f07a5c', pants: '#2f3d5c' } },
  { id: 'Harvey', zh: '哈維', en: 'Harvey', female: false, birthday: { season: 3, day: 14 },
    base: withBase({ happy: 20, lonely: 30, relaxed: 18, comfortable: 15 }), home: { x: 180, y: 90 },
    look: { style: 'short', hair: '#6b5a4a', skin: '#f2c7a0', shirt: '#eeeeee', shirtHi: '#ffffff', pants: '#4a5568' } },
  { id: 'Elliott', zh: '艾利歐特', en: 'Elliott', female: false, birthday: { season: 2, day: 5 },
    base: withBase({ happy: 22, lonely: 30, relaxed: 25, comfortable: 15 }), home: { x: 330, y: 120 },
    look: { style: 'bob', hair: '#9c3e2a', skin: '#f2c7a0', shirt: '#6b2e8c', shirtHi: '#8a4aab', pants: '#2a2a44' } },
  { id: 'Alex', zh: '亞力克斯', en: 'Alex', female: false, birthday: { season: 1, day: 13 },
    base: withBase({ happy: 28, sad: 10, lonely: 18, relaxed: 25, comfortable: 15 }), home: { x: 110, y: 150 },
    look: { style: 'short', hair: '#4a3320', skin: '#e8b48a', shirt: '#3f8f4a', shirtHi: '#55a863', pants: '#3b3b3b' } },
  { id: 'Abigail', zh: '阿比蓋爾', en: 'Abigail', female: true, birthday: { season: 2, day: 13 },
    base: withBase({ happy: 25, sad: 10, lonely: 22, relaxed: 22, comfortable: 12 }), home: { x: 290, y: 200 },
    look: { style: 'bob', hair: '#6b3fa0', skin: '#f2c7a0', shirt: '#2b2b2b', shirtHi: '#444444', pants: '#4a3c6e' } },
  { id: 'Penny', zh: '潘妮', en: 'Penny', female: true, birthday: { season: 2, day: 2 },
    base: withBase({ happy: 20, sad: 14, angry: 2, lonely: 28, comfortable: 12 }), home: { x: 40, y: 150 },
    look: { style: 'bun', hair: '#8a4a2a', skin: '#f2c7a0', shirt: '#c24a7a', shirtHi: '#d96b96', pants: '#6b4a8a' } },
  { id: 'Haley', zh: '海莉', en: 'Haley', female: true, birthday: { season: 0, day: 14 },
    base: withBase({ happy: 22, sad: 8, angry: 7, lonely: 15, relaxed: 25 }), home: { x: 220, y: 60 },
    look: { style: 'ponytail', hair: '#f0d070', skin: '#f2c7a0', shirt: '#f08cb0', shirtHi: '#f7aac6', pants: '#6a5a7a' } },
  { id: 'Emily', zh: '艾蜜莉', en: 'Emily', female: true, birthday: { season: 0, day: 27 },
    base: withBase({ happy: 35, sad: 6, angry: 2, lonely: 15, relaxed: 32, comfortable: 20 }), home: { x: 318, y: 196 },
    look: { style: 'bob', hair: '#3a9ad9', skin: '#e8c0a0', shirt: '#7cc4d8', shirtHi: '#9ad6e6', pants: '#5a3a7a' } },
  { id: 'Leah', zh: '莉亞', en: 'Leah', female: true, birthday: { season: 3, day: 23 },
    base: withBase({ happy: 25, sad: 9, lonely: 20, relaxed: 32, comfortable: 16 }), home: { x: 140, y: 128 },
    look: { style: 'ponytail', hair: '#c96a3a', skin: '#e8b48a', shirt: '#6f8f4a', shirtHi: '#86a95c', pants: '#4f4a3a' } },
  { id: 'Maru', zh: '瑪魯', en: 'Maru', female: true, birthday: { season: 1, day: 10 },
    base: withBase({ happy: 28, sad: 8, angry: 3, lonely: 18, relaxed: 25, comfortable: 15 }), home: { x: 210, y: 112 },
    look: { style: 'bob', hair: '#3a2a22', skin: '#f2c7a0', shirt: '#e8e8e8', shirtHi: '#ffffff', pants: '#3a5a8a' } }
];

const NPC_BY_ID = {};
NPC_LIST.forEach((d) => { NPC_BY_ID[d.id] = d; });
