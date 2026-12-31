// Upgrade 8: particles that react (switch 'particles').
// One lit, instanced pool (one draw call) for what the world kicks up:
//  - footsteps: a little dust on dry floors, splashes on the wet street and in flood water (players and clones);
//  - landings: a ring of dust or a crown of spray, sized by how hard you came down; slides leave a trail, a dash
//    kicks the floor, a mantle drops grit off the ledge; heavy boss slams throw a wide ring;
//  - bullet hits: a puff of the surface's own dust and a few chips that fall and bounce (sparks stay as they were);
//  - speed: above a run, fine motes stream past;
//  - rain: drops burst where the rain meets the ground; indoors, dust motes hang and drift in the light.
// They are lit like everything else (sun with its shadows, lamps, neon, the sky): each puff shades as a soft
// sphere, so its lit side faces the light. Gravity and drag per kind. They fade where they meet a surface (the
// depth behind them), so nothing cuts a hard line into a floor or a wall; the old smoke and fire do the same.
import * as THREE from 'three/webgpu';
import { uniform, attribute, uv, vec3, vec4, float, length, smoothstep, oneMinus, clamp, sqrt, max, mix, normalize, viewportLinearDepth, linearDepth, cameraNear, cameraFar, abs, mrt, normalView, metalness, roughness, velocity, packNormalToRGB } from 'three/tsl';
import { defineUp, upOn } from './upgrades.js';
import { ENV } from './mats.js';

let GFXR = null;
// how much the city's light a drop of water picks up and throws back (set per district: neon nights the most)
const GLINT = uniform(0.3);
export const U_PART = defineUp('particles', '8 · Particles', { desc: 'Lit dust, splashes, chips and motes from steps, landings, slides, dashes, hits and rain; soft where they meet surfaces', onChange: () => GFXR?.buildPost() });
// a see-through particle's share of the high-quality G-buffer: the same values as before, but with zero alpha when
// the upgrade is on, so (with the buffers set to blend) it leaves normals, roughness and motion as they were
export function mrtNoop(reactive) {
  const a = oneMinus(U_PART);
  // a short-lived splash would be averaged away by the temporal AA (it keeps ~95% of the old frame where nothing moves).
  // So a lit particle marks its pixels as moving, by as much as it covers them: there the AA takes the new frame.
  // (The 0.4 offset is ~130 px of motion at 1920 px wide, the AA's "trust the new frame" point.)
  const vel = reactive ? vec4(0.4, 0, 1, clamp(reactive.mul(3), 0, 1).mul(U_PART)) : vec4(velocity, 0, a);
  return mrt({ normal: vec4(packNormalToRGB(normalView), a), mr: vec4(metalness, roughness, 0, a), velocity: vel });
}
// fade toward 0 as the particle nears whatever is behind it (metres of clearance for full opacity)
export function softFade(m) {
  const gap = viewportLinearDepth.sub(linearDepth()).mul(cameraFar.sub(cameraNear));
  return clamp(gap.div(m), 0, 1);
}

const XAX = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3();
const SIDE = new THREE.Vector3(), NRM = new THREE.Vector3(), QZ = new THREE.Quaternion();

