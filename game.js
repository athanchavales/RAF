/* ============================================================
   SPITFIRE SQUADRON. Plain HTML5 canvas and JavaScript, no libraries.
   1 Settings  2 Drawing  3 Sound  4 Input  5 Game  6 Render  7 Menus
   ============================================================ */

/* ---------- 1. SETTINGS: change these to change the game ---------- */
const PLAYER = { speed: 280, slow: 130, fireEvery: 0.11, maxPower: 4, bombs: 2 };

const DIFFICULTY = {           // bullet = bullet speed, rate = how often enemies shoot
  easy:   { lives: 5, bullet: 0.70, rate: 0.55, hp: 0.8 },
  normal: { lives: 3, bullet: 1.00, rate: 1.00, hp: 1.0 },
  hard:   { lives: 3, bullet: 1.25, rate: 1.45, hp: 1.2 }
};

const ENEMIES = {              // hp = hits to destroy, r = size of hit circle
  bf109: { name: 'Messerschmitt Bf 109', hp: 2,  r: 20, points: 100, size: 60, tip: 'Fighter. Flies in formation' },
  stuka: { name: 'Junkers Ju 87 Stuka',  hp: 3,  r: 20, points: 200, size: 66, tip: 'Waits, then dives at you' },
  fw190: { name: 'Focke-Wulf Fw 190',    hp: 2,  r: 19, points: 150, size: 60, tip: 'Sweeps in from the side' },
  ju88:  { name: 'Junkers Ju 88',        hp: 18, r: 34, points: 800, size: 108, tip: 'Bomber. Tough, fires in fans' },
  ju52:  { name: 'Junkers Ju 52',        hp: 7,  r: 28, points: 500, size: 84, tip: 'Transport. Always drops supplies' }
};

// Each wave: [seconds, aircraft, how many, formation]
// Formations: 'row' 'vee' 'left' 'right' 'middle' 'snake' 'random'
const STAGES = [
  { name: 'Malta', theme: 'lagoon', boss: 'he111', bossName: 'Heinkel He 111', bossHp: 420, waves: [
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

const THEMES = {
  lagoon: { a: '#0f8a96', b: '#17a9a8', mark: '#5fd0c4', cloud: '#ffffff', cloudA: .75, shade: '#064d5a' },
  desert: { a: '#b9582f', b: '#d07a42', mark: '#e69a5c', cloud: '#ffe3bf', cloudA: .5, shade: '#6e2a17' },
  storm:  { a: '#23404f', b: '#2f5968', mark: '#4d7f8c', cloud: '#9db9c2', cloudA: .4, shade: '#0d1d27' }
};

/* ---------- 2. DRAWING: every sprite is painted here in code ---------- */
const W = 480; let H = 720;                    // game world size
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function oval(c, x, y, rx, ry, col, rot = 0) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); }
function shape(c, col, path) { c.fillStyle = col; c.fill(new Path2D(path)); }
function line(c, col, w, path) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(path)); }
function mirror(c, fn) { fn(); c.save(); c.scale(-1, 1); fn(); c.restore(); }
// a rounded shell with light from the top left
function shell(c, x, y, rx, ry, dark, base, light) {
  c.save(); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fillStyle = dark; c.fill(); c.clip();
  oval(c, x - rx * .16, y - ry * .12, rx, ry, base);
  oval(c, x - rx * .42, y - ry * .42, rx * .26, ry * .2, light, -.5); c.restore();
}

