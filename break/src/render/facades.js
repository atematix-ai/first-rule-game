// Upgrade 39: walls you stand next to, built instead of drawn.
// Every tall wall is laid out from its own middle, so its windows are evenly spaced and never cut by a corner: storeys,
// surrounds, sills, shutters, screened bays, balcony doors, bands, quoins, cornices, pipes, and doors at street level.
// The rooms behind the glass come from one small painted atlas that shifts with your view, so it is as cheap as a picture.
// Inside (the opera, the metro, the tunnels) walls get panels, pilasters, tile bands, ribs and cable runs.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, clamp, floor, fract, max, mix, normalWorldGeometry, positionWorld, texture, uv, vec2, vec3, float, dot, normalize } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit } from './decos.js';
import { defineUp, upOn } from './upgrades.js';
import { FAST } from './fast.js';
const ON = [], OFF = []; let FINE = [];
const CH = 24, REACH = { low: 13, lite: 30, mid: 48, high: 80 }; // small parts are drawn only this close (metres)
const seen = (m, on) => { m.visible = on && (m.userData.near ?? true); };
defineUp('nearwalls', '39 · واجهات مجسّمة', { desc: 'نوافذ وأبواب وأفاريز ومشربيات بارزة وموزّعة بالتساوي، وزخارف لجدران الأوبرا والمترو', onChange: (on) => { for (const m of ON) seen(m, on); for (const m of OFF) m.visible = !on; } });
const H = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
const WALLS = { plasterwin: 'plaster', brick: 'brick', plaster: 'plaster' }, DAY = ['port_day', 'dusty_day', 'grey_day'];

