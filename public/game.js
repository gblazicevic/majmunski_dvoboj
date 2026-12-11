'use strict';
/*
 * Majmunski dvoboj — 2D igra na poteze za 2 igrača (canvas, čisti JavaScript).
 * Sve je nacrtano kodom, nema slika ni vanjskih biblioteka.
 */
(() => {
  // ============================================================
  //  KONSTANTE I POSTAVKE
  // ============================================================
  const W = 1280, H = 720, TAU = Math.PI * 2;
  const BEDROCK_Y = 694;        // ispod ovoga je neuništiva stijena
  const GRAVITY = 900;          // px/s²
  const WIND_ACC = 140;         // najjače ubrzanje vjetra (px/s²)
  const MAX_DRAG = 220;         // koliko treba povući mišem za 100 % snage
  const PREVIEW_LEN = 170;      // duljina pomoćne putanje
  const MAX_HP = 200;
  const MONEY = [60, 35, 20];   // glava, trup, noge
  const SPLASH_MONEY = 20;
  const ZONE_NAME = ['GLAVA!', 'trup', 'noge'];
  const STORAGE_KEY = 'majmunski-dvoboj-v1';

  // Oružja redom kojim se otključavaju. dmg = [glava, trup, noge]
  const WEAPONS = [
    { id: 'banana', name: 'Banana', desc: 'Klasika. Lagana, pa je vjetar jako nosi.',
      speed: 1150, grav: 1, wind: 1, dmg: [12, 8, 5], crater: 16,
      unlock: 0, startAmmo: -1, pack: 0, packAmmo: 0, kind: 'banana' },
    { id: 'rock', name: 'Kamen', desc: 'Teži od banane i jače udara. Vjetar ga manje nosi.',
      speed: 1150, grav: 1.05, wind: 0.6, dmg: [18, 12, 7], crater: 22,
      unlock: 60, startAmmo: 6, pack: 25, packAmmo: 6, kind: 'rock' },
    { id: 'sling', name: 'Praćka', desc: 'Brži i ravniji hitac kamenčićem.',
      speed: 1350, grav: 0.9, wind: 0.5, dmg: [25, 16, 10], crater: 18,
      unlock: 160, startAmmo: 6, pack: 50, packAmmo: 6, kind: 'pebble' },
    { id: 'bow', name: 'Luk i strijela', desc: 'Brzo i precizno, strijela leti ravnije.',
      speed: 1550, grav: 0.75, wind: 0.4, dmg: [34, 22, 13], crater: 14,
      unlock: 300, startAmmo: 5, pack: 80, packAmmo: 5, kind: 'arrow' },
    { id: 'flint', name: 'Kremenjača', desc: 'Stari pištolj. Gotovo ravna putanja i jak pogodak.',
      speed: 2200, grav: 0.3, wind: 0.1, dmg: [45, 30, 17], crater: 16,
      unlock: 480, startAmmo: 3, pack: 120, packAmmo: 3, kind: 'bullet' },
    { id: 'ak', name: 'AK-47', desc: 'Rafal od 5 metaka s malim rasipanjem. Streljivo = rafali.',
      speed: 2400, grav: 0.3, wind: 0.08, dmg: [14, 9, 5], crater: 10, burst: 5, spread: 0.035,
      unlock: 720, startAmmo: 3, pack: 180, packAmmo: 3, kind: 'tracer' },
    { id: 'bazooka', name: 'Bazooka', desc: 'Raketa koja eksplodira i ruši planinu. Pazi na sebe!',
      speed: 1200, grav: 0.7, wind: 0.7, dmg: [70, 50, 35], crater: 65, explosive: { radius: 110, maxDmg: 35 },
      unlock: 1100, startAmmo: 1, pack: 280, packAmmo: 1, kind: 'rocket' },
  ];
  const WBY = Object.fromEntries(WEAPONS.map(w => [w.id, w]));

  const STYLE = [
    { fur: '#9a5425', furDark: '#64340f', face: '#efc89b', band: '#d62828', ui: '#ff8a5c' },
    { fur: '#5c6878', furDark: '#3a4350', face: '#dcd0bd', band: '#2b7de9', ui: '#7cc4ff' },
  ];

  // ============================================================
  //  POMOĆNE FUNKCIJE
  // ============================================================
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[(Math.random() * arr.length) | 0];
  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function leaf(c, x, y, len, ang, width, color) {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = color;
    c.beginPath(); c.moveTo(0, 0);
    c.quadraticCurveTo(len * 0.5, -width, len, 0);
    c.quadraticCurveTo(len * 0.5, width, 0, 0);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.92, 0); c.stroke();
    c.restore();
  }

  // ============================================================
  //  MAPE (teme). Oblik terena je isti, mijenja se samo izgled.
  // ============================================================
  const THEMES = {
    jungle: {
      id: 'jungle', name: 'Džungla', snow: false,
      sky: ['#9fd8c9', '#d3edbf', '#86b874'], sun: '255,250,215', sunA: 0.95, rays: 0.09,
      far: { colors: ['#9cc8a6', '#a7d1ad', '#8fbf9b'], fill: '#86b493' },
      mid: { colors: ['#6ea77a', '#5f9a6c', '#78b083'], fill: '#5b8f66' },
      mist: '235,250,230',
      trunk: ['#3a2819', '#5a3f28', '#30200f'], branch: '#4a3423',
      canopy: ['#2e5e36', '#3a7444', '#28533a', '#447f48'], canopyHi: 'rgba(160,220,140,0.18)',
      palmTrunk: '#6b5236', palmLeaf: ['#2f6b34', '#3d8040'],
      drape: '#35602a', drapeLeaf: '#3f7a33',
      vine: ['#3d6b2c', '#4a7a33'], vineLeaf: '#4f8a36',
      ground: ['#857560', '#6a5640', '#54402c', '#3a2a1c'],
      top1: { color: '#2d6e27', width: 12, dy: 2 }, top2: { color: '#5daa40', width: 5, dy: -1 },
      fgTrunk: ['#140d07', '#33210f', '#1f140a'], fgVine: '#24481f', fgVineLeaf: '#2b5a26',
      fgLeaves: ['#173d1d', '#1f4d25', '#2a6130', '#204a22'],
      dirt: ['#6b5640', '#54402c', '#857560', '#3f8f2f'], dust: '#b9a88e',
    },
    snow: {
      id: 'snow', name: 'Snježna džungla', snow: true,
      sky: ['#a9bccb', '#e3ebf1', '#cfdde4'], sun: '255,255,255', sunA: 0.8, rays: 0.05,
      far: { colors: ['#c3d2d7', '#cfdde1', '#b8c8cd'], fill: '#b6c7cc' },
      mid: { colors: ['#8ea6a9', '#7f989c', '#9bb1b4'], fill: '#80999d' },
      mist: '246,250,255',
      trunk: ['#3d332c', '#5d5048', '#342a23'], branch: '#4d413a',
      canopy: ['#2c4b43', '#365a4f', '#26413a', '#40655a'], canopyHi: 'rgba(255,255,255,0.10)',
      palmTrunk: '#6b5d50', palmLeaf: ['#2d4c44', '#3a5d52'],
      drape: '#5c6f66', drapeLeaf: '#dfe9ee',
      vine: ['#62756c', '#6e8277'], vineLeaf: '#e2ebef',
      ground: ['#8a8580', '#6d655c', '#574d43', '#3b332b'],
      top1: { color: '#c3d4df', width: 17, dy: 1 }, top2: { color: '#ffffff', width: 10, dy: -2 },
      fgTrunk: ['#17120e', '#352a22', '#211a15'], fgVine: '#3d4d46', fgVineLeaf: '#cfdce2',
      fgLeaves: ['#1b352f', '#22423a', '#2b4f45', '#1f3c35'],
      dirt: ['#ffffff', '#e8f0f5', '#6d655c', '#574d43'], dust: '#eef3f7',
    },
  };
  const MAP_KEY = 'majmunski-dvoboj-mapa';
  let T = THEMES.jungle; // trenutna tema
  function setTheme(id) { T = THEMES[id] || THEMES.jungle; Sound.setTrack(T.id); } // svaka mapa ima svoju glazbu
  // snijeg na vrhu nečega okruglog (krošnje, grmovi)
  function snowCap(c, x, y, r, a = 0.9) {
    c.save();
    c.fillStyle = `rgba(255,255,255,${a})`;
    c.beginPath(); c.ellipse(x, y - r * 0.45, r * 0.82, r * 0.5, 0, Math.PI, TAU); c.closePath(); c.fill();
    c.restore();
  }

  // ============================================================
  //  CANVAS I SLOJEVI
  // ============================================================
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const bgCanvas = makeCanvas(W, H);      // statična pozadina džungle
  const terrainCanvas = makeCanvas(W, H); // uništivi teren
  const fgCanvas = makeCanvas(W, H);      // drveće u prvom planu
  const tctx = terrainCanvas.getContext('2d', { willReadFrequently: true });
  let mask = new Uint8Array(W * H);       // 1 = čvrsti teren
  let vines = [], motes = [];

  // S = trajno stanje (sprema se u JSON), G = privremeno stanje u igri
  let S = null;
  const G = {
    phase: 'menu', // menu | aim | fire | wait | point
    reviveTimer: null,
    monkeys: [], projectiles: [], queue: [], particles: [], texts: [], fallingLeaves: [],
    aim: null, fireTime: 0, waitTimer: 0, shake: 0, time: 0, banner: null, turnRecord: null,
    leafTimer: 0,
  };

  // ============================================================
  //  ZVUK (WebAudio, sve sintetizirano)
  // ============================================================
  // Pozadinska glazba za svaku mapu (datoteke u public/audio/)
  const MUSIC_FILES = {
    jungle: 'audio/background_music_monkeys.wav',
    snow:   'audio/monkeys_christmas_background.wav',
  };

  // ------------------------------------------------------------
  //  ZVUKOVI ORUŽJA — svako oružje ima 3 zvuka:
  //    fire   = kad se baci / ispali
  //    ground = kad udari u tlo / planinu
  //    monkey = kad pogodi drugog majmuna
  //  Promašaj izvan mape nema zvuka.
  //
  //  Kako dodati zvuk: stavi datoteku u navedenu mapu s navedenim imenom
  //  (npr. public/audio/rock/rock_thrown.mp3) i to je to. Ako datoteke nema,
  //  taj se zvuk jednostavno ne čuje. Možeš upisati i drugo ime ili format
  //  (.mp3, .wav, .ogg).
  //  Za glasnoću jednog zvuka umjesto teksta upiši objekt:
  //    ground: { file: 'audio/banana/banana_hit_ground.mp3', volume: 1.5 }
  //  (1 = normalno, 0.5 = upola tiše, 2 = duplo glasnije)
  // ------------------------------------------------------------
  const WEAPON_SOUNDS = {
    banana: {
      fire:   'audio/banana/banana_thrown.mp3',
      ground: 'audio/banana/banana_hit_ground.mp3',
      monkey: 'audio/banana/banana_hit_monkey.mp3',
    },
    rock: {
      fire:   'audio/rock/rock_thrown.mp3',
      ground: 'audio/rock/rock_hit_ground.mp3',
      monkey: 'audio/rock/rock_hit_monkey.mp3',
    },
    sling: {
      fire:   'audio/sling/sling_fired.mp3',
      ground: 'audio/sling/sling_hit_ground.mp3',
      monkey: 'audio/sling/sling_hit_monkey.mp3',
    },
    bow: {
      fire:   'audio/bow/bow_fired.mp3',
      ground: { file: 'audio/bow/bow_hit_ground.mp3', volume: 8 },
      monkey: 'audio/bow/bow_hit_monkey.mp3',
    },
    flint: {
      fire:   { file: 'audio/flint/flint_fired.mp3', volume: 3 },
      ground: { file: 'audio/flint/flint_hit_ground.mp3', volume: 8 },
      monkey: 'audio/flint/flint_hit_monkey.mp3',
    },
    ak: { // svira za svaki od 5 metaka u rafalu
      fire:   'audio/ak/ak_fired.mp3',
      ground: 'audio/ak/ak_hit_ground.mp3',
      monkey: 'audio/ak/ak_hit_monkey.mp3',
    },
    bazooka: {
      fire:   { file: 'audio/bazooka/bazooka_fired.mp3', volume: 3},
      ground: { file: 'audio/bazooka/bazooka_explode.mp3', volume: 4 },
      monkey: { file: 'audio/bazooka/bazooka_explode.mp3', volume: 4 }
    },
  };

  // Ostali zvukovi sučelja (kupnja, novi potez, osvojen bod, odbijeno) su
  // sintetizirani. Ako želiš datoteku umjesto njih, upiši je ovdje:
  const UI_SOUNDS = {
    // buy:  'audio/ui/buy.mp3',
    // turn: 'audio/ui/turn.mp3',
    // win:  'audio/ui/win.mp3',
    // deny: 'audio/ui/deny.mp3',
  };

  const SETTINGS_KEY = 'majmunski-dvoboj-postavke';
  const DEFAULT_SETTINGS = { music: 0.3, sfx: 0.8, muted: false };

  const Sound = {
    ac: null, noiseBuf: null,
    masterGain: null, sfxGain: null, musicGain: null,
    musicStarted: false, musicEl: null, buffers: {},
    wantTrack: 'jungle', current: null, musicBufs: {}, trackToken: 0,
    settings: { ...DEFAULT_SETTINGS },
    get muted() { return this.settings.muted; },
    loadSettings() {
      try {
        const j = JSON.parse(localStorage.getItem(SETTINGS_KEY));
        if (j) {
          if (typeof j.music === 'number') this.settings.music = clamp(j.music, 0, 1);
          if (typeof j.sfx === 'number') this.settings.sfx = clamp(j.sfx, 0, 1);
          this.settings.muted = !!j.muted;
        }
      } catch (e) { /* zadane postavke */ }
    },
    saveSettings() {
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) { /* ignore */ }
    },
    set(key, value) {
      this.settings[key] = value;
      this.applyVolumes();
      this.saveSettings();
    },
    init() {
      if (this.ac) {
        if (this.ac.state === 'suspended') this.ac.resume();
        this.startMusic();
        return;
      }
      try {
        this.ac = new (window.AudioContext || window.webkitAudioContext)();
        const len = this.ac.sampleRate;
        this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.masterGain = this.ac.createGain();
        this.sfxGain = this.ac.createGain();
        this.musicGain = this.ac.createGain();
        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.masterGain.connect(this.ac.destination);
        this.musicGain.gain.value = 0; // glazba se lagano pojača (fade-in)
        this.applyVolumes(0.15);
        this.loadSfxFiles();
      } catch (e) { this.ac = null; }
      this.startMusic();
    },
    applyVolumes(sfxRamp = 0.05) {
      const st = this.settings;
      const music = st.muted ? 0 : st.music * st.music; // kvadrat = prirodniji osjećaj slidera
      const sfx = st.muted ? 0 : st.sfx * st.sfx;
      if (this.ac) {
        const t = this.ac.currentTime;
        this.sfxGain.gain.setTargetAtTime(sfx, t, sfxRamp);
        if (this.musicStarted) this.musicGain.gain.setTargetAtTime(music, t, 0.08);
      }
      if (this.musicEl) this.musicEl.volume = music;
    },
    async startMusic() {
      if (this.musicStarted) return;
      this.musicStarted = true;
      // ukupna glasnoća glazbe se lagano pojača od nule do postavke sa slidera.
      // Postavlja se ovdje, a ne u playTrack, jer prvi klik (npr. "Nova runda" ili
      // odabir mape) odmah traži novu pjesmu pa bi prva bila preskočena.
      if (this.ac) {
        const st = this.settings;
        this.musicGain.gain.setTargetAtTime(st.muted ? 0 : st.music * st.music, this.ac.currentTime, 1.2);
      }
      this.playTrack(this.wantTrack, true);
    },
    // promjena mape -> druga glazba (pretapanje)
    setTrack(key) {
      this.wantTrack = MUSIC_FILES[key] ? key : 'jungle';
      if (this.musicStarted) this.playTrack(this.wantTrack, false);
    },
    async playTrack(key, first) {
      if (this.current && this.current.key === key) return;
      const token = ++this.trackToken; // ako se u međuvremenu odabere druga mapa, ova se odustane
      const file = MUSIC_FILES[key];
      const vol = () => (this.settings.muted ? 0 : this.settings.music * this.settings.music);
      // Preko servera: WebAudio petlja bez ikakve pauze na spoju
      if (this.ac && location.protocol !== 'file:') {
        try {
          let buf = this.musicBufs[key];
          if (!buf) {
            const r = await fetch(file);
            if (!r.ok) throw new Error('nema glazbe');
            buf = await this.ac.decodeAudioData(await r.arrayBuffer());
            this.musicBufs[key] = buf;
          }
          if (token !== this.trackToken) return;
          const t = this.ac.currentTime;
          if (this.current) { // stara glazba se utiša pa zaustavi
            const old = this.current;
            old.gain.gain.cancelScheduledValues(t);
            old.gain.gain.setTargetAtTime(0, t, 0.35);
            try { old.src.stop(t + 2.5); } catch (e) { /* ignore */ }
          }
          const g = this.ac.createGain();
          g.gain.value = 0;
          g.gain.setTargetAtTime(1, t, first ? 0.05 : 0.5);
          g.connect(this.musicGain);
          const src = this.ac.createBufferSource();
          src.buffer = buf; src.loop = true;
          src.connect(g);
          src.start();
          this.current = { key, src, gain: g };
          return;
        } catch (e) { /* probaj <audio> */ }
      }
      // Rezerva (npr. kad je index.html otvoren dvoklikom)
      try {
        if (this.musicEl) this.musicEl.pause();
        this.musicEl = new Audio(file);
        this.musicEl.loop = true;
        this.musicEl.volume = vol();
        this.current = { key, src: null, gain: null };
        await this.musicEl.play();
      } catch (e) { /* preglednik ne dopušta ili nema datoteke */ }
    },
    // svi zvukovi iz datoteka: { 'banana.fire': {file, volume}, 'buy': {...}, ... }
    soundList() {
      const list = {};
      const add = (key, v) => {
        if (!v) return;
        const o = typeof v === 'string' ? { file: v, volume: 1 } : { file: v.file, volume: v.volume ?? 1 };
        if (o.file) list[key] = o;
      };
      for (const [w, ev] of Object.entries(WEAPON_SOUNDS)) for (const [e, v] of Object.entries(ev)) add(`${w}.${e}`, v);
      for (const [k, v] of Object.entries(UI_SOUNDS)) add(k, v);
      return list;
    },
    async loadSfxFiles() {
      this.files = this.soundList();
      if (location.protocol === 'file:') return; // tada svira preko <audio>, vidi playFile
      let existing = null; // popis datoteka sa servera (ako ga nema, probaj sve)
      try { const r = await fetch('/api/audio', { cache: 'no-store' }); if (r.ok) existing = new Set(await r.json()); } catch (e) { existing = null; }
      await Promise.all(Object.entries(this.files).map(async ([key, o]) => {
        if (existing && !existing.has(o.file.replace(/^\.?\//, ''))) return;
        try {
          const r = await fetch(o.file);
          if (r.ok) this.buffers[key] = await this.ac.decodeAudioData(await r.arrayBuffer());
        } catch (e) { /* nema datoteke ili se ne može dekodirati -> tišina */ }
      }));
    },
    playFile(key) {
      if (this.muted || !this.ac) return false;
      const o = (this.files || {})[key];
      if (!o) return false;
      const buf = this.buffers[key];
      if (buf) {
        const src = this.ac.createBufferSource(); src.buffer = buf;
        const g = this.ac.createGain(); g.gain.value = o.volume;
        src.connect(g); g.connect(this.sfxGain); src.start();
        return true;
      }
      if (location.protocol === 'file:') {
        const a = new Audio(o.file);
        const sfx = this.settings.sfx * this.settings.sfx;
        a.volume = clamp(sfx * o.volume, 0, 1);
        a.play().catch(() => {});
        return true;
      }
      return false;
    },
    // zvuk oružja: event = 'fire' | 'ground' | 'monkey'
    weapon(id, event) { this.playFile(`${id}.${event}`); },
    noise(dur, freq, vol, type = 'lowpass') {
      const ac = this.ac, t = ac.currentTime;
      const src = ac.createBufferSource(); src.buffer = this.noiseBuf;
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t); src.stop(t + dur);
    },
    tone(f1, f2, dur, vol, wave = 'sine') {
      const ac = this.ac, t = ac.currentTime;
      const o = ac.createOscillator(); o.type = wave;
      o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
      const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(this.sfxGain); o.start(t); o.stop(t + dur);
    },
    play(name) {
      if (this.muted || !this.ac) return;
      if (this.playFile(name)) return;
      try {
        switch (name) {
          case 'buy': this.tone(660, 990, 0.1, 0.1, 'triangle'); setTimeout(() => this.tone(990, 1320, 0.12, 0.1, 'triangle'), 90); break;
          case 'turn': this.tone(520, 780, 0.15, 0.06, 'triangle'); break;
          case 'win': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.25, 0.12, 'triangle'), i * 150)); break;
          case 'deny': this.tone(200, 140, 0.15, 0.1, 'square'); break;
        }
      } catch (e) { /* zvuk nije bitan */ }
    },
  };

  // ============================================================
  //  SPREMANJE (score.json preko servera, ili localStorage)
  // ============================================================
  const Storage = {
    mode: 'local',
    async init() {
      if (location.protocol === 'file:') { this.mode = 'local'; return; }
      try {
        const r = await fetch('/api/state', { cache: 'no-store' });
        this.mode = r.ok ? 'server' : 'local';
      } catch (e) { this.mode = 'local'; }
    },
    async load() {
      try {
        if (this.mode === 'server') {
          const r = await fetch('/api/state', { cache: 'no-store' });
          const j = await r.json();
          return validState(j) ? j : null;
        }
        const j = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return validState(j) ? j : null;
      } catch (e) { return null; }
    },
    save(state) {
      if (!state) return;
      state.updatedAt = new Date().toISOString();
      const body = JSON.stringify(state);
      if (this.mode === 'server') {
        fetch('/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
          .catch(() => { this.mode = 'local'; this.save(state); updateSaveInfo(); });
      } else {
        try { localStorage.setItem(STORAGE_KEY, body); } catch (e) { /* ignore */ }
      }
    },
    label() {
      return this.mode === 'server'
        ? '💾 Stanje se sprema u score.json'
        : '💾 Stanje se sprema u preglednik (za score.json pokreni "npm start")';
    },
  };
  function validState(j) { return j && j.version === 1 && Array.isArray(j.players) && j.players.length === 2; }

  // ============================================================
  //  STANJE RUNDE
  // ============================================================
  function randWind() { return Math.round((Math.random() * 2 - 1) * 100) / 100; }

  function newState(names, looks, map) {
    return {
      version: 1,
      map: THEMES[map] ? map : 'jungle', // izgled mape: 'jungle' ili 'snow'
      seed: (Math.random() * 1e9) | 0,
      startedAt: new Date().toISOString(),
      updatedAt: null,
      finishedAt: null,
      turn: 1,
      current: 0,
      wind: randWind(),
      winner: null, // ostavljeno radi kompatibilnosti, igra više ne završava
      score: [0, 0],      // bodovi: koliko je puta tko srušio protivnika
      point: 1,           // koji se bod trenutno igra
      pointHistory: [],   // tko je osvojio koji bod
      pendingRevive: false,
      nextStarter: null,
      craters: [],  // [x, y, r] — da se teren može obnoviti nakon osvježavanja
      log: [],
      players: [0, 1].map(i => ({
        name: (names[i] || '').trim() || `Igrač ${i + 1}`,
        look: Object.assign(defaultLook(i), looks && looks[i]),
        hp: MAX_HP, maxHp: MAX_HP, money: 0,
        selected: 'banana',
        unlocked: { banana: true },
        ammo: { banana: -1 }, // -1 = neograničeno
        x: i === 0 ? 110 : 1170, y: 0,
        stats: { shots: 0, hits: 0, head: 0, torso: 0, legs: 0, splash: 0, damageDealt: 0, damageTaken: 0, moneyEarned: 0, moneySpent: 0 },
      })),
    };
  }
  const cur = () => S.players[S.current];
  const hasAmmo = (p, id) => !!p.unlocked[id] && (p.ammo[id] === -1 || p.ammo[id] > 0);

  // ============================================================
  //  TEREN
  // ============================================================
  function terrainTopFn(seed) {
    const r = mulberry32(seed);
    const ph = [r() * TAU, r() * TAU, r() * TAU, r() * TAU];
    const peak = 370 + r() * 60;
    const width = 150 + r() * 25;
    const skew = (r() - 0.5) * 40;
    return x => {
      const ground = 612 + Math.sin(x * 0.011 + ph[0]) * 6 + Math.sin(x * 0.037 + ph[1]) * 3;
      const d = (x - W / 2 - skew) / width;
      const m = Math.exp(-d * d);
      const rough = (Math.sin(x * 0.045 + ph[2]) * 14 + Math.sin(x * 0.12 + ph[3]) * 5) * m;
      return ground - peak * m - rough;
    };
  }

  function buildTerrain(seed) {
    const r = mulberry32(seed + 77);
    const top = terrainTopFn(seed);
    const tops = new Float32Array(W + 1);
    for (let x = 0; x <= W; x++) tops[x] = top(x);
    const c = tctx;
    c.clearRect(0, 0, W, H);

    // tijelo terena
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W; x += 2) c.lineTo(x, tops[x]);
    c.lineTo(W, H); c.closePath();
    const g = c.createLinearGradient(0, 200, 0, H);
    g.addColorStop(0, T.ground[0]); g.addColorStop(0.45, T.ground[1]); g.addColorStop(0.75, T.ground[2]); g.addColorStop(1, T.ground[3]);
    c.fillStyle = g; c.fill();

    // tekstura (slojevi, kamenčići, korijenje)
    c.save(); c.clip();
    for (let y = 230; y < BEDROCK_Y; y += 18 + r() * 10) {
      c.strokeStyle = `rgba(30,20,10,${0.08 + r() * 0.1})`; c.lineWidth = 2 + r() * 3;
      c.beginPath();
      const a = r() * TAU;
      for (let x = 0; x <= W; x += 16) c.lineTo(x, y + Math.sin(x * 0.02 + a) * 6);
      c.stroke();
    }
    for (let i = 0; i < 2600; i++) {
      const x = r() * W, y = 200 + r() * (H - 200);
      c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${0.08 + r() * 0.15})` : `rgba(255,240,210,${0.05 + r() * 0.08})`;
      c.fillRect(x, y, 1 + r() * 3, 1 + r() * 3);
    }
    for (let i = 0; i < 90; i++) {
      const x = r() * W, y = 260 + r() * (H - 280);
      c.fillStyle = `rgba(${150 + r() * 40},${145 + r() * 30},${135 + r() * 20},0.55)`;
      c.beginPath(); c.ellipse(x, y, 3 + r() * 9, 2 + r() * 6, r() * 3, 0, TAU); c.fill();
    }
    c.strokeStyle = 'rgba(60,35,15,0.45)'; c.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      const x = r() * W; let y = tops[Math.floor(x)] + 8;
      c.beginPath(); c.moveTo(x, y);
      let xx = x;
      for (let k = 0; k < 5; k++) { xx += (r() - 0.5) * 20; y += 6 + r() * 8; c.lineTo(xx, y); }
      c.stroke();
    }
    c.restore();

    // trava i mahovina na vrhu
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath();
    for (let x = 0; x <= W; x += 2) c.lineTo(x, tops[x] + T.top1.dy);
    c.strokeStyle = T.top1.color; c.lineWidth = T.top1.width; c.stroke();
    c.beginPath();
    for (let x = 0; x <= W; x += 2) c.lineTo(x, tops[x] + T.top2.dy);
    c.strokeStyle = T.top2.color; c.lineWidth = T.top2.width; c.stroke();

    // neuništiva stijena na dnu
    const bg = c.createLinearGradient(0, BEDROCK_Y, 0, H);
    bg.addColorStop(0, '#3b3632'); bg.addColorStop(1, '#1c1916');
    c.fillStyle = bg; c.fillRect(0, BEDROCK_Y, W, H - BEDROCK_Y);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = `rgba(${90 + r() * 30},${85 + r() * 25},${80 + r() * 20},0.6)`;
      c.beginPath(); c.ellipse(r() * W, BEDROCK_Y + 4 + r() * 22, 4 + r() * 10, 2 + r() * 4, 0, 0, TAU); c.fill();
    }

    // maska za sudare (prije sitnih vlati trave)
    const img = c.getImageData(0, 0, W, H).data;
    mask = new Uint8Array(W * H);
    for (let i = 0, n = W * H; i < n; i++) mask[i] = img[i * 4 + 3] > 110 ? 1 : 0;

    // vlati trave i cvjetići (samo ukras) — ili grudice snijega
    if (T.snow) {
      for (let x = 0; x < W; x += 5) {
        c.fillStyle = r() < 0.5 ? '#ffffff' : '#eef4f8';
        circle(c, x + r() * 4, tops[x] - 4 - r() * 2, 2 + r() * 3);
      }
      c.fillStyle = 'rgba(150,180,205,0.35)'; // plavkasta sjena ispod snijega
      for (let x = 0; x < W; x += 3) c.fillRect(x, tops[x] + 6, 3, 2);
      return;
    }
    c.lineWidth = 1.5;
    for (let x = 0; x < W; x += 3) {
      const y = tops[x] - 2;
      c.strokeStyle = r() < 0.5 ? '#4f9e38' : '#76c255';
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 5, y - 4 - r() * 8); c.stroke();
    }
    for (let i = 0; i < 25; i++) {
      const x = (r() * W) | 0, y = tops[x] - 6;
      c.fillStyle = pickR(r, ['#ff5d8f', '#ffd84d', '#ffffff', '#ff8a3d']);
      circle(c, x, y, 2.2);
    }
  }
  function pickR(r, arr) { return arr[(r() * arr.length) | 0]; }

  function isSolid(x, y) {
    x |= 0; y |= 0;
    if (x < 0 || x >= W || y < 0) return false;
    if (y >= BEDROCK_Y) return true;
    return mask[y * W + x] === 1;
  }

  function applyCrater(x, y, r, record = true) {
    x = Math.round(x); y = Math.round(y); r = Math.round(r);
    const c = tctx;
    c.save();
    c.beginPath(); c.rect(0, 0, W, BEDROCK_Y); c.clip();
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000'; // mora biti potpuno neprozirno, inače se teren izbriše samo djelomično
    circle(c, x, y, r);
    // tamni rub oko kratera (u džungli izgleda kao iskopana zemlja). Na snijegu bi
    // taj rub izgledao kao siva mrlja, pa je ondje samo blaga sjena na stijeni.
    c.globalCompositeOperation = 'source-atop';
    const edge = T.snow ? 5 : 10, col = T.snow ? '45,38,32' : '25,15,8', alpha = T.snow ? 0.22 : 0.8;
    const g = c.createRadialGradient(x, y, r * 0.85, x, y, r + edge);
    g.addColorStop(0, `rgba(${col},${alpha})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; circle(c, x, y, r + edge);
    c.restore();
    const r2 = r * r;
    for (let py = Math.max(0, y - r); py <= Math.min(BEDROCK_Y - 1, y + r); py++) {
      const dy = py - y;
      for (let px = Math.max(0, x - r); px <= Math.min(W - 1, x + r); px++) {
        const dx = px - x;
        if (dx * dx + dy * dy <= r2) mask[py * W + px] = 0;
      }
    }
    if (record && S) S.craters.push([x, y, r]);
  }

  function surfaceY(x) {
    for (let y = 0; y < H; y++) if (isSolid(x, y)) return y - 1;
    return BEDROCK_Y - 1;
  }

  // ============================================================
  //  POZADINA DŽUNGLE
  // ============================================================
  function buildBackground(seed) {
    const r = mulberry32(seed ^ 0x9e3779b9);
    const b = bgCanvas.getContext('2d');
    let g = b.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, T.sky[0]); g.addColorStop(0.45, T.sky[1]); g.addColorStop(1, T.sky[2]);
    b.fillStyle = g; b.fillRect(0, 0, W, H);

    // sunce i zrake
    g = b.createRadialGradient(300, 30, 10, 300, 30, 460);
    g.addColorStop(0, `rgba(${T.sun},${T.sunA})`); g.addColorStop(1, `rgba(${T.sun},0)`);
    b.fillStyle = g; b.fillRect(0, 0, W, H);
    b.save(); b.fillStyle = `rgba(${T.sun},${T.rays})`;
    for (let k = 0; k < 7; k++) {
      const a0 = 0.35 + k * 0.2 + r() * 0.05, a1 = a0 + 0.04 + r() * 0.04;
      b.beginPath(); b.moveTo(300, 30);
      b.lineTo(300 + Math.cos(a0) * 1600, 30 + Math.sin(a0) * 1600);
      b.lineTo(300 + Math.cos(a1) * 1600, 30 + Math.sin(a1) * 1600);
      b.fill();
    }
    b.restore();

    canopyLayer(b, r, 330, T.far.colors, 26, 80, T.far.fill);
    mist(b, 300, 470, 0.35);
    canopyLayer(b, r, 400, T.mid.colors, 20, 70, T.mid.fill);
    mist(b, 380, 560, 0.25);

    // veća stabla
    const xs = [];
    for (let k = 0; k < 8; k++) xs.push(60 + k * 160 + (r() - 0.5) * 90);
    xs.forEach(x => tree(b, r, x));
    // palme
    for (let k = 0; k < 3; k++) palm(b, r, 200 + k * 420 + r() * 120);

    // lijane koje vise između stabala
    for (let k = 0; k < 6; k++) {
      const x1 = r() * W, x2 = x1 + 120 + r() * 220, y1 = 60 + r() * 120, y2 = 60 + r() * 120;
      const sag = 80 + r() * 120;
      b.strokeStyle = T.drape; b.lineWidth = 3;
      b.beginPath(); b.moveTo(x1, y1); b.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2); b.stroke();
      for (let t = 0.1; t < 0.95; t += 0.12) {
        const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t * t * x2;
        const py = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * (Math.max(y1, y2) + sag) + t * t * y2;
        leaf(b, px, py, 12, 1.2 + r(), 5, T.drapeLeaf);
      }
    }
  }

  function canopyLayer(b, r, baseY, colors, count, size, fill) {
    b.save();
    b.fillStyle = fill;
    for (let k = 0; k < count / 2; k++) {
      const x = r() * W, w = 5 + r() * 10;
      b.fillRect(x, baseY - 120 - r() * 80, w, H);
    }
    for (let k = 0; k < count * 4; k++) {
      b.fillStyle = colors[(r() * colors.length) | 0];
      const x = r() * (W + 80) - 40, y = baseY - r() * 110, rad = size * (0.5 + r() * 0.6);
      circle(b, x, y, rad);
      if (T.snow) snowCap(b, x, y, rad, 0.55);
    }
    b.fillStyle = fill;
    b.fillRect(0, baseY, W, H - baseY);
    b.restore();
  }

  function mist(b, y0, y1, a) {
    const g = b.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, `rgba(${T.mist},0)`); g.addColorStop(0.5, `rgba(${T.mist},${a})`); g.addColorStop(1, `rgba(${T.mist},0)`);
    b.fillStyle = g; b.fillRect(0, y0, W, y1 - y0);
  }

  function tree(b, r, x) {
    const tw = 18 + r() * 20, topY = 70 + r() * 130;
    const g = b.createLinearGradient(x - tw / 2, 0, x + tw / 2, 0);
    g.addColorStop(0, T.trunk[0]); g.addColorStop(0.5, T.trunk[1]); g.addColorStop(1, T.trunk[2]);
    b.fillStyle = g;
    b.beginPath();
    b.moveTo(x - tw * 0.4, topY + 30); b.lineTo(x + tw * 0.4, topY + 30);
    b.lineTo(x + tw * 0.6, H); b.lineTo(x - tw * 0.6, H); b.closePath(); b.fill();
    b.strokeStyle = 'rgba(0,0,0,0.25)'; b.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      const ox = (r() - 0.5) * tw * 0.6;
      b.beginPath(); b.moveTo(x + ox, topY + 40);
      for (let y = topY + 40; y < H; y += 30) b.lineTo(x + ox + (r() - 0.5) * 4, y);
      b.stroke();
    }
    // grane
    b.strokeStyle = T.branch; b.lineWidth = 6; b.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, y = topY + 60 + r() * 60, ex = x + s * (60 + r() * 30);
      b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + s * 40, y - 10, ex, y - 40); b.stroke();
      if (T.snow) {
        b.strokeStyle = '#ffffff'; b.lineWidth = 2.5;
        b.beginPath(); b.moveTo(x, y - 3); b.quadraticCurveTo(x + s * 40, y - 13, ex, y - 43); b.stroke();
        b.strokeStyle = T.branch; b.lineWidth = 6;
      }
    }
    if (T.snow) { // snijeg uz jednu stranu debla
      b.fillStyle = 'rgba(255,255,255,0.55)';
      b.beginPath(); b.moveTo(x - tw * 0.4, topY + 30); b.lineTo(x - tw * 0.25, topY + 30); b.lineTo(x - tw * 0.4, H); b.lineTo(x - tw * 0.6, H); b.closePath(); b.fill();
    }
    // krošnja
    const cols = T.canopy;
    const blobs = [];
    for (let k = 0; k < 16; k++) {
      b.fillStyle = cols[(r() * cols.length) | 0];
      const bx = x + (r() - 0.5) * 170, by = topY + (r() - 0.5) * 70, br = 28 + r() * 40;
      circle(b, bx, by, br);
      blobs.push([bx, by, br]);
    }
    if (T.snow) for (const [bx, by, br] of blobs) snowCap(b, bx, by, br, 0.92);
    b.fillStyle = T.canopyHi;
    for (let k = 0; k < 10; k++) circle(b, x + (r() - 0.6) * 150, topY - 20 + (r() - 0.5) * 50, 10 + r() * 16);
  }

  function palm(b, r, x) {
    const topY = 150 + r() * 100, bend = (r() - 0.5) * 120;
    b.strokeStyle = T.palmTrunk; b.lineWidth = 14; b.lineCap = 'round';
    b.beginPath(); b.moveTo(x, H); b.quadraticCurveTo(x + bend * 0.2, (H + topY) / 2, x + bend, topY); b.stroke();
    b.strokeStyle = 'rgba(40,25,10,0.4)'; b.lineWidth = 2;
    for (let t = 0.05; t < 1; t += 0.05) {
      const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * (x + bend * 0.2) + t * t * (x + bend);
      const py = (1 - t) * (1 - t) * H + 2 * (1 - t) * t * ((H + topY) / 2) + t * t * topY;
      b.beginPath(); b.moveTo(px - 7, py); b.lineTo(px + 7, py - 2); b.stroke();
    }
    const tx = x + bend, ty = topY;
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI + (k / 7) * Math.PI + (r() - 0.5) * 0.3;
      b.save(); b.translate(tx, ty); b.rotate(a);
      b.fillStyle = k % 2 ? T.palmLeaf[0] : T.palmLeaf[1];
      b.beginPath(); b.moveTo(0, 0);
      b.quadraticCurveTo(60, -25, 120, 30);
      b.quadraticCurveTo(60, 0, 0, 0); b.fill();
      if (T.snow) {
        b.fillStyle = 'rgba(255,255,255,0.9)';
        b.beginPath(); b.moveTo(4, -3);
        b.quadraticCurveTo(60, -28, 112, 22);
        b.quadraticCurveTo(60, -16, 4, -3); b.fill();
      }
      b.restore();
    }
    b.fillStyle = '#5a3d1c';
    circle(b, tx - 5, ty + 6, 6); circle(b, tx + 6, ty + 7, 6);
  }

  function buildForeground(seed) {
    const r = mulberry32(seed ^ 0x51ed27);
    const f = fgCanvas.getContext('2d');
    f.clearRect(0, 0, W, H);

    // veliko deblo lijevo u prvom planu
    const g = f.createLinearGradient(-30, 0, 60, 0);
    g.addColorStop(0, T.fgTrunk[0]); g.addColorStop(0.6, T.fgTrunk[1]); g.addColorStop(1, T.fgTrunk[2]);
    f.fillStyle = g;
    f.beginPath();
    f.moveTo(-40, 0); f.lineTo(44, 0);
    f.bezierCurveTo(30, 220, 50, 430, 36, 640);
    f.quadraticCurveTo(44, 690, 76, H);
    f.lineTo(-40, H); f.closePath(); f.fill();
    f.strokeStyle = 'rgba(0,0,0,0.4)'; f.lineWidth = 2;
    for (let k = 0; k < 5; k++) {
      const ox = 2 + k * 7;
      f.beginPath(); f.moveTo(ox, 0);
      for (let y = 0; y <= H; y += 40) f.lineTo(ox + Math.sin(y * 0.02 + k) * 3, y);
      f.stroke();
    }
    if (T.snow) { // snijeg uz desni rub debla
      f.strokeStyle = 'rgba(255,255,255,0.8)'; f.lineWidth = 4;
      f.beginPath(); f.moveTo(42, 0); f.bezierCurveTo(28, 220, 48, 430, 34, 640); f.stroke();
    }
    // lijana omotana oko debla
    f.strokeStyle = T.fgVine; f.lineWidth = 5;
    f.beginPath();
    for (let y = 40; y < 560; y += 4) f.lineTo(18 + Math.sin(y * 0.03) * 24, y);
    f.stroke();
    for (let y = 60; y < 540; y += 38) leaf(f, 18 + Math.sin(y * 0.03) * 24, y, 18, 0.6 + r(), 7, T.fgVineLeaf);

    // list koji na snježnoj mapi ima snijeg odozgo
    const fgLeaf = (x, y, len, ang, w, color) => {
      leaf(f, x, y, len, ang, w, color);
      if (T.snow) leaf(f, x + Math.cos(ang - 0.25) * 2, y - 3, len * 0.85, ang - 0.06, w * 0.42, 'rgba(255,255,255,0.88)');
    };
    // lišće gore lijevo i gore desno
    const dark = T.fgLeaves;
    for (let k = 0; k < 34; k++) {
      fgLeaf(-20 + r() * 260, -10 + r() * 50, 50 + r() * 50, 0.2 + r() * 1.2, 14 + r() * 8, dark[(r() * 4) | 0]);
    }
    for (let k = 0; k < 30; k++) {
      fgLeaf(1060 + r() * 240, -10 + r() * 40, 50 + r() * 45, Math.PI - 0.2 - r() * 1.2, 14 + r() * 8, dark[(r() * 4) | 0]);
    }
    // paprat na dnu
    for (const cx of [380 + r() * 40, 880 + r() * 40]) {
      for (let k = 0; k < 9; k++) {
        const a = -Math.PI + 0.25 + (k / 8) * (Math.PI - 0.5);
        fgLeaf(cx, H + 4, 60 + r() * 40, a, 10, dark[(r() * 4) | 0]);
      }
      if (T.snow) { f.fillStyle = '#ffffff'; for (let k = 0; k < 5; k++) circle(f, cx - 40 + k * 20, H - 2, 10 + r() * 6); }
    }
  }

  function initAmbient(seed) {
    const r = mulberry32(seed ^ 0x1234567);
    vines = [];
    for (let k = 0; k < 14; k++) {
      const len = 110 + r() * 320;
      const lv = [];
      for (let s = 0.12; s < 1; s += 0.08 + r() * 0.06) lv.push({ s, side: r() < 0.5 ? -1 : 1, size: 8 + r() * 6 });
      vines.push({ x: 60 + r() * (W - 120), len, phase: r() * TAU, amp: 6 + r() * 10, thick: 2 + r() * 2.5,
        color: r() < 0.5 ? T.vine[0] : T.vine[1], leaves: lv });
    }
    motes = [];
    for (let k = 0; k < 32; k++) motes.push({ x: r() * W, y: 80 + r() * 480, ph: r() * TAU, sp: 6 + r() * 12 });
  }

  // ============================================================
  //  POSTAVLJANJE SVIJETA
  // ============================================================
  function setupWorld() {
    setTheme(S.map);
    G.fallingLeaves = [];
    buildTerrain(S.seed);
    buildBackground(S.seed);
    buildForeground(S.seed);
    initAmbient(S.seed);
    for (const c of S.craters) applyCrater(c[0], c[1], c[2], false);
    G.monkeys = S.players.map((p, i) => {
      let y = p.y;
      if (!y || isSolid(p.x, y)) y = surfaceY(p.x);
      const dir = i === 0 ? 1 : -1;
      return { x: p.x, y, vy: 0, dir, hurt: 0, arm: dir === 1 ? -0.55 : Math.PI + 0.55, falling: false, deadT: p.hp <= 0 ? 1 : 0, recoil: 0 };
    });
    G.projectiles = []; G.queue = []; G.particles = []; G.texts = []; G.aim = null; G.banner = null;
  }

  // Pozadina za izbornik dok se ne pokrene runda
  function setupDemoWorld(map) {
    const seed = 12345;
    setTheme(map);
    G.fallingLeaves = [];
    buildTerrain(seed); buildBackground(seed); buildForeground(seed); initAmbient(seed);
  }

  // Male slike mapa za izbornik (nacrtane istim kodom kao i prava mapa)
  const MAP_PREVIEWS = {};
  function buildMapPreviews() {
    const seed = 12345;
    for (const id of Object.keys(THEMES)) {
      setTheme(id);
      buildTerrain(seed); buildBackground(seed); buildForeground(seed); initAmbient(seed);
      const c = makeCanvas(320, 180), x = c.getContext('2d');
      x.scale(320 / W, 180 / H);
      x.drawImage(bgCanvas, 0, 0);
      x.drawImage(terrainCanvas, 0, 0);
      [0, 1].forEach(i => {
        const px = i ? 1170 : 110;
        x.save(); x.translate(px, surfaceY(px)); x.scale(i ? -1.3 : 1.3, 1.3);
        drawMonkeyBody(x, defaultLook(i), { t: 0, phase: 0, dead: false, hurt: false, armLocal: -0.55, recoil: 0, weapon: 'banana' });
        x.restore();
      });
      x.drawImage(fgCanvas, 0, 0);
      if (THEMES[id].snow) {
        const r = mulberry32(99);
        x.fillStyle = '#ffffff';
        for (let k = 0; k < 140; k++) { x.globalAlpha = 0.5 + r() * 0.5; circle(x, r() * W, r() * H, 2 + r() * 4); }
        x.globalAlpha = 1;
      }
      MAP_PREVIEWS[id] = c.toDataURL('image/jpeg', 0.85);
    }
  }

  // ============================================================
  //  CRTANJE ORUŽJA (u ruci, ikone, projektili)
  // ============================================================
  function drawWeapon(c, id) {
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    switch (id) {
      case 'banana':
        c.fillStyle = '#ffd83b'; c.strokeStyle = '#a5800f'; c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(-10, -5);
        c.quadraticCurveTo(0, 12, 11, -5);
        c.quadraticCurveTo(0, 4, -10, -5);
        c.fill(); c.stroke();
        c.fillStyle = '#5a3d10'; circle(c, -10, -5, 1.8); circle(c, 11, -5, 1.5);
        break;
      case 'rock':
        c.fillStyle = '#8f8f8a'; c.strokeStyle = '#4e4e4a'; c.lineWidth = 1.3;
        c.beginPath();
        [[-7, -4], [-2, -8], [5, -6], [8, 0], [4, 7], [-4, 7], [-8, 2]].forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
        c.closePath(); c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.3)'; circle(c, -2, -3, 2.2);
        break;
      case 'sling':
        c.strokeStyle = '#7a4a1f'; c.lineWidth = 3.5;
        c.beginPath(); c.moveTo(-9, 2); c.lineTo(2, 0); c.lineTo(11, -8); c.moveTo(2, 0); c.lineTo(11, 8); c.stroke();
        c.strokeStyle = '#c0392b'; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(11, -8); c.quadraticCurveTo(4, 0, 11, 8); c.stroke();
        c.fillStyle = '#888'; circle(c, 5, 0, 2.2);
        break;
      case 'bow':
        c.strokeStyle = '#7a4a1f'; c.lineWidth = 3;
        c.beginPath(); c.arc(-4, 0, 15, -1.2, 1.2); c.stroke();
        c.strokeStyle = '#eee'; c.lineWidth = 0.9;
        c.beginPath(); c.moveTo(1.4, -14); c.lineTo(-6, 0); c.lineTo(1.4, 14); c.stroke();
        drawArrow(c, 3, 0);
        break;
      case 'flint':
        c.fillStyle = '#7a4520';
        c.beginPath(); c.moveTo(-14, -2); c.lineTo(-1, -3); c.lineTo(-1, 3); c.lineTo(-6, 4); c.lineTo(-12, 9); c.lineTo(-16, 7); c.closePath(); c.fill();
        c.fillStyle = '#5f6266'; c.fillRect(-2, -3.5, 22, 3.5);
        c.fillStyle = '#c9a24a'; c.fillRect(18, -4, 3, 4.5); c.fillRect(-3, -4, 3, 4.5);
        c.fillStyle = '#3a3a3a'; c.fillRect(-6, -7, 3, 4);
        break;
      case 'ak':
        c.fillStyle = '#8b4a1f';
        c.beginPath(); c.moveTo(-22, -3); c.lineTo(-9, -3); c.lineTo(-9, 2); c.lineTo(-21, 6); c.closePath(); c.fill();
        c.fillStyle = '#2b2b2b'; c.fillRect(-9, -4.5, 20, 6.5);
        c.fillStyle = '#8b4a1f'; c.fillRect(11, -3.5, 9, 4.5);
        c.fillStyle = '#2b2b2b'; c.fillRect(20, -2.5, 11, 2); c.fillRect(27, -5, 1.5, 3);
        c.beginPath(); c.moveTo(1, 2); c.quadraticCurveTo(2, 9, 6, 13); c.lineTo(10, 12); c.quadraticCurveTo(6, 8, 6, 2); c.closePath(); c.fill();
        c.fillStyle = '#3a2a1a'; c.fillRect(-6, 2, 3.5, 6);
        break;
      case 'bazooka':
        c.fillStyle = '#4e6b2f'; rr(c, -22, -5.5, 44, 11, 3); c.fill();
        c.fillStyle = '#3a5222'; c.fillRect(-22, -6.5, 5, 13); c.fillRect(17, -6.5, 6, 13);
        c.fillStyle = '#2a2a2a'; c.fillRect(-4, 5, 4, 7); c.fillRect(-1, -10, 6, 4);
        c.fillStyle = '#ffd84d'; c.fillRect(6, -5.5, 2, 11);
        break;
    }
    c.restore();
  }
  function drawArrow(c, x, y) {
    c.strokeStyle = '#8a6a3a'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(x - 14, y); c.lineTo(x + 14, y); c.stroke();
    c.fillStyle = '#9aa0a6';
    c.beginPath(); c.moveTo(x + 18, y); c.lineTo(x + 12, y - 3.5); c.lineTo(x + 12, y + 3.5); c.closePath(); c.fill();
    c.fillStyle = '#e94b3c';
    c.beginPath(); c.moveTo(x - 14, y); c.lineTo(x - 19, y - 4); c.lineTo(x - 10, y); c.lineTo(x - 19, y + 4); c.closePath(); c.fill();
  }

  const ICONS = {};
  function buildIcons() {
    for (const w of WEAPONS) {
      const c = makeCanvas(84, 52), x = c.getContext('2d');
      x.translate(42, 26);
      const s = { banana: 2, rock: 2.2, sling: 2, bow: 1.4, flint: 1.6, ak: 1.25, bazooka: 1.5 }[w.id];
      x.scale(s, s);
      drawWeapon(x, w.id);
      ICONS[w.id] = c.toDataURL();
    }
  }

  // ============================================================
  //  MAJMUNI
  // ============================================================
  const HEAD_Y = -98, HEAD_R = 18;
  function hitZone(m, x, y, pad) {
    const dx = x - m.x, dy = y - m.y;
    if (S.players[G.monkeys.indexOf(m)].hp <= 0) return -1;
    if (dx * dx + (dy - HEAD_Y) * (dy - HEAD_Y) <= (HEAD_R + pad) * (HEAD_R + pad)) return 0;
    if (Math.abs(dx) <= 20 + pad && dy >= -82 && dy <= -34) return 1;
    if (Math.abs(dx) <= 15 + pad && dy > -34 && dy <= 2) return 2;
    return -1;
  }

  function supported(m) {
    for (let dx = -9; dx <= 9; dx += 3) if (isSolid(m.x + dx, m.y + 1)) return true;
    return false;
  }

  function updateMonkey(m, dt) {
    m.hurt = Math.max(0, m.hurt - dt);
    m.recoil = Math.max(0, m.recoil - dt * 4);
    const p = S.players[G.monkeys.indexOf(m)];
    if (p.hp <= 0) m.deadT = Math.min(1, m.deadT + dt * 2.5);
    if (!supported(m)) {
      m.falling = true;
      m.vy = Math.min(m.vy + GRAVITY * dt, 1400);
      let dist = m.vy * dt;
      while (dist > 0) {
        const step = Math.min(1, dist);
        m.y += step; dist -= step;
        if (supported(m)) { m.vy = 0; m.falling = false; break; }
        if (m.y >= BEDROCK_Y - 1) { m.y = BEDROCK_Y - 1; m.vy = 0; m.falling = false; break; }
      }
    } else { m.vy = 0; m.falling = false; }
  }

  // Izgled majmuna (boje + kapa) — dolazi iz izbornika za prilagodbu
  const HATS = [
    { id: 'bandana', name: 'Bandana' },
    { id: 'santa', name: 'Kapa Djeda Mraza' },
    { id: 'elf', name: 'Vilenjačka kapa' },
  ];
  function defaultLook(i) {
    const st = STYLE[i];
    return { fur: st.fur, furDark: st.furDark, face: st.face, band: st.band, hat: 'bandana' };
  }
  function getLook(i) {
    return (S && S.players[i] && S.players[i].look) || defaultLook(i);
  }

  // Slike lica (data URL) -> učitane slike, da se ne dekodiraju svaki frame
  const faceCache = new Map();
  function faceImage(src) {
    if (!src) return null;
    let img = faceCache.get(src);
    if (!img) {
      if (faceCache.size > 8) faceCache.clear();
      img = new Image();
      img.src = src;
      faceCache.set(src, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  }
  // Krug u kojem je lice na glavi (lokalne koordinate majmuna)
  const FACE_X = 2, FACE_DY = 1, FACE_R = 16;

  function drawMonkey(i) {
    const m = G.monkeys[i], P = S.players[i], st = STYLE[i];
    const dead = P.hp <= 0;
    const shakeX = m.hurt > 0 ? Math.sin(G.time * 70) * 3 * (m.hurt / 0.45) : 0;

    ctx.save();
    ctx.translate(m.x + shakeX, m.y);
    if (m.deadT > 0) {
      const k = m.deadT;
      ctx.translate(0, -20 * k);
      ctx.rotate(m.dir * Math.PI / 2 * k);
    }
    ctx.scale(m.dir, 1);
    if (m.hurt > 0.15) ctx.filter = 'brightness(1.9) saturate(0.6)';
    drawMonkeyBody(ctx, getLook(i), {
      t: G.time, phase: i * 2, dead, hurt: m.hurt > 0,
      armLocal: Math.atan2(Math.sin(m.arm), Math.cos(m.arm) * m.dir),
      recoil: m.recoil, weapon: P.selected, mirror: m.dir === -1,
    });
    ctx.filter = 'none';
    ctx.restore();

    // mala HP traka iznad glave
    if (!dead) {
      const hatH = { santa: 16, elf: 36 }[getLook(i).hat] || 0;
      const bw = 56, bx = m.x - bw / 2, by = m.y - 134 - hatH;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, bx - 2, by - 2, bw + 4, 9, 3); ctx.fill();
      const f = P.hp / P.maxHp;
      ctx.fillStyle = f > 0.5 ? '#6ad455' : f > 0.25 ? '#f2c230' : '#e8432f';
      rr(ctx, bx, by, Math.max(2, bw * f), 5, 2); ctx.fill();
      // strelica iznad igrača na potezu
      if (G.phase === 'aim' && S.current === i) {
        const ay = by - 16 + Math.sin(G.time * 5) * 4;
        ctx.fillStyle = st.ui;
        ctx.beginPath(); ctx.moveTo(m.x - 9, ay - 10); ctx.lineTo(m.x + 9, ay - 10); ctx.lineTo(m.x, ay); ctx.closePath(); ctx.fill();
      }
    }
  }

  // Crta majmuna u lokalnim koordinatama: ishodište su stopala, majmun gleda udesno.
  function drawMonkeyBody(c, st, o) {
    const dead = o.dead;
    const bob = dead ? 0 : Math.sin(o.t * 3 + o.phase) * 1.5;

    // rep
    c.strokeStyle = st.furDark; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-14, -42 + bob);
    c.bezierCurveTo(-42, -38, -46, -78, -28, -84);
    c.quadraticCurveTo(-16, -86, -21, -74); c.stroke();

    // noge
    c.fillStyle = st.furDark;
    rr(c, -15, -36, 12, 34, 5); c.fill();
    rr(c, 3, -36, 12, 34, 5); c.fill();
    c.fillStyle = st.face;
    c.beginPath(); c.ellipse(-8, -2, 9, 4, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(10, -2, 9, 4, 0, 0, TAU); c.fill();

    // stražnja ruka
    c.strokeStyle = st.furDark; c.lineWidth = 8;
    c.beginPath(); c.moveTo(-11, -72 + bob); c.quadraticCurveTo(-22, -60 + bob, -17, -44 + bob); c.stroke();

    // trup
    c.fillStyle = st.fur;
    c.beginPath(); c.ellipse(0, -58 + bob, 21, 26, 0, 0, TAU); c.fill();
    c.fillStyle = st.face;
    c.beginPath(); c.ellipse(3, -54 + bob, 12, 17, 0, 0, TAU); c.fill();

    // glava
    const hy = HEAD_Y + bob;
    c.fillStyle = st.fur;
    circle(c, -17, hy - 2, 7); circle(c, 17, hy - 2, 7);
    c.fillStyle = st.face;
    circle(c, -17, hy - 2, 4); circle(c, 17, hy - 2, 4);
    c.fillStyle = st.fur; circle(c, 0, hy, HEAD_R);
    const faceImg = o.faceImg || faceImage(st.photo);
    if (faceImg) {
      drawPhotoFace(c, faceImg, hy, dead, o.mirror);
      if (st.hat === 'bandana' || !st.hat) drawBandana(c, st.band, hy, o.t);
    } else {
    if (st.hat === 'bandana' || !st.hat) drawBandana(c, st.band, hy, o.t);
    // lice
    c.fillStyle = st.face;
    c.beginPath(); c.ellipse(5, hy - 2, 12, 8, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(6, hy + 7, 11, 8, 0, 0, TAU); c.fill();
    if (dead) {
      c.strokeStyle = '#222'; c.lineWidth = 1.8;
      for (const ex of [1, 10]) {
        c.beginPath(); c.moveTo(ex - 3, hy - 6); c.lineTo(ex + 3, hy); c.moveTo(ex + 3, hy - 6); c.lineTo(ex - 3, hy); c.stroke();
      }
    } else {
      c.fillStyle = '#fff'; circle(c, 1, hy - 3, 3.6); circle(c, 10, hy - 3, 3.6);
      c.fillStyle = '#1a1a1a'; circle(c, 2.4, hy - 3, 1.9); circle(c, 11.4, hy - 3, 1.9);
      c.strokeStyle = st.furDark; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-3, hy - 9); c.lineTo(5, hy - 8); c.moveTo(7, hy - 8); c.lineTo(14, hy - 9); c.stroke();
    }
    c.fillStyle = '#5a3a20'; circle(c, 7, hy + 4, 1.2); circle(c, 11, hy + 4, 1.2);
    c.strokeStyle = '#5a3a20'; c.lineWidth = 1.6;
    if (o.hurt || dead) { c.fillStyle = '#5a2a1a'; c.beginPath(); c.ellipse(8, hy + 10, 3.5, 2.8, 0, 0, TAU); c.fill(); }
    else { c.beginPath(); c.arc(8, hy + 7, 4, 0.2, Math.PI - 0.2); c.stroke(); }
    } // kraj crtanog lica

    if (st.hat === 'santa') drawSantaHat(c, hy, o.t);
    else if (st.hat === 'elf') drawElfHat(c, hy, o.t);

    // prednja ruka s oružjem
    if (!dead) {
      const la = o.armLocal;
      c.save();
      c.translate(8, -70 + bob);
      c.rotate(la);
      c.translate(-(o.recoil || 0) * 6, 0);
      c.strokeStyle = st.fur; c.lineWidth = 8; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(24, 0); c.stroke();
      c.fillStyle = st.face; circle(c, 26, 0, 5);
      c.translate(30, 0);
      if (Math.abs(la) > Math.PI / 2) c.scale(1, -1);
      drawWeapon(c, o.weapon || 'banana');
      c.restore();
    }
  }

  // Fotografija umjesto lica: okrugla, unutar glave, tako da krzno ostane kao rub
  function drawPhotoFace(c, img, hy, dead, mirror) {
    const cx = FACE_X, cy = hy + FACE_DY, r = FACE_R;
    c.save();
    c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.clip();
    // majmun igrača 2 je zrcaljen, a lice vraćamo da izgleda kao na slici
    if (mirror) { c.translate(cx * 2, 0); c.scale(-1, 1); }
    c.drawImage(img, cx - r, cy - r, r * 2, r * 2);
    if (dead) { c.fillStyle = 'rgba(60,60,60,0.35)'; c.fillRect(cx - r, cy - r, r * 2, r * 2); }
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1;
    c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
    if (dead) {
      // X-evi preko očiju (oči su namještene na liniju u uređivaču)
      const ey = cy - r * 0.22;
      for (const ex of [cx - r * 0.34, cx + r * 0.34]) {
        for (const [col, lw] of [['#fff', 3.4], ['#c01818', 2]]) {
          c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
          c.beginPath(); c.moveTo(ex - 3, ey - 3); c.lineTo(ex + 3, ey + 3); c.moveTo(ex + 3, ey - 3); c.lineTo(ex - 3, ey + 3); c.stroke();
        }
      }
    }
  }

  function drawBandana(c, color, hy, t) {
    c.save();
    c.beginPath(); c.arc(0, hy, HEAD_R, 0, TAU); c.clip();
    c.fillStyle = color; c.fillRect(-20, hy - 14, 40, 6);
    c.restore();
    c.fillStyle = color;
    c.beginPath(); c.moveTo(-16, hy - 12); c.lineTo(-30, hy - 18 + Math.sin(t * 6) * 2); c.lineTo(-27, hy - 9); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-16, hy - 10); c.lineTo(-29, hy - 4 + Math.sin(t * 6 + 1) * 2); c.lineTo(-23, hy - 3); c.closePath(); c.fill();
  }

  function drawSantaHat(c, hy, t) {
    const sw = Math.sin(t * 2.5) * 2;
    const tipX = -27, tipY = hy - 36 + sw;
    // crveni dio
    c.fillStyle = '#d62828';
    c.beginPath();
    c.moveTo(-18, hy - 10);
    c.quadraticCurveTo(-8, hy - 46, tipX, tipY);
    c.quadraticCurveTo(2, hy - 38, 18, hy - 10);
    c.closePath(); c.fill();
    // sjena
    c.fillStyle = 'rgba(90,0,0,0.25)';
    c.beginPath();
    c.moveTo(4, hy - 12); c.quadraticCurveTo(2, hy - 34, tipX, tipY);
    c.quadraticCurveTo(4, hy - 38, 18, hy - 10); c.closePath(); c.fill();
    // bijeli obrub
    c.fillStyle = '#f5f5f5';
    rr(c, -21, hy - 17, 42, 10, 5); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = -17; x < 18; x += 6) circle(c, x, hy - 12 + ((x / 6) % 2 ? 1 : -1), 1.5);
    // pompon
    c.fillStyle = '#ffffff'; circle(c, tipX, tipY, 5.5);
    c.fillStyle = 'rgba(0,0,0,0.08)'; circle(c, tipX + 1.5, tipY + 1.5, 3);
  }

  function drawElfHat(c, hy, t) {
    const sw = Math.sin(t * 2.5) * 2;
    const tipX = -22 + sw, tipY = hy - 60;
    // zeleni šiljak
    c.fillStyle = '#2e9e3e';
    c.beginPath();
    c.moveTo(-17, hy - 11);
    c.quadraticCurveTo(-6, hy - 38, tipX, tipY);
    c.quadraticCurveTo(6, hy - 40, 17, hy - 11);
    c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,50,0,0.25)';
    c.beginPath();
    c.moveTo(5, hy - 12); c.quadraticCurveTo(0, hy - 36, tipX, tipY);
    c.quadraticCurveTo(6, hy - 40, 17, hy - 11); c.closePath(); c.fill();
    // zavijeni vrh
    c.strokeStyle = '#2e9e3e'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(tipX, tipY); c.quadraticCurveTo(tipX - 9, tipY - 2, tipX - 9, tipY + 6); c.stroke();
    // zvončić
    c.fillStyle = '#f2c230'; circle(c, tipX - 9, tipY + 9, 3.6);
    c.fillStyle = '#9a6d00'; circle(c, tipX - 9, tipY + 10.5, 1);
    // crveni nazubljeni obrub
    c.fillStyle = '#c62828';
    c.beginPath();
    c.moveTo(-20, hy - 17); c.lineTo(20, hy - 17); c.lineTo(20, hy - 11);
    for (let x = 20; x > -20; x -= 8) { c.lineTo(x - 4, hy - 5); c.lineTo(x - 8, hy - 11); }
    c.closePath(); c.fill();
    c.fillStyle = '#f2c230';
    for (let x = -16; x <= 16; x += 8) circle(c, x, hy - 14, 1.3);
  }

  function muzzle(m, a) {
    const sx = m.x + m.dir * 8, sy = m.y - 70;
    return { x: sx + Math.cos(a) * 42, y: sy + Math.sin(a) * 42 };
  }

  // ============================================================
  //  ČESTICE I EFEKTI
  // ============================================================
  function spawn(o) {
    if (G.particles.length > 1100) return;
    const p = Object.assign({ vx: 0, vy: 0, grav: 0, drag: 0, life: 1, size: 3, color: '#fff', type: 'dot', rot: 0, vr: 0, grow: 0 }, o);
    p.max = p.life;
    G.particles.push(p);
  }
  function floatText(x, y, text, color, size = 22) {
    G.texts.push({ x, y, text, color, size, life: 1.6, max: 1.6 });
  }

  function dirtFx(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(60, 320);
      spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, grav: 800, life: rand(0.4, 1), size: rand(2, 5),
        color: pick(T.dirt), type: 'chunk', vr: rand(-10, 10) });
    }
    for (let i = 0; i < n / 3; i++) spawn({ x, y, vx: rand(-40, 40), vy: rand(-60, -10), life: rand(0.6, 1.2), size: rand(6, 12), grow: 18, color: T.dust, type: 'smoke', drag: 1.5 });
  }
  function furFx(x, y, color, head) {
    for (let i = 0; i < 14; i++) {
      const a = rand(0, TAU), s = rand(60, 220);
      spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, grav: 300, drag: 2, life: rand(0.4, 0.9), size: rand(2, 4), color, type: 'chunk', vr: rand(-8, 8) });
    }
    if (head) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      spawn({ x, y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, drag: 3, life: 0.8, size: 6, color: '#ffe36b', type: 'star', vr: 6 });
    }
  }
  function splatFx(x, y, kind) {
    if (kind === 'banana') {
      for (let i = 0; i < 10; i++) {
        const a = rand(Math.PI, TAU), s = rand(80, 220);
        spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, grav: 700, life: rand(0.5, 0.9), size: rand(2, 5), color: pick(['#ffd83b', '#fff1a8', '#c9a227']), type: 'chunk', vr: rand(-10, 10) });
      }
    }
  }
  function muzzleFx(x, y, a, big) {
    spawn({ x, y, life: 0.08, size: big ? 18 : 12, color: '#fff3b0', type: 'flash' });
    for (let i = 0; i < (big ? 10 : 5); i++) {
      spawn({ x, y, vx: Math.cos(a) * rand(30, 90) + rand(-20, 20), vy: Math.sin(a) * rand(30, 90) - rand(10, 40), drag: 2, life: rand(0.6, 1.3), size: rand(5, 9), grow: 20, color: '#d8d8d8', type: 'smoke' });
    }
  }
  function boomFx(x, y, R) {
    spawn({ x, y, life: 0.25, size: R * 1.3, color: '#fff7c2', type: 'flash' });
    for (let i = 0; i < 40; i++) {
      const a = rand(0, TAU), s = rand(80, 420);
      spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, drag: 3, life: rand(0.3, 0.7), size: rand(6, 14), grow: 10, color: pick(['#ffb02e', '#ff6a1a', '#ffd84d']), type: 'fire' });
    }
    for (let i = 0; i < 26; i++) {
      const a = rand(0, TAU), s = rand(20, 140);
      spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, drag: 1.5, life: rand(1, 2.2), size: rand(10, 20), grow: 25, color: pick(['#5a5a5a', '#777', '#3e3e3e']), type: 'smoke' });
    }
    dirtFx(x, y, 30);
    G.shake = Math.max(G.shake, 16);
  }

  function updateParticles(dt) {
    for (const p of G.particles) {
      p.life -= dt;
      const d = 1 - Math.min(1, p.drag * dt);
      p.vx *= d; p.vy *= d;
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.size += p.grow * dt; p.rot += p.vr * dt;
    }
    G.particles = G.particles.filter(p => p.life > 0);
    for (const t of G.texts) { t.life -= dt; t.y -= 38 * dt; }
    G.texts = G.texts.filter(t => t.life > 0);
  }

  function drawParticles() {
    for (const p of G.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      switch (p.type) {
        case 'chunk':
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size); ctx.restore(); break;
        case 'smoke':
          ctx.globalAlpha = a * 0.45; circle(ctx, p.x, p.y, p.size); break;
        case 'fire':
          ctx.globalAlpha = a * 0.9; circle(ctx, p.x, p.y, p.size * a + 1); break;
        case 'flash': {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
          g.addColorStop(0, p.color); g.addColorStop(1, 'rgba(255,200,80,0)');
          ctx.fillStyle = g; circle(ctx, p.x, p.y, p.size); break;
        }
        case 'star':
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.beginPath();
          for (let k = 0; k < 10; k++) { const r = k % 2 ? p.size * 0.45 : p.size; const an = (k / 10) * TAU; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); }
          ctx.closePath(); ctx.fill(); ctx.restore(); break;
        default:
          circle(ctx, p.x, p.y, p.size);
      }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const t of G.texts) {
      ctx.globalAlpha = clamp(t.life / 0.5, 0, 1);
      ctx.font = `bold ${t.size}px "Trebuchet MS", sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  // ============================================================
  //  PUCANJE I PROJEKTILI
  // ============================================================
  function fire(angle, power) {
    const p = cur(), w = WBY[p.selected];
    if (!hasAmmo(p, w.id)) { Sound.play('deny'); return; }
    if (p.ammo[w.id] !== -1) p.ammo[w.id]--;
    const count = w.burst || 1;
    for (let k = 0; k < count; k++) {
      G.queue.push({ delay: k * 0.09, angle: angle + (k ? rand(-1, 1) * w.spread : 0), power, w, owner: S.current });
    }
    p.stats.shots += count;
    G.turnRecord = {
      turn: S.turn, player: S.current, weapon: w.id,
      power: Math.round(power * 100), angle: Math.round(Math.atan2(-Math.sin(angle), Math.cos(angle) * G.monkeys[S.current].dir) * 180 / Math.PI),
      hits: [], damage: 0,
    };
    G.fireTime = G.time;
    G.phase = 'fire';
    G.aim = null;
    G.monkeys[S.current].arm = angle;
    updateHUD();
  }

  function spawnProjectile(q) {
    const m = G.monkeys[q.owner];
    const mz = muzzle(m, q.angle);
    const sp = q.w.speed * q.power;
    G.projectiles.push({ w: q.w, owner: q.owner, x: mz.x, y: mz.y, vx: Math.cos(q.angle) * sp, vy: Math.sin(q.angle) * sp, age: 0, rot: 0, trail: [] });
    m.recoil = 1;
    Sound.weapon(q.w.id, 'fire');
    if (['bullet', 'tracer', 'rocket'].includes(q.w.kind)) muzzleFx(mz.x, mz.y, q.angle, q.w.kind !== 'tracer');
  }

  function updateProjectiles(dt) {
    const windA = S.wind * WIND_ACC;
    const alive = [];
    for (const p of G.projectiles) {
      let done = false;
      const speed = Math.hypot(p.vx, p.vy);
      const steps = Math.max(1, Math.ceil(speed * dt / 3));
      const h = dt / steps;
      for (let s = 0; s < steps && !done; s++) {
        p.vx += windA * p.w.wind * h;
        p.vy += GRAVITY * p.w.grav * h;
        p.x += p.vx * h; p.y += p.vy * h;
        p.age += h;
        // pogodak u majmuna (strijelac je imun na izravne pogotke)
        for (let i = 0; i < 2 && !done; i++) {
          if (i === p.owner) continue;
          const zone = hitZone(G.monkeys[i], p.x, p.y, 2);
          if (zone >= 0) { onMonkeyHit(p, i, zone); done = true; }
        }
        if (done) break;
        if (isSolid(p.x, p.y)) { onTerrainHit(p); done = true; break; }
        if (p.x < -60 || p.x > W + 60 || p.y > H + 60 || p.age > 14) {
          floatText(clamp(p.x, 60, W - 60), clamp(p.y, 120, H - 60), 'Promašaj', '#ffffff', 18);
          done = true;
        }
      }
      if (!done) {
        p.rot += dt * 14;
        if (p.w.kind !== 'tracer') { p.trail.push(p.x, p.y); if (p.trail.length > 28) p.trail.splice(0, 2); }
        if (p.w.kind === 'rocket') {
          spawn({ x: p.x - p.vx * 0.02, y: p.y - p.vy * 0.02, vx: rand(-15, 15), vy: rand(-15, 15), drag: 1, life: rand(0.6, 1.1), size: rand(4, 7), grow: 14, color: '#cfcfcf', type: 'smoke' });
          spawn({ x: p.x - p.vx * 0.015, y: p.y - p.vy * 0.015, life: 0.12, size: 5, color: pick(['#ffb02e', '#ff6a1a']), type: 'fire' });
        }
        alive.push(p);
      }
    }
    G.projectiles = alive;
  }

  function applyDamage(shooter, target, dmg, zone) {
    const t = S.players[target];
    if (t.hp <= 0 || dmg <= 0) return;
    const real = Math.min(dmg, t.hp);
    t.hp -= real;
    t.stats.damageTaken += real;
    const m = G.monkeys[target];
    m.hurt = 0.45;
    const isSplash = zone === 'splash';
    const label = isSplash ? 'eksplozija' : ZONE_NAME[zone];
    const tx = m.x, ty = m.y - 150;
    floatText(tx, ty, `-${real} ${label}`, zone === 0 ? '#ff4b3a' : '#ffffff', zone === 0 ? 28 : 22);
    if (shooter !== target) {
      const s = S.players[shooter];
      const money = isSplash ? SPLASH_MONEY : MONEY[zone];
      s.money += money; s.stats.moneyEarned += money;
      s.stats.damageDealt += real; s.stats.hits++;
      if (isSplash) s.stats.splash++; else s.stats[['head', 'torso', 'legs'][zone]]++;
      floatText(tx, ty + 26, `+${money}$`, '#ffd84d', 18);
    } else {
      floatText(tx, ty + 26, 'auč, vlastita eksplozija!', '#ffb9a0', 16);
    }
    if (G.turnRecord) { G.turnRecord.hits.push({ target, zone: isSplash ? 'splash' : ['head', 'torso', 'legs'][zone], dmg: real }); G.turnRecord.damage += real; }
    updateHUD();
  }

  function onMonkeyHit(p, i, zone) {
    const m = G.monkeys[i];
    Sound.weapon(p.w.id, 'monkey');
    furFx(p.x, p.y, getLook(i).fur, zone === 0);
    if (p.w.kind === 'banana') splatFx(p.x, p.y, 'banana');
    if (p.w.explosive) explode(p, i, zone);
    else applyDamage(p.owner, i, p.w.dmg[zone], zone);
    m.vy = -60; // mali odskok
  }

  function onTerrainHit(p) {
    Sound.weapon(p.w.id, 'ground');
    if (p.w.explosive) { explode(p, -1, -1); return; }
    applyCrater(p.x, p.y, p.w.crater);
    dirtFx(p.x, p.y, 12);
    splatFx(p.x, p.y, p.w.kind);
  }

  function explode(p, directIdx, zone) {
    const w = p.w, R = w.explosive.radius;
    applyCrater(p.x, p.y, w.crater);
    boomFx(p.x, p.y, R);
    for (let i = 0; i < 2; i++) {
      if (i === directIdx) { applyDamage(p.owner, i, w.dmg[zone], zone); continue; }
      const m = G.monkeys[i];
      const d = Math.hypot(m.x - p.x, (m.y - 55) - p.y);
      if (d < R) applyDamage(p.owner, i, Math.round(w.explosive.maxDmg * (1 - d / R)), 'splash');
    }
  }

  function drawProjectiles() {
    for (const p of G.projectiles) {
      // trag
      if (p.trail.length > 4) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([4, 6]);
        ctx.beginPath();
        for (let k = 0; k < p.trail.length; k += 2) ctx.lineTo(p.trail[k], p.trail[k + 1]);
        ctx.stroke(); ctx.setLineDash([]);
      }
      const ang = Math.atan2(p.vy, p.vx);
      ctx.save(); ctx.translate(p.x, p.y);
      switch (p.w.kind) {
        case 'banana': ctx.rotate(p.rot); ctx.scale(1.2, 1.2); drawWeapon(ctx, 'banana'); break;
        case 'rock': ctx.rotate(p.rot); drawWeapon(ctx, 'rock'); break;
        case 'pebble': ctx.fillStyle = '#8a8a85'; circle(ctx, 0, 0, 3.5); break;
        case 'arrow': ctx.rotate(ang); drawArrow(ctx, -4, 0); break;
        case 'bullet': ctx.fillStyle = '#2a2a2a'; circle(ctx, 0, 0, 3); break;
        case 'tracer':
          ctx.rotate(ang);
          ctx.strokeStyle = '#fff2a0'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(0, 0); ctx.stroke();
          break;
        case 'rocket':
          ctx.rotate(ang);
          ctx.fillStyle = '#5b6b3a'; rr(ctx, -12, -4, 20, 8, 3); ctx.fill();
          ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(8, -4); ctx.lineTo(15, 0); ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#3a4422'; ctx.beginPath(); ctx.moveTo(-12, -4); ctx.lineTo(-16, -8); ctx.lineTo(-8, -4); ctx.moveTo(-12, 4); ctx.lineTo(-16, 8); ctx.lineTo(-8, 4); ctx.fill();
          break;
      }
      ctx.restore();
      // pokazivač kad je projektil iznad ekrana
      if (p.y < 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.moveTo(p.x, 4); ctx.lineTo(p.x - 7, 16); ctx.lineTo(p.x + 7, 16); ctx.closePath(); ctx.fill();
        ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(-p.y)}`, p.x, 28);
      }
    }
  }

  // ============================================================
  //  CILJANJE
  // ============================================================
  function aimInfo() {
    if (!G.aim) return null;
    const dx = G.aim.cx - G.aim.sx, dy = G.aim.cy - G.aim.sy;
    const len = Math.hypot(dx, dy);
    return { valid: len > 12, power: clamp(len / MAX_DRAG, 0.08, 1), angle: Math.atan2(dy, dx), len };
  }

  function drawAim() {
    if (G.phase !== 'aim' || !S) return;
    const m = G.monkeys[S.current];
    const a = aimInfo();
    if (!a || !a.valid) {
      // savjet na početku runde
      if (S.turn <= 2 && !G.aim) {
        ctx.font = 'bold 18px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        const txt = 'Pritisni i povuci mišem prema meti — dulje = jače';
        ctx.strokeText(txt, W / 2, H - 40); ctx.fillStyle = '#fff'; ctx.fillText(txt, W / 2, H - 40);
      }
      return;
    }
    const w = WBY[cur().selected];
    // linija povlačenja miša
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.moveTo(G.aim.sx, G.aim.sy); ctx.lineTo(G.aim.cx, G.aim.cy); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; circle(ctx, G.aim.sx, G.aim.sy, 4);

    // strelica snage
    const sx = m.x + m.dir * 8, sy = m.y - 70;
    const len = 50 + a.power * 100;
    const hue = 120 - 120 * a.power;
    const ex = sx + Math.cos(a.angle) * len, ey = sy + Math.sin(a.angle) * len;
    ctx.strokeStyle = `hsla(${hue},90%,55%,0.9)`; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx + Math.cos(a.angle) * 30, sy + Math.sin(a.angle) * 30); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = `hsla(${hue},90%,55%,0.95)`;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a.angle);
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-4, -9); ctx.lineTo(-4, 9); ctx.closePath(); ctx.fill();
    ctx.restore();

    // kratka pomoćna putanja
    const mz = muzzle(m, a.angle);
    let x = mz.x, y = mz.y, vx = Math.cos(a.angle) * w.speed * a.power, vy = Math.sin(a.angle) * w.speed * a.power;
    let dist = 0, k = 0;
    const st = 1 / 120, windA = S.wind * WIND_ACC;
    while (dist < PREVIEW_LEN && k < 800) {
      vx += windA * w.wind * st; vy += GRAVITY * w.grav * st;
      const nx = x + vx * st, ny = y + vy * st;
      dist += Math.hypot(nx - x, ny - y); x = nx; y = ny; k++;
      if (k % 5 === 0) { ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - dist / PREVIEW_LEN)})`; circle(ctx, x, y, 2.6); }
    }

    // tekst
    const deg = Math.round(Math.atan2(-Math.sin(a.angle), Math.cos(a.angle) * m.dir) * 180 / Math.PI);
    const txt = `Snaga ${Math.round(a.power * 100)}%   Kut ${deg}°`;
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    const tx = clamp(m.x, 110, W - 110), ty = m.y - 170;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(txt, tx, ty);
    ctx.fillStyle = '#fff'; ctx.fillText(txt, tx, ty);
  }

  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  function overlayOpen() { return !el.settings.classList.contains('hidden') || !el.shop.classList.contains('hidden') || !el.menu.classList.contains('hidden') || !el.gameover.classList.contains('hidden'); }
  function cancelAim() {
    G.aim = null;
    if (S && G.monkeys[S.current]) { const m = G.monkeys[S.current]; m.arm = m.dir === 1 ? -0.55 : Math.PI + 0.55; }
  }

  canvas.addEventListener('pointerdown', e => {
    Sound.init();
    if (!S || G.phase !== 'aim' || overlayOpen()) return;
    if (e.button !== 0) { cancelAim(); return; }
    const p = toWorld(e);
    G.aim = { sx: p.x, sy: p.y, cx: p.x, cy: p.y };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!G.aim) return;
    const p = toWorld(e);
    G.aim.cx = p.x; G.aim.cy = p.y;
    const a = aimInfo();
    if (a.valid) G.monkeys[S.current].arm = a.angle;
  });
  canvas.addEventListener('pointerup', e => {
    if (!G.aim || e.button !== 0) return;
    const a = aimInfo();
    G.aim = null;
    if (a && a.valid && G.phase === 'aim') fire(a.angle, a.power);
    else cancelAim();
  });
  canvas.addEventListener('pointercancel', cancelAim);
  canvas.addEventListener('contextmenu', e => { e.preventDefault(); cancelAim(); });

  // ============================================================
  //  TIJEK POTEZA
  // ============================================================
  function endTurn() {
    const p = cur();
    if (G.turnRecord) {
      S.log.push(G.turnRecord);
      if (S.log.length > 60) S.log.splice(0, S.log.length - 60);
      G.turnRecord = null;
    }
    S.players.forEach((pl, i) => { pl.x = Math.round(G.monkeys[i].x); pl.y = Math.round(G.monkeys[i].y); });
    if (!hasAmmo(p, p.selected)) p.selected = 'banana';

    const dead = S.players.map(pl => pl.hp <= 0);
    if (dead[0] || dead[1]) {
      // Netko je pao: pobjednik dobiva bod, a igra se nastavlja na istoj (razrušenoj) mapi
      const winner = dead[0] && dead[1] ? 'draw' : dead[0] ? 1 : 0;
      if (winner !== 'draw') S.score[winner]++;
      S.pointHistory.push({ point: S.point, winner, turn: S.turn, at: new Date().toISOString() });
      S.pendingRevive = true; // ako se stranica osvježi prije oživljavanja
      S.nextStarter = winner === 'draw' ? (S.current ^ 1) : (winner ^ 1); // poraženi počinje
      G.phase = 'point';
      Storage.save(S);
      updateHUD();
      Sound.play('win');
      const txt = winner === 'draw'
        ? `🤝 Oba pala! ${scoreText()}`
        : `🏆 ${S.players[winner].name} osvaja bod!  ${scoreText()}`;
      G.banner = { text: txt, color: winner === 'draw' ? '#ffffff' : STYLE[winner].ui, t: 0, dur: 2.6 };
      clearTimeout(G.reviveTimer);
      G.reviveTimer = setTimeout(revive, 2600);
      return;
    }
    S.current ^= 1;
    S.turn++;
    S.wind = randWind();
    G.phase = 'aim';
    cancelAim();
    Storage.save(S);
    showBanner();
    updateHUD();
  }

  function scoreText() { return `${S.score[0]} : ${S.score[1]}`; }

  // Novi "bod": puni HP, ali teren, novac, oružja i streljivo ostaju kakvi jesu
  function revive() {
    if (!S || !S.pendingRevive) return;
    S.players.forEach((pl, i) => {
      pl.hp = pl.maxHp;
      const m = G.monkeys[i];
      if (m) { m.deadT = 0; m.hurt = 0; m.vy = 0; }
    });
    S.pendingRevive = false;
    S.point++;
    S.current = S.nextStarter ?? (S.current ^ 1);
    S.turn++;
    S.wind = randWind();
    G.projectiles = []; G.queue = [];
    G.phase = 'aim';
    cancelAim();
    Storage.save(S);
    showBanner();
    updateHUD();
  }

  function showBanner() {
    const p = cur();
    G.banner = { text: `${p.name} je na potezu`, color: STYLE[S.current].ui, t: 0, dur: 1.7 };
    Sound.play('turn');
  }

  function drawBanner(dt) {
    const b = G.banner;
    if (!b) return;
    b.t += dt;
    if (b.t > b.dur) { G.banner = null; return; }
    const a = b.t < 0.25 ? b.t / 0.25 : b.t > b.dur - 0.4 ? (b.dur - b.t) / 0.4 : 1;
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 150, W, 70);
    ctx.font = 'bold 38px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(b.text, W / 2, 198);
    ctx.fillStyle = b.color; ctx.fillText(b.text, W / 2, 198);
    ctx.globalAlpha = 1;
  }

  // ============================================================
  //  GLAVNA PETLJA
  // ============================================================
  function update(dt) {
    G.time += dt;
    updateAmbient(dt);
    updateParticles(dt);
    G.shake = Math.max(0, G.shake - dt * 40);
    if (!S || !G.monkeys.length) return;

    for (const m of G.monkeys) updateMonkey(m, dt);

    if (G.phase === 'fire') {
      while (G.queue.length && G.time - G.fireTime >= G.queue[0].delay) spawnProjectile(G.queue.shift());
      updateProjectiles(dt);
      if (!G.queue.length && !G.projectiles.length) { G.phase = 'wait'; G.waitTimer = 0.9; }
    } else if (G.phase === 'wait') {
      if (!G.monkeys.some(m => m.falling)) {
        G.waitTimer -= dt;
        if (G.waitTimer <= 0) endTurn();
      }
    }
  }

  function updateAmbient(dt) {
    const wind = S ? S.wind : 0.2;
    for (const m of motes) { m.ph += dt; m.x += (Math.sin(m.ph * 0.7) * m.sp + wind * 12) * dt; m.y += Math.cos(m.ph * 0.5) * m.sp * 0.5 * dt; if (m.x < -10) m.x = W + 10; if (m.x > W + 10) m.x = -10; }
    G.leafTimer -= dt;
    if (T.snow) {
      // pahuljice: puno malih, padaju polako i vjetar ih nosi
      while (G.leafTimer <= 0) {
        G.leafTimer += rand(0.02, 0.06);
        if (G.fallingLeaves.length < 260) G.fallingLeaves.push({ flake: true, x: rand(-60, W + 60), y: -10, vy: rand(25, 60), ph: rand(0, TAU), size: rand(1.2, 3.2), a: rand(0.55, 0.95) });
      }
    } else if (G.leafTimer <= 0) {
      G.leafTimer = rand(0.8, 2.2);
      G.fallingLeaves.push({ x: rand(0, W), y: -20, vy: rand(30, 60), ph: rand(0, TAU), rot: rand(0, TAU), size: rand(9, 15), color: pick(['#3f7a33', '#5d9a3a', '#a3b83a', '#2f6b34']) });
    }
    for (const l of G.fallingLeaves) {
      l.ph += dt * 2; l.y += l.vy * dt;
      if (l.flake) l.x += (Math.sin(l.ph) * 14 + wind * 45) * dt;
      else { l.x += (Math.sin(l.ph) * 40 + wind * 60) * dt; l.rot += Math.cos(l.ph) * dt * 2; }
    }
    G.fallingLeaves = G.fallingLeaves.filter(l => l.y < H + 20 && l.x > -80 && l.x < W + 80);
  }

  function drawVines() {
    const t = G.time, wind = S ? S.wind : 0.2;
    ctx.lineCap = 'round';
    for (const v of vines) {
      const pts = [];
      const N = 18;
      for (let k = 0; k <= N; k++) {
        const s = k / N;
        const off = (Math.sin(t * 1.1 + v.phase + s * 2.2) * v.amp + wind * 28) * s * s;
        pts.push([v.x + off, -6 + s * v.len]);
      }
      ctx.strokeStyle = v.color; ctx.lineWidth = v.thick;
      ctx.beginPath();
      pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.stroke();
      for (const l of v.leaves) {
        const fi = l.s * N, i0 = Math.floor(fi), f = fi - i0;
        const p0 = pts[i0], p1 = pts[Math.min(N, i0 + 1)];
        const x = p0[0] + (p1[0] - p0[0]) * f, y = p0[1] + (p1[1] - p0[1]) * f;
        leaf(ctx, x, y, l.size, l.side > 0 ? 0.5 : Math.PI - 0.5, l.size * 0.4, T.vineLeaf);
      }
    }
  }

  function render(dt) {
    ctx.save();
    if (G.shake > 0) ctx.translate(rand(-1, 1) * G.shake, rand(-1, 1) * G.shake);
    ctx.drawImage(bgCanvas, 0, 0);
    drawVines();
    for (const m of (T.snow ? [] : motes)) {
      ctx.globalAlpha = 0.35 + Math.sin(m.ph * 3) * 0.25;
      ctx.fillStyle = '#fffbd0'; circle(ctx, m.x, m.y, 1.6);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(terrainCanvas, 0, 0);
    if (S && G.monkeys.length) {
      drawMonkey(0); drawMonkey(1);
      drawProjectiles();
    }
    drawParticles();
    ctx.drawImage(fgCanvas, 0, 0);
    for (const l of G.fallingLeaves) {
      if (l.flake) { ctx.globalAlpha = l.a; ctx.fillStyle = '#ffffff'; circle(ctx, l.x, l.y, l.size); ctx.globalAlpha = 1; }
      else leaf(ctx, l.x, l.y, l.size, l.rot, l.size * 0.4, l.color);
    }
    drawAim();
    drawBanner(dt);
    ctx.restore();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    render(dt);
    if (G.phase === 'menu') Cust.draw();
    if (FaceEditor.img && FaceEditor.isOpen()) FaceEditor.drawPreview();
    requestAnimationFrame(frame);
  }

  // ============================================================
  //  KORISNIČKO SUČELJE
  // ============================================================
  const $ = id => document.getElementById(id);
  const el = {
    stage: $('stage'), view: $('view'), bottom: $('bottom'),
    menu: $('menu'), shop: $('shop'), gameover: $('gameover'),
    weapons: $('weapons'), shopBtn: $('shopBtn'), muteBtn: $('muteBtn'), saveInfo: $('saveInfo'),
    settings: $('settings'), settingsBtn: $('settingsBtn'), volMusic: $('volMusic'), volSfx: $('volSfx'),
    volMusicVal: $('volMusicVal'), volSfxVal: $('volSfxVal'), muteChk: $('muteChk'),
    turnInfo: $('turnInfo'), windInfo: $('windInfo'), scoreInfo: $('scoreInfo'), statsBtn: $('statsBtn'), btnResume: $('btnResume'),
    shopTitle: $('shopTitle'), shopSub: $('shopSub'), shopList: $('shopList'),
    goTitle: $('goTitle'), goSub: $('goSub'), goStats: $('goStats'),
    btnNew: $('btnNew'), btnContinue: $('btnContinue'), btnRematch: $('btnRematch'), btnMenu: $('btnMenu'),
    name0: $('name0'), name1: $('name1'), menuSaveInfo: $('menuSaveInfo'), faceEditor: $('faceEditor'), mapList: $('mapList'),
  };
  const cards = [0, 1].map(i => {
    const c = $('pc' + i);
    return { root: c, name: c.querySelector('.pname'), fill: c.querySelector('.hpfill'), hp: c.querySelector('.hptext'), money: c.querySelector('.money') };
  });

  function updateHUD() {
    document.getElementById('hud').classList.toggle('hidden', !S || G.phase === 'menu');
    el.bottom.classList.toggle('inmenu', !S || G.phase === 'menu');
    if (!S) return;
    S.players.forEach((p, i) => {
      const c = cards[i];
      c.name.textContent = p.name;
      const f = Math.max(0, p.hp) / p.maxHp;
      c.fill.style.width = (f * 100) + '%';
      c.fill.classList.toggle('mid', f <= 0.5 && f > 0.25);
      c.fill.classList.toggle('low', f <= 0.25);
      c.hp.textContent = `${Math.max(0, p.hp)} / ${p.maxHp} HP`;
      c.money.textContent = `💰 ${p.money}$`;
      c.root.classList.toggle('active', S.current === i && G.phase !== 'point');
    });
    el.scoreInfo.innerHTML = `<span style="color:${STYLE[0].ui}">${escapeHtml(S.players[0].name)}</span> <b>${S.score[0]} : ${S.score[1]}</b> <span style="color:${STYLE[1].ui}">${escapeHtml(S.players[1].name)}</span>`;
    el.turnInfo.textContent = G.phase === 'point' ? 'Bod osvojen!' : `Bod ${S.point} · Potez ${S.turn}`;
    const s = Math.abs(S.wind);
    const arrows = s < 0.08 ? '•' : (S.wind > 0 ? '→' : '←').repeat(1 + Math.round(s * 2));
    el.windInfo.textContent = `Vjetar ${arrows} ${Math.round(s * 100)}%`;

    const p = cur();
    const canAct = G.phase === 'aim';
    el.weapons.innerHTML = WEAPONS.map((w, idx) => {
      const unlocked = !!p.unlocked[w.id];
      const ammo = !unlocked ? `🔒 ${w.unlock}$` : p.ammo[w.id] === -1 ? '∞' : `×${p.ammo[w.id]}`;
      const cls = ['wbtn', p.selected === w.id ? 'sel' : '', unlocked ? '' : 'locked', unlocked && !hasAmmo(p, w.id) ? 'empty' : ''].join(' ');
      return `<button class="${cls}" data-id="${w.id}" ${canAct ? '' : 'disabled'} title="${w.name}"><span class="wkey">${idx + 1}</span><img src="${ICONS[w.id]}" alt=""><span class="wname">${w.name}</span><span class="wammo">${ammo}</span></button>`;
    }).join('');
    el.shopBtn.disabled = !canAct;
    el.statsBtn.disabled = G.phase === 'menu';
    if (!el.shop.classList.contains('hidden')) renderShop();
  }

  function updateSaveInfo() {
    el.saveInfo.textContent = Storage.label();
    el.menuSaveInfo.textContent = Storage.label();
  }

  function selectWeapon(id) {
    if (!S || G.phase !== 'aim') return;
    const p = cur();
    if (hasAmmo(p, id)) { p.selected = id; cancelAim(); updateHUD(); }
    else openShop();
  }

  el.weapons.addEventListener('click', e => {
    const b = e.target.closest('.wbtn');
    if (b) { Sound.init(); selectWeapon(b.dataset.id); }
  });

  function openShop() {
    if (!S || G.phase !== 'aim') return;
    cancelAim();
    el.shop.classList.remove('hidden');
    renderShop();
  }
  function closeShop() { el.shop.classList.add('hidden'); }

  function renderShop() {
    const p = cur();
    el.shopTitle.innerHTML = `🛒 Trgovina — <span style="color:${STYLE[S.current].ui}">${escapeHtml(p.name)}</span>`;
    el.shopSub.innerHTML = `Imaš <b style="color:#ffd84d">${p.money}$</b>`;
    el.shopList.innerHTML = WEAPONS.map((w, idx) => {
      const unlocked = !!p.unlocked[w.id];
      const prevOk = idx === 0 || !!p.unlocked[WEAPONS[idx - 1].id];
      let btn;
      if (w.id === 'banana') btn = `<button disabled>Uvijek imaš</button>`;
      else if (!unlocked && !prevOk) btn = `<button disabled>Prvo kupi: ${WEAPONS[idx - 1].name}</button>`;
      else if (!unlocked) btn = `<button data-buy="${w.id}" ${p.money >= w.unlock ? '' : 'disabled'}>Kupi ${w.unlock}$</button>`;
      else btn = `<button data-buy="${w.id}" ${p.money >= w.pack ? '' : 'disabled'}>+${w.packAmmo} za ${w.pack}$</button>`;
      const dmg = `Šteta: glava ${w.dmg[0]} · trup ${w.dmg[1]} · noge ${w.dmg[2]}` +
        (w.burst ? ` (×${w.burst} metaka)` : '') + (w.explosive ? ` + eksplozija do ${w.explosive.maxDmg}` : '');
      const ammo = w.id === 'banana' ? 'Streljivo: neograničeno'
        : unlocked ? `Imaš: ${p.ammo[w.id]} ${w.burst ? 'rafala' : 'kom'}`
        : `Dobiješ ${w.startAmmo} ${w.burst ? 'rafala' : 'kom'} uz kupnju`;
      return `<div class="item ${unlocked ? 'owned' : ''}">
        <img src="${ICONS[w.id]}" alt="">
        <div><div class="iname">${idx + 1}. ${w.name}</div><div class="idesc">${w.desc}</div><div class="idmg">${dmg}</div><div class="iammo">${ammo}</div></div>
        ${btn}
      </div>`;
    }).join('');
  }

  el.shopList.addEventListener('click', e => {
    const b = e.target.closest('button[data-buy]');
    if (b) buy(b.dataset.buy);
  });

  function buy(id) {
    if (!S || G.phase !== 'aim') return;
    const p = cur(), w = WBY[id], idx = WEAPONS.indexOf(w);
    if (!p.unlocked[id]) {
      if (idx > 0 && !p.unlocked[WEAPONS[idx - 1].id]) return;
      if (p.money < w.unlock) { Sound.play('deny'); return; }
      p.money -= w.unlock; p.stats.moneySpent += w.unlock;
      p.unlocked[id] = true; p.ammo[id] = w.startAmmo;
    } else {
      if (p.money < w.pack) { Sound.play('deny'); return; }
      p.money -= w.pack; p.stats.moneySpent += w.pack;
      p.ammo[id] += w.packAmmo;
    }
    p.selected = id;
    Sound.play('buy');
    Storage.save(S);
    updateHUD();
  }

  function showStats() {
    if (!S) return;
    cancelAim(); closeShop();
    const [a, b] = S.players;
    el.goTitle.innerHTML = `<span style="color:${STYLE[0].ui}">${escapeHtml(a.name)}</span> ${S.score[0]} : ${S.score[1]} <span style="color:${STYLE[1].ui}">${escapeHtml(b.name)}</span>`;
    const lead = S.score[0] === S.score[1] ? 'Izjednačeno je.' : `Vodi ${escapeHtml(S.score[0] > S.score[1] ? a.name : b.name)}.`;
    el.goSub.innerHTML = `Igra se bod ${S.point}, ukupno ${S.turn} poteza. ${lead}`;
    const acc = p => p.stats.shots ? Math.round(p.stats.hits / p.stats.shots * 100) + '%' : '—';
    const rows = [
      ['Osvojeni bodovi', S.score[0], S.score[1]],
      ['Hitaca', a.stats.shots, b.stats.shots],
      ['Pogodaka', a.stats.hits, b.stats.hits],
      ['Preciznost', acc(a), acc(b)],
      ['Pogodaka u glavu', a.stats.head, b.stats.head],
      ['Pogodaka u trup', a.stats.torso, b.stats.torso],
      ['Pogodaka u noge', a.stats.legs, b.stats.legs],
      ['Pogodaka eksplozijom', a.stats.splash, b.stats.splash],
      ['Nanesena šteta', a.stats.damageDealt, b.stats.damageDealt],
      ['Zarađeno', a.stats.moneyEarned + '$', b.stats.moneyEarned + '$'],
      ['Potrošeno', a.stats.moneySpent + '$', b.stats.moneySpent + '$'],
    ];
    el.goStats.innerHTML = `<tr><th></th><th class="h0">${escapeHtml(a.name)}</th><th class="h1">${escapeHtml(b.name)}</th></tr>` +
      rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('');
    el.gameover.classList.remove('hidden');
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }


  // ============================================================
  //  PRILAGODBA MAJMUNA (prozori lijevo i desno od izbornika)
  // ============================================================
  const LOOK_KEY = 'majmunski-dvoboj-izgled';
  const COLOR_FIELDS = [
    { key: 'fur', label: 'Krzno' },
    { key: 'furDark', label: 'Tamno krzno' },
    { key: 'face', label: 'Lice i trbuh' },
    { key: 'band', label: 'Bandana' },
  ];
  function hslToHex(h, sat, l) {
    sat /= 100; l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = sat * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }
  const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  function cleanLook(l, i) {
    const d = defaultLook(i), out = { ...d };
    if (l) {
      for (const f of COLOR_FIELDS) if (isHex(l[f.key])) out[f.key] = l[f.key].toLowerCase();
      if (HATS.some(h => h.id === l.hat)) out.hat = l.hat;
      if (typeof l.photo === 'string' && l.photo.startsWith('data:image/') && l.photo.length < 300000) out.photo = l.photo;
    }
    return out;
  }

  const Cust = {
    looks: [defaultLook(0), defaultLook(1)],
    canvases: [],
    build() {
      for (let i = 0; i < 2; i++) {
        const root = document.getElementById('cust' + i);
        root.innerHTML = `
          <h2>Igrač ${i + 1}<span class="who" style="color:${STYLE[i].ui}"></span></h2>
          <canvas class="preview" width="200" height="200"></canvas>
          <div class="colors-lbl">Boje</div>
          <div class="colors">
            ${COLOR_FIELDS.map(f => `<label data-field="${f.key}"><input type="color" data-key="${f.key}">${f.label}</label>`).join('')}
          </div>
          <div class="facesec">
            <div class="lbl">Lice</div>
            <div class="facebtns">
              <button class="hatbtn" data-act="face">📷 Stavi svoje lice</button>
              <button class="hatbtn facedel" data-act="faceDel" title="Ukloni sliku lica">✕</button>
            </div>
          </div>
          <div class="hats">
            <div class="lbl">Kapa</div>
            ${HATS.map(h => `<button class="hatbtn" data-hat="${h.id}">${h.name}</button>`).join('')}
          </div>
          <div class="custbtns">
            <button data-act="random">🎲 Nasumično</button>
            <button data-act="reset">↺ Zadano</button>
          </div>`;
        this.canvases[i] = root.querySelector('canvas');
        root.addEventListener('input', e => {
          const k = e.target.dataset.key;
          if (k) { this.looks[i][k] = e.target.value; this.save(); }
        });
        root.addEventListener('click', e => {
          const hat = e.target.closest('[data-hat]');
          const act = e.target.closest('[data-act]');
          if (act && act.dataset.act === 'face') { Sound.init(); FaceEditor.pick(i); return; }
          const photo = this.looks[i].photo; // slika lica se briše samo gumbom ✕
          if (hat) this.looks[i].hat = hat.dataset.hat;
          else if (act && act.dataset.act === 'faceDel') delete this.looks[i].photo;
          else if (act && act.dataset.act === 'reset') { this.looks[i] = defaultLook(i); if (photo) this.looks[i].photo = photo; }
          else if (act && act.dataset.act === 'random') { this.randomize(i); if (photo) this.looks[i].photo = photo; }
          else return;
          Sound.init(); Sound.play('turn');
          this.save(); this.sync();
        });
      }
      el.name0.addEventListener('input', () => this.syncNames());
      el.name1.addEventListener('input', () => this.syncNames());
      this.load(null);
    },
    randomize(i) {
      const h = Math.random() * 360, sat = 25 + Math.random() * 45, l = 28 + Math.random() * 22;
      this.looks[i] = {
        fur: hslToHex(h, sat, l),
        furDark: hslToHex(h, sat, Math.max(10, l - 14)),
        face: hslToHex((h + rand(-20, 20) + 360) % 360, 35 + Math.random() * 30, 72 + Math.random() * 14),
        band: hslToHex(Math.random() * 360, 70 + Math.random() * 25, 45 + Math.random() * 10),
        hat: pick(HATS).id,
      };
    },
    // redoslijed: zadnji odabir u pregledniku -> spremljena runda -> zadano
    load(saved) {
      let prefs = null;
      try { prefs = JSON.parse(localStorage.getItem(LOOK_KEY)); } catch (e) { prefs = null; }
      for (let i = 0; i < 2; i++) {
        const src = (prefs && prefs[i]) || (saved && saved.players[i] && saved.players[i].look) || null;
        this.looks[i] = cleanLook(src, i);
      }
      this.sync();
    },
    save() {
      try { localStorage.setItem(LOOK_KEY, JSON.stringify(this.looks)); } catch (e) { /* ignore */ }
    },
    sync() {
      for (let i = 0; i < 2; i++) {
        const root = document.getElementById('cust' + i), L = this.looks[i];
        root.querySelectorAll('input[type=color]').forEach(inp => { inp.value = L[inp.dataset.key]; });
        root.querySelectorAll('.hatbtn').forEach(b => b.classList.toggle('sel', b.dataset.hat === L.hat));
        // boja bandane vrijedi samo kad majmun nosi bandanu
        const bandLbl = root.querySelector('label[data-field=band]');
        const on = L.hat === 'bandana';
        bandLbl.classList.toggle('off', !on);
        bandLbl.querySelector('input').disabled = !on;
        bandLbl.title = on ? '' : 'Boja bandane — kape imaju svoje boje';
        root.querySelector('[data-act=face]').textContent = L.photo ? '📷 Promijeni lice' : '📷 Stavi svoje lice';
        root.querySelector('[data-act=faceDel]').classList.toggle('hidden', !L.photo);
      }
      this.syncNames();
    },
    syncNames() {
      [el.name0, el.name1].forEach((inp, i) => {
        document.querySelector(`#cust${i} .who`).textContent = inp.value.trim() || `Igrač ${i + 1}`;
      });
    },
    draw() {
      for (let i = 0; i < 2; i++) {
        const cv = this.canvases[i];
        if (!cv) continue;
        const c = cv.getContext('2d');
        c.clearRect(0, 0, 200, 200);
        // mala scena iza majmuna
        const g = c.createRadialGradient(100, 95, 10, 100, 95, 120);
        g.addColorStop(0, 'rgba(160,215,150,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(0, 0, 200, 200);
        c.fillStyle = '#54402c'; c.fillRect(0, 186, 200, 14);
        c.fillStyle = '#3f8f2f'; c.fillRect(0, 182, 200, 6);
        c.save();
        c.translate(100 + (i ? 8 : -8), 184);
        c.scale(1.15, 1.15);
        if (i === 1) c.scale(-1, 1); // igrač 2 gleda ulijevo kao u igri
        drawMonkeyBody(c, this.looks[i], { t: G.time, phase: i * 2, dead: false, hurt: false, armLocal: -0.55, recoil: 0, weapon: 'banana', mirror: i === 1 });
        c.restore();
      }
    },
  };



  // ============================================================
  //  UREĐIVAČ LICA (odabir slike, pomicanje i zumiranje)
  // ============================================================
  const FACE_OUT = 160;     // veličina spremljene sličice (px)
  const FaceEditor = {
    player: 0, img: null, scale: 1, baseScale: 1, ox: 0, oy: 0, zoom: 0,
    drag: null, input: null, out: makeCanvas(FACE_OUT, FACE_OUT),
    C: 150, R: 120,         // središte i polumjer kruga u uređivaču (canvas 300x300)
    init() {
      this.input = document.createElement('input');
      this.input.type = 'file';
      this.input.accept = 'image/*';
      this.input.style.display = 'none';
      document.body.appendChild(this.input);
      this.input.addEventListener('change', () => {
        const f = this.input.files && this.input.files[0];
        this.input.value = '';
        if (f) this.load(f);
      });
      const cv = $('faceCanvas');
      cv.addEventListener('pointerdown', e => {
        this.drag = { x: e.clientX, y: e.clientY };
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      });
      cv.addEventListener('pointermove', e => {
        if (!this.drag) return;
        const k = cv.width / cv.getBoundingClientRect().width; // CSS px -> canvas px
        this.ox += (e.clientX - this.drag.x) * k;
        this.oy += (e.clientY - this.drag.y) * k;
        this.drag = { x: e.clientX, y: e.clientY };
        this.render();
      });
      const end = () => { this.drag = null; };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
      cv.addEventListener('wheel', e => {
        e.preventDefault();
        this.setZoom(this.zoom + (e.deltaY < 0 ? 5 : -5));
      }, { passive: false });
      $('faceZoom').addEventListener('input', e => this.setZoom(+e.target.value));
      $('faceSave').addEventListener('click', () => this.save());
      $('faceCancel').addEventListener('click', () => this.close());
      $('faceClose').addEventListener('click', () => this.close());
      $('faceOther').addEventListener('click', () => this.input.click());
    },
    isOpen() { return !el.faceEditor.classList.contains('hidden'); },
    pick(i) { this.player = i; this.input.click(); },
    load(file) {
      if (!file.type.startsWith('image/')) { alert('Odaberi sliku (JPG, PNG, WEBP...).'); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        // velike fotke s mobitela smanjimo da uređivanje bude glatko
        const max = 1200, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = makeCanvas(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        this.img = c;
        this.baseScale = (this.R * 2) / Math.min(c.width, c.height); // slika točno prekrije krug
        this.zoom = 0;
        this.scale = this.baseScale;
        this.ox = this.C - c.width * this.scale / 2;
        this.oy = this.C - c.height * this.scale / 2;
        $('faceWho').textContent = (this.player ? el.name1 : el.name0).value.trim() || `Igrač ${this.player + 1}`;
        el.faceEditor.classList.remove('hidden');
        this.render();
      };
      img.onerror = () => { URL.revokeObjectURL(url); alert('Ovu sliku preglednik ne može otvoriti. Probaj JPG ili PNG.'); };
      img.src = url;
    },
    setZoom(z) {
      z = clamp(z, 0, 100);
      const ns = this.baseScale * (1 + z / 100 * 4); // do 5x
      // zumiraj oko središta kruga
      const ix = (this.C - this.ox) / this.scale, iy = (this.C - this.oy) / this.scale;
      this.scale = ns; this.zoom = z;
      this.ox = this.C - ix * ns; this.oy = this.C - iy * ns;
      this.render();
    },
    render() {
      if (!this.img) return;
      $('faceZoom').value = this.zoom;
      $('faceZoomVal').textContent = (1 + this.zoom / 100 * 4).toFixed(1) + '×';
      const cv = $('faceCanvas'), c = cv.getContext('2d'), C = this.C, R = this.R;
      c.clearRect(0, 0, cv.width, cv.height);
      c.fillStyle = '#13230f'; c.fillRect(0, 0, cv.width, cv.height);
      c.drawImage(this.img, this.ox, this.oy, this.img.width * this.scale, this.img.height * this.scale);
      // zatamni sve izvan kruga
      c.fillStyle = 'rgba(10,20,8,0.65)';
      c.beginPath(); c.rect(0, 0, cv.width, cv.height); c.arc(C, C, R, 0, TAU, true); c.fill();
      c.strokeStyle = '#ffe36b'; c.lineWidth = 3;
      c.beginPath(); c.arc(C, C, R, 0, TAU); c.stroke();
      // vodilice: linija očiju i sredina
      const ey = C - R * 0.22;
      c.setLineDash([6, 6]); c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,0.75)';
      c.beginPath(); c.moveTo(C - R * 0.8, ey); c.lineTo(C + R * 0.8, ey); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.35)';
      c.beginPath(); c.moveTo(C, C - R); c.lineTo(C, C + R); c.stroke();
      c.setLineDash([]);
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.5;
      for (const ex of [C - R * 0.34, C + R * 0.34]) { c.beginPath(); c.arc(ex, ey, 9, 0, TAU); c.stroke(); }
      c.font = 'bold 13px "Trebuchet MS", sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'left';
      c.fillText('oči', C + R * 0.8 + 4, ey + 4);
      // izreži krug u malu sličicu (ona se sprema i crta na majmunu)
      const o = this.out.getContext('2d'), k = FACE_OUT / (R * 2);
      o.fillStyle = '#ffffff'; o.fillRect(0, 0, FACE_OUT, FACE_OUT);
      o.drawImage(this.img, (this.ox - (C - R)) * k, (this.oy - (C - R)) * k, this.img.width * this.scale * k, this.img.height * this.scale * k);
    },
    drawPreview() {
      const cv = $('facePreview'), c = cv.getContext('2d');
      c.clearRect(0, 0, cv.width, cv.height);
      const look = Cust.looks[this.player];
      c.save();
      c.translate(cv.width / 2 - 2, cv.height + 10);
      c.scale(2.3, 2.3);
      c.translate(0, 98 - 40); // prikaži glavu i ramena
      if (this.player === 1) c.scale(-1, 1);
      drawMonkeyBody(c, look, { t: G.time, phase: this.player * 2, dead: false, hurt: false, armLocal: -0.55, recoil: 0, weapon: 'banana', faceImg: this.out, mirror: this.player === 1 });
      c.restore();
    },
    save() {
      this.render();
      Cust.looks[this.player].photo = this.out.toDataURL('image/jpeg', 0.85);
      Cust.save(); Cust.sync();
      Sound.play('buy');
      this.close();
    },
    close() { el.faceEditor.classList.add('hidden'); this.img = null; this.drag = null; },
  };

  // ============================================================
  //  POSTAVKE (glasnoća glazbe i zvučnih efekata)
  // ============================================================
  const Settings = {
    open() {
      Sound.init();
      cancelAim();
      this.sync();
      el.settings.classList.remove('hidden');
    },
    close() { el.settings.classList.add('hidden'); },
    sync() {
      const st = Sound.settings;
      el.volMusic.value = Math.round(st.music * 100);
      el.volSfx.value = Math.round(st.sfx * 100);
      el.volMusicVal.textContent = el.volMusic.value + '%';
      el.volSfxVal.textContent = el.volSfx.value + '%';
      el.muteChk.checked = st.muted;
      el.muteBtn.textContent = st.muted ? '🔇' : '🔊';
      el.muteBtn.title = st.muted ? 'Uključi zvuk' : 'Isključi sav zvuk';
    },
  };
  let sfxPreviewT = 0;
  el.volMusic.addEventListener('input', () => { Sound.set('music', el.volMusic.value / 100); Settings.sync(); });
  el.volSfx.addEventListener('input', () => {
    Sound.set('sfx', el.volSfx.value / 100); Settings.sync();
    const now = performance.now();
    if (now - sfxPreviewT > 180) { sfxPreviewT = now; Sound.weapon('banana', 'monkey'); } // primjer kako zvuči
  });
  el.muteChk.addEventListener('change', () => { Sound.set('muted', el.muteChk.checked); Settings.sync(); });
  el.settingsBtn.addEventListener('click', () => {
    if (el.settings.classList.contains('hidden')) Settings.open(); else Settings.close();
  });
  $('settingsClose').addEventListener('click', () => Settings.close());
  $('settingsDone').addEventListener('click', () => Settings.close());
  $('settingsReset').addEventListener('click', () => {
    Sound.set('music', DEFAULT_SETTINGS.music); Sound.set('sfx', DEFAULT_SETTINGS.sfx); Sound.set('muted', false);
    Settings.sync();
  });
  el.settings.addEventListener('pointerdown', e => { if (e.target === el.settings) Settings.close(); });


  // ============================================================
  //  ODABIR MAPE (u glavnom izborniku)
  // ============================================================
  const MapPick = {
    selected: 'jungle',
    build() {
      el.mapList.innerHTML = Object.values(THEMES).map(t =>
        `<button class="mapbtn" data-map="${t.id}"><img src="${MAP_PREVIEWS[t.id]}" alt=""><span>${t.name}</span></button>`).join('');
      el.mapList.addEventListener('click', e => {
        const b = e.target.closest('[data-map]');
        if (!b) return;
        Sound.init(); Sound.play('turn');
        this.select(b.dataset.map, true);
      });
    },
    // redoslijed: zadnji odabir -> mapa spremljene runde -> džungla
    load(saved) {
      let pref = null;
      try { pref = localStorage.getItem(MAP_KEY); } catch (e) { pref = null; }
      this.select(THEMES[pref] ? pref : (saved && THEMES[saved.map] ? saved.map : 'jungle'), false);
    },
    select(id, remember) {
      if (!THEMES[id]) id = 'jungle';
      const changed = id !== this.selected || T.id !== id;
      this.selected = id;
      if (remember) { try { localStorage.setItem(MAP_KEY, id); } catch (e) { /* ignore */ } }
      el.mapList.querySelectorAll('.mapbtn').forEach(b => b.classList.toggle('sel', b.dataset.map === id));
      if (changed && G.phase === 'menu') setupDemoWorld(id); // pozadina izbornika odmah pokaže odabranu mapu
    },
  };

  function startNewRound(names) {
    clearTimeout(G.reviveTimer);
    S = newState(names, Cust.looks, MapPick.selected);
    setupWorld();
    Storage.save(S); // prepisuje score.json — stari podaci se brišu
    el.menu.classList.add('hidden'); el.gameover.classList.add('hidden'); closeShop();
    G.phase = 'aim';
    showBanner();
    updateHUD();
  }

  function resumeRound(saved) {
    S = saved;
    // stare spremljene igre (prije bodova) dobivaju nova polja
    if (!Array.isArray(S.score)) S.score = [0, 0];
    if (!S.point) S.point = 1;
    if (!Array.isArray(S.pointHistory)) S.pointHistory = [];
    S.winner = null;
    // izgled iz izbornika (možda su ga upravo promijenili)
    S.players.forEach((p, i) => { p.look = { ...Cust.looks[i] }; });
    S.map = MapPick.selected; // mapa iz izbornika (mijenja se samo izgled, teren ostaje)
    setupWorld();
    el.menu.classList.add('hidden'); el.gameover.classList.add('hidden'); closeShop();
    if (S.pendingRevive || S.players.some(p => p.hp <= 0)) { S.pendingRevive = true; revive(); return; }
    G.phase = 'aim';
    showBanner();
    updateHUD();
  }

  async function showMenu() {
    clearTimeout(G.reviveTimer);
    G.phase = 'menu';
    el.gameover.classList.add('hidden'); closeShop();
    el.menu.classList.remove('hidden');
    updateHUD();
    const saved = await Storage.load();
    el.btnContinue.classList.toggle('hidden', !saved);
    el.btnContinue._saved = saved;
    if (saved) { el.name0.value = saved.players[0].name; el.name1.value = saved.players[1].name; }
    Cust.load(saved);
    MapPick.load(saved);
  }

  el.btnNew.addEventListener('click', () => { Sound.init(); startNewRound([el.name0.value, el.name1.value]); });
  el.btnContinue.addEventListener('click', () => { Sound.init(); if (el.btnContinue._saved) resumeRound(el.btnContinue._saved); });
  el.btnRematch.addEventListener('click', () => {
    Sound.init();
    MapPick.selected = S.map || 'jungle';
    Cust.looks = S.players.map((p, i) => ({ ...defaultLook(i), ...p.look }));
    startNewRound([S.players[0].name, S.players[1].name]);
  });
  el.btnMenu.addEventListener('click', () => showMenu());
  el.btnResume.addEventListener('click', () => el.gameover.classList.add('hidden'));
  el.statsBtn.addEventListener('click', () => { if (el.gameover.classList.contains('hidden')) showStats(); else el.gameover.classList.add('hidden'); });
  el.shopBtn.addEventListener('click', () => { Sound.init(); openShop(); });
  $('shopClose').addEventListener('click', closeShop);
  el.shop.addEventListener('pointerdown', e => { if (e.target === el.shop) closeShop(); });
  el.muteBtn.addEventListener('click', () => {
    Sound.init();
    Sound.set('muted', !Sound.settings.muted);
    Settings.sync();
  });

  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' && e.target.type === 'text') {
      if (e.key === 'Enter' && !el.menu.classList.contains('hidden') && !FaceEditor.isOpen()) el.btnNew.click();
      return;
    }
    if (e.key === 'Escape') {
      if (FaceEditor.isOpen()) FaceEditor.close();
      else if (!el.settings.classList.contains('hidden')) Settings.close();
      else if (!el.shop.classList.contains('hidden')) closeShop();
      else if (!el.gameover.classList.contains('hidden')) el.gameover.classList.add('hidden');
      else cancelAim();
      return;
    }
    if (!el.settings.classList.contains('hidden')) return;
    if (!S || G.phase !== 'aim') return;
    if (e.key === 'b' || e.key === 'B') {
      if (el.shop.classList.contains('hidden')) openShop(); else closeShop();
      return;
    }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= WEAPONS.length && !overlayOpen()) selectWeapon(WEAPONS[n - 1].id);
  });

  function resize() {
    const barH = el.bottom.offsetHeight || 50;
    const w = Math.max(480, Math.min(window.innerWidth - 16, (window.innerHeight - barH - 20) * 16 / 9));
    // mijenjaj samo ako je razlika stvarna (sprječava beskonačno preračunavanje)
    if (Math.abs((parseFloat(el.stage.style.width) || 0) - w) < 0.5) return;
    el.stage.style.width = w + 'px';
    el.stage.style.fontSize = (w / 1280 * 16) + 'px';
  }
  let resizeQueued = false;
  function queueResize() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; resize(); });
  }
  window.addEventListener('resize', queueResize);
  // Donja traka promijeni visinu kad se iz izbornika uđe u igru (pojave se oružja),
  // pa se veličina igre mora ponovno izračunati — inače traka izađe ispod prozora.
  if (window.ResizeObserver) new ResizeObserver(queueResize).observe(el.bottom);

  // ============================================================
  //  POKRETANJE
  // ============================================================
  async function boot() {
    Sound.loadSettings();
    Settings.sync();
    // preglednici puštaju zvuk tek nakon prvog klika ili tipke
    const firstGesture = () => { Sound.init(); window.removeEventListener('pointerdown', firstGesture); window.removeEventListener('keydown', firstGesture); };
    window.addEventListener('pointerdown', firstGesture);
    window.addEventListener('keydown', firstGesture);
    buildIcons();
    buildMapPreviews();
    Cust.build();
    FaceEditor.init();
    MapPick.build();
    setupDemoWorld(MapPick.selected);
    resize();
    requestAnimationFrame(frame);
    await Storage.init();
    updateSaveInfo();
    await showMenu();
    resize();
  }
  boot();

  // za lakše testiranje iz konzole preglednika
  window.__game = { get S() { return S; }, G, fire, buy, endTurn, WBY, Sound };
})();
