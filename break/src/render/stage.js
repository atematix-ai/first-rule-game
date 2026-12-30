// Staged scenes over a loaded place, with no match running: the lobby (one friend on the cinema's stage) and the
// prologue (the night in B3). Each has update(dt) and dispose(); the game calls them instead of its own camera.
import * as THREE from 'three/webgpu';
import { People } from './people.js';
import { gunModel } from './view.js';
import { mat } from './mats.js';
import { figure } from './actors.js';
import { POSE } from './acted.js';
import { upOn } from './upgrades.js';

const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k);
// Views of the hall: the programme (all four friends), one friend, a weapon on its own, the record (the empty hall).
const VIEW = {
  play: { d: 5.5, y: 2.5, ly: 2.42, x: 0, fov: -34, tall: [5.4, 2.0, 1.12, -24] },
  who: { d: 3.3, y: 2.35, ly: 2.12, x: 0, fov: -37, tall: [5.2, 2.3, 1.6, -22] },
  arms: { d: 3.3, y: 2.35, ly: 2.3, x: 0, fov: -37, tall: [4.4, 2.5, 2.0, -26] },
  rec: { d: 8.2, y: 3.4, ly: 3.5, x: 0, fov: -30, tall: [9.4, 3, 3, -20] },
};
const CREW = ['layla', 'salim', 'nour', 'yassin'], BACK = [[-1.5, -31.4, 0.25], [1.5, -31.4, -0.25], [2.75, -32.1, -0.4]];
export class LobbyStage {
  constructor(gfx, sim) {
    this.g = gfx; this.people = new People(gfx); this.sim = sim; this.t = 0; this.spin = 0; this.who = 'layla'; this.gun = 'knock'; this.mods = {}; this.at = [0, 1.1, -30]; this.view = 'play'; this.looks = {}; this.c = null; this.drop = 0;
    const key = this.key = new THREE.SpotLight(0xffe2bc, 190, 16, 0.5, 0.7, 1.7), rim = this.rim = new THREE.PointLight(0x7fb8ff, 16, 8, 1.8), warm = this.warm = new THREE.PointLight(0xff7a40, 7, 7, 1.8);
    key.position.set(-2.6, 5.8, -25.6); key.target.position.set(0, 1.9, -30); rim.position.set(1.7, 3.3, -31.6); warm.position.set(-2.2, 1.7, -30.6); const fill = new THREE.PointLight(0xfff0e0, 7, 7, 1.6); fill.position.set(1.2, 2.9, -27.4); for (const l of [key, rim, warm, fill]) l.userData.clear = true; gfx.scene.add(key, key.target, rim, warm, fill);
    // the round mark on the boards where the actor stands
    const M = new THREE.MeshStandardNodeMaterial({ color: 0xffc65a, roughness: 0.5, emissive: 0xffa030, emissiveIntensity: 0.35 }); this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.66, 48), M); this.ring.rotation.x = -Math.PI / 2; this.ring.position.set(0, 1.112, -30); gfx.scene.add(this.ring);
    // the film on the screen: the rule of the place you chose, written by hand
    const cv = this.cv = document.createElement('canvas'); cv.width = 1024; cv.height = 476; const T = this.film = new THREE.CanvasTexture(cv); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 4;
    const F = this.frame = new THREE.Mesh(new THREE.PlaneGeometry(13.8, 6.42), new THREE.MeshBasicNodeMaterial({ map: T, fog: false })); F.position.set(0, 4.85, -33.05); gfx.scene.add(F);
    // two beams from the flies, thin cones that fade downward
    const beam = (x, tx, c) => { const g = new THREE.CylinderGeometry(0.1, 1.15, 7.4, 28, 1, true), n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) { const e = (g.attributes.position.getY(i) / 7.4 + 0.5) * 0.085; a[i * 3] = k.r * e; a[i * 3 + 1] = k.g * e; a[i * 3 + 2] = k.b * e; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.translate(0, -3.7, 0);
      const m = new THREE.Mesh(g, new THREE.MeshBasicNodeMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.position.set(x, 8.4, -30.6); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(tx - x, -7.3, 0.6).normalize()); gfx.scene.add(m); return m; };
    this.beams = [beam(-3.2, -0.2, '#ffe0b0'), beam(3.2, 0.2, '#9fd0ff')];
    this.rack = new THREE.Group(); this.rack.position.set(0, 2.3, -30); gfx.scene.add(this.rack);
    const P = sim.players[0]; P.body.p = [0, 1.1, -22]; // the talks of the hall are not started from here
    this.project('ممنوع الوقوف', 'السوق', '#ff5a2e');
  }
  set(o) { Object.assign(this, o); }
  // writes a film frame: the rule large, its place under it
  project(rule, place, col = '#ff5a2e', near = 0) {
    const k = rule + place + col; if (k === this.pk) return; this.pk = k; const c = this.cv.getContext('2d'), W = 1024, H = 476;
    const g = c.createRadialGradient(W / 2, H * 0.55, 30, W / 2, H * 0.55, W * 0.62); g.addColorStop(0, '#6d6250'); g.addColorStop(0.55, '#3b3328'); g.addColorStop(1, '#0e0b09'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.globalAlpha = 0.16; c.fillStyle = col; c.fillRect(0, 0, W, H); c.globalAlpha = 1; let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
    c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle'; let z = 176; const draw = () => { c.font = `700 ${z}px Ruqaa, Rakkas, serif`; }; draw(); while (c.measureText(rule).width > W * (near ? 0.5 : 0.66) && z > 60) { z -= 6; draw(); }
    c.shadowColor = col; c.shadowBlur = 34; c.fillStyle = '#fff3d8'; c.fillText(rule, W / 2, H * 0.5); c.shadowBlur = 0; c.fillText(rule, W / 2, H * 0.5);
    c.font = '400 40px Rakkas, serif'; c.fillStyle = '#e9d3a4'; c.fillText(place, W / 2, H * 0.27);
    // an old print: scratches, dust, sprocket marks in the corners
    c.globalAlpha = 0.22; c.fillStyle = '#fff'; for (let i = 0; i < 16; i++) c.fillRect(r() * W, r() * H * 0.5, 1.2, 30 + r() * H * 0.6); for (let i = 0; i < 160; i++) c.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); c.globalAlpha = 1;
    this.film.needsUpdate = true; this.flick = 1;
  }
  armoury(on) {
    const key = on ? this.gun + JSON.stringify(this.mods) : ''; if (key === this.rk) return; this.rk = key; this.rack.clear(); if (!on) return;
    const G = gunModel(this.gun, this.mods); if (!G) return; const B = new THREE.Box3().setFromObject(G.root), c = B.getCenter(new THREE.Vector3()), n = B.getSize(new THREE.Vector3()), k = 1.25 / Math.max(n.x, n.y, n.z), H = new THREE.Group(); G.root.position.sub(c); H.add(G.root); H.scale.setScalar(k); this.rack.add(H); this.drop = 1;
  }
  update(dt) {
    this.t += dt; const cam = this.g.cam, tall = cam.aspect < 1, V = VIEW[this.view] || VIEW.play, [d, y, ly, fov] = tall ? V.tall : [V.d, V.y, V.ly, V.fov], a = Math.sin(this.t * 0.16) * (this.view === 'play' ? 0.05 : 0.1), arms = this.view === 'arms';
    if (!this.hold) this.spin *= Math.exp(-dt * (arms ? 0.25 : 0.6));
    const c = this.c ||= { d, y, ly, fov }, k = 1 - Math.exp(-dt * 6); for (const [n, v] of [['d', d], ['y', y], ['ly', ly], ['fov', fov]]) c[n] += (v - c[n]) * k;
    cam.position.set(Math.sin(a) * c.d, c.y + Math.sin(this.t * 0.23) * 0.04, -30 + Math.cos(a) * c.d); cam.lookAt(0, c.ly, -30); this.g.fovKick = c.fov; this.g.updateFov();
    this.armoury(arms); this.drop *= Math.exp(-dt * 7); this.rack.rotation.set(-0.12, Math.PI / 2 + this.spin + Math.sin(this.t * 0.5) * 0.35, 0); this.rack.position.y = 2.36 + this.drop * 0.5 + Math.sin(this.t * 0.9) * 0.015;
    this.flick = Math.max(0, (this.flick || 0) - dt * 2.4); const f = 0.86 + Math.sin(this.t * 23) * 0.02 - this.flick * 0.5 * (Math.sin(this.t * 70) > 0 ? 1 : 0.3); this.frame.material.color.setScalar(f * (arms ? 0.5 : this.view === 'who' ? 0.62 : 0.95));
    const low = this.view === 'who' || arms ? 3.55 : this.view === 'rec' ? 4.85 : 4.45; this.frame.position.y += (low - this.frame.position.y) * k; this.key.intensity += ((arms ? 60 : 190) - this.key.intensity) * k;
    this.ring.visible = !arms && this.view !== 'rec'; const L = [], eye = [cam.position.x, 2.6, cam.position.z];
    if (!arms && this.view !== 'rec') {
      const me = String(this.who).split('+')[0]; L.push({ id: 'star:' + this.who, who: this.who, p: this.at, yaw: Math.PI + this.spin + 0.22, v: [0, 0, 0], aim: 0, ready: true, gun: this.gun, mods: this.mods, at: eye });
      if (this.view === 'play') CREW.filter((w) => w !== me).forEach((w, i) => { const [x, z, yw] = BACK[i], X = tall ? x * 0.55 : x; L.push({ id: 'crew:' + w, who: this.looks[w] || w, p: [X, 1.1, z], yaw: Math.PI + yw, v: [0, 0, 0], at: eye }); });
    }
    this.people.update(dt, L);
  }
  dispose() { this.g.fovKick = 0; this.g.updateFov(); this.film.dispose(); this.people.dispose(); }
}