// ---- the atlas: 16 rooms on the left half, 16 curtains and blinds (with alpha) on the right
let TEX = null, PANE = null;
function rooms() {
  const w = 128, h = 192, cv = document.createElement('canvas'); cv.width = w * 8; cv.height = h * 4; const c = cv.getContext('2d'); let q = 11; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const box = (col, x, y, a, b) => { c.fillStyle = col; c.fillRect(x, y, a, b); };
  for (let i = 0; i < 16; i++) {
    const X = (i % 4) * w, Y = (i >> 2) * h, warm = ['#c98d50', '#b9a077', '#a87a5a', '#8c9a8e', '#c4a26a', '#9a7f94'][i % 6]; c.save(); c.beginPath(); c.rect(X, Y, w, h); c.clip();
    box(warm, X, Y, w, h); let g = c.createRadialGradient(X + w * (0.3 + r() * 0.4), Y + h * 0.2, 4, X + w / 2, Y + h * 0.4, h * 0.75); g.addColorStop(0, 'rgba(255,236,190,.95)'); g.addColorStop(0.25, 'rgba(255,205,140,.35)'); g.addColorStop(1, 'rgba(20,8,4,.78)'); c.fillStyle = g; c.fillRect(X, Y, w, h);
    box('rgba(40,20,10,.55)', X, Y + h * 0.86, w, h * 0.14); // floor
    if (i % 3 === 0) { box('#3a2416', X + 14, Y + h * 0.42, 40, h * 0.46); for (let k = 0; k < 4; k++) for (let b = 0; b < 7; b++) box(['#8a3a2a', '#3f5a6a', '#c9a24a', '#5a6a3a'][(b + k + i) % 4], X + 17 + b * 5, Y + h * 0.44 + k * 19, 4, 14); } // bookshelf
    if (i % 3 === 1) { box('#4a2e1c', X + 60, Y + h * 0.66, 58, 7); box('#4a2e1c', X + 66, Y + h * 0.68, 5, h * 0.2); box('#4a2e1c', X + 108, Y + h * 0.68, 5, h * 0.2); box('#ffe9b8', X + 84, Y + h * 0.55, 14, 16); box('#6a4a2a', X + 90, Y + h * 0.62, 3, 9); } // table and lamp
    if (i % 3 === 2) { box('#2c1a12', X + 34, Y + h * 0.25, 44, 34); box('#d8b878', X + 38, Y + h * 0.25 + 4, 36, 26); box('#6a7a5a', X + 38, Y + h * 0.25 + 18, 36, 12); } // a picture
    if (i % 5 === 2) { c.fillStyle = 'rgba(18,10,8,.88)'; c.beginPath(); c.ellipse(X + 78, Y + h * 0.5, 11, 14, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(X + 78, Y + h * 0.86, 27, 56, 0, 0, 7); c.fill(); } // someone at home
    if (i % 4 === 3) { c.fillStyle = '#23381f'; for (let k = 0; k < 9; k++) { c.beginPath(); c.ellipse(X + 24 + Math.cos(k) * 13, Y + h * 0.74 - (k % 5) * 9, 11, 5, k, 0, 7); c.fill(); } box('#7a4326', X + 13, Y + h * 0.78, 22, 26); } // a plant
    c.restore();
  }
  for (let i = 0; i < 16; i++) {
    const X = (4 + (i % 4)) * w, Y = (i >> 2) * h, col = ['#d9c9a4', '#a8604a', '#7f94a0', '#cfd3c4', '#8f7a4e', '#b98a92'][i % 6]; c.save(); c.beginPath(); c.rect(X, Y, w, h); c.clip();
    const drape = (x0, x1) => { for (let x = x0; x < x1; x += 2) { const v = 0.72 + 0.28 * Math.sin((x - x0) * 0.42); c.fillStyle = col; c.globalAlpha = 0.97; c.fillRect(X + x, Y, 2, h); c.globalAlpha = 0.42 * (1 - v); c.fillStyle = '#000'; c.fillRect(X + x, Y, 2, h); c.globalAlpha = 1; } };
    const k = i % 8; if (k === 0) { drape(0, 26); drape(w - 26, w); } else if (k === 1) { drape(0, 48); drape(w - 48, w); } else if (k === 2) drape(0, w); else if (k === 3 || k === 7) { const n = k === 3 ? 0.42 : 0.7; for (let y = 0; y < h * n; y += 7) { box(col, X, Y + y, w, 5); box('rgba(0,0,0,.35)', X, Y + y + 5, w, 1); } } else if (k === 4) { box(col, X, Y, w, h * 0.3); box('rgba(0,0,0,.3)', X, Y + h * 0.3, w, 3); } else if (k === 5) { c.globalAlpha = 0.55; drape(0, 20); drape(w - 20, w); c.globalAlpha = 0.35; box('#efe8d6', X, Y, w, h); c.globalAlpha = 1; } // 6: bare glass
    c.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; return t;
}
export const roomTex = () => (TEX ||= rooms());
function paneMat() {
  if (PANE) return PANE; TEX ||= rooms(); const A = attribute('color', 'vec3'), n = normalWorldGeometry, V = normalize(positionWorld.sub(cameraPosition)), T = vec3(n.z, 0, n.x.negate()), into = max(dot(V, n).negate(), 0.25), P = uv();
  const cell = (i, x, y) => vec2(fract(i.mul(0.25)).mul(4).add(x).div(8), float(1).sub(floor(i.mul(0.25)).add(float(1).sub(y)).div(4)));
  // the back wall slides behind the frame as you walk past: a zoomed picture moved by the view, held inside its cell
  const s = clamp(P.mul(0.62).add(0.19).add(vec2(dot(V, T), V.y).div(into).mul(vec2(0.3, 0.2))), 0.02, 0.98), a = floor(A.x.mul(16).add(0.5)), b = floor(A.y.mul(16).add(0.5));
  const back = texture(TEX, cell(a, s.x, s.y)).rgb, f = clamp(P, 0.015, 0.985), cur = texture(TEX, cell(b, f.x, f.y).add(vec2(0.5, 0)));
  const lit = A.z, room = mix(back, cur.rgb.mul(vec3(0.95, 0.72, 0.5)).mul(0.55), cur.a), dim = mix(vec3(0.012, 0.017, 0.026), cur.rgb.mul(0.07), cur.a);
  const edge = P.x.sub(0.5).abs().max(P.y.sub(0.5).abs().mul(0.98)).smoothstep(0.36, 0.5).mul(0.45).oneMinus(); // the frame's own shade on the glass
  const F = float(1).sub(dot(V, n).abs()).pow(4).mul(0.75).add(0.06), sky = mix(vec3(0.05, 0.075, 0.13), vec3(0.17, 0.2, 0.28), P.y).mul(F);
  const m = PANE = new THREE.MeshStandardNodeMaterial({ roughness: 0.08, metalness: 0 }); m.colorNode = vec3(0.012, 0.015, 0.02); const E = mix(dim, room.mul(1.25), lit).mul(edge).add(sky); m.emissiveNode = E; m.userData.fast = { color: vec3(0.01, 0.012, 0.016), emissive: E }; return m;
}

// ---- layout ---------------------------------------------------------------------------------------------------
export class Faces {
  constructor(parts) {
    this.box = parts.filter((b) => !b.visualOnly && b.mat !== 'inv' && !b.sign && !b.grp && !b.ramp && b.hy > 0.2).map((b) => ({ b, c: Math.cos(b.yaw || 0), s: Math.sin(b.yaw || 0), r: Math.hypot(b.hx, b.hz) })); this.grid = new Map();
    for (const q of this.box) for (let i = Math.floor((q.b.x - q.r) / 8); i <= Math.floor((q.b.x + q.r) / 8); i++) for (let j = Math.floor((q.b.z - q.r) / 8); j <= Math.floor((q.b.z + q.r) / 8); j++) { const k = i + ',' + j; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(q); }
    this.deco = parts.filter((d) => d.visualOnly && !d.grp);
  }
  solid(x, y, z, but) { for (const q of this.grid.get(Math.floor(x / 8) + ',' + Math.floor(z / 8)) || []) { const b = q.b; if (b === but || Math.abs(y - b.y) > b.hy) continue; const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * q.c - dz * q.s) < b.hx && Math.abs(dx * q.s + dz * q.c) < b.hz) return true; } return false; }
  // the four upright faces: a frame { u: along, n: out, L, y0, y1, at(u, y, out) }
  of(b) {
    const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), out = [];
    for (const [ax, sg] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) {
      const n = ax === 'x' ? [c * sg, -s * sg] : [s * sg, c * sg], d = ax === 'x' ? b.hx : b.hz, L = 2 * (ax === 'x' ? b.hz : b.hx), t = [n[1], -n[0]]; // t: to the right when you face the wall is -t; symmetric layouts do not care
      const f = { b, n, t, L, y0: b.y - b.hy, y1: b.y + b.hy, yaw: Math.atan2(n[0], n[1]), x: b.x + n[0] * d, z: b.z + n[1] * d }; f.at = (u, y, o = 0) => [f.x + t[0] * u + n[0] * o, y, f.z + t[1] * u + n[1] * o]; out.push(f);
    }
    return out;
  }
  // is a patch of this face open to the air?
  open(f, u, y, w, h, o = 0.3) { for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = f.at(u + a * w / 2, y + b * h / 2, o); if (this.solid(p[0], p[1], p[2], f.b)) return false; } return true; }
  // what the level already hung on this face: [{ kind, u, y, d }]
  hung(f) { const o = []; for (const d of this.deco) { const dx = d.x - f.x, dz = d.z - f.z; if (Math.abs(dx) > 14 || Math.abs(dz) > 14 && f.L < 24) continue; const off = dx * f.n[0] + dz * f.n[1], u = dx * f.t[0] + dz * f.t[1]; if (Math.abs(off) < 0.6 && Math.abs(u) < f.L / 2 + 0.3) o.push({ kind: d.kind, u, y: d.y, d }); } return o; }
}
// the side of a part that lies against the wall is never seen
function noBack(g, front) {
  const n = g.attributes.normal.array, keep = []; for (let i = 0; i < n.length / 3; i += 3) if (front ? n[i * 3 + 2] > 0.5 : n[i * 3 + 2] > -0.98) keep.push(i); if (keep.length * 3 === n.length / 3) return g;
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const s = a.itemSize, A = new Float32Array(keep.length * 3 * s); keep.forEach((i, j) => A.set(a.array.subarray(i * s, (i + 3) * s), j * 3 * s)); o.setAttribute(k, new THREE.BufferAttribute(A, s)); } return o;
}
// a kit that draws in a face's own frame (x along the wall, y up from the world, z out of the wall)
class Wall {
  constructor(sink) { this.sink = sink; this.K = new Kit(); this.f1 = false; }
  // parts drawn inside fn are small: they go to the near-only meshes, or are left out where nobody can come close
  fine(fn) { if (!this.f.close) return; this.f1 = true; fn(); this.f1 = false; }
  face(f) { this.f = f; this.m = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(f.x, 0, f.z); return this; }
  box(w, h, d, x, y, z, mat, col, rx, ry, rz) { this.put(this.K.box(w, h, d, x, y, z, mat, col, rx, ry, rz), mat); }
  put(g, mat) { g = noBack(g); if (!this.f1) { const far = noBack(g, 1); if (far.attributes.position.count) { far.applyMatrix4(this.m); this.sink(mat, far, this.f, 2); } } g.applyMatrix4(this.m); this.K.parts.length = 0; this.sink(mat, g, this.f, this.f1); }
  shape(pts, d, x, y, z, mat, col, hole) { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))); if (hole) s.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(...p)))); this.put(this.K.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), mat, col, x, y, z), mat); }
  frame(w, h, t, d, x, y, z, mat, col) { this.box(w + 2 * t, t, d, x, y + h / 2 + t / 2, z, mat, col); this.box(w + 2 * t, t, d, x, y - h / 2 - t / 2, z, mat, col); for (const s of [-1, 1]) this.box(t, h, d, x + s * (w + t) / 2, y, z, mat, col); }
  rod(a, b, r, mat, col, n = 6) { this.put(this.K.seg(a, b, r, mat, col, n), mat); }
  pane(w, h, x, y, z, room, cur, lit) { const g = new THREE.PlaneGeometry(w, h).toNonIndexed(), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = room / 16; a[i * 3 + 1] = cur / 16; a[i * 3 + 2] = lit; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.translate(x, y, z); g.applyMatrix4(this.m); this.sink('pane', g, this.f); }
}
const arch = (w, h, rise, n = 7) => { const p = [[-w / 2, 0], [w / 2, 0], [w / 2, h - rise]]; for (let i = 1; i < n; i++) { const t = i / n; p.push([w / 2 * (1 - t) ** 0.62 * (1 - t * 0.12), h - rise + rise * Math.sin(t * Math.PI / 2) ** 0.92]); } p.push([0, h]); for (let i = n - 1; i > 0; i--) { const t = i / n; p.push([-w / 2 * (1 - t) ** 0.62 * (1 - t * 0.12), h - rise + rise * Math.sin(t * Math.PI / 2) ** 0.92]); } p.push([-w / 2, h - rise]); return p; };
const SHUT = ['#2f6a5a', '#7a4326', '#35597d', '#8a7a4a', '#5a6e4a'], IRON = '#1d2023', WOOD = '#4a2c18';

