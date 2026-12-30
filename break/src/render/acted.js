// Upgrade 43 (switch "acted"): the story scenes of the storyboard, played by the people themselves. Before, a district
// ended with a camera circling an empty place while the lines were read. Here the friends stand, kneel, reach and turn,
// the fallen ruler is there, and each scene is cut into shots.
// Pictures only: everything is worked out from the scene's own clock (mission.cine.t), so skipping, the server's clock in
// co-op and the length of a scene all stay as they are. Coordinates in a scene are relative to its origin.
import * as THREE from 'three/webgpu';
import { positionLocal, positionWorld, normalLocal, normalWorld, uniform, vec3, float, floor, fract, step, hash, mix, smoothstep, abs, uv } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { People } from './people.js';
import { figure } from './actors.js';
import { mat } from './mats.js';
import { defineUp, upOn } from './upgrades.js';

defineUp('acted', '43 · مشاهد القصة', { desc: 'نهايات الأحياء والنهايات الثلاث والصباح الأول في المقرّ يمثّلها الأصدقاء أنفسهم، بلقطات مقطّعة بدل كاميرا تدور حول مكان خالٍ' });

const { PI, sin, cos, min, max: mx, random } = Math, lerp = (a, b, k) => a + (b - a) * k, sat = (k) => mx(0, min(1, k)), ease = (k) => { k = sat(k); return k * k * (3 - 2 * k); }, ramp = (t, a, b) => ease((t - a) / (b - a)), l3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const face = (p, q) => Math.atan2(-(q[0] - p[0]), -(q[2] - p[2])), CREW = ['layla', 'salim', 'nour', 'yassin'], TINT = { mine_burn: 0xff5a1f, mine_silence: 0xd9b25a, mine_float: 0x7fd8ff, mine_mirror: 0xd6f2ff };
// whole-body poses (joint angles; see People.animate)
export const POSE = {
  kneel: { hips: 0.52, set: { thighR: [1.5, 0, -0.05], shinR: [-1.62, 0, 0], footR: [0.12, 0, 0], thighL: [-0.08, 0, 0.06], shinL: [-1.55, 0, 0], footL: [-0.7, 0, 0], spine: [0.22, 0, 0], armR: [0.75, 0, -0.1], foreR: [0.55, 0, 0], armL: [0.85, 0, 0.1], foreL: [0.5, 0, 0], head: [0.25, 0, 0] } },
  reach: { set: { armR: [1.42, 0, -0.05], foreR: [0.12, 0, 0], armL: [0.12, 0, 0.12], foreL: [0.3, 0, 0], spine: [0.05, 0, 0] } },
  hang: { set: { armR: [2.75, 0, -0.12], foreR: [0.25, 0, 0], armL: [2.55, 0, 0.12], foreL: [0.4, 0, 0], head: [-0.3, 0, 0], spine: [-0.06, 0, 0] } },
  shy: { set: { armR: [0.55, 0.3, 0.25], foreR: [2.1, 0, 0], armL: [0.45, -0.3, -0.25], foreL: [2.0, 0, 0], spine: [0.1, 0, 0], head: [0.2, 0, 0] } },
  guard: { set: { armR: [0.35, 0, -0.9], foreR: [0.15, 0, 0], armL: [0.35, 0, 0.9], foreL: [0.15, 0, 0], spine: [-0.02, 0, 0] } },
  low: { set: { armR: [0.06, 0, -0.09], foreR: [0.2, 0, 0], armL: [0.06, 0, 0.09], foreL: [0.2, 0, 0], head: [0.42, 0, 0], spine: [0.1, 0, 0] } },
  sitg: { hips: 0.17, set: { thighR: [1.5, 0, -0.16], thighL: [1.38, 0, 0.18], shinR: [-0.55, 0, 0], shinL: [-0.35, 0, 0], footR: [0.1, 0, 0], footL: [0.1, 0, 0], spine: [-0.12, 0, 0], armR: [-0.35, 0, -0.35], armL: [-0.35, 0, 0.35], foreR: [0.1, 0, 0], foreL: [0.1, 0, 0] } },
};
const laugh = (t, k) => ({ ...{ chest: [0.06 + 0.06 * sin(t * 15) * k, 0, 0], head: [-0.16 * k + 0.05 * sin(t * 15), 0, 0.05] } });

