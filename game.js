/* ============================================================
   SPITFIRE SQUADRON: GAME
   Plain HTML5 canvas and JavaScript, no libraries. The artwork is in art.js.
   1 Settings  2 Sound  3 Input  4 Game  5 Render  6 Menus
   ============================================================ */

/* ---------- 1. SETTINGS: change these to change the game ---------- */
// response = how quickly the plane answers the controls (1 = instantly)
const PLAYER = { speed: 290, slow: 130, response: 0.24, fireEvery: 0.11, maxPower: 4, bombs: 2 };

const DIFFICULTY = {           // bullet = bullet speed, rate = how often enemies shoot
  easy:   { lives: 5, bullet: 0.70, rate: 0.55, hp: 0.8 },
  normal: { lives: 3, bullet: 1.00, rate: 1.00, hp: 1.0 },
  hard:   { lives: 3, bullet: 1.25, rate: 1.45, hp: 1.2 }
};

const ENEMIES = {              // hp = hits to destroy, r = size of hit circle
  bf109: { name: 'Messerschmitt Bf 109', hp: 2,  r: 20, points: 100, size: 74, tip: 'Fighter. Flies in formation' },
  stuka: { name: 'Junkers Ju 87 Stuka',  hp: 3,  r: 20, points: 200, size: 84, tip: 'Waits, then dives at you' },
  fw190: { name: 'Focke-Wulf Fw 190',    hp: 2,  r: 19, points: 150, size: 76, tip: 'Sweeps in from the side' },
  ju88:  { name: 'Junkers Ju 88',        hp: 18, r: 34, points: 800, size: 132, tip: 'Bomber. Tough, fires in fans' },
  ju52:  { name: 'Junkers Ju 52',        hp: 7,  r: 28, points: 500, size: 108, tip: 'Transport. Always drops supplies' }
};

// Each wave: [seconds, aircraft, how many, formation]
// Formations: 'row' 'vee' 'left' 'right' 'middle' 'snake' 'random'
const STAGES = [
  { name: 'Malta', theme: 'malta', boss: 'he111', bossName: 'Heinkel He 111', bossHp: 420, waves: [
    [1,'bf109',5,'row'],[4,'bf109',5,'vee'],[7.5,'ju52',1,'middle'],[9,'fw190',5,'left'],[12.5,'fw190',5,'right'],
    [16,'bf109',8,'snake'],[19,'stuka',3,'row'],[23,'ju88',1,'middle'],[27,'bf109',6,'left'],[27,'bf109',6,'right'],
    [31,'ju52',1,'random'],[32,'stuka',4,'row'],[36,'fw190',6,'left'],[37,'fw190',6,'right'],[41,'ju88',2,'row']] },
  { name: 'Western Desert', theme: 'desert', boss: 'gigant', bossName: 'Me 323 Gigant', bossHp: 580, waves: [
    [1,'stuka',4,'row'],[4,'bf109',9,'snake'],[7,'ju52',1,'random'],[8,'stuka',5,'vee'],[12,'ju88',2,'row'],
    [16,'fw190',8,'left'],[18,'fw190',8,'right'],[22,'stuka',6,'random'],[26,'bf109',7,'row'],[27.5,'bf109',7,'row'],
    [30,'ju52',1,'middle'],[32,'ju88',2,'row'],[34,'stuka',5,'row'],[38,'bf109',12,'snake'],[42,'ju88',3,'row']] },
  { name: 'Atlantic storm', theme: 'storm', boss: 'condor', bossName: 'Fw 200 Condor', bossHp: 760, waves: [
    [1,'fw190',8,'left'],[2,'fw190',8,'right'],[6,'ju88',2,'row'],[9,'stuka',6,'row'],[12,'ju52',1,'middle'],
    [13,'bf109',14,'snake'],[17,'stuka',7,'random'],[21,'ju88',3,'row'],[25,'fw190',10,'right'],[26,'fw190',10,'left'],
    [30,'ju52',2,'row'],[32,'bf109',7,'vee'],[34,'stuka',7,'vee'],[38,'ju88',3,'row'],[41,'stuka',8,'random']] }
];

let H = 720;                                    // game world height, set to fit the screen