function outdoor(W, F, f, brick, day) {
  const b = f.b, seed = H(b.x, b.z), L = f.L, ht = f.y1 - f.y0, ground = f.y0 < 0.6 && f.y0 > -0.6 ? Math.max(0, f.y0) : f.y0, trim = brick ? '#a89c86' : '#b9ad98', dark = brick ? '#6e6353' : '#7d7365', style = brick ? (seed < 0.5 ? 0 : 3) : Math.floor(seed * 4) % 4, HG = F.hung(f), sh = SHUT[Math.floor(seed * 37) % 5]; W.face(f);
  const free = (u, y, w, h, o) => F.open(f, u, y, w, h, o); if (![-0.35, 0, 0.35].some((k) => [0.25, 0.75].some((j) => free(L * k, f.y0 + ht * j, 0.1, 0.1)))) return;
  const over = (u, y, w, h, kinds) => HG.find((d) => kinds.includes(d.kind) && Math.abs(d.u - u) < (w + (d.d.w || 1.8)) / 2 && Math.abs(d.y + (d.kind === 'neon' ? 0 : 0.4) - y) < (h + 0.9) / 2);
  // runs: a moulding is drawn only where the wall is bare
  const run = (y, h, d, col, mat = 'paint') => { const n = Math.max(1, Math.ceil(L / 2)), w = L / n; let s = -1; for (let i = 0; i <= n; i++) { const ok = i < n && free(-L / 2 + (i + 0.5) * w, y, w * 0.6, h * 0.5, 0.15); if (ok && s < 0) s = i; if (!ok && s >= 0) { W.box((i - s) * w + (s === 0 ? d : 0) + (i === n ? d : 0), h, d, -L / 2 + (s + i) / 2 * w + ((i === n ? d : 0) - (s === 0 ? d : 0)) / 2, y, d / 2, mat, col); s = -1; } } };
  if (ht > 4) { run(f.y1 - 0.09, 0.18, 0.3, trim); run(f.y1 - 0.27, 0.18, 0.2, dark); W.fine(() => { run(f.y1 - 0.42, 0.12, 0.11, trim); const n = Math.floor(L / 0.62); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (L / n); if (free(u, f.y1 - 0.5, 0.2, 0.2, 0.2)) W.box(0.17, 0.2, 0.17, u, f.y1 - 0.5, 0.085, 'paint', trim); } }); }
  if (ground < 1) run(ground + 0.35, 0.7, 0.06, dark);
  if (ht > 6 && L > 3.4) W.fine(() => { for (const s of [-1, 1]) for (let y = ground + 0.95, i = 0; y < f.y1 - 0.9; y += 0.52, i++) { const w = i % 2 ? 0.34 : 0.52; if (free(s * (L / 2 - w / 2), y, w, 0.4, 0.12)) W.box(w, 0.44, 0.05, s * (L / 2 - w / 2), y, 0.025, 'paint', brick ? '#978a74' : trim); } });
  const first = ground + (ground < 1 || f.y0 < 1 ? 3.45 : 0.7), ST = 3.15, N = Math.max(L > 1.7 ? 1 : 0, Math.floor((L - 0.5) / 2.35)), gap = L / Math.max(1, N), floors = Math.max(0, Math.floor((f.y1 - 0.75 - first) / ST)); if (!N) return;
  for (let k = 0; k < floors; k++) {
    const y0 = first + k * ST; run(y0 - 0.1, 0.14, 0.09, trim);
    for (let i = 0; i < N; i++) {
      const u = (i - (N - 1) / 2) * gap, side = Math.abs(i - (N - 1) / 2), mid = side < 0.6, w = 1.12, h = 1.7, yc = y0 + 1.5; if (!free(u, yc, w + 0.5, h + 0.5) || over(u, yc, w, h, ['neon', 'window', 'sign'])) continue;
      const r1 = H(u + b.x, k + b.z, 3), r2 = H(u + b.z, k + b.x, 7), lit = r1 < (day ? 0.06 : 0.46) ? 0.55 + r2 * 0.6 : 0, room = Math.floor(r2 * 16), cur = Math.floor(H(r1, r2) * 16);
      const bal = HG.find((d) => d.kind === 'balcony' && Math.abs(d.u - u) < 0.9 && d.y > y0 - 1 && d.y < y0 + 1.6);
      if (bal) { const hh = 2.15, y = bal.y + 0.1 + hh / 2; W.pane(w, hh, u, y, 0.03, room, cur, lit || 0.5); W.frame(w, hh, 0.13, 0.12, u, y, 0.06, 'paint', trim); W.box(0.07, hh, 0.07, u, y, 0.05, 'paint', WOOD); for (const s of [-1, 1]) W.box(w / 2 - 0.05, 0.7, 0.05, u + s * w / 4, y - hh / 2 + 0.36, 0.05, 'paint', WOOD); continue; }
      if (style === 2 && !brick && mid !== (N < 3) && k === 0 && free(u, yc, 1.7, 2.4, 0.7)) { screened(W, u, yc, room, lit || 0.5); continue; } // a bay with a turned-wood screen
      if (style === 1) { // pointed arch in a stone surround
        W.pane(w, h + 0.3, u, yc + 0.1, 0.02, room, cur, lit); const o = arch(w + 0.42, h + 0.62, 0.72), a = arch(w - 0.04, h + 0.2, 0.62).map(([x, y]) => [x, y + 0.1]); W.shape(o, 0.13, u, yc - h / 2 - 0.16, 0, 'paint', trim, a); W.box(0.06, h + 0.1, 0.06, u, yc, 0.045, 'paint', WOOD); W.box(w, 0.06, 0.06, u, yc + 0.28, 0.045, 'paint', WOOD); W.box(w + 0.6, 0.12, 0.26, u, yc - h / 2 - 0.2, 0.13, 'paint', trim); continue;
      }
      W.pane(w, h, u, yc, 0.02, room, cur, lit); W.frame(w, h, 0.12, 0.12, u, yc, 0.06, 'paint', trim); W.box(w + 0.52, 0.11, 0.27, u, yc - h / 2 - 0.12, 0.135, 'paint', trim); W.fine(() => { for (const s of [-1, 1]) W.box(0.1, 0.16, 0.18, u + s * w * 0.42, yc - h / 2 - 0.25, 0.09, 'paint', dark); });
      W.fine(() => { W.box(0.055, h, 0.05, u, yc, 0.045, 'paint', brick ? '#d8cfbd' : WOOD); W.box(w, 0.055, 0.05, u, yc + h * 0.17, 0.045, 'paint', brick ? '#d8cfbd' : WOOD); });
      if (brick) { W.box(w + 0.5, 0.24, 0.16, u, yc + h / 2 + 0.22, 0.08, 'paint', trim); if (f.close) W.box(0.24, 0.32, 0.2, u, yc + h / 2 + 0.25, 0.1, 'paint', '#c3b79f'); } else W.box(w + 0.5, 0.09, 0.24, u, yc + h / 2 + 0.2, 0.12, 'paint', trim);
      if (style === 0) for (const s of [-1, 1]) { const a = 0.12 + H(i * 2 + (s > 0), k, seed) * 0.35, sw = 0.56, ax = u + s * (w / 2 + 0.12); W.box(sw, h, 0.045, ax + s * Math.cos(a) * sw / 2, yc, 0.1 + Math.sin(a) * sw / 2, 'ribbed', sh, 0, -s * a, 0); }
      if (style === 3) W.fine(() => { for (let q = -2; q <= 2; q++) W.box(0.022, h + 0.05, 0.022, u + q * w / 5, yc, 0.17, 'paintm', IRON); for (const q of [-0.4, 0, 0.4]) W.box(w + 0.1, 0.03, 0.03, u, yc + q * h, 0.17, 'paintm', IRON); });
    }
  }
  if (floors > 0) for (const s of [-1, 1]) if (L > 5 && H(b.x, s, 5) < 0.55 && free(s * (L / 2 - 0.75), ground + 2, 0.2, 2)) { const u = s * (L / 2 - 0.75), y1 = f.y1 - 0.55; W.rod([u, ground + 0.25, 0.13], [u, y1, 0.13], 0.055, 'paintm', '#59564f', 8); W.box(0.2, 0.24, 0.2, u, y1, 0.13, 'paintm', '#59564f'); W.fine(() => { for (let y = ground + 1; y < y1; y += 2.2) W.box(0.17, 0.05, 0.14, u, y, 0.08, 'paintm', IRON); }); }
  if (ground > 1 || ht < 3.2) return; // ---- street level: a door in the middle, barred openings beside it
  const shop = HG.filter((d) => d.kind === 'shutter'); for (const d of shop) { const w = (d.d.w || 3) / 2 + 0.24; for (const s of [-1, 1]) if (Math.abs(d.u + s * w) < L / 2 - 0.1) { W.box(0.28, 2.75, 0.12, d.u + s * w, ground + 1.38, 0.06, 'paint', trim); W.box(0.38, 0.16, 0.18, d.u + s * w, ground + 2.8, 0.09, 'paint', dark); W.box(0.38, 0.4, 0.16, d.u + s * w, ground + 0.2, 0.08, 'paint', dark); } }
  for (let i = 0; i < N; i++) {
    const u = (i - (N - 1) / 2) * gap, side = Math.abs(i - (N - 1) / 2); if (!free(u, ground + 1.4, 1.3, 2.2, 0.35) || HG.some((d) => ['shutter', 'neon', 'gate', 'door', 'doorway', 'window', 'poster', 'ac'].includes(d.kind) && d.y < 3 && Math.abs(d.u - u) < 0.95 + (d.d.w || 0.8) / 2)) continue;
    if (side < 0.6 && (N % 2 || i === N / 2)) W.fine(() => door(W, u, ground, 1.15, 2.3, SHUT[Math.floor(seed * 91) % 5], trim, style === 1));
    else W.fine(() => { const y = ground + 1.75; W.pane(0.95, 1.15, u, y, 0.02, Math.floor(H(u, seed) * 16), Math.floor(H(seed, u) * 16), day ? 0 : H(u, b.z) < 0.35 ? 0.7 : 0); W.frame(0.95, 1.15, 0.11, 0.11, u, y, 0.055, 'paint', trim); W.box(1.35, 0.1, 0.2, u, y - 0.72, 0.1, 'paint', trim); for (let q = -2; q <= 2; q++) W.box(0.024, 1.2, 0.024, u + q * 0.19, y, 0.13, 'paintm', IRON); W.box(1.02, 0.03, 0.03, u, y, 0.13, 'paintm', IRON); });
  }
}
function door(W, u, y0, w, h, col, trim, pointed) {
  if (pointed) W.shape(arch(w + 0.55, h + 0.75, 0.8), 0.1, u, y0, 0, 'paint', trim, arch(w, h + 0.42, 0.7).map(([x, y]) => [x, y + 0.001])); else { W.frame(w, h, 0.17, 0.12, u, y0 + h / 2, 0.06, 'paint', trim); W.box(w + 0.6, 0.12, 0.26, u, y0 + h + 0.24, 0.13, 'paint', trim); }
  for (const s of [-1, 1]) { const x = u + s * w / 4, dw = w / 2 - 0.02; W.box(dw, h, 0.05, x, y0 + h / 2, 0.025, 'paint', col); for (const [a, b] of [[0.2, 0.3], [0.52, 0.26], [0.82, 0.22]]) { W.box(dw * 0.7, h * b, 0.02, x, y0 + h * a, 0.055, 'paint', col); W.box(dw * 0.5, h * b * 0.76, 0.02, x, y0 + h * a, 0.07, 'paint', col); } W.box(0.035, 0.18, 0.05, u + s * 0.07, y0 + 1.05, 0.08, 'paintm', '#b08a3a'); }
  W.box(w, 0.04, 0.09, u, y0 + 0.02, 0.05, 'paint', '#6e6353'); W.box(0.16, 0.24, 0.16, u, y0 + h + 0.5 + (pointed ? 0.5 : 0), 0.1, 'paintm', IRON); W.box(0.1, 0.14, 0.02, u, y0 + h + 0.48 + (pointed ? 0.5 : 0), 0.19, 'glow', '#8a5420');
}
function screened(W, u, y, room, lit) { // a mashrabiya: a box of turned wood on brackets
  const w = 1.6, h = 2.1, d = 0.55, c = '#5a3620', l = '#7a4c2c'; W.pane(w - 0.16, h - 0.3, u, y, d - 0.05, room, 6, lit); W.box(w + 0.14, 0.12, d + 0.1, u, y + h / 2, d / 2, 'wood', c); W.box(w + 0.24, 0.1, d + 0.2, u, y + h / 2 + 0.11, d / 2, 'wood', l); W.box(w + 0.1, 0.14, d + 0.06, u, y - h / 2, d / 2, 'wood', c);
  for (const s of [-1, 1]) { W.box(0.09, h, 0.09, u + s * w / 2, y, d, 'wood', c); W.box(0.05, h, d, u + s * w / 2, y, d / 2, 'wood', c); W.box(0.12, 0.5, 0.36, u + s * w * 0.36, y - h / 2 - 0.26, 0.2, 'wood', c, 0.5); }
  W.box(w, h, 0.02, u, y, d - 0.09, 'wood', '#3a2214'); W.fine(() => { for (const q of [-0.18, 0.2]) W.box(w, 0.08, 0.08, u, y + q * h, d, 'wood', l); for (let i = 1; i < 11; i++) W.box(0.03, h, 0.03, u - w / 2 + i * w / 11, y, d + 0.01, 'wood', l); for (let i = 1; i < 14; i++) W.box(w, 0.026, 0.026, u, y - h / 2 + i * h / 14, d + 0.02, 'wood', l); });
}
// ---- halls of district 2
function indoor(W, F, f, mat) {
  if (mat === 'marble') { if (f.y1 - f.y0 > 12) indoor(W, F, { ...f, y0: f.y0 + 5.5 }, 'stone'); mat = 'stone'; f = { ...f, y1: Math.min(f.y1, f.y0 + 5) }; } // the lobby: one order under the balcony, one above it
  const ht = f.y1 - f.y0, L = f.L; if (ht < 2.6 || L < 2.4) return; W.face(f); const free = (u, y, w, h, o = 0.3) => F.open(f, u, y, w, h, o), HG = F.hung(f), y0 = f.y0; if (!free(0, y0 + ht * 0.5, 0.2, 0.2) && !free(L * 0.3, y0 + ht * 0.5, 0.2, 0.2) && !free(-L * 0.3, y0 + ht * 0.5, 0.2, 0.2)) return;
  const step = mat === 'stone' ? 3.6 : 4.2, N = Math.max(1, Math.round(L / step)), gap = L / N, bare = (u, y, w, h) => !HG.some((d) => !['lamp', 'sconce', 'cable'].includes(d.kind) && Math.abs(d.u - u) < w / 2 + 0.5 && Math.abs(d.y - y) < h / 2 + 0.9);
  for (let i = 0; i < N; i++) {
    const u = (i - (N - 1) / 2) * gap; if (!free(u, y0 + Math.min(ht * 0.5, 1.6), gap * 0.5, 0.6)) continue; const top = Math.min(ht, 5.2);
    if (mat === 'stone') {
      const g = '#a8823a', pale = '#d8c7a2', red = '#5c1d20'; W.box(gap, 0.32, 0.09, u, y0 + 0.16, 0.045, 'paint', '#4a3a2c'); W.box(gap, 0.09, 0.1, u, y0 + 1.12, 0.05, 'paint', pale); W.box(gap, 0.03, 0.12, u, y0 + 1.19, 0.06, 'paintm', g); W.box(gap - 0.75, 0.56, 0.025, u, y0 + 0.7, 0.013, 'paint', '#7a6448'); W.frame(gap - 0.8, 0.54, 0.05, 0.05, u, y0 + 0.7, 0.025, 'paint', pale);
      const h = top - 2, y = y0 + 1.45 + h / 2; if (h > 0.8 && bare(u, y, gap - 1, h)) { W.box(gap - 0.86, h, 0.02, u, y, 0.012, 'velvet', red); W.frame(gap - 0.9, h, 0.07, 0.07, u, y, 0.035, 'paintm', g); W.frame(gap - 1.2, h - 0.3, 0.02, 0.03, u, y, 0.03, 'paintm', g); }
    } else if (mat === 'subway') {
      W.box(gap, 0.22, 0.07, u, y0 + 0.11, 0.035, 'paint', '#23312e'); W.box(gap, 0.26, 0.022, u, y0 + 1.15, 0.011, 'paint', '#1f5a4c'); W.box(gap, 0.05, 0.03, u, y0 + 1.31, 0.015, 'paint', '#d9a441'); W.box(gap, 0.05, 0.03, u, y0 + 0.99, 0.015, 'paint', '#d9a441');
      if (ht > 3 && i % 2 === 0 && bare(u, y0 + 2.1, 2, 1.1)) { W.frame(2.0, 1.15, 0.09, 0.08, u, y0 + 2.2, 0.04, 'paintm', '#8a8f8c'); W.box(2, 1.15, 0.02, u, y0 + 2.2, 0.02, 'glow', ['#3a4a44', '#4a3a26', '#2c3c50'][i % 3]); W.box(1.3, 0.1, 0.02, u, y0 + 2.45, 0.035, 'paint', '#e8dcc0'); W.box(0.9, 0.07, 0.02, u, y0 + 2.2, 0.035, 'paint', '#c9bfa8'); }
    } else { // tunnels: cable runs on brackets
      W.box(gap, 0.4, 0.12, u, y0 + 0.2, 0.06, 'concrete', '#8a8a86'); if (ht > 3) for (const [j, c] of ['#1a1c1e', '#5a2a1e', '#24303a'].entries()) W.rod([u - gap / 2, y0 + 2.05 + j * 0.13, 0.15], [u + gap / 2, y0 + 2.05 + j * 0.13, 0.15], 0.036 + (j === 1) * 0.012, 'paintm', c, 6); if (ht > 3) W.box(0.06, 0.5, 0.2, u, y0 + 2.17, 0.1, 'paintm', '#4a4c4c');
    }
  }
  for (let i = 0; i <= N; i++) { // what divides the bays
    const u = (i - N / 2) * gap, e = i === 0 ? 0.24 : i === N ? -0.24 : 0, x = u + e; if (!free(x, y0 + Math.min(ht * 0.5, 1.7), 0.4, 1, 0.2)) continue; const top = Math.min(ht, mat === 'stone' ? 5.2 : ht);
    if (mat === 'stone') { const pale = '#d8c7a2'; W.box(0.44, top - 0.5, 0.13, x, y0 + top / 2, 0.065, 'paint', pale); for (const q of [-0.11, 0, 0.11]) W.box(0.045, top - 1.3, 0.02, x + q, y0 + top / 2, 0.135, 'paint', '#a8957a'); W.box(0.58, 0.34, 0.2, x, y0 + 0.17, 0.1, 'paint', pale); W.box(0.56, 0.2, 0.2, x, y0 + top - 0.34, 0.1, 'paintm', '#a8823a'); W.box(0.66, 0.1, 0.26, x, y0 + top - 0.2, 0.13, 'paint', pale); }
    else if (mat === 'subway') { W.box(0.34, top, 0.1, x, y0 + top / 2, 0.05, 'paint', '#2a6354'); W.box(0.5, 0.18, 0.18, x, y0 + top - 0.12, 0.09, 'paint', '#d9cfb4'); }
    else { W.box(0.5, top, 0.2, x, y0 + top / 2, 0.1, 'concrete', '#94948e'); for (let y = y0 + 0.6; y < y0 + top - 0.3; y += 1.1) for (const s of [-1, 1]) W.box(0.07, 0.07, 0.04, x + s * 0.15, y, 0.215, 'paintm', '#3a3c3c'); }
  }
  if (mat === 'stone' && ht > 3.2) { const y = y0 + Math.min(ht, 5.2); const seg = Math.max(1, Math.round(L / 2)); for (let i = 0; i < seg; i++) { const w = L / seg, u = (i - (seg - 1) / 2) * w; if (!free(u, y - 0.08, w * 0.6, 0.05, 0.2)) continue; W.box(w, 0.14, 0.24, u, y - 0.07, 0.12, 'paint', '#d8c7a2'); W.box(w, 0.05, 0.28, u, y - 0.17, 0.14, 'paintm', '#a8823a'); for (let q = 0; q < 4; q++) W.box(0.12, 0.1, 0.12, u + (q - 1.5) * w / 4, y - 0.25, 0.06, 'paint', '#c3b18a'); } }
}

