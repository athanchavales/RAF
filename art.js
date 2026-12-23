/* ============================================================
   SPITFIRE SQUADRON: ART
   Everything you see is made here in code. There are no image files.
   1 Helpers  2 Noise  3 Relief lighting  4 Aircraft  5 Ship
   6 Landscapes  7 Clouds  8 Fire, smoke and tracer
   ============================================================ */

/* ---------- 1. HELPERS ---------- */
const W = 480;                                  // game world width
const TAU = Math.PI * 2;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

function oval(c, x, y, rx, ry, col, rot = 0) {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
}
function line(c, col, w, path) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = c.lineJoin = 'round';
  c.stroke(new Path2D(path));
}
function shape(c, col, path) {
  c.fillStyle = col;
  c.fill(new Path2D(path));
}
// a copy of an image in one flat colour
function tint(img, col) {
  const k = makeCanvas(img.width, img.height), c = k.getContext('2d');
  c.drawImage(img, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = col;
  c.fillRect(0, 0, k.width, k.height);
  return k;
}
// a small, blurred copy, used for soft shadows and glows
function soften(img, factor) {
  const k = makeCanvas(Math.ceil(img.width / factor), Math.ceil(img.height / factor)), c = k.getContext('2d');
  c.globalAlpha = .2;
  for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) c.drawImage(img, x * .9, y * .9, k.width, k.height);
  return k;
}

/* ---------- 2. NOISE: the randomness behind land, water, cloud and dirt ---------- */
const PERM = new Uint8Array(512);
{
  let seed = 1940;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
const GX = [1, -1, 1, -1, 1.4, -1.4, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1.4, -1.4];
// smooth noise from about -1 to 1. It repeats every `wrap` cells down the page, so land can scroll for ever
function grain(x, y, wrap = 256) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const y0 = (((yi % wrap) + wrap) % wrap) & 255, y1 = ((((yi + 1) % wrap) + wrap) % wrap) & 255, x0 = xi & 255, x1 = (xi + 1) & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = PERM[PERM[x0] + y0] & 7, b = PERM[PERM[x1] + y0] & 7, c = PERM[PERM[x0] + y1] & 7, d = PERM[PERM[x1] + y1] & 7;
  const p = GX[a] * fx + GY[a] * fy, q = GX[b] * (fx - 1) + GY[b] * fy, r = GX[c] * fx + GY[c] * (fy - 1), s = GX[d] * (fx - 1) + GY[d] * (fy - 1);
  return p + u * (q - p) + v * (r - p + u * (p - q - r + s));
}
// several layers of noise, each finer than the last
function layers(x, y, n, wrap = 256) {
  let sum = 0, amp = 1;
  for (let i = 0; i < n; i++) { sum += grain(x + i * 17.3, y, wrap) * amp; x *= 2; y *= 2; wrap *= 2; amp *= .5; }
  return sum;
}
const chance = (a, b) => PERM[(PERM[a & 255] + b) & 255] / 255;   // fixed "random" number for a grid square