// Aircraft are drawn from above in a box from -50 to 50, nose pointing down.
// Each half shape is the right-hand side only; the code mirrors it.
const PLANES = {
  spitfire: { up: 1, cam: ['#3b4526', '#6f7f45', '#8a6a42'], mark: 'raf', spin: '#fff3d6', band: '#e9e2c4',
    wing: 'M0 15C16 16 36 14 48 4C46-6 26-11 0-11Z', tail: 'M0-33C9-33 16-35 18-39C15-45 7-45 0-45Z',
    fus: [6.500, 40, -48], glass: [2, 4, 9], marks: [[32, 2, 7.500]], props: [[0, 41, 15]] },
  bf109: { cam: ['#4a545c', '#9aa8ac', '#6d7c84'], mark: 'cross', spin: '#23282c', nose: '#ffc93c', tips: '#ffc93c', band: '#ffc93c',
    wing: 'M0 14L41 9Q47 7 46 2L42-3L0-8Z', tail: 'M0-33L15-36V-41L0-43Z',
    fus: [6.500, 40, -47], glass: [1, 4, 8], marks: [[29, 3, 5.500]], props: [[0, 41, 15]] },
  stuka: { cam: ['#2f3b2a', '#6b7b4d', '#4c5a3a'], mark: 'cross', spin: '#e8412f', band: '#fff3d6', spats: 15,
    wing: 'M0 14H15L45 6Q50 1 45-5L15-6L0-9Z', tail: 'M0-32L19-33V-42L0-43Z', crease: 'M15 14V-6M-15 14V-6',
    fus: [6.500, 40, -47], glass: [-2, 4.500, 15], marks: [[32, 1, 6]], props: [[0, 41, 16]] },
  fw190: { cam: ['#3d3044', '#8d7f8f', '#5f5468'], mark: 'cross', spin: '#fff3d6', nose: '#e8412f', band: '#e8412f',
    wing: 'M0 14L43 8Q48 4 45-2L0-9Z', tail: 'M0-32L17-35V-41L0-43Z',
    fus: [8.500, 38, -46], glass: [-1, 4, 9], marks: [[29, 3, 5.500]], props: [[0, 40, 16]] },
  ju88: { cam: ['#26382f', '#5f8064', '#41604a'], mark: 'cross', spin: '#23282c', band: '#fff3d6', noseGlass: 1,
    wing: 'M0 14L20 13L47 4Q50 0 47-4L0-10Z', tail: 'M0-34L17-36Q19-40 16-43L0-44Z',
    fus: [6.500, 36, -48], glass: [16, 4.500, 7], engines: [[18, 13, 5.500, 14]], marks: [[34, 1, 5]], props: [[18, 28, 11], [-18, 28, 11]] },
  ju52: { cam: ['#6d6a5c', '#d8d2b8', '#b3ac90'], mark: 'cross', spin: '#23282c', band: '#ffc93c', tips: '#ffc93c', ribs: 1,
    wing: 'M0 15L47 5Q49 1 47-4L0-10Z', tail: 'M0-31L20-33V-42L0-43Z',
    fus: [8, 36, -47], glass: [17, 5, 4], engines: [[20, 13, 4.500, 9]], marks: [[34, 1, 5]], props: [[0, 38, 12], [20, 23, 11], [-20, 23, 11]] },
  // bosses
  he111: { cam: ['#2c3a34', '#667d63', '#475c4b'], mark: 'cross', spin: '#23282c', band: '#fff3d6', noseGlass: 1.6, gun: [-5, 3.500],
    wing: 'M0 15L14 15C30 13 48 8 49 1C48-5 30-9 14-12L0-14Z', tail: 'M0-31C12-31 20-34 21-38C19-43 8-44 0-44Z',
    fus: [7, 36, -48], glass: [15, 4, 4], engines: [[17, 14, 4.500, 13]], marks: [[34, 0, 5]], props: [[17, 28, 11], [-17, 28, 11]] },
  gigant: { cam: ['#6b4a2c', '#c49a62', '#8f7a48'], mark: 'cross', spin: '#23282c', band: '#fff3d6', gun: [-4, 3],
    wing: 'M0 14H20L48 8Q50 4 49-1L20-6H0Z', tail: 'M0-34L19-36V-42L0-44Z', crease: 'M20 14V-6M-20 14V-6',
    fus: [9.500, 34, -47], glass: [22, 5, 3.500], engines: [[15, 14, 2.800, 7], [25, 12, 2.800, 7], [35, 10, 2.800, 7]], marks: [[43, 3, 3.500]],
    props: [15, 25, 35].flatMap((x, i) => [[x, 21.500 - i * 2, 4.800], [-x, 21.500 - i * 2, 4.800]]) },
  condor: { cam: ['#26343f', '#7f95a3', '#566c7b'], mark: 'cross', spin: '#23282c', band: '#ffc93c', gun: [6, 3],
    wing: 'M0 14L48 3Q50 0 48-3L0-11Z', tail: 'M0-33L18-36Q20-39 17-42L0-43Z',
    fus: [5.500, 42, -49], glass: [30, 4, 4], engines: [[14, 14, 3.600, 9], [27, 11, 3.600, 9]], marks: [[39, 1, 3.800]], props: [[14, 24, 7], [-14, 24, 7], [27, 21, 7], [-27, 21, 7]] }
};
function cross(c, x, y, s) { for (const [col, a, b] of [['#fff', s, s * .42], ['#16181a', s * .84, s * .2]]) { c.fillStyle = col; c.fillRect(x - a, y - b, a * 2, b * 2); c.fillRect(x - b, y - a, b * 2, a * 2); } }
function roundel(c, x, y, s) { oval(c, x, y, s, s, '#1d3f8f'); oval(c, x, y, s * .66, s * .66, '#fff'); oval(c, x, y, s * .36, s * .36, '#d92f3a'); }
// fills a shape with its shaded edge, camouflage and light, all clipped inside it
function panel(c, path, [dark, base, camo], up, patches) {
  const p = new Path2D(path); c.save(); c.fillStyle = dark; c.fill(p); c.clip(p); c.translate(up ? 1.6 : -1.6, up ? 2.400 : -2.400); c.fillStyle = base; c.fill(p);
  c.fillStyle = camo; for (const q of patches) c.fill(new Path2D(q)); c.restore();
}
function drawPlane(c, o) {
  if (o.up) c.rotate(Math.PI);
  const full = half => mirror(c, half), camo = ['M8-20L22-20L16 20L4 20Z', 'M30-20L42-20L38 20L26 20Z'];
  if (o.spats) full(() => { oval(c, o.spats, 14, 3.600, 8, o.cam[0]); oval(c, o.spats - .8, 13, 2.200, 6, o.cam[1]); });
  full(() => panel(c, o.tail, o.cam, o.up, ['M9-50H15V-30H7Z']));
  full(() => { panel(c, o.wing, o.cam, o.up, camo); c.save(); c.clip(new Path2D(o.wing));
    if (o.tips) { c.fillStyle = o.tips; c.fillRect(41, -20, 12, 40); }
    if (o.ribs) line(c, o.cam[0] + '70', .8, 'M12-20V20M16-20V20M24-20V20M28-20V20M40-20V20M44-20V20'); 
    line(c, o.cam[0], 1, 'M10-5L44-1'); c.restore(); });
  if (o.crease) line(c, o.cam[0], 1.200, o.crease);
  for (const [x, y, rx, ry] of o.engines || []) for (const m of [-1, 1]) { shell(c, x * m, y, rx, ry, o.cam[0], o.cam[1], '#ffffff70'); oval(c, x * m, y + ry * .86, rx * .62, rx * .5, o.spin); }
  for (const [x, y, z] of o.marks) for (const m of [-1, 1]) (o.mark === 'raf' ? roundel : cross)(c, x * m, y, z);
  const [w, n, t] = o.fus, body = `M0 ${n}C${w * .9} ${n} ${w} ${n - 6} ${w} 8C${w}-10 ${w * .4} ${t + 12} ${w * .22} ${t}H${-w * .22}C${-w * .4} ${t + 12} ${-w}-10 ${-w} 8C${-w} ${n - 6} ${-w * .9} ${n} 0 ${n}Z`;
  panel(c, body, o.cam, o.up, ['M-12-4L12-12V-20L-12-13Z', 'M-12 24L12 18V10L-12 15Z']);
  c.save(); c.clip(new Path2D(body)); if (o.nose) { c.fillStyle = o.nose; c.fillRect(-12, n - 11, 24, 12); } c.fillStyle = o.band; c.fillRect(-12, -30, 24, 4.500);
  if (o.noseGlass) { c.fillStyle = '#123a44'; c.fillRect(-12, n - 11 * o.noseGlass, 24, 24); c.fillStyle = '#9fe0e6'; for (const x of [-5.6, -1.7, 2.200]) for (let y = 0; y < 3; y++) c.fillRect(x, n - 11 * o.noseGlass + 1.500 + y * 6, 3, 4.800); } c.restore();
  if (!o.noseGlass && !o.gun) oval(c, 0, n, 3.200, 3.600, o.spin);
  line(c, o.cam[0], 1.800, `M0 ${t - 1}V${t + 13}`);                       // tail fin
  const [gy, gw, gh] = o.glass; oval(c, 0, gy, gw, gh, '#123a44'); oval(c, 0, gy, gw - 1.200, gh - 1.400, '#8fd6de'); oval(c, o.up ? 1 : -1, gy + (o.up ? 2 : -2), gw * .3, gh * .45, '#fff'); line(c, '#123a44', 1, `M${-gw + 1} ${gy}H${gw - 1}`);
  if (o.gun) { const [y, z] = o.gun; line(c, '#16181a', 1.200, `M-1 ${y}V${y + 9}M1 ${y}V${y + 9}`); oval(c, 0, y, z, z, '#123a44'); oval(c, 0, y, z - 1, z - 1, '#8fd6de'); }
}

