// Upgrade 44 (switch 'cityinst'): the city is built, not drawn on boxes. Seven InstancedMeshes per sector hold everything:
//  bodies (wall, windows, rooms), blocks (cornices, ledges, balconies, awnings, roof huts, air conditioners), rounds (tanks,
//  pipes, masts), dishes, shopfronts, signs. Every building draws its own width, height, bay, storey, window shape, colour,
//  setbacks, roof and shop from one seeded generator, so no two are the same; a sign is a trade and an owner's name put
//  together from two lists (32 x 32), dealt without putting one back. Seen only: no collision, nothing in src/core knows it.
// Where: the ring and the corridor of blocks round a level (its own streets, facing the player), the city far below the tower
// and the port's skyline; and on the streets you walk: lit shops, unrepeated signs and things on the roofs.
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, cameraPosition, clamp, dot, float, floor, fract, frontFacing, hash, instancedBufferAttribute, max, min, mix, normalWorldGeometry, normalize, oneMinus, positionWorld, select, smoothstep, step, texture, uv, vec2, vec3 } from 'three/tsl';
import { FAST } from './fast.js';
import { photoFast } from './photo.js';
import { oldBrick } from './wear.js';
import './lod.js';
import { spillGeo, spillMat, spillMesh } from './beams.js';
import { defineUp, upOn } from './upgrades.js';
import { Faces, roomTex } from './facades.js';

const NEW = [], OLD = [];
defineUp('cityinst', '44 · مدينة بلا تكرار', { desc: 'مبانٍ ومحلات ولافتات مولّدة بالـ instancing: لا مبنى يشبه جاره ولا لافتة تتكرر', onChange: (on) => { for (const o of NEW) o.visible = on; for (const o of OLD) o.visible = !on; } });
let tick = 0; const ALL = [], C0 = new THREE.Vector3();
// a few times a second: near sectors are drawn first (what they hide is then never shaded), after the level itself; and parts
// too deep in the fog to be told from it are left out (their buildings stay)
export function cityTick(cam, dt, fog) {
  if (!ALL.length || !cam || (tick -= dt) > 0) return; tick = 0.2; const reach = fog > 0 ? Math.min(400, 1.7 / fog) : 400;
  const px = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(200, innerHeight * (FAST.on ? 0.7 : 1));
  for (const m of ALL) { const s = m.boundingSphere, d = Math.max(0, C0.copy(s.center).sub(cam.position).length() - s.radius); m.renderOrder = 1 + d / 1000; const L = m.userData.lodM; if (m.userData.see) m.count = upOn('lod') ? seen(m.userData.see, d * px) : m.userData.see.length; if (L) { const k = +(d > (upOn('lod') ? 55 : 70)); if (m.userData.at !== k) { m.userData.at = k; m.material = L[k]; } } else m.visible = d < reach; }
}
// upgrade 52: each sector's pieces stand in order of size, so a far one draws only the first of them: what would cover less than
// two pixels (or be a third of a pixel thin) is not sent to the card at all
const seen = (S, need) => { let a = 0, b = S.length; while (a < b) { const m = (a + b) >> 1; if (S[m] > need) a = m + 1; else b = m; } return a; };
const bulk = (e) => { const s = [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])].sort((a, b) => b - a); return Math.min(s[0] / 2, s[1] / 0.35); };
export const cityReset = () => { ALL.length = 0; tick = 0; NEW.length = OLD.length = 0; };
export const oldCity = (o) => { OLD.push(o); o.visible = !upOn('cityinst'); return o; };

// ---- names -------------------------------------------------------------------------------------------------------
const TRADE = ['مقهى', 'مخبز', 'صيدلية', 'مكتبة', 'حلاق', 'خياط', 'عطارة', 'بقالة', 'مطعم', 'ساعات', 'أقمشة', 'أحذية', 'عصائر', 'حلويات', 'تصوير', 'مفاتيح', 'أسطوانات', 'فندق', 'زهور', 'نظارات', 'أثاث', 'مصابيح', 'ألعاب', 'سجاد', 'بخور', 'كشري', 'كهرباء', 'دراجات', 'مغسلة', 'خزف', 'طوابع', 'مسرح'];
const OWNER = ['الفجر', 'النور', 'الأمانة', 'السعادة', 'النجمة', 'الهلال', 'الوردة', 'الكرنك', 'النيل', 'الأصدقاء', 'الشروق', 'الياسمين', 'الربيع', 'القمر', 'الواحة', 'الأهرام', 'المدينة', 'الحرية', 'الميدان', 'الجسر', 'الزهراء', 'المنارة', 'السلام', 'البركة', 'العائلة', 'الفيروز', 'الكروان', 'النخيل', 'الأندلس', 'الشرق', 'الصباح', 'المرجان'];
export const SHOPWORDS = new Set(['مقهى', 'خياط', 'حلاق', 'كتب', 'أحذية', 'خبز', 'عطور', 'ساعات', 'أقمشة', 'مفاتيح', 'صور', 'عصير']);
const COLS = 8, ROWS = 8; let WORDS = null;
function words() {
  if (WORDS) return WORDS; const cw = 256, ch = 96, cv = document.createElement('canvas'); cv.width = cw * COLS; cv.height = ch * ROWS; const t = WORDS = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.generateMipmaps = true;
  const draw = () => { const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
    [...TRADE, ...OWNER].forEach((s, i) => { x.save(); x.translate((i % COLS + 0.5) * cw, ((i / COLS | 0) + 0.5) * ch); x.font = i % 3 === 1 ? '700 58px Plex, sans-serif' : '74px Rakkas, serif'; const w = x.measureText(s).width; x.scale(Math.min(1, (cw - 22) / w), 1); x.fillText(s, 0, 4); x.restore(); }); t.needsUpdate = true; };
  Promise.all([document.fonts.load('74px Rakkas', 'شاي'), document.fonts.load('700 58px Plex', 'شاي')]).then(draw, draw); return t;
}