/* ---------- 3. RELIEF LIGHTING: turns flat shapes into lit, rounded metal ---------- */
// Each part has an outline, a height and a paint job. The code builds a height map,
// then works out light, shadow and shine for every pixel from a sun at the top left.
const SUN = [-.56, -.58, .59];
function relief(N, unit, parts, turn) {
  const height = new Float32Array(N * N), alpha = new Float32Array(N * N), shine = new Float32Array(N * N).fill(.16);
  const colour = makeCanvas(N, N), cc = colour.getContext('2d', { willReadFrequently: true }), mask = makeCanvas(N, N), mc = mask.getContext('2d', { willReadFrequently: true });
  for (const c of [cc, mc]) { c.translate(N / 2, N / 2); c.scale(unit, unit); if (turn) c.rotate(Math.PI); }
  const dist = new Float32Array(N * N);
  for (const part of parts) {
    const path = new Path2D(part.path);
    if (part.mirror) path.addPath(new Path2D(part.path), new DOMMatrix([-1, 0, 0, 1, 0, 0]));
    cc.save(); cc.clip(path); part.paint(cc); cc.restore();
    mc.save(); mc.setTransform(1, 0, 0, 1, 0, 0); mc.clearRect(0, 0, N, N); mc.restore(); mc.fill(path);
    const m = mc.getImageData(0, 0, N, N).data;
    // how far is each pixel from the edge of the part?
    for (let i = 0; i < N * N; i++) { alpha[i] = Math.max(alpha[i], m[i * 4 + 3] / 255); dist[i] = m[i * 4 + 3] > 127 ? 1e4 : 0; }
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (dist[i]) dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - N] + 1, dist[i - N - 1] + 1.414, dist[i - N + 1] + 1.414); }
    for (let y = N - 2; y > 0; y--) for (let x = N - 2; x > 0; x--) { const i = y * N + x; if (dist[i]) dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + N] + 1, dist[i + N + 1] + 1.414, dist[i + N - 1] + 1.414); }
    const edge = part.round * unit, tall = part.tall * unit, base = (part.base || 0) * unit;
    for (let i = 0; i < N * N; i++) if (dist[i]) { const t = Math.min(1, dist[i] / edge); height[i] = Math.max(height[i], base + tall * Math.sqrt(1 - (1 - t) * (1 - t))); shine[i] = part.shine ?? .16; }
  }
  const h = new Float32Array(N * N);            // smooth the height map a little
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; h[i] = (height[i] * 4 + (height[i - 1] + height[i + 1] + height[i - N] + height[i + N]) * 2 + height[i - N - 1] + height[i - N + 1] + height[i + N - 1] + height[i + N + 1]) / 16; }
  const out = cc.getImageData(0, 0, N, N), px = out.data, flat = Math.hypot(SUN[0], SUN[1]), stepLen = unit * .7, climb = SUN[2] / flat;
  const half = [SUN[0], SUN[1], SUN[2] + 1], hl = Math.hypot(...half);
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x; if (!alpha[i]) continue;
    const dx = (h[i + 1] - h[i - 1]) * .5, dy = (h[i + N] - h[i - N]) * .5, len = Math.sqrt(dx * dx + dy * dy + 1);
    let light = Math.max(0, (-dx * SUN[0] - dy * SUN[1] + SUN[2]) / len), gloss = Math.max(0, (-dx * half[0] - dy * half[1] + half[2]) / len / hl), shade = 1;
    for (let s = 1; s < 17; s++) {              // walk towards the sun: is anything in the way?
      const sx = Math.round(x + SUN[0] / flat * s * stepLen), sy = Math.round(y + SUN[1] / flat * s * stepLen); if (sx < 0 || sy < 0) break;
      if (height[sy * N + sx] > h[i] + s * stepLen * climb + unit * .25) { shade = .55; break; }
    }
    const dirt = 1 + layers(x / unit / 9, y / unit / 9, 3) * .16 + grain(x / unit * 1.1, y / unit * 1.1) * .06;
    const k = (.36 + 1.12 * light * shade) * dirt, g = gloss ** 22 * shine[i] * shade * 255, q = i * 4;
    px[q] = px[q] * k * 1.03 + g; px[q + 1] = px[q + 1] * k + g; px[q + 2] = px[q + 2] * k * .97 + g; px[q + 3] = alpha[i] * 255;
  }
  const result = makeCanvas(N, N); result.getContext('2d').putImageData(out, 0, 0); return result;
}

