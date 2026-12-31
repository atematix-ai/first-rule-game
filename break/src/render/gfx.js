// Renderer: WebGPU with automatic WebGL2 fallback, three quality tiers, post-processing chain.
import * as THREE from 'three/webgpu';
import { pass, mrt, output, normalView, metalness, roughness, velocity, vec2, vec3, vec4, float, uniform, mix,
  packNormalToRGB, unpackRGBToNormal, sample, smoothstep, uv, length, clamp, dot, time, rand, fract, screenUV, oneMinus, getNormalFromDepth, rtt } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { ssao } from 'three/addons/tsl/display/SSAONode.js';
import { defineUp, upOn } from './upgrades.js';
import { planarRender } from './planar.js';
import { mirrorRender } from './mirrors.js';
import { volumetric, volumeFrame } from './volume.js';
import { motionBlur, motionFrame } from './motion.js';
import { filmGrade } from './grade.js';
import { airFrame, beamOwner } from './beams.js';
import { quickSoft, glowGain, glowOwner } from './nightglow.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { sharpen } from 'three/addons/tsl/display/SharpenNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { contactOver, shadeFrame } from './contact.js';
import { lensAt } from './rain.js';
import { SUN, SUNC, footLight, FAST, fastFrame, cardName, lightStart, startQuality, Governor } from './fast.js';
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

// Upgrade 4: ambient occlusion (switch 'ao', rebuilds the post chain). Soft contact shade where things meet,
// with a radius in metres fitted to this scene (a 1.8 m player, crates of 0.6-1.2 m, 3-4 m rooms): 0.8 m reaches
// under a crate, into a wall-floor corner and round a doorway without darkening whole rooms. Half resolution,
// a rotated Vogel disk, then a separable depth-aware blur, so no noise shows and edges do not bleed. It mostly
// shades indirect light: where a pixel is brightly lit (sun, a lamp) it is pulled back, as AO would not darken
// direct light. High: normals from the G-buffer; medium: normals rebuilt from depth; low: off (no post at all).
let GFXI = null;
// Upgrade 27: contrast-adaptive sharpening of the finished picture (medium and high), which gives back the fine
// detail the anti-aliasing softens; edges already sharp are left alone.
defineUp('sharp', '27 · صورة أوضح', { desc: 'شحذ خفيف للتفاصيل بعد تنعيم الحواف (الجودة المتوسطة والعالية)', onChange: () => GFXI?.buildPost() });
defineUp('ao', '4 · Ambient occlusion', { desc: 'Soft contact shade in corners, gaps and under things (high and medium quality)', onChange: () => GFXI?.buildPost() });
function aoApply(c, A) {
  const lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  return mix(float(1), A, float(0.8).mul(oneMinus(smoothstep(0.35, 1.6, lum).mul(0.65))));
}

export const QUALITY = {
  low: { fast: true, scale: 0.7, shadows: false, shadowMap: 0, post: 'min', maxLights: 8, particles: 0.25, drawDist: 70, detail: 0 }, // the fast path: fast.js
  lite: { scale: 0.75, shadows: false, shadowMap: 0, post: 'min', maxLights: 4, particles: 0.4, drawDist: 70, detail: 0 },
  mid: { scale: 1.0, shadows: true, shadowMap: 1024, post: 'mid', maxLights: 8, particles: 0.7, drawDist: 110, detail: 1 },
  high: { scale: 1.25, shadows: true, shadowMap: 2048, post: 'high', maxLights: 12, particles: 1, drawDist: 160, detail: 2 },
};