// ---- materials ---------------------------------------------------------------------------------------------------
const G = attribute('position', 'vec3'), N = attribute('normal', 'vec3'), at = (geo, n) => instancedBufferAttribute(geo.getAttribute(n));
const roomCell = (i, x, y) => vec2(fract(i.mul(0.25)).mul(4).add(clamp(x, 0.02, 0.98)).div(8), oneMinus(floor(i.mul(0.25)).add(oneMinus(clamp(y, 0.02, 0.98))).div(4)));
const view = () => { const n = normalWorldGeometry, d = positionWorld.sub(cameraPosition), V = normalize(d); return { V, dist: d.length(), T: vec3(n.z, 0, n.x.negate()), into: max(dot(V, n).negate(), 0.3) }; };
const fin = (m, color, emissive, shine = 0) => { m.colorNode = color; m.emissiveNode = emissive; m.userData.fast = { color, emissive, shine }; return m; };
// brick: which photo the walls take (one texture read each). far: low quality's stand-in beyond 70 m, where a room is a few
// pixels: the same windows, the same ones lit, their light in one colour
function bodyMat(geo, glow, brk, far) {
  const A = at(geo, 'iA'), B = at(geo, 'iB'), W = at(geo, 'iW'), C = at(geo, 'iC'), sx = N.x.abs().greaterThan(0.5), side = step(N.y.abs(), 0.5);
  const U = select(sx, A.z, A.x), u = select(sx, G.z.mul(N.x.negate()), G.x.mul(N.z)).add(0.5).mul(U), y = G.y.add(0.5).mul(A.y), n = max(floor(U.div(C.x)), 1), a = U.div(n), cu = floor(u.div(a)), fu = fract(u.div(a)).sub(0.5), yy = y.sub(mix(float(3.9), float(0.3), step(1.5, C.w))), // C.w: 1 = piers, 2 = no ground floor (an upper storey of the level)
    cy = floor(yy.div(C.y)), fy = fract(yy.div(C.y));
  const up = step(0, yy).mul(side), hw = W.x, y1 = W.z.sub(W.w.mul(fu).mul(fu)), inX = step(fu.abs(), hw), win = inX.mul(step(W.y, fy)).mul(step(fy, y1)).mul(up), out = step(fu.abs(), hw.add(0.05)).mul(step(W.y.sub(0.045), fy)).mul(step(fy, y1.add(0.045))).mul(up).sub(win);
  const id = floor(A.w.mul(977).add(0.5)).add(cu.mul(17)).add(cy.mul(131)).add(N.x.mul(2).add(N.z).add(4).mul(1009)), r = hash(id), r2 = hash(id.add(7919)), on = step(oneMinus(C.z), r), E = view();
  const px = fu.div(hw).mul(0.5).add(0.5), py = fy.sub(W.y).div(W.z.sub(W.y)), lodT = clamp(E.dist.mul(0.055).log2(), 0, 6);
  if (far) { const c = mix(mix(B.xyz.mul(smoothstep(0, 9, y).mul(0.4).add(0.55)), vec3(0.028, 0.034, 0.045), win), vec3(0.07, 0.068, 0.066), oneMinus(side)), m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 }); return fin(m, c, win.mul(mix(vec3(0.01, 0.013, 0.02), vec3(0.52, 0.36, 0.2).mul(r2.mul(0.6).add(0.5)).mul(glow), on))); }
  const sl = vec2(dot(E.V, E.T), E.V.y).div(E.into).mul(vec2(0.22, 0.16)), room = Fn(() => { const o = vec3(0).toVar(); If(win.mul(on).greaterThan(0.5), () => { o.assign(texture(roomTex(), roomCell(floor(r2.mul(15.99)), px.mul(0.62).add(0.19).add(sl.x), py.mul(0.62).add(0.19).add(sl.y))).level(lodT).rgb); }); return o; })(); // read only where a lit window is
  const blind = step(oneMinus(fract(r2.mul(7.3)).mul(0.75)), py), side2 = step(fract(r2.mul(3.1)).mul(0.36), px).mul(step(px, oneMinus(fract(r2.mul(5.7)).mul(0.36)))); // a blind part way down, curtains drawn a little
  const warm = mix(vec3(1, 0.62, 0.3), mix(vec3(1, 0.84, 0.6), vec3(0.55, 0.75, 1), step(0.86, fract(r2.mul(11.7)))), fract(r.mul(9.1))), lamp = mix(room.mul(1.5), warm.mul(0.42), max(blind, oneMinus(side2)).mul(0.85));
  const bars = max(step(fu.abs(), 0.014).mul(step(0.2, hw)), step(py.sub(0.66).abs(), 0.022)), glass = win.mul(oneMinus(bars));
  const wall0 = B.xyz, wall = brk ? oldBrick(wall0, photoFast('brick', wall0).mul(mix(vec3(1), wall0.mul(4.5), 0.55))) : photoFast('plaster', wall0);
  const band = step(fy, 0.05).mul(up), pier = step(0.47, fu.abs()).mul(fract(C.w.mul(0.5)).mul(2)).mul(up), streak = inX.mul(smoothstep(0, W.y, fy)).mul(step(fy, W.y.sub(0.045))).mul(hash(id.add(33)).mul(0.45)).mul(up), grime = smoothstep(0, 9, y).mul(0.4).add(0.6).mul(oneMinus(smoothstep(A.y.sub(1.4), A.y, y).mul(0.25)));
  let c = wall.mul(oneMinus(streak)).mul(grime).mul(band.mul(0.22).add(1)).mul(pier.mul(0.18).add(1)); c = mix(c, wall0.mul(1.25).add(0.03), out.mul(0.8)); c = mix(c, vec3(0.028, 0.034, 0.045), win); c = mix(c, vec3(0.07, 0.068, 0.066), oneMinus(side));
  const F = oneMinus(E.into).pow(3).mul(0.1).add(0.012), sky = vec3(0.3, 0.36, 0.52).mul(F.mul(py.mul(0.6).add(0.5)));
  const spill = side.mul(smoothstep(6.5, 0.5, y)).mul(vec3(1, 0.6, 0.3)).mul(0.035 * glow).mul(c.mul(3)).mul(step(0.5, C.z.mul(2.2))); // the light of the street on the ground floor
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 }); m.roughnessNode = mix(float(0.92), float(0.12), glass);
  return fin(m, c, glass.mul(mix(sky, lamp.mul(r2.mul(0.6).add(0.55)).mul(glow), on)).add(spill));
}
function blockMat(geo, glow) { // rgb + e: e > 0 glows, e < 0 is a cloth with that many stripes
  const A = at(geo, 'iA'), stripe = select(A.w.lessThan(-0.5), step(0.5, fract(G.x.add(0.5).mul(A.w.negate()))), float(0)), c = mix(A.xyz, vec3(0.78, 0.72, 0.6), stripe).mul(G.y.add(0.5).mul(0.22).add(0.82));
  return fin(new THREE.MeshStandardNodeMaterial({ roughness: 0.82 }), c, A.xyz.mul(max(A.w, 0)).mul(glow));
}
function shopMat(geo, glow) { // iA: w, h, seed, open; iB: light colour
  const A = at(geo, 'iA'), B = at(geo, 'iB'), E = view(), x = uv().x.mul(A.x), y = uv().y.mul(A.y), n = max(floor(A.x.div(1.15)), 2), a = A.x.div(n), k = floor(x.div(a)), fx = fract(x.div(a)), door = step(k.sub(floor(A.z.mul(n))).abs(), 0.5);
  const sl = vec2(dot(E.V, E.T), E.V.y).div(E.into).mul(0.55), X = x.add(sl.x), Y = y.add(sl.y), row = floor(Y.div(0.42)), col = floor(X.div(0.19).add(row.mul(0.37))), s0 = floor(A.z.mul(9973).add(0.5)), h1 = hash(s0.add(col.mul(13)).add(row.mul(211)).add(5000)), h2 = hash(s0.add(col.mul(29)).add(row.mul(57)).add(9000));
  const shelf = step(fract(Y.div(0.42)), 0.09), good = step(fract(Y.div(0.42)), h1.mul(0.5).add(0.3)).mul(step(fract(X.div(0.19).add(row.mul(0.37))), 0.8)).mul(step(0.16, h2)).mul(step(Y, 2.3)).mul(step(0.45, Y)), tone = mix(vec3(0.75, 0.22, 0.12), mix(vec3(0.9, 0.7, 0.25), mix(vec3(0.16, 0.42, 0.4), vec3(0.85, 0.8, 0.68), step(0.7, h2)), step(0.45, h2)), step(0.25, h2));
  const back = mix(vec3(0.42, 0.24, 0.13), vec3(1, 0.86, 0.62), smoothstep(0.4, 2.9, Y)).mul(0.75), inside = mix(mix(back, tone.mul(smoothstep(0, 2.4, Y).mul(0.6).add(0.5)), good), vec3(0.16, 0.09, 0.05), shelf.mul(step(Y, 2.4)));
  const fr = max(step(0.47, fx.sub(0.5).abs()), max(step(A.y.sub(0.1), y), max(step(y.sub(2.35).abs(), 0.045), step(y, mix(float(0.55), float(0.14), door))))), handle = door.mul(step(fx.sub(0.84).abs(), 0.02)).mul(step(y.sub(1.1).abs(), 0.18));
  const slat = fract(y.div(0.11)), shut = vec3(0.24, 0.25, 0.26).mul(slat.mul(0.6).add(0.5)).mul(mix(vec3(1), B, 0.35)), open = A.w, frame = mix(vec3(0.09, 0.06, 0.045), B.mul(0.12), 0.4);
  const c = mix(shut, mix(vec3(0.02), frame, fr), open), e = inside.mul(mix(vec3(1), B, 0.45)).mul(oneMinus(max(fr, handle))).mul(open).mul(0.85 * glow).add(handle.mul(open).mul(vec3(0.4, 0.3, 0.12)));
  return fin(new THREE.MeshStandardNodeMaterial({ roughness: 0.5 }), c, e);
}
function signMat(geo, glow) { // iA: trade, owner, kind, seed; iB: colour. kinds 0 lit box, 1 neon on dark, 2 hanging (trade alone), 3 hoarding
  const A = at(geo, 'iA'), B = at(geo, 'iB'), T = words(), u0 = select(frontFacing, uv().x, oneMinus(uv().x)), y = uv().y, one = step(1.5, A.z).mul(step(A.z, 2.5)), right = step(0.5, u0), i = floor(mix(mix(A.y, A.x, right), A.x, one).add(0.5)), fx = mix(fract(u0.mul(2)).mul(0.94).add(0.03), u0, one);
  const V = positionWorld.sub(cameraPosition).length(), t = texture(T, vec2(fract(i.div(COLS)).add(fx.mul(0.96).add(0.02).div(COLS)), oneMinus(floor(i.div(COLS)).add(oneMinus(clamp(y.mul(1.15).sub(0.075), 0.03, 0.97))).div(ROWS)))).level(clamp(V.mul(0.05).log2(), 0, 4)).r, ink = smoothstep(0.35, 0.6, t);
  const edge = max(step(0.485, u0.sub(0.5).abs()), step(0.44, y.sub(0.5).abs())), box = step(A.z, 0.5), hoard = step(2.5, A.z), off = step(0.93, A.w), bg = mix(vec3(0.02, 0.02, 0.024), B.mul(mix(float(0.55), y.mul(0.5).add(0.25), hoard)), max(box, hoard)), txt = mix(B.mul(1.9).add(0.12), mix(vec3(0.02), vec3(1.5, 1.4, 1.2), hoard), max(box, hoard));
  const e = mix(mix(bg, txt, ink), B.mul(0.7), edge).mul(glow).mul(mix(float(1), float(0.12), off)), m = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  return fin(m, vec3(0.02), e);
}

