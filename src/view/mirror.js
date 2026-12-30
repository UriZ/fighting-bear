// The world upside down in the ice. Everything that should be seen in it is drawn once more, turned over about the
// surface, simply lit; then the ice goes on top, as see-through as it is shiny just there. See lakeworld.js.
import * as THREE from 'three';
import { LAKE_Y } from '../sim/world.js';

/** Make `material` draw its mesh upside down in the ice, lit as it is the right way up. */
export function flipped(material, key = '') {
  const was = material.onBeforeCompile, name = material.customProgramCacheKey?.() ?? '';
  material.onBeforeCompile = (s, r) => {
    was?.call(material, s, r);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vOver;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal = -transformedNormal;')
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition = modelMatrix * mvPosition;
        vOver = mvPosition.y - ${LAKE_Y.toFixed(3)};
        mvPosition.y = ${(LAKE_Y * 2).toFixed(3)} - mvPosition.y;
        mvPosition = viewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vOver;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vOver < 0.0) discard;');
  };
  material.customProgramCacheKey = () => `flipped${name}${key}`;
  material.side = THREE.BackSide; // turned over, front faces face away
  return material;
}

const made = new Map();
/** The plain stand-in for `m` on `geo`: its colour, and whatever glows in it. */
function plain(m, geo, tint) {
  const painted = !!geo.attributes.color, lamps = !!geo.attributes.aMat, basic = m.isMeshBasicMaterial;
  const color = tint ?? (painted ? '#ffffff' : `#${(m.color ?? new THREE.Color('#888')).getHexString()}`), key = `${painted}${lamps}${basic}${color}`;
  if (made.has(key)) return made.get(key);
  const out = new THREE.MeshLambertMaterial({ vertexColors: painted, color: basic ? '#000000' : color });
  if (basic) out.emissive.copy(m.color);
  if (lamps) {
    out.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying float vLamp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = abs(aMat.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLamp;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vLamp * 2.4;');
    };
    out.customProgramCacheKey = () => 'lamps';
  }
  made.set(key, flipped(out));
  return out;
}

/** Give everything solid under `root` its reflection; `userData.tint` is its colour there, for what a shader paints. @returns the reflections, to show or hide */
export function reflect(root) {
  const list = [];
  root.traverse((o) => {
    if (!o.isMesh || o.userData.reflection || o.userData.reflected) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    // Of fur only the skin under it, and nothing made of light or glass.
    if (!m || m.transparent || m.isShaderMaterial || !(o.layers.mask & 1) || (o.isSkinnedMesh && !o.castShadow)) return;
    list.push(o);
  });
  return list.map((o) => {
    const m = plain(Array.isArray(o.material) ? o.material[0] : o.material, o.geometry, o.userData.tint);
    let r;
    if (o.isSkinnedMesh) (r = new THREE.SkinnedMesh(o.geometry, m)).bind(o.skeleton, o.bindMatrix);
    else if (o.isInstancedMesh) (r = new THREE.InstancedMesh(o.geometry, m, 0)), (r.instanceMatrix = o.instanceMatrix), (r.count = o.count);
    else r = new THREE.Mesh(o.geometry, m);
    r.frustumCulled = false;
    r.userData.reflection = true;
    o.userData.reflected = true;
    o.add(r);
    return r;
  });
}
