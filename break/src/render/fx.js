// Effects: pooled particles (sparks, embers, smoke, fire, glow), tracers, wall marks (decals),
// porcelain shards with physics, muzzle flashes, explosions, light flashes, power zones, pickups.
// Everything is instanced: a handful of draw calls no matter how much is on screen.
import * as THREE from 'three/webgpu';
import { attribute, uv, vec2, vec3, vec4, float, length, smoothstep, mix, mx_noise_float, oneMinus, color, uniform, time, sin, atan, positionLocal, abs, fract, step, max, clamp, instanceIndex } from 'three/tsl';
import { softFade, U_PART, mrtNoop } from './airfx.js';

const XAX = new THREE.Vector3(1, 0, 0);
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// ---- billboard particle pool. shape: 'soft' | 'spark' | 'smoke' | 'fire' | 'ring'
class Pool {
  constructor(scene, n, shape, blending) {
    this.n = n; this.list = []; this.free = [];
    const geo = new THREE.PlaneGeometry(1, 1);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.col.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('pcol', this.col);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending, fog: shape === 'smoke', side: THREE.DoubleSide });
    const c = attribute('pcol', 'vec4'), p = uv().sub(0.5), r = length(p).mul(2);
    let a;
    if (shape === 'spark') a = oneMinus(smoothstep(0.2, 1, length(vec2(p.x.mul(1.0), p.y.mul(6))))).mul(c.w);
    else if (shape === 'smoke') { const nz = mx_noise_float(vec3(p.mul(3.2), c.w.mul(0.0).add(fract(c.x.mul(13.1))).mul(10))).mul(0.5).add(0.5); a = oneMinus(smoothstep(0.3, 1, r)).mul(nz.mul(0.8).add(0.3)).mul(c.w); }
    else if (shape === 'fire') { const nz = mx_noise_float(vec3(p.x.mul(4), p.y.mul(3).sub(time.mul(5)), fract(c.x.mul(7.7)).mul(9))).mul(0.5).add(0.5); a = oneMinus(smoothstep(0.1, 1, r.add(p.y.mul(0.6)))).mul(nz).mul(c.w).mul(1.6); }
    else if (shape === 'ring') a = oneMinus(smoothstep(0, 0.1, abs(r.sub(0.85)))).mul(c.w);
    else a = oneMinus(smoothstep(0, 1, r)).pow(1.6).mul(c.w);
    m.mrtNode = mrtNoop(); // upgrade 8 on: no square stamps in the AO / SSR / TAA buffers (off: exactly as before)
    m.colorNode = c.xyz; m.opacityNode = shape === 'smoke' || shape === 'fire' ? a.mul(mix(float(1), softFade(0.5), U_PART)) : a; // upgrade 8: soft where it meets a surface
    if (shape === 'fire') m.colorNode = mix(vec3(1, 0.25, 0.04), vec3(1, 0.85, 0.5), a.mul(0.8)).mul(3);
    this.mesh = new THREE.InstancedMesh(geo, m, n); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = shape === 'smoke' ? 2 : 3;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.mesh);
  }
  add(o) { if (this.list.length >= this.n) this.list.shift(); this.list.push(o); return o; }
  update(dt, cam) {
    const L = this.list, keep = []; let i = 0;
    const camQ = cam.quaternion, cp = cam.position;
    for (const o of L) {
      o.t += dt; if (o.t >= o.life) continue;
      const k = o.t / o.life;
      o.v[1] -= (o.g || 0) * dt; const dr = o.drag ? Math.max(0, 1 - o.drag * dt) : 1; o.v[0] *= dr; o.v[1] *= dr; o.v[2] *= dr;
      o.p[0] += o.v[0] * dt; o.p[1] += o.v[1] * dt; o.p[2] += o.v[2] * dt;
      if (o.floor != null && o.p[1] < o.floor) { o.p[1] = o.floor; o.v[1] *= -0.35; o.v[0] *= 0.6; o.v[2] *= 0.6; }
      const size = o.s0 + (o.s1 - o.s0) * k;
      if (o.stretch) { // velocity-aligned streak
        V.set(o.v[0], o.v[1], o.v[2]); const sp = V.length() || 1; V.multiplyScalar(1 / sp);
        V2.set(o.p[0] - cp.x, o.p[1] - cp.y, o.p[2] - cp.z).normalize();
        const side = new THREE.Vector3().crossVectors(V, V2).normalize();
        const n = new THREE.Vector3().crossVectors(side, V);
        const len = Math.max(size, sp * o.stretch);
        M.makeBasis(side.multiplyScalar(size), V.multiplyScalar(len), n); M.setPosition(o.p[0], o.p[1], o.p[2]);
      } else { S.set(size, size, size); if (o.flat) Q.setFromAxisAngle(XAX, -Math.PI / 2); else Q.copy(camQ); if (o.rot) Q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), o.rot + o.t * (o.spin || 0))); M.compose(V.set(o.p[0], o.p[1], o.p[2]), Q, S); }
      this.mesh.setMatrixAt(i, M);
      const fade = o.fadeIn ? Math.min(1, k / o.fadeIn) * (1 - k) : (1 - k) ** (o.fpow || 1);
      const c = o.c; this.col.setXYZW(i, c[0] * (o.cfade ? 1 - k * 0.7 : 1), c[1] * (o.cfade ? (1 - k) ** 2 : 1), c[2] * (o.cfade ? (1 - k) ** 3 : 1), o.a * fade);
      keep.push(o); i++;
    }
    this.list = keep; this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true; this.col.needsUpdate = true;
  }
}