const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function tint(img, col) { const k = makeCanvas(img.width, img.height), c = k.getContext('2d'); c.drawImage(img, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, k.width, k.height); return k; }
const SPR = {};
function bake(name, size) {
  const px = Math.round(size * 2.2), k = makeCanvas(px, px), c = k.getContext('2d'); c.translate(px / 2, px / 2); c.scale(px / 102, px / 102); drawPlane(c, PLANES[name]);
  SPR[name] = { size, body: k, bodyWhite: tint(k, '#fff'), bodyDark: tint(k, '#001a20') };
}
bake('spitfire', 64); for (const k in ENEMIES) bake(k, ENEMIES[k].size); bake('he111', 220); bake('gigant', 270); bake('condor', 260);

function drawSprite(c, name, x, y, rot, mode = '') {
  const s = SPR[name], z = s.size, o = PLANES[name], u = z / 102, spin = calm.matches ? 1 : .75 + Math.random() * .25; c.save(); c.translate(x, y); if (rot) c.rotate(rot);
  c.drawImage(s['body' + mode], -z / 2, -z / 2, z, z);
  if (!mode) for (const [px, py, r] of o.props) { oval(c, px * u, (o.up ? -py : py) * u, r * u, 2.200 * u, '#fff3d6a0'); oval(c, px * u, (o.up ? -py : py) * u, r * u * spin, 1 * u, '#16181ab0'); }
  c.restore();
}

// Scenery: a scrolling ground tile, landmarks and clouds for each theme
function blob(c, x, y, r, col, seed, wob = .16) {
  const n = 9, p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, q = r * (1 + wob * Math.sin(seed * 7.3 + i * 2.7)); p.push([x + Math.cos(a) * q, y + Math.sin(a) * q * .82]); }
  c.fillStyle = col; c.beginPath(); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; i ? c.quadraticCurveTo(a[0], a[1], m[0], m[1]) : c.moveTo(m[0], m[1]); }
  const a = p[0], b = p[1]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); c.fill();
}
function palm(c, x, y, s) {
  c.save(); c.translate(x + 7 * s, y + 9 * s); for (let i = 0; i < 7; i++) oval(c, Math.cos(i * .9) * 11 * s, Math.sin(i * .9) * 11 * s, 12 * s, 4 * s, '#0a3a3050', i * .9); c.restore();
  for (let i = 0; i < 7; i++) oval(c, x + Math.cos(i * .9) * 11 * s, y + Math.sin(i * .9) * 11 * s, 12 * s, 4 * s, i % 2 ? '#1f8a4c' : '#46b85c', i * .9);
  oval(c, x, y, 3 * s, 3 * s, '#6b4424');
}
function rock(c, x, y, r, s, a, b, d) { blob(c, x + r * .3, y + r * .35, r, d, s); blob(c, x, y, r, a, s); blob(c, x - r * .15, y - r * .18, r * .68, b, s + 1); }
const SCENE = {};
function scenery(name) {
  if (SCENE[name]) return SCENE[name];
  const T = THEMES[name], tile = makeCanvas(W, 480), g = tile.getContext('2d'), marks = [], clouds = [];
  const gr = g.createLinearGradient(0, 0, 0, 480); gr.addColorStop(0, T.a); gr.addColorStop(.5, T.b); gr.addColorStop(1, T.a); g.fillStyle = gr; g.fillRect(0, 0, W, 480);
  g.globalAlpha = .45;
  for (let i = 0; i < 34; i++) { const x = (i * 137) % W, y = 14 + (i * 83) % 450, w = 14 + (i * 31) % 34; line(g, T.mark, name === 'desert' ? 3 : 2, `M${x} ${y}q${w / 2}-${name === 'desert' ? 12 : 6} ${w} 0`); }
  for (let i = 0; i < 4; i++) {
    const k = makeCanvas(260, 260), c = k.getContext('2d'), s = i * 1.7 + 1;
    if (name === 'lagoon') {
      blob(c, 130, 130, 112, '#8fe6d655', s); blob(c, 130, 130, 98, '#d8fff066', s); blob(c, 130, 130, 88, '#e8b96c', s); blob(c, 127, 127, 84, '#ffe0a0', s);
      if (i !== 2) { blob(c, 134, 136, 58, '#1c7a4a', s + 2); blob(c, 130, 131, 56, '#3aa85a', s + 2); [[104, 108], [146, 118], [122, 150], [168, 146]].slice(0, 2 + i % 3 + 1).forEach(([x, y]) => palm(c, x, y, 1)); }
      else { blob(c, 134, 134, 50, '#0f8a96', s + 1); blob(c, 130, 130, 44, '#5fd0c4', s + 1); palm(c, 70, 105, .9); palm(c, 180, 175, .9); }
    } else if (name === 'desert') {
      if (i === 1) { blob(c, 130, 130, 84, '#8f3f20', s); blob(c, 130, 128, 78, '#3f8f4f', s); blob(c, 130, 130, 50, '#0f8a96', s + 1); blob(c, 126, 126, 42, '#5fd0c4', s + 1); palm(c, 68, 110, 1); palm(c, 185, 100, 1); palm(c, 160, 190, .9); }
      else { rock(c, 120, 125, 72 - i * 8, s, '#a0452a', '#e08a54', '#5e2415a0'); rock(c, 195, 180, 26, s + 3, '#a0452a', '#e08a54', '#5e2415a0'); if (i > 1) rock(c, 60, 200, 20, s + 4, '#a0452a', '#e08a54', '#5e2415a0'); }
    } else { blob(c, 130, 130, 90, '#6fa0a855', s); blob(c, 130, 130, 76, '#a9c8cc55', s); rock(c, 128, 126, 66 - i * 6, s, '#2a333c', '#5c6c74', '#0d1d27a0'); rock(c, 196, 170, 20, s + 2, '#2a333c', '#5c6c74', '#0d1d27a0');
      if (i === 0) { oval(c, 132, 128, 20, 20, '#0d1d2780'); oval(c, 126, 120, 18, 18, '#fff3d6'); oval(c, 126, 120, 13, 13, '#e8412f'); oval(c, 126, 120, 7, 7, '#ffc93c'); } }
    marks.push(k);
  }
  for (let i = 0; i < 3; i++) { const k = makeCanvas(300, 180), c = k.getContext('2d'); for (const [x, y, r] of [[90, 100, 48], [150, 80, 62], [210, 104, 46], [150, 116, 52]]) blob(c, x, y, r, T.cloud, i + r, .08); clouds.push({ img: k, dark: tint(k, T.shade) }); }
  return SCENE[name] = { T, tile, marks, clouds };
}

