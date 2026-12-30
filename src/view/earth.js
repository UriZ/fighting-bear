// The Earth as it looks from space: the real coastlines, deserts and forests, with weather curling over it.
import * as THREE from 'three';

/** Coastlines, as [longitude, latitude] all the way round. The shader breaks them up into bays and capes. */
const LAND = [
  // Africa and Madagascar
  [-17,15,-16,21,-13,28,-9,32,-6,35.5,0,36,10,37,11,34,15,32,20,32.5,25,31.7,32,31,34,27.5,37,21,39.5,15.5,43,11.8,51,11.8,48,4.5,42,-1.5,39.5,-5,40.5,-14.5,35,-20,35.5,-24,32.7,-28,28,-33,20,-34.8,18,-32,15,-26.5,12,-17,13.5,-10,9,-1,9.5,4,4.5,6.3,-4,5.2,-8,4.4,-13,8.5],
  [49.3,-12,50.4,-15.5,47,-25,44,-24.5,43.5,-21,44.5,-16.5],
  // Europe and Asia
  [-9,37,-9,43,-1.5,43.5,-1.5,46.5,-4.5,48.3,1.5,50,4.5,52.5,8.5,54,8.3,57,10.5,57.5,11,54.3,19,54.5,21.5,57.5,24,59,29,60,22.5,60.2,21.5,63,25,65.2,22,65.7,17.5,62,18.5,60,16.5,57,14,55.5,12.5,56.2,10.5,59.2,7,58,5,61,11,64.5,16,68.8,25,71,31,70,41,67,40,64.5,44,66,44.5,68.3,54,68.5,60,69.7,68,68.5,69,73,73,71,80,73.5,87,75,104,77.7,113,73.8,129,71.5,140,72.5,152,71,160,69.7,171,70,180,69,180,65,177,62.5,170,60,163,58.5,162,55,157,51,156,57,161,61,155,59.3,143,59.3,135,54.8,141,52.5,139,47.5,132,43.2,128,41,129.3,37,126.5,34.5,126,37.7,121.5,39.5,118,39,122,37,119.5,35,121.8,31.5,121,28,117,23.7,110,21,108,21.5,106,18.5,109,13,106.5,9.5,105,9,102.5,12.2,100.5,13.4,99.5,10,103.4,4,103.7,1.4,101,3,98.5,8,98,15,94.5,16,92,21.5,88,21.7,85,19.7,80.2,15,80,11,77.5,8,74.5,13.5,72.8,20,69.5,22,66.5,25,61,25.2,57,26.7,51,28,48.5,30,51,24.5,54,24,56.3,26,59.5,22.5,55,17.3,45,12.8,42.8,15,39,21.5,35,28,34.5,31.5,36,36.5,30.5,36.5,27,37.5,26.5,40,29,41.2,36,41.8,41.5,41.6,37.5,44.7,39,47,35,46,33.5,44.6,30.7,46.4,28,43.5,28.7,41.3,26,40.7,23.5,40.2,24,38,22.7,36.5,19.5,40.5,19.2,42,13.7,45.5,12.5,44,18.4,40,16.2,38,15.5,40,11,42.4,8.8,44.4,3.2,43.2,0,39,-2,36.8,-5.5,36],
  [-5.5,50,1,51,1.5,52.8,-1.5,55,-2,57.7,-5,58.5,-5.5,56,-3,54,-4.5,53,-5,51.7], [-10,52,-6.3,52.2,-6,54.5,-8,55.2,-10,54], [-24,65.5,-18,63.4,-14,65,-16,66.5,-22,66.3],
  // Japan and the islands down to Australia
  [130,32,135.5,33.7,140.5,35.5,142,39.5,140,41,139,38,133,35.5], [140,42,145,43.5,142,45.4], [95.5,5.5,104,-1.5,105.8,-5.8,102,-4,98,1.5], [105.5,-6.5,114.5,-7.8,114,-8.7,106,-7.4],
  [109,1.5,113,3.2,117,7,119,5,117.5,0.8,116,-4,110.5,-3], [119,-5,121,-3,123,-1,121,0.5,125,1.5,120,1,119,-2], [131,-1,135,-3.3,141,-2.6,147,-6,150.5,-10.5,143,-9,138,-8.3,133,-4], [120.5,18.3,122,17,124,13,126,7,122,7,120,14], [80,9.5,81.8,7,80.3,6],
  [114,-22,122,-18,126.5,-14,130.5,-11.5,136.5,-12,135.5,-15,140,-17.5,142.5,-10.8,145.5,-15,149,-20.5,153.3,-26,151,-33.5,147,-38.5,140.5,-38,138,-34,132,-32,124,-33.3,115,-34.3,113.7,-26], [145,-41,148.2,-41,147,-43.6], [173,-34.5,178.5,-37.7,175.2,-41.5,174,-39], [172.7,-40.6,174,-42,168.5,-46.6,166.5,-45.8],
  // North America, Greenland and the far north
  [-168,65.6,-166,68.3,-156,71.3,-141,69.7,-128,70.5,-115,68.5,-95,68,-94,72,-86,69.5,-81,69,-87,64.5,-94.5,60,-92.5,57,-82.5,55,-79.5,51.3,-79,54.8,-77,60,-78,62.4,-70,61,-65,58.5,-61,56,-56,52,-66,50,-64.5,46.5,-61,46,-66,43.7,-70,43.5,-70.5,41.7,-74,40.5,-76,35.2,-81,31.5,-80.2,25.5,-82.7,28,-84.5,30,-90,29.3,-97,28,-97.5,22,-95,18.3,-91,18.6,-90,21.2,-87,21.3,-88.5,16,-83.3,15,-83.5,10.8,-79.5,9.5,-77.3,8.4,-80,7.4,-85.7,10,-94,16,-105,20,-109.5,25.5,-114.7,31.5,-109.7,23,-115,28.5,-117.2,32.7,-120.7,34.6,-124.3,40.3,-124,47.5,-130,54,-137,58.5,-148,60.3,-153,58.5,-163,55,-158,58.5,-165,61.5,-161,64.5],
  [-73,78,-60,82,-32,83.5,-18,80,-22,72,-27,68.5,-40,65,-44,60,-52,65,-54,70,-60,76], [-62,66.5,-68,62.8,-78,64.5,-73,67,-88,73,-80,73.7,-68,70], [-90,76.5,-75,78.5,-62,82.5,-90,81.5], [-117,70,-105,69,-105,73,-118,73],
  [-85,22,-80,23.1,-74.3,20.2,-77.5,20], [-74.4,18.4,-72,19.9,-68.5,18.5], [-59,47.7,-53,46.8,-56,51.5],
  // South America, and Antarctica
  [-77.3,8.4,-71.7,12.3,-62,10.7,-52,5,-50,0,-44,-2.5,-35.2,-5.5,-35,-9,-39,-13.5,-41,-22,-48.5,-26,-53.5,-33.5,-58,-34.5,-57,-38,-62,-39,-65,-42,-67.5,-46,-69,-51,-65.3,-54.8,-71,-54,-74.5,-50,-73.5,-40,-71.5,-30,-70.3,-18.4,-76,-14,-81,-6,-80,-3,-80,1,-77.5,4],
  [-180,-78,-150,-77,-120,-74,-100,-73,-75,-72,-58,-63.5,-62,-70,-60,-75,-35,-78,-10,-71,30,-69.5,60,-67.5,90,-66.5,130,-66,160,-70,170,-78,180,-78,180,-90,-180,-90],
];
const LAKES = [[47,45,51,47,53,45,51,42,54,40,53.5,37,50,37.5,49,41], [-92,47,-85,48.5,-83,46,-88,46.5], [-87.8,42,-86.3,42,-85,45.8,-87.5,45.5], [32,0.3,34,0.3,33.7,-2.6,31.8,-2.4]];
/** Where it's bare and where it's thick with trees: [longitude, latitude, how wide, how tall], in degrees. */
const DRY = [[2,24,22,9], [24,24,16,8], [46,24,11,9], [58,32,9,7], [64,41,12,6], [84,40,11,5], [103,42,12,5], [71,27,5,5], [20,-23,8,7], [132,-25,16,9], [-112,34,8,8], [-104,28,5,6], [-69,-23,3,9], [-68,-44,4,8]];
const LUSH = [[-62,-5,14,11], [-52,-12,8,8], [21,1,12,7], [102,14,9,9], [114,0,10,6], [140,-5,9,4], [-87,15,7,5], [-82,35,8,7], [10,50,14,7], [110,27,10,6], [-123,50,5,8], [50,-19,3,6]];
const HIGH = [[88,32,16,5], [76,36,8,4], [-70,-18,4,14], [-73,-38,3,10], [-112,44,7,9], [-124,56,6,7], [38,9,5,5], [10,46.5,5,1.6], [44,42,6,1.6], [95,50,10,4], [130,62,14,5]];

