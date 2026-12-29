// Painted surfaces for things people made: crinkled foil, woven straps, riveted panels, wire mesh. All drawn here.
import * as THREE from 'three';
import { createRng } from '../sim/math.js';

const TAU = Math.PI * 2;
const canvas = (w, h, f) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  f(c.getContext('2d'), w, h);
  return c;
};
const texture = (c, { color = true, repeat } = {}) => {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
};
/** Foil that has been folded, wrapped and taped: facets, each tilted its own way. */
function foil() {
  const N = 256, rng = createRng(5), pts = Array.from({ length: 90 }, () => [rng() * N, rng() * N, rng() * TAU, 0.4 + rng() * 0.6]), img = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let best = 1e9, p = pts[0];
    for (const q of pts) {
      let dx = Math.abs(x - q[0]), dy = Math.abs(y - q[1]);
      dx = Math.min(dx, N - dx);
      dy = Math.min(dy, N - dy);
      const d = dx * dx + dy * dy;
      if (d < best) [best, p] = [d, q];
    }
    const wrap = (d) => ((d + N * 1.5) % N) - N / 2, v = 128 + (Math.cos(p[2]) * wrap(x - p[0]) + Math.sin(p[2]) * wrap(y - p[1])) * p[3] * 4.5;
    img.set([v, v, v, 255], (y * N + x) * 4);
  }
  return canvas(N, N, (q) => q.putImageData(new ImageData(img, N, N), 0, 0));
}
/** Straps woven over and under each other. */
const weave = (bump) => canvas(128, 128, (q) => {
  q.fillStyle = bump ? '#000' : '#5a3214';
  q.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const over = (i + j) % 2, [x, y, w, h] = over ? [i * 32 - 2, j * 32 + 4, 36, 24] : [i * 32 + 4, j * 32 - 2, 24, 36];
    const g = over ? q.createLinearGradient(x, 0, x + w, 0) : q.createLinearGradient(0, y, 0, y + h);
    for (const [k, c] of bump ? [[0, '#333'], [0.5, '#fff'], [1, '#333']] : [[0, '#b8651f'], [0.5, '#ffa850'], [1, '#b8651f']]) g.addColorStop(k, c);
    q.fillStyle = g;
    q.fillRect(x, y, w, h);
    q.fillStyle = bump ? '#0004' : '#6a360f66';
    for (let k = 4; k < 24; k += 5) over ? q.fillRect(x, y + k, w, 1.5) : q.fillRect(x + k, y, 1.5, h);
  }
});
/** Crossed wires with nothing between them. */
const mesh = () => canvas(128, 128, (q) => {
  q.clearRect(0, 0, 128, 128);
  for (const [w, c] of [[17, '#5d636c'], [10, '#aeb5be'], [4, '#eef2f6']]) {
    q.strokeStyle = c;
    q.lineWidth = w;
    for (const s of [-1, 1]) for (let i = -1; i <= 2; i++) {
      q.beginPath();
      q.moveTo(i * 64 - 8 * s, s > 0 ? -8 : 136);
      q.lineTo(i * 64 + 136, s > 0 ? 136 : -8);
      q.stroke();
    }
  }
});
/** The plate across the back: rivets, stripes, labels, screw heads, and wear where boots have been. */
const plate = (bump) => canvas(1024, 320, (q, w, h) => {
  const rng = createRng(9), ink = (c, b) => (bump ? b : c), text = (s, x, y, size, c, align = 'center') => {
    q.font = `800 ${size}px "Barlow Condensed", sans-serif`;
    q.textAlign = align;
    q.fillStyle = ink(c, '#909090');
    q.fillText(s, x, y);
  };
  q.fillStyle = ink('#aab0b8', '#808080');
  q.fillRect(0, 0, w, h);
  if (!bump) for (let i = 0; i < 1500; i++) { q.fillStyle = `rgba(${rng() < 0.5 ? '40,44,50' : '240,244,250'},${rng() * 0.09})`; q.fillRect(rng() * w, rng() * h, 10 + rng() * 90, 1 + rng() * 2); }
  // Hazard stripes top and bottom.
  for (const y of [0, h - 34]) {
    q.save();
    q.beginPath();
    q.rect(0, y, w, 34);
    q.clip();
    q.fillStyle = ink('#f2b01e', '#8c8c8c');
    q.fillRect(0, y, w, 34);
    q.fillStyle = ink('#17181c', '#7c7c7c');
    for (let x = -60; x < w; x += 72) { q.beginPath(); q.moveTo(x, y + 34); q.lineTo(x + 36, y + 34); q.lineTo(x + 72, y); q.lineTo(x + 36, y); q.fill(); }
    q.restore();
  }
  // Three panels with seams, and a number plate in the middle.
  for (const [x, pw] of [[18, 250], [286, 452], [756, 250]]) {
    q.strokeStyle = ink('#4a5058', '#202020');
    q.lineWidth = 5;
    q.strokeRect(x, 48, pw, h - 96);
    for (let i = 0; i <= 5; i++) for (const y of [60, h - 60]) {
      q.fillStyle = ink('#dfe5ec', '#ffffff');
      q.beginPath();
      q.arc(x + 14 + ((pw - 28) * i) / 5, y, 6, 0, TAU);
      q.fill();
    }
  }
  q.fillStyle = ink('#f4f1e6', '#a0a0a0');
  q.fillRect(318, 84, 388, 150);
  text('BEAR 13', 512, 190, 122, '#b3202a');
  text('OFFICIAL MOON BUGGY', 512, 226, 30, '#22262c');
  text('OXYGEN', 143, 112, 38, '#22262c');
  text('NO STEP', 143, 236, 34, '#b3202a');
  text('ROCKET', 881, 112, 38, '#22262c');
  text('HOT!', 881, 236, 44, '#b3202a');
  for (const [x, c] of [[143, '#2a7ac0'], [881, '#e0651a']]) {
    q.fillStyle = ink(c, '#a8a8a8');
    q.beginPath();
    q.arc(x, 162, 34, 0, TAU);
    q.fill();
    text(x < 500 ? 'O₂' : '▲', x, 177, 40, '#ffffff');
  }
});