// ---- the kit: instances gathered by sector ------------------------------------------------------------------------
const brickBody = (g, l) => bodyMat(g, l, 1), SHAPE = { brick: () => new THREE.BoxGeometry(1, 1, 1), body: () => new THREE.BoxGeometry(1, 1, 1), block: () => new THREE.BoxGeometry(1, 1, 1), round: () => new THREE.CylinderGeometry(0.5, 0.5, 1, FAST.on ? 7 : 12), dish: () => new THREE.SphereGeometry(0.5, 8, 3, 0, 7, 0, 0.95).rotateX(Math.PI / 2), shop: () => new THREE.PlaneGeometry(1, 1), sign: () => new THREE.PlaneGeometry(1, 1) };
const MATS = { body: (g, l) => bodyMat(g, l, 0), brick: brickBody, block: blockMat, round: blockMat, dish: blockMat, shop: shopMat, sign: signMat }, KEYS = { brick: ['iA', 'iB', 'iW', 'iC'], body: ['iA', 'iB', 'iW', 'iC'], block: ['iA'], round: ['iA'], dish: ['iA'], shop: ['iA', 'iB'], sign: ['iA', 'iB'] };
SHAPE.spill = spillGeo; MATS.spill = spillMat; KEYS.spill = ['iA'];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3(), COL = new THREE.Color();
const rgb = (c) => { COL.set(c); return [COL.r, COL.g, COL.b]; };
export class CityKit {
  constructor(seed, sector = 70) { this.s = seed >>> 0 || 1; this.sec = sector; this.list = {}; this.frame(0, 0, 0, 0); this.deck = null; }
  r() { this.s = (this.s + 0x6D2B79F5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  R(a, b) { return a + (b - a) * this.r(); } pick(a) { return a[Math.floor(this.r() * a.length)]; } chance(p) { return this.r() < p; }
  frame(x, y, z, yaw) { this.f = { x, y, z, yaw, c: Math.cos(yaw), s: Math.sin(yaw), k: Math.floor(x / this.sec) + '|' + Math.floor(z / this.sec) }; return this; }
  // x along the front, y up, z out of the front (local); size; turns
  add(kind, x, y, z, w, h, d, a, o = {}) {
    const f = this.f; EU.set(o.rx || 0, f.yaw + (o.ry || 0), o.rz || 0, 'YXZ'); Q.setFromEuler(EU); P.set(f.x + x * f.c + z * f.s, f.y + y, f.z - x * f.s + z * f.c); SC.set(w, h, d); M.compose(P, Q, SC);
    ((this.list[kind] ||= {})[f.k] ||= []).push({ m: M.elements.slice(), a });
  }
  box(x, y, z, w, h, d, c, e = 0, o) { this.add('block', x, y, z, w, h, d, [[...rgb(c), e]], o); }
  rod(x, y, z, r, h, c, o) { this.add('round', x, y, z, r * 2, h, r * 2, [[...rgb(c), 0]], o); }
  // the next name: every trade meets every owner once before any pair comes back
  name() { if (!this.deck?.length) { this.deck = []; for (let i = 0; i < 1024; i++) this.deck.push(i); for (let i = 1023; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; } } const v = this.deck.pop(); return [v & 31, 32 + (v >> 5)]; }
  sign(x, y, z, w, h, kind, c, o, nm = this.name()) { this.add('sign', x, y, z, w, h, 1, [[nm[0], nm[1], kind, this.r()], [...rgb(c), 0]], o); return nm; }
  build(root, glow) {
    let n = 0; for (const [kind, secs] of Object.entries(this.list)) for (const L of Object.values(secs)) {
      const see = kind === 'body' || kind === 'brick' || kind === 'spill' ? null : L.map((q) => (q.s = bulk(q.m))).sort((a, b) => b - a); if (see) L.sort((a, b) => b.s - a.s);
      const geo = SHAPE[kind](); KEYS[kind].forEach((k, j) => { const a = new Float32Array(L.length * 4); L.forEach((q, i) => a.set(q.a[j], i * 4)); geo.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4)); });
      const mesh = new THREE.InstancedMesh(geo, MATS[kind](geo, glow), L.length); L.forEach((q, i) => mesh.instanceMatrix.array.set(q.m, i * 16)); mesh.computeBoundingSphere(); mesh.userData.city = kind; if (see) mesh.userData.see = see; mesh.matrixAutoUpdate = false; if (FAST.on && (kind === 'body' || kind === 'brick')) mesh.userData.lodM = [mesh.material, bodyMat(geo, glow, 0, 1)]; if (kind === 'spill') spillMesh(mesh); else ALL.push(mesh); root.add(mesh); n += L.length;
    }
    return n;
  }
}

