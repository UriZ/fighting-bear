// What time does to things. Every plain material in the game gets this without asking: scratches where it's shiny,
// grain where it's rough, edges rubbed bright, dirt in the corners and underneath, and a finish that's never even.
import * as THREE from 'three';
import { shared } from './materials.js';

/**
 * GLSL for a fragment shader. `wearAt(p, n)` reads it at a place on the thing itself, in metres, and fills in:
 * `wrDirt` (0 clean to 1 filthy), `wrEdge` (0 to 1 rubbed), `wrCut` (fine scratches), `wrGrain` (-1 to 1) and `wrTall` (its bumps, in metres).
 */
export const WEAR = /* glsl */ `
  float wrDirt = 0.0, wrEdge = 0.0, wrCut = 0.0, wrGrain = 0.0, wrPit = 0.0, wrTall = 0.0;
  float wrCuts(vec2 q) {
    // Hairlines two ways across: noise drawn out thirty to one, only its crests, and only in patches.
    float a = texture2D(uFbm, vec2(dot(q, vec2(0.96, 0.28)) * 5.0, dot(q, vec2(-0.28, 0.96)) * 0.16)).r;
    float b = texture2D(uFbm, vec2(dot(q, vec2(0.62, -0.78)) * 4.1, dot(q, vec2(0.78, 0.62)) * 0.12) + 0.37).r;
    float patchy = smoothstep(0.45, 0.62, texture2D(uFbm, q * 0.21 + 0.11).r);
    return max(smoothstep(0.62, 0.72, a), smoothstep(0.64, 0.73, b)) * (0.2 + 0.8 * patchy);
  }
  void wearAt(vec3 p, vec3 n, float far) {
    vec3 an = abs(n);
    vec2 q = an.y > max(an.x, an.z) ? p.xz : an.x > an.z ? p.zy : p.xy;
    float near = 1.0 - smoothstep(9.0, 26.0, far), big = texture2D(uFbm, q * 0.07 + 0.2).r, mid = texture2D(uFbm, q * 0.36 + 0.6).r;
    wrDirt = clamp(smoothstep(0.44, 0.68, big * 0.5 + mid * 0.5) * 0.8 + smoothstep(0.1, -0.8, n.y) * 0.25, 0.0, 1.0);
    #ifdef FLAT_SHADED
      // Far off, crags and gullies.
      wrTall = (texture2D(uFbm, q * 0.012 + 0.3).r + texture2D(uFbm, q * 0.045).r * 0.35) * 5.0 * smoothstep(8.0, 45.0, far);
    #endif
    if (near < 0.01) return;
    float g = texture2D(uFbm, q * 1.7).r, h = texture2D(uNoise, q * 0.55).r;
    wrGrain = ((g - 0.5) * 2.2 + (h - 0.5) * 0.7) * near;
    wrPit = smoothstep(0.6, 0.7, g) * near;
    wrTall += (g * 0.016 + h * 0.0012) * near;
    #ifdef FLAT_SHADED
      // Broken stone and ice: ledges and hollows across its flat sides, so that they stop being flat.
      wrTall += (mid * 0.3 + abs(texture2D(uFbm, q * 0.13 + 0.4).r - 0.5) * 0.5) * near;
    #endif
    wrCut = wrCuts(q) * near;
    // How sharply it turns away here: rounded-off edges are where paint goes first.
    vec3 px = dFdx(p), py = dFdy(p);
    float turn = (dot(dFdx(n), px) + dot(dFdy(n), py)) / max(dot(px, px) + dot(py, py), 1e-8);
    wrEdge = smoothstep(18.0, 50.0, turn * (0.2 + 1.6 * mid)) * near;
  }
  /** The way it faces, tipped by the bumps in it; at is the place as the eye has it. */
  vec3 wearTip(vec3 at, vec3 n, float much) {
    vec3 sx = dFdx(at), sy = dFdy(at), a = cross(sy, n), b = cross(n, sx);
    float d = dot(sx, a);
    return normalize(abs(d) * n - sign(d) * (dFdx(wrTall) * a + dFdy(wrTall) * b) * much + n * 1e-9);
  }`;

