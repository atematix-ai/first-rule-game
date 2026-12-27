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
    if (ev.t === 'flood') this.flood(ev);
    if (ev.t === 'dustblast' && this.fx) { const p = ev.p; for (let i = 0; i < 6; i++) this.fx.puff([p[0] + (Math.random() - 0.5) * 16, p[1] - 4, p[2] + (Math.random() - 0.5) * 16], 4, [0.75, 0.45, 0.2], 3, 3, 4); }
    if (ev.t === 'eshock' && this.fx) this.fx.flashLight(ev.p, 0x8fd8ff, 80, ev.r * 2, 0.3);
    if (ev.t === 'propbreak' && ev.kind === 'sack' && this.fx) { const c = [[0.75, 0.3, 0.12], [0.85, 0.6, 0.15], [0.5, 0.55, 0.2]][ev.id % 3]; this.fx.puff([ev.p[0], ev.p[1] + 0.5, ev.p[2]], 8, c, 1.2, 0.8, 2.5); }
  }
  flood(ev) {
    const g = new THREE.CircleGeometry(ev.r || 28, 64); g.rotateX(-Math.PI / 2);
    const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([0.06, 0.1, 0.12], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.water = new THREE.Mesh(g, mat('water')); this.water.position.set(ev.p[0], -0.75, ev.p[2]); this.water.receiveShadow = true; this.root.add(this.water);
    this.waterT = 0;
  }
  update(dt, t, cam) {
    const sim = this.sim, M = this.M; if (!M) return;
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
    if (this.water) { this.waterT += dt; this.water.position.y = -0.75 + Math.min(1, this.waterT / 3) * 0.8; }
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