/* ---------- 2. SOUND: made live with the Web Audio API ---------- */
let AC = null, master, noiseBuf, soundOn = true, engine = null, lastSiren = 0;
function startAudio() {
  try {
    if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.connect(AC.destination); master.gain.value = soundOn ? .5 : 0;
      noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    AC.resume()?.catch(() => {});
  } catch (e) { AC = null; }
}
function tone(type, f1, f2, len, vol, when = 0) {
  if (!AC || !soundOn) return; const t = Math.max(AC.currentTime, when || 0), o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len);
  o.connect(g).connect(master); o.start(t); o.stop(t + len);
}
function noise(len, freq, vol, when = 0) {
  if (!AC || !soundOn) return; const t = Math.max(AC.currentTime, when || 0), s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(60, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + len);
}
const SFX = {
  shot: () => { noise(.07, 2600, .16); tone('square', 150, 50, .05, .05); },
  hit: () => noise(.04, 5200, .09),
  pop: () => { noise(.55, 1500, .5); tone('sine', 120, 34, .4, .35); },
  boom: () => { noise(1.9, 1100, .9); noise(.3, 4000, .3); tone('sine', 90, 24, 1.4, .7); },
  power: () => { noise(.05, 3000, .12); [392, 523].forEach((f, i) => tone('triangle', f, f, .16, .18, AC ? AC.currentTime + i * .1 : 0)); },
  hurt: () => { noise(.9, 900, .8); tone('sawtooth', 200, 40, .7, .18); },
  warn: () => { tone('sawtooth', 260, 430, .9, .05); tone('sawtooth', 430, 260, .9, .05, AC ? AC.currentTime + .9 : 0); },   // air-raid siren
  dive: () => { if (!AC || AC.currentTime - lastSiren < .5) return; lastSiren = AC.currentTime; tone('sawtooth', 330, 780, 1.3, .035); tone('sawtooth', 336, 795, 1.3, .03); }   // Stuka siren
};
// The Spitfire's engine: low notes through a filter, throbbing like propeller blades
function engineSound() {
  if (!AC) return;
  if (!engine) {
    const out = AC.createGain(), low = AC.createBiquadFilter(), throb = AC.createGain(), lfo = AC.createOscillator(), depth = AC.createGain(); out.gain.value = 0; low.type = 'lowpass'; low.frequency.value = 330;
    const osc = [58, 87.5, 117].map((f, i) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sawtooth'; o.frequency.value = f; g.gain.value = [.5, .3, .22][i]; o.connect(g).connect(throb); o.start(); return [o, f]; });
    lfo.frequency.value = 29; depth.gain.value = .35; lfo.connect(depth).connect(throb.gain); lfo.start(); throb.connect(low).connect(out).connect(master); engine = { out, osc };
  }
  const on = G.mode === 'play' && P.out <= 0, rev = 1 - P.vy / 290 * .09 + Math.abs(P.vx) / 290 * .03;
  engine.out.gain.setTargetAtTime(on ? .13 : 0, AC.currentTime, .15);
  for (const [o, f] of engine.osc) o.frequency.setTargetAtTime(f * rev, AC.currentTime, .12);
}

/* ---------- 3. INPUT ---------- */
const $ = id => document.getElementById(id), cv = $('game'), ctx = cv.getContext('2d', { alpha: false });
const keys = {}, drag = { on: false, dx: 0, dy: 0, x: 0, y: 0 };
const GAMEKEYS = /^(Arrow|Space|Key[WASDBXPM]|Shift|Escape)/;
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (G.mode === 'play' && GAMEKEYS.test(e.code)) e.preventDefault();
  if (e.repeat) return; keys[e.code] = true;
  if (e.code === 'KeyM') toggleSound();
  if (e.code === 'KeyP' || e.code === 'Escape') G.mode === 'play' ? pause() : G.mode === 'pause' && resume();
  if (G.mode === 'play' && (e.code === 'KeyB' || e.code === 'KeyX')) useBomb();
});
addEventListener('keyup', e => { keys[e.code] = false; });
cv.addEventListener('pointerdown', e => { drag.on = true; drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
cv.addEventListener('pointermove', e => { if (!drag.on || e.pointerId !== drag.id) return; const k = W / cv.clientWidth * 1.15; drag.dx += (e.clientX - drag.x) * k; drag.dy += (e.clientY - drag.y) * k; drag.x = e.clientX; drag.y = e.clientY; });
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, e => { if (e.pointerId === drag.id) drag.on = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (G.mode === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play') pause(); });

/* ---------- 4. GAME ---------- */
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('bugsq-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('bugsq-' + k, JSON.stringify(v)); } catch (e) {} } };
let best = store.get('best', 0);
const G = { mode: 'menu', stage: 0, loop: 0, score: 0, t: 0, scroll: 0, shots: [], bullets: [], foes: [], drops: [], bits: [], texts: [], rings: [], queue: [], wrecks: [], ships: [], clouds: [], boss: null, shake: 0, banner: null, chain: 0, chainT: 0 };
const P = { x: W / 2, y: 600, lives: 3, power: 1, bombs: 2, shield: 0, safe: 0, cool: 0, vx: 0, vy: 0, tilt: 0, out: 0 };
const D = () => { const d = DIFFICULTY[G.diff || 'normal'], k = 1 + G.loop * .25; return { bullet: d.bullet * (1 + G.loop * .12), rate: d.rate * k, hp: d.hp * k }; };
const mult = () => Math.min(8, 1 + Math.floor(G.chain / 8));

function newGame() {
  G.diff = document.querySelector('[name=d]:checked').value; Object.assign(G, { score: 0, loop: 0, chain: 0 });
  Object.assign(P, { x: W / 2, y: H - 110, lives: DIFFICULTY[G.diff].lives, power: 1, bombs: PLAYER.bombs, shield: 0, safe: 2, out: 0 });
  startStage(0);
}
function startStage(n) {
  Object.assign(G, { stage: n, t: 0, boss: null, bossDone: 0, shots: [], bullets: [], foes: [], drops: [], bits: [], texts: [], rings: [], wrecks: [], queue: [] });
  const s = STAGES[n]; setScene(s.theme); banner(s.name, 'Stage ' + (n + 1 + G.loop * STAGES.length));
  for (const [t, kind, count, form] of s.waves) for (let i = 0; i < count; i++) {
    const u = count > 1 ? i / (count - 1) : .5; let x = W / 2, d = 0;
    if (form === 'row') x = count > 1 ? 60 + u * (W - 120) : W / 2;
    if (form === 'vee') { x = 70 + u * (W - 140); d = Math.abs(u - .5) * 1.6; }
    if (form === 'left') { x = 90; d = i * .38; } if (form === 'right') { x = W - 90; d = i * .38; }
    if (form === 'middle') d = i * .5; if (form === 'snake') { x = W / 2 + Math.sin(i * .8) * 160; d = i * .32; }
    if (form === 'random') { x = rnd(50, W - 50); d = i * .45; }
    G.queue.push({ t: t + d, kind, x, side: form === 'right' ? -1 : form === 'left' ? 1 : i % 2 ? -1 : 1 });
  }
  G.queue.sort((a, b) => a.t - b.t);
}
function setScene(theme) {
  G.scene = prepare(theme); G.clouds = []; G.ships = theme === 'storm' ? [{ x: 120, y: 200 }, { x: 360, y: 620 }] : [];
  for (let i = 0; i < 4; i++) G.clouds.push({ x: rnd(0, W), y: i * 330 - 200, k: i % 3, z: rnd(.8, 1.5) });
}
// builds the landscapes for later stages a little at a time, so there is no wait
function prepareNext() { const s = STAGES.find(s => !SCENE[s.theme]?.ready); if (s) prepare(s.theme, G.mode === 'play' ? 4 : 10); }
function banner(big, small, len = 2.6) { G.banner = { big, small, t: 0, len }; }
function spawn(kind, x, side = 1, y = -50) {
  const b = ENEMIES[kind], hp = Math.ceil(b.hp * D().hp), e = { kind, x, y, x0: x, side, t: 0, hp, max: hp, r: b.r, flash: 0, rot: 0, gun: rnd(.7, 2.2) };
  if (kind === 'fw190') { e.x = side > 0 ? -40 : W + 40; e.y = 90; } G.foes.push(e); return e;
}
function shoot(x, y, a, sp, r = 7) { if (G.bullets.length < 420) G.bullets.push({ x, y, vx: Math.cos(a) * sp * D().bullet, vy: Math.sin(a) * sp * D().bullet, r }); }
const aim = e => Math.atan2(P.y - e.y, P.x - e.x);
function fan(e, n, spread, sp, a = aim(e)) { for (let i = 0; i < n; i++) shoot(e.x, e.y + e.r * .5, a + (n > 1 ? (i / (n - 1) - .5) * spread : 0), sp); }
function ringShot(e, n, sp, off = 0) { for (let i = 0; i < n; i++) shoot(e.x, e.y, i / n * TAU + off, sp); }

function moveFoe(e, dt) {
  e.t += dt; e.flash = Math.max(0, e.flash - dt); const t = e.t;
  if (e.kind === 'bf109') { e.y += 105 * dt; e.x = e.x0 + Math.sin(t * 1.8) * 34; e.rot = Math.cos(t * 1.8) * -.2; }
  else if (e.kind === 'ju52') { e.y += 70 * dt; e.x = e.x0 + Math.sin(t * 1.3) * 90; }
  else if (e.kind === 'stuka') {
    if (t < 1.5) e.y += (150 + (e.x0 % 60) - e.y) * 2.4 * dt;
    else if (!e.dive) { e.dive = aim(e); e.v = 60; SFX.dive(); }
    else { e.v = Math.min(400, e.v + 420 * dt); e.x += Math.cos(e.dive) * e.v * dt; e.y += Math.sin(e.dive) * e.v * dt; e.rot = e.dive - Math.PI / 2; }
  } else if (e.kind === 'fw190') { e.x += e.side * 175 * dt; e.y = 90 + t * 62 + Math.sin(t * 2.6) * 55; e.rot = -e.side * 1.1; }
  else if (e.kind === 'ju88') { if (t < 9) e.y += (130 + Math.sin(t) * 24 - e.y) * 1.6 * dt; else e.y += 130 * dt; e.x = e.x0 + Math.sin(t * .9) * 40; }
  if (e.hp < e.max * .5 && e.max > 6 && Math.random() < .3) puff('smoke', e.x + 18, e.y, 0, -90, 7, 26, 1);
  if (e.y > 30 && e.y < H * .65 && (e.gun -= dt * D().rate) < 0) {
    if (e.kind === 'ju88') { fan(e, 5, 1.1, 165); e.gun = 1.7; }
    else if (e.kind === 'bf109') { if (Math.random() < .4) fan(e, 1, 0, 150); e.gun = 2.4; }
    else if (e.kind === 'fw190') { if (Math.random() < .5) fan(e, 1, 0, 170); e.gun = 2; }
    else if (e.kind === 'stuka') e.gun = 9; else { ringShot(e, 8, 110); e.gun = 2.6; }
  }
  return e.y < H + 70 && e.x > -90 && e.x < W + 90 && e.y > -140;
}
function moveBoss(b, dt) {
  b.t += dt; b.flash = Math.max(0, b.flash - dt);
  if (b.dying) { b.dying -= dt; b.y += 14 * dt; if (Math.random() < .3) burst(b.x + rnd(-70, 70), b.y + rnd(-60, 60), 1); if (b.dying <= 0) finishBoss(b); return; }
  if (b.t < 2.2) { b.y += (165 - b.y) * 2 * dt; return; }
  const u = b.t - 2.2; b.x = W / 2 + Math.sin(u * .7) * 90; b.y = 165 + Math.sin(u * 1.3) * 22; b.rot = Math.cos(u * .7) * -.07;
  const ph = b.hp > b.max * .66 ? 0 : b.hp > b.max * .33 ? 1 : 2, r = D().rate, k = b.kind;
  if (ph !== b.ph) { b.ph = ph; if (ph) { clearBullets(); G.shake = .35; noise(.5, 900, .4); if (ph === 1) drop(b.x, b.y, 'power'); } b.a = b.c = 0; }
  if (ph && Math.random() < .3 * ph) { const x = b.x + (ph > 1 && Math.random() < .5 ? -1 : 1) * 46; puff('smoke', x, b.y - 6, rnd(-10, 10), -120, 9, 40, 1.3); if (Math.random() < .4) puff('fire', x, b.y - 2, 0, -90, 9, 15, .3); }
  b.a -= dt * r; b.c -= dt * r;
  const every = (key, s) => { if (b[key] > 0) return false; b[key] = s; return true; };
  if (k === 'he111') {
    if (ph === 0) { if (every('a', 1.3)) fan(b, 5, 1, 185); }
    else if (ph === 1) { if (every('a', 1.7)) ringShot(b, 16, 130, b.t); if (every('c', 1.1)) fan(b, 3, .4, 220); }
    else if (every('a', .16)) { shoot(b.x, b.y, b.t * 2.2, 150); shoot(b.x, b.y, b.t * 2.2 + Math.PI, 150); }
  } else if (k === 'gigant') {
    if (ph === 0) { if (every('a', .17)) shoot(b.x, b.y, Math.PI / 2 + Math.sin(b.t * 1.7) * 1.2, 190); }
    else if (ph === 1) { if (every('a', 2.8)) { spawn('stuka', 80, 1); spawn('stuka', W - 80, -1); } if (every('c', 1.3)) fan(b, 6, 1.3, 180); }
    else { if (every('a', .85)) ringShot(b, 18, 145, (b.n = (b.n || 0) + 1) % 2 * TAU / 36); if (every('c', 1.8)) fan(b, 3, .3, 240); }
  } else {
    if (ph === 0) { if (every('a', 1.35)) { const gap = rnd(70, W - 70); for (let x = 16; x < W; x += 34) if (Math.abs(x - gap) > 58) G.bullets.push({ x, y: -8, vx: 0, vy: 135 * D().bullet, r: 7 }); } if (every('c', 2.2)) fan(b, 3, .5, 190); }
    else if (ph === 1) { if (every('a', .2)) { shoot(b.x - 60, b.y, b.t * 1.8, 140); shoot(b.x + 60, b.y, Math.PI - b.t * 1.8, 140); } }
    else { if (every('a', 1.2)) ringShot(b, 20, 135, b.t); if (every('c', .5)) fan(b, 2, .24, 230); }
  }
}
function finishBoss(b) {
  for (let i = 0; i < 5; i++) burst(b.x + rnd(-70, 70), b.y + rnd(-40, 40), 2);
  G.wrecks.push({ kind: b.kind, x: b.x, y: b.y, rot: b.rot, spin: .5, vx: 20, vy: 60, t: 0, len: 3 });
  SFX.boom(); G.shake = .6; G.boss = null; G.bossDone = 4; const pts = 10000 * (G.stage + 1); G.score += pts; banner('Stage clear', '+' + pts.toLocaleString('en-GB'), 3.4);
  drop(b.x, b.y, 'bomb'); drop(b.x + 40, b.y, 'shield');
}
function clearBullets() { for (const b of G.bullets) { puff('steam', b.x, b.y, 0, -20, 5, 14, .4); G.score += 10; } G.bullets = []; }
// one puff of 'smoke', 'steam' or 'fire' that grows from size s to size g; or a 'spark'
function puff(kind, x, y, vx, vy, s, g, len, wait = 0) {
  if (G.bits.length < 320) G.bits.push({ kind, x, y, vx, vy, s, g, len, t: -wait, a: rnd(0, TAU), w: rnd(-1.2, 1.2), n: Math.floor(rnd(0, 4)) });
}
function burst(x, y, k = 1) {                   // an explosion: flash, fire, smoke, sparks
  puff('flash', x, y, 0, 0, 50 * k, 90 * k, .16);
  for (let i = 0; i < 6; i++) { const a = rnd(0, TAU), v = rnd(10, 60) * k; puff('smoke', x, y, Math.cos(a) * v, Math.sin(a) * v - 30, 12 * k, rnd(32, 52) * k, rnd(.8, 1.5), rnd(.05, .2)); }
  for (let i = 0; i < 7; i++) { const a = rnd(0, TAU), v = rnd(10, 90) * k; puff('fire', x, y, Math.cos(a) * v, Math.sin(a) * v, 9 * k, rnd(18, 32) * k, rnd(.25, .55), rnd(0, .08)); }
  for (let i = 0; i < 9 * k; i++) { const a = rnd(0, TAU), v = rnd(120, 330) * k; puff('spark', x, y, Math.cos(a) * v, Math.sin(a) * v, 0, 0, rnd(.2, .55)); }
}
function drop(x, y, kind) { G.drops.push({ x: clamp(x, 30, W - 30), y, kind, t: 0 }); }
function hurtFoe(e, dmg) {
  e.hp -= dmg; e.flash = .07; if (e.hp > 0) { SFX.hit(); return; } e.dead = true; G.chain++; G.chainT = 2.6;
  const pts = ENEMIES[e.kind].points * mult(); G.score += pts; G.texts.push({ x: e.x, y: e.y, s: String(pts), t: 0 });
  const big = e.max > 6; burst(e.x, e.y, big ? 1.4 : .8); SFX.pop();
  G.wrecks.push({ kind: e.kind, x: e.x, y: e.y, rot: e.rot, spin: rnd(1, 3) * (Math.random() < .5 ? -1 : 1) * (big ? .4 : 1), vx: rnd(-40, 40), vy: rnd(60, 130), t: 0, len: big ? 2 : 1.5 });
  if (e.kind === 'ju52') drop(e.x, e.y, P.power < PLAYER.maxPower ? 'power' : Math.random() < .5 ? 'shield' : 'bomb');
  else if (e.kind === 'ju88' && Math.random() < .5) drop(e.x, e.y, ['power', 'shield', 'bomb'][Math.floor(rnd(0, 3))]);
}
function useBomb() {
  if (P.bombs < 1 || P.out > 0) return; P.bombs--; P.safe = Math.max(P.safe, 1.2); clearBullets(); SFX.boom(); G.shake = .4;
  G.rings.push({ x: P.x, y: P.y, t: 0, len: .7, r: 620 });
  for (const e of G.foes) if (e.y > -20) { hurtFoe(e, 14); } G.foes = G.foes.filter(e => !e.dead); if (G.boss && !G.boss.dying) hurtBoss(G.boss, 45);
}
function hurtBoss(b, dmg) { if (b.dying || b.t < 2) return; b.hp -= dmg; b.flash = .05; G.score += 10 * dmg; if (b.hp <= 0) { b.hp = 0; b.dying = 2; clearBullets(); for (const e of G.foes) burst(e.x, e.y, .8); G.foes = []; } }
function hitPlayer() {
  if (P.safe > 0 || P.out > 0) return; if (P.shield) { P.shield = 0; P.safe = 1; clearBullets(); SFX.hurt(); G.texts.push({ x: P.x, y: P.y - 30, s: 'Shield lost', t: 0 }); return; }
  P.lives--; SFX.hurt(); G.shake = .4; burst(P.x, P.y, 1.4); G.wrecks.push({ kind: 'spitfire', x: P.x, y: P.y, rot: 0, spin: 2, vx: 20, vy: 10, t: 0, len: 1.6 }); G.chain = 0; P.power = Math.max(1, P.power - 1); P.out = P.lives > 0 ? .9 : 1.8; clearBullets();
}
const pickNames = { power: 'Power up', shield: 'Shield', bomb: 'Extra bomb' };

function step(dt) {
  G.t += dt; G.scroll = (G.scroll + 62 * dt) % LAND_H;
  for (const m of G.ships) { m.y += 54 * dt; if (m.y > H + 140) { m.y = rnd(-700, -160); m.x = rnd(50, W - 50); } }
  for (const m of G.clouds) { m.y += 118 * dt * (.7 + m.z * .3); if (m.y > H + 220) { m.y = rnd(-420, -220); m.x = rnd(-20, W + 20); m.k = Math.floor(rnd(0, 3)); m.z = rnd(.8, 1.5); } }
  // shot-down aircraft spin towards the ground, trailing smoke
  G.wrecks = G.wrecks.filter(w => {
    w.t += dt; w.x += w.vx * dt; w.y += w.vy * dt; w.rot += w.spin * dt; const u = w.t / w.len, z = SPR[w.kind].size * (1 - u * .6);
    if (Math.random() < .55) puff('smoke', w.x + rnd(-.1, .1) * z, w.y, rnd(-8, 8), -20, z * .09, z * .34, 1.2); if (Math.random() < .4) puff('fire', w.x + rnd(-.1, .1) * z, w.y, 0, 0, z * .08, z * .16, .3);
    if (u >= 1) { puff(G.scene.name === 'desert' ? 'smoke' : 'steam', w.x, w.y, 0, 62, 6, z * .8, 1); return false; } return true;
  });
  G.shake = Math.max(0, G.shake - dt); if (G.banner && (G.banner.t += dt) > G.banner.len) G.banner = null;
  for (const [list, f] of [['bits', p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy *= .96; }], ['rings', () => {}], ['texts', p => { p.y -= 34 * dt; }]]) G[list] = G[list].filter(p => (f(p), (p.t += dt) < (p.len || .8)));
  if (G.mode !== 'play') return;
  if ((G.chainT -= dt) < 0) G.chain = 0;

  // player
  if (P.out > 0) { if ((P.out -= dt) <= 0) { if (P.lives < 1) return gameOver(); P.x = W / 2; P.y = H - 110; P.safe = 2.5; } }
  else {
    const ix = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), iy = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
    const sp = (keys.ShiftLeft || keys.ShiftRight ? PLAYER.slow : PLAYER.speed) * dt * (ix && iy ? .707 : 1), px = P.x;
    P.vx += (ix * sp / dt - P.vx) * PLAYER.response; P.vy += (iy * sp / dt - P.vy) * PLAYER.response;
    P.x = clamp(P.x + P.vx * dt + drag.dx, 22, W - 22); P.y = clamp(P.y + P.vy * dt + drag.dy, 60, H - 34);
    P.tilt += (clamp((P.x - px) / dt / 300, -1, 1) - P.tilt) * .2; P.safe -= dt; P.cool -= dt;
    if (P.cool <= 0 && !G.bossDone && ($('auto').checked || keys.Space)) {
      P.cool = PLAYER.fireEvery; SFX.shot(); const s = (dx, a) => G.shots.push({ x: P.x + dx, y: P.y - 18, vx: Math.sin(a) * 760, vy: -Math.cos(a) * 760, a });
      if (P.power === 1) { s(-10, .012); s(10, -.012); } else if (P.power === 2) { s(-12, -.03); s(0, 0); s(12, .03); }
      else { s(-10, 0); s(10, 0); s(-14, -.12); s(14, .12); if (P.power > 3) { s(-20, -.26); s(20, .26); } }
    }
  }
  drag.dx = drag.dy = 0;

  // waves, then the boss
  while (G.queue.length && G.queue[0].t <= G.t) { const q = G.queue.shift(); spawn(q.kind, q.x, q.side); }
  const S = STAGES[G.stage];
  if (!G.queue.length && !G.boss && !G.bossDone && !G.foes.length) { const hp = Math.round(S.bossHp * D().hp); G.boss = { kind: S.boss, x: W / 2, y: -140, t: 0, hp, max: hp, r: 58, rx: 104, ry: 56, flash: 0, rot: 0, a: 0, c: 0, ph: 0 }; banner(S.bossName, 'Warning', 2.2); SFX.warn(); }
  if (G.boss) moveBoss(G.boss, dt);
  if (G.bossDone && (G.bossDone -= dt) <= 0) { G.bossDone = 0; if (G.stage + 1 < STAGES.length) startStage(G.stage + 1); else return victory(); return; }

  // movement and collisions
  G.foes = G.foes.filter(e => moveFoe(e, dt)); const inBoss = (a, pad) => ((a.x - G.boss.x) / (G.boss.rx + pad)) ** 2 + ((a.y - G.boss.y) / (G.boss.ry + pad)) ** 2 < 1;
  const near = (a, b, r) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;
  G.shots = G.shots.filter(s => {
    s.x += s.vx * dt; s.y += s.vy * dt; if (s.y < -20 || s.x < -20 || s.x > W + 20) return false;
    if (G.boss && !G.boss.dying && inBoss(s, 6)) { hurtBoss(G.boss, 1); return false; }
    for (const e of G.foes) if (!e.dead && near(s, e, e.r + 7)) { hurtFoe(e, 1); return false; } return true;
  });
  G.foes = G.foes.filter(e => !e.dead);
  G.bullets = G.bullets.filter(b => { b.x += b.vx * dt; b.y += b.vy * dt; return b.x > -20 && b.x < W + 20 && b.y > -30 && b.y < H + 20; });
  if (P.out <= 0) {
    if (G.bullets.some(b => near(b, P, b.r + 3))) hitPlayer(); if (G.boss && !G.boss.dying && inBoss(P, -4)) hitPlayer();
    for (const e of G.foes) if (near(P, e, e.r + 6)) { hitPlayer(); break; }
    G.drops = G.drops.filter(d => { d.t += dt; d.y += 85 * dt; if (near(d, P, 90)) { d.x += (P.x - d.x) * 5 * dt; d.y += (P.y - d.y) * 5 * dt; }
      if (near(d, P, 34)) { if (d.kind === 'power') P.power = Math.min(PLAYER.maxPower, P.power + 1); if (d.kind === 'shield') P.shield = 1; if (d.kind === 'bomb') P.bombs = Math.min(5, P.bombs + 1); G.score += 250; SFX.power(); G.texts.push({ x: P.x, y: P.y - 34, s: pickNames[d.kind], t: 0 }); return false; }
      return d.y < H + 30; });
  }
}

/* ---------- 5. RENDER ---------- */
const font = s => `600 ${s}px Oswald,"Arial Narrow",Impact,sans-serif`;
function text(s, x, y, size, col, align = 'left') { ctx.font = font(size); ctx.textAlign = align; ctx.lineJoin = 'round'; ctx.lineWidth = size / 6; ctx.strokeStyle = '#14170fc0'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); }
function pickup(c, kind, x, y, t = 0) {          // a supply canister under a parachute
  const col = { power: '#a5392b', shield: '#2f5d8c', bomb: '#56683a' }[kind]; c.save(); c.translate(x, y); c.rotate(Math.sin(t * 1.6) * .12);
  oval(c, 9, 15, 21, 21, '#05090c40'); for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#d9d3bf' : '#f2ecd9'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 22, i / 10 * TAU, (i + 1) / 10 * TAU + .02); c.fill(); }
  const g = c.createRadialGradient(-8, -9, 2, 0, 0, 23); g.addColorStop(0, '#ffffff70'); g.addColorStop(.55, '#00000000'); g.addColorStop(1, '#00000078'); oval(c, 0, 0, 22, 22, g); oval(c, 0, 0, 13, 13, '#f2ecd9'); oval(c, 0, 0, 11.500, 11.500, col);
  c.scale(.8, .8); if (kind === 'power') shape(c, '#fff', 'M0-10L9 0H4V9H-4V0H-9Z'); if (kind === 'shield') shape(c, '#fff', 'M0-10L8-7V1Q7 7 0 10Q-7 7-8 1V-7Z'); if (kind === 'bomb') shape(c, '#fff', 'M0 10C-6 6-5-3-2-5V-7H-4V-10H4V-7H2V-5C5-3 6 6 0 10Z'); c.restore();
}
function drawBits(c) {
  for (const p of G.bits) {
    if (p.t < 0) continue; const u = p.t / p.len, s = p.s + (p.g - p.s) * Math.sqrt(u);
    if (p.kind === 'spark') { c.globalAlpha = 1 - u; c.strokeStyle = u < .4 ? '#fff0b8' : '#ff9a3c'; c.lineWidth = 1.800; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .035, p.y - p.vy * .035); c.stroke(); continue; }
    c.globalAlpha = p.kind === 'flash' ? 1 - u : p.kind === 'fire' ? 1 - u * u : .72 * (1 - u) * Math.min(1, u * 8 + .3);
    c.save(); c.translate(p.x, p.y); c.rotate(p.a + p.w * p.t); c.drawImage(p.kind === 'flash' ? FX.flash : FX[p.kind][p.n], -s, -s, s * 2, s * 2); c.restore();
  }
  c.globalAlpha = 1;
}
function render(now) {
  const c = ctx, sc = G.scene; c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); c.save();
  if (G.shake > 0 && !calm.matches) c.translate(rnd(-9, 9) * G.shake, rnd(-9, 9) * G.shake);
  for (let y = G.scroll - LAND_H; y < H; y += LAND_H) if (y + LAND_H > -10) c.drawImage(sc.land, -10, y, W + 20, LAND_H + 1);
  for (const m of G.ships) drawShip(c, m.x, m.y);
  for (const pass of ['shadow', 'img']) for (const m of G.clouds) { const w = 340 * m.z, h = 250 * m.z, up = pass === 'img'; c.globalAlpha = up ? 1 : .3; c.drawImage(sc.clouds[m.k][pass], m.x - w / 2 + (up ? 0 : 60), m.y - h / 2 + (up ? 0 : 90), w, h); }
  c.globalAlpha = 1;
  for (const w of G.wrecks) { const u = w.t / w.len, z = 1 - u * .6; c.save(); c.translate(w.x, w.y); c.scale(z, z); drawSprite(c, w.kind, 0, 0, w.rot); c.restore(); c.globalAlpha = 1; }
  // shadows
  c.globalAlpha = .34; for (const e of G.foes) drawSprite(c, e.kind, e.x + 24, e.y + 38, e.rot, 'Dark');
  if (G.boss) drawSprite(c, G.boss.kind, G.boss.x + 34, G.boss.y + 54, G.boss.rot, 'Dark');
  const show = G.mode !== 'menu' && P.out <= 0; if (show) drawSprite(c, 'spitfire', P.x + 24, P.y + 38, P.tilt * .15, 'Dark'); c.globalAlpha = 1;
  if (G.mode === 'menu') poster(c, now);
  for (const d of G.drops) pickup(c, d.kind, d.x, d.y, d.t);
  for (const e of G.foes) { drawSprite(c, e.kind, e.x, e.y, e.rot); if (e.flash > 0) { c.globalAlpha = .45; drawSprite(c, e.kind, e.x, e.y, e.rot, 'White'); c.globalAlpha = 1; } }
  if (G.boss) { const b = G.boss; drawSprite(c, b.kind, b.x, b.y, b.rot); if (b.flash > 0) { c.globalAlpha = .1; drawSprite(c, b.kind, b.x, b.y, b.rot, 'White'); c.globalAlpha = 1; } }
  for (const s of G.shots) { c.save(); c.translate(s.x, s.y); c.rotate(s.a); c.drawImage(FX.tracer, -4.500, -12, 9, 40); c.restore(); }
  if (show && (P.safe <= 0 || calm.matches || Math.floor(now / 90) % 2)) {
    c.save(); c.translate(P.x, P.y); c.rotate(P.tilt * .15); c.scale(1 - Math.abs(P.tilt) * .3, 1); 
    c.globalAlpha = .85; drawSprite(c, 'spitfire', 0, 0, 0, 'Halo'); c.globalAlpha = 1;   // faint glow so you never lose your plane
    drawSprite(c, 'spitfire', 0, 0, 0);
    if (P.cool > PLAYER.fireEvery * .5 && G.mode === 'play') for (const x of [-10, 10]) c.drawImage(FX.flash, x - 9, -30, 18, 22);   // muzzle flash
    c.restore();
    if (P.shield) { c.globalAlpha = .75; c.strokeStyle = '#d8f2ff'; c.lineWidth = 2; c.beginPath(); c.arc(P.x, P.y, 46, 0, TAU); c.stroke(); c.globalAlpha = 1; }
    oval(c, P.x, P.y, 4.4, 4.4, '#14170f'); oval(c, P.x, P.y, 3, 3, '#fff');
  }
  drawBits(c);
  for (const r of G.rings) { const u = r.t / r.len; c.globalAlpha = .5 * (1 - u); c.strokeStyle = '#ece4cf'; c.lineWidth = 26 * (1 - u) + 1; c.beginPath(); c.arc(r.x, r.y, r.r * u, 0, TAU); c.stroke(); } c.globalAlpha = 1;
  for (const b of G.bullets) { c.save(); c.translate(b.x, b.y); c.rotate(Math.atan2(b.vy, b.vx) - Math.PI / 2); c.drawImage(FX.shell, -12, -30, 24, 60); c.restore(); }
  if (G.scene.name === 'storm' && !calm.matches) { let p = ''; for (let i = 0; i < 40; i++) { const x = (i * 97 + now * .12) % (W + 40), y = (i * 53 + now * .9) % (H + 40) - 20; p += `M${x.toFixed()} ${y.toFixed()}l3 22`; } line(c, '#d5e4ea38', 1, p); }
  for (const t of G.texts) { c.globalAlpha = 1 - Math.max(0, t.t - .4) / .4; text(t.s, t.x, t.y, 17, '#ece4cf', 'center'); } c.globalAlpha = 1; c.restore();
  if (G.mode === 'menu') return;
  // HUD
  text(G.score.toLocaleString('en-GB'), 14, 36, 30, '#ece4cf'); if (mult() > 1) text('x' + mult(), 14, 64, 24, '#d8b65a');
  if (P.lives > 6) { text('x' + P.lives, W - 14, 34, 22, '#ece4cf', 'right'); drawSprite(c, 'spitfire', W - 70, 26, 0); }
  else for (let i = 0; i < P.lives; i++) { const x = W - 46 - i * 38; c.drawImage(SPR.spitfire.Halo, x - 3, 7, 42, 42); c.drawImage(SPR.spitfire.Halo, x - 3, 7, 42, 42); c.drawImage(SPR.spitfire.img, x, 10, 36, 36); }
  for (let i = 0; i < P.bombs; i++) { oval(c, 24 + i * 26, H - 22, 10, 10, '#14170f'); oval(c, 24 + i * 26, H - 23, 8, 8, '#a5392b'); line(c, '#ece4cf', 3, `M${28 + i * 26} ${H - 31}l4-5`); }
  if (G.boss) { const b = G.boss, x = 90, w = W - 180; c.fillStyle = '#14170f'; c.beginPath(); c.roundRect(x - 4, 48, w + 8, 18, 9); c.fill(); if (b.hp > 0) { c.fillStyle = '#d8b65a'; c.beginPath(); c.roundRect(x, 52, Math.max(10, w * b.hp / b.max), 10, 5); c.fill(); } c.fillStyle = '#14170f'; c.fillRect(x + w * .33, 52, 2, 10); c.fillRect(x + w * .66, 52, 2, 10); }
  if (G.banner) { const b = G.banner, u = Math.min(1, b.t * 5, (b.len - b.t) * 5); c.globalAlpha = Math.max(0, u); text(b.small, W / 2, H * .42, 24, '#d8b65a', 'center'); text(b.big, W / 2, H * .42 + 50, 50, '#ece4cf', 'center'); c.globalAlpha = 1; }
}
function poster(c, now) {                    // title screen picture
  const s = calm.matches ? 0 : now / 1000, y = H * .14, py = H * .42, put = (k, x, yy, z, r) => { for (const m of ['Dark', '']) { c.save(); c.globalAlpha = m ? .25 : 1; c.translate(x + (m ? 20 : 0), yy + (m ? 32 : 0)); c.scale(z, z); drawSprite(c, k, 0, 0, r, m); c.restore(); } };
  put('condor', 250 + Math.sin(s * .8) * 8, y - 34 + Math.sin(s) * 8, 1.1, .08); put('stuka', 72, y + 110 + Math.sin(s * 2) * 8, 1.35, -.3); put('bf109', 418, y + 150 + Math.sin(s * 1.6) * 8, 1.35, .3);
  for (let i = 0; i < 2; i++) { const yy = py - 66 - i * 48; for (const x of [222, 256]) c.drawImage(FX.tracer, x - 6, yy - 14, 12, 50); }
  put('spitfire', 239 + Math.sin(s * 1.3) * 6, py, 1.6, Math.sin(s * 1.3) * .06);
}

