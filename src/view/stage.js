import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const Grade = {
  uniforms: { tDiffuse: { value: null }, uHurt: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `varying vec2 vU; uniform sampler2D tDiffuse; uniform float uHurt;
    void main() {
      vec2 d = vU - 0.5;
      vec3 c = texture2D(tDiffuse, vU).rgb;
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.16);
      c = pow(max(c, 0.0), vec3(1.07));
      c *= mix(vec3(0.94, 1.0, 1.07), vec3(1.02, 1.0, 0.98), smoothstep(0.05, 0.7, l));
      float v = dot(d, d);
      c *= 1.0 - v * 0.75;
      c = mix(c, vec3(0.8, 0.05, 0.03), uHurt * smoothstep(0.08, 0.5, v));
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
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.4, 1.0);
    guardBloom(this.bloom);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(Grade);
    this.composer.addPass(this.grade);
    this.ratio = Math.min(devicePixelRatio, 1.5);
    // Small dense screens look rough below one pixel per point, and have few pixels to save.
    this.minRatio = Math.min(innerWidth, innerHeight) < 600 ? 1 : 0.75;
    this.slow = 0;
    this.onResize = () => {};
    // Watch the canvas, not the window: phone address bars change one without the other.
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }
  resize() {
    const { clientWidth, clientHeight } = this.renderer.domElement;
    const w = clientWidth || 1280, h = clientHeight || 720;
    this.camera.aspect = w / h;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    this.camera.updateProjectionMatrix();
    this.onResize(h * this.ratio);
  }
  /** Drop resolution when the machine can't keep up, rather than dropping frames. */
  adapt(dt) {
    if (dt > 0.06) return; // a hitch or tab switch says nothing about steady speed
    this.slow = THREE.MathUtils.lerp(this.slow, dt, 0.015);
    if (this.slow > 1 / 48 && this.ratio > this.minRatio) {
      this.ratio = Math.max(this.minRatio, this.ratio - 0.25);
      this.slow = 1 / 60;
      this.resize();
    }
  }
  render() {
    this.composer.render();
  }
}
