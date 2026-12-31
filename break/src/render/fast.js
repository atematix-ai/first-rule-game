// The fast path (quality "low"): the whole game on weak graphics cards.
// The usual surfaces build shaders of 25 000 to 60 000 characters with every lamp in the scene unrolled in them; an old
// card's driver needs seconds for each (the game seemed not to open) and then draws a few frames a second. Here every
// lit material is swapped, as it enters the scene, for a small one: its colour or photo, one light from sky and ground,
// the sun, and the four lamps that matter most round the camera. Same places, colours, shapes and rules.
// Also here: which quality a machine starts with, and the governor that trades sharpness for speed while playing.
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, uniform, texture, vertexColor, normalWorld, positionWorld, cameraPosition, max, mix, dot, length, normalize, oneMinus, floor, fract, step, hash, select, clamp } from 'three/tsl';

import { chosen, setUp, upOn } from './upgrades.js';
import { lensFrame, rainLamps } from './rain.js';
import { sunShade, footFrame } from './contact.js';
export const FAST = { on: false, light: false };
const N = 4, SKY = uniform(new THREE.Color(0.5, 0.5, 0.5)), GND = uniform(new THREE.Color(0.2, 0.2, 0.2));
export const SUN = uniform(new THREE.Vector3(0, 1, 0)), SUNC = uniform(new THREE.Color(0, 0, 0));
export const LP = Array.from({ length: N }, () => uniform(new THREE.Vector4(0, -999, 0, 1))), LC = Array.from({ length: N }, () => uniform(new THREE.Color(0, 0, 0)));

// light on a surface of colour c; shine 0..1 adds the sky at low angles and a sun glint (glass, water, wet and polished ground)
export function lit(c, shine = 0) {
  const n = normalWorld, p = positionWorld;
  // a surface turned from the sun does not ask for its shadow, and one out of a lamp's reach does not work the lamp out
  const L = Fn(() => {
    const L = mix(GND, SKY, n.y.mul(0.5).add(0.5)).toVar(), sn = dot(n, SUN).toVar();
    If(sn.greaterThan(0.002), () => { L.addAssign(SUNC.mul(sn).mul(sunShade(n))); }); // upgrade 50
    for (let i = 0; i < N; i++) {
      const v = LP[i].xyz.sub(p).toVar(), d2 = dot(v, v).max(0.04).toVar(), k = oneMinus(d2.mul(LP[i].w)).toVar(); // w = 1 / range^2
      If(k.greaterThan(0), () => { L.addAssign(LC[i].mul(dot(n, v).mul(d2.inverseSqrt()).mul(0.85).add(0.15).max(0)).mul(k.mul(k)).div(d2.mul(0.8).add(0.4))); });
    }
    return L;
  })();
  let o = c.mul(L).mul(1 / Math.PI);
  if (shine) {
    const V = normalize(cameraPosition.sub(p)), f = oneMinus(max(dot(n, V), 0)), H = max(dot(n, normalize(V.add(SUN))), 0), h2 = H.mul(H), h4 = h2.mul(h2), h16 = h4.mul(h4).mul(h4).mul(h4);
    o = o.add(SKY.mul(f.mul(f).mul(f).mul(shine * 0.3))).add(SUNC.mul(h16.mul(h16).mul(h16).mul(shine * 0.25)));
  }
  return o;
}

// a wall with windows, some lit: no rooms, no textures
export function fastWindows(wall, { W = 2.2, H = 3.1, glow = 1.6, share = 0.4, p = positionWorld, n = normalWorld } = {}) {
  const a = n.abs(), u = select(a.x.greaterThan(a.z), p.z, p.x), cu = floor(u.div(W)), cy = floor(p.y.div(H)), fu = fract(u.div(W)), fy = fract(p.y.div(H));
  const win = step(0.2, fu).mul(step(fu, 0.8)).mul(step(0.24, fy)).mul(step(fy, 0.8)).mul(step(a.y, 0.5)), r = hash(cu.mul(17.1).add(cy.mul(131.7)).add(floor(p.x.add(p.z).div(37)).mul(7.3)).add(4096));
  return { color: mix(wall, vec3(0.05, 0.06, 0.08), win), emissive: vec3(1, 0.7, 0.4).mul(win.mul(step(1 - share, r)).mul(r.mul(0.6).add(0.3)).mul(glow * 0.4)) };
}