/* ---------- 3. SOUND: made live with the Web Audio API ---------- */
let AC = null, master, noiseBuf, soundOn = true, beat = 0, nextBeat = 0;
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
  shot: () => tone('square', 880, 320, .06, .035), hit: () => tone('triangle', 420, 240, .04, .08),
  pop: () => { noise(.22, 2400, .3); tone('triangle', 260, 60, .2, .2); }, boom: () => { noise(1.1, 1600, .7); tone('sine', 140, 30, .9, .6); },
  power: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .14, .22, AC ? AC.currentTime + i * .06 : 0)),
  hurt: () => { noise(.6, 900, .6); tone('sawtooth', 300, 50, .5, .22); }, warn: () => [0, .3, .6].forEach(d => tone('square', 440, 330, .2, .12, AC ? AC.currentTime + d : 0))
};
const BASS = [0, 0, 12, 0, 0, 10, 12, 0, -4, -4, 8, -4, -2, -2, 10, -2], LEAD = [24, 27, 31, 27, 24, 31, 34, 31, 20, 24, 27, 24, 22, 26, 29, 34];
function music() {                              // schedules a few notes ahead
  if (!AC || !soundOn || G.mode !== 'play') return; if (nextBeat < AC.currentTime) nextBeat = AC.currentTime + .05;
  const boss = !!G.boss, len = boss ? .105 : .12, root = [55, 49, 46.25][G.stage % 3] * 1;
  while (nextBeat < AC.currentTime + .12) {
    const i = beat % 16, up = (beat >> 6) % 2, hz = n => root * 2 ** (n / 12);
    tone('sawtooth', hz(BASS[i]), hz(BASS[i]), .11, .09, nextBeat);
    if (boss || up || i % 4 === 0) tone('square', hz(LEAD[(i * (boss ? 3 : 1)) % 16]), hz(LEAD[(i * (boss ? 3 : 1)) % 16]), .1, .028, nextBeat);
    if (i % 4 === 0) tone('sine', 130, 40, .12, .28, nextBeat); if (i % 4 === 2) noise(.04, 7000, .06, nextBeat);
    beat++; nextBeat += len;
  }
}

/* ---------- 4. INPUT ---------- */
const $ = id => document.getElementById(id), cv = $('game'), ctx = cv.getContext('2d');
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

