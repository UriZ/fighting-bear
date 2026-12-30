// The gang from the pine forest: buck-toothed marmots who tunnel under the snow, squirrels with tufted ears and wicked
// eyes, and the Marmot King in his crown of pine cones. All sculpted standing up; to run they drop on all fours.
import * as THREE from 'three';
import { CHIEF, ENEMY, SQUIRREL } from '../sim/tuning.js';
import { coneGeometry, coneMaterial } from './forestworld.js';
import { compact, furMaterials, glow } from './materials.js';
import { Rig } from './rig.js';
import { ball, both, limb, sculpt } from './sculpt.js';
import { bevelBox } from './wear.js';

const { damp, smoothstep: step, lerp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const memo = {};
const once = (k, f) => (memo[k] ??= f());

const skeleton = (o) => [
  { name: 'hips', pos: o.hips },
  { name: 'chest', parent: 'hips', pos: o.chest },
  { name: 'neck', parent: 'chest', pos: o.neck },
  { name: 'head', parent: 'neck', pos: o.head },
  { name: 'jaw', parent: 'head', pos: o.jaw },
  ...o.tail.map((pos, i) => ({ name: `t${i}`, parent: i ? `t${i - 1}` : 'hips', pos })),
  ...['L', 'R'].flatMap((s) => {
    const m = ([x, y, z]) => [s === 'L' ? x : -x, y, z];
    return [
      { name: `arm${s}`, parent: 'chest', pos: m(o.arm) },
      { name: `fore${s}`, parent: `arm${s}`, pos: m(o.fore) },
      { name: `hand${s}`, parent: `fore${s}`, pos: m(o.hand) },
      { name: `thigh${s}`, parent: 'hips', pos: m(o.thigh) },
      { name: `shin${s}`, parent: `thigh${s}`, pos: m(o.shin) },
      { name: `foot${s}`, parent: `shin${s}`, pos: m(o.foot) },
    ];
  }),
];

const MOUTH = '#5e1018';
const MARMOTS = {
  bones: skeleton({
    hips: [0, 0.32, 0], chest: [0, 0.62, 0.02], neck: [0, 0.82, 0.04], head: [0, 0.93, 0.08], jaw: [0, 0.9, 0.18],
    arm: [0.21, 0.74, 0.07], fore: [0.36, 0.56, 0.12], hand: [0.36, 0.42, 0.3], thigh: [0.17, 0.3, 0.02], shin: [0.25, 0.2, 0.2], foot: [0.2, 0.06, 0.06],
    tail: [[0, 0.16, -0.24], [0, 0.13, -0.42]],
  }),
  shapes() {
    const B = '#8a6a48', D = '#4a3424', O = '#c08a50', G = '#8f8579';
    return [
      ball('hips', [0, 0.33, -0.03], [0.33, 0.31, 0.31], { color: B }),
      ball('chest', [0, 0.62, 0.0], [0.27, 0.27, 0.24], { color: B }),
      ball('hips', [0, 0.36, 0.13], [0.22, 0.25, 0.18], { color: O }),
      limb('neck', [0, 0.74, 0.02], [0, 0.92, 0.07], 0.21, 0.17, { color: G }),
      ball('head', [0, 0.985, 0.1], [0.185, 0.155, 0.195], { color: D, fur: 0.6 }),
      ...both(ball('head', [0.105, 0.925, 0.17], [0.1, 0.095, 0.11], { color: G, fur: 0.9 })),
      ball('head', [0, 0.95, 0.29], [0.095, 0.07, 0.095], { color: '#b9a892', fur: 0.3, k: 0.05 }),
      // Brows pulled down hard over his eyes.
      ...both(limb('head', [0.035, 1.035, 0.285], [0.15, 1.1, 0.2], 0.028, 0.036, { color: '#2a1c14', fur: 0.5, k: 0.02 })),
      ...both(ball('head', [0.155, 1.1, 0.05], [0.055, 0.062, 0.03], { color: D, fur: 0.5, k: 0.03 })),
      ball('head', [0, 0.98, 0.385], [0.042, 0.03, 0.028], { color: '#0d0a0b', fur: 0, k: 0.01, colorSoft: 0.006 }),
      ball('head', [0, 0.862, 0.27], [0.07, 0.042, 0.1], { sub: true, color: MOUTH, fur: 0, k: 0.02 }),
      limb('jaw', [0, 0.845, 0.16], [0, 0.815, 0.3], 0.075, 0.05, { color: '#b9a892', fur: 0.3, k: 0.03 }),
      ...both(limb('armL', [0.21, 0.74, 0.07], [0.35, 0.57, 0.12], 0.1, 0.075, { color: B })),
      ...both(limb('foreL', [0.36, 0.56, 0.12], [0.36, 0.43, 0.28], 0.07, 0.055, { color: D, fur: 0.7, k: 0.05 })),
      ...both(ball('handL', [0.36, 0.41, 0.32], [0.06, 0.045, 0.07], { color: '#241812', fur: 0.15, k: 0.03 })),
      ...both(ball('thighL', [0.21, 0.26, 0.05], [0.15, 0.17, 0.18], { color: B })),
      ...both(limb('shinL', [0.25, 0.2, 0.18], [0.21, 0.08, 0.06], 0.08, 0.06, { color: D, k: 0.05 })),
      ...both(limb('footL', [0.2, 0.05, 0.05], [0.24, 0.05, 0.24], 0.06, 0.055, { color: '#241812', fur: 0.15, k: 0.03 })),
      limb('t0', [0, 0.16, -0.24], [0, 0.13, -0.42], 0.09, 0.09, { color: B, fur: 1.5 }),
      limb('t1', [0, 0.13, -0.42], [0, 0.16, -0.66], 0.095, 0.05, { color: '#2a1c14', fur: 1.7 }),
    ];
  },
  back: '#6d533a', length: 0.075, density: 2.2, eye: [0.088, 1.02, 0.277, 0.034], teeth: [0.028, 0.872, 0.352, 0.05, 0.1], claws: true, scarf: [0.2, 0.79, 0.06],
};
const SQUIRRELS = {
  bones: skeleton({
    hips: [0, 0.26, 0], chest: [0, 0.5, 0.03], neck: [0, 0.65, 0.05], head: [0, 0.75, 0.08], jaw: [0, 0.72, 0.15],
    arm: [0.12, 0.58, 0.07], fore: [0.22, 0.45, 0.1], hand: [0.2, 0.36, 0.26], thigh: [0.12, 0.24, 0.0], shin: [0.19, 0.16, 0.18], foot: [0.14, 0.05, 0.02],
    tail: [[0, 0.16, -0.18], [0, 0.3, -0.38], [0, 0.6, -0.46], [0, 0.88, -0.42]],
  }),
  shapes() {
    const R = '#a4431c', D = '#6b2712', W = '#e9dcc6';
    return [
      ball('hips', [0, 0.25, -0.03], [0.19, 0.22, 0.2], { color: R }),
      ball('chest', [0, 0.48, 0.02], [0.145, 0.19, 0.14], { color: R }),
      ball('hips', [0, 0.32, 0.085], [0.11, 0.19, 0.1], { color: W }),
      ball('chest', [0, 0.5, 0.1], [0.09, 0.13, 0.07], { color: W }),
      limb('neck', [0, 0.6, 0.03], [0, 0.74, 0.07], 0.115, 0.1, { color: R }),
      ball('head', [0, 0.79, 0.09], [0.135, 0.12, 0.15], { color: R, fur: 0.6 }),
      ...both(ball('head', [0.075, 0.745, 0.14], [0.07, 0.065, 0.075], { color: W, fur: 0.7 })),
      limb('head', [0, 0.775, 0.19], [0, 0.755, 0.275], 0.075, 0.042, { color: R, fur: 0.3, k: 0.05 }),
      ...both(limb('head', [0.025, 0.83, 0.225], [0.11, 0.885, 0.155], 0.02, 0.027, { color: '#3a130a', fur: 0.5, k: 0.015 })),
      ...both(limb('head', [0.085, 0.88, 0.05], [0.125, 1.01, 0.02], 0.042, 0.018, { color: D, fur: 0.9, k: 0.03, squash: [1, 1, 0.6] })),
      ball('head', [0, 0.768, 0.318], [0.025, 0.018, 0.017], { color: '#0d0a0b', fur: 0, k: 0.008, colorSoft: 0.005 }),
      ball('head', [0, 0.702, 0.21], [0.045, 0.028, 0.07], { sub: true, color: MOUTH, fur: 0, k: 0.012 }),
      limb('jaw', [0, 0.695, 0.13], [0, 0.672, 0.235], 0.05, 0.032, { color: W, fur: 0.3, k: 0.02 }),
      ...both(limb('armL', [0.12, 0.58, 0.07], [0.21, 0.46, 0.1], 0.058, 0.045, { color: R, k: 0.05 })),
      ...both(limb('foreL', [0.22, 0.45, 0.1], [0.2, 0.37, 0.24], 0.043, 0.032, { color: D, fur: 0.6, k: 0.03 })),
      ...both(ball('handL', [0.2, 0.355, 0.275], [0.036, 0.028, 0.045], { color: '#2a120b', fur: 0.1, k: 0.02 })),
      ...both(ball('thighL', [0.14, 0.21, 0.03], [0.095, 0.13, 0.13], { color: R })),
      ...both(limb('shinL', [0.18, 0.15, 0.16], [0.14, 0.06, 0.03], 0.055, 0.036, { color: D, k: 0.03 })),
      ...both(limb('footL', [0.14, 0.035, 0.02], [0.17, 0.035, 0.2], 0.036, 0.034, { color: '#2a120b', fur: 0.15, k: 0.02 })),
      // The tail is half of him.
      limb('t0', [0, 0.16, -0.18], [0, 0.3, -0.38], 0.06, 0.1, { color: D, fur: 1.4 }),
      limb('t1', [0, 0.3, -0.38], [0, 0.6, -0.46], 0.11, 0.135, { color: R, fur: 1.9 }),
      limb('t2', [0, 0.6, -0.46], [0, 0.88, -0.42], 0.135, 0.13, { color: R, fur: 2.1 }),
      limb('t3', [0, 0.88, -0.42], [0, 1.02, -0.6], 0.125, 0.05, { color: '#d98a48', fur: 2.1 }),
    ];
  },
  back: '#7d2f14', length: 0.06, density: 2.6, eye: [0.074, 0.815, 0.213, 0.029], teeth: [0.015, 0.708, 0.262, 0.026, 0.062], tufts: true,
};

/** The whole marmot, in a frame that goes on all fours, curls up into a ball, pops out of the snow. */
export class RodentView {
  constructor({ type }) {
    const kind = type === 'squirrel' ? SQUIRRELS : MARMOTS, king = type === 'chief';
    this.type = type;
    this.scale = king ? 2.75 : type === 'marmot' ? 1.12 : 1.18;
    const geo = once(kind === SQUIRRELS ? 'squirrel' : 'marmot', () => {
      const back = new THREE.Color(kind.back);
      return sculpt(kind.shapes(), kind.bones, {
        cell: kind === SQUIRRELS ? 0.0155 : 0.02, blend: 0.07, soft: 0.035,
        paint: (p, out) => {
          if (p.z < -0.05 && p.z > -0.3 && Math.abs(p.x) < 0.2) out.color.lerp(back, step(-p.z, 0.05, 0.18) * 0.8);
        },
      });
    });
    const rig = (this.rig = new Rig(kind.bones));
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.group.add(rig.group);
    rig.group.scale.setScalar(this.scale);
    const fur = furMaterials({ shells: king ? 12 : 8, length: kind.length * (king ? 1.15 : 1), density: kind.density, rim: '#ffcf96', rimPower: 0.55, root: 0.36, droop: 0.5 });
    this.uniforms = fur.uniforms;
    this.shells = fur.layers.map((m, i) => rig.skin(geo, m, { cast: i === 0, order: i, warm: i === 0 }));
    for (const s of ['L', 'R']) {
      rig.defineLimb(`arm${s}`, `arm${s}`, `fore${s}`, `hand${s}`);
      rig.defineLimb(`leg${s}`, `thigh${s}`, `shin${s}`, `foot${s}`);
    }
    this.dress(kind, king);
    rig.compact();
    this.home = kind.bones.reduce((o, b) => ((o[b.name] = V(...b.pos)), o), {});
    this.tail = kind.bones.filter((b) => /^t\d/.test(b.name)).map((b) => rig.bones[b.name]);
    if (type !== 'squirrel') {
      // What you see of him under the snow.
      this.mound = new THREE.Mesh(moundGeometry(), new THREE.MeshStandardMaterial({ color: '#e9f1fa', roughness: 0.95 }));
      this.mound.castShadow = this.mound.receiveShadow = true;
      this.mound.scale.setScalar(king ? 2.3 : 0.95);
      this.group.add(this.mound);
    } else {
      this.cone = new THREE.Mesh(once('cone', coneGeometry), once('conemat', coneMaterial));
      this.cone.scale.setScalar(0.3 / this.scale);
      this.cone.castShadow = true;
      rig.attach('handR', this.cone, [-0.2, 0.36, 0.34]);
    }
    for (const k of ['four', 'run', 'gape', 'wind', 'dizzy', 'curl', 'spin', 'cling', 'heave']) this[k] = 0;
    this.ph = Math.random() * 6;
    this.floor = 0;
  }
  dress(kind, king) {
    const { rig } = this;
    this.eyes = glow('#ff3a12', 3);
    const [ex, ey, ez, er] = kind.eye, black = new THREE.MeshStandardMaterial({ color: '#0a0606', roughness: 0.25 });
    for (const x of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(er * 1.35, 12, 9), black);
      socket.scale.z = 0.7;
      rig.attach('head', socket, [ex * x, ey, ez]);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 12, 9), this.eyes);
      eye.scale.set(1.1, 0.72, 0.6);
      eye.rotation.z = 0.35 * x;
      rig.attach('head', eye, [ex * x, ey, ez + er * 0.6]);
      const slit = new THREE.Mesh(new THREE.SphereGeometry(er * 0.55, 8, 6), black);
      slit.scale.set(0.35, 1, 0.5);
      rig.attach('head', slit, [ex * x, ey, ez + er * 1.1]);
    }
    // Two great yellow front teeth.
    const [tx, ty, tz, tw, th] = kind.teeth, tooth = new THREE.MeshStandardMaterial({ color: '#f2d489', roughness: 0.35 });
    for (const x of [-1, 1]) {
      const m = new THREE.Mesh(bevelBox(tw, th, tw * 0.4, 1, 2, 1), tooth);
      m.rotation.x = 0.12;
      m.castShadow = true;
      rig.attach('head', m, [tx * x, ty, tz]);
    }
    const claw = new THREE.MeshStandardMaterial({ color: '#17120f', roughness: 0.4 });
    for (const s of ['L', 'R'])
      for (const o of [-0.03, 0, 0.03]) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.07, 5).rotateX(Math.PI / 2 + 0.3), claw), h = rig.rest[`hand${s}`];
        rig.attach(`hand${s}`, m, [h.x + o * (kind.tufts ? 0.7 : 1), h.y - 0.02, h.z + (kind.tufts ? 0.075 : 0.11)]);
      }
    if (kind.scarf && !king) {
      // A ragged red bandana: the gang's colours.
      const [r, y, z] = kind.scarf, red = new THREE.MeshStandardMaterial({ color: '#b3161c', roughness: 0.85, side: THREE.DoubleSide });
      const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 7, 22).rotateX(Math.PI / 2 + 0.25), red);
      rig.attach('neck', band, [0, y, z]);
      const bib = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.24, 3, 1, true).rotateZ(Math.PI).scale(1, 1, 0.35), red);
      rig.attach('neck', bib, [0, y - 0.11, z + r + 0.015]);
    }
    if (king) {
      // The crown: a band of twisted twigs with pine cones standing on it, and one great cone in front.
      const crown = new THREE.Group(), twig = new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.9 });
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.014, 6, 28).rotateX(Math.PI / 2 + (i - 1) * 0.12), twig);
        t.rotation.y = i * 2;
        crown.add(t);
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, big = i === 0, c = new THREE.Mesh(once('cone', coneGeometry), once('conemat', coneMaterial));
        c.scale.setScalar(big ? 0.15 : 0.095 + (i % 2) * 0.02);
        c.position.set(Math.sin(a) * 0.155, big ? 0.09 : 0.06, Math.cos(a) * 0.155);
        c.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
        crown.add(c);
      }
      crown.traverse((o) => (o.castShadow = true));
      crown.rotation.x = -0.12;
      rig.attach('head', crown, [0, 1.135, 0.06]);
      // And a cape, red, trimmed with white fur.
      const cape = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color: '#8f1220', roughness: 0.8, side: THREE.DoubleSide });
      const g = new THREE.CylinderGeometry(0.24, 0.47, 0.74, 28, 6, true, Math.PI * 0.62, Math.PI * 0.76), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getX(i), p.getZ(i)), k = (0.37 - p.getY(i)) / 0.74, f = 1 + 0.07 * k * Math.sin(a * 11);
        p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
      }
      g.computeVertexNormals();
      cape.add(new THREE.Mesh(g, cloth));
      const trim = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 1 });
      const hem = [];
      for (let i = 0; i <= 18; i++) {
        const a = Math.PI * (0.62 + 0.76 * (i / 18)), f = 1 + 0.07 * Math.sin(a * 11);
        hem.push(V(Math.sin(a) * 0.47 * f, -0.36, Math.cos(a) * 0.47 * f));
      }
      cape.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hem), 40, 0.035, 7), trim));
      cape.add(new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.055, 8, 26).rotateX(Math.PI / 2 + 0.2).translate(0, 0.37, 0.02), trim));
      cape.traverse((o) => (o.castShadow = o.receiveShadow = true));
      cape.userData.keep = true;
      rig.attach('chest', compact(cape), [0, 0.46, 0.0]);
      this.cape = cape;
    }
  }

  update(e, dt, t) {
    const { bones: b, rest } = this.rig, st = e.state, d = ENEMY[this.type], king = this.type === 'chief', S = this.scale;
    const depth = e.y - this.floor, hidden = !!e.hidden;
    this.group.position.set(e.x, e.y, e.z);
    this.group.rotation.set(0, e.yaw, 0);
    if (this.mound) {
      // The heap runs along on the surface while he digs beneath it, and falls in as he comes up.
      this.heave = damp(this.heave, hidden ? 1 : 0, hidden ? 9 : 5, dt);
      this.mound.visible = this.heave > 0.03;
      const pulse = 1 + 0.08 * Math.sin(t * 17 + e.id);
      this.mound.position.y = -depth - (1 - this.heave) * 0.3 * (king ? 2.4 : 1);
      this.mound.scale.y = (king ? 2.3 : 0.95) * Math.max(0.05, this.heave) * pulse;
      this.mound.rotation.y = t * 0.6;
      this.rig.group.visible = depth > (king ? -3.1 : -1.22);
    }
    const running = Math.min(1, (e.speed ?? 0) / 5);
    const to = (k, v, r = 12) => (this[k] = damp(this[k], v, r, dt));
    to('run', running, 9);
    to('four', ['run', 'lunge', 'leap'].includes(st) && !(e.stun > 0) ? 1 : 0, 13);
    to('cling', ['climb', 'perch', 'throw'].includes(st) ? 1 : 0, 12);
    const dazed = e.stun > 0 || st === 'puff' || st === 'tired' || st === 'recover' || st === 'fall';
    to('dizzy', dazed ? 1 : 0, 8);
    to('wind', st === 'windup' || st === 'pop' || st === 'curl' || st === 'whistle' ? 1 : 0, 12);
    to('gape', st === 'lunge' || st === 'leap' || st === 'burst' || st === 'whistle' ? 1 : st === 'pop' || st === 'windup' ? 0.75 : dazed ? 0.4 : 0.12 + 0.1 * Math.sin(t * 9 + e.id), 16);
    to('curl', st === 'roll' ? 1 : st === 'curl' ? step(e.t, 0.1, d.windup) : 0, st === 'roll' ? 25 : 9);
    // The ball winds up on the spot, then away it goes.
    if (st === 'roll' || st === 'curl') this.spin += dt * (st === 'roll' ? CHIEF.roll / (0.52 * S) : 14 * step(e.t, 0.3, d.windup));
    else this.spin = damp(this.spin, Math.round(this.spin / (Math.PI * 2)) * Math.PI * 2, 9, dt);
    this.ph += dt * (3 + this.run * (king ? 6 : 15));
    const { four, run, cling, dizzy, curl, wind, gape } = this, ph = this.ph, breathe = Math.sin(t * 3 + e.id);
    const up = 1 - Math.max(four, 0), hop = Math.sin(ph) * run;

    // The whole frame: curled up it turns about its middle; clinging to a trunk it is tipped back against it.
    const g = this.rig.group, mid = 0.5 * S;
    const turn = curl * this.spin + (st === 'fall' ? e.t * 7 : 0);
    g.rotation.set(turn, 0, 0);
    g.position.set(0, mid - mid * Math.cos(turn) + (st === 'curl' ? Math.abs(Math.sin(t * 22)) * 0.06 : 0), -mid * Math.sin(turn));
    if (this.cape) this.cape.scale.set(1 - curl * 0.35, 1 - curl * 0.5, 1 - curl * 0.35);

    b.hips.position.set(0, rest.hips.y + four * 0.02 + Math.abs(hop) * 0.07 * four + breathe * 0.006 - wind * 0.04 - dizzy * 0.03, 0);
    b.hips.rotation.set(four * (1.12 + hop * 0.24) + wind * 0.12 + curl * 0.4 - dizzy * 0.12 + (1 - four) * run * 0.12, 0, dizzy * Math.sin(t * 4 + e.id) * 0.16 + (king ? Math.sin(ph) * run * 0.13 : 0));
    b.chest.rotation.set(four * (0.15 - hop * 0.3) + curl * 0.75 + wind * 0.15 - (st === 'whistle' ? 0.35 : 0), Math.sin(ph) * 0.1 * run * up, 0);
    b.neck.rotation.set(-four * 0.45 + curl * 0.7 - wind * 0.1, 0, 0);
    b.head.rotation.set(-four * 0.75 + curl * 0.6 - wind * 0.15 + dizzy * 0.18 - (st === 'whistle' ? 0.3 : 0), (1 - curl) * (Math.sin(t * 1.7 + e.id) * 0.14 * (1 - wind) + dizzy * Math.sin(t * 5) * 0.4), dizzy * Math.sin(t * 4 + 1) * 0.2);
    b.jaw.rotation.x = gape * 0.5;
    // Tails: a stub that flicks, or a plume that lashes when he's cross.
    this.tail.forEach((bone, i) => {
      const lag = i * 0.7;
      if (this.type === 'squirrel') bone.rotation.set(four * (i === 0 ? -1.45 : i === 1 ? 0.25 : 0.12) + Math.sin(ph - lag) * 0.14 * run + Math.sin(t * 2.4 - lag) * 0.05 - wind * 0.1, 0, Math.sin(t * (wind > 0.3 ? 13 : 2.8) - lag) * (0.05 + wind * 0.1));
      else bone.rotation.set(-four * 0.8 + Math.sin(t * 11) * 0.2 * wind + curl * 0.6, 0, Math.sin(t * 7 - lag) * 0.18);
    });

    this.group.updateWorldMatrix(true, false);
    g.updateWorldMatrix(false, true);
    const H = this.home, small = this.type === 'squirrel' ? 0.72 : 1;
    const throwK = st === 'throw' ? Math.min(1, e.t / SQUIRREL.aim) : 0, thrown = st === 'throw' && e.t > SQUIRREL.aim ? step(e.t, SQUIRREL.aim, SQUIRREL.aim + 0.12) : 0;
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      const off = x > 0 ? 0 : 0.6;
      // Hands held in front of him, paws hanging: then up and out to frighten you, or flat out, running.
      const hand = V(H.handL.x * x, H.handL.y + breathe * 0.01 + Math.sin(ph + (x > 0 ? 0 : Math.PI)) * 0.05 * run * up, H.handL.z);
      hand.lerp(V(0.5 * x * small, (0.98 + Math.sin(t * 26 + x) * 0.02) * small, 0.36 * small), wind * (1 - curl));
      hand.lerp(V(0.17 * x * small, 0.07 + Math.max(0, Math.cos(ph + off)) * 0.16 * run, (0.5 + Math.sin(ph + off) * 0.24 * run) * small), four);
      if (st === 'lunge' || st === 'leap') hand.lerp(V(0.2 * x * small, 0.42 * small, 0.95 * small), four);
      hand.lerp(V(0.13 * x, 0.42, 0.36), curl);
      hand.lerp(V(0.42 * x * small, (0.34 + Math.sin(t * 5 + x * 1.5) * 0.06) * small, 0.2 * small), dizzy * (1 - curl));
      if (cling > 0.01) {
        // Sitting on a branch with his back to the trunk: one paw holds on, the other weighs up the next cone.
        hand.lerp(x > 0 ? V(0.24, 0.5, -0.12) : V(-0.2, 0.45 + Math.sin(t * 6) * 0.02, 0.24), cling);
        if (x < 0 && throwK) hand.lerp(thrown ? V(-0.1, 0.62, 0.42) : V(-0.26, 0.95, -0.2), thrown ? 1 : step(throwK, 0, 0.8));
      }
      this.rig.reach(`arm${s}`, hand, V(x * 0.7, -0.5, -0.5));
      const foot = V(H.footL.x * x, H.footL.y, H.footL.z);
      foot.y += Math.max(0, Math.cos(ph + (x > 0 ? 0 : Math.PI))) * 0.1 * run * up;
      foot.z += Math.sin(ph + (x > 0 ? 0 : Math.PI)) * 0.15 * run * up;
      foot.lerp(V(0.15 * x * small, 0.05 + Math.max(0, Math.cos(ph + Math.PI + off)) * 0.12 * run, (-0.12 + Math.sin(ph + Math.PI + off) * 0.24 * run) * small), four);
      if (st === 'lunge' || st === 'leap') foot.lerp(V(0.14 * x * small, 0.3 * small, -0.5 * small), four);
      foot.lerp(V(0.17 * x, 0.2, 0.34), curl);
      this.rig.reach(`leg${s}`, foot, V(x * 0.5, 0.2, 1));
    }
    if (this.cone) this.cone.visible = cling > 0.4 && !(thrown > 0) && (e.shots ?? 0) < SQUIRREL.cones && st !== 'climb';
    const angry = king && e.hp < e.maxHp * 0.5 ? 2 : 0;
    this.eyes.color.set(dizzy > 0.5 ? '#ffb23a' : '#ff3a12').multiplyScalar((dizzy > 0.5 ? 1.2 : 2.2) + wind * 4 + angry + Math.sin(t * 9 + e.id) * 0.4);
  }
}

function moundGeometry() {
  return once('mound', () => {
    const g = new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 0.13 * Math.sin(x * 9 + z * 5) * Math.cos(z * 8 - y * 6) + 0.05 * Math.sin(x * 21 - z * 17 + y * 9);
      p.setXYZ(i, x * (1.05 + n), y * (0.55 + n) - 0.03, z * (1.05 + n));
    }
    g.computeVertexNormals();
    return g;
  });
}