const DONE = new WeakMap(), forward = (to, from, keys) => { for (const k of keys) Object.defineProperty(to, k, { get: () => from[k], set: (v) => { from[k] = v; }, configurable: true }); };
// the small twin of a lit material. A recipe may leave its own cheap colour / glow in userData.fast.
export function fastMat(m) {
  let f = DONE.get(m); if (f) return f;
  const F = m.userData.fast || {}, tr = m.transparent;
  f = new THREE.MeshBasicNodeMaterial({ side: m.side, transparent: tr, depthWrite: m.depthWrite, depthTest: m.depthTest, blending: m.blending, alphaTest: m.alphaTest, fog: m.fog, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits, wireframe: m.wireframe });
  f.name = m.name; f.positionNode = m.positionNode; f.vertexNode = m.vertexNode; f.opacityNode = m.opacityNode; f.alphaTestNode = m.alphaTestNode;
  let c = F.color || (!F.flat && m.colorNode); if (!c) { c = uniform(m.color); if (m.vertexColors) c = c.mul(vertexColor().xyz); if (m.map) c = c.mul(texture(m.map).rgb); }
  c = vec4(c); let e = F.emissive || (!F.flat && m.emissiveNode);
  if (!e) e = uniform(m.emissive).mul(uniform(1).onRenderUpdate(() => m.emissiveIntensity));
  const shine = F.shine ?? (m.roughness < 0.12 ? 0.8 : m.roughness < 0.35 ? 0.35 : 0);
  f.colorNode = vec4(lit(c.rgb, shine).add(vec3(e)), F.alpha ? c.a : 1);
  forward(f, m, ['opacity', 'emissiveIntensity']); f.emissive = m.emissive; f.color = new THREE.Color(1, 1, 1); f.userData.of = m;
  DONE.set(m, f); DONE.set(f, f); return f;
}
const swap = (m) => (m.isMeshStandardNodeMaterial || m.isMeshPhysicalNodeMaterial || m.isMeshStandardMaterial ? fastMat(m) : m);

const V = new THREE.Vector3(), best = [];
// every frame, before drawing: small materials for whatever has just appeared, and the light of this moment
export function fastFrame(scene, cam) {
  const C = cam.position; best.length = 0; SKY.value.setRGB(0, 0, 0); GND.value.setRGB(0, 0, 0); SUNC.value.setRGB(0, 0, 0);
  const A = scene.userData.amb; if (A) { SKY.value.setRGB(...A.sky).multiplyScalar(A.I * Math.PI); GND.value.setRGB(...A.gnd).multiplyScalar(A.I * Math.PI); }
  scene.traverseVisible((o) => {
    const m = o.material;
    if (m) { if (Array.isArray(m)) { if (m.some((x) => swap(x) !== x)) o.material = m.map(swap); } else if (DONE.get(m) !== m) { const f = swap(m); if (f !== m) o.material = f; } return; }
    if (!o.isLight || !(o.intensity > 0)) return;
    if (o.isHemisphereLight) { const s = SKY.value, g = GND.value, k = o.intensity; s.r += o.color.r * k; s.g += o.color.g * k; s.b += o.color.b * k; g.r += o.groundColor.r * k; g.g += o.groundColor.g * k; g.b += o.groundColor.b * k; }
    else if (o.isDirectionalLight) { V.copy(o.position).sub(o.target.position).normalize(); SUN.value.copy(V); SUNC.value.copy(o.color).multiplyScalar(o.intensity); }
    else if (o.isPointLight || o.isSpotLight) { if (o.distance && o.distance < 2) return; V.setFromMatrixPosition(o.matrixWorld); const d = V.distanceTo(C), r = o.distance || 30; if (d < r + 45) best.push([o.intensity * (o.isSpotLight ? 0.4 : 1) / (4 + d * d), o, V.x, V.y, V.z, r, o.isSpotLight ? 0.4 : 1]); }
  });
  const nk = scene.userData.nightK ?? 1; for (const [c, f] of [[SKY.value, 0.6 * nk], [GND.value, 0.48 * nk]]) { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; if (l < f) { const k = f - l; c.r += k; c.g += k; c.b += k; } } // never so dark that a room cannot be read
  best.sort((a, b) => b[0] - a[0]);
  for (let i = 0; i < N; i++) { const b = best[i]; if (!b) { LC[i].value.setRGB(0, 0, 0); continue; } LP[i].value.set(b[2], b[3], b[4], 1 / (b[5] * b[5])); LC[i].value.copy(b[1].color).multiplyScalar(b[1].intensity * b[6]); }
}

