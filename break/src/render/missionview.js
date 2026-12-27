// Visuals for the mission layer: the fire wall chase, lifts, the flooded square, the hold zone,
// weapons waiting on stalls, electric puddles, and the Guard's attacks (waves, flame sweep, clock hands).
// Reads sim.mission state only; never changes it.
import * as THREE from 'three/webgpu';
import { vec3, float, mix, smoothstep, uv, time, length, oneMinus, abs, atan, uniform, step, sin, mx_noise_float, PI } from 'three/tsl';
import { fireMat } from './world.js';
import { mat, glowMat } from './mats.js';

export class MissionView {
  constructor(gfx, sim, world, fx) {
    this.g = gfx; this.sim = sim; this.M = sim.mission; this.world = world; this.fx = fx;
    this.root = new THREE.Group(); gfx.scene.add(this.root);
    // fire wall: two crossed sheets so it reads from any angle
    const fw = this.fw = new THREE.Group();
    const fm = fireMat();
    for (const z of [0, 0.6]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(18, 10), fm); m.position.set(0, 5, z); fw.add(m); }
    fw.visible = false; this.root.add(fw);
    this.fwLight = new THREE.PointLight(0xff6a1a, 0, 30, 1.4); this.root.add(this.fwLight);
    // lifts
    this.elevs = (this.M?.elevs || []).map((E) => {
      const g = new THREE.Group(), w = E.box.hx * 2;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, w), mat('metal')); deck.position.y = -0.15; deck.receiveShadow = true; deck.castShadow = true; g.add(deck);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), mat('rail')); p.position.set(x * w / 2, 0.55, z * w / 2); g.add(p); }
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), glowMat(0x7dff6a, 4)); lamp.position.set(w / 2, 1.15, w / 2); g.add(lamp);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 30, 4), mat('rail')); cable.position.y = 15; g.add(cable);
      if (E.m.cab) { const gm = new THREE.MeshStandardNodeMaterial({ color: 0xbfe4ff, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }); for (const [x, z, ry] of (E.m.walls || ['z-', 'x-', 'x+']).map((sd) => sd[0] === 'x' ? [sd[1] === '+' ? 1 : -1, 0, Math.PI / 2] : [0, sd[1] === '+' ? 1 : -1, 0])) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.6), gm); p.position.set(x * w / 2, 1.3, z * w / 2); p.rotation.y = ry; g.add(p); } const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.15, w), mat('metal')); roof.position.y = 2.65; g.add(roof); }
      if (E.m.cradle) { const ym = new THREE.MeshStandardNodeMaterial({ color: 0xd8a020, roughness: 0.5, metalness: 0.4 }); for (const [x, z, ww, dd, hh] of [[0, -1, w, 0.06, 0.25], [0, 1, w, 0.06, 0.25], [-1, 0, 0.06, w, 1.1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), ym); p.position.set(x * w / 2, hh / 2, z * w / 2); g.add(p); } cable.scale.y = 2; cable.position.y = 30; }
      this.root.add(g); return { E, g, lamp };
    });
    // the hold zone: a ring that fills as the hold progresses
    this.holdFrac = uniform(0);
    const hm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const p = uv().sub(0.5), r = length(p).mul(2), ang = atan(p.y, p.x).div(Math.PI * 2).add(0.5);
    const rim = oneMinus(smoothstep(0.0, 0.05, abs(r.sub(0.95))));
    const done = step(ang, this.holdFrac);
    hm.colorNode = mix(vec3(1, 0.85, 0.3).mul(0.6), vec3(0.4, 1, 0.6).mul(2.5), done);
    hm.opacityNode = rim.add(smoothstep(0.7, 1, sin(r.mul(20).sub(time.mul(3)))).mul(0.15).mul(oneMinus(r)));
    const hg = new THREE.CircleGeometry(1, 64); hg.rotateX(-Math.PI / 2);
    this.holdRing = new THREE.Mesh(hg, hm); this.holdRing.visible = false; this.holdRing.renderOrder = 2; this.root.add(this.holdRing);
    // weapons on stalls: a glowing case and a beam of light so they read from across the street
    this.wpk = new Map();
    // flood water
    this.water = null;
    // boss visuals
    this.waveMeshes = []; this.sweepMesh = null; this.handMeshes = [];
  }
  onEvent(ev) {
    if (ev.t === 'bosscrate') { // a container thrown in an arc: a box that flies from his hands to the target
      const C = ['#b8412e', '#2f6a8a', '#d0a030', '#3f7a4a'][ev.id % 4], g = new THREE.BoxGeometry(2.4, 2.6, 6); const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(C); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      const m = new THREE.Mesh(g, mat('ribbed')); m.castShadow = true; this.root.add(m);
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.6, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5030, transparent: true, opacity: 0.7, depthWrite: false })); ring.position.set(ev.to[0], ev.to[1] + 0.06, ev.to[2]); this.root.add(ring);
      (this.flying ||= []).push({ id: ev.id, m, ring, from: ev.from, to: ev.to, dur: ev.dur, t: 0, spin: Math.random() * 2 - 1 });
    }
    if (ev.t === 'bosscrateland') { const F = (this.flying || []).find((x) => x.id === ev.id); if (F) { this.root.remove(F.m); this.root.remove(F.ring); F.dead = true; } if (this.fx) this.fx.puff([ev.p[0], ev.p[1] + 0.5, ev.p[2]], 10, [0.6, 0.55, 0.5], 2.4, 1.2, 2.5); }
    if (ev.t === 'glassmark') { const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.6, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.8, depthWrite: false })); ring.position.set(ev.p[0], ev.p[1] + 0.05, ev.p[2]); this.root.add(ring); (this.marks ||= []).push({ m: ring, t: ev.dur || 1.3 }); }
    if (ev.t === 'sprinkle') this.sprinkle(ev);
    if (ev.t === 'coolfail') { const L = this.alarm = new THREE.PointLight(0xff2010, 0, 30, 1.2); L.position.set(ev.p[0], ev.p[1] + 3, ev.p[2] + 6); this.root.add(L); this.alarmT = 11; }
    if (ev.t === 'flood') this.flood(ev);
    if (ev.t === 'dustblast' && this.fx) { const p = ev.p; for (let i = 0; i < 6; i++) this.fx.puff([p[0] + (Math.random() - 0.5) * 16, p[1] - 4, p[2] + (Math.random() - 0.5) * 16], 4, [0.75, 0.45, 0.2], 3, 3, 4); }
    if (ev.t === 'eshock' && this.fx) this.fx.flashLight(ev.p, 0x8fd8ff, 80, ev.r * 2, 0.3);
    if (ev.t === 'propbreak' && ev.kind === 'sack' && this.fx) { const c = [[0.75, 0.3, 0.12], [0.85, 0.6, 0.15], [0.5, 0.55, 0.2]][ev.id % 3]; this.fx.puff([ev.p[0], ev.p[1] + 0.5, ev.p[2]], 8, c, 1.2, 0.8, 2.5); }
  }
  flood(ev) {
    const g = new THREE.CircleGeometry(ev.r || 28, 64); g.rotateX(-Math.PI / 2);
    const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([0.06, 0.1, 0.12], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.water = new THREE.Mesh(g, mat('water')); this.water.position.set(ev.p[0], ev.y ?? -0.75, ev.p[2]); this.water.receiveShadow = true; this.root.add(this.water);
    this.waterT = 0; this.waterY0 = ev.y ?? -0.75; this.waterRise = ev.rise || 0;
  }
  // the office sprinklers: streaks of water falling from the ceiling over the whole floor, and red lamps
  sprinkle(ev) {
    const n = 1400, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), w = ev.w || 50, d = ev.d || 40;
    this.drops = []; for (let i = 0; i < n; i++) { const x = ev.p[0] + (Math.random() - 0.5) * w, z = ev.p[2] - Math.random() * d, y = ev.p[1] + Math.random() * 3.2; this.drops.push([x, y, z]); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainL = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xa8d0ff, transparent: true, opacity: 0.45 })); this.rainL.frustumCulled = false; this.root.add(this.rainL); this.rainY = [ev.p[1], ev.y];
    this.red = []; for (const [x, z] of [[-18, -10], [18, -10], [-18, -32], [18, -32]]) { const L = new THREE.PointLight(0xff2010, 0, 22, 1.3); L.position.set(ev.p[0] + x, ev.p[1] + 3, ev.p[2] + z); this.root.add(L); this.red.push(L); }
  }
  update(dt, t, cam) {
    const sim = this.sim, M = this.M; if (!M) return;
    if (this.marks) { for (const k of this.marks) { k.t -= dt; k.m.material.opacity = 0.4 + 0.4 * Math.abs(Math.sin(t * 12)); if (k.t <= 0) this.root.remove(k.m); } this.marks = this.marks.filter((k) => k.t > 0); }
    if (this.rainL) { const a = this.rainL.geometry.attributes.position.array; for (let i = 0; i < this.drops.length; i++) { const q = this.drops[i]; q[1] -= dt * 9; if (q[1] < this.rainY[0]) q[1] += 3.3; a.set([q[0], q[1], q[2], q[0], q[1] - 0.25, q[2]], i * 6); } this.rainL.geometry.attributes.position.needsUpdate = true; for (const L of this.red) L.intensity = 6 + 6 * Math.sin(t * 5); }
    if (this.alarm) { this.alarmT -= dt; this.alarm.intensity = this.alarmT > 0 ? 10 + 8 * Math.sin(t * 8) : 0; if (this.alarmT <= 0) { this.root.remove(this.alarm); this.alarm = null; } }
    if (this.flying) { for (const F of this.flying) { if (F.dead) continue; F.t += dt / F.dur; const k = Math.min(1, F.t), h = 9; F.m.position.set(F.from[0] + (F.to[0] - F.from[0]) * k, F.from[1] + (F.to[1] + 1.3 - F.from[1]) * k + Math.sin(k * Math.PI) * h, F.from[2] + (F.to[2] - F.from[2]) * k); F.m.rotation.set(k * 3 * F.spin, k * 2, 0); F.ring.material.opacity = 0.35 + 0.4 * Math.abs(Math.sin(t * 10)); } this.flying = this.flying.filter((F) => !F.dead); }
    const fx = this.fx;
    // fire wall
    const F = M.fw;
    if (F && F.p && !F.stop) {
      this.fw.visible = true; this.fw.position.set(F.p[0], F.a[1] - 3, F.p[2]); this.fw.rotation.y = Math.atan2(F.dir[0], F.dir[2]);
      this.fwLight.position.set(F.p[0] + F.dir[0] * 2, F.a[1] + 3, F.p[2] + F.dir[2] * 2); this.fwLight.intensity = 60;
      if (fx) for (let i = 0; i < 3; i++) { const s = (Math.random() - 0.5) * 16, px = F.p[0] - F.dir[2] * s, pz = F.p[2] + F.dir[0] * s; fx.add.add({ p: [px, F.a[1] + Math.random() * 3, pz], v: [F.dir[0] * 2, 2 + Math.random() * 3, F.dir[2] * 2], life: 1.2, t: 0, s0: 0.08, s1: 0.02, c: [1, 0.45, 0.1], a: 1.6, drag: 0.4 }); if (i === 0) fx.fire.add({ p: [px, F.a[1] + Math.random(), pz], v: [0, 3, 0], life: 0.7, t: 0, s0: 1.4, s1: 0.5, c: [1, 1, 1], a: 0.9 }); }
    } else { this.fw.visible = false; this.fwLight.intensity = 0; }
    // lifts
    for (const L of this.elevs) { L.g.position.set(L.E.m.p[0], L.E.y, L.E.m.p[2]); L.lamp.visible = !L.E.v || (t * 4 % 1) < 0.5; }
    // hold zone
    const H = M.hold;
    if (H && H.trig) { this.holdRing.visible = true; this.holdRing.position.set(H.trig.p[0], H.trig.p[1] + 0.06, H.trig.p[2]); this.holdRing.scale.setScalar(H.trig.r || 6); this.holdFrac.value = H.p / H.time; }
    else this.holdRing.visible = false;
    // weapons on stalls
    const live = new Set();
    for (const k of sim.pickups) {
      if (k.kind !== 'weapon') continue; live.add(k.id);
      let o = this.wpk.get(k.id);
      if (!o) {
        o = new THREE.Group();
        const caseM = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.35), glowMat(0xffc14a, 1.2)); caseM.position.y = 1.1; o.add(caseM);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 14, 16, 1, true), glowMat(0xffc14a, 0.5)); beam.material.transparent = true; beam.material.opacity = 0.25; beam.material.blending = THREE.AdditiveBlending; beam.material.depthWrite = false; beam.position.y = 7; o.add(beam);
        this.root.add(o); this.wpk.set(k.id, o); o.userData.c = caseM;
      }
      o.position.set(k.p[0], k.p[1], k.p[2]); o.userData.c.rotation.y = t * 1.5; o.userData.c.position.y = 1.1 + Math.sin(t * 3) * 0.08;
    }
    for (const [id, o] of this.wpk) if (!live.has(id)) { this.root.remove(o); this.wpk.delete(id); if (fx) fx.glow([o.position.x, o.position.y + 1, o.position.z], [1, 0.8, 0.3], 2, 0.4); }
    // flood rising
    if (this.water) { this.waterT += dt; this.water.position.y = this.waterY0 + Math.min(1, this.waterT / (this.waterRise ? 6 : 3)) * (this.waterRise || 0.8); }
    // shock zones: arcs over the water
    if (fx) for (const z of sim.zones) if (z.kind === 'shock') for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * z.r; fx.spark.add({ p: [z.p[0] + Math.cos(a) * rr, z.p[1] + 0.15, z.p[2] + Math.sin(a) * rr], v: [(Math.random() - 0.5) * 6, Math.random() * 3, (Math.random() - 0.5) * 6], life: 0.12, t: 0, s0: 0.05, s1: 0.02, stretch: 0.04, c: [0.6, 0.85, 1], a: 3 }); }
    // ambient emitters near the camera (burning stalls)
    if (fx && cam) for (const E of this.world.emitters) { const d2 = (E.p[0] - cam.position.x) ** 2 + (E.p[2] - cam.position.z) ** 2; if (d2 > 50 * 50 || Math.random() > dt * 14) continue; fx.fire.add({ p: [E.p[0] + (Math.random() - 0.5) * E.r * 2, E.p[1], E.p[2] + (Math.random() - 0.5) * E.r], v: [0, 1.6, 0], life: 0.7, t: 0, s0: 0.7, s1: 0.25, c: [1, 1, 1], a: 0.9 }); if (Math.random() < 0.3) fx.add.add({ p: [...E.p], v: [(Math.random() - 0.5), 2.5, (Math.random() - 0.5)], life: 1.6, t: 0, s0: 0.05, s1: 0.02, c: [1, 0.45, 0.1], a: 1.5 }); }
    this.updateBoss(dt, t);
  }
  updateBoss(dt, t) {
    const B = this.M.boss, fx = this.fx;
    // shock waves: flat fire rings
    const W = B && !B.dead ? B.waves : [];
    while (this.waveMeshes.length < W.length) { const g = new THREE.RingGeometry(0.85, 1, 64); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, glowMat(0xff5a1a, 3)); m.material.transparent = true; m.material.blending = THREE.AdditiveBlending; m.material.depthWrite = false; this.root.add(m); this.waveMeshes.push(m); }
    this.waveMeshes.forEach((m, i) => { const w = W[i]; m.visible = !!w; if (w) { m.position.set(w.p[0], w.p[1] + 0.15, w.p[2]); m.scale.setScalar(w.r); } });
    // flame sweep: a jet from his hands, low enough to jump
    if (B && B.sweep && !B.dead) {
      if (!this.sweepMesh) { this.sweepMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fireMat()); this.root.add(this.sweepMesh); }
      const S = B.sweep, e = B.e; this.sweepMesh.visible = true;
      this.sweepMesh.scale.set(S.len, 1.3, 1); this.sweepMesh.position.set(e.body.p[0] + Math.cos(S.a) * S.len / 2, e.body.p[1] + 0.55, e.body.p[2] + Math.sin(S.a) * S.len / 2); this.sweepMesh.rotation.set(0, -S.a, 0);
      if (fx) for (let i = 0; i < 3; i++) { const d = Math.random() * S.len; fx.fire.add({ p: [e.body.p[0] + Math.cos(S.a) * d, e.body.p[1] + 0.5, e.body.p[2] + Math.sin(S.a) * d], v: [Math.cos(S.a) * 6, 0.6, Math.sin(S.a) * 6], life: 0.35, t: 0, s0: 0.6, s1: 0.9, c: [1, 1, 1], a: 0.9 }); }
    } else if (this.sweepMesh) this.sweepMesh.visible = false;
    // the clock hands sweep backwards over the dial
    const Hs = B && !B.dead ? B.hands : null;
    if (Hs) {
      while (this.handMeshes.length < Hs.length) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('metal')); m.castShadow = true; this.root.add(m); const tip = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 0.06), glowMat(0xff3a1a, 3)); this.root.add(tip); m.userData.tip = tip; this.handMeshes.push(m); }
      Hs.forEach((h, i) => {
        const m = this.handMeshes[i], R = B.handR, c = B.centre, y0 = B.top + h.y0, y1 = B.top + h.y1, mid = R / 2 + 0.7;
        m.visible = true; m.scale.set(R - 1.4, y1 - y0, 0.5); m.position.set(c[0] + Math.cos(h.a) * mid, (y0 + y1) / 2, c[2] + Math.sin(h.a) * mid); m.rotation.set(0, -h.a, 0);
        const tp = m.userData.tip; tp.visible = true; tp.scale.set(R - 1.4, 1, 1); tp.position.set(m.position.x, y1 + 0.03, m.position.z); tp.rotation.y = -h.a;
      });
    } else for (const m of this.handMeshes) { m.visible = false; m.userData.tip.visible = false; }
  }
}
