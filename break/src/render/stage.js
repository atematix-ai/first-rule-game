// Staged scenes over a loaded place, with no match running: the lobby (one friend on the cinema's stage) and the
// prologue (the night in B3). Each has update(dt) and dispose(); the game calls them instead of its own camera.
import * as THREE from 'three/webgpu';
import { People } from './people.js';

const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k);
export class LobbyStage {
  constructor(gfx, sim) {
    this.g = gfx; this.people = new People(gfx); this.sim = sim; this.t = 0; this.spin = 0; this.who = 'layla'; this.gun = 'knock'; this.mods = {}; this.at = [0, 1.1, -30]; this.shift = 0;
    const key = this.key = new THREE.SpotLight(0xffe2bc, 190, 16, 0.5, 0.7, 1.7), rim = this.rim = new THREE.PointLight(0x7fb8ff, 16, 8, 1.8), warm = this.warm = new THREE.PointLight(0xff7a40, 7, 7, 1.8);
    key.position.set(-2.6, 5.8, -25.6); key.target.position.set(0, 1.9, -30); rim.position.set(1.7, 3.3, -31.6); warm.position.set(-2.2, 1.7, -30.6); const fill = new THREE.PointLight(0xfff0e0, 7, 7, 1.6); fill.position.set(1.2, 2.9, -27.4); for (const l of [key, rim, warm, fill]) l.userData.clear = true; gfx.scene.add(key, key.target, rim, warm, fill); // close to the lens: their light would fog the whole picture
    // the round mark on the boards where the actor stands
    const M = new THREE.MeshStandardNodeMaterial({ color: 0xffc65a, roughness: 0.5, emissive: 0xffa030, emissiveIntensity: 0.35 }); this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.66, 48), M); this.ring.rotation.x = -Math.PI / 2; this.ring.position.set(0, 1.112, -30); gfx.scene.add(this.ring);
    const P = sim.players[0]; P.body.p = [0, 1.1, -22]; // the talks of the hall are not started from here
  }
  set(o) { Object.assign(this, o); }
  update(dt) {
    this.t += dt; const cam = this.g.cam, tall = cam.aspect < 1, d = tall ? 5.2 : 3.5, zoom = tall ? -22 : -36, a = Math.sin(this.t * 0.16) * 0.1;
    if (!this.hold) this.spin *= Math.exp(-dt * 0.6);
    cam.position.set(Math.sin(a) * d - 0.35, 2.3 + Math.sin(this.t * 0.23) * 0.04, -30 + Math.cos(a) * d); cam.lookAt(0, tall ? 1.6 : 2.0, -30); this.g.fovKick = zoom; this.g.updateFov();
    this.people.update(dt, [{ id: 'star:' + this.who, who: this.who, p: this.at, yaw: Math.PI + this.spin + 0.22, v: [0, 0, 0], aim: 0, ready: true, gun: this.gun, mods: this.mods, at: [cam.position.x, 2.6, cam.position.z] }]);
  }
  dispose() { this.g.fovKick = 0; this.g.updateFov(); this.people.dispose(); }
}

// The night in B3, half a minute. Five friends round the chip; the engine writes its first rule; they run; Adam
// holds the door. Who closed it is left unseen on purpose: that is Salim's secret until much later.
const Y = -6, D0 = -58.5;
const RUN = [['yassin', 0.0, 2.6], ['nour', 0.55, 3.0], ['layla', 1.1, 2.4], ['salim', 1.8, 2.9]];
export const PROLOGUE = 31;
export class Prologue {
  constructor(gfx, sim, fx, audio, ui) {
    this.g = gfx; this.sim = sim; this.fx = fx; this.audio = audio; this.ui = ui; this.t = 0; this.people = new People(gfx); this.did = new Set(); this.shake = 0;
    const m = new THREE.MeshStandardNodeMaterial({ color: 0x5a5e62, metalness: 0.8, roughness: 0.42 }), s = new THREE.MeshStandardNodeMaterial({ color: 0xff8a1e, roughness: 0.6 });
    this.door = new THREE.Group(); const slab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.2, 0.14), m); slab.position.y = 1.6; slab.castShadow = true; this.door.add(slab);
    for (const y of [0.7, 2.5]) { const b = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 0.17), s); b.position.y = y; this.door.add(b); }
    this.door.position.set(3.2, Y, D0); gfx.scene.add(this.door);
    this.red = new THREE.PointLight(0xff2a1a, 0, 22, 1.5); this.red.position.set(0, Y + 3.2, -66.5); gfx.scene.add(this.red);
    this.white = new THREE.PointLight(0xdff0ff, 10, 14, 1.7); this.white.position.set(0, Y + 3.3, -61.4); gfx.scene.add(this.white);
  }
  once(k, f) { if (!this.did.has(k)) { this.did.add(k); f(); } }
  update(dt) {
    this.t += dt; const t = this.t, cam = this.g.cam, A = this.audio, L = [], say = (at, who, text, d = 3) => { if (t >= at) this.once('s' + at, () => this.ui.say(who, text, d)); }, snd = (at, id, o) => { if (t >= at) this.once(id + at, () => A.play(id, null, o)); };
    // words
    say(1.2, '', 'المعمل B3، تحت المدينة. خمسة أصدقاء تطوّعوا لتجربة.', 4.2); say(5.8, 'نور', 'الشريحة تكسر القاعدة. والمحرّك يكتبها. هكذا قالوا.', 3.6);
    say(10.4, 'الشاشات', 'القاعدة الأولى: ممنوع الوقوف.', 3); say(13.6, 'آدم', 'لا تقفوا!', 2.2); say(17.0, 'آدم', 'لا تقفوا… أنا خلفكم.', 2.6); say(21.4, 'ليلى', 'آدم! افتح!', 2.2); say(25.2, '', 'خرج أربعة. وفي الأعلى، صار لكل حيّ قاعدة.', 4.2);
    snd(0.3, 'm_doum', { vol: 0.5 }); snd(9.8, 'rule_shift', { vol: 1, rate: 0.6 }); snd(10.1, 'rule_warn', { vol: 0.8 }); snd(12.6, 'crash', { vol: 0.8, rate: 0.6 }); snd(16.4, 'creak', { vol: 0.8 }); snd(19.6, 'motor', { vol: 0.9 }); snd(21.0, 'crash', { vol: 1, rate: 0.7 }); snd(21.9, 'swing_hit', { vol: 0.6, rate: 0.5 }); snd(22.8, 'swing_hit', { vol: 0.5, rate: 0.5 }); snd(24.6, 'thunder', { vol: 0.7 });
    if (t > 9.8) this.once('q1', () => { this.shake = 0.7; }); if (t > 12.6) this.once('q2', () => { this.shake = 1; this.fx.sparks([2, Y + 3, -67], 60, null, [1, 0.6, 0.3], 9); }); if (t > 21) this.once('q3', () => { this.shake = 0.6; });
    const alarm = t > 9.8; this.red.intensity = alarm ? 60 + Math.sin(t * 9) * 30 : 0; this.white.intensity = alarm ? (Math.sin(t * 31) > 0.3 ? 5 : 0.6) : 12;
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