/* ---------- 5. GAME ---------- */
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('bugsq-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('bugsq-' + k, JSON.stringify(v)); } catch (e) {} } };
let best = store.get('best', 0);
const G = { mode: 'menu', stage: 0, loop: 0, score: 0, t: 0, scroll: 0, shots: [], bullets: [], foes: [], drops: [], bits: [], texts: [], rings: [], queue: [], marks: [], clouds: [], boss: null, shake: 0, banner: null, chain: 0, chainT: 0 };
const P = { x: W / 2, y: 600, lives: 3, power: 1, bombs: 2, shield: 0, safe: 0, cool: 0, tilt: 0, out: 0 };
const D = () => { const d = DIFFICULTY[G.diff || 'normal'], k = 1 + G.loop * .25; return { bullet: d.bullet * (1 + G.loop * .12), rate: d.rate * k, hp: d.hp * k }; };
const mult = () => Math.min(8, 1 + Math.floor(G.chain / 8));

function newGame() {
  G.diff = document.querySelector('[name=d]:checked').value; Object.assign(G, { score: 0, loop: 0, chain: 0 });
  Object.assign(P, { x: W / 2, y: H - 110, lives: DIFFICULTY[G.diff].lives, power: 1, bombs: PLAYER.bombs, shield: 0, safe: 2, out: 0 });
  startStage(0);
}
function startStage(n) {
  Object.assign(G, { stage: n, t: 0, boss: null, bossDone: 0, shots: [], bullets: [], foes: [], drops: [], bits: [], texts: [], rings: [], queue: [] });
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
  G.scene = scenery(theme); G.marks = []; G.clouds = [];
  for (let i = 0; i < 3; i++) G.marks.push({ x: [70, 400, 210][i], y: 60 + i * 330, k: i, z: rnd(.8, 1.2) });
  for (let i = 0; i < 3; i++) G.clouds.push({ x: rnd(0, W), y: i * 340 - 100, k: i, z: rnd(.8, 1.3) });
}
function banner(big, small, len = 2.6) { G.banner = { big, small, t: 0, len }; }
function spawn(kind, x, side = 1, y = -50) {
  const b = ENEMIES[kind], e = { kind, x, y, x0: x, side, t: 0, hp: Math.ceil(b.hp * D().hp), r: b.r, flash: 0, rot: 0, gun: rnd(.7, 2.2) };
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
    else if (!e.dive) { e.dive = aim(e); e.v = 60; }
    else { e.v = Math.min(400, e.v + 420 * dt); e.x += Math.cos(e.dive) * e.v * dt; e.y += Math.sin(e.dive) * e.v * dt; e.rot = e.dive - Math.PI / 2; }
  } else if (e.kind === 'fw190') { e.x += e.side * 175 * dt; e.y = 90 + t * 62 + Math.sin(t * 2.6) * 55; e.rot = -e.side * 1.1; }
  else if (e.kind === 'ju88') { if (t < 9) e.y += (130 + Math.sin(t) * 24 - e.y) * 1.6 * dt; else e.y += 130 * dt; e.x = e.x0 + Math.sin(t * .9) * 40; }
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
  if (b.dying) { b.dying -= dt; b.y += 14 * dt; if (Math.random() < .3) burst(b.x + rnd(-70, 70), b.y + rnd(-60, 60), 8, '#ffb71c', 1.3); if (b.dying <= 0) finishBoss(b); return; }
  if (b.t < 2.2) { b.y += (165 - b.y) * 2 * dt; return; }
  const u = b.t - 2.2; b.x = W / 2 + Math.sin(u * .7) * 120; b.y = 165 + Math.sin(u * 1.3) * 22; b.rot = Math.cos(u * .7) * -.07;
  const ph = b.hp > b.max * .66 ? 0 : b.hp > b.max * .33 ? 1 : 2, r = D().rate, k = b.kind;
  if (ph !== b.ph) { b.ph = ph; if (ph) { clearBullets(); G.shake = .35; noise(.5, 900, .4); if (ph === 1) drop(b.x, b.y, 'power'); } b.a = b.c = 0; }
  if (ph && Math.random() < .25 * ph) { const side = ph > 1 && Math.random() < .5 ? -1 : 1; G.bits.push({ x: b.x + side * 42 + rnd(-6, 6), y: b.y + 10, vx: rnd(-14, 14), vy: -110, t: 0, len: 1.1, s: rnd(6, 13), col: Math.random() < .25 ? '#ff9a3c' : '#3a3f42' }); }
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
  for (let i = 0; i < 5; i++) burst(b.x + rnd(-70, 70), b.y + rnd(-50, 50), 22, ['#ffb71c', '#e8412f', '#fff3d6'][i % 3], 2);
  SFX.boom(); G.shake = .6; G.boss = null; G.bossDone = 4; const pts = 10000 * (G.stage + 1); G.score += pts; banner('Stage clear', '+' + pts.toLocaleString('en-GB'), 3.4);
  drop(b.x, b.y, 'bomb'); drop(b.x + 40, b.y, 'shield');
}
function clearBullets() { for (const b of G.bullets) { G.bits.push({ x: b.x, y: b.y, vx: 0, vy: -20, t: 0, len: .35, s: 5, col: '#ffd0dc' }); G.score += 10; } G.bullets = []; }
function burst(x, y, n, col, k = 1) {
  G.rings.push({ x, y, t: 0, len: .35 * k, r: 34 * k });
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(30, 190) * k; G.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, len: rnd(.3, .7) * k, s: rnd(3, 8) * k, col: i % 3 ? col : '#fff3d6' }); }
}
function drop(x, y, kind) { G.drops.push({ x: clamp(x, 30, W - 30), y, kind, t: 0 }); }
function hurtFoe(e, dmg) {
  e.hp -= dmg; e.flash = .07; if (e.hp > 0) { SFX.hit(); return; } e.dead = true; G.chain++; G.chainT = 2.6;
  const pts = ENEMIES[e.kind].points * mult(); G.score += pts; G.texts.push({ x: e.x, y: e.y, s: String(pts), t: 0 });
  burst(e.x, e.y, e.kind === 'ju88' ? 22 : 11, { bf109: '#ff9a3c', stuka: '#ff9a3c', fw190: '#e8412f', ju88: '#ff9a3c', ju52: '#ffc93c' }[e.kind], e.kind === 'ju88' ? 1.5 : 1); SFX.pop();
  if (e.kind === 'ju52') drop(e.x, e.y, P.power < PLAYER.maxPower ? 'power' : Math.random() < .5 ? 'shield' : 'bomb');
  else if (e.kind === 'ju88' && Math.random() < .5) drop(e.x, e.y, ['power', 'shield', 'bomb'][Math.floor(rnd(0, 3))]);
}
function useBomb() {
  if (P.bombs < 1 || P.out > 0) return; P.bombs--; P.safe = Math.max(P.safe, 1.2); clearBullets(); SFX.boom(); G.shake = .4;
  G.rings.push({ x: P.x, y: P.y, t: 0, len: .7, r: 620 });
  for (const e of G.foes) if (e.y > -20) { hurtFoe(e, 14); } G.foes = G.foes.filter(e => !e.dead); if (G.boss && !G.boss.dying) hurtBoss(G.boss, 45);
}
function hurtBoss(b, dmg) { if (b.dying || b.t < 2) return; b.hp -= dmg; b.flash = .05; G.score += 10 * dmg; if (b.hp <= 0) { b.hp = 0; b.dying = 2; clearBullets(); for (const e of G.foes) burst(e.x, e.y, 6, '#ffb71c'); G.foes = []; } }
function hitPlayer() {
  if (P.safe > 0 || P.out > 0) return; if (P.shield) { P.shield = 0; P.safe = 1; clearBullets(); SFX.hurt(); G.texts.push({ x: P.x, y: P.y - 30, s: 'Shield lost', t: 0 }); return; }
  P.lives--; SFX.hurt(); G.shake = .4; burst(P.x, P.y, 26, '#ffc93c', 1.6); G.chain = 0; P.power = Math.max(1, P.power - 1); P.out = P.lives > 0 ? .9 : 1.8; clearBullets();
}
const pickNames = { power: 'Power up', shield: 'Shield', bomb: 'Extra bomb' };