/* ---------- 6. MENUS AND MAIN LOOP ---------- */
let action = newGame;
function menu(o) {
  $('menu').hidden = false; $('menu').className = o.title === 'Spitfire squadron' ? '' : 'mid'; $('mTitle').textContent = o.title; $('mText').textContent = o.text || ''; $('mText').hidden = !o.text;
  $('mBig').hidden = o.big == null; $('mBig').textContent = o.big ?? ''; $('mDiff').hidden = !o.diff; $('mGo').textContent = o.go; $('mAlt').hidden = !o.alt; $('mBest').textContent = best ? 'Best score ' + best.toLocaleString('en-GB') : '';
  action = o.action; $('tools').hidden = $('bomb').hidden = true; $('mGo').focus({ preventScroll: true });
}
function play() { G.mode = 'play'; $('menu').hidden = true; $('tools').hidden = $('bomb').hidden = false; drag.dx = drag.dy = 0; cv.focus({ preventScroll: true }); }
function home() { G.mode = 'menu'; G.score = 0; for (const k of ['shots', 'bullets', 'foes', 'drops', 'bits', 'texts', 'rings', 'wrecks', 'queue']) G[k] = []; G.boss = G.banner = null; setScene('malta'); menu({ title: 'Spitfire squadron', text: 'Enemy aircraft over Malta. Scramble!', go: 'Take off', diff: 1, action: () => { newGame(); play(); } }); }
function pause() { G.mode = 'pause'; menu({ title: 'Paused', text: 'Move: arrows, WASD or drag. Bomb: B. Slow: Shift. Pause: P. Sound: M.', go: 'Keep flying', alt: 1, action: resume }); }
function resume() { play(); }
function saveBest() { const isNew = G.score > best; if (isNew) { best = G.score; store.set('best', best); } return isNew; }
function gameOver() { G.mode = 'over'; const n = saveBest(); menu({ title: 'Shot down', big: G.score.toLocaleString('en-GB'), text: n ? 'That is a new best score.' : 'You reached stage ' + (G.stage + 1) + ', ' + STAGES[G.stage].name + '.', go: 'Fly again', alt: 1, diff: 1, action: () => { newGame(); play(); } }); }
function victory() { G.mode = 'won'; saveBest(); menu({ title: 'Sky cleared', big: G.score.toLocaleString('en-GB'), text: 'All three bosses are down. Carry on with your score and face tougher aircraft?', go: 'Carry on', alt: 1, action: () => { G.loop++; startStage(0); P.safe = 2; play(); } }); }
function toggleSound(v = !soundOn) { soundOn = v; if (master) master.gain.value = v ? .5 : 0; store.set('sound', v); $('bSound').setAttribute('aria-pressed', v); $('waves').toggleAttribute('hidden', !v); $('waves').style.display = v ? '' : 'none'; $('cross').style.display = v ? 'none' : 'block'; }
$('mGo').onclick = () => { startAudio(); action(); }; $('mAlt').onclick = home; $('bPause').onclick = pause; $('bSound').onclick = () => { toggleSound(); cv.focus(); }; $('bomb').onclick = useBomb;
$('auto').onchange = e => store.set('auto', e.target.checked); $('mDiff').onchange = e => store.set('diff', e.target.value);