const glow = (c, k = 1, o = {}) => { const m = new THREE.MeshBasicNodeMaterial({ fog: false, ...o }); m.color = new THREE.Color(c).multiplyScalar(k); return m; };
const addit = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide };
const mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); return o; };
const paint = (g, c) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const pic = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
// a band of morning along the horizon
const dawn = (c = '#ff9a55') => { const t = pic(8, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#000'); g.addColorStop(0.55, '#2a1420'); g.addColorStop(0.86, c); g.addColorStop(1, '#ffe2b0'); x.fillStyle = g; x.fillRect(0, 0, 8, 256); }), m = new THREE.MeshBasicNodeMaterial({ map: t, fog: false, ...addit }), o = mesh(new THREE.CylinderGeometry(300, 300, 130, 40, 1, true), m); o.renderOrder = -1; m.opacity = 0; return o; };

// ---- a stand-in for the city, for the endings: streets of towers whose lights can go out and come back, a sky of its own
class City {
  constructor() {
    const G = this.g = new THREE.Group(); this.lit = uniform(0.35); this.wave = uniform(0); this.tone = uniform(new THREE.Color(1, 0.72, 0.42)); this.day = uniform(0); this.shake = uniform(0);
    const list = []; let q = 11; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 230; i++) { const a = r() * PI * 2, d = 46 + r() * r() * 190, w = 9 + r() * 11, h = (10 + r() * 34) * (d < 70 ? 0.55 : 1), b = new THREE.BoxGeometry(w, h, 9 + r() * 10).toNonIndexed(); b.rotateY(Math.round(r() * 4) * 0.12); b.translate(cos(a) * d, h / 2 - 15, sin(a) * d); const s = new Float32Array(b.attributes.position.count).fill(r()); b.setAttribute('seed', new THREE.BufferAttribute(s, 1)); b.deleteAttribute('uv'); list.push(b); }
    const m = new THREE.MeshBasicNodeMaterial({ fog: false }), p = positionLocal, n = normalLocal.abs(), u = mix(p.x, p.z, step(n.z, n.x)), cu = floor(u.div(2)), cy = floor(p.y.div(3)), wn = step(0.22, fract(u.div(2))).mul(step(fract(u.div(2)), 0.78)).mul(step(0.25, fract(p.y.div(3)))).mul(step(fract(p.y.div(3)), 0.8)).mul(step(n.y, 0.5));
    const rr = hash(cu.mul(17.1).add(cy.mul(131.7)).add(floor(p.x.add(p.z).div(37)).mul(7.3)).add(4096)), dist = p.xz.length(), on = step(rr, this.lit).mul(step(dist, this.wave.mul(260)));
    const side = normalLocal.x.mul(0.18).add(normalLocal.y.mul(0.3)).add(0.62), wall = mix(vec3(0.028, 0.032, 0.05), vec3(0.5, 0.33, 0.25), this.day).mul(side), haze = smoothstep(60, 240, dist);
    m.colorNode = mix(wall, mix(vec3(0.03, 0.04, 0.07), vec3(0.75, 0.52, 0.42), this.day), haze.mul(0.75)).add(vec3(this.tone).mul(wn).mul(on).mul(rr.mul(1.1).add(0.3)).mul(haze.oneMinus().mul(0.8).add(0.2)));
    G.add(this.towers = mesh(mergeGeometries(list), m)); this.towers.frustumCulled = false;
    const gm = new THREE.MeshBasicNodeMaterial({ fog: false }); gm.colorNode = mix(vec3(0.012, 0.014, 0.022), vec3(0.3, 0.23, 0.22), this.day); const gr = mesh(new THREE.CircleGeometry(300, 48).rotateX(-PI / 2), gm, [0, -15, 0]); G.add(gr);
    const sm = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.BackSide, depthWrite: false }), h = positionLocal.y.div(290), up = smoothstep(-0.05, 0.55, h);
    sm.colorNode = mix(mix(vec3(0.055, 0.05, 0.1), vec3(0.008, 0.012, 0.035), up), mix(vec3(1.0, 0.56, 0.3), vec3(0.2, 0.3, 0.52), up), this.day); G.add(this.sky = mesh(new THREE.SphereGeometry(290, 32, 16), sm)); this.sky.renderOrder = -2;
  }
}
// the roof of the Victory Cinema: a slab, a parapet, the letters of the sign, a water tank
function roof() {
  const G = new THREE.Group(), bx = (w, h, d, x, y, z, c) => paint(new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z), c);
  G.add(mesh(mergeGeometries([bx(26, 1, 16, 0, -0.5, 0, '#8a7a68'), bx(26, 0.9, 0.4, 0, 0.45, -7.8, '#a08a72'), bx(0.4, 0.9, 16, 12.8, 0.45, 0, '#a08a72'), bx(0.4, 0.9, 16, -12.8, 0.45, 0, '#a08a72'), bx(3.2, 0.5, 0.7, -2.2, 0.25, -3.1, '#6a4a34'), bx(3.2, 0.5, 0.7, 1.8, 0.25, -3.1, '#6a4a34')]), mat('concrete')));
  const iron = [bx(0.12, 4.6, 0.12, -6, 2.3, -7.2, '#4a3a34'), bx(0.12, 4.6, 0.12, 6, 2.3, -7.2, '#4a3a34'), bx(0.12, 4.6, 0.12, 0, 2.3, -7.2, '#4a3a34'), bx(12.4, 0.1, 0.1, 0, 2.2, -7.2, '#4a3a34'), bx(12.4, 0.1, 0.1, 0, 4.4, -7.2, '#4a3a34'), new THREE.CylinderGeometry(1.1, 1.1, 1.9, 16).toNonIndexed().translate(9.4, 2.2, -4.6)]; paint(iron[5], '#7a5a44'); for (const s of [-0.7, 0.7]) iron.push(bx(0.1, 1.3, 0.1, 9.4 + s, 0.6, -4.6, '#4a3a34'));
  G.add(mesh(mergeGeometries(iron.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; })), mat('metal'))); return G;
}
const word = (s, col, w = 512, h = 160, px = 120) => new THREE.MeshBasicNodeMaterial({ map: pic(w, h, (c) => { c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `400 ${px}px Rakkas, serif`; c.shadowColor = col; c.shadowBlur = 16; c.fillStyle = '#fff1cf'; c.fillText(s, w / 2, h / 2); }), fog: false, ...addit });
// a broken pane: a dark field of glass with a splinter cut out of it, through which a face is seen
function splinter() {
  const s = new THREE.Shape([[-3, -2], [3, -2], [3, 2], [-3, 2]].map((p) => new THREE.Vector2(...p))), H = [[-0.2, -0.27], [0.13, -0.31], [0.27, -0.03], [0.17, 0.3], [-0.07, 0.35], [-0.25, 0.12]], hole = new THREE.Path(H.map((p) => new THREE.Vector2(...p))); s.holes.push(hole);
  const G = new THREE.Group(), m = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide }), p = positionLocal, a = p.y.atan(p.x), k = floor(a.mul(3.2).add(p.xy.length().mul(2.3))); m.colorNode = vec3(0.012, 0.026, 0.036).mul(hash(k.add(64)).mul(2.6).add(0.4)).add(vec3(0.3, 0.6, 0.7).mul(step(0.93, fract(a.mul(3.2).add(p.xy.length().mul(2.3)))).mul(0.12))); G.add(mesh(new THREE.ShapeGeometry(s), m));
  const e = []; H.forEach((q, i) => { const r = H[(i + 1) % H.length], L = Math.hypot(r[0] - q[0], r[1] - q[1]), b = new THREE.BoxGeometry(L, 0.007, 0.03); b.rotateZ(Math.atan2(r[1] - q[1], r[0] - q[0])); b.translate((q[0] + r[0]) / 2, (q[1] + r[1]) / 2, 0); e.push(b); }); G.add(mesh(mergeGeometries(e), glow('#cdf4ff', 1.6)));
  const v = new THREE.MeshBasicNodeMaterial({ fog: false, ...addit }); v.colorNode = vec3(0.1, 0.26, 0.32); v.opacityNode = smoothstep(0.3, 1, abs(uv().x.sub(uv().y))).mul(0.5); G.add(mesh(new THREE.PlaneGeometry(0.54, 0.68), v, [0, 0, 0.01])); return G;
}