class LitPool {
  constructor(scene, n, gfx) {
    this.n = n; this.list = [];
    const geo = new THREE.PlaneGeometry(1, 1);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.col.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('pcol', this.col);
    // x: kind, y: how close (m) it may come to a surface before it starts to fade (scaled to its size)
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); this.kind.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('pkind', this.kind);
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 1, metalness: 0, side: THREE.DoubleSide });
    const c = attribute('pcol', 'vec4'), ks = attribute('pkind', 'vec2'), k = ks.x, p = uv().sub(0.5).mul(2), r = length(p);
    // 0 dust puff (soft ball), 1 water drop / streak, 2 chip (hard little flake), 3 water spray (soft ball)
    const puff = oneMinus(smoothstep(0.15, 1, r)).pow(1.4);
    const drop = oneMinus(smoothstep(0.35, 1, length(p.mul(vec3(3.5, 1, 1).xy))));
    const chip = oneMinus(smoothstep(0.55, 0.7, max(abs(p.x), abs(p.y))));
    const w = (n) => max(oneMinus(abs(k.sub(n))), 0);
    const shape = puff.mul(w(0).add(w(3))).add(drop.mul(w(1))).add(chip.mul(w(2)));
    const water = w(1).add(w(3));
    m.colorNode = c.xyz;
    // water is glossy and throws back the light around it; dust stays matte
    m.roughnessNode = mix(float(1), float(0.3), water);
    m.emissiveNode = c.xyz.mul(GLINT).mul(water);
    const op = shape.mul(c.w).mul(softFade(ks.y));
    m.opacityNode = op;
    // a sphere's normal across the quad (the quad faces the camera), eased toward the viewer so thin dust still
    // catches light from behind a little
    const z = sqrt(clamp(oneMinus(r.mul(r)), 0, 1));
    m.normalNode = normalize(mix(vec3(p.x, p.y, z), vec3(0, 0, 1), 0.35));
    m.mrtNode = mrtNoop(op); // leave the AO / SSR buffers alone; tell the temporal AA these pixels are new
    this.mesh = new THREE.InstancedMesh(geo, m, n); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 2;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.receiveShadow = !!gfx.q.shadows;
    scene.add(this.mesh);
  }
  add(o) { if (this.list.length >= this.n) this.list.shift(); o.t = 0; this.list.push(o); return o; }
  update(dt, cam) {
    const keep = []; let i = 0; const camQ = cam.quaternion, cp = cam.position;
    for (const o of this.list) {
      o.t += dt; if (o.t >= o.life) continue;
      const k = o.t / o.life;
      if (o.mote) { // hanging dust: slow drift, wraps round the camera
        o.p[0] += (Math.sin(o.t * 0.31 + o.ph) * 0.06 + o.v[0]) * dt; o.p[1] += (Math.sin(o.t * 0.23 + o.ph * 2) * 0.03 - 0.012) * dt; o.p[2] += (Math.cos(o.t * 0.27 + o.ph) * 0.06 + o.v[2]) * dt;
        for (let a = 0; a < 3; a++) { const c = a === 0 ? cp.x : a === 1 ? cp.y : cp.z, R = a === 1 ? 2.5 : 5; if (o.p[a] - c > R) o.p[a] -= 2 * R; else if (o.p[a] - c < -R) o.p[a] += 2 * R; }
        o.life = o.t + 10;
      } else {
        o.v[1] -= (o.g || 0) * dt; const dr = o.drag ? Math.max(0, 1 - o.drag * dt) : 1; o.v[0] *= dr; o.v[1] *= dr; o.v[2] *= dr;
        o.p[0] += o.v[0] * dt; o.p[1] += o.v[1] * dt; o.p[2] += o.v[2] * dt;
        if (o.floor != null && o.p[1] < o.floor + (o.kind === 2 ? 0.01 : 0)) {
          if (o.kind === 1) { o.life = Math.min(o.life, o.t + 0.05); o.p[1] = o.floor; o.v[0] = o.v[1] = o.v[2] = 0; } // a drop ends on the floor
          else { o.p[1] = o.floor + (o.kind === 2 ? 0.01 : 0); o.v[1] *= -0.3; o.v[0] *= 0.5; o.v[2] *= 0.5; }
        }
      }
      const size = o.s0 + (o.s1 - o.s0) * Math.sqrt(k);
      if (o.kind === 1 && o.stretch) { // streak along its motion, turned to face the camera
        V.set(o.v[0], o.v[1], o.v[2]); const sp = V.length() || 1; V.multiplyScalar(1 / sp);
        V2.set(o.p[0] - cp.x, o.p[1] - cp.y, o.p[2] - cp.z).normalize();
        SIDE.crossVectors(V, V2).normalize(); NRM.crossVectors(SIDE, V);
        M.makeBasis(SIDE.multiplyScalar(size), V.multiplyScalar(Math.max(size, sp * o.stretch)), NRM); M.setPosition(o.p[0], o.p[1], o.p[2]);
      } else { Q.copy(camQ); if (o.rot) Q.multiply(QZ.set(0, 0, Math.sin(o.rot * 0.5), Math.cos(o.rot * 0.5))); S.set(size, size, size); M.compose(V.set(o.p[0], o.p[1], o.p[2]), Q, S); }
      this.mesh.setMatrixAt(i, M);
      const fade = o.mote ? Math.min(1, o.t / 2) : Math.min(1, k / (o.fadeIn || 0.08)) * (1 - k) ** (o.fpow || 1);
      this.col.setXYZW(i, o.c[0], o.c[1], o.c[2], o.a * fade); this.kind.setXY(i, o.kind || 0, Math.min(0.35, Math.max(0.015, size * 0.5)));
      keep.push(o); i++;
    }
    this.list = keep; this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true; this.col.needsUpdate = true; this.kind.needsUpdate = true;
  }
}