/* ---------- 4. AIRCRAFT: seen from above, nose pointing down the page ---------- */
// Measurements follow the real span and length. 100 units = the full wingspan.
// body = [half width, nose, tail]   engines = [distance from centre, front, half width, length]
const PLANES = {
  spitfire: { up: 1, camo: 'raf', cols: ['#6d5a3c', '#46502f'], spin: '#c3cbb4', band: '#c3cbb4', yellowEdge: 1, guns: [13.5, 17],
    wing: 'M0 12C18 12 36 9.500 44 4C48 1 48-1.500 45-3C34-8.500 16-10.500 0-10.500Z', tail: 'M0-33C6-33 11-35 13.500-38C13-41.500 8-43 0-43Z',
    body: [4.200, 33, -45], cockpit: [-3, 2.600, 6], mark: [31, 1, 6.500], props: [[0, 34, 14.500]] },
  bf109: { camo: 'mottle', cols: ['#8b9294', '#596266'], spin: '#26292b', nose: '#c99a2c', band: '#dedccf', guns: [9, 13],
    wing: 'M0 11.500L40 7.500C45 7 47 4.500 46.500 1.500C46-2 44-3.500 40-4L0-9Z', tail: 'M0-34L13-36C15-37 15-40 13-41L0-43Z',
    body: [4, 36, -48], cockpit: [-1, 2.400, 5.500], mark: [31, 2, 4.500], props: [[0, 37, 14.500]] },
  stuka: { camo: 'splinter', cols: ['#616b4d', '#3b4634'], spin: '#7c2a22', band: '#dedccf', spats: 14, guns: [18],
    wing: 'M0 12H14L44 7.500C47.500 6.500 48 3 47.500 0C47-3 45-4.500 43-4.500L14-7H0Z', tail: 'M0-33H15C16.500-34 16.500-40 15-41L0-42Z',
    body: [4.200, 33, -45], cockpit: [-3, 2.700, 11], mark: [33, 1.500, 4.800], props: [[0, 34, 15]] },
  fw190: { camo: 'mottle', cols: ['#7d8079', '#4a504c'], spin: '#26292b', nose: '#a5392b', band: '#a5392b', guns: [8, 17], radial: 1,
    wing: 'M0 12L40 8C45 7 47 4 46.500 1C46-2.500 44-4 40-4.500L0-9.500Z', tail: 'M0-34L14-36C16-37 16-40 14-41L0-43Z',
    body: [5, 31, -47], cockpit: [-2, 2.300, 5.500], mark: [31, 2, 4.500], props: [[0, 33, 15.500]] },
  ju88: { camo: 'splinter', cols: ['#6a7656', '#414e3c'], spin: '#23272a', band: '#dedccf', glassNose: 8, gun: 5,
    wing: 'M0 11L17 10.500L44 3.500C48 2.500 49.500 .5 49-1.500C48.500-3.500 46-4 43-4.500L17-8.500L0-10Z', tail: 'M0-36L14-38C16.500-39 16.500-42 14-43L0-45Z',
    body: [3.600, 26, -48], cockpit: [12, 3, 6], engines: [[14, 23, 3.200, 22]], mark: [35, 0, 4.200], props: [[14, 24, 9], [-14, 24, 9]] },
  ju52: { camo: 'plain', cols: ['#a9a998', '#8b8c7e'], spin: '#23272a', band: '#c99a2c', ribs: 1, radial: 1,
    wing: 'M0 10L46 1C48.500 .5 49-1 48.500-3L46-5.500L0-9Z', tail: 'M0-28L17-30C19-31 19-36 17-37L0-38Z',
    body: [3.800, 25, -41], cockpit: [17, 2.800, 2.600], engines: [[14, 17, 3, 12]], mark: [36, -1, 4.200], props: [[0, 27, 7.500], [14, 18, 7.500], [-14, 18, 7.500]] },
  he111: { camo: 'splinter', cols: ['#68745a', '#424f3f'], spin: '#23272a', band: '#dedccf', glassNose: 11, gun: -6,
    wing: 'M0 10H12C26 8.500 42 4 47.500 1C49.500-1 48.500-3 45-4.500C34-8 22-11 12-12H0Z', tail: 'M0-33C8-33 15-35 17-38C16-42 9-44 0-44Z',
    body: [3.900, 27, -47], cockpit: [12, 2.300, 3], engines: [[12, 22, 3, 20]], mark: [35, -2, 4.200], props: [[12, 23, 8], [-12, 23, 8]] },
  gigant: { camo: 'splinter', cols: ['#a68c61', '#74704b'], spin: '#23272a', band: '#dedccf', gun: 1, radial: 1,
    wing: 'M0 8.500H17L47 3.500C49.500 3 50 0 48-2L17-5.500H0Z', tail: 'M0-27L14-28.500C15.500-29 15.500-33 14-33.500L0-34Z',
    body: [4.200, 20, -36], cockpit: [13, 2.500, 1.900], engines: [[9.500, 14.500, 1.700, 10], [16, 14, 1.700, 9], [22.500, 13, 1.700, 9]], mark: [41, .5, 3],
    props: [9.500, 16, 22.500].flatMap((x, i) => [[x, 15 - i * .6, 3], [-x, 15 - i * .6, 3]]) },
  condor: { camo: 'splinter', cols: ['#75838a', '#4d5c64'], spin: '#23272a', band: '#c99a2c', gun: 4, radial: 1,
    wing: 'M0 8L13 7.500L46 1C49 .3 49.500-1.500 47-3L13-8L0-9Z', tail: 'M0-35L15-37C17-38 17-41 15-42L0-43Z',
    body: [3, 29, -47], cockpit: [21, 2.200, 2.200], engines: [[11.500, 17, 2.300, 13], [23.500, 14, 2.300, 12]], mark: [38, -1, 3.300],
    props: [[11.500, 18, 5.500], [-11.500, 18, 5.500], [23.500, 15, 5.500], [-23.500, 15, 5.500]] }
};
const CAMO = {
  raf: ['M-52-2C-40 14-36-14-26-6S-20 18-8 14S-4-8 6-12S14 18 24 12S30-16 40-8S50 6 56 0', 'M-14-44C-8-36 8-46 16-36', 'M-6 34C0 26 2 24 8 26', 'M-6-20C0-26 4-22 8-30'],
  splinter: ['M-50 8L-34 14L-28-2L-44-14Z', 'M-22 26L-10 30L-6-2L-16-14L-24-4Z', 'M-4 34L6 24L4 6L-4 10Z', 'M4 0L14-14L28 2L18 20Z', 'M32 12L46 10L50-8L36-12Z', 'M-6-14L6-20L6-30L-6-24Z', 'M-18-30L-6-32L-8-46L-20-44Z', 'M8-32L16-30L14-46L6-44Z']
};
function camouflage(c, o) {
  c.fillStyle = o.cols[0]; c.fillRect(-60, -60, 120, 120);
  if (o.camo === 'raf') for (const p of CAMO.raf) line(c, o.cols[1], 10.500, p);
  if (o.camo === 'splinter') for (const p of CAMO.splinter) shape(c, o.cols[1], p);
  if (o.camo === 'mottle') { for (let i = 0; i < 26; i++) { const x = chance(i, 3) * 100 - 50, y = chance(i, 9) * 26 - 12; oval(c, x, y, 3 + chance(i, 5) * 5, 2.500 + chance(i, 7) * 3, o.cols[1] + 'b0', i); }
    for (let i = 0; i < 16; i++) oval(c, chance(i, 21) * 28 - 14, -14 - chance(i, 23) * 32, 2.600, 2, o.cols[1] + 'b0', i); }
}
function cross(c, x, y, s) { for (const [col, a, b] of [['#e4e2d8', s, s * .34], ['#1b1c1d', s, s * .19]]) { c.fillStyle = col; c.fillRect(x - a, y - b, a * 2, b * 2); c.fillRect(x - b, y - a, b * 2, a * 2); } }
function roundel(c, x, y, s) { oval(c, x, y, s, s, '#25365f'); oval(c, x, y, s * .45, s * .45, '#9c2f2a'); }   // RAF upper-wing type
function bodyPath([w, n, t], r = .62) { return `M0 ${n}C${w * r} ${n} ${w * .9} ${n - 4} ${w} ${n - 12}C${w * 1.05} ${n - 24} ${w * .95}-10 ${w * .55} ${t + 16}C${w * .4} ${t + 8} ${w * .25} ${t + 2} 0 ${t}C${-w * .25} ${t + 2} ${-w * .4} ${t + 8} ${-w * .55} ${t + 16}C${-w * .95}-10 ${-w * 1.05} ${n - 24} ${-w} ${n - 12}C${-w * .9} ${n - 4} ${-w * r} ${n} 0 ${n}Z`; }
const disc = (x, y, rx, ry) => `M${x - rx} ${y}A${rx} ${ry} 0 1 0 ${x + rx} ${y}A${rx} ${ry} 0 1 0 ${x - rx} ${y}Z`;
function glass(c, y0, y1, w, across, down) {    // panes and frames
  const g = c.createLinearGradient(-w, y1, w, y0); g.addColorStop(0, '#a9c3cb'); g.addColorStop(.45, '#5b7884'); g.addColorStop(1, '#1f3039'); c.fillStyle = g; c.fillRect(-20, y0 - 2, 40, y1 - y0 + 4);
  let p = ''; for (let i = 0; i <= down; i++) p += `M-20 ${y0 + (y1 - y0) * i / down}H20`; for (let i = 0; i <= across; i++) p += `M${-w + 2 * w * i / across} ${y0}V${y1}`; line(c, '#3a4236', .55, p);
}
function planeParts(o) {
  const parts = [], [w, n, t] = o.body, paint = extra => c => { camouflage(c, o); extra?.(c); };
  const add = (path, round, tall, base, paintIt, more) => parts.push({ path, round, tall, base, paint: paintIt, ...more });
  for (const x of o.guns || []) add(`M${x - .45} 8H${x + .45}V${x === 13.500 ? 18 : 14}H${x - .45}Z`, .5, .5, .3, c => { c.fillStyle = '#25282a'; c.fillRect(-60, -60, 120, 120); }, { mirror: 1 });
  if (o.spats) add(disc(o.spats, 13, 2.300, 6.500), 2.300, 2, 0, paint(), { mirror: 1 });
  add(o.tail, 2, 1, .4, paint(c => line(c, '#00000060', .35, 'M-14-39.500H14')), { mirror: 1 });
  add(o.wing, 3.200, 1.900, 0, paint(c => {
    for (const m of [-1, 1]) {
      c.save(); c.scale(m, 1);
      if (o.yellowEdge) line(c, '#b8922f', 1.600, 'M22 11.400C32 10.300 40 7.500 45 3.500');
      if (o.ribs) { let p = ''; for (let x = 4; x < 49; x += 1.300) p += `M${x}-12V12`; line(c, '#00000030', .4, p); }
      let p = ''; for (let x = 7; x < 47; x += 6.500) p += `M${x}-14V14`; line(c, '#0000002c', .3, p); line(c, '#0000003a', .35, 'M0 5L46 1.500M0-2L46-1');
      line(c, '#00000068', .4, 'M6-6.200L26-4.200L44-1.800M26-4V-12M44-2V-8');           // flaps and ailerons
      c.setLineDash([.1, 1.100]); line(c, '#ffffff26', .35, 'M4 6.500L45 2.800M4-.5L45 .3'); c.setLineDash([]);
      for (let i = 0; i < 9; i++) oval(c, 5 + chance(i, 40) * 38, 9 - chance(i, 41) * 5, .7 + chance(i, 42), .4, '#c9c8bc48', -.1);   // chipped paint
      c.restore();
      (o.up ? roundel : cross)(c, o.mark[0] * m, o.mark[1], o.mark[2]);
      for (const [x, y, r] of o.engines || []) { const g = c.createLinearGradient(0, y - 8, 0, -14); g.addColorStop(0, '#0d0d0cb0'); g.addColorStop(1, '#0d0d0c00'); c.fillStyle = g; c.fillRect(x * m - r * .8, -14, r * 1.600, y + 8); }   // exhaust soot
      for (const x of o.guns || []) { const g = c.createLinearGradient(0, 9, 0, -8); g.addColorStop(0, '#0d0d0c90'); g.addColorStop(1, '#0d0d0c00'); c.fillStyle = g; c.fillRect(x * m - .7, -8, 1.400, 17); }
    }
  }), { mirror: 1 });
  for (const [x, y, r, len] of o.engines || []) add(`M${x - r * .7} ${y}H${x + r * .7}C${x + r} ${y - 1} ${x + r} ${y - 4} ${x + r} ${y - 6}L${x + r * .3} ${y - len - 3}H${x - r * .3}L${x - r} ${y - 6}C${x - r} ${y - 4} ${x - r} ${y - 1} ${x - r * .7} ${y}Z`, r, r * 1.050, 1.200, paint(c => {
    for (const m of [-1, 1]) { c.fillStyle = o.radial ? '#1b1d1e' : o.spin; c.fillRect(x * m - 6, y - 1.100, 12, 3); line(c, '#00000070', .4, `M${x * m - 6} ${y - 5}h12`); c.fillStyle = '#0f0f0e80'; c.fillRect(x * m - r, y - 9, r * .5, 4); c.fillRect(x * m + r * .5, y - 9, r * .5, 4); } }), { mirror: 1, shine: .3 });
  add(bodyPath(o.body, o.glassNose || !o.props.some(p => !p[0]) ? .75 : .55), w, w * 1.150, 1, paint(c => {
    if (o.nose) { c.fillStyle = o.nose; c.fillRect(-20, n - 9, 40, 12); }
    c.fillStyle = o.band; c.fillRect(-20, t + 15, 40, 3.400);
    if (o.radial && o.props.some(p => !p[0])) { c.fillStyle = '#17191a'; c.fillRect(-20, n - 1.600, 40, 4); line(c, '#00000070', .4, `M-9 ${n - 9}H9`); }
    let p = ''; for (let y = n - 7; y > t + 6; y -= 6.500) p += `M-9 ${y}H9`; line(c, '#00000038', .3, p);
    if (!o.engines) { for (const m of [-1, 1]) { for (let i = 0; i < 6; i++) oval(c, m * w * .72, n - 8 - i * 1.500, .5, .5, '#1a1512'); const g = c.createLinearGradient(0, n - 14, 0, -12); g.addColorStop(0, '#0d0d0ca0'); g.addColorStop(1, '#0d0d0c00'); c.fillStyle = g; c.fillRect(m * w * .8 - .9, -12, 1.800, n - 2); } }
    if (o.glassNose) glass(c, n - o.glassNose, n + 1, w, 4, 4);
  }), { shine: .22 });
  if (o.props.some(p => !p[0])) add(`M-1.900 ${n - 1}C-1.700 ${n + 2} -.6 ${n + 3.500} 0 ${n + 3.500}C.6 ${n + 3.500} 1.700 ${n + 2} 1.900 ${n - 1}Z`, 1.900, 1.900, 2, c => { c.fillStyle = o.spin; c.fillRect(-9, n - 4, 18, 12); }, { shine: .4 });
  const [cy, cw, cl] = o.cockpit; add(disc(0, cy, cw, cl), cw, cw * .8, w * 1.150, c => glass(c, cy - cl, cy + cl, cw, 2, Math.max(2, Math.round(cl / 1.700))), { shine: .9 });
  if (o.gun != null) { add(`M-.9 ${o.gun - 8}h.6v8h-.6zM.3 ${o.gun - 8}h.6v8h-.6z`, .4, .5, w * 1.500, c => { c.fillStyle = '#17191a'; c.fillRect(-9, -40, 18, 80); }); add(disc(0, o.gun, w * .55, w * .55), w * .55, 1.600, w * 1.100, c => glass(c, o.gun - w * .6, o.gun + w * .6, w * .6, 2, 2), { shine: .9 }); }
  add(`M-.45 ${t - 1}H.45L.6 ${t + 13}H-.6Z`, .5, 6, 1, paint());                         // tail fin
  return parts;
}
const SPR = {};
function bake(name, size, detail = 3) {
  const o = PLANES[name], N = Math.round(size * detail), img = relief(N, N / 104, planeParts(o), o.up);
  SPR[name] = { size, img, White: tint(img, '#fff'), Dark: soften(tint(img, '#05090c'), 7), Halo: soften(tint(img, '#f4efdc'), 9) };
}
function drawSprite(c, name, x, y, rot, mode = '') {
  const s = SPR[name], z = s.size, o = PLANES[name], u = z / 104, k = mode === 'Halo' ? 1.140 : 1;
  c.save(); c.translate(x, y); if (rot) c.rotate(rot);
  c.drawImage(mode ? s[mode] : s.img, -z * k / 2, -z * k / 2, z * k, z * k);
  if (!mode) for (const [px, py, r] of o.props) {                                          // blurred propeller
    const X = (o.up ? -px : px) * u, Y = (o.up ? -py : py) * u, a = calm.matches ? 1 : .55 + Math.random() * .45;
    oval(c, X, Y, r * u, 1.500 * u, '#d8d8cc50'); oval(c, X, Y, r * u * a, .7 * u, '#14161790');
  }
  c.restore();
}