// The night in B3, half a minute. Five friends round the chip; the engine writes its first rule; they run; Adam
// holds the door. Who closed it is left unseen on purpose: that is Salim's secret until much later.
const Y = -6, D0 = -58.5;
const RUN = [['yassin', 0.0, 2.6], ['nour', 0.55, 3.0], ['layla', 1.1, 2.4], ['salim', 1.8, 2.9]];
// Upgrade 43 adds the storyboard's missing panels to the night: it opens on Adam's face; on the way out they creep past two
// copies, jump the lift shaft (Layla pulls Adam up), and a copy gives Adam his own blow back.
const COLD = 3.2, CUT = 12.8, EXTRA = 15.4, F0 = [300, 60, 0];
class Escape {
  constructor(P) {
    this.P = P; const g = this.g = new THREE.Group(); g.position.set(...F0); P.g.scene.add(g); const C = mat('concrete'), I = mat('metal');
    const bx = (m, c, w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d).toNonIndexed(), k = new THREE.Color(c), n = b.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); b.setAttribute('color', new THREE.BufferAttribute(a, 3)); const o = new THREE.Mesh(b, m); o.position.set(x, y, z); g.add(o); return o; };
    // the passage: pipes along the wall, frames every three metres, doors
    bx(C, '#6c7274', 26, 0.4, 5, 0, -0.2, 0); bx(C, '#7c8486', 26, 3.4, 0.3, 0, 1.7, -2.4); bx(C, '#5a6062', 26, 0.3, 5, 0, 3.45, 0); for (const s of [-1, 1]) bx(C, '#3c4244', 0.3, 3.6, 5, s * 13, 1.7, 0); for (const y of [2.5, 2.75, 3.05]) bx(I, y === 2.75 ? '#8a4a2a' : '#59636a', 26, 0.11, 0.11, 0, y, -2.12); for (let x = -12; x <= 12; x += 3) bx(I, '#3a4248', 0.16, 3.4, 0.22, x, 1.7, -2.2); for (const x of [-7.5, 4.5]) { bx(I, '#48545c', 1.1, 2.2, 0.08, x, 1.1, -2.2); bx(I, '#c89030', 0.5, 0.12, 0.1, x, 2.34, -2.2); }
    // the shaft, forty metres along: two sills, the cable, the dark
    for (const s of [-1, 1]) { bx(C, '#6c7274', 5, 0.4, 5, 40 + s * 4.1, -0.2, 0); bx(C, '#4a5052', 0.3, 14, 5, 40 + s * 1.75, -7.4, 0); bx(C, '#565e60', 0.3, 9, 5, 40 + s * 1.75, 7.6, 0); } bx(C, '#474e50', 3.6, 30, 0.3, 40, 0, -2.4); bx(C, '#3c4244', 14, 30, 0.3, 40, 0, 2.7); for (const s of [-1, 1]) { bx(C, '#5a6062', 5, 0.3, 5, 40 + s * 4.1, 3.4, 0); bx(C, '#666e70', 0.3, 4, 5, 40 + s * 6.7, 1.7, 0); } for (const y of [-4, -1, 2, 5]) bx(I, '#3a4248', 3.4, 0.16, 0.2, 40, y, -2.15); bx(I, '#2a2e30', 0.05, 26, 0.05, 40.3, 2, -1); bx(I, '#8a8f94', 0.12, 26, 0.12, 38.6, 0, -2); bx(I, '#8a8f94', 0.12, 26, 0.12, 41.4, 0, -2); bx(C, '#7c8486', 5, 3.4, 0.3, 35.9, 1.7, -2.4); bx(C, '#7c8486', 5, 3.4, 0.3, 44.1, 1.7, -2.4);
    const def = P.sim.D.enemies.list.find((e) => e.id === 'runner'); this.co = [0, 1].map((i) => { const F = figure(def, 0.96); g.add(F.holder); F.holder.position.set(1.4 + i * 1.5, 0, -1.55); return F; });
    this.wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 5, 40).rotateY(Math.PI / 2), new THREE.MeshBasicNodeMaterial({ color: 0xbff0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); g.add(this.wave);
  }
  cold(t) { // Adam, very close, in the turning red light
    const P = this.P, L = [{ id: 'adam', who: 'adam', p: [1.0, Y, -59.5], yaw: Math.PI + 0.05, v: [0, 0, 0], at: [0.6, Y + 1.6, -56], talk: t > 0.35 && t < 1.8 ? 1 : 0, set: { armR: [1.25, 0, -0.95], foreR: [0.7, 0, 0], armL: [1.25, 0, 0.95], foreL: [0.7, 0, 0], spine: [0.12, 0, 0] } }]; if (t > 0.35) P.once('c1', () => { P.ui.say('آدم', 'لا تقفوا!', 1.8); P.audio.play('rule_warn', null, { vol: 0.9 }); P.shake = 1; }); P.red.position.set(1.0 + Math.sin(t * 6) * 1.6, Y + 2.2, -58.6 + Math.cos(t * 6) * 0.7); P.red.intensity = 13; P.white.intensity = 0.3;
    P.lens(34); P.g.cam.position.set(0.72 - t * 0.03, Y + 1.66, -58.35 - t * 0.06); P.g.cam.lookAt(1.0, Y + 1.6, -59.5); P.ui.black(t > COLD - 0.35); return L;
  }
  run(u, dt) {
    this.P.dry = u < EXTRA - 0.1; const P = this.P, fx = P.fx, A = P.audio, L = [], w = (x, y, z) => [F0[0] + x, F0[1] + y, F0[2] + z], put = (id, x, y, z, yaw, o = {}) => L.push({ id: 'e' + id, who: id, p: w(x, y, z), yaw, v: [0, 0, 0], ...o }), cam = P.g.cam, look = (a, b, f) => { P.lens(f); cam.position.set(...w(...a)); cam.lookAt(...w(...b)); }, R = -Math.PI / 2;
    const cut = u < 5.4 ? 0 : u < 10.2 ? 1 : 2; if (cut !== this.cut) { this.cut = cut; this.snap = true; }
    this.wave.visible = false; this.co.forEach((F, i) => { F.holder.visible = cut !== 1; F.holder.rotation.y = 0; F.bones.head.rotation.set(0, 0, 0); void i; });
    if (cut === 0) { // creeping behind two copies that have their backs turned
      const x0 = -5.6 + u * 1.25; ['yassin', 'nour', 'layla', 'salim'].forEach((id, i) => put(id, x0 - i * 1.15 + 1.2, 0, 0.3 + (i % 2) * 0.35, R, { v: [1.25, 0, 0], crouch: 0.62, at: w(2, 1.6, -1.5) }));
      if (u > 3) this.co[0].bones.head.rotation.y = 0.7 * Math.min(1, (u - 3) * 2); // one of them hears something
      P.red.position.set(...w(-3, 2.9, 0.6)); P.red.intensity = 7; P.white.position.set(...w(2.2, 2.9, -0.2)); P.white.intensity = 7; for (const s of [0.6, 1.9, 3.4, 4.7]) if (u > s) P.once('drip' + s, () => A.play('ui_click', null, { vol: 0.25, rate: 0.5 }));
      if (u > 0.8) P.once('e1', () => P.ui.say('ليلى', '(همسًا) لا صوت.', 2)); look([-2.2 + u * 0.8, 1.15, 4.4], [-1.4 + u * 0.8, 0.95, -0.6], 44);
    } else if (cut === 1) { // the lift shaft
      const v = u - 5.4, jp = Math.min(1, Math.max(0, (v - 0.3) / 0.8)), ja = Math.min(1, Math.max(0, (v - 1.5) / 0.7)), up = ease(Math.min(1, Math.max(0, (v - 3.0) / 1.2)));
      put('yassin', lerp(37.9, 42.5, jp) , Math.sin(jp * Math.PI) * 0.8, 0.5, jp < 1 ? R : R + 2.4, { fast: true, air: jp > 0 && jp < 1 ? 1 : 0, at: w(41.6, 0, 0) });
      const y = ja < 1 ? Math.sin(ja * Math.PI * 0.75) * 0.7 - ja * 1.9 : lerp(-2.0, 0, up); put('adam', ja < 1 ? lerp(37.6, 41.45, ja) : lerp(41.45, 42.3, up * up), y, -0.2, R, { fast: true, air: ja > 0 && ja < 1 ? 1 : 0, ...(ja >= 1 && up < 0.9 ? POSE.hang : {}) });
      put('layla', 42.25, 0, -0.35, -R, { at: w(41.4, 0, -0.2), ...POSE.kneel, set: { ...POSE.kneel.set, armR: [0.75, 0, 0], armL: [0.75, 0, 0], foreR: [0.1, 0, 0], foreL: [0.1, 0, 0], spine: [0.55 - up * 0.4, 0, 0] } }); put('salim', 43.4, 0, 0.6, -R, { at: w(41.4, 0, 0) }); put('nour', 44, 0, -0.5, -R, { at: w(41.4, 0, 0) });
      if (ja >= 1) P.once('hang', () => { P.shake = 0.6; A.play('impact_metal', null, { vol: 0.8 }); A.play('creak', null, { vol: 0.8 }); fx.puff(w(41.6, -0.3, -0.2), 5, [0.4, 0.4, 0.4], 0.5, -0.6, 1.4); P.ui.say('ليلى', 'أمسكتك!', 2); });
      P.white.position.set(...w(40.6, 3.0, 1.0)); P.white.intensity = 12; P.red.position.set(...w(39.6, -3.4, 1)); P.red.intensity = 9; look([38.75, -1.05 + v * 0.1, 1.95], [41.5, -0.15, -0.3], 64);
    } else { // his own blow comes back
      const v = u - 10.2, hit = 1.05, b = v - hit, back = ease(Math.min(1, Math.max(0, b / 0.38))), sw = v < hit - 0.22 ? -0.5 : Math.min(1, (v - hit + 0.22) / 0.22), F = this.co[0]; F.holder.position.set(1.4, 0, -0.3); F.holder.rotation.y = -R * Math.min(1, v * 2.4) ; this.co[1].holder.position.set(4.2, 0, -1.55);
      put('adam', lerp(Math.min(0.55, -0.5 + v * 1.1), -3.3, back), Math.sin(back * Math.PI) * 0.35 - (b > 0.7 ? 0.05 : 0), -0.3, R, { fast: true, hit: b > 0 ? Math.max(0, 1 - b) : 0, ...(b > 0.6 ? POSE.sitg : b > 0 ? POSE.guard : { set: { armR: [1.2 + sw * 0.35, 0, -0.5 * (1 - sw)], foreR: [1.5 - sw * 1.4, 0, 0], armL: [0.7, 0, 0.2], foreL: [1.6, 0, 0], spine: [0.1, -0.35 * sw, 0] } }), at: w(1.4, 1.6, -0.3) });
      if (b > 0) { P.once('glass', () => { P.shake = 1; A.play('shatter', null, { vol: 0.9, rate: 1.4 }); A.play('swing_hit', null, { vol: 0.9, rate: 0.6 }); fx.sparks(w(1.1, 1.4, -0.3), 40, [-1, 0.2, 0], [0.7, 0.95, 1], 9); fx.flashLight(w(0.8, 1.5, 0), 0xbff0ff, 30, 9, 0.3); }); const k = b / 0.6; this.wave.visible = k < 1; this.wave.position.set(1.1 - k * 4, 1.3, -0.3); this.wave.scale.setScalar(0.2 + k * 1.5); this.wave.material.opacity = 1 - k; F.bones.head.rotation.x = 0.0; F.bones.head.rotation.z = 0.3 * Math.min(1, b * 2); }
      if (b > 1.2) P.once('e3', () => P.ui.say('آدم', 'ضربتُه أنا… فكيف أُصبتُ أنا؟', 2.6)); if (b > 1.4) put('salim', -2.5, 0, 0.35, 0.9, { at: w(-3.3, 0.8, -0.3), ...POSE.reach });
      P.white.position.set(...w(0.4, 2.9, 0.8)); P.white.intensity = 10; P.red.position.set(...w(-3.6, 2.8, 0.8)); P.red.intensity = 8; const sh = ease(Math.min(1, Math.max(0, (b - 0.05) / 0.5))); look([lerp(0.4, -1.4, sh), 1.45, lerp(3.4, 3.0, sh)], [lerp(0.8, -2.9, sh), lerp(1.25, 0.75, sh), -0.3], 44);
    }
    P.ui.black(u < 0.2 || (u > 5.3 && u < 5.5) || u > EXTRA - 0.25); const d = this.snap ? 0.3 : dt; this.snap = false; P.people.update(d, L); P.jolt(dt);
  }
}
export const PROLOGUE = 31;
export class Prologue {
  constructor(gfx, sim, fx, audio, ui) {
    this.g = gfx; this.sim = sim; this.fx = fx; this.audio = audio; this.ui = ui; this.t = 0; this.people = new People(gfx); this.did = new Set(); this.shake = 0;
    const m = new THREE.MeshStandardNodeMaterial({ color: 0x5a5e62, metalness: 0.8, roughness: 0.42 }), s = new THREE.MeshStandardNodeMaterial({ color: 0xff8a1e, roughness: 0.6 });
    this.door = new THREE.Group(); const slab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.2, 0.14), m); slab.position.y = 1.6; slab.castShadow = true; this.door.add(slab);
    for (const y of [0.7, 2.5]) { const b = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 0.17), s); b.position.y = y; this.door.add(b); }
    this.door.position.set(3.2, Y, D0); gfx.scene.add(this.door);
    this.red = new THREE.PointLight(0xff2a1a, 0, 22, 1.5); this.red.position.set(0, Y + 3.2, -66.5); gfx.scene.add(this.red);
    this.white = new THREE.PointLight(0xdff0ff, 10, 14, 1.7); this.white.position.set(0, Y + 3.3, -61.4); gfx.scene.add(this.white); this.T = 0; this.esc = upOn('acted') ? new Escape(this) : null;
  }
  lens(f) { const c = this.g.cam; if (!f) { this.g.updateFov(); return; } c.fov = c.aspect < 1 ? Math.min(84, f * 1.5) : f; c.updateProjectionMatrix(); }
  jolt(dt) { if (this.shake > 0.01) { const s = this.shake * 0.08, c = this.g.cam; c.position.x += (Math.random() - 0.5) * s; c.position.y += (Math.random() - 0.5) * s; this.shake *= Math.exp(-dt * 2.2); } }
  once(k, f) { if (!this.did.has(k)) { this.did.add(k); f(); } }
  update(dt) {
    this.T += dt; const E = this.esc, T = this.T; if (E) { if (T < COLD) { this.people.update(dt, E.cold(T)); this.jolt(dt); return; } if (T >= COLD + CUT && T < COLD + CUT + EXTRA) { E.run(T - COLD - CUT, dt); return; } if (E.cut !== undefined || T < COLD + CUT) { this.lens(0); this.red.position.set(0, Y + 3.2, -66.5); this.white.position.set(0, Y + 3.3, -61.4); } }
    this.t = !E ? T : T < COLD + CUT ? T - COLD : T - COLD - EXTRA; const t = this.t, cam = this.g.cam, A = this.audio, L = [], say = (at, who, text, d = 3) => { if (t >= at) this.once('s' + at, () => this.ui.say(who, text, d)); }, snd = (at, id, o) => { if (t >= at) this.once(id + at, () => A.play(id, null, o)); };
    // words
    say(1.2, '', (this.esc ? 'قبل ساعة. ' : '') + 'المعمل B3، تحت المدينة. خمسة أصدقاء تطوّعوا لتجربة.', 4.2); say(5.8, 'نور', 'الشريحة تكسر القاعدة. والمحرّك يكتبها. هكذا قالوا.', 3.6);
    say(10.4, 'الشاشات', 'القاعدة الأولى: ممنوع الوقوف.', 3); say(13.6, 'آدم', 'لا تقفوا!', 2.2); say(17.0, 'آدم', 'لا تقفوا… أنا خلفكم.', 2.6); say(21.4, 'ليلى', 'آدم! افتح!', 2.2); say(25.2, '', 'خرج أربعة. وفي الأعلى، صار لكل حيّ قاعدة.', 4.2);
    snd(0.3, 'm_doum', { vol: 0.5 }); snd(9.8, 'rule_shift', { vol: 1, rate: 0.6 }); snd(10.1, 'rule_warn', { vol: 0.8 }); snd(12.6, 'crash', { vol: 0.8, rate: 0.6 }); snd(16.4, 'creak', { vol: 0.8 }); snd(19.6, 'motor', { vol: 0.9 }); snd(21.0, 'crash', { vol: 1, rate: 0.7 }); snd(21.9, 'swing_hit', { vol: 0.6, rate: 0.5 }); snd(22.8, 'swing_hit', { vol: 0.5, rate: 0.5 }); snd(24.6, 'thunder', { vol: 0.7 });
    if (t > 9.8) this.once('q1', () => { this.shake = 0.7; }); if (t > 12.6) this.once('q2', () => { this.shake = 1; this.fx.sparks([2, Y + 3, -67], 60, null, [1, 0.6, 0.3], 9); }); if (t > 21) this.once('q3', () => { this.shake = 0.6; });
    const alarm = t > 9.8; this.red.intensity = alarm ? 60 + Math.sin(t * 9) * 30 : 0; this.white.intensity = alarm ? (Math.sin(t * 31) > 0.3 ? 5 : 0.6) : 7;
    this.door.position.x = t < 19.6 ? 3.2 : 3.2 - 3.2 * ease(Math.min(1, (t - 19.6) / 1.4));
    // people
    const five = ['layla', 'salim', 'nour', 'yassin', 'adam'];
    if (t < 12.8) five.forEach((w, i) => { const a = -0.9 + i * 0.45, r = 2.75, x = Math.sin(a) * r, z = -64 + Math.cos(a) * r; L.push({ id: w, who: w, p: [x, Y, z], yaw: alarm ? 0 : Math.atan2(x, z + 64), pose: w === 'nour' && !alarm ? 'talk' : null, talk: w === 'nour' && t > 5.8 && t < 9.4 ? 1 : 0, at: alarm ? [0, Y + 3, -70] : [0, Y + 1.5, -64] }); });
    else if (t > 24.4) RUN.forEach(([w, , side], i) => { const z = -50.5 + (t - 24.6 + i * 0.32) * 4.6, x = (i - 1.5) * 1.15; if (z < -34) L.push({ id: w, who: w, p: [x, Y + Math.min(6, Math.max(0, (z + 52) / 2)), z], yaw: Math.PI, v: [0, 0, 4.6] }); void side; });
    else {
      for (const [w, d0, side] of RUN) {
        const s = (t - 13 - d0) * 5.6, x0 = side * (w === 'nour' || w === 'yassin' ? -1 : 1); if (t > 24.4) continue; let z = -63 + Math.max(0, s), k = Math.min(1, Math.max(0, (z + 63) / 4)), x = lerp(x0, x0 * 0.28, ease(k)), v = s > 0 ? 5.6 : 0;
        const stop = w === 'layla' ? -56.4 : w === 'salim' ? -55.4 : -51; if (z > stop) { z = stop; v = 0; if (stop === -51) continue; }
        const back = v === 0 && s > 0; L.push({ id: w, who: w, p: [x + (back ? (w === 'layla' ? 0.2 : 1.5) : 0), Y, z], yaw: back ? 0 : Math.PI, v: [0, 0, v], at: back ? [0, Y + 1.5, -60] : null, talk: w === 'layla' && t > 21.4 && t < 23.4 ? 1 : 0, pose: w === 'layla' && t > 21.2 ? 'argue' : null });
      }
      const ak = ease(Math.min(1, Math.max(0, (t - 14.2) / 1.5))); L.push({ id: 'adam', who: 'adam', p: [lerp(1.2, 1.0, ak), Y, lerp(-63, -59.5, ak)], yaw: t < 16.2 ? Math.PI : Math.PI + 0.35, v: ak > 0 && ak < 1 ? [0, 0, 3] : [0, 0, 0], aim: t > 16.2 && t < 20.8 ? 0.1 : null, at: [0, Y + 1.5, -50] });
    }
    this.people.update(dt, L);
    // camera: four shots
    const S = (a, b, p0, p1, l0, l1) => { if (t < a || t >= b) return; const k = ease((t - a) / (b - a)); cam.position.set(...p0.map((v, i) => lerp(v, p1[i], k))); cam.lookAt(...l0.map((v, i) => lerp(v, l1[i], k))); };
    S(0, 9.8, [-5.4, Y + 2.5, -59.6], [-3.4, Y + 1.8, -59.4], [0, Y + 1.5, -63.4], [0.4, Y + 1.4, -62.4]);
    S(9.8, 13, [0.5, Y + 1.2, -59.3], [0.2, Y + 1.5, -58.9], [0, Y + 1.9, -66], [0, Y + 1.7, -66]);
    S(13, 16.2, [2.6, Y + 0.7, -53.4], [2.2, Y + 1.0, -53.0], [0, Y + 1.3, -60], [0, Y + 1.4, -60]);
    S(16.2, 21.05, [-1.9, Y + 1.75, -62.6], [-1.3, Y + 1.7, -62.0], [0.7, Y + 1.5, -57], [0.6, Y + 1.5, -57]);
    S(21.05, 24.4, [-2.4, Y + 1.7, -53.6], [-1.9, Y + 1.6, -54.4], [0.2, Y + 1.4, -58], [0.2, Y + 1.3, -58.5]);
    S(24.4, 60, [0, Y + 1.5, -52], [0, 2.6, -37], [0, 2, -40], [0, 5.5, -13]);
    if (this.shake > 0.01) { const s = this.shake * 0.08; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; this.shake *= Math.exp(-dt * 2.2); }
    if (t > 9.8 && t < 21 && Math.random() < dt * 3) this.fx.sparks([(Math.random() - 0.5) * 9, Y + 3.4, -60 - Math.random() * 7], 12, null, [1, 0.7, 0.4], 5);
    this.ui.black(t < 0.7 || (t > 24.1 && t < 24.7) || t > PROLOGUE - 1.4); if (t > 28.6) this.once('title', () => this.ui.title());
    if (t > PROLOGUE) this.once('end', () => this.ui.done());
  }
  dispose() { this.people.dispose(); }
}