// upgrade 50: who throws which shape (contact.js), from the lamps round the camera
const _w = new THREE.Vector3();
export function footLight(gfx) {
  let sunK = Math.max(SUNC.value.r, SUNC.value.g, SUNC.value.b), dir = SUN.value; const lamps = [];
  if (FAST.on) for (let i = 0; i < N; i++) { const l = LP[i].value, c = LC[i].value; if (c.r + c.g + c.b > 0) { const k = Math.max(c.r, c.g, c.b); lamps.push([l.x, l.y, l.z, k, [c.r / k, c.g / k, c.b / k]]); } }
  else { const s = gfx.sun; if (s) { dir = _w.copy(s.position).sub(s.target.position).normalize(); sunK = s.intensity; } for (const P of gfx.world?.pool || []) if (P.intensity > 0) lamps.push([P.position.x, P.position.y, P.position.z, P.intensity, [P.color.r, P.color.g, P.color.b]]); }
  if (gfx.lensOn) { const e = gfx.cam.position; rainLamps(FAST.on ? lamps : [...lamps].sort((a, b) => Math.hypot(a[0] - e.x, a[2] - e.z) - Math.hypot(b[0] - e.x, b[2] - e.z))); }
  lensFrame(gfx); footFrame(gfx.cam.position, lamps, dir, sunK * 0.4);
}

// ---- which quality to start with ------------------------------------------------------------------------------------
export function cardName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl'); if (!gl) return null;
    const x = gl.getExtension('WEBGL_debug_renderer_info'), s = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), two = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    gl.getExtension('WEBGL_lose_context')?.loseContext(); return two ? s : null;
  } catch { return ''; }
}
const oldCard = (c) => /swiftshader|llvmpipe|softpipe|software|basic render/.test(c) || /[vp]s_4_/.test(c) || (/intel/.test(c) && !/arc|iris|xe|uhd/.test(c))
  || (/geforce\s*(gt|gts|g|go|mx)?\s*\d{2,3}m?\b/.test(c) && !/gtx|rtx/.test(c)) || /gtx\s*[2-8]\d\dm?\b|radeon\s*(\(tm\)\s*)?(hd|r[2-7]\b)|quadro\s*(fx|nvs|k\d)/.test(c);
// a card this old begins without the costliest effects (each comes back with its switch, F2, and is then remembered).
// ?light=0 or =1 decides by hand; the picture tools (still=1) always show everything unless told otherwise
export function lightStart(card, qs) {
  if (!FAST.on) return; const by = qs.get('light'); if (!(by === '1' || (by !== '0' && !qs.has('still') && oldCard(String(card || '').toLowerCase())))) return;
  FAST.light = true; for (const id of ['contact', 'beams', 'wetstreet', 'rainlens']) if (!chosen(id)) setUp(id, false, false);
}
export function startQuality(card, gpu, touch) {
  const c = String(card || '').toLowerCase(); if (oldCard(c)) return 'low';
  if (touch || (navigator.deviceMemory || 8) <= 4) return 'low';
  if (gpu && /rtx|radeon rx [5-9]\d{3}|apple m\d|arc/.test(c)) return 'high';
  return gpu ? 'mid' : 'lite';
}

// ---- the governor: a share of the resolution, lowered while frames come late and raised again when there is room ----
export class Governor {
  constructor(set) { this.set = set; this.shed = null; this.k = 1; this.a = []; this.wait = 40; this.good = 0; this.cap = 1; this.capT = 0; this.slow = 0; }
  frame(ms) {
    if (document.hidden || ms > 1500) { this.wait = 20; this.a.length = 0; return; }
    if (this.wait > 0) { this.wait--; return; }
    this.a.push(ms); this.capT -= ms; let sum = 0; for (const x of this.a) sum += x;
    if (this.a.length < 40 && !(sum > 1500 && this.a.length >= 8)) return;
    const med = this.a.sort((x, y) => x - y)[this.a.length >> 1]; this.a.length = 0; this.ms = med;
    if (this.capT <= 0) this.cap = 1;
    if (med > 30 && this.k <= 0.75 && upOn('lod') && this.shed?.()) { this.good = 0; this.wait = 40; } // upgrade 52: rather one effect less than a blurred picture
    else if (med > 30) { this.good = 0; const k = Math.max(0.5, +(this.k - (med > 55 ? 0.25 : 0.125)).toFixed(3)); if (k < this.k) { this.cap = k; this.capT = 45000; this.go(k); } else this.slow++; }
    else if (med < 19 && this.k < this.cap) { if (++this.good >= 4) { this.good = 0; this.go(Math.min(1, this.k + 0.125)); } }
    else this.good = 0;
    if (med < 40) this.slow = 0;
  }
  go(k) { this.k = k; this.set(k); this.wait = 12; }
}