/** Ice: cloudy in the middle, pale cracks and strings of bubbles inside it, wet and shining, and light coming through at its edges. */
const ICE = {
  color: `
      { float cloud = smoothstep(0.42, 0.62, texture2D(uFbm, vWear.xy * 0.11 + vWear.z * 0.07).r);
        vec3 at = vWear * 0.5; vec2 iq = at.xy + at.zx * 0.7;
        float vein = smoothstep(0.022, 0.0, abs(texture2D(uFbm, iq * 0.22).r - 0.5)) + 0.6 * smoothstep(0.016, 0.0, abs(texture2D(uFbm, iq * 0.6 + 0.3).r - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.55, 0.78, 0.86), mix(diffuseColor.rgb, vec3(0.92, 0.97, 1.0), 0.55), clamp(cloud * 0.75 + vein * 0.6 + wrPit * 0.5, 0.0, 1.0)); }`,
  rough: 'roughnessFactor = clamp(0.1 + wrDirt * 0.35 + wrCut * 0.25, 0.06, 1.0);',
  light: `
      { float rim = pow(max(0.0, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 2.5); outgoingLight += diffuseColor.rgb * vec3(0.45, 0.85, 1.0) * rim * 0.45; }
      #include <opaque_fragment>`,
};
const _of = { uNoise: shared.uNoise, uFbm: shared.uFbm };
/** Weather a shader that has three's standard pieces in it. Say `noise: false` if it brings the noise textures itself; `ice` wears as ice does. */
export function weather(s, { noise = true, ice = false } = {}) {
  Object.assign(s.uniforms, _of);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWear, vWearN;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      { mat4 wm = modelMatrix;
        #ifdef USE_INSTANCING
          wm = wm * instanceMatrix;
        #endif
        vec3 size = vec3(length(wm[0].xyz), length(wm[1].xyz), length(wm[2].xyz));
        vWear = position * size; vWearN = normal / max(size, vec3(1e-4)); }`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vWear, vWearN; ${noise ? 'uniform sampler2D uNoise, uFbm;' : ''} ${WEAR}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float wrFar = length(vViewPosition), wrMetal = smoothstep(0.25, 0.6, metalness), wrShiny = smoothstep(0.75, 0.4, roughness);
      wearAt(vWear, normalize(vWearN), wrFar);
      ${ice ? ICE.color : `{ float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        // Rough things: uneven, mottled, a little pitted. Shiny ones: grime with a brown cast, thin scratches, and bare bright edges.
        diffuseColor.rgb *= 1.0 + wrGrain * mix(0.2, 0.05, wrShiny);
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.7, 0.67, 0.64), vec3(0.56, 0.5, 0.44), wrShiny), wrDirt);
        diffuseColor.rgb *= 1.0 - 0.32 * wrPit * (1.0 - wrShiny);
        vec3 bare = mix(mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.67), 0.7), vec3(0.75, 0.78, 0.82), wrMetal);
        diffuseColor.rgb = mix(diffuseColor.rgb, bare, clamp(wrEdge * 0.75 + wrCut * mix(0.16, 0.3, wrMetal), 0.0, 1.0) * mix(0.25, 1.0, wrShiny) * smoothstep(0.004, 0.06, lum + 0.03)); }`}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      // Smudges and rubbed places: a reflection slides over it and breaks up.
      ${ice ? ICE.rough : 'roughnessFactor = clamp(roughnessFactor + wrDirt * 0.3 * wrShiny - 0.07 * wrShiny + wrGrain * 0.09 + wrCut * 0.2 - wrEdge * 0.12, 0.05, 1.0);'}`)
    .replace('#include <opaque_fragment>', ice ? ICE.light : '#include <opaque_fragment>')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = wearTip(-vViewPosition, normal, mix(1.0, ${ice ? '0.5' : '0.1'}, wrShiny));`);
}
/** Materials that see through, or say `userData.clean`, stay as they are; those that say `userData.ice` wear as ice. */
export const weathers = (m) => m.isMeshStandardMaterial && (!m.transparent || !!m.userData.ice) && !m.userData.clean;

let on = false;
/** From here on, every standard material that has no shader work of its own is weathered. */
export function letThemWear() {
  if (on) return;
  on = true;
  const P = THREE.MeshStandardMaterial.prototype;
  P.onBeforeCompile = function (s) {
    if (weathers(this)) weather(s, { ice: !!this.userData.ice });
  };
  P.customProgramCacheKey = function () {
    if (this.onBeforeCompile !== P.onBeforeCompile) return this.onBeforeCompile.toString();
    return weathers(this) ? (this.userData.ice ? 'worn ice' : 'worn') : 'clean';
  };
}

/** A box with its edges taken off, so they catch the light like something made and not like something counted. */
export function bevelBox(x, y, z, nx = 1, ny = 1, nz = 1) {
  const least = Math.min(x, y, z), r = Math.min(least * 0.22, 0.012 + least * 0.06), g = new THREE.BoxGeometry(x, y, z, nx + 2, ny + 2, nz + 2);
  const p = g.attributes.position, n = g.attributes.normal, half = [x / 2, y / 2, z / 2], many = [nx, ny, nz];
  for (let i = 0; i < p.count; i++) {
    const at = [p.getX(i), p.getY(i), p.getZ(i)], face = [n.getX(i), n.getY(i), n.getZ(i)], out = [0, 0, 0];
    let turned = 0;
    for (let k = 0; k < 3; k++) {
      // Which row of points this is: the outermost ones are the bevel, the next ones its inner line.
      const cells = many[k] + 2, row = Math.round((at[k] / (half[k] * 2) + 0.5) * cells), inner = half[k] - r;
      if (Math.abs(face[k]) > 0.5) { at[k] = Math.sign(at[k]) * half[k]; out[k] += Math.sign(at[k]); continue; }
      if (row === 0 || row === cells) { at[k] = Math.sign(at[k]) * (half[k] - r * 0.3); out[k] += Math.sign(at[k]); turned++; } else at[k] = -inner + ((row - 1) / many[k]) * inner * 2;
    }
    if (turned) for (let k = 0; k < 3; k++) if (Math.abs(face[k]) > 0.5) at[k] -= Math.sign(at[k]) * r * 0.3 * turned;
    const L = Math.hypot(...out);
    p.setXYZ(i, ...at);
    n.setXYZ(i, out[0] / L, out[1] / L, out[2] / L);
  }
  return g;
}