/* ---------- 5. SHIP: a merchant ship for the Atlantic ---------- */
function bakeShip() {
  const fill = col => c => { c.fillStyle = col; c.fillRect(-60, -60, 120, 120); }, deck = '#5d5a50', hatch = '#3b3d3a', grey = '#8b9290';
  const box = (x, y, w, h, tall, col, base = 1) => ({ path: `M${x} ${y}h${w}v${h}h${-w}z`, round: .6, tall, base, paint: fill(col) });
  const ship = relief(330, 330 / 104, [{ path: 'M0-48C5-42 7-34 7-24V34C7 42 4 47 0 47S-7 42-7 34V-24C-7-34-5-42 0-48Z', round: 1, tall: 2, paint: c => { fill('#4a4f4e')(c); shape(c, deck, 'M0-45C4-40 5.800-33 5.800-24V34C5.800 41 3 45.500 0 45.500S-5.800 41-5.800 34V-24C-5.800-33-4-40 0-45Z'); } },
    box(-3.500, -34, 7, 8, 1, hatch, 2), box(-3.500, -23, 7, 8, 1, hatch, 2), box(-3.500, 15, 7, 8, 1, hatch, 2), box(-3.500, 26, 7, 8, 1, hatch, 2), box(-5.500, -10, 11, 18, 4, grey, 2), box(-6.500, -9, 13, 4, 6, '#a3a9a6', 2),
    { path: disc(0, 1, 2, 2.600), round: 1, tall: 9, base: 5, paint: fill('#2a2c2c') }, box(-.4, -25, .8, .8, 12, '#2a2c2c', 2), box(-.4, 24, .8, .8, 12, '#2a2c2c', 2)], 0);
  const k = makeCanvas(140, 330), c = k.getContext('2d'), d = c.createImageData(140, 330);   // wake
  for (let y = 0; y < 330; y++) for (let x = 0; x < 140; x++) {
    const v = Math.abs(x - 70), n = layers(x / 9, y / 13, 3) * .5 + .5, arm = Math.exp(-(((v - 8 - y * .17) / (2.500 + y * .02)) ** 2)), mid = Math.exp(-((v / (6 + y * .02)) ** 2)) * smooth(110, 180, y);
    d.data.set([225, 235, 236, 255 * clamp((arm * .8 + mid) * n * (1 - y / 330) * 1.100, 0, 1)], (y * 140 + x) * 4);
  }
  c.putImageData(d, 0, 0); return { ship, wake: k };
}
let SHIP;
function drawShip(c, x, y) { SHIP ??= bakeShip(); c.save(); c.translate(x, y); c.rotate(.35); c.drawImage(SHIP.wake, -35, -56, 70, 165); c.drawImage(SHIP.ship, -56, -56, 112, 112); c.restore(); }