// ---- porcelain shards with simple physics (bounce on floor, then sink)
class Shards {
  constructor(scene, sim, n = 700) {
    this.sim = sim; this.n = n; this.list = [];
    const g = new THREE.IcosahedronGeometry(0.06, 0).scale(1, 0.45, 1.6);
    const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.25, clearcoat: 1, color: 0xe9e5de });
    this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.castShadow = true; this.mesh.count = 0; this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  burst(p, v, n, spread = 1, scale = 1, glowy = false) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.n) this.list.shift();
      const a = Math.random() * 6.283, s = Math.random() * 4 * spread, up = 2 + Math.random() * 5 * spread;
      const pp = [p[0] + (Math.random() - 0.5) * 0.4 * scale, p[1] + Math.random() * 1.6 * scale, p[2] + (Math.random() - 0.5) * 0.4 * scale];
      const fl = this.sim.world.floorAt(pp[0], pp[2], 0.05, pp[1] + 0.5) ?? (p[1] - 0.2);
      this.list.push({ p: pp, v: [v[0] * (0.4 + Math.random() * 0.8) + Math.cos(a) * s, v[1] * 0.5 + up, v[2] * (0.4 + Math.random() * 0.8) + Math.sin(a) * s], r: [Math.random() * 6, Math.random() * 6, 0], w: [(Math.random() - 0.5) * 25, (Math.random() - 0.5) * 25], t: 0, s: (0.6 + Math.random() * 1.4) * scale, fl });
    }
  }
  update(dt) {
    let i = 0; const keep = [];
    for (const o of this.list) {
      o.t += dt; if (o.t > 6) continue;
      if (o.t < 5) {
        o.v[1] -= 20 * dt; o.p[0] += o.v[0] * dt; o.p[1] += o.v[1] * dt; o.p[2] += o.v[2] * dt;
        if (o.p[1] < o.fl + 0.02) { o.p[1] = o.fl + 0.02; o.v[1] *= -0.3; o.v[0] *= 0.55; o.v[2] *= 0.55; o.w[0] *= 0.5; o.w[1] *= 0.5; }
        o.r[0] += o.w[0] * dt; o.r[1] += o.w[1] * dt;
      } else o.p[1] -= dt * 0.1; // sink
      Q.setFromEuler(new THREE.Euler(o.r[0], o.r[1], 0)); S.setScalar(o.s * (o.t > 5 ? 6 - o.t : 1)); M.compose(V.set(...o.p), Q, S);
      this.mesh.setMatrixAt(i++, M); keep.push(o);
    }
    this.list = keep; this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---- wall marks: dark scorched holes aligned to the surface
class Decals {
  constructor(scene, n = 260) {
    this.n = n; this.i = 0; this.count = 0;
    const g = new THREE.PlaneGeometry(1, 1);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('pcol', this.col);
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.9 });
    const c = attribute('pcol', 'vec4'), p = uv().sub(0.5), r = length(p).mul(2);
    const nz = mx_noise_float(vec3(p.mul(8), c.x.mul(50))).mul(0.5).add(0.5);
    const hole = oneMinus(smoothstep(0.2, 0.35, r)), scorch = oneMinus(smoothstep(0.2, 1, r.add(nz.mul(0.4))));
    m.colorNode = mix(vec3(0.03, 0.025, 0.02), vec3(0, 0, 0), hole);
    m.opacityNode = max(hole, scorch.mul(0.65)).mul(c.w);
    m.emissiveNode = vec3(1, 0.4, 0.1).mul(hole.mul(c.y).mul(4));
    this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; scene.add(this.mesh);
    this.heat = new Float32Array(n);
  }
  add(p, n, size) {
    const i = this.i; this.i = (this.i + 1) % this.n; this.count = Math.min(this.n, this.count + 1);
    V.set(n[0], n[1], n[2]); Q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), V); Q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.random() * 6.28));
    M.compose(V2.set(p[0] + n[0] * 0.01, p[1] + n[1] * 0.01, p[2] + n[2] * 0.01), Q, S.setScalar(size)); this.mesh.setMatrixAt(i, M);
    this.col.setXYZW(i, Math.random(), 1, 0, 1); this.heat[i] = 1;
    this.mesh.count = this.count; this.mesh.instanceMatrix.needsUpdate = true; this.col.needsUpdate = true;
  }
  update(dt) { let ch = false; for (let i = 0; i < this.count; i++) if (this.heat[i] > 0) { this.heat[i] = Math.max(0, this.heat[i] - dt * 1.5); this.col.setY(i, this.heat[i]); ch = true; } if (ch) this.col.needsUpdate = true; }
}