const PAW = [[0, 0.3, 0.42, 0.32], [-0.52, -0.12, 0.16, 0.21], [-0.19, -0.42, 0.16, 0.23], [0.19, -0.42, 0.16, 0.23], [0.52, -0.12, 0.16, 0.21]];
const paw = (q, x, y, k, c) => {
  q.fillStyle = c;
  for (const [a, b, rx, ry] of PAW) { q.beginPath(); q.ellipse(x + a * k, y + b * k, rx * k, ry * k, 0, 0, TAU); q.fill(); }
};
const letters = (q, s, x, y, size, c, spin = 0) => {
  q.save();
  q.translate(x, y);
  q.rotate(spin);
  q.font = `800 ${size}px "Barlow Condensed", sans-serif`;
  q.textAlign = 'center';
  q.textBaseline = 'middle';
  q.fillStyle = c;
  q.fillText(s, 0, 0);
  q.restore();
};
/**
 * The skin of a ship, rolled out flat: `w` goes once round it, `h` along it. Plates in slightly different whites with
 * seams and rivets, streaks where the weather has run down it, and then whatever `more` paints on.
 */
const skin = (w, h, { cols, rows, seed, run = false }, more, bump) => canvas(w, h, (q) => {
  const rng = createRng(seed), cw = w / cols, rh = h / rows, tone = (v) => `rgb(${v},${v + 1},${v + 3})`;
  q.fillStyle = bump ? '#999' : '#e4e7ea';
  q.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    // Now and then two plates are one.
    const wide = rng() < 0.3 && i < cols - 1 ? 2 : 1, x = i * cw, y = j * rh, a = rng();
    q.fillStyle = bump ? `rgb(${[0, 1, 2].map(() => 148 + Math.round(a * 14)).join()})` : a > 0.955 ? '#3a3f47' : a > 0.9 ? '#aeb5bd' : tone(214 + Math.round(a * 26));
    q.fillRect(x, y, cw * wide, rh);
    q.strokeStyle = bump ? '#303030' : '#8a919a';
    q.lineWidth = bump ? 5 : 2.5;
    q.strokeRect(x, y, cw * wide, rh);
    q.fillStyle = bump ? '#f4f4f4' : '#a4abb3';
    const n = Math.max(2, Math.round((cw * wide) / 26)), m = Math.max(2, Math.round(rh / 26));
    for (let k = 0; k <= n; k++) for (const yy of [y + 8, y + rh - 8]) { q.beginPath(); q.arc(x + 8 + ((cw * wide - 16) * k) / n, yy, 2.4, 0, TAU); q.fill(); }
    for (let k = 1; k < m; k++) for (const xx of [x + 8, x + cw * wide - 8]) { q.beginPath(); q.arc(xx, y + (rh * k) / m, 2.4, 0, TAU); q.fill(); }
    if (wide > 1) i++;
  }
  if (!bump) for (let i = 0; i < 420; i++) {
    const x = rng() * w, y = rng() * h, l = 30 + rng() * 170, t = 1 + rng() * 3;
    q.fillStyle = `rgba(${rng() < 0.6 ? '88,80,70' : '255,255,255'},${rng() * 0.1})`;
    run ? q.fillRect(x, y, t, l) : q.fillRect(x, y, l * 0.4, t);
  }
  more?.(q, bump, rng);
});
/** His ship: her name and his paw down both sides, a red sash, warnings by the hatches, and soot at the back. (Round it goes from her belly up her left side and over.) */
const hullPaint = (bump) => skin(2048, 2048, { cols: 16, rows: 10, seed: 21 }, (q, b, rng) => {
  const w = 2048, h = 2048, c = (color) => (b ? '#a4a4a4' : color);
  q.fillStyle = c('#c42a2c');
  q.fillRect(0, h * 0.33, w, 60);
  q.fillStyle = c('#20242b');
  q.fillRect(0, h * 0.33 + 74, w, 16);
  for (const [x, spin] of [[w * 0.25, Math.PI / 2], [w * 0.75, -Math.PI / 2]]) {
    const s = Math.sign(spin);
    q.fillStyle = c('#e9ecee');
    q.fillRect(x - 130, h * 0.42, 260, h * 0.42);
    letters(q, 'BEAR ONE', x + s * 24, h * 0.63, 218, c('#1d2a4a'), spin);
    letters(q, 'NORTH POLE  •  MOON  •  NORTH POLE', x - s * 90, h * 0.63, 42, c('#c42a2c'), spin);
    q.save();
    q.translate(x, h * 0.24);
    q.rotate(spin);
    q.fillStyle = c('#1d2a4a');
    q.beginPath();
    q.arc(0, 0, 100, 0, TAU);
    q.fill();
    paw(q, 0, 10, 80, c('#ffffff'));
    q.restore();
  }
  for (const [x, y, s] of [[0.06, 0.2, 'VENT'], [0.42, 0.62, 'RESCUE ▸'], [0.58, 0.8, 'NO STEP'], [0.92, 0.7, 'FUEL'], [0.44, 0.86, 'O₂']]) {
    q.strokeStyle = c('#c42a2c');
    q.lineWidth = 4;
    q.strokeRect(x * w - 46, y * h - 26, 92, 52);
    letters(q, s, x * w, y * h, 25, c('#c42a2c'));
  }
  if (!b) {
    const g = q.createLinearGradient(0, h, 0, h * 0.8);
    g.addColorStop(0, 'rgba(38,30,26,0.85)');
    g.addColorStop(1, 'rgba(38,30,26,0)');
    q.fillStyle = g;
    q.fillRect(0, h * 0.8, w, h * 0.2);
    for (let i = 0; i < 90; i++) { q.fillStyle = `rgba(40,30,24,${rng() * 0.25})`; q.fillRect(rng() * w, h * (0.8 + rng() * 0.1), 3 + rng() * 8, h * 0.2); }
  }
}, bump);
/** The big rocket's: taller plates, streaked by melting frost, his name down the front in letters as tall as he is. */
const rocketPaint = (bump) => skin(1024, 2048, { cols: 12, rows: 14, seed: 33, run: true }, (q, b) => {
  const c = (color) => (b ? '#a4a4a4' : color);
  for (const x of [0, 512, 1024]) {
    [...'BEAR'].forEach((l, i) => letters(q, l, x, 700 + i * 235, 270, c('#c42a2c')));
    q.save();
    q.translate(x, 420);
    q.scale(0.5, 1);
    paw(q, 0, 0, 150, c('#1d2a4a'));
    q.restore();
  }
  for (const y of [60, 1940]) for (let x = 0; x < 1024; x += 16) { q.fillStyle = b ? '#fff' : '#c4cad0'; q.fillRect(x, y, 7, 90); }
}, bump);
/** A wall of switches, dials and little screens, all lit. `glow` paints only what shines. */
const consolePaint = (glow) => canvas(512, 160, (q, w, h) => {
  const rng = createRng(12), hues = ['#7dff8a', '#ffd36a', '#ff5a4a', '#6ac8ff', '#ffffff'];
  q.fillStyle = glow ? '#000' : '#23272e';
  q.fillRect(0, 0, w, h);
  for (const [x, c] of [[14, '#0c5a3a'], [396, '#0c3f66']]) {
    q.fillStyle = glow ? c : '#0a1512';
    q.fillRect(x, 12, 102, 72);
    q.strokeStyle = x < 100 ? '#7dffb0' : '#8fd8ff';
    q.lineWidth = 3;
    q.beginPath();
    for (let i = 0; i <= 94; i += 3) q.lineTo(x + 4 + i, 48 + Math.sin(i * 0.16 + x) * 20 * Math.sin(i * 0.033));
    q.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = 152 + i * 52, y = 46;
    q.fillStyle = glow ? '#3a3420' : '#0c0e11';
    q.beginPath();
    q.arc(x, y, 22, 0, TAU);
    q.fill();
    q.strokeStyle = glow ? '#c8b070' : '#d8dce0';
    q.lineWidth = 2.5;
    q.stroke();
    q.strokeStyle = '#ff6a3a';
    q.beginPath();
    q.moveTo(x, y);
    q.lineTo(x + Math.cos(i * 1.7 + 3) * 17, y + Math.sin(i * 1.7 + 3) * 17);
    q.stroke();
  }
  for (let j = 0; j < 2; j++) for (let i = 0; i < 21; i++) {
    const x = 16 + i * 23.5, y = 98 + j * 30, on = rng() < 0.62, c = hues[(rng() * 5) | 0];
    if (!glow) { q.fillStyle = '#b9bfc6'; q.fillRect(x, y, 13, 20); }
    q.fillStyle = on ? c : glow ? '#000' : '#4a5058';
    q.fillRect(x + 2, y + 2, 9, 7);
  }
});