/* ---------- 6. LANDSCAPES: long strips of land and sea that scroll for ever ---------- */
const THEMES = { malta: { cloud: [255, 255, 255], under: [150, 166, 182], thick: .92 }, desert: { cloud: [255, 247, 232], under: [186, 160, 134], thick: .62 }, storm: { cloud: [164, 176, 184], under: [70, 82, 92], thick: .85 } };
const LAND_H = 1920;
let cr = 0, cg = 0, cb = 0;                     // the colour being mixed
const ink = (r, g, b) => { cr = r; cg = g; cb = b; };
const mix = (r, g, b, t) => { cr += (r - cr) * t; cg += (g - cg) * t; cb += (b - cb) * t; };
const RELIEF = {                                // height of the ground at a point
  malta: (x, y) => layers(x / 240 + 5.300, y / 240, 6, 8),
  desert: (x, y) => { const bend = layers(x / 240 + 9, y / 240, 2, 8) * .7, d = 1 - Math.abs(grain(x / 150 + bend, y / 60 + bend, 32)), e = 1 - Math.abs(grain(x / 52 + bend * 2 + 40, y / 20, 96)); return d * d * .5 + e * e * .05 + layers(x / 240 + 30, y / 240, 5, 8) * .8; },
  storm: (x, y) => { const bend = layers(x / 160 + 3, y / 160, 2, 12) * .9, a = 1 - Math.abs(grain(x / 74 + bend + y / 240, y / 32 + bend, 60)), b = 1 - Math.abs(grain(x / 27 + bend * 2 + 50, y / 15 + bend * 1.500, 128)); return a * a * .5 + b * b * .24 + grain(x / 9, y / 6, 320) * .05; }
};
const SURFACE = {                               // colour of the ground at a point
  malta(x, y, h, slope) {
    const shore = h - .14;
    if (shore < 0) {
      const deep = -shore; ink(74, 160, 158); mix(32, 112, 138, smooth(0, .07, deep)); mix(15, 70, 104, smooth(.05, .4, deep));
      const chop = grain(x / 13 + y / 60, y / 5, 384) * .6 + grain(x / 5 + 30, y / 3, 640) * .4, k = 1 + chop * .16; cr *= k; cg *= k; cb *= k;
      if (chop > .42) mix(214, 232, 232, (chop - .42) * 1.100);
      const foam = smooth(.02, .002, deep) * (.45 + grain(x / 6, y / 6, 320) * .9); if (foam > 0) mix(236, 242, 236, Math.min(.9, foam));
      return;
    }
    const patch = grain(x / 48 + 8, y / 48, 40) + grain(x / 14, y / 12, 160) * .5;
    ink(206, 188, 146); const inland = smooth(.012, .035, shore); mix(168, 150, 106, inland); mix(104, 106, 66, inland * smooth(-.1, .45, patch));
    const wx = x + grain(x / 40, y / 40, 48) * 14, wy = y + grain(x / 40 + 9, y / 40, 48) * 12, fx = Math.floor(wx / 26), fy = Math.floor(wy / 16) % 120, seed = chance(fx, fy);   // walled fields
    if (shore > .04) { const t = smooth(.04, .06, shore); if (seed < .35) mix(142, 138, 82, .6 * t); else if (seed < .55) mix(184, 158, 104, .6 * t); else if (seed < .65) mix(116, 92, 62, .6 * t); const ex = wx - Math.floor(wx / 26) * 26, ey = wy - Math.floor(wy / 16) * 16; if (ex < 1 || ey < 1) mix(214, 200, 166, .5 * t);
      if (seed > .9) { const hx = Math.floor(x / 6), hy = Math.floor(y / 5), bx = Math.floor(x) % 6, by = Math.floor(y) % 5, size = chance(hx, hy); if (size > .35) { if (bx < 2 + size * 3 && by < 2 + size * 2) mix(222 - size * 30, 206 - size * 36, 172 - size * 50, .85 * t); else if (bx < 3 + size * 3 && by < 3 + size * 2) mix(74, 64, 46, .5 * t); } } }   // houses
    const k = 1 + clamp(slope * 20, -.5, .4) + grain(x / 3, y / 3, 640) * .12; cr *= k; cg *= k; cb *= k;
  },
  desert(x, y, h, slope) {
    ink(178, 138, 94); mix(200, 162, 114, smooth(.3, .8, h)); const rock = layers(x / 160 + 70, y / 160, 5, 12), r = smooth(.2, .32, rock); mix(118, 88, 62, r * .85); if (r > 0) { const k = 1 + grain(x / 7, y / 7, 280) * .4 * r; cr *= k; cg *= k; cb *= k; }
    if (grain(x / 5 + 12, y / 5, 384) > .62 && r < .4) mix(92, 88, 54, .7);                                         // scrub
    const road = x - 250 - 90 * Math.sin(y * TAU / LAND_H) - 26 * Math.sin(y * TAU / LAND_H * 3); if (Math.abs(Math.abs(road) - 3) < 1.100) mix(134, 98, 62, .5);   // wheel tracks
    const k = 1 + clamp(slope * 8.500, -.32, .24) + grain(x / 3, y / 3, 640) * .06; cr *= k; cg *= k; cb *= k;
  },
  storm(x, y, h, slope) {
    ink(26, 50, 63); mix(62, 94, 106, smooth(.35, .75, h)); const k = 1 + clamp(slope * 3.400, -.4, .38); cr *= k; cg *= k; cb *= k;
    const cap = smooth(.62, .76, h + grain(x / 70, y / 70, 27) * .1 + grain(x / 6, y / 4, 480) * .1); if (cap > 0) mix(206, 218, 220, cap * .75);
  }
};
// A generator: it can pause between rows, so later stages are made while you play
function* buildScene(name, S) {
  const T = THEMES[name], hgt = new Float32Array(W * LAND_H), f = RELIEF[name], paint = SURFACE[name];
  for (let y = 0; y < LAND_H; y++) { for (let x = 0; x < W; x++) hgt[y * W + x] = f(x, y); if (y % 8 === 7) yield; }
  const k = makeCanvas(W, LAND_H), c = k.getContext('2d'), d = c.createImageData(W, LAND_H), p = d.data;
  for (let y = 0; y < LAND_H; y++) {
    const up = ((y + LAND_H - 1) % LAND_H) * W, dn = ((y + 1) % LAND_H) * W;
    for (let x = 0; x < W; x++) { const l = Math.max(0, x - 1), r = Math.min(W - 1, x + 1); paint(x, y, hgt[y * W + x], hgt[y * W + r] - hgt[y * W + l] + hgt[dn + x] - hgt[up + x]); const q = (y * W + x) * 4; p[q] = cr; p[q + 1] = cg; p[q + 2] = cb; p[q + 3] = 255; }
    if (y % 8 === 7) yield;
  }
  c.putImageData(d, 0, 0); S.land = k; S.clouds = [];
  for (let i = 0; i < 3; i++) { yield* buildCloud(T, i, S.clouds); }
}

