// The avalanche, seen: a rolling wall of snow as wide as the mountain with a cloud of powder boiling up off it and
// spilling forward over him, blocks of ice tumbling down off the walls onto the course, and cracks that tear open
// across the snow as he comes to them.
import * as THREE from 'three';
import { NOISE, iceMaterial } from './environment.js';
import { bergGeometry } from './berg.js';
import { shared } from './materials.js';
import { SURF, alongCrest, crestDist, crestRise, snowHeight, courseX, crestZ, sectionAt, wavePoint, waveSize } from '../sim/slope.js';
import { AVA } from '../sim/avalanche.js';
import { createRng } from '../sim/math.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { damp, clamp, smoothstep } = THREE.MathUtils;
const WIDE = 130;

/**
 * White water: a churning mass of foam, not cotton wool. Its surface boils (pushed in and out by moving noise),
 * it is bubbly, with blue-grey hollows where it is torn open, and teal where the light comes through its edges.
 */
function whiteWater(shade) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uShade: { value: shade } },
    vertexShader: /* glsl */ `
      ${NOISE}
      uniform float uTime;
      varying vec3 vW; varying vec3 vN; varying float vBoil;
      void main() {
        vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        float b = noise(position.xy * 3.0 + vec2(uTime * 1.1, position.z * 2.0)) * 0.6 + noise(position.yz * 7.0 - uTime * 1.7) * 0.4;
        vBoil = b;
        vec3 p = position * (1.0 + (b - 0.5) * 0.22);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      uniform float uTime, uShade;
      varying vec3 vW; varying vec3 vN; varying float vBoil;
      void main() {
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        vec3 SUN = normalize(vec3(0.62, 0.3, -0.72));
        float bub = noise(vW.xy * 1.3 + vec2(vW.z * 0.7, uTime * 0.8)) * 0.55 + noise(vW.yz * 3.4 - uTime * 0.6) * 0.45;
        // Torn hollows, darker and bluer, where the boil dips.
        float hollow = 1.0 - smoothstep(0.3, 0.52, vBoil * 0.5 + bub * 0.5);
        // Sheets of water pouring down its front, streaked by their fall.
        float pour = smoothstep(0.55, 0.85, noise(vec2(vW.x * 0.35 + vW.z * 0.2, vW.y * 2.2 + uTime * 3.0)));
        float lit = 0.5 + 0.5 * max(dot(N, SUN), 0.0);
        vec3 c = vec3(0.98, 1.0, 1.0) * lit;
        c = mix(c, vec3(0.3, 0.5, 0.56), hollow * 0.8);
        c = mix(c, vec3(0.55, 0.78, 0.8), pour * 0.35 * (1.0 - hollow));
        // Thin edges glow teal with the sun behind them; tiny dark bubbles over everything.
        float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 2.5);
        c += vec3(0.1, 0.45, 0.4) * rim * 0.5;
        c *= 0.9 + 0.1 * smoothstep(0.3, 0.6, noise(vW.xz * 9.0 + vW.y * 3.0));
        gl_FragColor = vec4(c * uShade, 1.0);
      }`,
  });
}

