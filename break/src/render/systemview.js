// Visuals for district 5: the System (a heart of light in a cage of shells and rings, coloured by the rule
// that is on), Adam inside it, the engine, the rain that falls upward. Reads sim state only.
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { glowMat } from './mats.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// the armoured cage modelled in Blender (tools/blender/system.py -> assets/models/system.glb): parts named
// "<top|bot>__<slot>__<i>", merged here into one mesh per half and slot (armor, trim, cable, glow).
let SYS = null, SYS_P = null;
export function loadSystemModel(url = 'assets/models/system.glb') {
  return SYS_P ||= (async () => {
    try {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const G = await new GLTFLoader().loadAsync(url); G.scene.updateMatrixWorld(true); const H = { top: {}, bot: {} };
      G.scene.traverse((o) => { if (!o.isMesh) return; const [grp, slot] = o.name.split('__'); if (!H[grp]) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); (H[grp][slot] ||= []).push(g.index ? g.toNonIndexed() : g); });
      for (const grp of Object.values(H)) for (const k of Object.keys(grp)) grp[k] = mergeGeometries(grp[k]);
      SYS = H;
    } catch (e) { console.warn('system model', e); }
    return !!SYS;
  })();
}
// a glowing material whose colour can change every frame
function dynGlow(c, k) { const u = uniform(new THREE.Color(c)); const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = u.mul(k); m.fog = false; m.u = u; return m; }

const RC = { still: 0xff5a1a, sound: 0xffc040, lowgrav: 0x4ab0ff, reflect: 0xd8f0ff };
const MASK = { guard: 0xff3a10, bell: 0xffd060, scale: 0x60c8ff, mirror: 0xe8f8ff };