// ---- one building: b = { x, z, y, w, d, h, yaw }, near: 2 close (shops, balconies) 1 middle 0 far (body and roof line) ----
const WALLS = ['#a89378', '#8f8a80', '#9a7f6a', '#7f8a86', '#a88a72', '#b09a86', '#8c7a72', '#77808c', '#b3a07c', '#96897a', '#7d8f88', '#a3776a'], BRICK = ['#8a4a36', '#7a4334', '#9a5a40', '#6e4a40', '#8f5f48'], GLASSY = ['#39444e', '#4a4f55', '#2f3d40', '#50483f'], NEON = ['#ffb050', '#4affc0', '#ff6a5a', '#7ac8ff', '#ffe070', '#ff7ad0', '#a88aff', '#9aff6a'], CLOTH = ['#8a2a22', '#1f5a4c', '#2a4a7a', '#a87a1c', '#5a2a5a', '#3a5a2a'];
//        hw, y0, y1, arch | bay, storey, share, piers
const TYPES = [
  { w: [0.2, 0.2, 0.84, 0], bay: [2.1, 2.7], st: 3.3, share: 0.42, pier: 0, pal: WALLS, bal: 0.5, cor: 2 },
  { w: [0.23, 0.26, 0.78, 0], bay: [2.2, 2.9], st: 3.1, share: 0.4, pier: 0, pal: BRICK, bal: 0.16, cor: 1, brick: 1 },
  { w: [0.46, 0.34, 0.76, 0], bay: [3, 4.2], st: 3.1, share: 0.34, pier: 0, pal: WALLS, bal: 0.1, cor: 0, ac: 0.35 },
  { w: [0.47, 0.07, 0.95, 0], bay: [1.5, 1.9], st: 3.5, share: 0.3, pier: 0, pal: GLASSY, bal: 0, cor: 0 },
  { w: [0.27, 0.12, 0.86, 0], bay: [2.4, 3], st: 3.4, share: 0.36, pier: 1, pal: WALLS, bal: 0, cor: 1, ribs: 1 },
  { w: [0.21, 0.18, 0.88, 3.4], bay: [2.3, 3.1], st: 3.7, share: 0.4, pier: 0, pal: ['#b9a888', '#a8957a', '#b3a07c', '#a89a8c'], bal: 0.25, cor: 2 },
  { w: [0.34, 0.1, 0.8, 0], bay: [3.2, 4], st: 3, share: 0.46, pier: 1, pal: WALLS, bal: 0.75, cor: 0, ac: 0.2 },
  { w: [0.4, 0.22, 0.86, 0.5], bay: [3.4, 4.4], st: 4.2, share: 0.22, pier: 1, pal: BRICK, bal: 0, cor: 1, brick: 1, low: 1 },
];
export function building(K, b, near, last) {
  let ti = Math.floor(K.r() * TYPES.length); if (ti === last) ti = (ti + 1 + Math.floor(K.r() * 6)) % TYPES.length; const T = TYPES[ti], low = FAST.on;
  const st = T.st * K.R(0.94, 1.08), base = 3.9, fl = Math.max(1, Math.round((b.h * (T.low ? 0.6 : 1) - base - 0.7) / st)), h = base + fl * st + 0.7, w = b.w, d = b.d, tone = new THREE.Color(K.pick(T.pal)).offsetHSL(K.R(-0.02, 0.02), K.R(-0.05, 0.05), K.R(-0.06, 0.05)), wall = [tone.r, tone.g, tone.b], hex = '#' + tone.getHexString(), trim = '#' + tone.clone().lerp(new THREE.Color('#d8cbb0'), 0.35).getHexString(), dark = '#' + tone.clone().multiplyScalar(0.45).getHexString();
  const win = [T.w[0] * K.R(0.88, 1.08), T.w[1] + K.R(-0.03, 0.05), T.w[2] + K.R(-0.05, 0.03), T.w[3]], bay = K.R(...T.bay), share = Math.min(0.75, T.share * K.R(0.6, 1.5)); win[0] = Math.min(win[0], 0.48);
  const body = (x, y, z, w, h, d) => K.add(T.brick ? 'brick' : 'body', x, y + h / 2, z, w, h, d, [[w, h, d, K.r()], [...wall, T.brick ? 1 : 0], win, [bay, st, share, T.pier]]);
  K.frame(b.x, b.y, b.z, b.yaw || 0); body(0, 0, 0, w, h, d); let topY = h, tw = w, td = d;
  if (T.cor) { K.box(0, h - 0.12, 0, w + 0.5 * T.cor, 0.24, d + 0.5 * T.cor, trim); if (near) K.box(0, h - 0.4, 0, w + 0.26 * T.cor, 0.3, d + 0.26 * T.cor, dark); } else K.box(0, h + 0.3, 0, w + 0.1, 0.6, d + 0.1, dark);
  // setbacks: one or two smaller storeys on top, never centred the same way
  let sets = b.h > 20 && K.chance(0.55) ? (K.chance(0.4) ? 2 : 1) : 0; while (sets-- > 0) { const nw = tw * K.R(0.55, 0.82), nd = td * K.R(0.6, 0.85), sh = base + Math.round(K.R(0, 3)) * st + 0.5; body((tw - nw) / 2 * K.R(-0.8, 0.8), topY - 0.01, -(td - nd) / 2 * K.R(0.2, 0.9), nw, sh, nd); topY += sh; tw = nw; td = nd; K.box(0, topY + 0.1, -(d - td) / 4, tw + 0.3, 0.2, td + 0.3, trim); }
  // what stands on the roof
  const rx = () => K.R(-0.36, 0.36) * tw, rz = () => K.R(-0.36, 0.3) * td; if (near || K.chance(0.6)) {
    if (K.chance(0.75)) { const a = K.R(2.2, 3.6), hh = K.R(2.2, 3); K.box(rx() * 0.6, topY + hh / 2, rz() * 0.6, a, hh, K.R(2.2, 3.4), dark); }
    for (let i = K.chance(0.65) ? 1 + Math.floor(K.r() * 2) : 0; i > 0; i--) { const r = K.R(0.7, 1.2), x = rx(), z = rz(), hh = K.R(1.4, 2.2); K.rod(x, topY + 1 + hh / 2, z, r, hh, K.pick(['#5a5148', '#6a4a36', '#4a5458', '#7a7468'])); if (near > 0) for (const s of [-1, 1]) K.box(x + s * r * 0.6, topY + 0.5, z, 0.12, 1, r * 1.4, '#26272a'); }
    if (K.chance(0.7)) { const x = rx(), z = rz(), hh = K.R(3, 7.5); K.rod(x, topY + hh / 2, z, 0.05, hh, '#2a2c30'); if (near) for (let i = 0; i < 3; i++) K.box(x, topY + hh * (0.66 + i * 0.13), z, 1.6 - i * 0.4, 0.04, 0.04, '#2a2c30', 0, { ry: 0.6 }); if (b.h > 34) K.box(x, topY + hh, z, 0.35, 0.35, 0.35, '#ff2a1a', 4); }
    if (near) for (let i = Math.floor(K.r() * 4); i > 0; i--) K.add('dish', rx(), topY + 0.8, rz(), 1.3, 1.3, 1.3, [[0.5, 0.5, 0.5, 0]], { rx: -0.6, ry: K.R(-0.5, 0.5) });
    if (near && K.chance(0.5)) for (let i = 1 + Math.floor(K.r() * 3); i > 0; i--) K.box(rx(), topY + 0.45, rz(), K.R(0.9, 1.6), 0.9, 1, '#8a8c8a');
  }
  if (near && K.chance(near > 1 ? 0.24 : 0.16) && w > 8) { const sw = Math.min(w * 0.8, K.R(6, 9)), sh = K.R(2, 3), y = h + 1.1 + sh / 2, z = d / 2 - 0.6; K.sign(0, y, z + 0.12, sw, sh, K.chance(0.5) ? 3 : 1, K.pick(NEON)); K.box(0, y, z, sw + 0.3, sh + 0.3, 0.16, '#17181b'); for (const s of [-1, 0, 1]) K.box(s * sw * 0.4, h + 0.55, z, 0.14, 1.2, 0.14, '#17181b'); }
  if (!near) return ti;
  // ledges and ribs go right round (one instance each); balconies and machines on the front
  const F = d / 2, nb = Math.max(1, Math.floor(w / bay)), a = w / nb, X = (i) => (i - (nb - 1) / 2) * a, Y = (k) => base + k * st;
  K.box(0, base - 0.12, 0, w + 0.36, 0.26, d + 0.36, trim); if (fl > 3) K.box(0, Y(fl - 1) - 0.08, 0, w + 0.24, 0.16, d + 0.24, trim);
  if (T.ribs) for (let i = 0; i <= nb; i++) K.box((i - nb / 2) * a * 0.98, base + (h - base) / 2 + 0.3, F, 0.36, h - base + 0.6, 0.5, trim);
  if (T.bal) { const cols = []; for (let i = 0; i < nb; i++) if (K.chance(T.bal)) cols.push(i); for (const i of cols) for (let k = K.chance(0.5) ? 0 : 1; k < Math.min(fl, near > 1 ? 9 : 5); k++) { if (K.chance(0.16)) continue; const bw = Math.min(a * 0.82, 2.3), y = Y(k) + win[1] * st * 0.5; K.box(X(i), y, F + 0.5, bw, 0.12, 1, trim); if (K.chance(0.4)) K.box(X(i), y + 0.5, F + 0.98, bw, 0.9, 0.06, K.chance(0.5) ? hex : dark); else { K.box(X(i), y + 0.98, F + 0.98, bw, 0.06, 0.06, '#1b1d20'); K.box(X(i), y + 0.5, F + 0.98, bw, 0.04, 0.04, '#1b1d20'); if (!low) for (let q = -3; q <= 3; q++) K.box(X(i) + q * bw / 6.2, y + 0.5, F + 0.98, 0.035, 0.94, 0.035, '#1b1d20'); } if (K.chance(0.2)) K.box(X(i) + K.R(-0.3, 0.3), y + 0.62, F + 1.04, bw * 0.5, 0.7, 0.05, K.pick(CLOTH)); } }
  const ac = T.ac ?? 0.1; for (let i = 0; i < nb; i++) for (let k = 0; k < Math.min(fl, 7); k++) if (K.chance(ac * (near > 1 ? 1 : 0.5))) K.box(X(i) + a * 0.36, Y(k) + 0.35, F + 0.22, 0.8, 0.55, 0.42, '#a5a69f');
  if (near > 1) { if (K.chance(0.7)) K.rod((K.chance(0.5) ? 1 : -1) * (w / 2 - 0.3), h / 2, F + 0.1, 0.07, h - 0.6, '#3a3632'); if (b.street) { let x = -w / 2 + 0.5; while (x < w / 2 - 2.6) { const sw = Math.min(w / 2 - 0.5 - x, K.R(3, 5.2)); if (sw < 2.4) break; shop(K, x + sw / 2, 0, F, sw - 0.35); x += sw; } } }
  return ti;
}
// a shopfront on the wall plane z, from the pavement up
export function shop(K, x, y, z, w, o = {}) {
  const h = 2.95, open = K.chance(o.open ?? 0.72), c = K.pick(NEON), nm = K.name(), cloth = K.pick(CLOTH), wood = K.pick(['#2b1c14', '#1c2a28', '#2a2420', '#1a2230', '#3a1f1a']);
  K.add('shop', x, y + h / 2, z + 0.16, w - 0.3, h, 1, [[w - 0.3, h, K.r(), open ? 1 : 0], [...rgb(K.pick(['#ffd9a0', '#ffe9c8', '#ffc27a', '#cfe8ff', '#ffd0a8'])), 0]]);
  if (open) K.add('spill', x, y + h / 2, z + 0.2, w - 0.3, h, 1, [[...rgb(c), Math.round(w / 1.15)]].map((v) => [v[0] * 0.25 + 0.75, v[1] * 0.25 + 0.5, v[2] * 0.25 + 0.26, v[3]])); // upgrade 48
  for (const s of [-1, 1]) K.box(x + s * (w / 2 - 0.09), y + 1.75, z + 0.14, 0.2, 3.5, 0.3, wood); K.box(x, y + 3.34, z + 0.17, w, 0.78, 0.34, wood); K.box(x, y + 3.78, z + 0.24, w + 0.1, 0.1, 0.48, wood); K.box(x, y + 0.06, z + 0.2, w, 0.12, 0.4, '#5a554c');
  K.sign(x, y + 3.34, z + 0.35, Math.min(w - 0.3, 3.4), 0.62, K.chance(0.45) ? 0 : 1, c, {}, nm);
  if (open && K.chance(0.6)) { const dd = K.R(0.9, 1.4); K.box(x, y + 2.72, z + 0.3 + dd / 2, w - 0.1, 0.05, dd * 1.08, cloth, K.chance(0.7) ? -Math.round(w * 1.4) : 0, { rx: 0.38 }); K.box(x, y + 2.42, z + 0.3 + dd, w - 0.1, 0.2, 0.03, cloth, 0); }
  if (K.chance(0.38)) { const s = K.chance(0.5) ? 1 : -1, X = x + s * (w / 2 - 0.1); K.box(X, y + 4.75, z + 0.35, 0.05, 0.05, 0.7, '#1b1d20'); K.box(X, y + 4.3, z + 0.72, 0.1, 0.8, 1.16, '#141518'); for (const q of [-1, 1]) K.sign(X + q * 0.06, y + 4.3, z + 0.72, 1.08, 0.72, 2, c, { ry: q * Math.PI / 2 }, nm); }
}