function step(dt) {
  G.t += dt; const slowBg = 1; G.scroll = (G.scroll + 62 * dt * slowBg) % 480;
  for (const m of G.marks) { m.y += 62 * dt; if (m.y > H + 160) { m.y = -200; m.x = rnd(0, W); m.k = Math.floor(rnd(0, 4)); m.z = rnd(.7, 1.25); } }
  for (const m of G.clouds) { m.y += 125 * dt; if (m.y > H + 160) { m.y = rnd(-400, -160); m.x = rnd(-20, W + 20); } }
  G.shake = Math.max(0, G.shake - dt); if (G.banner && (G.banner.t += dt) > G.banner.len) G.banner = null;
  for (const [list, f] of [['bits', p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy *= .96; }], ['rings', () => {}], ['texts', p => { p.y -= 34 * dt; }]]) G[list] = G[list].filter(p => (f(p), (p.t += dt) < (p.len || .8)));
  if (G.mode !== 'play') return;
  if ((G.chainT -= dt) < 0) G.chain = 0;

  // player
  if (P.out > 0) { if ((P.out -= dt) <= 0) { if (P.lives < 1) return gameOver(); P.x = W / 2; P.y = H - 110; P.safe = 2.5; } }
  else {
    const ix = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), iy = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
    const sp = (keys.ShiftLeft || keys.ShiftRight ? PLAYER.slow : PLAYER.speed) * dt * (ix && iy ? .707 : 1), px = P.x;
    P.x = clamp(P.x + ix * sp + drag.dx, 22, W - 22); P.y = clamp(P.y + iy * sp + drag.dy, 60, H - 34);
    P.tilt += (clamp((P.x - px) / dt / 300, -1, 1) - P.tilt) * .2; P.safe -= dt; P.cool -= dt;
    if (P.cool <= 0 && !G.bossDone && ($('auto').checked || keys.Space)) {
      P.cool = PLAYER.fireEvery; SFX.shot(); const s = (dx, a) => G.shots.push({ x: P.x + dx, y: P.y - 26, vx: Math.sin(a) * 760, vy: -Math.cos(a) * 760, a });
      if (P.power === 1) { s(-7, 0); s(7, 0); } else if (P.power === 2) { s(-12, -.03); s(0, 0); s(12, .03); }
      else { s(-7, 0); s(7, 0); s(-14, -.12); s(14, .12); if (P.power > 3) { s(-20, -.26); s(20, .26); } }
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

/* ---------- 6. RENDER ---------- */
const font = s => `${s}px "Lilita One",Impact,sans-serif`;
function text(s, x, y, size, col, align = 'left') { ctx.font = font(size); ctx.textAlign = align; ctx.lineJoin = 'round'; ctx.lineWidth = size / 5; ctx.strokeStyle = '#06343c'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); }
function pickup(c, kind, x, y, t = 0) {
  const col = { power: '#e8412f', shield: '#1c7fd1', bomb: '#2c8a4a' }[kind], b = 1 + Math.sin(t * 6) * .06;
  c.save(); c.translate(x, y); c.scale(b, b); oval(c, 0, 2, 19, 19, '#06343c'); oval(c, 0, 0, 18, 18, '#fff3d6'); oval(c, 0, 0, 14, 14, col);
  if (kind === 'power') shape(c, '#fff', 'M0-10L9 0H4V9H-4V0H-9Z'); if (kind === 'shield') shape(c, '#fff', 'M0-10L8-7V1Q7 7 0 10Q-7 7-8 1V-7Z'); if (kind === 'bomb') { oval(c, -1, 2, 7, 7, '#fff'); line(c, '#fff', 3, 'M3-4L7-9'); } c.restore();
}
function render(now) {
  const c = ctx, sc = G.scene; c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); c.save();
  if (G.shake > 0 && !calm.matches) c.translate(rnd(-9, 9) * G.shake, rnd(-9, 9) * G.shake);
  for (let y = G.scroll - 480; y < H; y += 480) c.drawImage(sc.tile, 0, y, W, 481);
  for (const m of G.marks) { const z = 260 * m.z; c.drawImage(sc.marks[m.k], m.x - z / 2, m.y - z / 2, z, z); }
  for (const m of G.clouds) { const w = 300 * m.z, h = 180 * m.z, k = sc.clouds[m.k]; c.globalAlpha = .16; c.drawImage(k.dark, m.x - w / 2 + 40, m.y - h / 2 + 60, w, h); c.globalAlpha = sc.T.cloudA; c.drawImage(k.img, m.x - w / 2, m.y - h / 2, w, h); } c.globalAlpha = 1;
  // shadows
  c.globalAlpha = .22; for (const e of G.foes) drawSprite(c, e.kind, e.x + 16, e.y + 26, e.rot, 'Dark');
  if (G.boss) drawSprite(c, G.boss.kind, G.boss.x + 26, G.boss.y + 44, G.boss.rot, 'Dark');
  const show = G.mode !== 'menu' && P.out <= 0; if (show) drawSprite(c, 'spitfire', P.x + 16, P.y + 26, P.tilt * .15, 'Dark'); c.globalAlpha = 1;
  if (G.mode === 'menu') poster(c, now);
  for (const d of G.drops) pickup(c, d.kind, d.x, d.y, d.t);
  for (const e of G.foes) drawSprite(c, e.kind, e.x, e.y, e.rot, e.flash > 0 ? 'White' : '');
  if (G.boss) { const b = G.boss; drawSprite(c, b.kind, b.x, b.y, b.rot); if (b.flash > 0) { c.globalAlpha = .3; drawSprite(c, b.kind, b.x, b.y, b.rot, 'White'); c.globalAlpha = 1; } }
  for (const s of G.shots) { c.save(); c.translate(s.x, s.y); c.rotate(s.a); oval(c, 0, 0, 4.5, 12, '#7a3a00'); oval(c, 0, 0, 3, 10, '#fff3b8'); c.restore(); }
  if (show && (P.safe <= 0 || calm.matches || Math.floor(now / 90) % 2)) {
    c.save(); c.translate(P.x, P.y); c.rotate(P.tilt * .15); c.scale(1 - Math.abs(P.tilt) * .14, 1); for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) drawSprite(c, 'spitfire', ox, oy, 0, 'White'); // white edge so you never lose your plane
    drawSprite(c, 'spitfire', 0, 0, 0); c.restore();
    if (P.shield) { c.strokeStyle = '#d8fbff'; c.lineWidth = 3; c.beginPath(); c.arc(P.x, P.y, 38, 0, TAU); c.stroke(); c.globalAlpha = .18; oval(c, P.x, P.y, 38, 38, '#8fe3ff'); c.globalAlpha = 1; }
    oval(c, P.x, P.y, 5, 5, '#06343c'); oval(c, P.x, P.y, 3.5, 3.5, '#fff');
  }
  for (const p of G.bits) { c.globalAlpha = 1 - p.t / p.len; oval(c, p.x, p.y, p.s, p.s, p.col); }
  for (const r of G.rings) { const u = r.t / r.len; c.globalAlpha = 1 - u; c.strokeStyle = '#fff3d6'; c.lineWidth = 8 * (1 - u) + 1; c.beginPath(); c.arc(r.x, r.y, r.r * u, 0, TAU); c.stroke(); } c.globalAlpha = 1;
  for (const b of G.bullets) { oval(c, b.x, b.y, b.r + 2, b.r + 2, '#3d0420'); oval(c, b.x, b.y, b.r, b.r, '#ff2e74'); oval(c, b.x, b.y, b.r * .5, b.r * .5, '#fff'); }
  if (G.scene === SCENE.storm && !calm.matches) { let p = ''; for (let i = 0; i < 40; i++) { const x = (i * 97 + now * .12) % (W + 40), y = (i * 53 + now * .9) % (H + 40) - 20; p += `M${x.toFixed()} ${y.toFixed()}l4 18`; } line(c, '#d5ecf040', 1.500, p); }
  for (const t of G.texts) { c.globalAlpha = 1 - Math.max(0, t.t - .4) / .4; text(t.s, t.x, t.y, 17, '#fff3d6', 'center'); } c.globalAlpha = 1; c.restore();
  if (G.mode === 'menu') return;
  // HUD
  text(G.score.toLocaleString('en-GB'), 14, 36, 30, '#fff3d6'); if (mult() > 1) text('x' + mult(), 14, 64, 24, '#ffc93c');
  if (P.lives > 6) { text('x' + P.lives, W - 14, 34, 22, '#fff3d6', 'right'); drawSprite(c, 'spitfire', W - 70, 26, 0); }
  else for (let i = 0; i < P.lives; i++) c.drawImage(SPR.spitfire.body, W - 40 - i * 32, 12, 28, 28);
  for (let i = 0; i < P.bombs; i++) { oval(c, 24 + i * 26, H - 22, 10, 10, '#06343c'); oval(c, 24 + i * 26, H - 23, 8, 8, '#e8412f'); line(c, '#fff3d6', 3, `M${28 + i * 26} ${H - 31}l4-5`); }
  if (G.boss) { const b = G.boss, x = 90, w = W - 180; c.fillStyle = '#06343c'; c.beginPath(); c.roundRect(x - 4, 48, w + 8, 18, 9); c.fill(); if (b.hp > 0) { c.fillStyle = '#ffc93c'; c.beginPath(); c.roundRect(x, 52, Math.max(10, w * b.hp / b.max), 10, 5); c.fill(); } c.fillStyle = '#06343c'; c.fillRect(x + w * .33, 52, 2, 10); c.fillRect(x + w * .66, 52, 2, 10); }
  if (G.banner) { const b = G.banner, u = Math.min(1, b.t * 5, (b.len - b.t) * 5); c.globalAlpha = Math.max(0, u); text(b.small, W / 2, H * .42, 24, '#ffc93c', 'center'); text(b.big, W / 2, H * .42 + 50, 50, '#fff3d6', 'center'); c.globalAlpha = 1; }
}
function poster(c, now) {                    // title screen picture
  const s = calm.matches ? 0 : now / 1000, y = H * .14, py = H * .42, put = (k, x, yy, z, r) => { for (const m of ['Dark', '']) { c.save(); c.globalAlpha = m ? .25 : 1; c.translate(x + (m ? 20 : 0), yy + (m ? 32 : 0)); c.scale(z, z); drawSprite(c, k, 0, 0, r, m); c.restore(); } };
  put('condor', 250 + Math.sin(s * .8) * 8, y - 34 + Math.sin(s) * 8, 1.1, .08); put('stuka', 72, y + 110 + Math.sin(s * 2) * 8, 1.35, -.3); put('bf109', 418, y + 150 + Math.sin(s * 1.6) * 8, 1.35, .3);
  for (let i = 0; i < 2; i++) { const yy = py - 62 - i * 32; oval(c, 226, yy, 5, 13, '#7a3a00'); oval(c, 226, yy, 3.5, 11, '#fff3b8'); oval(c, 252, yy, 5, 13, '#7a3a00'); oval(c, 252, yy, 3.5, 11, '#fff3b8'); }
  put('spitfire', 239 + Math.sin(s * 1.3) * 6, py, 1.6, Math.sin(s * 1.3) * .06);
}