export class Gfx {
  async init(canvas, qName = 'auto') {
    const qs = new URLSearchParams(location.search);
    const card = this.card = cardName(); if (card === null) throw new Error('no-webgl2');
    const opts = { canvas, antialias: false, powerPreference: 'high-performance' };
    if (qs.has('gl') || !navigator.gpu) opts.forceWebGL = true;
    this.r = new THREE.WebGPURenderer(opts);
    try { await this.r.init(); } catch (e) { console.warn('WebGPU init failed, using WebGL', e); this.r = new THREE.WebGPURenderer({ ...opts, forceWebGL: true }); await this.r.init(); }
    this.gpu = !!this.r.backend.isWebGPUBackend;
    if (qName === 'auto') qName = startQuality(card, this.gpu, matchMedia('(pointer:coarse)').matches);
    if (!QUALITY[qName]) qName = 'mid'; this.qName = qName; this.q = QUALITY[qName]; FAST.on = !!this.q.fast; lightStart(card, qs); this.small = this.q.post === 'min';
    this.gov = new Governor(() => this.resize());
    const r = this.r;
    r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = this.q.shadows; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1016);
    this.scene.fog = new THREE.FogExp2(0x0b1016, 0.02);
    this.cam = new THREE.PerspectiveCamera(78, 1, 0.05, 400);
    this.scene.add(this.cam);
    this.fovBase = 78; this.fovKick = 0;
    GFXI = this;
    this.buildPost();
    this.resize(); addEventListener('resize', () => this.resize());
    return this;
  }
  // the fast path is chosen when the page opens: crossing into or out of it needs a fresh page (false = not applied yet)
  setQuality(qName) { if (!!QUALITY[qName].fast !== FAST.on) return false; this.qName = qName; this.q = QUALITY[qName]; this.r.shadowMap.enabled = this.q.shadows; this.small = this.q.post === 'min'; this.buildPost(); this.resize(); return true; }
  resize() {
    const w = innerWidth, h = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, this.q.fast ? 1.5 : 2), room = this.q.fast ? Math.min(1, Math.sqrt(9e5 / (w * h * dpr * dpr * this.q.scale ** 2))) : 1; // fast: never above 0.9 Mpx, however big the screen
    this.r.setPixelRatio(Math.min(2, dpr * this.q.scale * room * (this.gov?.k ?? 1)));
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
    glowOwner(this); const P = this.q.post, r = this.r;
    this.pipe = new THREE.RenderPipeline(r);
    const p = this.scenePass = pass(this.scene, this.cam);
    let col;
    if (P === 'high') {
      const M = mrt({ output, normal: packNormalToRGB(normalView), mr: vec2(metalness, roughness), velocity });
      // upgrade 8: see-through particles must not stamp their quads into the AO / SSR / TAA buffers. With it on, those
      // buffers blend per material and the particles write them with zero alpha (opaque surfaces still overwrite).
      if (upOn('particles')) for (const k of ['normal', 'mr', 'velocity']) M.setBlendMode(k, new THREE.BlendMode(THREE.MaterialBlending));
      p.setMRT(M);
      const c = p.getTextureNode('output'), d = p.getTextureNode('depth'), n = p.getTextureNode('normal'), m = p.getTextureNode('mr'), v = p.getTextureNode('velocity');
      p.getTexture('normal').type = THREE.UnsignedByteType; p.getTexture('mr').type = THREE.UnsignedByteType;
      const N = sample((u) => unpackRGBToNormal(n.sample(u)));
      let aoK;
      if (upOn('ao')) {
        const a = ssao(d, N, this.cam); a.resolutionScale = 0.5; a.radius.value = 0.9; a.intensity.value = 5; a.bias.value = 0.03; a.samples.value = 14; a.blurSharpness.value = 3;
        aoK = aoApply(c, a.getTextureNode().r); this.aoView = a.getTextureNode().r;
      } else { // before upgrade 4: unblurred GTAO, a fixed 90 % mix
        const a = ao(d, N, this.cam); a.resolutionScale = 0.5; a.radius.value = 0.6;
        aoK = mix(float(1), a.getTextureNode().r, 0.9);
      }
      const s = ssr(c, d, N, { metalnessNode: m.r, roughnessNode: m.g, reflectNonMetals: true, camera: this.cam });
      s.resolutionScale = 0.5; s.maxDistance.value = 24; s.thickness.value = 0.15; if (s.quality) s.quality.value = 0.5;
      const wet = oneMinus(smoothstep(0.08, 0.55, m.g)).mul(0.8);
      const V = upOn('volume') ? volumetric(this, d, 24) : null; // upgrade 10: light in the air, before the temporal AA smooths its dither
      const lit = vec4(c.rgb.mul(aoK).add(s.rgb.mul(wet)).add(V ? V.rgb : vec3(0)), 1);
      const t = traa(contactOver(this, lit, d), d, v, this.cam);
      const mb = upOn('motion') ? motionBlur(this, t.getTextureNode(), d, v, 10) : null; // upgrade 11: after the AA, before the glow
      col = (mb || t).add(bloom(t, 0.35 * glowGain(), upOn('citynight') ? 0.7 : 0.5, 0.85));
    } else if (P === 'mid') {
      let c = p.getTextureNode('output');
      if (upOn('motion')) c = motionBlur(this, c, p.getTextureNode('depth'), null, 8); // upgrade 11: camera motion only (no velocity buffer here)
      if (upOn('ao')) { // no G-buffer here: the AO rebuilds normals from depth (5 depth taps at half resolution)
        const d = p.getTextureNode('depth'), pInv = uniform(this.cam.projectionMatrixInverse);
        const N = sample((u) => vec4(getNormalFromDepth(u, d.value, pInv), 1));
        const a = ssao(d, N, this.cam); a.resolutionScale = 0.5; a.radius.value = 0.9; a.intensity.value = 5; a.bias.value = 0.03; a.samples.value = 8; a.blurSharpness.value = 3;
        c = vec4(c.rgb.mul(aoApply(c, a.getTextureNode().r)), 1); this.aoView = a.getTextureNode().r;
      }
      c = contactOver(this, c, p.getTextureNode('depth')); // upgrade 50
      const V = upOn('volume') ? volumetric(this, p.getTextureNode('depth'), 14) : null; // upgrade 10
      if (V) c = vec4(c.rgb.add(V.rgb), 1);
      col = fxaa(c.add(bloom(c, 0.3 * glowGain(), upOn('citynight') ? 0.7 : 0.5, 0.85)));
    } else {
      beamOwner(this); col = quickSoft(this, p, p.getTextureNode('output')); // upgrades 47, 48
    }
    // upgrade 12: the film finish does its own tone mapping, so the renderer's is turned off while it is on
    r.toneMapping = upOn('grade') ? THREE.NoToneMapping : THREE.AgXToneMapping;
    this.pipe.outputNode = upOn('grade') ? filmGrade(this, FX, col) : this.grade(col);
    if (P !== 'min' && upOn('sharp')) this.pipe.outputNode = sharpen(this.pipe.outputNode, P === 'high' ? 0.35 : 1.1, P !== 'high');
    this._lens?.renderTarget?.dispose(); this._lens = null; if (P !== 'min' && this.lensOn) { const L = lensAt(), T = this._lens = rtt(this.pipe.outputNode); this.pipe.outputNode = vec4(T.sample(L.uv).rgb.mul(L.shade), 1); } // upgrade 51
    if (this._mbView && upOn('motion') && new URLSearchParams(location.search).has('mbview')) this.pipe.outputNode = this._mbView; // debug: the blur length alone (white = 48 px)
    this._mbView = null;
    if (this._volR && upOn('volume') && new URLSearchParams(location.search).has('volview')) this.pipe.outputNode = vec4(this._volR.rgb.mul(float(new URLSearchParams(location.search).get('volview') || 20)), 1); // debug: the air alone
    if (this.aoView && new URLSearchParams(location.search).has('aoview')) this.pipe.outputNode = vec4(vec3(this.aoView), 1); // debug: the AO alone
    this.aoView = null;
    this.pipe.needsUpdate = true;
  }
  render() {
    // without the animation loop (the screenshot tool's ?still) three never starts a new frame, so per-frame data
    // such as the velocity buffer's previous camera would stay stuck at the first frame: start one here instead
    if (this.still) this.r._nodes?.nodeFrame?.update?.();
    if (FAST.on) { fastFrame(this.scene, this.cam); airFrame(this, this.world); shadeFrame(this, SUN.value, SUNC.value); footLight(this); planarRender(this, null); this.pipe.render(); return; }
    footLight(this); planarRender(this, this.sun); mirrorRender(this, this.sun); volumeFrame(this); motionFrame(this); this.pipe.render();
  }
  stats() { const i = this.r.info; return { calls: i.render.drawCalls, tris: i.render.triangles, gpu: this.gpu, q: this.qName }; }
  async capture(type = 'image/jpeg', qual = 0.9) {
    // WebGPU canvases read back the last *presented* frame: render, let it present, then read.
    this.render(); await new Promise((r) => requestAnimationFrame(() => r())); await new Promise((r) => setTimeout(r, 30));
    this.render(); await new Promise((r) => requestAnimationFrame(() => r()));
    return this.r.domElement.toDataURL(type, qual);
  }
}