const kept = new Map();
const once = (name, f) => kept.get(name) ?? (kept.set(name, f()), kept.get(name));
const std = (o) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
/** What the ship, the rocket and the lander are finished in. */
export const shipSkins = () => once('ships', () => {
  const both = (paint) => ({ map: texture(paint(false)), bumpMap: texture(paint(true), { color: false }) });
  return {
    hull: std({ ...both(hullPaint), bumpScale: 2.5, roughness: 0.42, metalness: 0.12 }),
    rocket: std({ ...both(rocketPaint), bumpScale: 2.5, roughness: 0.48, metalness: 0.08 }),
    console: std({ map: texture(consolePaint(false)), emissiveMap: texture(consolePaint(true)), emissive: '#ffffff', emissiveIntensity: 1.7, roughness: 0.6 }),
  };
});
/** A set of its own for whoever asks, so that one can get dirty without the others: `dusty(k)` greys them all, 0 to 1. */
export function fabrics() {
  const tex = (name, f) => once(name, f);
  const crinkle = tex('foil', () => texture(foil(), { color: false }));
  const gold = std({ color: '#f0b23e', metalness: 0.92, roughness: 0.27, bumpMap: crinkle, bumpScale: 1.8 }), silver = std({ color: '#d4dae2', metalness: 0.92, roughness: 0.25, bumpMap: crinkle, bumpScale: 1.8 });
  const strap = std({ map: tex('weave', () => texture(weave(false))), bumpMap: tex('weaveB', () => texture(weave(true), { color: false })), bumpScale: 3, roughness: 0.85 });
  const panel = std({ map: tex('plate', () => texture(plate(false))), bumpMap: tex('plateB', () => texture(plate(true), { color: false })), bumpScale: 4, metalness: 0.45, roughness: 0.42 });
  const wire = std({ map: tex('mesh', () => texture(mesh(), { repeat: [22, 3] })), alphaTest: 0.35, metalness: 0.75, roughness: 0.35 });
  const all = [gold, silver, strap, panel, wire].map((m) => ({ m, c: m.color.clone(), r: m.roughness, k: m.metalness })), grey = new THREE.Color('#8f8b84');
  return {
    gold, silver, strap, panel, wire,
    dusty(k) {
      for (const o of all) {
        o.m.color.copy(o.c).lerp(grey, k * 0.62);
        o.m.roughness = o.r + (0.95 - o.r) * k * 0.7;
        o.m.metalness = o.k * (1 - k * 0.55);
      }
    },
  };
}
