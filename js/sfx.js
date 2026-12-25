// =====================================================
// 聲音：原創的「田園像素風」配樂與音效
// 全部用 Web Audio 即時合成，不含任何原作音檔或原作旋律
// 瀏覽器規定要等玩家第一次點擊或按鍵之後才能出聲
// =====================================================
const Sound = (function () {
  const PREF_KEY = 'shane_audio';
  const pref = { music: 55, sfx: 70, muted: false };
  try { Object.assign(pref, JSON.parse(localStorage.getItem(PREF_KEY)) || {}); } catch (e) {}

  let ac = null, master, musicBus, musicEnv, sfxBus, echo, noiseBuf;
  let unlocked = false;
  const env = { minutes: 360, season: 0, dialog: false };

  function savePref() { try { localStorage.setItem(PREF_KEY, JSON.stringify(pref)); } catch (e) {} }
  const curve = (v) => Math.pow(Math.max(0, Math.min(100, v)) / 100, 2);

  function init() {
    if (ac) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    master = ac.createGain();
    master.connect(comp); comp.connect(ac.destination);

    musicBus = ac.createGain(); musicEnv = ac.createGain();
    musicBus.connect(musicEnv); musicEnv.connect(master);
    // 小小的回聲，讓旋律有空間感
    echo = ac.createDelay(1); echo.delayTime.value = 0.33;
    const fb = ac.createGain(); fb.gain.value = 0.27;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2000;
    const wet = ac.createGain(); wet.gain.value = 0.25;
    echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(musicEnv);

    sfxBus = ac.createGain(); sfxBus.connect(master);

    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVolumes(true);
    return true;
  }

  function applyVolumes(instant) {
    if (!ac) return;
    const t = ac.currentTime, k = instant ? 0.001 : 0.08;
    master.gain.setTargetAtTime(pref.muted ? 0 : 1, t, k);
    musicBus.gain.setTargetAtTime(curve(pref.music) * 0.55, t, k);
    sfxBus.gain.setTargetAtTime(curve(pref.sfx) * 0.9, t, k);
  }

  function unlock() {
    if (!init()) return;
    if (ac.state === 'suspended') ac.resume();
    if (!unlocked) { unlocked = true; Music.start(); }
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!ac || !unlocked) return;
    if (document.hidden) ac.suspend(); else ac.resume();
  });

  const ready = () => ac && unlocked && !pref.muted && ac.state === 'running';
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function noteToMidi(s) {
    const m = /^([A-G])(#|b)?(\d)$/.exec(s);
    return (parseInt(m[3], 10) + 1) * 12 + NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }

  // ----- 基本發聲 -----
  function tone(f, t, dur, o) {
    o = o || {};
    const osc = ac.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = ac.createGain();
    const v = o.vol === undefined ? 0.2 : o.vol, a = o.a === undefined ? 0.004 : o.a;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01));
    let node = osc;
    if (o.lp) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; osc.connect(fl); node = fl; }
    node.connect(g);
    g.connect(o.bus || sfxBus);
    if (o.echo) g.connect(echo);
    if (o.vib) {
      const lfo = ac.createOscillator(), lg = ac.createGain();
      lfo.frequency.value = 5.2; lg.gain.value = f * o.vib;
      lfo.connect(lg); lg.connect(osc.frequency);
      lfo.start(t + 0.12); lfo.stop(t + dur + 0.05);
    }
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function noise(t, dur, o) {
    o = o || {};
    const src = ac.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    src.playbackRate.value = o.rate || 1;
    const fl = ac.createBiquadFilter();
    fl.type = o.type || 'bandpass'; fl.frequency.value = o.freq || 2000; fl.Q.value = o.q || 1;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol || 0.1, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(o.bus || sfxBus);
    src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.02);
  }

  // ----- 音效 -----
  const now = () => ac.currentTime + 0.005;
  const rand = (a, b) => a + Math.random() * (b - a);
  const FX = {
    click() { const t = now(); tone(1100, t, 0.045, { type: 'square', vol: 0.045, to: 1500, glide: 0.03, lp: 2800 }); },
    step(ground) {
      const t = now();
      if (ground === 'path') {
        noise(t, 0.07, { type: 'lowpass', freq: rand(700, 1000), vol: 0.22, rate: rand(0.8, 1.1) });
        tone(rand(90, 120), t, 0.05, { type: 'triangle', vol: 0.05 });
      } else {
        noise(t, 0.09, { type: 'bandpass', freq: rand(2600, 3800), q: 0.7, vol: 0.09, rate: rand(0.9, 1.2) });
      }
    },
    notify() {
      const t = now();
      tone(midi(88), t, 0.35, { vol: 0.09, echo: true });
      tone(midi(95), t + 0.09, 0.5, { vol: 0.09, echo: true });
      tone(midi(100), t + 0.09, 0.3, { type: 'triangle', vol: 0.02 });
    },
    open() { const t = now(); [72, 76, 79].forEach((m, i) => tone(midi(m), t + i * 0.05, 0.14, { type: 'triangle', vol: 0.08 })); },
    close() { const t = now(); [79, 72].forEach((m, i) => tone(midi(m), t + i * 0.05, 0.12, { type: 'triangle', vol: 0.06 })); },
    send() { const t = now(); tone(520, t, 0.09, { type: 'triangle', vol: 0.1, to: 880, glide: 0.06 }); },
    heartUp() { const t = now(); [84, 88, 91, 96].forEach((m, i) => tone(midi(m), t + i * 0.065, 0.32, { vol: 0.08, echo: true })); },
    heartDown() {
      const t = now();
      tone(330, t, 0.22, { type: 'square', vol: 0.05, to: 250, lp: 1200 });
      tone(247, t + 0.18, 0.32, { type: 'square', vol: 0.05, to: 165, lp: 1000 });
    },
    stageUp() {
      const t = now();
      [72, 76, 79, 84].forEach((m, i) => tone(midi(m), t + i * 0.09, 0.3, { type: 'triangle', vol: 0.09, echo: true }));
      [84, 88, 91].forEach((m) => tone(midi(m), t + 0.4, 0.9, { vol: 0.05, echo: true }));
    },
    memory() {
      const t = now(), scale = [84, 86, 88, 91, 93, 96];
      for (let i = 0; i < 4; i++) tone(midi(scale[Math.floor(Math.random() * scale.length)]), t + i * 0.06, 0.25, { vol: 0.05, echo: true });
    },
    newDay() { const t = now(); [67, 72, 76, 79, 84].forEach((m, i) => tone(midi(m), t + i * 0.12, 0.6, { vol: 0.07, echo: true, type: i % 2 ? 'sine' : 'triangle' })); },
    blip(pitch) { tone((pitch || 300) * rand(0.92, 1.1), now(), 0.04, { type: 'square', vol: 0.03, lp: 1600 }); },
    error() { const t = now(); tone(180, t, 0.12, { type: 'square', vol: 0.06, lp: 900 }); tone(130, t + 0.13, 0.2, { type: 'square', vol: 0.06, lp: 800 }); },
    peep() { const t = now(); tone(2200, t, 0.06, { vol: 0.05, to: 3100 }); tone(2400, t + 0.08, 0.06, { vol: 0.04, to: 3000 }); },
    pip() { tone(midi(91), now(), 0.18, { vol: 0.05 }); }
  };

  // ----- 環境音：白天鳥叫，晚上蟲鳴（冬天只有安靜的風）-----
  function ambient(dt) {
    if (!ready() || env.dialog) return;
    const h = env.minutes / 60;
    if (h < 19 && env.season !== 3 && Math.random() < dt * 0.12) {
      const t = now(), base = rand(2400, 3400), n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) tone(base * rand(0.95, 1.1), t + i * 0.11, 0.07, { vol: 0.022, to: base * rand(1.1, 1.35), glide: 0.06 });
    }
    if (h >= 20 && env.season !== 3 && Math.random() < dt * 0.5) {
      const t = now(), f = rand(4200, 4700);
      for (let i = 0; i < 3; i++) tone(f, t + i * 0.045, 0.025, { vol: 0.012 });
    }
    if (env.season === 3 && Math.random() < dt * 0.05) noise(now(), 1.6, { type: 'bandpass', freq: rand(400, 700), q: 2, vol: 0.03, rate: 0.5 });
  }

  // =====================================================
  // 配樂：四季各一首原創小曲（五聲音階為主的田園旋律）
  // 旋律寫法：音名:拍數，| 分小節；每小節 4 拍
  // =====================================================
  const SONGS = [
    { name: 'spring', bpm: 100, lead: 'flute', perc: true,
      chords: 'C G Am F C G F C F G Em Am F G C C',
      mel: 'E5:1 G5:1 A5:1 G5:1 | D5:1 E5:0.5 D5:0.5 B4:2 | C5:1 E5:1 A5:1.5 G5:0.5 | F5:1 E5:1 C5:2 | E5:1 G5:1 C6:1 B5:0.5 A5:0.5 | G5:2 D5:1 E5:1 | F5:1 A5:1 G5:1 E5:1 | C5:3 r:1 | A5:1.5 G5:0.5 F5:1 E5:1 | D5:1 G5:1 B5:2 | G5:1 E5:1 B4:1 E5:1 | A5:2 E5:1 C5:1 | F5:1 G5:1 A5:1 C6:1 | B5:1.5 A5:0.5 G5:1 D5:1 | E5:1 D5:1 C5:1 G4:1 | C5:3 r:1' },
    { name: 'summer', bpm: 112, lead: 'pluck', perc: true,
      chords: 'G C D G Em C D D G C Bm Em C D G G',
      mel: 'B4:0.5 D5:0.5 G5:1 F#5:0.5 G5:0.5 A5:1 | G5:1 E5:1 C5:2 | D5:0.5 E5:0.5 F#5:1 A5:1 F#5:1 | G5:3 r:1 | B5:1 A5:0.5 G5:0.5 E5:2 | E5:1 G5:1 A5:1 G5:1 | F#5:1 E5:1 D5:1 A4:1 | D5:2 r:2 | D5:0.5 G5:0.5 B5:1 A5:1 G5:1 | E5:1 G5:1 C6:2 | B5:1 A5:1 F#5:1 D5:1 | E5:1.5 F#5:0.5 G5:2 | C6:1 B5:1 A5:1 G5:1 | F#5:1 A5:1 D5:2 | G5:1 B5:1 D6:1 B5:1 | G5:3 r:1' },
    { name: 'fall', bpm: 86, lead: 'flute', perc: false,
      chords: 'Am F C G Am Dm E E F G C Am Dm E Am Am',
      mel: 'E5:1.5 D5:0.5 C5:1 A4:1 | C5:1 D5:1 A5:2 | G5:1 E5:1 C5:1 E5:1 | D5:3 r:1 | E5:1 A5:1 G5:1 E5:1 | F5:1.5 E5:0.5 D5:2 | B4:1 E5:1 G#5:1 B5:1 | B5:2 G#5:1 E5:1 | A5:1 C6:1 A5:1 F5:1 | G5:1.5 F5:0.5 E5:1 D5:1 | E5:1 G5:1 C6:2 | A5:2 E5:2 | F5:1 E5:1 D5:1 A4:1 | G#4:1 B4:1 E5:1 D5:1 | C5:1 B4:1 A4:2 | A4:3 r:1' },
    { name: 'winter', bpm: 74, lead: 'bell', perc: false,
      chords: 'D Bm G A D Bm Em A G A F#m Bm G A D D',
      mel: 'F#5:2 A5:1 D6:1 | C#6:1 B5:1 F#5:2 | G5:1 B5:1 D6:1 B5:1 | A5:3 r:1 | F#5:1 E5:1 D5:1 A5:1 | B5:2 A5:1 F#5:1 | G5:1 F#5:1 E5:1 B4:1 | E5:3 r:1 | D6:1.5 C#6:0.5 B5:1 G5:1 | A5:1 E5:1 C#6:2 | A5:1 F#5:1 C#5:1 F#5:1 | D6:2 B5:2 | B5:1 A5:1 G5:1 D5:1 | E5:1 F#5:1 G5:1 C#5:1 | D5:1 F#5:1 A5:1 F#5:1 | D5:3 r:1' }
  ];
  SONGS.forEach((s) => {
    s.events = [];
    let beat = 0;
    s.mel.split('|').forEach((bar, bi) => {
      beat = bi * 4;
      bar.trim().split(/\s+/).forEach((tok) => {
        const [n, d] = tok.split(':');
        const dur = parseFloat(d);
        if (n !== 'r') s.events.push({ beat, m: noteToMidi(n), dur });
        beat += dur;
      });
    });
    s.chordList = s.chords.split(' ').map((c) => {
      const m = /^([A-G])(#)?(m)?$/.exec(c);
      const pc = NOTE_PC[m[1]] + (m[2] ? 1 : 0);
      return { pc, minor: !!m[3] };
    });
    s.len = s.chordList.length * 4;
  });

  function lead(kind, f, t, dur) {
    if (kind === 'bell') {
      tone(f, t, dur * 1.6 + 0.4, { vol: 0.075, bus: musicBus, echo: true });
      tone(f * 2, t, 0.5, { vol: 0.02, bus: musicBus });
      tone(f * 3.01, t, 0.25, { vol: 0.012, bus: musicBus });
    } else if (kind === 'pluck') {
      tone(f, t, Math.min(dur, 0.9) + 0.25, { type: 'triangle', vol: 0.085, bus: musicBus, echo: true });
      tone(f * 2, t, 0.12, { vol: 0.02, bus: musicBus });
    } else {
      tone(f, t, dur * 0.95 + 0.1, { type: 'triangle', vol: 0.075, a: 0.03, vib: 0.006, bus: musicBus, echo: true, lp: 2600 });
      tone(f, t, dur * 0.9, { vol: 0.03, a: 0.04, bus: musicBus, detune: 6 });
    }
  }

  // 音樂預先排好的長度（秒）：主線程偶爾忙碌時，已排好的音符仍會照常播放
  const MUSIC_AHEAD = 0.7;
  const Music = (function () {
    let idx = 0, want = 0, pos = 0, next = 0, timer = null, loop = 0;
    function start() {
      if (timer || !ac) return;
      idx = want = env.season; pos = 0; loop = 0;
      next = ac.currentTime + MUSIC_AHEAD;
      timer = setInterval(schedule, 60);
      updateEnv(true);
    }
    function schedule() {
      if (!ac || ac.state !== 'running') return;
      while (next < ac.currentTime + MUSIC_AHEAD) {
        const s = SONGS[idx], spb = 60 / s.bpm;
        if (pos % 4 === 0 && want !== idx) { idx = want; pos = 0; loop = 0; continue; }
        slice(s, pos, next, spb);
        pos += 0.5; next += spb * 0.5;
        if (pos >= s.len) { pos = 0; loop += 1; }
      }
    }
    function slice(s, p, t, spb) {
      s.events.forEach((e) => { if (e.beat === p) lead(s.lead, midi(e.m + (loop % 2 && s.lead === 'bell' ? 12 : 0)), t, e.dur * spb); });
      const bar = Math.floor(p / 4), inBar = p - bar * 4;
      const ch = s.chordList[bar];
      const third = ch.minor ? 3 : 4;
      let root = 48 + ch.pc; if (root > 55) root -= 12;
      if (inBar === 0) tone(midi(root - 12), t, spb * 1.8, { type: 'triangle', vol: 0.11, bus: musicBus });
      if (inBar === 2) tone(midi(root - 5), t, spb * 1.6, { type: 'triangle', vol: 0.08, bus: musicBus });
      const tones = [root, root + third, root + 7, root + 12];
      const pat = s.name === 'winter' ? [0, null, 2, null, 3, null, 2, null] : [0, 2, 1, 2, 3, 2, 1, 2];
      const k = pat[Math.round(inBar * 2)];
      if (k !== null) tone(midi(tones[k] + 12), t, 0.4, { vol: s.name === 'winter' ? 0.03 : 0.028, bus: musicBus });
      if (s.perc && (inBar % 1) === 0.5) noise(t, 0.04, { type: 'highpass', freq: 6000, vol: 0.025, bus: musicBus });
    }
    return { start, setSeason: (i) => { want = i; } };
  })();

  // 夜深之後音樂漸弱（像原作一樣，深夜只剩蟲鳴）；對話時稍微壓低
  function updateEnv(instant) {
    if (!ac) return;
    const h = env.minutes / 60;
    let night = 1;
    if (h >= 20) night = Math.max(0.25, 1 - (h - 20) / 2 * 0.75);
    const target = night * (env.dialog ? 0.7 : 1);
    musicEnv.gain.setTargetAtTime(target, ac.currentTime, instant ? 0.01 : 0.8);
  }

  let lastEnv = '';
  function setEnv(minutes, season, dialog) {
    env.minutes = minutes; env.season = season; env.dialog = dialog;
    const key = `${Math.floor(minutes / 10)}|${season}|${dialog}`;
    if (key !== lastEnv) { lastEnv = key; Music.setSeason(season); updateEnv(false); }
  }

  const api = {
    play(name, arg) { if (ready() && FX[name]) FX[name](arg); },
    tick(dt) { ambient(dt); },
    setEnv,
    get prefs() { return Object.assign({}, pref); },
    set(key, val) { pref[key] = val; savePref(); applyVolumes(false); },
    toggleMute() { pref.muted = !pref.muted; savePref(); applyVolumes(false); return pref.muted; },
    get unlocked() { return unlocked; }
  };
  return api;
})();
