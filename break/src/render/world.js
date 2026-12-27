// Static level visuals built from the sim's level boxes (merged per material = few draw calls),
// plus sky, sun, city backdrop and dynamic props (barrels). Reads sim state only.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { color, vec3, vec2, float, mix, smoothstep, normalWorld, positionWorld, floor, fract, mx_noise_float, step, uniform, time, sin, uv, abs, max, oneMinus, positionLocal } from 'three/tsl';
import { mat, glowMat } from './mats.js';

function wedge(w, h, d) {
  // triangular prism: bottom at -h/2, rising along +z
  const x = w / 2, y = h / 2, z = d / 2;
  const P = [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [-x, y, z], [x, y, z]];
  const F = [[0, 2, 1], [0, 3, 2], [3, 4, 5], [3, 5, 2], [0, 1, 5], [0, 5, 4], [0, 4, 3], [1, 2, 5]];
  const pos = []; for (const f of F) for (const i of f) pos.push(...P[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2));
  return g;
}

export class WorldView {
  constructor(gfx, sim) {
    this.g = gfx; this.sim = sim; this.root = new THREE.Group(); gfx.scene.add(this.root);
    this.buildSky(); this.buildStatic(); this.buildCity(); this.buildProps();
  }
  buildSky() {
    const g = this.g, S = g.scene;
    // dusk gradient sky dome (no texture), also feeds reflections through PMREM
    const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    const y = normalWorld.y.negate().max(-0.2);
    const sunDir = vec3(0.55, 0.18, -0.82).normalize();
    const sd = positionWorld.normalize().dot(sunDir).max(0);
    const base = mix(vec3(0.95, 0.42, 0.2), vec3(0.08, 0.1, 0.2), smoothstep(-0.05, 0.45, positionWorld.normalize().y));
    skyMat.colorNode = base.add(vec3(1.0, 0.55, 0.25).mul(sd.pow(40).mul(6))).add(vec3(1, 0.6, 0.3).mul(sd.pow(4).mul(0.35))).mul(0.9);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(350, 32, 16), skyMat); S.add(this.sky);
    S.background = null;
    S.fog = new THREE.FogExp2(0x3a2a30, 0.009);
    // environment for PBR reflections
    try {
      const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat));
      const pm = new THREE.PMREMGenerator(g.r); S.environment = pm.fromScene(envScene, 0.02).texture; S.environmentIntensity = 0.6;
    } catch (e) { console.warn('env', e); }
    const hemi = new THREE.HemisphereLight(0x8899cc, 0x3a2a22, 0.9); S.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffb27a, 3.2);
    sun.position.set(30, 14, -40); sun.target.position.set(0, 0, 0); S.add(sun, sun.target);
    if (g.q.shadows) {
      sun.castShadow = true; sun.shadow.mapSize.set(g.q.shadowMap, g.q.shadowMap);
      const c = sun.shadow.camera; c.left = -34; c.right = 34; c.top = 34; c.bottom = -34; c.near = 1; c.far = 120;
      sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
    }
    // level lights
    for (const s of this.sim.level.spaces) for (const l of s.lights) {
      const L = new THREE.PointLight(l.color, l.intensity, l.range, 1.6); L.position.set(...l.p); S.add(L);
    }
  }
  buildStatic() {
    const groups = {};
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const b of this.sim.level.parts) {
      if (b.visualOnly) continue;
      const k = b.mat || 'concrete';
      let geo;
      if (b.ramp) geo = wedge(b.hx * 2, b.hy * 2, b.hz * 2);
      else if (b.mat === 'rail') { this.addRail(b); continue; }
      else if (b.mat === 'crate' || b.mat === 'container') geo = new RoundedBoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2, 2, Math.min(0.06, b.hx * 0.2));
      else geo = new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2);
      geo = geo.index ? geo.toNonIndexed() : geo;
      for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a);
      q.setFromAxisAngle(up, b.yaw || 0); m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(1, 1, 1));
      geo.applyMatrix4(m4);
      (groups[k] ||= []).push(geo);
      if (b.mat === 'container') this.containerTrim(b);
    }
    for (const [k, list] of Object.entries(groups)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat(k));
      mesh.castShadow = k !== 'asphalt'; mesh.receiveShadow = true; this.root.add(mesh);
    }
  }
  addRail(b) {
    const g = [], m = mat('rail');
    const len = b.hx * 2, n = Math.max(2, Math.round(len / 2.2));
    for (let i = 0; i <= n; i++) { const p = new THREE.CylinderGeometry(0.04, 0.04, b.hy * 2, 6); p.translate(-b.hx + i * len / n, 0, 0); g.push(p); }
    for (const yy of [b.hy - 0.03, 0]) { const r = new THREE.CylinderGeometry(0.035, 0.035, len, 6); r.rotateZ(Math.PI / 2); r.translate(0, yy, 0); g.push(r); }
    const mesh = new THREE.Mesh(mergeGeometries(g.map((x) => x.toNonIndexed())), m);
    mesh.position.set(b.x, b.y, b.z); mesh.rotation.y = b.yaw || 0; mesh.castShadow = true; this.root.add(mesh);
  }
  containerTrim(b) {
    // corner posts + door bars make the container read as a container from any side
    const g = [], t = 0.09;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = new THREE.BoxGeometry(t * 2, b.hy * 2 + 0.02, t * 2); p.translate(sx * (b.hx - t + 0.01), 0, sz * (b.hz - t + 0.01)); g.push(p); }
    for (const sx of [-0.25, 0.25]) { const p = new THREE.CylinderGeometry(0.025, 0.025, b.hy * 1.9, 6); p.translate(sx * b.hx, 0, b.hz + 0.03); g.push(p); }
    const mesh = new THREE.Mesh(mergeGeometries(g.map((x) => x.index ? x.toNonIndexed() : x).map((x) => { for (const a of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(a)) x.deleteAttribute(a); return x; })), mat('rail'));
    mesh.position.set(b.x, b.y, b.z); mesh.rotation.y = b.yaw || 0; mesh.castShadow = true; this.root.add(mesh);
  }
  buildCity() {
    // backdrop towers with lit windows around the arena: gives a skyline and a sense of place
    const rng = this.sim.rng.fork('city'), list = [];
    const B = this.sim.bounds, cx = (B.min[0] + B.max[0]) / 2, cz = (B.min[2] + B.max[2]) / 2;
    const R0 = Math.max(B.max[0] - B.min[0], B.max[2] - B.min[2]) / 2 + 14;
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rng.range(-0.05, 0.05), r = R0 + rng.range(0, 40);
      const w = rng.range(8, 18), d = rng.range(8, 18), h = rng.range(14, 60);
      const geo = new THREE.BoxGeometry(w, h, d); geo.translate(cx + Math.cos(a) * r, h / 2 - 1, cz + Math.sin(a) * r);
      list.push(geo);
    }
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 });
    const p = positionWorld, n = normalWorld.abs();
    const u = mix(p.x, p.z, step(n.z, n.x)); // horizontal coord along the facade
    const cell = vec2(floor(u.div(2.2)), floor(p.y.div(3.1)));
    const lit = step(0.62, mx_noise_float(vec3(cell.x, cell.y, floor(p.x.add(p.z).div(40))).mul(0.71)).mul(0.5).add(0.5));
    const fu = fract(u.div(2.2)), fy = fract(p.y.div(3.1));
    const win = step(0.2, fu).mul(step(fu, 0.8)).mul(step(0.25, fy)).mul(step(fy, 0.8)).mul(step(n.y, 0.5));
    m.colorNode = mix(vec3(0.05, 0.05, 0.06), vec3(0.09, 0.1, 0.12), win);
    m.emissiveNode = vec3(1.0, 0.72, 0.4).mul(win.mul(lit).mul(2.2));
    const mesh = new THREE.Mesh(mergeGeometries(list), m); this.root.add(mesh);
    // a far landmark: the Guard's tower with a red eye (district 1 landmark, visible everywhere)
    const tw = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 4.5, 90, 8), m); shaft.position.y = 44; tw.add(shaft);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8), glowMat(0xff2a1a, 6)); eye.position.y = 92; tw.add(eye);
    tw.position.set(cx - 30, 0, cz - R0 - 60); this.root.add(tw); this.towerEye = eye;
  }
  buildProps() {
    this.propMeshes = new Map();
    const geo = new THREE.CylinderGeometry(0.33, 0.33, 1.0, 16, 1); geo.translate(0, 0.5, 0);
    const ring = new THREE.TorusGeometry(0.335, 0.025, 6, 20); ring.rotateX(Math.PI / 2);
    const rings = mergeGeometries([ring.clone().translate(0, 0.25, 0), ring.clone().translate(0, 0.75, 0)].map((x) => x.toNonIndexed()));
    const red = new THREE.MeshStandardNodeMaterial({ color: 0xa3220f, roughness: 0.45, metalness: 0.6 });
    const stripe = new THREE.MeshStandardNodeMaterial({ color: 0xf2c11d, roughness: 0.5, metalness: 0.3 });
    const p = positionLocal; stripe.colorNode = mix(color(0xf2c11d), color(0x111111), step(0.5, fract(p.x.add(p.z).add(p.y).mul(6))));
    for (const pr of this.sim.props) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(geo, pr.kind === 'barrel' ? red : mat('crate')); body.castShadow = true; body.receiveShadow = true; g.add(body);
      if (pr.kind === 'barrel') { const r = new THREE.Mesh(rings, stripe); g.add(r); }
      this.root.add(g); this.propMeshes.set(pr.id, g);
    }
  }
  update(dt, t) {
    for (const pr of this.sim.props) {
      const g = this.propMeshes.get(pr.id); if (!g) continue;
      if (pr.dead) { if (g.visible) g.visible = false; continue; }
      g.position.set(pr.p[0], pr.p[1], pr.p[2]); g.rotation.set(pr.float > 0 ? Math.sin(pr.rot) * 0.6 : 0, pr.yaw + pr.rot, pr.float > 0 ? Math.cos(pr.rot * 0.7) * 0.4 : 0);
    }
    if (this.towerEye) this.towerEye.scale.setScalar(1 + Math.sin(t * 2) * 0.08);
  }
}