/* ---------- 7. MENUS AND MAIN LOOP ---------- */
let action = newGame;
function menu(o) {
  $('menu').hidden = false; $('menu').className = o.title === 'Spitfire squadron' ? '' : 'mid'; $('mTitle').textContent = o.title; $('mText').textContent = o.text || ''; $('mText').hidden = !o.text;
  $('mBig').hidden = o.big == null; $('mBig').textContent = o.big ?? ''; $('mDiff').hidden = !o.diff; $('mGo').textContent = o.go; $('mAlt').hidden = !o.alt; $('mBest').textContent = best ? 'Best score ' + best.toLocaleString('en-GB') : '';
  action = o.action; $('tools').hidden = $('bomb').hidden = true; $('mGo').focus({ preventScroll: true });
}
function play() { G.mode = 'play'; $('menu').hidden = true; $('tools').hidden = $('bomb').hidden = false; drag.dx = drag.dy = 0; cv.focus({ preventScroll: true }); }
function home() { G.mode = 'menu'; G.score = 0; for (const k of ['shots', 'bullets', 'foes', 'drops', 'bits', 'texts', 'rings', 'queue']) G[k] = []; G.boss = G.banner = null; setScene('lagoon'); menu({ title: 'Spitfire squadron', text: 'Enemy aircraft over Malta. Scramble!', go: 'Take off', diff: 1, action: () => { newGame(); play(); } }); }
function pause() { G.mode = 'pause'; menu({ title: 'Paused', text: 'Move: arrows, WASD or drag. Bomb: B. Slow: Shift. Pause: P. Sound: M.', go: 'Keep flying', alt: 1, action: resume }); }
function resume() { play(); }
function saveBest() { const isNew = G.score > best; if (isNew) { best = G.score; store.set('best', best); } return isNew; }
function gameOver() { G.mode = 'over'; const n = saveBest(); menu({ title: 'Shot down', big: G.score.toLocaleString('en-GB'), text: n ? 'That is a new best score.' : 'You reached stage ' + (G.stage + 1) + ', ' + STAGES[G.stage].name + '.', go: 'Fly again', alt: 1, diff: 1, action: () => { newGame(); play(); } }); }
function victory() { G.mode = 'won'; saveBest(); menu({ title: 'Sky cleared', big: G.score.toLocaleString('en-GB'), text: 'All three bosses are down. Carry on with your score and face tougher aircraft?', go: 'Carry on', alt: 1, action: () => { G.loop++; startStage(0); P.safe = 2; play(); } }); }
function toggleSound(v = !soundOn) { soundOn = v; if (master) master.gain.value = v ? .5 : 0; store.set('sound', v); $('bSound').setAttribute('aria-pressed', v); $('waves').toggleAttribute('hidden', !v); $('waves').style.display = v ? '' : 'none'; $('cross').style.display = v ? 'none' : 'block'; }
$('mGo').onclick = () => { startAudio(); action(); }; $('mAlt').onclick = home; $('bPause').onclick = pause; $('bSound').onclick = () => { toggleSound(); cv.focus(); }; $('bomb').onclick = useBomb;
$('auto').onchange = e => store.set('auto', e.target.checked); $('mDiff').onchange = e => store.set('diff', e.target.value);