export class SystemView {
  constructor(gfx, sim, fx) {
    this.g = gfx; this.sim = sim; this.fx = fx; this.root = new THREE.Group(); gfx.scene.add(this.root);
    this.col = new THREE.Color(RC.still); this.want = new THREE.Color(RC.still); this.flashT = 0;
    loadSystemModel();
  }
  buildOrb() {
    const o = this.orb = new THREE.Group();
    this.coreM = dynGlow(0xffffff, 3); const core = new THREE.Mesh(new THREE.SphereGeometry(1.3, 32, 16), this.coreM); o.add(core); this.core = core;
    const shellM = new THREE.MeshPhysicalNodeMaterial({ color: 0x1a1522, roughness: 0.3, metalness: 0.75, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    this.seamM = dynGlow(0xffffff, 2.5);
    if (SYS) {
      // armour plates (lacquer), gunmetal ribs and bolts, rubber cables, lit fins: one mesh per slot per half
      const M = { armor: shellM, trim: new THREE.MeshStandardNodeMaterial({ color: 0x3b3742, roughness: 0.42, metalness: 0.9 }), cable: new THREE.MeshStandardNodeMaterial({ color: 0x101012, roughness: 0.55 }), glow: this.seamM };
      this.halves = ['top', 'bot'].map((grp) => { const h = new THREE.Group(); for (const [slot, geo] of Object.entries(SYS[grp])) { const m = new THREE.Mesh(geo, M[slot] || shellM); m.castShadow = slot !== 'glow'; h.add(m); } o.add(h); return h; });
    } else this.halves = [0, 1].map((k) => { const g = new THREE.SphereGeometry(2.1, 32, 12, 0, Math.PI * 2, k ? Math.PI / 2 + 0.12 : 0, Math.PI / 2 - 0.12); const m = new THREE.Mesh(g, shellM); m.castShadow = true; o.add(m); return m; }); const seam = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.08, 6, 64), this.seamM); seam.rotation.x = Math.PI / 2; o.add(seam); this.seam = seam;
    // the eye: a slit of light on the shell facing you
    const eye = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.1), this.seamM); eye.position.set(0, 0.25, 2.08); o.add(eye); this.eye = eye;
    this.rings = [2.9, 3.5, 4.1].map((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07 + i * 0.02, 6, 96), this.seamM); o.add(m); return m; });
    this.light = new THREE.PointLight(0xffffff, 40, 40, 1.4); o.add(this.light);
    this.root.add(o);
  }
  buildAdam(p) {
    const a = this.adam = new THREE.Group(), skin = new THREE.MeshStandardNodeMaterial({ color: 0xd8b898, roughness: 0.7 }), cloth = new THREE.MeshStandardNodeMaterial({ color: 0xe8e8ec, roughness: 0.8 });
    const add = (geo, m, x, y, z, rx = 0) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); k.rotation.x = rx; k.castShadow = true; a.add(k); return k; };
    add(new THREE.SphereGeometry(0.15, 16, 10), skin, 0, 1.12, 0.12);
    add(new THREE.CapsuleGeometry(0.2, 0.45, 4, 10), cloth, 0, 0.75, 0.02, 0.35);
    for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(0.08, 0.45, 4, 8), cloth, s * 0.14, 0.28, 0.18, Math.PI / 2); add(new THREE.CapsuleGeometry(0.07, 0.4, 4, 8), skin, s * 0.25, 0.62, 0.2, 0.9); }
    // a column of light round him, and the ring that fills while you hold him
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 14, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xe8d8ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 7; a.add(beam); this.beam = beam;
    const ringBg = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.45, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5a4a7a, transparent: true, opacity: 0.6, depthWrite: false })); ringBg.position.y = 0.05; a.add(ringBg);
    this.holdRing = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.45, 64, 1, 0, 0.001).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8aff9a, transparent: true, opacity: 0.95, depthWrite: false })); this.holdRing.position.y = 0.07; a.add(this.holdRing);
    this.adamLight = new THREE.PointLight(0xfff0d0, 16, 14, 1.5); this.adamLight.position.y = 2.5; a.add(this.adamLight);
    a.position.set(p[0], p[1], p[2]); this.root.add(a); this.adamK = 0;
  }
  setHold(k) {
    if (!this.holdRing) return; const k2 = Math.max(0.001, Math.min(1, k)); if (Math.abs(k2 - this.adamK) < 0.005) return; this.adamK = k2;
    this.holdRing.geometry.dispose(); this.holdRing.geometry = new THREE.RingGeometry(2.2, 2.45, 64, 1, Math.PI / 2, -k2 * Math.PI * 2).rotateX(-Math.PI / 2);
  }
  rainUp(on) {
    if (!on) { if (this.rain) { this.root.remove(this.rain); this.rain = null; } return; }
    const n = 1600, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6);
    this.drops = []; for (let i = 0; i < n; i++) this.drops.push([(Math.random() - 0.5) * 40, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 40]);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xc8b8ff, transparent: true, opacity: 0.4 })); this.rain.frustumCulled = false; this.root.add(this.rain);
  }
  onEvent(ev) {
    if (ev.t === 'boss' && ev.id === 'system') { this.bossId = ev.e; this.buildOrb(); }
    if (ev.t === 'sysrule' || ev.t === 'rule') { if (ev.id && RC[ev.id]) this.want.setHex(RC[ev.id]); }
    if (ev.t === 'sysmask') { this.col.setHex(MASK[ev.who] || 0xffffff); this.flashT = 0.6; }
    if (ev.t === 'heartopen') { this.open = 0.001; this.buildAdam(ev.p); if (this.fx) this.fx.glow([ev.p[0], ev.p[1] + 1, ev.p[2]], [1, 0.95, 0.8], 6, 1.2); }
    if (ev.t === 'enginerise') { this.engineP = ev.p; this.engineL = new THREE.PointLight(0xff2a20, 0, 18, 1.4); this.engineL.position.set(ev.p[0], ev.p[1] + 3, ev.p[2]); this.root.add(this.engineL); this.engineT = 0; }
    if (ev.t === 'adamk') this.setHold(ev.k);
    if (ev.t === 'rainup') this.rainUp(ev.on);
    if (ev.t === 'ending') {
      this.ending = ev.id; this.endT = 0;
      if (ev.id === 'free' && this.engineP && this.fx) { const p = [this.engineP[0], this.engineP[1] + 3, this.engineP[2]]; this.fx.sparks(p, 90, null, [1, 0.3, 0.2], 18); this.fx.flashLight(p, 0xff4020, 200, 30, 0.6); }
      if (ev.id === 'together') this.setHold(1);
    }
  }
  update(dt, t, cam) {
    if (this.rain && cam) {
      const a = this.rain.geometry.attributes.position.array;
      for (let i = 0; i < this.drops.length; i++) { const q = this.drops[i]; q[1] += dt * 11; if (q[1] > 15) q[1] -= 30; a.set([cam.position.x + q[0], cam.position.y + q[1], cam.position.z + q[2], cam.position.x + q[0], cam.position.y + q[1] + 0.35, cam.position.z + q[2]], i * 6); }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    if (this.engineL) { this.engineT += dt; this.engineL.intensity = this.ending === 'free' ? Math.max(0, 30 - this.endT * 20) : Math.min(1, this.engineT) * (14 + 6 * Math.sin(t * 7)); }
    if (!this.orb) return;
    const e = this.sim.enemies.find((x) => x.id === this.bossId);
    if (e) { const p = e.body.p; this.orb.position.lerp(new THREE.Vector3(p[0], p[1], p[2]), Math.min(1, dt * 10)); this.orb.rotation.y = e.yaw; }
    this.flashT = Math.max(0, this.flashT - dt); if (this.flashT <= 0) this.col.lerp(this.want, Math.min(1, dt * 2));
    const B = this.sim.mission?.boss, hurt = e && e.hitT < 0.08 ? 1.8 : 1;
    this.coreM.u.value.copy(this.col); this.seamM.u.value.copy(this.col);
    this.light.color.copy(this.col); this.light.intensity = 40 * hurt * (1 + 0.3 * Math.sin(t * 6));
    this.core.scale.setScalar(1 + 0.08 * Math.sin(t * 5) + (hurt > 1 ? 0.1 : 0));
    this.rings.forEach((r, i) => { r.rotation.x = t * (0.4 + i * 0.25) + i; r.rotation.y = t * (0.3 - i * 0.2); });
    // the heart opens in phase 3: the two shells part, the core dims
    if (this.open) { this.open = Math.min(1, this.open + dt * 0.4); this.halves[0].position.y = this.open * 1.6; this.halves[1].position.y = -this.open * 1.6; this.halves[0].rotation.x = this.open * 0.5; this.halves[1].rotation.x = -this.open * 0.5; }
    // endings
    if (this.ending) {
      this.endT += dt; const k = Math.min(1, this.endT / 3.5);
      if (this.ending === 'free') { this.orb.scale.setScalar(Math.max(0.01, 1 - k)); this.light.intensity *= 1 - k; if (this.adam) this.adam.scale.setScalar(Math.max(0.01, 1 - k)); }
      else if (this.ending === 'together') { this.orb.scale.setScalar(Math.max(0.01, 1 - k)); if (this.adam) { this.adam.children[1].rotation.x = 0.35 * (1 - k); this.adamLight.intensity = 16 + 60 * k; this.beam.material.opacity = 0.12 + 0.3 * k; } }
      else { this.light.intensity = 80; this.coreM.u.value.setHex(0xffffff); }
    }
    if (B?.dead && this.ending !== 'mine') this.orb.visible = this.orb.scale.x > 0.02;
  }
}