// ---- the scenes: at = origin; build(h) makes the props once; act(h, t) places people (h.put) and moves props; shots cut the picture
const SC = {
  // the Guard falls, his fire goes in; the core in your hand; Adam's voice; dawn over four friends on the roof
  d1_end: {
    at: [0, 28, -410], fig: 'guard',
    build(h) { h.core = h.orb('#ffb060'); h.sky = h.add(dawn()); h.sky.position.y = 6; },
    act(h, t) {
      const F = h.fall, k = ramp(t, 0.8, 2.1), d = ramp(t, 3.4, 4.6); F.at([0, 0, -4.2]); F.kneel(k, d); F.heat(1 - ramp(t, 2.6, 4.2)); F.show(t < 9.4);
      if (t < 4.2) h.often(60, () => { const a = random() * 6.28, r = 3 + random() * 5; h.fx.fire.add({ p: h.w([cos(a) * r, 0.1 + random(), -4.2 + sin(a) * r]), v: [-cos(a) * r * 1.5, 1.2, -sin(a) * r * 1.5], life: 0.62, t: 0, s0: 0.6, s1: 0.2, c: [1, 1, 1], a: 0.9 }); });
      if (t > 4.2) h.once('out', () => h.fx.puff(h.w([0, 1, -4.2]), 14, [0.2, 0.18, 0.17], 1.6, 1.4, 2.8));
      const L = h.lead, o = [L, ...CREW.filter((w) => w !== L)], slot = [[0, 0, 0], [-1.7, 0, 0.7], [1.5, 0, 0.9], [2.7, 0, 0.2]], late = t > 14.4, c = [0.08, 1.44, -0.72], hold = t > 6.4;
      h.core.visible = t > 4.4; h.core.position.set(...l3([0, 1.1, -3.6], late ? [-0.1, 1.2, -0.45] : c, ramp(t, 4.6, 6.6))); h.lamp(0, [h.core.position.x, h.core.position.y + 0.1, h.core.position.z], 0xff8a3a, h.core.visible ? 5 + sin(t * 5) : 0, 7);
      if (hold && !late) h.often(50, () => { const q = random(); h.fx.add.add({ p: h.w([lerp(0.1, 0.2, q), lerp(1.42, 1.36, q) + random() * 0.03, lerp(-0.62, -0.05, q)]), v: [0, 0.05, 0.5], life: 0.4, t: 0, s0: 0.035, s1: 0.01, c: [1, 0.42, 0.1], a: 1.3 }); }); // the fire climbs the veins of the arm
      o.forEach((w, i) => { const p = slot[i], turn = late && w === 'salim', see = w === 'yassin' && late; let q = { p, yaw: 0, at: h.w(h.core.position.toArray()) }; if (i === 0 && t > 4.8) q = { ...q, ...(late ? {} : POSE.reach) }; if (late) q = { ...q, yaw: turn ? PI + 0.5 : see ? face(p, slot[o.indexOf('salim')]) * 0.6 : 0.25 - i * 0.1, at: turn ? null : see ? h.w([slot[o.indexOf('salim')][0], 1.6, slot[o.indexOf('salim')][2]]) : h.w([-3, 1.6, -30]), ...(turn ? POSE.low : {}) }; h.put(w, w, q); });
      h.cu = slot[o.indexOf('layla')]; if (t > 13 && t < 14.4) h.say1('layla', 0.8); h.sky.material.opacity = ramp(t, 14, 18) * 0.85;
    },
    shots: (h) => { const c = h.cu || [0, 0, 0]; return [[0, 4.6, [6, 1.2, 2.6], [10, 7.5, 4], [0, 1.4, -3.6], [0, 0.9, -3]], [4.6, 10.2, [1.5, 1.75, -1.9], [1.05, 1.62, -1.5], [0.05, 1.36, -0.5], [0.08, 1.42, -0.55]], [10.2, 14.4, [c[0] + 0.5, 1.68, c[2] - 1.15], [c[0] + 0.34, 1.66, c[2] - 0.88], [c[0], 1.58, c[2]], [c[0], 1.6, c[2]]], [14.4, 60, [1.2, 2.1, 6.4], [0.4, 3.0, 8.4], [0.5, 1.5, -2], [0.5, 2.2, -10]]]; },
  },
  // the Bell comes down slowly, late sound; "Version Zero"; the scarf falls; Layla steps between
  d2_end: {
    at: [0, -13.2, -223], fig: 'bell',
    build(h) {
      h.rings = [0, 1, 2].map(() => h.add(mesh(new THREE.TorusGeometry(1, 0.03, 6, 60).rotateX(PI / 2), glow('#d9b25a', 1.4, addit))));
      const g = new THREE.PlaneGeometry(0.46, 0.7, 12, 14); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * sin(p.getX(i) * 22) + 0.03 * sin(p.getY(i) * 14)); g.computeVertexNormals(); } h.scarf = h.add(mesh(g, new THREE.MeshStandardNodeMaterial({ color: 0xd8d0b8, roughness: 0.9, side: THREE.DoubleSide })));
      h.mark = h.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.024, 10, 1, true, -0.5, 1), new THREE.MeshBasicNodeMaterial({ map: pic(160, 64, (c) => { c.font = '700 46px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#5a0f0a'; c.fillText('B3-00', 80, 34); }), transparent: true, depthWrite: false, depthTest: false })));
    },
    act(h, t) {
      const F = h.fall, k = ramp(t, 0.6, 3.6); F.at([0, 0, -5]); F.kneel(k, ramp(t, 3.6, 4.6) * 0.45); F.look(t > 5 ? 0.35 : 0); F.show(t < 13);
      if (t > 4.1) h.once('toll', () => { h.audio.play('bell_toll', h.w([0, 1, -5]), { vol: 1, ref: 14, rate: 0.62 }); h.shake = 0.7; h.fx.puff(h.w([0, 0.3, -5]), 12, [0.45, 0.42, 0.36], 1.8, 0.6, 2.5); });
      h.rings.forEach((r, i) => { const u = (t - 4.1 - i * 0.5) / 2.6; r.visible = u > 0 && u < 1; r.position.set(0, 1.1, -5); r.scale.setScalar(1 + u * 13); r.material.opacity = (1 - u) * 0.6; });
      const wide = t > 13, N = wide ? [2.6, 0, -1] : [0.4, 0, -0.6], drop = ramp(t, 9.4, 10.6), bare = t > 9.3;
      h.put(bare ? 'nour0' : 'nour', bare ? 'nour0' : 'nour', { p: N, yaw: wide ? PI / 2 : 0, fast: t > 13 && t < 13.2, at: wide ? h.w([-2, 1.6, -0.6]) : h.w([0, 1.8, -5]), talk: t > 10.6 && t < 13 ? 0.9 : 0, ...(wide || bare ? POSE.shy : {}) });
      const A = h.people.map.get('nour0'), nb = A?.B.neck; h.mark.visible = bare && !wide && !!nb; if (h.mark.visible) { const v = nb.getWorldPosition(new THREE.Vector3()); h.mark.position.copy(h.g.worldToLocal(v)).add(new THREE.Vector3(-0.012, -0.024, -0.016)); h.mark.rotation.set(0.15, PI - 0.3, 0); }
      h.scarf.visible = bare && t < 13; h.scarf.position.set(N[0] + 0.16 + drop * 0.16, lerp(1.42, 0.05, drop * drop), N[2] + 0.02 + 0.08 * sin(drop * 7)); h.scarf.rotation.set(-drop * 1.5, 1.3 + drop, 0.3 * sin(drop * 9));
      const go = ramp(t, 14.4, 15.6), Lp = l3([-1.5, 0, 0.5], [0.7, 0, -0.75], go), sg = wide ? [-2.7, 0, -0.9] : [-1.5, 0, -0.3], up = ramp(t, 13.4, 14.4) * (1 - ramp(t, 16.2, 17.2));
      h.put('salim', 'salim', { p: sg, yaw: wide ? -PI / 2 : -0.5, at: h.w([N[0], 1.55, N[2]]), talk: t > 8.4 && t < 9.4 ? 1 : 0, ...(wide ? { gun: 'knock', aim: -0.05, ready: up < 0.5 } : {}) });
      h.put('yassin', 'yassin', { p: wide ? [-3.4, 0, 0.7] : [-2.4, 0, 0.5], yaw: wide ? -PI / 2 : -0.4, at: h.w([N[0], 1.5, N[2]]) });
      h.put('layla', 'layla', { p: wide ? Lp : [1.7, 0, 0.4], yaw: wide ? (go < 1 ? -PI / 2 : PI / 2) : 0.3, v: go > 0 && go < 1 ? [2, 0, -1] : [0, 0, 0], at: h.w([sg[0], 1.6, sg[2]]), talk: t > 15.8 && t < 18.4 ? 1 : 0, ...(go >= 1 ? POSE.guard : {}) });
      h.lamp(0, wide ? [1, 3.2, 1.5] : [N[0] + 0.9, 2.2, N[2] - 0.9], 0xffc878, wide ? 16 : 5, 12); h.lamp(1, [-4, 2.8, -4], 0x6fa8d8, 9, 14);
    },
    shots: () => [[0, 5, [3.4, 0.5, -0.9], [2.8, 0.8, -0.2], [0, 2.1, -5], [0, 0.9, -5]], [5, 9.3, [0.9, 1.62, -1.75], [0.72, 1.6, -1.5], [0.38, 1.54, -0.6], [0.38, 1.54, -0.6]], [9.3, 13, [0.62, 1.52, -1.6], [0.56, 1.5, -1.4], [0.41, 1.44, -0.62], [0.41, 1.44, -0.62], 26], [13, 60, [0.2, 1.8, 4.6], [0, 1.5, 3.4], [0, 1.15, -1], [0, 1.2, -1]]],
  },
  // the Scale lies open; Yassin draws his father out; boxes hang in the air; the glass tower waits
  d3_end: {
    at: [9, 0, -341.6], fig: 'scale',
    build(h) {
      h.boxes = [['#b8412e', -9, 5, -12], ['#2f6a8a', 8, 8, -18], ['#d0a030', 15, 3, -9], ['#3f7a4a', -15, 9, -22], ['#8a8f94', 2, 13, -30]].map(([c, x, y, z], i) => { const o = h.add(mesh(paint(new THREE.BoxGeometry(2.4, 2.6, 6), c), mat('ribbed'))); o.userData = { x, y, z, i }; return o; });
      const m = new THREE.MeshBasicNodeMaterial({ fog: false }), p = positionLocal; m.colorNode = mix(vec3(0.1, 0.32, 0.42), vec3(0.75, 0.95, 1), smoothstep(-60, 60, p.y)).mul(step(0.08, fract(p.y.div(4))).mul(0.5).add(0.5)).mul(normalWorld.x.mul(0.25).add(0.8)); h.tower = h.add(mesh(new THREE.CylinderGeometry(5, 13, 120, 5), m, [-62, 46, -190]));
    },
    act(h, t) {
      for (const o of h.boxes) { const q = o.userData; o.position.set(q.x, q.y + sin(t * 0.3 + q.i) * 0.7, q.z); o.rotation.set(t * 0.05 + q.i, t * 0.07 * (q.i % 2 ? 1 : -1) + q.i, 0.2); }
      const F = h.fall; F.at([0.5, 0, 0.6]); F.kneel(1, 1); F.heat(0); h.tower.visible = t > 9.6;
      const pull = ramp(t, 1.2, 4.2), sit = t > 5.4, A = l3([0.35, 0.12, 0.2], [-0.5, 0, -0.75], pull);
      h.put('abu', 'abu', sit ? { p: [-0.5, 0, -0.9], yaw: t > 9.6 ? 0.32 : -0.9, at: t > 9.6 ? h.w([-62, 40, -190]) : h.w([0.35, 1.1, -1.5]), talk: (t > 6 && t < 8.6) || (t > 10 && t < 13.6) ? 0.7 : 0, ...POSE.sitg } : { p: A, yaw: PI * 0.92, pose: 'down' });
      h.put('yassin', 'yassin', { p: pull < 1 ? l3([-0.1, 0, -0.55], [-1.0, 0, -1.6], pull) : [0.35, 0, -1.55], yaw: pull < 1 ? PI + 0.2 : face([0.35, 0, -1.55], [-0.5, 0, -0.9]), at: h.w([A[0], 0.7, A[2]]), talk: t > 2 && t < 4.6 ? 0.8 : 0, ...POSE.kneel });
      h.put('layla', 'layla', { p: [-2.1, 0, 0.7], yaw: -0.7, at: h.w([-0.5, 0.9, -0.9]), talk: t > 14.8 && t < 17 ? 0.9 : 0 }); h.put('salim', 'salim', { p: [2.3, 0, 0.2], yaw: 0.9, at: h.w([-0.5, 0.9, -0.9]) }); h.put('nour', 'nour', { p: [1.6, 0, 1.3], yaw: 0.6, at: h.w([-0.5, 0.9, -0.9]), ...POSE.shy });
      if (t > 1) h.often(8, () => h.fx.add.add({ p: h.w([(random() - 0.5) * 5, 0.1, (random() - 0.5) * 4]), v: [0, 0.5 + random() * 0.6, 0], life: 3, t: 0, s0: 0.03, s1: 0.01, c: [0.6, 0.85, 1], a: 0.7 }));
    },
    shots: () => [[0, 5.4, [-3.6, 1.5, -4.6], [-2.6, 1.3, -4.2], [0, 0.7, -0.4], [-0.3, 0.6, -0.8]], [5.4, 9.6, [-1.7, 1.15, -2.3], [-1.5, 1.1, -2.1], [-0.1, 0.8, -1.2], [-0.1, 0.8, -1.2]], [9.6, 14.6, [0.05, 0.95, 0.75], [0.25, 1.0, 1.0], [-0.95, 0.95, -2.2], [-0.95, 1.05, -2.2]], [14.6, 60, [4.6, 2.2, 5], [5.6, 4.2, 6.4], [-0.6, 1.1, -1.2], [-3, 4.5, -10]]],
  },
  // the Mirror bursts; one splinter holds Adam's face; outside, the city begins to fold
  d4_end: {
    at: [-35, 36, -312], fig: 'mirror',
    build(h) {
      const N = 150, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.4, 0, 0.6, -0.25, 0.02, 0.05, 0.6, 0, -0.5, -0.4, 0, 0.05, 0.6, 0, -0.55, 0.25, 0.03]), 3)); g.computeVertexNormals();
      const m = new THREE.MeshStandardNodeMaterial({ color: 0xcfeefa, metalness: 1, roughness: 0.06, side: THREE.DoubleSide, emissive: 0x3a7a90, emissiveIntensity: 0.5 }); h.sh = h.add(new THREE.InstancedMesh(g, m, N)); h.sh.frustumCulled = false;
      h.bits = Array.from({ length: N }, (_, i) => { const a = random() * 6.28, b = random(); return { a, y: 0.3 + b * 1.8, v: 3 + random() * 7, u: 1 + random() * 5, s: 0.08 + random() * random() * 0.42, r: [random() * 6, random() * 6, random() * 9 - 4] }; });
      h.pane = h.add(splinter()); h.city = h.world.cityMesh; if (h.city) { h.fold = h.add(new THREE.Group()); const c = new THREE.Mesh(h.city.geometry, h.city.material); h.fold.add(c); c.position.set(-h.o[0], -h.o[1], -h.o[2] - 60); h.fold.position.z = 60; h.fold.visible = false; h.city.geometry.computeBoundingBox(); const y0 = h.city.geometry.boundingBox.min.y - h.o[1]; h.fold.position.y = y0; c.position.y -= y0; }
    },
    act(h, t) {
      const F = h.fall; F.at([0, 0, -3]); F.kneel(ramp(t, 0, 0.9) * 0.5, 0); F.show(t < 1.5); if (t > 1.5) h.once('burst', () => { h.audio.play('shatter', h.w([0, 1, -3]), { vol: 1 }); h.shake = 0.8; h.fx.sparks(h.w([0, 1.2, -3]), 60, null, [0.7, 0.95, 1], 12); h.fx.flashLight(h.w([0, 1.5, -2.6]), 0xcff4ff, 40, 16, 0.5); });
      const s = t - 1.5, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); h.sh.visible = t < 5; h.bits.forEach((b, i) => { const q = s < 0 ? (-s) * 0.9 : s * (s < 1.1 ? 0.55 : 1) + (s < 1.1 ? 0 : -0.5), rr = 0.2 + q * b.v * 0.55, y = s < 0 ? b.y : mx(0.03, b.y + b.u * q - 3.2 * q * q); M.compose(new THREE.Vector3(cos(b.a) * rr, y, -3 + sin(b.a) * rr), Q.setFromEuler(E.set(b.r[0] + (y > 0.04 ? q * b.r[2] : 1.57), b.r[1] + q * 2, 0)), new THREE.Vector3(b.s, b.s, b.s)); h.sh.setMatrixAt(i, M); }); h.sh.instanceMatrix.needsUpdate = true;
      const macro = t >= 4.6 && t < 9.2, out = t >= 12.4; h.pane.visible = macro; h.pane.position.set(0, 1.6, 2.35); h.pane.rotation.z = 0.05 * sin(t * 0.6);
      if (macro) { h.put('adam', 'adam', { p: [0.02, 0, 1.55], yaw: PI + 0.1, at: h.w([0.1, 1.6, 4]), talk: t > 5.8 && t < 8.6 ? 0.55 : 0 }); h.lamp(0, [0.7, 2, 2.2], 0xbff0ff, 3, 6); }
      else h.lamp(0, [1.5, 3, 0], 0x9fdcff, 10, 14);
      const P = { layla: [-0.6, 0, 0.4], nour: [0.9, 0, 0], yassin: [-2, 0, 1.1], salim: [2.2, 0, 1] }; if (!macro) for (const w of CREW) h.put(w, w, { p: P[w], yaw: face(P[w], [0, 0, -3]), at: h.w([0, 1, -3]), talk: (w === 'nour' && t > 2.4 && t < 4.6) || (w === 'layla' && t > 9.6 && t < 12.2) || (w === 'yassin' && t > 12.6 && t < 15) ? 0.8 : 0, ...(w === 'layla' && t > 9.2 ? POSE.low : w === 'nour' ? POSE.shy : {}) });
      if (h.fold) { h.fold.visible = out; h.fold.rotation.x = -ramp(t, 12, 19) * 1.3; } if (out) h.once('fold', () => { h.audio.play('creak', null, { vol: 1, rate: 0.5 }); h.audio.play('rule_shift', null, { vol: 0.7, rate: 0.5 }); });
    },
    shots: () => [[0, 4.6, [2.6, 1.0, 2.6], [3.4, 1.5, 3.6], [0, 1.3, -3], [0, 1.6, -3]], [4.6, 9.2, [0.05, 1.62, 3.75], [0.02, 1.6, 3.42], [0, 1.6, 1.6], [0, 1.6, 1.6]], [9.2, 12.4, [-1.3, 1.62, -1.3], [-1.1, 1.62, -1.0], [-0.55, 1.5, 0.4], [-0.55, 1.52, 0.4]], [12.4, 60, [0, 5, -24], [0, 26, -70], [0, -8, 60], [0, 12, 160], 62]],
  },
  // "The rule is mine": screens with your shape over a square of copies that all turn to you
  mine: {
    at: [700, 40, 0], kind: 1,
    build(h) {
      h.set(); const K = h.id.replace('d5_end_', ''), col = new THREE.Color(TINT[K]), hex = '#' + col.getHexString(); h.K = K; h.C.tone.value.copy(col).multiplyScalar(1.2); h.C.lit.value = 0.3; h.C.wave.value = 1;
      const text = { mine_burn: 'ممنوع الوقوف', mine_silence: 'ممنوع الصوت', mine_float: 'لا جاذبية', mine_mirror: 'كل ضربة ترتدّ' }[K] || 'القاعدة لي';
      const T = pic(512, 320, (c) => { const g = c.createRadialGradient(256, 190, 10, 256, 190, 330); g.addColorStop(0, hex); g.addColorStop(1, '#0a0405'); c.fillStyle = g; c.fillRect(0, 0, 512, 320); c.fillStyle = '#070406'; c.beginPath(); c.ellipse(256, 128, 40, 50, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(130, 320); c.quadraticCurveTo(140, 200, 226, 188); c.lineTo(286, 188); c.quadraticCurveTo(372, 200, 382, 320); c.fill(); c.font = '400 52px Rakkas, serif'; c.direction = 'rtl'; c.textAlign = 'center'; c.fillStyle = '#fff3d8'; c.fillText(text, 256, 60); c.globalAlpha = 0.18; c.fillStyle = '#000'; for (let y = 0; y < 320; y += 4) c.fillRect(0, y, 512, 2); });
      h.scr = new THREE.MeshBasicNodeMaterial({ map: T, fog: false }); for (const [x, y, z, w] of [[-26, 12, -44, 20], [24, 9, -40, 16], [0, 21, -54, 26], [-42, 6, -18, 14], [42, 7, -14, 14]]) { const o = h.add(mesh(new THREE.PlaneGeometry(w, w * 0.625), h.scr, [x, y, z])); o.lookAt(h.g.localToWorld(new THREE.Vector3(0, 5, 14))); }
      const sq = h.add(mesh(paint(new THREE.CylinderGeometry(17, 17, 0.6, 48), '#6a6460'), mat('concrete'), [0, -0.3, 0])); void sq; h.add(mesh(paint(new THREE.CylinderGeometry(2.3, 2.8, 1.6, 6), '#4a4648'), mat('concrete'), [0, 0.8, 6]));
      h.mob = []; for (let i = 0; i < 15; i++) { const row = Math.floor(i / 5), F = figure(h.D.enemies.list.find((e) => e.id === 'runner')); h.g.add(F.holder); F.p = [((i % 5) - 2) * 2.5 + (row % 2) * 1.1, 0, -1.6 - row * 2.6]; F.y0 = random() * 6; F.d = random() * 0.7; h.mob.push(F); if (K === 'mine_mirror') F.mesh.userData.u2.x = 1; }
    },
    act(h, t) {
      h.scr.color.setScalar(0.85 + 0.12 * sin(t * 21) * step2(sin(t * 3.1))); const T = h.K, fl = T === 'mine_float' ? ramp(t, 8, 14) : 0;
      h.mob.forEach((F, i) => { const k = ramp(t, 4.6 + F.d, 5.4 + F.d), y = lerp(F.y0, PI, k); F.holder.position.set(F.p[0], fl * (1 + (i % 4) * 0.7) + 0.15 * sin(t + i) * fl, F.p[2]); F.holder.rotation.set(0.25 * fl * sin(t * 0.7 + i), F.y0 > PI ? lerp(F.y0, PI, k) : y, 0.2 * fl * cos(t * 0.6 + i)); F.bones.head.rotation.x = k * (h.K === 'mine_silence' ? 0.35 : -0.12); });
      const me = [0, 1.6, 6]; h.put('me', h.lead, { p: me, yaw: 0.05, at: h.w([0, 3, -20]), ...POSE.guard, ...(t > 6 ? { set: { ...POSE.guard.set, armR: [0.5, 0, -1.25], armL: [0.5, 0, 1.25] } } : {}) });
      ['layla', 'nour', 'salim', 'yassin'].filter((w) => w !== h.lead).forEach((w, i) => h.put(w, w, { p: [-4.6 - i * 0.9, 0, 7.4 + (i % 2) * 0.8], yaw: face([-4.6, 0, 7.4], me), at: h.w([0, 3.2, 6]), talk: (w === 'layla' && t > 4 && t < 7) || (w === 'nour' && t > 7.8 && t < 10.6) ? 0.9 : 0, ...(w === 'nour' ? POSE.shy : {}) }));
      if (T === 'mine_burn') h.often(36, () => { const a = random() * 6.28; h.fx.fire.add({ p: h.w([cos(a) * 9, 0.1, -3 + sin(a) * 7]), v: [0, 2.2, 0], life: 0.7, t: 0, s0: 0.7, s1: 0.2, c: [1, 1, 1], a: 0.8 }); });
      if (T === 'mine_silence') h.every(1.5, () => h.fx.ring.add({ p: h.w([0, 0.2, 6]), v: [0, 0, 0], life: 1.6, t: 0, s0: 1, s1: 26, c: [1, 0.8, 0.4], a: 0.5, flat: 1 }));
      const c = TINT[T] || 0xff5a1f; h.lamp(0, [0, 5, -3], c, 40, 24); h.lamp(1, [-3, 4, 9], 0xffd8b0, 14, 12);
    },
    shots: () => [[0, 4, [0.5, 3.2, 8.6], [0.3, 3.4, 9.4], [0, 5.5, -20], [0, 7, -30]], [4, 7.8, [-3.4, 1.9, 5.2], [-3.1, 1.85, 5.4], [-5, 1.5, 7.6], [-5, 1.5, 7.6]], [7.8, 12.2, [3.4, 2.4, -9], [4.2, 2.8, -10.4], [0, 1.9, 1.5], [0, 2.4, 3]], [12.2, 60, [0, 5.6, 13], [0, 14, 30], [0, 5, -14], [0, 9, -30]]],
  },
  // "No rules": Adam goes into the light; morning; what floated comes down, the shaken city settles
  free: {
    at: [700, 40, 0],
    build(h) { h.set(); h.roof(); h.C.lit.value = 0.12; h.C.wave.value = 1; h.light = h.orb('#fff4dc', 2.2); h.boxes = Array.from({ length: 9 }, (_, i) => { const o = h.add(mesh(paint(new THREE.BoxGeometry(2.4, 2.6, 6), ['#b8412e', '#2f6a8a', '#d0a030', '#3f7a4a'][i % 4]), mat('ribbed'))); o.userData = { x: (i - 4) * 9 + sin(i * 9) * 3, z: -34 - (i % 3) * 12, y: 18 + (i % 4) * 6, i }; return o; }); },
    act(h, t) {
      const go = ramp(t, 1.2, 4), C = h.C; C.day.value = ramp(t, 3, 11) * 0.9; C.towers.position.set(sin(t * 31) * 0.25, 0, 0).multiplyScalar(1 - ramp(t, 5, 13)); C.towers.rotation.z = 0.05 * (1 - ramp(t, 5, 13)) * sin(t * 1.3);
      if (t < 4.2) h.put('adam', 'adam', { p: [0, 0.35 + go * 0.8, -5], yaw: PI, at: h.w([0, 1.6, 2]), ...POSE.guard }); h.light.visible = t < 5.4; h.light.position.set(0, 1.5 + go * 0.8, -5.4); h.light.scale.setScalar(0.4 + go * 1.9 * (1 - ramp(t, 4.3, 5.4)));
      if (t > 1.2 && t < 5) h.often(70, () => { const a = random() * 6.28; h.fx.add.add({ p: h.w([cos(a) * 0.4, 0.5 + random() * 1.7, -5 + sin(a) * 0.3]), v: [cos(a) * 0.7, 1.5 + random() * 2, sin(a) * 0.7], life: 1.3, t: 0, s0: 0.06, s1: 0.01, c: [1, 0.93, 0.75], a: 1.2 }); });
      h.lamp(0, [0, 2, -4], 0xfff0d0, 6 + go * 34 * (1 - ramp(t, 4.3, 6)), 18); h.lamp(1, [-5, 3, -8], 0xffa868, 14 * ramp(t, 4, 9), 22);
      const P = { layla: [0, 0, -1.6], nour: [1.5, 0, -1], yassin: [-1.6, 0, -1.1], salim: [-3, 0, -0.4] }; for (const w of CREW) h.put(w, w, { p: P[w], yaw: 0, at: h.w(t < 5 ? [0, 2, -5] : [4, 3, -40]), talk: (w === 'layla' && t > 1 && t < 3.6) || (w === 'yassin' && t > 4.4 && t < 7.4) || (w === 'nour' && t > 8.2 && t < 11.4) ? 0.7 : 0, ...(w === 'layla' ? (t < 5 ? POSE.reach : POSE.low) : w === 'nour' ? POSE.shy : {}) });
      for (const o of h.boxes) { const q = o.userData, k = ramp(t, 6 + q.i * 0.45, 8.2 + q.i * 0.45), kk = k * k; o.position.set(q.x, lerp(q.y + sin(t + q.i) * 0.6, -13.6, kk), q.z); o.rotation.set((1 - kk) * (0.5 + q.i), q.i, (1 - kk) * 0.4); if (k >= 1) h.once('b' + q.i, () => { h.shake = 0.18; h.audio.play('crash', null, { vol: 0.3, rate: 0.7 }); }); }
    },
    shots: () => [[0, 4.6, [1.7, 1.75, 1.1], [1.2, 1.75, 0.6], [0, 1.6, -5], [0, 2, -5]], [4.6, 8, [-0.9, 1.5, -3.4], [-1.3, 1.5, -3.7], [-0.9, 1.45, -1.2], [-0.9, 1.45, -1.2]], [8, 60, [0.4, 2.2, 5], [0, 7, 14], [0, 2.4, -14], [0, 2.4, -20]]],
  },
  // "No one is left behind": he breathes; then five friends on the cinema's roof, and the lights come back
  together: {
    at: [700, 40, 0],
    build(h) {
      h.set(); h.roof(); h.C.lit.value = 0.46; h.C.wave.value = 0; h.sign = h.add(mesh(new THREE.PlaneGeometry(11, 3), word('سينما النصر', '#ff9a3a', 1024, 280, 210), [0, 3.35, -7.12])); h.sign.material.opacity = 0.05;
      const g = new THREE.LatheGeometry([[0.13, 0], [0.24, -0.06], [0.33, -0.25], [0.38, -0.55], [0.42, -0.78]].map((p) => new THREE.Vector2(...p)), 30, 0.5, PI * 2 - 1.0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + 0.07 * sin(a * 9) * -p.getY(i) * 1.6; p.setX(i, p.getX(i) * k * 0.95); p.setZ(i, p.getZ(i) * k * 0.8); } g.computeVertexNormals(); h.wrap = h.add(mesh(g, new THREE.MeshStandardNodeMaterial({ color: 0x9a4a34, roughness: 0.95, side: THREE.DoubleSide })));
      h.bar = h.add(mesh(paint(new THREE.CylinderGeometry(0.34, 0.3, 0.7, 14), '#5a4a42'), mat('metal'), [-0.2, 0.35, -1.15]));
    },
    act(h, t) {
      const C = h.C, roofT = t >= 5.6, on = ramp(t, 13, 20); C.day.value = 0.1; C.wave.value = on; h.sign.material.opacity = t > 17 ? (sin(t * 40) > -0.4 || t > 18 ? 1 : 0.2) : 0.05; if (t > 17) h.once('sign', () => h.audio.play('ui_click', null, { vol: 0.5 })); h.wrap.visible = roofT; h.bar.visible = roofT;
      if (!roofT) {
        const up = t > 2.6; h.put('adam', 'adam', up ? { p: [0, 0, 0.6], yaw: PI * 0.5, at: h.w([1, 1.1, 0.4]), talk: t > 3.2 && t < 4.6 ? 0.8 : 0, ...POSE.sitg } : { p: [0.6, 0, 0.6], yaw: PI * 0.5, pose: 'down' });
        const P = { layla: [0.95, 0, 0.1], nour: [0.5, 0, -0.55], yassin: [-0.9, 0, 0], salim: [-0.9, 0, 1.3] }; for (const w of CREW) h.put(w, w, { p: P[w], yaw: face(P[w], [0, 0, 0.6]), at: h.w([0, 0.8, 0.6]), talk: w === 'nour' && t > 1 && t < 2.8 ? 1 : 0, ...POSE.kneel }); h.lamp(0, [1.6, 2, 1.8], 0xbff0c8, 10, 9); h.lamp(1, [-2, 2.4, -1.5], 0xffb070, 8, 9); return;
      }
      const s = [['nour', -3.2], ['yassin', -1.9], ['adam', 0.6], ['layla', 1.6], ['salim', 2.7]], joke = t > 8.6 && t < 13.2, seat = [[-3.2, -3.0], [-2.1, -3.0], [0.75, -3.0], [1.75, -3.0], [2.75, -3.0]];
      s.forEach(([w], i) => { const q = [seat[i][0], 0.02, seat[i][1]], talk = (w === 'salim' && t > 6 && t < 9) || (w === 'layla' && t > 10 && t < 12.8) || (w === 'yassin' && t > 13.4 && t < 15.6) ? 0.8 : 0; h.put(w, w, { p: q, yaw: PI + (i < 2 ? -0.25 : 0.2), pose: 'sit', at: h.w(t > 13.4 ? [seat[i][0] * 2, 4, 30] : w === 'salim' ? [0.7, 1.2, -3] : [2.7, 1.2, -3]), talk, set: joke && w !== 'layla' ? laugh(t + i, 1) : w === 'adam' ? { armR: [0.7, 0, 0.35], foreR: [1.7, 0, 0], armL: [0.7, 0, -0.35], foreL: [1.7, 0, 0] } : null }); });
      const A = h.people.map.get("adam")?.B.neck; h.wrap.visible = !!A; if (A) { h.wrap.position.copy(h.g.worldToLocal(A.getWorldPosition(new THREE.Vector3()))).add(new THREE.Vector3(0, 0.03, -0.02)); h.wrap.rotation.y = 0.2; }
      h.often(24, () => h.fx.fire.add({ p: h.w([-0.2 + (random() - 0.5) * 0.3, 0.7, -1.15 + (random() - 0.5) * 0.3]), v: [0, 1.1, 0], life: 0.55, t: 0, s0: 0.3, s1: 0.08, c: [1, 1, 1], a: 0.9 })); h.lamp(0, [-0.2, 1.3, -0.9], 0xffa050, 11 + sin(t * 13) * 1.5, 11); h.lamp(1, [0, 4, 1], 0x88a8e0, 5 + on * 10, 16);
    },
    shots: () => [[0, 5.6, [2.9, 1.5, 2.6], [2.3, 1.3, 2.2], [0.1, 0.6, 0.5], [0.1, 0.7, 0.5]], [5.6, 10, [1.2, 1.5, 0.6], [1.4, 1.45, 0.2], [1.6, 0.95, -3], [1.7, 0.95, -3]], [10, 13.2, [-3.6, 1.6, 0.6], [-3.0, 1.5, 0.3], [0, 0.95, -3], [0.4, 0.95, -3]], [13.2, 60, [0, 2.3, 4.4], [0, 5.4, 12.5], [0, 1.6, -4], [0, 4.4, -14]]],
  },
  // the first morning at the headquarters: the sign, the turret, the old film
  morning: {
    at: [700, 40, 0], len: 15.6,
    build(h) {
      h.set(); h.roof(); h.C.lit.value = 0; h.C.day.value = 0.85; h.a = h.add(mesh(new THREE.PlaneGeometry(6.4, 2.5), word('سينما', '#ff9a3a', 640, 250, 190), [3.0, 3.35, -7.12])); h.b = h.add(mesh(new THREE.PlaneGeometry(5.4, 2.5), word('النـ  ـر', '#ff9a3a', 540, 250, 190), [-3.0, 3.35, -7.12])); h.c = h.add(mesh(new THREE.PlaneGeometry(1.7, 1.9), word('صـ', '#ff9a3a', 200, 220, 190))); for (const o of [h.a, h.b, h.c]) { o.material.blending = THREE.NormalBlending; o.material.color.set('#c8452a'); }
      { const L = [], b = (w, hh, d, x, y, z) => L.push(paint(new THREE.BoxGeometry(w, hh, d).toNonIndexed().translate(x, y, z), '#8a5a34')); for (const x of [-0.26, 0.26]) b(0.06, 3.1, 0.06, x, 1.55, 0); for (let i = 0; i < 8; i++) b(0.52, 0.045, 0.05, 0, 0.35 + i * 0.36, 0); h.ladder = h.add(mesh(mergeGeometries(L), mat('metal'), [-2.9, 0, -6.72])); h.ladder.rotation.x = -0.06; }
      const T = h.T = h.add(new THREE.Group()), I = mat('metal'); T.position.set(-0.3, 0, 2.6); for (const a of [0, 2.1, 4.2]) { const l = mesh(paint(new THREE.CylinderGeometry(0.035, 0.05, 1, 8), '#3a4046'), I, [sin(a) * 0.28, 0.42, cos(a) * 0.28]); l.rotation.set(-cos(a) * 0.55, 0, sin(a) * 0.55); T.add(l); } T.add(h.head = mesh(paint(new THREE.BoxGeometry(0.42, 0.3, 0.55), '#8a6a34'), I, [0, 0.98, 0])); h.gunb = mesh(paint(new THREE.CylinderGeometry(0.045, 0.045, 0.7, 10).rotateX(PI / 2), '#2a2e32'), I, [0, 0.02, -0.55]); h.head.add(h.gunb); h.wing = h.add(mesh(paint(new THREE.BoxGeometry(0.3, 0.02, 0.22), '#8a6a34'), I));
      h.cv = document.createElement('canvas'); h.cv.width = 512; h.cv.height = 240; h.tex = new THREE.CanvasTexture(h.cv); h.tex.colorSpace = THREE.SRGBColorSpace; h.film = h.add(mesh(new THREE.PlaneGeometry(7.6, 3.56), new THREE.MeshBasicNodeMaterial({ map: h.tex, fog: false }), [0, 2.6, 12]));  h.film.rotation.y = PI; h.back = h.add(mesh(new THREE.PlaneGeometry(40, 20), glow('#060507'), [0, 4, 12.1])); h.back.rotation.y = PI;
    },
    act(h, t) {
      const hung = ramp(t, 1.2, 2.6); h.c.position.set(lerp(-3.9, -2.75, hung), lerp(2.0, 3.3, hung), -6.95); h.c.rotation.z = 0.35 * (1 - hung) + (t > 3.4 ? 0.12 * Math.exp(-(t - 3.4) * 2) * sin(t * 14) : 0);
      const dark = t >= 9.4; h.film.visible = h.back.visible = dark; h.C.day.value = dark ? 0 : 0.85; h.T.visible = h.wing.visible = !dark; h.ladder.visible = t < 4.4; const br = t > 7;
      if (br) h.once('snap', () => { h.fx.sparks(h.w([-0.05, 1.05, 2.5]), 26, null, [1, 0.75, 0.35], 6); h.audio.play('impact_metal', null, { vol: 0.6 }); }); const f = sat((t - 7) / 0.6); h.wing.position.set(-0.05 + f * 0.6, br ? lerp(1.15, 0.02, f * f) : 1.15, 2.6); h.wing.rotation.set(br ? f * 5 : 0, 0, br ? f * 2 : 0); h.head.rotation.x = br ? 0.35 * ramp(t, 7, 7.4) : 0;
      if (t < 4.4) { h.put('salim', 'salim', { p: [-2.9, 1.35, -6.4], yaw: 0, ...POSE.hang }); h.put('layla', 'layla', { p: [0.6, 0, -4.6], yaw: 0.6, at: h.w([-2.9, 3, -6.6]), ...POSE.shy }); }
      else if (!dark) { h.put('nour', 'nour', { p: [-1.05, 0, 2.5], yaw: -PI / 2, at: h.w(br ? [0.65, 1.7, 2.5] : [-0.3, 1, 2.6]), pose: br ? 'argue' : 'work', talk: t > 4.8 && t < 6.4 ? 0.9 : 0 }); h.put('salim', 'salim', { p: [0.65, 0, 2.6], yaw: PI / 2, at: h.w([-1, 1.5, 2.5]), talk: t > 7.4 && t < 9.2 ? 0.8 : 0, pose: br ? null : 'work', ...(br ? POSE.guard : {}) }); }
      else { ['salim', 'layla', 'nour', 'yassin'].forEach((w, i) => h.put(w, w, { p: [(i - 1.5) * 1.05, 0, 6.2 + (i % 2) * 0.3], yaw: PI, at: h.w([0, 2.6, 12]) })); h.reel(t); }
      h.lamp(0, dark ? [0, 2.6, 10] : [2, 3.4, t < 4.4 ? -3 : 0.6], dark ? 0xbfd8e8 : 0xffdcb0, dark ? 12 + sin(t * 23) * 2 : 14, 16); h.lamp(1, dark ? [0, 5, 2] : [-4, 4, -2], 0x9fc0ff, dark ? 2 : 6, 14);
    },
    words: [[4.8, 'نور', 'أبعد يدك.', 1.8], [7.4, 'سليم', 'كنتُ أساعد!', 1.8], [11.2, 'ليلى', 'هذا… المعمل B3.', 2.4]],
    shots: () => [[0, 4.4, [1.6, 1.5, 0.4], [1.0, 1.7, -0.6], [-0.6, 2.7, -7], [-1.2, 2.8, -7]], [4.4, 9.4, [-0.2, 1.5, -0.1], [-0.2, 1.45, 0.3], [-0.2, 1.15, 2.6], [-0.2, 1.15, 2.6]], [9.4, 60, [0, 1.9, 1.6], [0, 2.3, 5.2], [0, 2.2, 12], [0, 2.6, 12]]],
  },
};
for (const k of ['burn', 'silence', 'float', 'mirror']) SC['d5_end_mine_' + k] = SC.mine; SC.d5_end_free = SC.free; SC.d5_end_together = SC.together;
const step2 = (v) => (v > 0.7 ? 1 : 0);