// can a player stand before this face? close: near enough to see its small parts
function faces(f, marks) {
  let best = 1e9; for (const m of marks) { const dx = m.p[0] - f.x, dz = m.p[2] - f.z, o = dx * f.n[0] + dz * f.n[1]; if (o < 0.2) continue; const u = Math.max(0, Math.abs(dx * f.t[0] + dz * f.t[1]) - f.L / 2), d = Math.hypot(o, u); if (d < best) best = d; } f.close = best < 34; return best < 75;
}
// what a wall is dressed as, or null: { mat: what stands behind the new windows, kind }
export function dressed(b, level) {
  if (b.visualOnly || b.grp || b.sign || b.ramp || b.off || b.mat === 'inv') return null; const id = level.data.id || '', h = b.hy * 2;
  if (id === 'd2') return (['stone', 'subway', 'concrete', 'brick'].includes(b.mat) || b.mat === 'marble' && h > 8) && h >= 2.6 && Math.max(b.hx, b.hz) > 1.2 ? { mat: b.mat, kind: b.mat === 'brick' ? null : 'in' } : null;
  if (!WALLS[b.mat] || h < (b.mat === 'plasterwin' ? 3 : 6.5) || Math.max(b.hx, b.hz) < 0.9) return null; if (b.mat !== 'plasterwin' && !/^d[1-5]$/.test(id)) return null; return { mat: WALLS[b.mat], kind: 'out' };
}
export function wallsTick(cam, q) {
  if (!FINE.length || !cam) return; const R = REACH[q] || 48, on = upOn('nearwalls'), p = cam.position; for (const m of FINE) { const c = m.userData.at, k = m.userData.k, d = Math.hypot(c[0] - p.x, c[1] - p.z) - m.userData.r, n = k === 'f' ? d < R : k === 'x' ? d >= R * 1.5 && d < (q === 'low' ? 80 : 240) : d < R * 1.5; if (n !== m.userData.near) { m.userData.near = n; seen(m, on); } }
}
export function buildWalls(view, list) {
  ON.length = OFF.length = 0; FINE = []; const low = FAST.on, marks = view.sim.level.marks.filter((m) => m.p); if (!list.length) return; const F = new Faces(view.sim.level.parts), B = {}, day = DAY.includes(view.skyId), on = upOn('nearwalls');
  const W = new Wall((m, g, f, fine) => { const c = m === 'pane' ? 60 : low && fine === 2 ? CH * 3 : CH, k = (low && ['paintm', 'wood', 'ribbed', 'concrete', 'velvet'].includes(m) ? 'paint' : m) + '|' + Math.floor(f.x / c) + '|' + Math.floor(f.z / c) + '|' + (m === 'pane' ? '' : fine === 2 ? 'x' : fine ? 'f' : 'n'); if (low && fine === true) return; (B[k] ||= []).push(g); });
  for (const { b, d } of list) if (d.kind) for (const f of F.of(b)) if (f.L > 0.8 && faces(f, marks)) (d.kind === 'in' ? indoor(W, F, f, d.mat) : outdoor(W, F, f, d.mat === 'brick', day));
  for (const [k, L] of Object.entries(B)) { const [m, cx, cz, fine] = k.split('|'), mesh = new THREE.Mesh(mergeGeometries(L), m === 'pane' ? paneMat() : view.dmat(m)); mesh.castShadow = fine === 'n' && m !== 'pane' && m !== 'glow'; if (fine) { mesh.userData.near = true; mesh.userData.k = fine; const c = low && fine === 'x' ? CH * 3 : CH; mesh.userData.r = c * 0.7; mesh.userData.at = [(+cx + 0.5) * c, (+cz + 0.5) * c]; FINE.push(mesh); } mesh.receiveShadow = m !== 'pane'; mesh.visible = on; view.root.add(mesh); ON.push(mesh); }
}
export function swapWall(mesh, isNew) { (isNew ? ON : OFF).push(mesh); mesh.visible = upOn('nearwalls') === isNew; }