// dust colour by what the floor is made of (and by district for the rest)
const DUST = { brick: [0.5, 0.32, 0.26], crate: [0.5, 0.4, 0.3], wood: [0.5, 0.4, 0.3], marble: [0.78, 0.75, 0.7], carpet: [0.45, 0.2, 0.2], velvet: [0.45, 0.2, 0.2], sand: [0.7, 0.6, 0.45], rubble: [0.55, 0.52, 0.48], concrete: [0.6, 0.58, 0.55] };
const SKYDUST = { night_rain: [0.42, 0.42, 0.44], opera_night: [0.66, 0.62, 0.55], port_day: [0.62, 0.6, 0.56], dusty_day: [0.72, 0.62, 0.46], grey_day: [0.5, 0.52, 0.54], tower_dusk: [0.74, 0.72, 0.7], core: [0.5, 0.46, 0.56], port_night: [0.44, 0.45, 0.48], tower_night: [0.6, 0.58, 0.62] };
const INDOOR = /^(lobby|back|stage|metro|tunnel|cistern|atrium|office|maze|servers|dome|factory|room|spine|heart)$/;
const R = Math.random, J = (a) => (R() - 0.5) * a;

export class AirFX {
  constructor(gfx, sim, world) {
    this.g = gfx; GFXR = gfx; this.sim = sim; this.world = world; const q = gfx.q.particles;
    this.pool = new LitPool(gfx.scene, Math.round(900 * q + 120), gfx);
    this.base = SKYDUST[world.skyId] || [0.6, 0.58, 0.55];
    GLINT.value = { night_rain: 0.55, opera_night: 0.3, port_day: 0.15, tower_dusk: 0.3, core: 0.35, port_night: 0.4, tower_night: 0.4 }[world.skyId] ?? 0.3;
    this.world = world; this.rain = !!(world.look.rain || world.look.rainLater); this.rainAcc = 0; this.moteN = Math.round(150 * q); this.motes = 0;
    this.track = new Map(); this.slideAcc = 0; this.speedAcc = 0; this.water = null;
    this.mesh = this.pool.mesh; this.mesh.visible = upOn('particles');
  }
  // the surface under (x, y, z): its height, material, and whether it is wet
  under(x, y, z, depth = 3) {
    const o = this._o || (this._o = {}), h = this.sim.world.floorAt(x, z, 0.05, y + 0.3, y - depth, o);
    if (h == null && depth > 3) return null; // nothing under it (over the void)
    const fy = h ?? y, mat = h == null ? undefined : o.box?.mat;
    const W = this.water; const inWater = W?.visible && Math.abs(W.position.y - fy) < 0.5 && W.position.y >= fy - 0.05;
    return { y: inWater ? W.position.y : fy, mat, wet: inWater || ENV.wet.value > 0.5, deep: inWater };
  }
  dust(mat) { return DUST[mat] || this.base; }
  puff(p, n, o = {}) {
    const s = this.under(p[0], p[1], p[2]), c = this.dust(s.mat);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, sp = (o.out ?? 0.6) * (0.5 + R());
      this.pool.add({ p: [p[0] + J(o.spread ?? 0.25), s.y + 0.05 + R() * 0.08, p[2] + J(o.spread ?? 0.25)], v: [Math.cos(a) * sp + (o.dir?.[0] || 0), (o.up ?? 0.35) * (0.5 + R()), Math.sin(a) * sp + (o.dir?.[1] || 0)],
        g: 0.25, drag: 2.6, life: (o.life ?? 1.3) * (0.7 + R() * 0.6), s0: (o.s ?? 0.18) * 0.6, s1: (o.s ?? 0.18) * 1.8, c: c.map((x) => x * (0.85 + R() * 0.3)), a: o.a ?? 0.35, floor: s.y, kind: 0, fpow: 1.4, rot: R() * 6 });
    }
  }
  splash(p, n, o = {}) {
    const s = this.under(p[0], p[1], p[2]), c = [0.55, 0.6, 0.66];
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, sp = (o.out ?? 1.2) * (0.4 + R());
      this.pool.add({ p: [p[0] + J(0.2), s.y + 0.02, p[2] + J(0.2)], v: [Math.cos(a) * sp + (o.dir?.[0] || 0), (o.up ?? 2.2) * (0.6 + R() * 0.7), Math.sin(a) * sp + (o.dir?.[1] || 0)],
        g: 9.8, drag: 0.4, life: 0.8, s0: 0.02, s1: 0.014, stretch: 0.04, c, a: 0.8, floor: s.y, kind: 1 });
    }
    this.pool.add({ p: [p[0], s.y + 0.05, p[2]], v: [0, 0.3, 0], g: 0, drag: 2, life: s.deep ? 0.6 : 0.3, s0: 0.1, s1: s.deep ? 0.45 : 0.25, c: [0.6, 0.64, 0.7], a: s.deep ? 0.3 : 0.25, kind: 3, floor: s.y });
  }
  kick(p, n, o = {}) { const s = this.under(p[0], p[1], p[2]); if (s.wet) this.splash(p, Math.round(n * 1.6), o); else this.puff(p, n, o); }
  chips(p, nrm, n, mat) {
    const c = this.dust(mat).map((x) => x * 0.6), s = this.under(p[0], p[1], p[2]);
    for (let i = 0; i < n; i++) this.pool.add({ p: [...p], v: [(nrm?.[0] || 0) * 3 + J(3), (nrm?.[1] || 0) * 3 + R() * 2.5, (nrm?.[2] || 0) * 3 + J(3)], g: 9.8, drag: 0.5, life: 1.4 + R(), s0: 0.025, s1: 0.02, c, a: 1, floor: s.y, kind: 2, fpow: 3, rot: R() * 6 });
  }
  onEvent(ev) {
    if (!upOn('particles')) return;
    const P = ev.who != null ? this.sim.player?.(ev.who) : null, b = P?.body;
    switch (ev.t) {
      case 'step': if (b) this.kick(b.p, 2, { out: 0.35, up: 0.25, s: 0.2, life: 1.0, a: 0.36 }); break;
      case 'land': if (b) { const k = Math.min(1, (ev.v || 4) / 14); this.kick(b.p, 4 + Math.round(k * 10), { out: 1 + k * 2.2, up: 0.3, s: 0.2 + k * 0.15, life: 1.4, a: 0.35, spread: 0.4 }); } break;
      case 'slide': if (b) this.kick(b.p, 5, { out: 0.8, up: 0.4, s: 0.2, dir: [b.v[0] * 0.15, b.v[2] * 0.15] }); break;
      case 'dash': if (b && b.onGround) this.kick(b.p, 7, { out: 0.9, up: 0.3, s: 0.22, dir: [-(ev.dir?.[0] || 0) * 2, -(ev.dir?.[1] || 0) * 2], life: 1.1 }); break;
      case 'mantle': if (b) { const fwd = [-Math.sin(b.yaw), -Math.cos(b.yaw)]; const e = [b.p[0] + fwd[0] * 0.5, b.p[1] + 0.05, b.p[2] + fwd[1] * 0.5]; for (let i = 0; i < 6; i++) this.pool.add({ p: [e[0] + J(0.5), e[1], e[2] + J(0.5)], v: [J(0.4), R() * 0.4, J(0.4)], g: 9.8, drag: 0.6, life: 1.2, s0: 0.02, s1: 0.015, c: this.base.map((x) => x * 0.6), a: 1, kind: 2, rot: R() * 6, floor: this.under(e[0], e[1] - 0.5, e[2]).y }); } break;
      case 'impact': if (ev.p && !['metal', 'rail', 'container', 'glass', 'steel'].includes(ev.mat)) {
        const c = this.dust(ev.mat), n = ev.n || [0, 1, 0];
        for (let i = 0; i < 3; i++) this.pool.add({ p: [ev.p[0] + n[0] * 0.05, ev.p[1] + n[1] * 0.05, ev.p[2] + n[2] * 0.05], v: [n[0] * 1.6 + J(0.9), n[1] * 1.6 + 0.3 + R() * 0.3, n[2] * 1.6 + J(0.9)], g: 0.3, drag: 3, life: 1.6 + R() * 0.7, s0: 0.16, s1: 0.8, c, a: 0.55, kind: 0, rot: R() * 6 });
      } break;
      case 'thud': case 'bossslam': case 'slam': if (ev.p) this.kick(ev.p, ev.big || ev.t === 'bossslam' ? 28 : 16, { out: ev.big ? 4.5 : 2.8, up: 0.5, s: 0.55, life: 2.2, a: 0.45, spread: 1 }); break;
    }
  }
  update(dt, cam, water) {
    const on = upOn('particles'); this.mesh.visible = on; this.water = water || null;
    if (!on) { if (this.pool.list.length) { this.pool.list.length = 0; this.motes = 0; this.pool.update(0, cam); } return; }
    const sim = this.sim;
    // slides and speed, for every local or remote player
    for (const P of sim.players || []) {
      const b = P.body; if (!b) continue; const sp = Math.hypot(b.v[0], b.v[2]);
      if (b.sliding && b.onGround) { this.slideAcc += dt * 26; while (this.slideAcc >= 1) { this.slideAcc--; this.kick(b.p, 1, { out: 0.3, up: 0.3, s: 0.16, dir: [b.v[0] * 0.2, b.v[2] * 0.2], life: 0.9, a: 0.3 }); } }
      if (sp > 11) { this.speedAcc += dt * (sp - 10) * 5; while (this.speedAcc >= 1) { this.speedAcc--; const d = [b.v[0] / sp, b.v[2] / sp]; const ah = 4 + R() * 6, sd = J(5); const p = [b.p[0] + d[0] * ah - d[1] * sd, b.p[1] + 0.5 + R() * 2, b.p[2] + d[1] * ah + d[0] * sd]; this.pool.add({ p, v: [-d[0] * 0.3, 0, -d[1] * 0.3], g: 0, drag: 0, life: 0.6, s0: 0.006, s1: 0.006, stretch: 0.04, c: [0.8, 0.8, 0.8], a: 0.35, kind: 1 }); } }
    }
    // clones walking kick up their own dust (or spray), within 30 m
    const cp = cam.position, seen = new Set();
    for (const e of sim.enemies || []) {
      if (!e.alive || !e.body || e.body.h < 1) continue; const p = e.body.p; seen.add(e.id);
      if ((p[0] - cp.x) ** 2 + (p[2] - cp.z) ** 2 > 900) continue;
      const T = this.track.get(e.id) || { x: p[0], z: p[2], d: 0 }; T.d += Math.hypot(p[0] - T.x, p[2] - T.z); T.x = p[0]; T.z = p[2]; this.track.set(e.id, T);
      if (T.d > 1.4 && e.body.onGround !== false) { T.d = 0; this.kick(p, 2, { out: 0.3, up: 0.22, s: 0.2 * (e.scale || 1), life: 1.0, a: 0.36 }); }
    }
    for (const id of this.track.keys()) if (!seen.has(id)) this.track.delete(id);
    // rain bursting on the ground ahead of you
    if (this.rain && !this.world.dry && !upOn('rainlens')) { // upgrade 51 has its own
      this.rainAcc += dt * 240 * this.g.q.particles;
      const f = V.set(0, 0, -1).applyQuaternion(cam.quaternion); f.y = 0; f.normalize();
      while (this.rainAcc >= 1) { this.rainAcc--; const ah = 1 + R() * 14, sd = J(ah * 1.6); const x = cp.x + f.x * ah - f.z * sd, z = cp.z + f.z * ah + f.x * sd; const s = this.under(x, cp.y + 3, z, 9); if (!s) continue; // an awning above you catches it
        this.pool.add({ p: [x, s.y + 0.03, z], v: [0, 0.25, 0], g: 0, drag: 2, life: 0.25, s0: 0.08, s1: 0.22, c: [0.7, 0.74, 0.8], a: 0.6, kind: 3, fadeIn: 0.01, fpow: 2 });
        for (let i = 0; i < 2; i++) { const a = R() * 6.283; this.pool.add({ p: [x, s.y + 0.01, z], v: [Math.cos(a) * 0.6, 1.1 + R() * 0.8, Math.sin(a) * 0.6], g: 9.8, drag: 0.3, life: 0.4, s0: 0.016, s1: 0.012, stretch: 0.035, c: [0.65, 0.7, 0.76], a: 0.7, floor: s.y, kind: 1 }); } }
    } else {
      // dust hanging in the air: thicker indoors (by the space the camera is in), a few outdoors
      if ((this.inT = (this.inT || 0) - dt) <= 0) { this.inT = 1; const c = cp, sp = (sim.level?.spaces || []).find((s) => s.bounds && c.x >= s.bounds.min[0] && c.x <= s.bounds.max[0] && c.z >= s.bounds.min[2] && c.z <= s.bounds.max[2]); this.indoor = INDOOR.test(sp?.id || ''); }
      const want = this.indoor ? this.moteN : Math.round(this.moteN * 0.3);
      if (this.motes < want) { this.motes++; this.pool.add({ p: [cp.x + J(10), cp.y + J(5), cp.z + J(10)], v: [J(0.04), 0, J(0.04)], life: 10, s0: 0.032, s1: 0.032, c: this.base.map((x) => Math.min(1, x * 1.35)), a: 0.7, kind: 0, mote: true, ph: R() * 6 }); }
      else if (this.motes > want) { const i = this.pool.list.findIndex((o) => o.mote); if (i >= 0) { this.pool.list.splice(i, 1); this.motes--; } }
    }
    this.pool.update(dt, cam);
  }
}