/** A lumpy ball of snow. */
function billowGeometry(rng) {
  // A sphere, not an icosahedron: that one has no shared corners, so it would come out faceted like rock.
  const g = new THREE.SphereGeometry(1, 28, 18), p = g.attributes.position, seed = rng() * 10;
  for (let i = 0; i < p.count; i++) {
    const v = V(p.getX(i), p.getY(i), p.getZ(i));
    v.multiplyScalar(1 + 0.16 * Math.sin(v.x * 4 + seed) * Math.sin(v.y * 3.5 - seed) + 0.08 * Math.sin(v.z * 9 + seed));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export class AvalancheView {
  constructor(scene, level) {
    this.level = level;
    /** On the big wave it's white water, not snow and ice. */
    this.surf = !!level.surf;
    const rng = createRng(31);
    this.group = new THREE.Group();
    scene.add(this.group);
    // The wall: rows of snow billows, small and fast at the front, huge and slow behind, all rolling forward.
    // Lit by the sun so each billow is round, with only a little glow in its shadows; clear of the fog, so it stays solid.
    const snow = this.surf ? whiteWater(1) : new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, emissive: '#8fa3b8', emissiveIntensity: 0.22, fog: false });
    this.foam = snow;
    const shade = this.surf ? whiteWater(0.9) : new THREE.MeshStandardMaterial({ color: '#e4ebf2', roughness: 1, emissive: '#6e8299', emissiveIntensity: 0.2, fog: false });
    const geos = [0, 1, 2, 3].map(() => billowGeometry(rng));
    this.billows = [];
    for (const [row, n, r0, r1, back, lift] of [[0, 40, 3, 5.5, 0, 0], [1, 30, 6, 10, 8, 5], [2, 22, 10, 16, 20, 15], [3, 16, 15, 24, 36, 28]]) {
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(geos[(i + row) % 4], row % 2 ? shade : snow);
        const r = r0 + rng() * (r1 - r0);
        m.userData = { u: ((i + rng() * 0.8) / n - 0.5) * WIDE, back: back + rng() * 4, lift: lift + rng() * 3, r, spin: (1.2 + rng()) / r, ph: rng() * 6 };
        m.scale.setScalar(r);
        m.rotation.set(rng() * 6, rng() * 6, rng() * 6);
        m.castShadow = row < 2;
        this.group.add(m);
        this.billows.push(m);
      }
    }
    this.group.visible = false;
    // Ice coming down off the walls.
    this.iceMat = iceMaterial({ flat: true, snowLine: 0.4 });
    this.iceGeos = [0, 1, 2].map(() => bergGeometry(rng, 3.4, 3, 3.2, 0.7));
    this.falling = [];
    // Cracks: a dark gash across the course, ice-blue at its lips, that tears open as he gets near.
    this.cracks = (level.crevasses ?? []).map((c) => {
      const geo = new THREE.PlaneGeometry(56, c.w, 56, 6).rotateX(-Math.PI / 2);
      const p = geo.attributes.position, col = [], deep = new THREE.Color('#05101e'), lip = new THREE.Color('#8fe2ff'), wall = new THREE.Color('#1d5a8a');
      for (let i = 0; i < p.count; i++) {
        const v = Math.abs(p.getZ(i)) / (c.w / 2), x = p.getX(i);
        // Ragged edges, and narrower out at the sides.
        const jag = (Math.sin(x * 1.7 + c.z) * 0.5 + Math.sin(x * 4.3) * 0.25) * 0.18;
        p.setZ(i, p.getZ(i) * (1 + jag) * (1 - Math.min(0.6, (Math.abs(x) / 28) ** 3)));
        const k = col.length;
        const cc = v > 0.85 ? lip : v > 0.55 ? wall.clone().lerp(deep, (0.85 - v) / 0.3) : deep;
        col.push(cc.r, cc.g, cc.b);
        void k;
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, polygonOffset: true, polygonOffsetFactor: -4 }));
      m.position.z = c.z - c.w / 2;
      m.userData = { c, open: 0, base: geo.attributes.position.array.slice() };
      scene.add(m);
      this.fitCrack(m, 0.05);
      return m;
    });
    this.dust = 0;
  }
  /** Lay a crack on the snow, opened `k` of the way. */
  fitCrack(m, k) {
    const { c, base } = m.userData, p = m.geometry.attributes.position;
    const mid = c.z - c.w / 2;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2] * k;
      p.setXYZ(i, x + courseX(this.level, mid), snowHeight(this.level, x + courseX(this.level, mid), mid + z) + 0.06 - mid * 0, z);
    }
    m.position.set(0, 0, mid);
    p.needsUpdate = true;
    m.geometry.computeBoundingSphere();
    m.userData.open = k;
  }
  set visible(on) {
    this.group.visible = on && this.group.visible;
    for (const c of this.cracks) c.visible = on;
    for (const f of this.falling) f.mesh.visible = on;
  }

  /** What the sim said: ice breaking off, landing, the wall catching him, cracks. */
  handle(ev, view, hud, sim) {
    const a = view.audio;
    switch (ev.type) {
      case 'rumble':
        if (this.surf) hud.banner('THE WAVE!', 'Up climbs it, down drops down it. Stay out of the white');
        else hud.banner('AVALANCHE!', 'The mountain is coming down. Ride, and don\'t stop!');
        a.play('avalanche');
        view.shake = Math.max(view.shake, 1.2);
        this.look(3.2);
        return true;
      case 'air':
        // High over a crack with the wall close behind: swing round to see it.
        if (sim.avalanche?.on && ev.time > 1 && (this.lookCd ?? 0) <= 0) this.look(Math.min(1.9, ev.time + 0.3));
        return false;
      case 'serac': {
        const side = Math.random() < 0.5 ? -1 : 1;
        const mesh = new THREE.Mesh(this.iceGeos[ev.id % 3], this.iceMat);
        if (this.surf) mesh.scale.setScalar(0.85 * clamp(waveSize(sim.level, crestZ(sim.level)) / 30, 0.3, 1));
        mesh.castShadow = true;
        this.group.parent.add(mesh);
        const ground = snowHeight(this.level, ev.x, ev.z);
        // Off the wall beside the course; on the wave, a lump of sea ice flung off its crest where that bends round
        // ahead of him, so it never crosses between him and the camera.
        const [fx, fz] = this.surf ? wavePoint(sim.level, alongCrest(sim.level, ev.x, ev.z) + 62, -1) : [0, 0];
        const from = this.surf
          ? V(fx, 1.75 + waveSize(sim.level, crestZ(sim.level)) + 2, fz)
          : V(ev.x + side * 22, ground + 26, ev.z + 6);
        this.falling.push({ mesh, from, to: V(ev.x, ground + 0.8, ev.z), t: 0, time: ev.time, spin: V(Math.random() * 6, Math.random() * 6, Math.random() * 6) });
        view.rings.add(ev.x, ground + 0.12, ev.z, ev.r, ev.time, '#ff3a20', 'mark');
        view.puffs.burst(from, 30, { color: '#f4f9fc', wet: !!this.surf, wisp: !this.surf, speed: 5, up: 1, size: this.surf ? 0.5 : 1.2, life: 1.4, gravity: 4, alpha: 0.7, grow: 1.6, spread: 3 });
        a.play(this.surf ? 'splash' : 'crack');
        return true;
      }
      case 'seracFall': {
        const y = snowHeight(this.level, ev.x, ev.z);
        view.puffs.burst(V(ev.x, y + 0.6, ev.z), 70, { color: '#f4f9fc', wet: !!this.surf, wisp: !this.surf, speed: 8, up: 6, size: this.surf ? 0.4 : 0.9, life: 1.4, gravity: 6, alpha: 0.75, grow: 1.8, spread: ev.r });
        if (this.surf) {
          view.puffs.burst(V(ev.x, y + 0.6, ev.z), 60, { color: '#dff6f6', wet: !!this.surf, wisp: !this.surf, speed: 11, up: 10, size: 0.5, life: 1.2, gravity: 12, alpha: 0.8, grow: 1.2, spread: ev.r });
          a.play('splash');
        } else {
          view.env.shards.burst(ev.x, y + 0.5, ev.z, 26, { spread: ev.r, height: 1.4, size: 0.6, speed: 9, up: 8 });
          a.play('shatter');
        }
        view.shake = Math.max(view.shake, 0.9);
        a.play('slam');
        return true;
      }
      case 'buried':
        hud.trick(this.surf ? 'Too high!' : 'Buried!', 0);
        view.puffs.burst(V(ev.x, snowHeight(this.level, ev.x, ev.z) + 1, ev.z), 90, { color: '#ffffff', wet: !!this.surf, wisp: !this.surf, speed: 7, up: 5, size: this.surf ? 0.6 : 1.3, life: 1.2, gravity: 3, alpha: 0.8, grow: 1.6, spread: 3 });
        view.shake = Math.max(view.shake, 1.4);
        a.play('slam');
        return true;
      case 'section': {
        // What the wave is about to do. Said in full the first time, then just the word.
        const drop = ev.kind === 'drop', touch = document.body.classList.contains('touch');
        if (ev.n < 2) hud.banner(drop ? 'DROP!' : 'CLIMB!', drop ? `The top is coming down. ${touch ? 'Pull' : 'Press'} down to ride low` : `White water below. ${touch ? 'Push' : 'Press'} up to ride high`);
        else hud.banner(drop ? 'DROP!' : 'CLIMB!', '');
        a.play('avalanche', { gain: 0.8 });
        view.shake = Math.max(view.shake, 0.5);
        return true;
      }
      case 'washed':
        hud.trick('Too low!', 0);
        view.puffs.burst(V(ev.x, snowHeight(sim.level, ev.x, ev.z) + 0.6, ev.z), 90, { color: '#ffffff', wet: !!this.surf, wisp: !this.surf, speed: 7, up: 8, size: 0.4, life: 1.1, gravity: 11, alpha: 0.8, grow: 1.6, spread: 2 });
        view.shake = Math.max(view.shake, 1.1);
        a.play('splash');
        a.play('slam');
        return true;
      case 'crevasse':
        hud.trick('Into the crack!', 0);
        view.puffs.burst(V(ev.x, snowHeight(this.level, ev.x, ev.z), ev.z), 50, { color: '#e6f4fb', wet: !!this.surf, wisp: !this.surf, speed: 5, up: 6, size: 0.9, life: 1, gravity: 6, alpha: 0.7, grow: 1.5, spread: 3 });
        view.shake = Math.max(view.shake, 1);
        a.play('hurt');
        return true;
      case 'settle':
        hud.banner('Made it!', this.surf ? 'The wave is spent. Now take the beach' : 'The snow has stopped. Now find the cubs');
        view.shake = Math.max(view.shake, 0.8);
        return true;
    }
    return false;
  }

  look(time) {
    this.lookBack = this.lookLen = time;
    this.lookCd = 9;
  }
  /** Each frame: roll the wall down after him, bring the ice down, open the cracks ahead. */
  update(sim, view, dt, t) {
    // On the wave the water moves: go by the sim's own copy of the level, which knows where the wave is.
    if (this.surf) this.level = sim.level;
    const a = sim.avalanche, L = this.level, p = sim.player;
    const on = !!a;
    // On the wave the break is the lip itself, and the spray: lumps of foam along it looked like popcorn.
    this.group.visible = on && !this.surf;
    this.lookBack = Math.max(0, (this.lookBack ?? 0) - dt);
    this.lookCd = Math.max(0, (this.lookCd ?? 0) - dt);
    if (on) {
      const sec = this.surf && sectionAt(L, alongCrest(L, p.x, p.z));
      const z0 = a.z, mid = courseX(L, z0), moving = a.on ? 1 : damp(this.still ?? 1, 0, 1, dt);
      this.still = moving;
      for (const m of this.billows) {
        const u = m.userData, z = z0 + u.back, x = courseX(L, z) + u.u;
        const ground = snowHeight(L, x, z);
        const boil = Math.sin(t * 1.3 * u.spin * 6 + u.ph) * 0.12;
        // White water is a low churning mass under a cloud of mist, not a cliff: flatter, and squashed down.
        const low = this.surf ? 0.35 : 1;
        m.position.set(x, ground + u.r * 0.55 * low + u.lift * low * (0.8 + 0.2 * Math.sin(t * 0.7 + u.ph)), z);
        m.scale.setScalar(u.r * (1 + boil) * (0.35 + 0.65 * moving));

        m.rotation.x -= dt * u.spin * (a.v ?? AVA.base) * 0.5 * moving;
      }
      if (moving > 0.05) {
        // Powder thrown up off the front and spilling forward over him; chunks of ice tumbling in it.
        // Few: hundreds of these stacked up hide the wall in a flat white fog.
        for (let i = 0; i < 2; i++) {
          if (Math.random() < 0.4) continue;
          const u = (Math.random() - 0.5) * WIDE * 0.8;
          // (On the wave, along the slanting line where the lip comes down.)
          const w = this.surf && alongCrest(L, p.x, p.z) + u, [x, z] = this.surf ? wavePoint(L, w, sectionAt(L, w).lip + 1) : [mid + u, z0 - 1];
          view.puffs.burst(V(x, snowHeight(L, x, z) + 1 + Math.random() * (this.surf ? 1 : 4), z), this.surf ? 8 : 1, { color: '#f2f7fb', wet: !!this.surf, wisp: !this.surf, speed: 2, up: 4, size: this.surf ? 0.5 : 2.4, life: 1.3, gravity: this.surf ? 9 : -0.5, drag: 0.5, alpha: 0.35, grow: 1.8, spread: this.surf ? 2 : 0, dir: V(0, 2, -(a.v ?? AVA.base) * 1.1) });
        }
        // The cloud off its top races on ahead of it, over the camera and past him.
        const near = 1 - smoothstep(a.z - p.z, 14, 60);
        // (Not on the wave: the air there is clear, and big soft puffs look like blobs on the lens.)
        for (let i = 0; i < (!this.surf && Math.random() < 0.25 + near * 0.6 ? 1 : 0); i++) {
          const [x, z] = [p.x + (Math.random() - 0.5) * 36, z0 - Math.random() * 6];
          view.puffs.burst(V(x, snowHeight(L, x, z) + 6 + Math.random() * 10, z), 1, { color: '#eef3f8', wet: !!this.surf, wisp: !this.surf, speed: 1, size: 4 + Math.random() * 3, life: 2.2, gravity: 1.5, drag: 0, alpha: 0.12 + near * 0.16, grow: 1.5, dir: V((Math.random() - 0.5) * 3, -1, -(a.v ?? AVA.base) * 1.75) });
        }
        if (!this.surf && Math.random() < 0.6) view.env.shards.burst(mid + (Math.random() - 0.5) * 40, snowHeight(L, mid, z0) + 3, z0 - 2, 2, { spread: 6, height: 2, size: 0.5, speed: 10, up: 7 });
        // The closer it is, the more the world shakes.
        // (On the wave, how far down the face from where the lip lands, made about as far as it used to be.)
        const gap = this.surf ? (crestDist(L, p.x, p.z) - sec.lip) * 2 : a.z - p.z;
        view.shake = Math.max(view.shake, 0.18 + 0.75 * (1 - smoothstep(gap, 8, 45)));
        this.rumbleT = (this.rumbleT ?? 0) - dt;
        if (this.rumbleT <= 0) {
          this.rumbleT = 1.8;
          view.audio.play('avalanche', { gain: 0.5 + 0.5 * (1 - smoothstep(gap, 8, 50)) });
        }
        // Where the lip lands: an explosion of white water and mist, thrown higher than the wave, right behind him.
        if (this.surf && gap < 70) {
          for (let i = 0; i < 2; i++) {
            const w = alongCrest(L, p.x, p.z) + (Math.random() - 0.35) * 70, [x, z] = wavePoint(L, w, sectionAt(L, w).lip - Math.random() * 4);
            view.puffs.burst(V(x, snowHeight(L, x, z) + Math.random() * 3, z), 9, { color: '#f4fbfc', wet: !!this.surf, wisp: !this.surf, speed: 5, up: 6, size: 0.3 + Math.random() * 0.5, life: 1.7, gravity: 11, drag: 0.4, alpha: 0.45, grow: 1.8, spread: 2, dir: V((Math.random() - 0.5) * 6, 13 + Math.random() * 9, -(a.v ?? AVA.base) * 0.6) });
          }
        }
        // White water boiling up at the foot of the wave, where it's shutting down from below.
        if (this.surf)
          for (let i = 0; i < 3; i++) {
            const w = alongCrest(L, p.x, p.z) + (Math.random() - 0.3) * 70, foot = sectionAt(L, w);
            if (foot.heap < 0.2) continue;
            const [x, z] = wavePoint(L, w, foot.foot + 1 + Math.random() * 6);
            view.puffs.burst(V(x, snowHeight(L, x, z) + 0.3, z), 6, { color: '#f4fbfc', wet: !!this.surf, wisp: !this.surf, speed: 3, up: 7, size: 0.35, life: 1, gravity: 13, drag: 0.4, alpha: 0.6, grow: 1.6, spread: 1.5, dir: V(3, 1, 4) });
          }
        // Spray torn off the crest above him, blown back over the top.
        if (this.surf && Math.random() < 0.7) {
          // (Spray torn off the crest above him, blown back over the top by the wind off the beach.)
          const w = alongCrest(L, p.x, p.z) + (Math.random() - 0.3) * 130, [x, z] = wavePoint(L, w, -1), y = 1.75 + waveSize(L, crestZ(L)) * crestRise(L, w);
          view.puffs.burst(V(x, y + 0.5, z), 6, { color: '#f2fbfb', wet: !!this.surf, wisp: !this.surf, speed: 3, up: 4, size: 0.28, life: 1.5, gravity: 3, drag: 0.4, alpha: 0.4, grow: 2.2, spread: 2.5, dir: V(0, 4, 8) });
        }
        // The banks give way too: snow pouring down off the sides beside him.
        if (!this.surf && Math.random() < 0.35) {
          const s = Math.random() < 0.5 ? -1 : 1, z = p.z - 10 - Math.random() * 40, x = courseX(L, z) + s * (16 + Math.random() * 14);
          view.puffs.burst(V(x, snowHeight(L, x, z) + 3, z), 8, { color: '#f4f9fc', wet: !!this.surf, wisp: !this.surf, speed: 3, up: 1, size: 1.4, life: 1.6, gravity: 3, alpha: 0.6, grow: 1.6, spread: 2, dir: V(-s * 6, -2, -6) });
          if (Math.random() < 0.4) view.env.shards.burst(x, snowHeight(L, x, z) + 2, z, 6, { spread: 2, height: 1, size: 0.7, speed: 6, up: 4 });
        }
      }
    }
    // Falling ice: an arc off the wall, tumbling, onto its mark.
    this.falling = this.falling.filter((f) => {
      f.t += dt;
      const k = Math.min(1, f.t / f.time);
      f.mesh.position.lerpVectors(f.from, f.to, k);
      f.mesh.position.y = THREE.MathUtils.lerp(f.from.y, f.to.y, k * k) + Math.sin(k * Math.PI) * 4;
      f.mesh.rotation.set(f.spin.x * k * 3, f.spin.y * k * 3, f.spin.z * k * 3);
      if (k < 1) return true;
      // Broken where it landed for a moment, then gone under the snow.
      f.after = (f.after ?? 0) + dt;
      f.mesh.position.y = f.to.y - f.after * 1.2;
      if (f.after < 1.6) return true;
      f.mesh.removeFromParent();
      return false;
    });
    // Cracks tear open as he comes, with a crack and a burst of snow.
    for (const m of this.cracks) {
      const { c } = m.userData, d = p.z - c.z;
      const want = clamp(1 - (d - 25) / 45, 0.05, 1);
      if (want > m.userData.open + 0.01) {
        if (m.userData.open < 0.3 && want >= 0.3) {
          view.audio.play('crack');
          view.shake = Math.max(view.shake, 0.6);
          const mid = courseX(L, c.z);
          for (let i = 0; i < 12; i++) {
            const x = mid + (Math.random() - 0.5) * 40;
            view.puffs.burst(V(x, snowHeight(L, x, c.z) + 0.3, c.z - c.w / 2), 2, { color: '#eaf6fc', wet: !!this.surf, wisp: !this.surf, speed: 3, up: 4, size: 0.8, life: 1, gravity: 6, alpha: 0.7, grow: 1.4 });
          }
        }
        this.fitCrack(m, Math.min(want, m.userData.open + dt * 2.5));
      }
    }
  }

  /** Looking back up the mountain at him, the wall coming down behind: for a moment after it lets go. */
  shot(sim) {
    if (!(this.lookBack > 0) || !sim.avalanche) return null;
    const p = sim.player, L = this.level, k = smoothstep(this.lookBack, 0, 0.5) * smoothstep(this.lookLen - this.lookBack, 0, 0.4);
    const z = p.z - 13, x = courseX(L, z) + 4;
    return { k, pos: V(x, snowHeight(L, x, z) + 3.2, z), look: V(p.x, p.y + 3 + (sim.avalanche.z - p.z) * 0.15, p.z + 8) };
  }
  clear() {
    for (const f of this.falling) f.mesh.removeFromParent();
    this.falling = [];
    this.lookBack = 0;
    for (const m of this.cracks) this.fitCrack(m, 0.05);
  }
}