export class FX {
  constructor(gfx, sim, actors) {
    this.g = gfx; this.sim = sim; this.actors = actors; const sc = gfx.scene;
    const q = gfx.q.particles;
    this.add = new Pool(sc, Math.round(1400 * q + 200), 'soft', THREE.AdditiveBlending);
    this.spark = new Pool(sc, Math.round(900 * q + 100), 'spark', THREE.AdditiveBlending);
    this.smoke = new Pool(sc, Math.round(300 * q + 60), 'smoke', THREE.NormalBlending);
    this.fire = new Pool(sc, Math.round(500 * q + 80), 'fire', THREE.AdditiveBlending);
    this.ring = new Pool(sc, 40, 'ring', THREE.AdditiveBlending);
    this.shards = new Shards(sc, sim); this.decals = new Decals(sc);
    // light pool for flashes
    this.lights = []; for (let i = 0; i < Math.min(6, gfx.q.maxLights); i++) { const L = new THREE.PointLight(0xffaa55, 0, 10, 2); sc.add(L); this.lights.push({ L, t: 0, life: 0, i0: 0 }); }
    this.zones = new Map(); this.pick = new Map();
    this.buildPickups(sc);
  }
  flashLight(p, col, intensity, range, life = 0.08) {
    const s = this.lights.reduce((a, b) => (a.t / (a.life || 1) > b.t / (b.life || 1) ? a : b));
    s.L.position.set(p[0], p[1], p[2]); s.L.color.set(col); s.L.distance = range; s.i0 = intensity; s.L.intensity = intensity; s.t = 0; s.life = life; s.on = true;
  }
  sparks(p, n, dir, col = [1, 0.7, 0.3], speed = 9) {
    for (let i = 0; i < n; i++) {
      const v = [(Math.random() - 0.5) * speed + (dir ? dir[0] * speed * 0.8 : 0), Math.random() * speed * 0.7 + (dir ? dir[1] * speed * 0.8 : 1), (Math.random() - 0.5) * speed + (dir ? dir[2] * speed * 0.8 : 0)];
      this.spark.add({ p: [...p], v, g: 18, life: 0.25 + Math.random() * 0.35, t: 0, s0: 0.025, s1: 0.01, stretch: 0.03, c: col, a: 1.6, drag: 1.5 });
    }
  }
  puff(p, n, col = [0.5, 0.48, 0.45], s = 0.6, up = 0.8, life = 1.2) {
    for (let i = 0; i < n; i++) this.smoke.add({ p: [p[0] + (Math.random() - 0.5) * 0.3, p[1] + (Math.random() - 0.5) * 0.3, p[2] + (Math.random() - 0.5) * 0.3], v: [(Math.random() - 0.5) * 1.5, up + Math.random(), (Math.random() - 0.5) * 1.5], drag: 2, life: life * (0.7 + Math.random() * 0.6), t: 0, s0: s * 0.5, s1: s * 2.2, c: col, a: 0.5, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 1.5, fadeIn: 0.1 });
  }
  glow(p, col, s, life, v = [0, 0, 0], a = 1) { this.add.add({ p: [...p], v: [...v], life, t: 0, s0: s, s1: s * 0.4, c: col, a }); }
  tracer(a, b, col = [1, 0.8, 0.5], w = 0.02, life = 0.06) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1;
    // one streak particle moving fast along the shot
    const sp = Math.min(400, L / life);
    this.spark.add({ p: [a[0] + d[0] * 0.15, a[1] + d[1] * 0.15, a[2] + d[2] * 0.15], v: d.map((x) => x / L * sp), life: Math.min(life, L / sp), t: 0, s0: w, s1: w, stretch: 0.012, c: col, a: 2 });
  }
  explosion(p, r, how) {
    const big = r > 3.5;
    this.flashLight(p, how === 'shatter' ? 0xffe0c0 : 0xff8a3a, 60 * r, r * 5, 0.25);
    for (let i = 0; i < 14 + r * 4; i++) { const a = Math.random() * 6.28, b = Math.random() * 3.14, s = r * (2 + Math.random() * 3); this.fire.add({ p: [...p], v: [Math.cos(a) * Math.sin(b) * s, Math.abs(Math.cos(b)) * s * 0.8 + 1, Math.sin(a) * Math.sin(b) * s], drag: 4, life: 0.5 + Math.random() * 0.4, t: 0, s0: r * 0.5, s1: r * 0.9, c: [1, 1, 1], a: 1 }); }
    this.ring.add({ p: [p[0], p[1] + 0.1, p[2]], v: [0, 0, 0], life: 0.35, t: 0, s0: 0.5, s1: r * 3.2, c: [1, 0.7, 0.4], a: 1.2, flat: 1 });
    this.sparks(p, 30 + r * 6, null, [1, 0.6, 0.2], 16);
    this.puff(p, 10 + r * 2, [0.18, 0.16, 0.15], r * 0.6, 1.5, 2.4);
    if (how === 'shatter' || how === 'vacuum') this.glow(p, [1, 0.9, 0.8], r * 2, 0.3);
  }
  // ---- pickups: glowing shards / health / ammo
  buildPickups(sc) {
    this.pk = {
      shard: new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11, 0).scale(0.7, 1.3, 0.7), glowMatFx(0x7fe6ff, 2.5), 300),
      health: new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.18, 0), glowMatFx(0x5dff8a, 2.5), 40),
      ammo: new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.16, 0.3), glowMatFx(0xffc14a, 1.6), 40),
    };
    for (const m of Object.values(this.pk)) { m.count = 0; m.frustumCulled = false; sc.add(m); }
  }
  // ---- power zones: animated rings on the floor
  zoneMesh(z) {
    const g = new THREE.CircleGeometry(1, 64); g.rotateX(-Math.PI / 2);
    const col = { burn: 0xff5a1f, silence: 0x5ab0ff, float: 0xb07aff, mirror: 0xd8f0ff, fire: 0xff4a10 }[z.kind] || 0xffffff;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const p = uv().sub(0.5), r = length(p).mul(2);
    const life = uniform(1); const U = { life };
    const nz = mx_noise_float(vec3(p.mul(6), time.mul(0.8))).mul(0.5).add(0.5);
    const rim = oneMinus(smoothstep(0.0, 0.06, abs(r.sub(0.95))));
    const dir = z.kind === 'burn' || z.kind === 'fire' ? 1 : -1; // burn ripples crawl inward
    const waves = smoothstep(0.7, 1.0, sin(r.mul(26).add(time.mul(4 * dir)))).mul(oneMinus(r).mul(0.9).add(0.1)).mul(0.32);
    const fill = oneMinus(smoothstep(0.3, 1.0, r)).mul(nz).mul(0.12);
    m.colorNode = color(col).mul(2.2); m.opacityNode = rim.add(waves).add(fill).mul(life);
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 1; mesh.userData.U = U;
    return mesh;
  }
  update(dt, cam) {
    const sim = this.sim;
    // zones
    const live = new Set();
    for (const z of sim.zones) {
      live.add(z.id);
      let m = this.zones.get(z.id); if (!m) { m = this.zoneMesh(z); this.zones.set(z.id, m); this.g.scene.add(m); }
      if (z.kind === 'mirror') { m.visible = false; continue; }
      m.position.set(z.p[0], z.p[1] + 0.04, z.p[2]); const grow = Math.min(1, (z.dur - z.t) / 0.25 + 0.05); m.scale.setScalar(z.r * grow);
      m.userData.U.life.value = Math.min(1, z.t / 0.5);
      // embers / fire rising from burn zones
      if ((z.kind === 'burn' || z.kind === 'fire') && Math.random() < dt * (z.kind === 'burn' ? 40 : 25)) { const a = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * z.r; this.add.add({ p: [z.p[0] + Math.cos(a) * rr, z.p[1] + 0.1, z.p[2] + Math.sin(a) * rr], v: [0, 1.5 + Math.random() * 2, 0], life: 1 + Math.random(), t: 0, s0: 0.06, s1: 0.02, c: [1, 0.45, 0.1], a: 1.5, drag: 0.5 }); if (z.kind === 'fire') this.fire.add({ p: [z.p[0] + Math.cos(a) * rr, z.p[1] + 0.2, z.p[2] + Math.sin(a) * rr], v: [0, 1.5, 0], life: 0.6, t: 0, s0: 0.5, s1: 0.2, c: [1, 1, 1], a: 0.8 }); }
    }
    for (const [id, m] of this.zones) if (!live.has(id)) { this.g.scene.remove(m); this.zones.delete(id); }
    // burning clones: flames from bones
    for (const e of sim.enemies) {
      if (!e.alive) continue;
      if (e.st.burn > 0 && Math.random() < dt * 30) { const A = this.actors.map.get(e.id); if (A) { const bn = ['chest', 'head', 'armR', 'armL', 'thighR', 'thighL', 'hips'][Math.random() * 7 | 0]; A.bones[bn].getWorldPosition(V); this.fire.add({ p: [V.x, V.y, V.z], v: [e.body.v[0] * 0.3, 1.5, e.body.v[2] * 0.3], life: 0.45, t: 0, s0: 0.35 * e.scale, s1: 0.1, c: [1, 1, 1], a: 0.9 }); } }
      if (e.st.heat > 0.15 && e.st.burn <= 0 && Math.random() < dt * 20 * e.st.heat) this.add.add({ p: [e.body.p[0] + (Math.random() - 0.5) * 0.5, e.body.p[1] + 0.1, e.body.p[2] + (Math.random() - 0.5) * 0.5], v: [0, 2, 0], life: 0.6, t: 0, s0: 0.05, s1: 0.02, c: [1, 0.4, 0.1], a: 1.5 });
    }
    // pickups
    const cnt = { shard: 0, health: 0, ammo: 0 }, t = performance.now() / 1000;
    for (const k of sim.pickups) {
      const m = this.pk[k.kind]; if (!m) continue; const i = cnt[k.kind]++;
      Q.setFromAxisAngle(UP, t * 3 + k.id); M.compose(V.set(k.p[0], k.p[1] + Math.sin(t * 4 + k.id) * 0.05, k.p[2]), Q, S.setScalar(1)); m.setMatrixAt(i, M);
    }
    for (const [k, m] of Object.entries(this.pk)) { m.count = cnt[k]; m.instanceMatrix.needsUpdate = true; }
    // pools
    this.add.update(dt, cam); this.spark.update(dt, cam); this.smoke.update(dt, cam); this.fire.update(dt, cam); this.ring.update(dt, cam);
    this.shards.update(dt); this.decals.update(dt);
    for (const s of this.lights) { if (!s.on) continue; s.t += dt; const k = 1 - s.t / s.life; if (k <= 0) { s.on = false; s.L.intensity = 0; } else s.L.intensity = s.i0 * k * k; }
  }
}
function glowMatFx(c, k) { const m = new THREE.MeshBasicNodeMaterial({ color: c }); m.colorNode = color(c).mul(k); return m; }