$('guide').innerHTML = [...Object.entries(ENEMIES).map(([k, b]) => [k, b.name, b.tip]), ['power', 'Power up', 'Adds more guns'], ['shield', 'Shield', 'Takes one hit for you'], ['bomb', 'Bomb', 'Clears every bullet on screen']].map(([k, n, t]) => `<div class="item"><canvas width="120" height="120" data-k="${k}"></canvas><div><b>${n}</b><span>${t}</span></div></div>`).join('');
document.querySelectorAll('#guide canvas').forEach(k => { const c = k.getContext('2d'), n = k.dataset.k; c.translate(60, 60); if (ENEMIES[n]) { const z = 114 / ENEMIES[n].size; c.scale(z, z); drawSprite(c, n, 0, 0, 0); } else { c.scale(2.200, 2.200); pickup(c, n, 0, 0); } });

function resize() {
  const cab = $('cab'), w = cab.clientWidth, h = cab.clientHeight; if (!w || !h) return; H = Math.round(clamp(W * h / w, 620, 1040)); const k = Math.min(w / W, h / H), dpr = Math.min(2, devicePixelRatio || 1);
  cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px'; cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr); P.y = Math.min(P.y, H - 34);
}
new ResizeObserver(resize).observe($('cab'));
let last = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame); acc = Math.min(.1, acc + (now - last) / 1000); last = now;
  while (acc >= 1 / 60) { acc -= 1 / 60; if (G.mode !== 'pause' && !(G.mode === 'menu' && calm.matches)) step(1 / 60); }
  music(); render(now);
}
function boot(saved) {
  $('auto').checked = store.get('auto', true); const d = $('d-' + store.get('diff', 'normal')); if (d) d.checked = true; toggleSound(store.get('sound', true)); resize(); home();
  if (saved && saved.stage != null) { G.diff = saved.diff; G.score = saved.score; G.loop = saved.loop; Object.assign(P, saved.p, { safe: 2, out: 0 }); startStage(saved.stage); pause(); }
  requestAnimationFrame(frame);
}
const hot = window.claude?.hot;                 // keeps a game going if the page updates
hot?.snapshot?.(() => G.mode === 'play' || G.mode === 'pause' ? { stage: G.stage, score: G.score, loop: G.loop, diff: G.diff, p: { lives: P.lives, power: P.power, bombs: P.bombs, shield: P.shield } } : {});
hot?.ready ? hot.ready(boot) : boot(hot?.data);