// ---- where the buildings stand ------------------------------------------------------------------------------------
const seedOf = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export function buildInstCity(world, bd, blocks, B) {
  const g = new THREE.Group(); g.name = 'cityinst'; NEW.push(g); g.visible = upOn('cityinst'); world.root.add(g);
  const day = ['port_day', 'dusty_day', 'grey_day'].includes(world.skyId), glow = day ? 0.12 : 1.15, K = new CityKit(seedOf('city' + (world.sim.level.data.id || '')), bd === 'below' ? 160 : 70);
  if (bd === 'below' || bd === 'sea') for (const b of blocks) building(K, { ...b, yaw: 0 }, 0);
  else {
    const out = world.sim.level.parts.filter((p) => p.x < B.min[0] - 2 || p.x > B.max[0] + 2 || p.z < B.min[2] - 2 || p.z > B.max[2] + 2), clash = (x, z, r) => out.some((p) => Math.hypot(p.x - x, p.z - z) < r + (p.r || Math.max(p.hx || 1, p.hz || 1)) + 4), low = FAST.on, cor = bd === 'corridor';
    // rows of buildings round the level, each row a street behind the last; a gap here and there is a side street you look down
    const rows = cor ? [[13, 13, 26, 2], [36, 22, 40, 1]] : [[9, 10, 21, 2], [30, 18, 36, 1], [62, 28, 62, 0]], sides = cor ? [[-1, 0], [1, 0]] : [[-1, 0], [1, 0], [0, -1], [0, 1]], y = cor ? -2.1 : -0.12;
    for (const [off, h0, h1, near] of rows) for (const [sx, sz] of sides) {
      const x0 = B.min[0] - off, x1 = B.max[0] + off, z0 = B.min[2] - off, z1 = B.max[2] + off, a = sx ? z0 - (cor ? 12 : 0) : x0 - 13, e = sx ? z1 + (cor ? 6 : 0) : x1 + 13, yaw = sx ? (sx > 0 ? -Math.PI / 2 : Math.PI / 2) : (sz > 0 ? Math.PI : 0); let t = a, last = -1, lh = 0;
      while (t < e - 5) {
        if (K.chance(0.09)) { t += K.R(5, 8); continue; } const w = Math.min(e - t, K.R(8, near ? 15 : 19)), d = K.R(9, 14), back = K.pick([0, 0, 0.6, 1.3, 2.4]); let h = K.R(h0, h1); if (Math.abs(h - lh) < 3.2) h += K.chance(0.5) ? 4.5 : -4.5; lh = h;
        const m = t + w / 2, X = sx ? (sx > 0 ? x1 : x0) + sx * (d / 2 + back) : m, Z = sz ? (sz > 0 ? z1 : z0) + sz * (d / 2 + back) : m; t += w + (K.chance(0.25) ? K.R(0.6, 2) : 0.02); if (clash(X, Z, Math.max(w, d) / 2)) continue;
        last = building(K, { x: X, z: Z, y, w, d, h, yaw, street: near > 1 && !cor }, low && near === 1 ? 1 : near, last);
        if (near > 1) { K.frame(X, y, Z, yaw); K.box(0, -0.9, d / 2 + 1.1 + back / 2, w + 0.3, 2.04, 2.6 + back, '#6f6b64'); if (K.chance(0.4)) { K.rod(w / 2 - 0.6, 2.7, d / 2 + 2, 0.07, 5.2, '#24262a'); K.box(w / 2 - 0.6, 5.3, d / 2 + 2.4, 0.24, 0.12, 1, '#24262a'); K.box(w / 2 - 0.6, 5.21, d / 2 + 2.6, 0.2, 0.06, 0.5, '#ffc98a', day ? 0 : 3); } }
      }
    }
  }
  g.userData.n = K.build(g, glow); return g;
}
const TOWN = ['base', 'scav', 'night', 'day', 'raid'];
// low quality draws these level walls anew (with rooms), in place of the flat ones
export const reskinned = (b, id) => FAST.on && TOWN.includes(id) && (b.mat === 'facade' || b.mat === 'brickwin') && !b.visualOnly && !b.grp && b.hy > 1.3 && Math.max(b.hx, b.hz) > 1.5 && !b.ramp;
// the streets you walk: lit shops where a ground floor is bare, one new name for every old sign, and full roofs
export function buildInstStreet(world, signs) {
  const L = world.sim.level, id = L.data.id || ''; const town = TOWN.includes(id); if (!town && !signs.length) return null;
  const day = ['port_day', 'dusty_day', 'grey_day'].includes(world.skyId), g = new THREE.Group(); g.name = 'citystreet'; NEW.push(g); g.visible = upOn('cityinst'); world.root.add(g); const K = new CityKit(seedOf('street' + id), 45);
  for (const d of signs) { K.frame(d.x, d.y, d.z, d.yaw || 0); const c = K.pick(NEON), w = 3 * (d.s || 1); K.box(0, 0, 0.06, w + 0.16, 0.86, 0.12, '#17181b'); K.sign(0, 0, 0.13, w, 0.7, K.chance(0.4) ? 0 : 1, c); }
  if (town) {
    // low quality drew these walls as flat paint: the same walls with real rooms behind their windows
    for (const b of L.parts) if (reskinned(b, id)) { const br = b.mat === 'brickwin', t = rgb(K.pick(br ? BRICK : WALLS)), T = br ? TYPES[1] : K.pick([TYPES[0], TYPES[2], TYPES[5], TYPES[6]]), w = b.hx * 2, h = b.hy * 2, d = b.hz * 2; K.frame(b.x, b.y - b.hy, b.z, b.yaw || 0); K.add(br ? 'brick' : 'body', 0, h / 2, 0, w, h, d, [[w, h, d, K.r()], [...t, br ? 1 : 0], T.w, [K.R(...T.bay), b.y - b.hy > 1 ? (h - 0.35) / Math.max(1, Math.round((h - 0.35) / 3.2)) : 3.2, T.share * (id === 'scav' ? 0.6 : 1), b.y - b.hy > 1 ? 2 : 0]]); }
    const F = new Faces(L.parts), ps = L.marks.filter((m) => m.p);
    for (const b of L.parts) {
      if (b.visualOnly || b.grp || !['plasterwin', 'facade', 'brickwin'].includes(b.mat) || b.hy < 3.4 || Math.min(b.hx, b.hz) < 2) continue; const top = b.y + b.hy; K.frame(b.x, top, b.z, b.yaw || 0);
      const rx = () => K.R(-0.7, 0.7) * b.hx, rz = () => K.R(-0.7, 0.7) * b.hz; if (!F.solid(b.x, top + 1.2, b.z, b)) { if (K.chance(0.6)) K.box(rx(), 1.6, rz(), K.R(2.2, 3), 2.4, K.R(2.2, 3), '#5f5a52'); if (K.chance(0.6)) { const x = rx(), z = rz(), r = K.R(0.6, 1); K.rod(x, 2, z, r, 1.7, K.pick(['#5a5148', '#6a4a36', '#4a5458'])); for (const s of [-1, 1]) K.box(x + s * r * 0.6, 0.8, z, 0.1, 0.9, r * 1.4, '#26272a'); } if (K.chance(0.7)) { const x = rx(), z = rz(), h = K.R(2.5, 5); K.rod(x, h / 2, z, 0.04, h, '#2a2c30'); K.box(x, h * 0.85, z, 1.3, 0.04, 0.04, '#2a2c30'); } if (K.chance(0.5)) K.add('dish', rx(), 1, rz(), 1.2, 1.2, 1.2, [[0.5, 0.5, 0.5, 0]], { rx: -0.6, ry: K.R(-3, 3) }); }
      for (const f of F.of(b)) {
        if (f.L < 4 || f.y0 > 0.6) continue; const w = Math.min(4.4, f.L - 0.6), HG = F.hung(f); if (!HG) continue;
        for (const u of f.L > 9.5 ? [-f.L / 2 + w / 2 + 0.3, f.L / 2 - w / 2 - 0.3] : [f.L > 6.5 ? f.L / 2 - w / 2 - 0.4 : 0]) {
          if (HG.some((d) => d.y < 4.9 && Math.abs(d.u - u) < (w + (d.d.w || 1.6)) / 2 && !['cable', 'lamp'].includes(d.kind)) || !F.open(f, u, 1.7, w, 2.9, 0.4) || !F.open(f, u, 1.7, w, 2.9, 1.6)) continue; if (id === 'scav' && !K.chance(0.6)) continue;
          K.frame(f.x + f.t[0] * u, Math.max(0, f.y0), f.z + f.t[1] * u, f.yaw); shop(K, 0, 0, 0, w, { open: id === 'scav' ? 0.35 : 0.72 });
        }
      }
    }
  }
  K.build(g, day ? 0.15 : 1.15); return g;
}