export class Acted {
  constructor(gfx, world, fx, audio, D, lead) { Object.assign(this, { gfx, world, fx, audio, D, lead: CREW.includes(lead) ? lead : 'layla' }); this.id = null; }
  has(id) { return !!SC[id] && upOn('acted'); }
  words(id) { return SC[id]?.words || []; }
  len(id) { return SC[id]?.len || 0; }
  // --- helpers the scenes use
  w(p) { return [p[0] + this.o[0], p[1] + this.o[1], p[2] + this.o[2]]; }
  add(o) { this.g.add(o); return o; }
  put(id, who, q) { this.list.push({ v: [0, 0, 0], ...q, id, who, p: this.w(q.p) }); }
  say1(id, k) { const q = this.list.find((x) => x.id === id); if (q) q.talk = k; }
  once(k, f) { if (!this.did.has(k)) { this.did.add(k); f(); } }
  often(n, f) { const q = this.dt * n * mx(0.35, this.gfx.q?.particles ?? 1); for (let i = 0; i < Math.floor(q + random()); i++) f(); }
  every(s, f) { const k = Math.floor(this.t / s); if (k !== this.beat) { this.beat = k; f(); } }
  orb(c, k = 1) { const G = this.add(new THREE.Group()); G.add(mesh(new THREE.IcosahedronGeometry(0.07 * k, 2), glow('#fff2d8', 2.4))); const t = pic(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 1, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, c); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }), s = new THREE.Sprite(new THREE.SpriteNodeMaterial({ map: t, ...addit, fog: false })); s.scale.setScalar(0.5 * k); G.add(s); return G; }
  // the place's own lamps are borrowed for the scene: no lamp is added, so no shader has to be made again
  lamp(i, p, c, I, r) { const P = this.world.pool?.[i]; if (!P) return; this.world.poolT = 1; if (!this.lit) { this.lit = true; this.world.pool.forEach((q) => { if (this.far) q.intensity = 0; }); } P.userData.air = 0.1; P.position.set(...this.w(p)); P.color.set(c); P.intensity = I; P.distance = r; }
  set() { this.far = true; this.C = new City(); this.add(this.C.g); this.hid = [this.world.root, this.world.sky].filter((o) => o?.visible); for (const o of this.hid) o.visible = false; }
  roof() { this.add(roof()); }
  // what a camera in B3 saw: a corridor, a copy that walks past, stops, and looks up
  reel(t) {
    const c = this.cv.getContext('2d'), W = 512, H = 240, k = t - 9.4; c.fillStyle = '#5a666c'; c.fillRect(0, 0, W, H); c.fillStyle = '#39444a'; c.beginPath(); c.moveTo(0, H); c.lineTo(200, 96); c.lineTo(312, 96); c.lineTo(W, H); c.fill(); c.fillStyle = '#7d8a90'; c.beginPath(); c.moveTo(0, 0); c.lineTo(200, 50); c.lineTo(312, 50); c.lineTo(W, 0); c.fill(); c.fillStyle = '#222b30'; c.fillRect(200, 50, 112, 46); c.fillStyle = '#dfe9ec'; for (const y of [4, 24, 38]) c.fillRect(256 - (50 - y), y, (50 - y) * 2, 5 - y * 0.07);
    const x = lerp(120, 262, sat(k / 2.8)), s = lerp(0.8, 1.5, sat(k / 2.8)), up = ramp(k, 3.2, 3.9), st = k < 2.8 ? sin(k * 8) * 9 : 0; c.save(); c.translate(x, 212); c.scale(s, s); c.fillStyle = '#e8ecea'; c.fillRect(-9 - st * 0.4, -44, 7, 44); c.fillRect(2 + st * 0.4, -44, 7, 44); c.beginPath(); c.ellipse(0, -64, 13, 24, 0, 0, 7); c.fill(); c.fillRect(-18, -80, 6, 36); c.fillRect(12, -80, 6, 36); c.beginPath(); c.ellipse(0, -98 - up * 2, 9, 12, 0, 0, 7); c.fill(); if (up > 0.5) { c.fillStyle = '#ff3b2f'; c.fillRect(-4, -101, 8, 2); } c.restore();
    c.fillStyle = '#fff'; c.font = '16px monospace'; c.fillText('B3  CAM 04   02:1' + (4 + Math.floor(k / 3)), 14, 226); if (Math.floor(t * 2) % 2) { c.fillStyle = '#ff4030'; c.beginPath(); c.arc(492, 18, 6, 0, 7); c.fill(); }
    c.globalAlpha = 0.16; for (let i = 0; i < 120; i++) { c.fillStyle = random() > 0.5 ? '#fff' : '#000'; c.fillRect(random() * W, random() * H, 3, 2); } c.fillStyle = '#000'; for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1); c.globalAlpha = 1; if (random() < 0.06) { c.globalAlpha = 0.5; c.fillStyle = '#cfd8dc'; c.fillRect(0, random() * H, W, 14); c.globalAlpha = 1; } this.tex.needsUpdate = true;
  }
  start(id) {
    this.stop(); const s = SC[id]; this.id = id; this.s = s; this.o = s.at; this.g = new THREE.Group(); this.g.position.set(...s.at); this.gfx.scene.add(this.g); this.people = new People(this.gfx); this.did = new Set(); this.shake = 0; this.t = 0; this.beat = -1; this.far = false; this.lit = false; this.cu = null; this.shot = -1;
    if (s.fig) { const F = figure(this.D.enemies.list.find((e) => e.id === s.fig) || { id: s.fig, glow: { guard: '#ff5a1f', bell: '#ffc860', scale: '#7fd8ff', mirror: '#bff0ff' }[s.fig] }, { guard: 2.1, bell: 2.2, scale: 2.3, mirror: 1.9 }[s.fig]), B = F.bones; this.g.add(F.holder); this.fall = { at: (p) => { F.p = p; }, heat: (k) => { F.mesh.userData.u.y = k; }, show: (v) => { F.holder.visible = v; }, look: (y) => { B.head.rotation.y = y; },
      kneel: (k, d) => { const S = F.holder.scale.x; F.holder.position.set(F.p[0], F.p[1] - k * 0.44 * S * (1 - d) + d * 0.2 * S, F.p[2]); F.holder.rotation.set(-d * 1.5, PI, 0, 'YXZ'); for (const q of ['R', 'L']) { B['thigh' + q].rotation.x = k * 0.1 * (1 - d); B['shin' + q].rotation.x = -k * 1.6 * (1 - d * 0.8); B['arm' + q].rotation.set(0.1 + k * 0.25, 0, (q === 'R' ? -1 : 1) * (0.12 + d * 0.5)); B['fore' + q].rotation.x = 0.25; } B.spine.rotation.x = -k * 0.25 * (1 - d); B.head.rotation.x = -k * 0.35 * (1 - d); } }; this.fall.at([0, 0, 0]); this.fall.kneel(0, 0); }
    s.build?.(this);
  }
  // moves everyone and the camera; false: this scene is not acted (the old camera plays)
  update(dt, C) {
    if (!this.has(C.id)) { this.stop(); return false; } if (this.id !== C.id) this.start(C.id);
    this.dt = dt; const t = this.t = C.t; this.list = []; this.s.act(this, t);
    const S = this.s.shots(this), i = S.findIndex((q) => t < q[1]), q = S[i], cut = i !== this.shot; this.shot = i; for (const o of this.list) if (cut) o.fast = true;
    if (q) { const k = ease((t - q[0]) / (min(q[1], q[0] + 8) - q[0])), cam = this.gfx.cam, a = l3(q[2], q[3], k), b = l3(q[4], q[5], k); cam.position.set(...this.w(a)); cam.lookAt(...this.w(b)); if (this.shake > 0.01) { const e = this.shake * 0.08; cam.position.x += (random() - 0.5) * e; cam.position.y += (random() - 0.5) * e; this.shake *= Math.exp(-dt * 2.6); } }
    { const cam = this.gfx.cam, f = q?.[6] || 48; cam.fov = cam.aspect < 1 ? Math.min(82, f * 1.55) : f; cam.updateProjectionMatrix(); } // a film lens, longer than the player's eye
    this.people.update(cut ? 0.3 : dt, this.list); return true; // after the camera: how fine a body is drawn depends on it
  }
  stop() {
    if (!this.id) return; for (const o of this.hid || []) o.visible = true; this.hid = null; this.gfx.updateFov(); this.people.dispose(); this.gfx.scene.remove(this.g); this.g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry !== this.city?.geometry && !o.isSkinnedMesh) o.geometry.dispose(); }); this.id = null; this.C = null; this.fall = null; this.city = null; this.fold = null; this.world.poolT = 0; for (const q of this.world.pool || []) delete q.userData.air;
  }
}
