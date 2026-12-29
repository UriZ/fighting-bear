// The buggy's instruments: a radar, speed, height, compass, rocket and air, drawn on one canvas shared by the screen in
// front of him and the one on the back of his seat, which is the one we see. Everything on them is true.
import * as THREE from 'three';
import { BUGGY, PLAYER, RIDE } from '../sim/tuning.js';

const TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp;
export const RANGE = 60;
/** What the instruments say. Blips are where things are from her: `x` to his right and `y` straight ahead, 0 to 1 of the radar's range. */
export function readings(sim, floor) {
  const p = sim.player, h = p.heading, s = Math.sin(h), c = Math.cos(h), blips = [];
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - p.x, dz = e.z - p.z, x = (-dx * c + dz * s) / RANGE, y = (dx * s + dz * c) / RANGE, d = Math.hypot(x, y);
    // Further off than she can see: on the rim, so he knows which way.
    blips.push({ x: d > 1 ? x / d : x, y: d > 1 ? y / d : y, big: !!e.def.boss });
  }
  const speed = Math.hypot(p.vx, p.vz);
  return {
    speed: Math.round(speed * 3.6), rush: clamp(speed / BUGGY.boost, 0, 1), height: Math.max(0, p.y - floor),
    // Where home is from the way she's facing: 0 straight ahead, more to the right.
    bearing: Math.atan2(-Math.sin(h), -Math.cos(h)), rocket: clamp(1 - Math.max(0, p.dashCd ?? 0) / RIDE.dashCooldown, 0, 1), firing: p.boost > 0,
    air: clamp(p.hp / PLAYER.hp, 0, 1), flying: !p.grounded, blips,
  };
}
const IDLE = { speed: 0, rush: 0, height: 0, bearing: 0, rocket: 1, firing: false, air: 1, flying: false, blips: [] };

const W = 512, HH = 224;
export class Dash {
  constructor() {
    const c = document.createElement('canvas');
    [c.width, c.height] = [W, HH];
    this.q = c.getContext('2d');
    this.map = new THREE.CanvasTexture(c);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    this.material = new THREE.MeshBasicMaterial({ map: this.map, color: new THREE.Color(1.5, 1.5, 1.5), fog: false });
    this.wait = 0;
    this.draw(IDLE, 0);
  }
  /** Twenty times a second is plenty for a needle. */
  update(dt, t, get) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.05;
    this.draw(get ? get() : IDLE, t);
  }
  draw(r, t) {
    const { q } = this, text = (s, x, y, size, color, align = 'center') => {
      q.font = `700 ${size}px "Barlow Condensed", sans-serif`;
      q.fillStyle = color;
      q.textAlign = align;
      q.fillText(s, x, y);
    }, line = (color, w, f) => {
      q.strokeStyle = color;
      q.lineWidth = w;
      q.beginPath();
      f();
      q.stroke();
    };
    q.fillStyle = '#04100e';
    q.fillRect(0, 0, W, HH);
    // Radar.
    const [cx, cy, R] = [108, 112, 96];
    q.fillStyle = '#062a1c';
    q.beginPath();
    q.arc(cx, cy, R, 0, TAU);
    q.fill();
    const a = (t * 2.4) % TAU;
    for (let i = 0; i < 14; i++) {
      q.fillStyle = `rgba(90,255,150,${0.34 * (1 - i / 14)})`;
      q.beginPath();
      q.moveTo(cx, cy);
      q.arc(cx, cy, R, a - (i + 1) * 0.07, a - i * 0.07);
      q.fill();
    }
    for (const k of [1, 0.66, 0.33]) line('#3fd48a', k === 1 ? 5 : 2, () => q.arc(cx, cy, R * k, 0, TAU));
    line('#2a9a64', 2, () => { q.moveTo(cx - R, cy); q.lineTo(cx + R, cy); q.moveTo(cx, cy - R); q.lineTo(cx, cy + R); });
    for (const b of r.blips) {
      q.fillStyle = b.big ? '#ff4a3a' : '#e6ff5a';
      q.beginPath();
      q.arc(cx + b.x * R * 0.9, cy - b.y * R * 0.9, (b.big ? 15 : 8) * (0.85 + 0.15 * Math.sin(t * 9)), 0, TAU);
      q.fill();
    }
    q.fillStyle = '#fff';
    q.beginPath();
    q.moveTo(cx, cy - 11);
    q.lineTo(cx + 8, cy + 9);
    q.lineTo(cx - 8, cy + 9);
    q.fill();
    // Speed: a dial with a needle.
    const [sx, sy] = [300, 118], from = Math.PI * 0.8, span = Math.PI * 1.4;
    line('#1d4a58', 13, () => q.arc(sx, sy, 76, from, from + span));
    line(r.firing ? '#ff8a3a' : '#5fd8ff', 13, () => q.arc(sx, sy, 76, from, from + Math.max(0.02, span * r.rush)));
    for (let i = 0; i <= 7; i++) { const b = from + (span * i) / 7; line('#cfe8f0', 3, () => { q.moveTo(sx + Math.cos(b) * 58, sy + Math.sin(b) * 58); q.lineTo(sx + Math.cos(b) * 67, sy + Math.sin(b) * 67); }); }
    const n = from + span * r.rush;
    line('#ff5a3a', 5, () => { q.moveTo(sx, sy); q.lineTo(sx + Math.cos(n) * 62, sy + Math.sin(n) * 62); });
    text(String(r.speed), sx, sy + 60, 50, '#ffffff');
    text('KM/H', sx, sy + 82, 20, '#8fc4d2');
    // On the right: height, rocket and air.
    text('HEIGHT', 404, 32, 20, '#8fc4d2', 'left');
    text(`${r.height < 0.3 ? 0 : r.height.toFixed(r.height < 10 ? 1 : 0)} m`, 404, 74, 44, r.flying ? '#ffe27a' : '#ffffff', 'left');
    for (const [name, k, y, color] of [['ROCKET', r.rocket, 104, '#ff9a4a'], ['AIR', r.air, 156, r.air < 0.3 && Math.sin(t * 12) > 0 ? '#ff2a1a' : '#7dffb0']]) {
      text(name, 404, y, 20, '#8fc4d2', 'left');
      q.fillStyle = '#123038';
      q.fillRect(404, y + 7, 94, 17);
      q.fillStyle = color;
      q.fillRect(404, y + 7, 94 * k, 17);
    }
    // Which way is home.
    line('#ffb45a', 5, () => { const b = -Math.PI / 2 + r.bearing; q.moveTo(451 - Math.cos(b) * 13, 203 - Math.sin(b) * 13); q.lineTo(451 + Math.cos(b) * 15, 203 + Math.sin(b) * 15); q.arc(451 + Math.cos(b) * 15, 203 + Math.sin(b) * 15, 2, 0, TAU); });
    text('HOME', 404, 210, 18, '#ffb45a', 'left');
    this.map.needsUpdate = true;
  }
}
