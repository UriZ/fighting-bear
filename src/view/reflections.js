// What shiny and wet things reflect: the place itself. The first time he comes to a place, its sky, ground and far
// hills are photographed all the way round from where he stands, and that picture lights and shines on everything there.
import * as THREE from 'three';

/**
 * How strongly each place shines back, by level and then by the part of it he is in. Set so that a place is about as
 * bright as before, and only its colours are its own: a dark place needs more, one that glows needs less.
 */
export const SHINE = {
  lake: 0.43, strait: 0.55, peak: 0.43, deep: 0.53, ocean: 0.42, cave: { in: 0.5, out: 0.45 }, sky: 0.42, fire: 0.62, avalanche: 0.43, wave: 0.43, forest: 0.42, jets: 0.48,
  mars: { pad: 0.55, space: 0.5, mars: 0.5 }, moon: { pad: 0.4, space: 0.4, moon: 0.4 }, bath: { tub: 0.45, pipe: 0.5, sea: 0.42 }, under: 0.5,
};
export const shineOf = (id, part) => {
  const s = part === 'under' ? SHINE.under : SHINE[id];
  return typeof s === 'object' ? s[part] : s;
};

/** Seconds for the old reflections to fade before a new place's take over, and again for those to come up. */
const FADE = 0.3;
const SIZE = 256;

export class Reflections {
  /** `plain` is a made-up sky: what stands in while a place is being photographed, so that every picture comes out the same whatever came before. */
  constructor(renderer, scene, plain) {
    Object.assign(this, { renderer, scene, plain, pictures: new Map(), key: '', level: '', k: 1 });
    this.gen = new THREE.PMREMGenerator(renderer);
    scene.environment = plain;
  }
  /** Where he is now. Within a level one place fades into the next; a new level simply starts with its own. */
  update(dt, id, part, focus, roots) {
    const key = part ? `${id}:${part}` : id, { scene } = this;
    const there = scene.environment === this.pictures.get(key);
    if (!there && id === this.level && this.k > 0) this.k = Math.max(0, this.k - dt / FADE);
    else if (!there) {
      if (!this.pictures.has(key)) this.pictures.set(key, this.photograph(focus, roots));
      scene.environment = this.pictures.get(key);
      if (id !== this.level) this.k = 1;
      this.level = id;
      this.key = key;
    } else this.k = Math.min(1, this.k + dt / FADE);
    const [was, now] = [this.key.split(':'), this.k];
    scene.environmentIntensity = shineOf(was[0], was[1]) * now;
  }
  /** Only the scenery: not him, nor anyone else who won't be standing there for long. */
  photograph(focus, roots) {
    const { scene, renderer } = this, away = [], keep = new Set(roots), shadows = renderer.shadowMap;
    // Taken off the picture, not made invisible: hiding a lamp would have three.js rebuild every material.
    const hide = (o) => {
      if (keep.has(o)) return;
      if (o.isMesh || o.isPoints || o.isSprite || o.isLine) away.push([o, o.layers.mask]), (o.layers.mask = 0);
      o.children.forEach(hide);
    };
    scene.children.forEach(hide);
    for (const r of roots) r.traverse((o) => o.isPoints && (away.push([o, o.layers.mask]), (o.layers.mask = 0)));
    const { environment, environmentIntensity } = scene, auto = shadows.autoUpdate;
    scene.environment = this.plain;
    scene.environmentIntensity = 0.5;
    shadows.autoUpdate = false;
    try {
      return this.gen.fromScene(scene, 0, 0.5, 900, { size: SIZE, position: _at.copy(focus).setY(focus.y + 3) }).texture;
    } finally {
      for (const [o, mask] of away) o.layers.mask = mask;
      Object.assign(scene, { environment, environmentIntensity });
      shadows.autoUpdate = auto;
    }
  }
}
const _at = new THREE.Vector3();