/** The world map as bytes, `w` by `w / 2`: red how sure it is land (soft at the coast), green trees less desert, blue mountains. */
export function earthMap(w = 768) {
  const h = w / 2, land = new Float32Array(w * h);
  const fill = (ring, v) => {
    for (let y = 0; y < h; y++) {
      const lat = 90 - ((y + 0.5) / h) * 180, cuts = [];
      for (let i = 0, n = ring.length; i < n; i += 2) {
        const x0 = ring[i], y0 = ring[i + 1], x1 = ring[(i + 2) % n], y1 = ring[(i + 3) % n];
        if (y0 > lat !== y1 > lat) cuts.push(x0 + ((lat - y0) / (y1 - y0)) * (x1 - x0));
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2)
        for (let x = Math.max(0, Math.ceil(((cuts[i] + 180) / 360) * w - 0.5)); x < w && (x + 0.5) / w <= (cuts[i + 1] + 180) / 360; x++) land[y * w + x] = v;
    }
  };
  for (const r of LAND) fill(r, 1);
  for (const r of LAKES) fill(r, 0);
  // Soften it, so the shader has a slope at the coast to cut bays and capes out of.
  const R = Math.max(1, Math.round(w / 340));
  const blur = (from, dx, dy) => {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let k = -R; k <= R; k++) s += from[Math.min(h - 1, Math.max(0, y + k * dy)) * w + ((x + k * dx + w) % w)];
        out[y * w + x] = s / (2 * R + 1);
      }
    return out;
  };
  const soft = blur(blur(blur(blur(land, 1, 0), 0, 1), 1, 0), 0, 1), data = new Uint8Array(w * h * 4);
  const near = (list, lon, lat) => list.reduce((m, [x, y, rx, ry]) => Math.max(m, Math.exp(-(((lon - x) / rx) ** 2) - ((lat - y) / ry) ** 2)), 0);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const lon = ((x + 0.5) / w) * 360 - 180, lat = 90 - ((y + 0.5) / h) * 180, o = y * w + x, on = soft[o] > 0.02;
      data[o * 4] = soft[o] * 255;
      data[o * 4 + 1] = on ? Math.max(0, Math.min(255, 128 + 127 * (near(LUSH, lon, lat) - near(DRY, lon, lat)))) : 128;
      data[o * 4 + 2] = on ? near(HIGH, lon, lat) * 255 : 0;
      data[o * 4 + 3] = 255;
    }
  return { data, w, h };
}
let map;
export function earthTexture() {
  if (map) return map;
  const { data, w, h } = earthMap();
  map = new THREE.DataTexture(data, w, h);
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** GLSL: `earth(l, n, v, sun)`, its colour where `l` is the place on the globe, `n` the way it faces out there, and `sun` and `v` the ways to the sun and the eye. */
export const EARTH = /* glsl */ `
  uniform sampler2D uMap;
  vec4 atlas(vec3 l) { return texture2D(uMap, vec2(atan(l.x, l.z) / 6.2831853 + 0.5, 0.5 - asin(clamp(l.y, -1.0, 1.0)) / 3.14159265)); }
  // Turned round a storm's eye, the more the nearer.
  vec3 storm(vec3 l, vec3 eye, float turn, float wide) {
    float d = distance(l, eye), a = turn * exp(-d * d / (wide * wide)) * (1.0 + 0.09 / (d + 0.05)), c = cos(a), s = sin(a);
    return l * c + cross(eye, l) * s + eye * dot(eye, l) * (1.0 - c);
  }
  float clouds(vec3 l) {
    vec3 q = l;
    q = storm(q, normalize(vec3(-0.45, 0.62, 0.62)), 2.6, 0.24); q = storm(q, normalize(vec3(-0.35, -0.72, 0.6)), -2.8, 0.26);
    q = storm(q, normalize(vec3(0.62, -0.66, 0.4)), -2.4, 0.24); q = storm(q, normalize(vec3(-0.72, 0.28, 0.62)), 3.2, 0.13);
    q = storm(q, normalize(vec3(0.7, 0.66, -0.2)), 2.4, 0.25); q = storm(q, normalize(vec3(0.3, 0.3, -0.9)), 3.0, 0.14); q = storm(q, normalize(vec3(-0.6, -0.6, -0.6)), -2.5, 0.28);
    // Blown along by the winds: streaked round the globe, and torn finer and finer.
    q += 0.10 * (vec3(tri(q, 2.4), tri(q + 3.0, 2.4), tri(q + 6.0, 2.4)) - 0.5);
    float n = tri(q * vec3(1.0, 1.9, 1.0), 2.6) * 0.5 + tri(q * vec3(1.0, 1.5, 1.0) + 5.0, 7.5) * 0.3 + tri(q, 23.0) * 0.2;
    // From low over it, down to the single banks and puffs.
    if (uRound < 0.5) n += (tri(q, 64.0) - 0.48) * 0.3 + (tri(l, 190.0) - 0.48) * 0.2;
    float lat = asin(clamp(l.y, -1.0, 1.0));
    // Storm tracks round both ends, a broken belt of thunderheads along the middle, clear air over the deserts between.
    float belt = 0.115 * exp(-pow((abs(lat) - 0.95) / 0.3, 2.0)) + 0.07 * exp(-pow((lat - 0.08) / 0.13, 2.0)) - 0.075 * exp(-pow((abs(lat) - 0.42) / 0.17, 2.0));
    return smoothstep(0.475, 0.68, n + belt);
  }
  vec3 earth(vec3 l, vec3 n, vec3 v, vec3 sun) {
    vec4 m = atlas(l);
    float f1 = tri(l, 9.0), f2 = tri(l, 31.0), f3 = tri(l, 90.0), lat = abs(asin(clamp(l.y, -1.0, 1.0)));
    float coast = m.r + (f1 - 0.48) * 0.30 + (f2 - 0.48) * 0.26 + (f3 - 0.48) * 0.12, land = smoothstep(0.47, 0.53, coast);
    // The sea: near black out deep, blue-green over the shelves.
    vec3 sea = mix(vec3(0.004, 0.017, 0.05), vec3(0.008, 0.038, 0.09), f1);
    sea = mix(sea, vec3(0.02, 0.15, 0.2), smoothstep(0.12, 0.47, coast) * 0.65);
    // The land: rainforest, savannah, steppe, sand; brown and creased where it's high, tundra towards the poles.
    float lush = (m.g - 0.5) * 2.0 + (f1 - 0.48) * 0.9 + (f2 - 0.48) * 0.5;
    vec3 ground = mix(vec3(0.17, 0.155, 0.065), vec3(0.025, 0.075, 0.02), smoothstep(-0.1, 0.55, lush));
    ground = mix(ground, mix(vec3(0.42, 0.28, 0.14), vec3(0.56, 0.43, 0.26), f2), smoothstep(-0.12, -0.5, lush));
    ground = mix(ground, vec3(0.13, 0.115, 0.075), smoothstep(0.85, 1.12, lat + (f1 - 0.48) * 0.3) * 0.8);
    float ridge = 1.0 - abs(f2 * 2.0 - 1.0);
    ground = mix(ground, vec3(0.2, 0.14, 0.09) * (0.6 + ridge), m.b * 0.7);
    ground *= 0.72 + 0.6 * f3;
    float snow = max(smoothstep(1.13, 1.24, lat + (f1 - 0.48) * 0.24 + (l.y < 0.0 ? 0.03 : 0.0)), smoothstep(0.86, 1.1, m.b * 0.62 + ridge * 0.35 + lat * 0.14) * 0.85);
    // Greenland is all ice.
    snow = max(snow, smoothstep(0.32, 0.22, distance(l, vec3(-0.19, 0.95, 0.22))));
    vec3 col = mix(sea, mix(ground, vec3(0.78, 0.84, 0.9), snow), land);
    col = mix(col, vec3(0.7, 0.79, 0.88), smoothstep(1.30, 1.38, lat + (f2 - 0.48) * 0.35) * (1.0 - land)); // pack ice
    float day = dot(n, sun), lit = smoothstep(-0.06, 0.3, day) * (0.25 + 0.75 * max(day, 0.0));
    // Clouds, with their shadows beside them, thicker ones brighter, and blue on the side away from the sun.
    vec3 at = l + vec3(uTime * 0.0016, 0.0, 0.0);
    float cl = clouds(at), high = clouds(normalize(at + (sun - n * day) * 0.02));
    col *= 1.0 - 0.55 * high * (1.0 - cl);
    // The sun on the sea: a wide soft patch of light, not on land and not through cloud.
    float glint = pow(max(dot(reflect(-sun, n), v), 0.0), 26.0);
    vec3 c = col * (0.012 + 1.75 * lit) + vec3(1.0, 0.9, 0.72) * glint * 0.3 * (1.0 - land) * (1.0 - cl) * smoothstep(0.0, 0.2, day);
    vec3 white = mix(vec3(0.62, 0.7, 0.82), vec3(1.0, 0.99, 0.97), smoothstep(-0.25, 0.2, cl - high * 0.75)) * (0.75 + 0.35 * tri(at, 40.0));
    c = mix(c, white * (0.008 + 1.12 * lit), cl * 0.94);
    // Orange along the line of dusk, city lights beyond it.
    c *= mix(vec3(1.0), vec3(1.25, 0.82, 0.55), smoothstep(0.24, 0.02, abs(day - 0.03)) * 0.7);
    c += vec3(1.0, 0.72, 0.36) * land * (1.0 - snow) * (1.0 - cl) * smoothstep(0.02, -0.14, day) * smoothstep(0.62, 0.74, tri(l, 75.0) * 0.72 + 0.36 * f1 + 0.05 * f2) * (0.3 + 0.7 * smoothstep(-0.5, 0.1, lush)) * 0.6;
    // The air: a thin blue veil that thickens to the edge.
    float up = max(dot(n, v), 0.0);
    c = mix(c, vec3(0.24, 0.45, 0.82) * (0.05 + 1.05 * smoothstep(-0.12, 0.45, day)), 0.05 + 0.75 * pow(max(0.0, 1.0 - up), 3.2));
    return c;
  }`;
