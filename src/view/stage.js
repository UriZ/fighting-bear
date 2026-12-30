import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HEAT } from './shades.js';

const Grade = {
  uniforms: { tDiffuse: { value: null }, uHurt: { value: 0 }, tHeat: { value: null }, uPixel: { value: new THREE.Vector2(1, 1) }, uInfrared: { value: 0 }, uWater: { value: 0 }, uClock: { value: 0 }, uHeat: { value: 0 }, uRoar: { value: new THREE.Vector4(0.5, 0.5, 0, 0) }, uWide: { value: 1 }, uDot: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `varying vec2 vU; uniform sampler2D tDiffuse; uniform float uHurt, uInfrared, uWater, uClock, uHeat; uniform sampler2D tHeat; uniform vec2 uPixel; uniform vec4 uRoar; uniform float uWide; uniform vec2 uDot;
    // Violet, red, orange, then white hot.
    vec3 thermal(float h) {
      vec3 c = mix(vec3(0.16, 0.05, 0.5), vec3(0.85, 0.06, 0.3), smoothstep(0.12, 0.45, h));
      c = mix(c, vec3(1.0, 0.48, 0.05), smoothstep(0.45, 0.72, h));
      return mix(c, vec3(1.0, 0.95, 0.66), smoothstep(0.72, 1.0, h));
    }
    vec3 infrared(vec3 c, float l) {
      // Bodies write red only, lasers their own colour.
      vec3 t = texture2D(tHeat, vU).rgb;
      float body = max(t.r, max(t.g, t.b)), halo = 0.0;
      for (int i = 0; i < 12; i++) {
        float a = float(i) * 2.399963, r = 3.0 + float(i) * 1.5;
        halo += texture2D(tHeat, vU + vec2(cos(a), sin(a)) * r * uPixel).r;
      }
      // Fire, lasers and fish show up by their colour.
      float fire = smoothstep(0.22, 0.75, c.r - c.b) * 0.85;
      float h = max(max(body, halo / 12.0 * 0.55), fire);
      vec3 cold = mix(vec3(0.01, 0.025, 0.1), vec3(0.06, 0.25, 0.58), smoothstep(0.0, 0.5, l));
      cold = mix(cold, vec3(0.34, 0.7, 0.86), smoothstep(0.4, 0.95, l));
      cold += vec3(0.25, 0.6, 0.6) * smoothstep(0.3, 0.6, c.b - c.r) * smoothstep(0.5, 0.9, l);
      cold = mix(cold, thermal(h) * (0.85 + 0.3 * l), smoothstep(0.05, 0.3, h));
      return cold * (0.95 + 0.05 * sin(vU.y / uPixel.y * 2.1));
    }
    void main() {
      vec2 d = vU - 0.5;
      // Under water the picture swims a little.
      vec2 at = vU + uWater * 0.0016 * vec2(sin(vU.y * 17.0 + uClock * 1.7), cos(vU.x * 13.0 + uClock * 1.4));
      // Rocket heat: the air shimmers.
      at += uHeat * 0.004 * vec2(sin(vU.y * 70.0 + uClock * 31.0), cos(vU.x * 55.0 + uClock * 27.0));
      // A roar goes through the air itself: a ring of squeezed light running out from his mouth (uRoar: where, how far, how strong).
      vec3 c;
      if (uRoar.w > 0.001) {
        vec2 q = (vU - uRoar.xy) * vec2(uWide, 1.0); float r = length(q), off = r - uRoar.z;
        vec2 push = q / max(r, 0.001) * (sin(off * 46.0) * smoothstep(0.17, 0.0, abs(off)) + 0.25 * sin(r * 90.0 - uClock * 60.0) * smoothstep(0.34, 0.0, r)) * uRoar.w * 0.011;
        at += push / vec2(uWide, 1.0);
        // It splits the colours a hair at its edge.
        c = vec3(texture2D(tDiffuse, at + push * 0.28).r, texture2D(tDiffuse, at).g, texture2D(tDiffuse, at - push * 0.28).b);
      } else {
        // Sharper: each dot is pushed away from its neighbours, less where they already differ a lot, so nothing gets a halo.
        c = texture2D(tDiffuse, at).rgb;
        vec3 n = texture2D(tDiffuse, at + vec2(0.0, uDot.y)).rgb, s = texture2D(tDiffuse, at - vec2(0.0, uDot.y)).rgb, e = texture2D(tDiffuse, at + vec2(uDot.x, 0.0)).rgb, w = texture2D(tDiffuse, at - vec2(uDot.x, 0.0)).rgb;
        vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
        float k = -0.17 * sqrt(clamp(min(lo.g, 1.0 - hi.g) / max(hi.g, 0.001), 0.0, 1.0));
        c = clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), 0.0, 1.0);
      }
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.16);
      c = pow(max(c, 0.0), vec3(1.07));
      c *= mix(vec3(0.94, 1.0, 1.07), vec3(1.02, 1.0, 0.98), smoothstep(0.05, 0.7, l));
      float v = dot(d, d);
      // They slide down over the view from the top.
      float edge = 1.0 - uInfrared * 1.05;
      if (uInfrared > 0.0 && vU.y > edge) c = infrared(c, l) + vec3(1.0, 0.16, 0.06) * (1.0 - smoothstep(0.0, 0.02, vU.y - edge)) * step(uInfrared, 0.99);
      c *= 1.0 - v * 0.75;
      c = mix(c, vec3(0.8, 0.05, 0.03), uHurt * smoothstep(0.08, 0.5, v));
      // ...and burns orange-white, hottest round the edges.
      c = mix(c, c * vec3(1.3, 0.9, 0.62) + vec3(0.35, 0.12, 0.02), uHeat * (0.3 + 0.7 * smoothstep(0.04, 0.45, v)));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/**
 * One invalid pixel would be blurred over the whole screen as black, which is what
 * the claw did on phones. Drop any before the blur. The clamp is a second net:
 * some compilers assume isnan() is never true.
 */
export function guardBloom(bloom) {
  const pick = bloom.materialHighPassFilter;
  const clean = pick.fragmentShader.replace(/(vec4 texel = texture2D\(\s*tDiffuse,\s*vUv\s*\);)/, '$1\n if (any(isnan(texel)) || any(isinf(texel))) texel = vec4(0.0);\n texel = clamp(texel, 0.0, 200.0);');
  if (clean === pick.fragmentShader) console.warn('bloom guard not applied');
  pick.fragmentShader = clean;
}

const _clear = new THREE.Color();

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 900);
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }));
    // Only the picture of the world is antialiased; doing the steps after it that way too costs a lot and shows nothing.
    this.composer.renderTarget1.samples = 0;
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.4, 1.0);
    guardBloom(this.bloom);
    // Glow is soft: a quarter of the picture is plenty for it.
    const fit = this.bloom.setSize.bind(this.bloom);
    this.bloom.setSize = (w, h) => fit(w / 2, h / 2);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(Grade);
    this.composer.addPass(this.grade);
    this.heat = new THREE.WebGLRenderTarget(4, 4);
    this.grade.uniforms.tHeat.value = this.heat.texture;
    this.ratio = Math.min(devicePixelRatio, 1.5);
    // Small dense screens look rough below one pixel per point, and have few pixels to save.
    this.minRatio = Math.min(innerWidth, innerHeight) < 600 ? 1 : 0.75;
    // As sharp as the screen itself, up to two dots to the point, if the machine turns out to manage it.
    this.maxRatio = Math.min(devicePixelRatio, 2);
    this.slow = this.easy = this.age = 0;
    this.strikes = {};
    this.onResize = () => {};
    // Watch the canvas, not the window: phone address bars change one without the other.
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }
  resize() {
    const { clientWidth, clientHeight } = this.renderer.domElement;
    const w = clientWidth || 1280, h = clientHeight || 720;
    this.camera.aspect = this.grade.uniforms.uWide.value = w / h;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    this.grade.uniforms.uDot.value.set(1 / Math.round(w * this.ratio), 1 / Math.round(h * this.ratio));
    const k = this.ratio / 2;
    this.heat.setSize(Math.ceil(w * k), Math.ceil(h * k));
    this.grade.uniforms.uPixel.value.set(1 / this.heat.width, 1 / this.heat.height);
    this.camera.updateProjectionMatrix();
    this.onResize(h * this.ratio);
  }
  /** Drop resolution when the machine can't keep up, rather than dropping frames; and after a good while of keeping up easily, try a step sharper. What proved too much twice isn't tried again. */
  adapt(dt) {
    if (dt > 0.06) return; // a hitch or tab switch says nothing about steady speed
    // Nor do the first seconds, while everything is still being got ready.
    if ((this.age += dt) < 4) return;
    this.slow = THREE.MathUtils.lerp(this.slow, dt, 0.015);
    if (this.slow > 1 / 48 && this.ratio > this.minRatio) {
      const less = Math.max(this.minRatio, this.ratio - 0.25);
      if ((this.strikes[this.ratio] = (this.strikes[this.ratio] ?? 0) + 1) > 1) this.maxRatio = less;
      this.ratio = less;
      this.slow = 1 / 60;
      this.easy = 0;
      this.resize();
      return;
    }
    this.easy = this.slow < 1 / 57 ? this.easy + dt : 0;
    if (this.easy > 6 && this.ratio < this.maxRatio) {
      this.ratio = Math.min(this.maxRatio, this.ratio + 0.25);
      this.easy = 0;
      this.resize();
    }
  }
  /** 0 is ordinary sight, 1 is infrared; between the two the shades are on their way down. */
  set infrared(k) {
    this.grade.uniforms.uInfrared.value = k;
  }
  /** Warm bodies alone, with nothing in the way: that is how the shades see through ice. */
  renderHeat() {
    const { renderer: r, camera, scene } = this;
    const shadows = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    camera.layers.set(HEAT);
    r.setRenderTarget(this.heat);
    r.getClearColor(_clear);
    const alpha = r.getClearAlpha();
    r.setClearColor(0, 1);
    r.clear();
    r.render(scene, camera);
    r.setClearColor(_clear, alpha);
    r.setRenderTarget(null);
    camera.layers.set(0);
    r.shadowMap.autoUpdate = shadows;
  }
  render() {
    if (this.grade.uniforms.uInfrared.value > 0) this.renderHeat();
    this.composer.render();
  }
}
