// Renderer: WebGPU with automatic WebGL2 fallback, three quality tiers, post-processing chain.
import * as THREE from 'three/webgpu';
import { pass, mrt, output, normalView, metalness, roughness, velocity, vec2, vec3, vec4, float, uniform, mix,
  packNormalToRGB, unpackRGBToNormal, sample, smoothstep, uv, length, clamp, dot, time, rand, fract, screenUV, oneMinus } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
export { THREE };

// Global post uniforms other modules animate (damage flash, power tint, slow-mo, etc.)
export const FX = {
  hurt: uniform(0), power: uniform(0), powerCol: uniform(new THREE.Color(1, .4, .1)), vignette: uniform(.35),
  flash: uniform(0), sat: uniform(1), grain: uniform(.025), exposure: uniform(1), chroma: uniform(0),
  // the district's grade (set from its sky preset): contrast round mid-grey, a multiplier for shadows and one for highlights
  contrast: uniform(1), shadowTint: uniform(new THREE.Color(1, 1, 1)), highTint: uniform(new THREE.Color(1, 1, 1)), gradeSat: uniform(1),
};
// set the district grade (neutral when g is missing)
export function setGrade(g = {}) {
  FX.contrast.value = g.contrast ?? 1; FX.gradeSat.value = g.sat ?? 1; FX.exposure.value = g.exposure ?? 1;
  FX.shadowTint.value.setRGB(...(g.shadow || [1, 1, 1])); FX.highTint.value.setRGB(...(g.high || [1, 1, 1]));
}

export const QUALITY = {
  low: { scale: 0.75, shadows: false, shadowMap: 0, post: 'min', maxLights: 4, particles: 0.4, drawDist: 70, detail: 0 },
  mid: { scale: 1.0, shadows: true, shadowMap: 1024, post: 'mid', maxLights: 8, particles: 0.7, drawDist: 110, detail: 1 },
  high: { scale: 1.25, shadows: true, shadowMap: 2048, post: 'high', maxLights: 12, particles: 1, drawDist: 160, detail: 2 },
};

export class Gfx {
  async init(canvas, qName = 'auto') {
    const qs = new URLSearchParams(location.search);
    const opts = { canvas, antialias: false, powerPreference: 'high-performance' };
    if (qs.has('gl') || !navigator.gpu) opts.forceWebGL = true;
    this.r = new THREE.WebGPURenderer(opts);
    try { await this.r.init(); } catch (e) { console.warn('WebGPU init failed, using WebGL', e); this.r = new THREE.WebGPURenderer({ ...opts, forceWebGL: true }); await this.r.init(); }
    this.gpu = !!this.r.backend.isWebGPUBackend;
    if (qName === 'auto') qName = this.gpu ? 'high' : (matchMedia('(pointer:coarse)').matches ? 'low' : 'mid');
    this.qName = qName; this.q = QUALITY[qName];
    const r = this.r;
    r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = this.q.shadows; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1016);
    this.scene.fog = new THREE.FogExp2(0x0b1016, 0.02);
    this.cam = new THREE.PerspectiveCamera(78, 1, 0.05, 400);
    this.scene.add(this.cam);
    this.fovBase = 78; this.fovKick = 0;
    this.buildPost();
    this.resize(); addEventListener('resize', () => this.resize());
    return this;
  }
  setQuality(qName) { this.qName = qName; this.q = QUALITY[qName]; this.r.shadowMap.enabled = this.q.shadows; this.buildPost(); this.resize(); }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.q.scale > 2 ? 2 : Math.min(devicePixelRatio || 1, 2) * this.q.scale);
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.updateFov();
  }
  updateFov() { const base = this.cam.aspect < 1 ? this.fovBase + 12 : this.fovBase; this.cam.fov = base + this.fovKick; this.cam.updateProjectionMatrix(); }
  // Final grade shared by every tier: exposure, saturation, vignette, hurt/power tint, flash, grain.
  grade(col) {
    let c = col.rgb.mul(FX.exposure).max(0);
    // district grade: contrast round mid-grey (in linear light, before tone mapping), then split toning by brightness
    c = c.div(0.18).pow(FX.contrast).mul(0.18);
    const l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = c.mul(mix(FX.shadowTint, FX.highTint, smoothstep(0.02, 0.6, l0)));
    const lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    let g = mix(vec3(lum), c, FX.sat.mul(FX.gradeSat));
    const d = length(uv().sub(0.5).mul(vec2(1.2, 1)));
    const vig = smoothstep(0.35, 0.95, d);
    g = g.mul(float(1).sub(vig.mul(FX.vignette)));
    g = mix(g, g.mul(vec3(1.6, .35, .3)).add(vec3(.12, 0, 0)), vig.mul(FX.hurt));
    g = mix(g, g.add(FX.powerCol.mul(.35)), vig.mul(FX.power));
    g = g.add(vec3(FX.flash));
    const n = rand(screenUV.add(fract(time.mul(7.13)))).sub(.5).mul(FX.grain);
    return vec4(g.add(n), 1);
  }
  buildPost() {
    if (this.pipe) { this.pipe.dispose?.(); this.pipe = null; }
    const P = this.q.post, r = this.r;
    this.pipe = new THREE.RenderPipeline(r);
    const p = pass(this.scene, this.cam);
    let col;
    if (P === 'high') {
      p.setMRT(mrt({ output, normal: packNormalToRGB(normalView), mr: vec2(metalness, roughness), velocity }));
      const c = p.getTextureNode('output'), d = p.getTextureNode('depth'), n = p.getTextureNode('normal'), m = p.getTextureNode('mr'), v = p.getTextureNode('velocity');
      p.getTexture('normal').type = THREE.UnsignedByteType; p.getTexture('mr').type = THREE.UnsignedByteType;
      const N = sample((u) => unpackRGBToNormal(n.sample(u)));
      const a = ao(d, N, this.cam); a.resolutionScale = 0.5; a.radius.value = 0.6;
      const A = a.getTextureNode().r;
      const s = ssr(c, d, N, { metalnessNode: m.r, roughnessNode: m.g, reflectNonMetals: true, camera: this.cam });
      s.resolutionScale = 0.5; s.maxDistance.value = 24; s.thickness.value = 0.15; if (s.quality) s.quality.value = 0.5;
      const wet = oneMinus(smoothstep(0.08, 0.55, m.g)).mul(0.8);
      const lit = vec4(c.rgb.mul(mix(float(1), A, 0.9)).add(s.rgb.mul(wet)), 1);
      const t = traa(lit, d, v, this.cam);
      col = t.add(bloom(t, 0.35, 0.5, 0.85));
    } else if (P === 'mid') {
      const c = p.getTextureNode('output');
      col = fxaa(c.add(bloom(c, 0.3, 0.5, 0.85)));
    } else {
      col = p.getTextureNode('output');
    }
    this.pipe.outputNode = this.grade(col);
    this.pipe.needsUpdate = true;
  }
  render() { this.pipe.render(); }
  stats() { const i = this.r.info; return { calls: i.render.drawCalls, tris: i.render.triangles, gpu: this.gpu, q: this.qName }; }
  async capture(type = 'image/jpeg', qual = 0.9) {
    // WebGPU canvases read back the last *presented* frame: render, let it present, then read.
    this.render(); await new Promise((r) => requestAnimationFrame(() => r())); await new Promise((r) => setTimeout(r, 30));
    this.render(); await new Promise((r) => requestAnimationFrame(() => r()));
    return this.r.domElement.toDataURL(type, qual);
  }
}