/* ---------- 7. CLOUDS ---------- */
function* buildCloud(T, i, list) {
  const w = 340, h = 250, den = new Float32Array(w * h), k = makeCanvas(w, h), c = k.getContext('2d'), d = c.createImageData(w, h);
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) { const r = Math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)); den[y * w + x] = layers(x / 80 + i * 31, y / 70 + i * 13, 5) * .75 + .52 - r * 1.050; } if (y % 8 === 7) yield; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) {
    const v = den[y * w + x], s = den[Math.max(0, y - 9) * w + Math.max(0, x - 9)], lit = clamp(.62 + (v - s) * 1.500 + (v - .2) * .35, 0, 1), a = smooth(0, .36, v) * T.thick, q = (y * w + x) * 4;
    for (let j = 0; j < 3; j++) d.data[q + j] = T.under[j] + (T.cloud[j] - T.under[j]) * lit; d.data[q + 3] = a * 255; } if (y % 8 === 7) yield; }
  c.putImageData(d, 0, 0); list.push({ img: k, shadow: soften(tint(k, '#04101a'), 6) });
}
const SCENE = {};
function prepare(name, ms = Infinity) {         // work on a scene for up to `ms` milliseconds
  const S = SCENE[name] ??= { name }; if (S.ready) return S; S.job ??= buildScene(name, S);
  const end = performance.now() + ms; while (performance.now() < end) if (S.job.next().done) { S.ready = true; S.job = null; break; }
  return S;
}

