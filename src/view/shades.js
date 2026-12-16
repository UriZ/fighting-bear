import * as THREE from 'three';

/** Layer holding warm bodies. The normal camera never sees it. */
export const HEAT = 1;

/** Flat "how warm" picture of a body: hottest face on, cooler at the edges. `warmth` is shared by one animal. */
export function heatMaterial(warmth) {
  return new THREE.ShaderMaterial({
    uniforms: { uWarmth: warmth },
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN, vV;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vN = normalMatrix * objectNormal; vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uWarmth; varying vec3 vN, vV;
      void main() {
        float facing = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        gl_FragColor = vec4(uWarmth * (0.5 + 0.5 * facing), 0.0, 0.0, 1.0);
      }`,
  });
}

/** Wraparound infrared shades. The origin is between his ears, so tilting them slides them up his forehead. */
export function createShades() {
  const g = new THREE.Group();
  const frame = new THREE.MeshPhysicalMaterial({ color: '#0b0b10', roughness: 0.25, clearcoat: 1, side: THREE.DoubleSide });
  const lens = new THREE.MeshPhysicalMaterial({ color: '#4a0208', roughness: 0.12, metalness: 0.5, clearcoat: 1, emissive: '#ff1c0c', emissiveIntensity: 0.4 });
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a12').multiplyScalar(2.4) });
  const add = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = mat === frame;
    g.add(m);
  };
  // Outline of one eyepiece: broad at the brow, cut away over the muzzle.
  const outline = (x, k) => {
    const s = new THREE.Shape();
    const p = [[0.035, 0.07], [0.19, 0.1], [0.36, 0.085], [0.34, -0.035], [0.24, -0.095], [0.13, -0.08], [0.06, -0.01]];
    const cx = 0.195, cy = 0.005;
    const q = p.map(([a, b]) => new THREE.Vector2((cx + (a - cx) * k) * x, cy + (b - cy) * k));
    s.setFromPoints(new THREE.CatmullRomCurve3(q.map((v) => new THREE.Vector3(v.x, v.y, 0)), true, 'catmullrom', 0.25).getPoints(42).map((v) => new THREE.Vector2(v.x, v.y)));
    return s;
  };
  // Bend the flat front around his face.
  const wrap = (geo) => {
    const a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) a.setZ(i, a.getZ(i) + 0.45 - a.getX(i) ** 2 * 1.5);
    geo.computeVertexNormals();
    return geo;
  };
  for (const x of [-1, 1]) {
    add(wrap(new THREE.ExtrudeGeometry(outline(x, 1.12), { depth: 0.03, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 })), frame);
    add(wrap(new THREE.ExtrudeGeometry(outline(x, 0.86), { depth: 0.05, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 })), lens);
  }
  add(wrap(new THREE.BoxGeometry(0.13, 0.045, 0.05, 6)), frame);
  add(wrap(new THREE.BoxGeometry(0.6, 0.014, 0.05, 24).translate(0, 0.118, 0.02)), light);
  // One band from hinge to hinge around the back of his head.
  const band = (r, h, mat, from, to, y = 0) => {
    const s = new THREE.Shape();
    s.absellipse(0, 0, 0.41 + r, 0.44 + r, from, to, false);
    s.absellipse(0, 0, 0.395, 0.425, to, from, true);
    add(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 40 }).rotateX(Math.PI / 2).translate(0, y + h / 2, 0), mat);
  };
  band(0.012, 0.06, frame, Math.PI * -1.2, Math.PI * 0.2, 0.03);
  band(0.024, 0.016, light, Math.PI * -0.62, Math.PI * -0.38, 0.03);
  g.userData.lens = lens;
  return g;
}