function resize() {
  const cab = $('cab'), w = cab.clientWidth, h = cab.clientHeight; if (!w || !h) return; H = Math.round(clamp(W * h / w, 620, 1040)); const k = Math.min(w / W, h / H), dpr = Math.min(2, devicePixelRatio || 1);
  cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px'; cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr); P.y = Math.min(P.y, H - 34);
}
new ResizeObserver(resize).observe($('cab'));
let last = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame); acc = Math.min(.1, acc + (now - last) / 1000); last = now;
  while (acc >= 1 / 60) { acc -= 1 / 60; if (G.mode !== 'pause' && !(G.mode === 'menu' && calm.matches)) step(1 / 60); }
  engineSound(); render(now); prepareNext();
}
function bakeAll() {
  bakeEffects(); bake('spitfire', 82, 3.4); for (const k in ENEMIES) bake(k, ENEMIES[k].size); bake('he111', 280, 2.4); bake('gigant', 330, 2.2); bake('condor', 320, 2.2); prepare('malta');
  $('guide').innerHTML = [...Object.entries(ENEMIES).map(([k, b]) => [k, b.name, b.tip]), ['power', 'Power up', 'Adds more guns'], ['shield', 'Shield', 'Takes one hit for you'], ['bomb', 'Bomb', 'Clears every bullet on screen']].map(([k, n, t]) => `<div class="item"><canvas width="120" height="120" data-k="${k}"></canvas><div><b>${n}</b><span>${t}</span></div></div>`).join('');
  document.querySelectorAll('#guide canvas').forEach(k => { const c = k.getContext('2d'), n = k.dataset.k; c.translate(60, 60); if (ENEMIES[n]) { const z = 114 / ENEMIES[n].size; c.scale(z, z); drawSprite(c, n, 0, 0, 0); } else { c.scale(2.200, 2.200); pickup(c, n, 0, 0); } });
}
function boot(saved) {
  bakeAll(); $('mGo').disabled = false;
  $('auto').checked = store.get('auto', true); const d = $('d-' + store.get('diff', 'normal')); if (d) d.checked = true; toggleSound(store.get('sound', true)); resize(); home();
  if (saved && saved.stage != null) { G.diff = saved.diff; G.score = saved.score; G.loop = saved.loop; Object.assign(P, saved.p, { safe: 2, out: 0 }); startStage(saved.stage); pause(); }
  requestAnimationFrame(frame);
}
const hot = window.claude?.hot;                 // keeps a game going if the page updates
hot?.snapshot?.(() => G.mode === 'play' || G.mode === 'pause' ? { stage: G.stage, score: G.score, loop: G.loop, diff: G.diff, p: { lives: P.lives, power: P.power, bombs: P.bombs, shield: P.shield } } : {});
const later = d => setTimeout(() => boot(d), 60);   // let the page appear before the artwork is made
hot?.ready ? hot.ready(later) : later(hot?.data);