/* ---------- 8. FIRE, SMOKE AND TRACER ---------- */
const FX = { smoke: [], steam: [], fire: [] };
function bakeEffects() {
  for (let i = 0; i < 4; i++) for (const kind in FX) {
    const n = 96, k = makeCanvas(n, n), c = k.getContext('2d'), d = c.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - 48, y - 48) / 48, v = layers(x / 24 + i * 9, y / 24 + 50, 4) * .6 + .85 - r * 1.150, l = clamp(.55 + layers(x / 24 + i * 9 - .2, y / 24 + 49.800, 3) * -.5 - (x + y - 96) / 260, 0, 1), q = (y * n + x) * 4;
      if (kind === 'fire') { const heat = clamp(v * 1.250, 0, 1); d.data.set([smooth(0, .4, heat) * 175 + 80, smooth(.15, .85, heat) * 215 + 18, smooth(.6, 1, heat) * 200 + 8, smooth(0, .3, v) * 255], q); }
      else { const s = kind === 'smoke' ? 26 + l * 62 : 176 + l * 79; d.data.set([s, s, s * 1.020, smooth(0, .5, v) * 235], q); }
    }
    c.putImageData(d, 0, 0); FX[kind].push(k);
  }
  const glow = (w, h, stops, tail) => { const k = makeCanvas(w, h), c = k.getContext('2d'); if (tail) { const g = c.createLinearGradient(0, 0, 0, h / 2); g.addColorStop(0, '#ff5a2000'); g.addColorStop(1, '#ff7a30e0'); c.fillStyle = g; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2 + 8, h / 2); c.lineTo(w / 2 - 8, h / 2); c.fill(); } const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); for (const [a, b] of stops) g.addColorStop(a, b); c.fillStyle = g; c.fillRect(0, 0, w, h); return k; };
  FX.flash = glow(128, 128, [[0, '#fffdf0'], [.18, '#ffe9a8d0'], [.5, '#ff9a4050'], [1, '#ff700000']]);
  FX.shell = glow(48, 120, [[0, '#ffffff'], [.24, '#fff2c0'], [.38, '#ff6a2c'], [.58, '#d0200c'], [.68, '#3a0502c0'], [1, '#1a020000']], 1);
  const k = FX.tracer = makeCanvas(18, 84), c = k.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 84); g.addColorStop(0, '#fffbe6'); g.addColorStop(.4, '#ffd36a'); g.addColorStop(1, '#ff8a2000');
  c.globalAlpha = .4; oval(c, 9, 38, 8, 38, '#6b2a00'); c.globalAlpha = 1; c.fillStyle = g; c.beginPath(); c.ellipse(9, 42, 4, 41, 0, 0, TAU); c.fill();
}
