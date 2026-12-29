// The night on screen: build pads (a ring with the thing's colour while empty), the towers and traps once
// built (bevelled pieces), turret fire, hits and breaks, and the night panel (door, scrap, wave, noise).
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { color, uv, length, oneMinus, smoothstep, abs, sin, time, atan, vec3, float } from 'three/tsl';

const COL = { turret: 0xffc060, fire: 0xff5a1f, silence: 0x5ab0ff, float: 0xb07aff, mirror: 0x8fb8d8, barrier: 0x8aa0b8 };
const NAME = { turret: 'برج', fire: 'فخ نار', silence: 'لغم صمت', float: 'فخ طفو', mirror: 'جدار مرآة', barrier: 'حاجز' };
const EVENT = { fog: 'ضباب كثيف، ونسخ سريعة', bell: 'كل طلقة برج تُحدث ضجيجًا، والضجيج يستدعي المزيد. ألغام الصمت تُسكته', float: 'الجاذبية ضعيفة، ونسخ تسقط من السماء، ونبضة ترفع كل شيء', mirror: 'نسخ بقشرة تردّ طلقات الأبراج، ونسخ رمادية من رفاقك' };
const M = (c, o = {}) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: o.r ?? 0.5, metalness: o.m ?? 0, emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 0 });
export class NightView {
  constructor(gfx, sim, fx, audio, hudRoot, pid) {
    this.g = gfx; this.sim = sim; this.N = sim.night; this.fx = fx; this.audio = audio; this.pid = pid; this.root = new THREE.Group(); gfx.scene.add(this.root);
    this.pads = new Map(); this.st = new Map(); this.mats = { dark: M(0x2a2e34, { r: 0.45, m: 0.6 }), steel: M(0x6a727c, { r: 0.35, m: 0.9 }), conc: M(0xb8b2a6, { r: 0.85 }), hazard: M(0xd8a020, { r: 0.6 }),
      glowO: M(0x1a0a04, { e: 0xff5a1f, ei: 3 }), glowB: M(0x0a1420, { e: 0x5ab0ff, ei: 3 }), glowP: M(0x140a20, { e: 0xb07aff, ei: 3 }), lens: M(0x101418, { e: 0xffc060, ei: 4 }),
      mirror: new THREE.MeshPhysicalNodeMaterial({ color: 0xe8f0f8, metalness: 1, roughness: 0.03, clearcoat: 1 }), wood: M(0x5a3a22, { r: 0.8 }) };
    for (const pd of this.N.pads) this.padMesh(pd);
    // the panel
    const el = this.el = document.createElement('div'); el.className = 'nightp';
    el.innerHTML = `<div class="nt"><small></small><b></b></div><div class="ph"></div><div class="door"><span>الباب</span><i><u></u></i></div><div class="sc"></div><div class="noise"><span>الضجيج</span><i><u></u></i></div><div class="ev"></div>`;
    hudRoot.appendChild(el);
    el.querySelector('.nt small').textContent = this.N.day ? 'النهار ' + this.N.day : 'الليلة ' + this.N.n; el.querySelector('.nt b').textContent = this.N.N.name || ''; el.querySelector('.ev').textContent = this.N.day ? this.N.N.d : EVENT[this.N.event] || '';
    el.querySelector('.noise').style.display = this.N.event === 'bell' ? '' : 'none';
  }
  padMesh(pd) {
    const g = new THREE.RingGeometry(0.9, 1.15, 48); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const p = uv().sub(0.5); const dash = smoothstep(0.2, 0.3, sin(atan(p.y, p.x).mul(12).add(time.mul(1.5))).mul(0.5).add(0.5));
    m.colorNode = color(COL[pd.kind]).mul(dash.mul(0.45).add(0.15)).mul(sin(time.mul(3)).mul(0.2).add(0.8));
    const ring = new THREE.Mesh(g, m); ring.position.set(pd.p[0], pd.p[1] + 0.04, pd.p[2]); ring.renderOrder = 2; this.root.add(ring);
    // a small hologram of the thing above the ring
    const holo = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicNodeMaterial({ color: COL[pd.kind], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    holo.position.set(pd.p[0], pd.p[1] + 1.2, pd.p[2]); this.root.add(holo);
    this.pads.set(pd.i, { ring, holo, pd });
  }
  build(s) {
    const G = new THREE.Group(), m = this.mats, add = (geo, mat, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; G.add(o); return o; };
    const RB = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, r);
    if (s.kind === 'turret') {
      add(new THREE.CylinderGeometry(0.42, 0.55, 0.25, 20), m.dark, 0, 0.12); add(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 14), m.steel, 0, 0.7);
      const head = new THREE.Group(); head.position.y = 1.35; G.add(head); s._head = head;
      const h1 = new THREE.Mesh(RB(0.62, 0.36, 0.7, 0.07), m.dark); h1.castShadow = true; head.add(h1);
      for (const x of [-0.11, 0.11]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.6, 12), m.steel); b.rotation.x = Math.PI / 2; b.position.set(x, 0.02, -0.55); head.add(b); }
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), m.lens); eye.position.set(0, 0.12, -0.36); head.add(eye);
      for (const x of [-0.33, 0.33]) { const p = new THREE.Mesh(RB(0.06, 0.3, 0.5, 0.02), m.hazard); p.position.set(x, 0, 0); head.add(p); }
    } else if (s.kind === 'fire') {
      add(RB(1.8, 0.1, 1.8, 0.03), m.dark, 0, 0.05, 0, false); for (let i = -3; i <= 3; i++) add(new THREE.BoxGeometry(1.5, 0.02, 0.06), m.glowO, 0, 0.11, i * 0.2, false);
      for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) add(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 10), m.steel, x, 0.15, z);
    } else if (s.kind === 'silence') {
      add(new THREE.CylinderGeometry(0.5, 0.6, 0.14, 24), m.dark, 0, 0.07, 0, false); add(new THREE.TorusGeometry(0.36, 0.035, 8, 28).rotateX(Math.PI / 2), m.glowB, 0, 0.16, 0, false);
      add(new THREE.CylinderGeometry(0.12, 0.16, 0.2, 14), m.steel, 0, 0.2);
    } else if (s.kind === 'float') {
      add(new THREE.CylinderGeometry(1.0, 1.1, 0.12, 32), m.dark, 0, 0.06, 0, false); for (const r of [0.45, 0.8]) add(new THREE.TorusGeometry(r, 0.03, 8, 40).rotateX(Math.PI / 2), m.glowP, 0, 0.14, 0, false);
    } else if (s.kind === 'mirror') {
      add(RB(3.2, 2.6, 0.12, 0.04), m.mirror, 0, 1.3, 0); add(RB(3.4, 0.12, 0.3, 0.04), m.steel, 0, 2.62, 0); add(RB(3.4, 0.2, 0.5, 0.05), m.dark, 0, 0.1, 0);
      for (const x of [-1.65, 1.65]) add(RB(0.12, 2.6, 0.24, 0.03), m.steel, x, 1.3, 0);
    } else if (s.kind === 'barrier') { // a jersey barrier: wide foot, narrow top, hazard stripes
      const sh = new THREE.Shape(); sh.moveTo(-0.45, 0); sh.lineTo(0.45, 0); sh.lineTo(0.42, 0.12); sh.lineTo(0.16, 0.38); sh.lineTo(0.13, 1.3); sh.lineTo(-0.13, 1.3); sh.lineTo(-0.16, 0.38); sh.lineTo(-0.42, 0.12); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 3.3, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }); geo.translate(0, 0, -1.65); geo.rotateY(Math.PI / 2);
      add(geo, m.conc); for (const x of [-1.1, 0, 1.1]) add(new THREE.BoxGeometry(0.4, 0.12, 0.28), m.hazard, x, 1.05, 0);
    }
    G.position.set(s.p[0], s.p[1], s.p[2]); G.rotation.y = s.yaw || 0; this.root.add(G);
    G.scale.setScalar(0.01); this.st.set(s.id, { G, s, grow: 0, shake: 0 });
    const P = this.pads.get(s.pad); if (P) { P.ring.visible = false; P.holo.visible = false; }
  }
  onEvent(ev) {
    const A = this.audio, F = this.fx;
    if (ev.t === 'build') { const s = this.N.structs.find((q) => q.id === ev.sid); if (s) this.build(s); A.play('mantle', ev.p, { vol: 0.9, rate: 0.7 }); A.play('reward', ev.p, { vol: 0.25, rate: 1.5 }); F.puff([ev.p[0], ev.p[1] + 0.3, ev.p[2]], 10, [0.6, 0.58, 0.55], 0.6, 0.5, 0.8); }
    if (ev.t === 'nobuild' && ev.who === this.pid) { this.flash = 1; A.play('dry'); }
    if (ev.t === 'tshot') { F.tracer(ev.a, ev.b, [1, 0.8, 0.45], 0.025, 0.06); F.flashLight(ev.a, 0xffc070, 3, 6, 0.04); F.sparks(ev.b, 3, null, [1, 0.8, 0.4], 6); if (Math.random() < 0.5) A.play('wpn_knock', ev.a, { vol: 0.28, rate: 1.9, max: 4 }); }
    if (ev.t === 'shit') { const V = this.st.get(ev.sid); if (V) V.shake = 1; if (ev.kind === 'door') this.doorHit = 1; if (Math.random() < 0.3) A.play('impact_metal', ev.p, { vol: 0.4, max: 3 }); F.sparks([ev.p[0], ev.p[1] + 1, ev.p[2]], 4, null, [1, 0.7, 0.3], 5); }
    if (ev.t === 'sbreak') { const V = this.st.get(ev.sid); if (V) { this.root.remove(V.G); this.st.delete(ev.sid); } F.explosion([ev.p[0], ev.p[1] + 0.5, ev.p[2]], 2.5, 'struct'); A.play('crash', ev.p, { vol: 0.8 }); const pd = this.N.pads.find((q) => q.p[0] === ev.p[0] && q.p[2] === ev.p[2]); const P = pd && this.pads.get(pd.i); if (P) { P.ring.visible = true; P.holo.visible = true; } }
    if (ev.t === 'trap') { F.flashLight([ev.p[0], ev.p[1] + 0.5, ev.p[2]], COL[ev.kind], 6, ev.r * 2.5, 0.2); if (ev.kind === 'fire') A.play('power_burn', ev.p, { vol: 0.6 }); else if (ev.kind === 'float') A.play('power_float', ev.p, { vol: 0.6 }); else if (ev.kind === 'silence') A.play('power_silence', ev.p, { vol: 0.5 }); }
    if (ev.t === 'belltoll') A.play('boss_bell_voice', ev.p, { vol: 1 });
    if (ev.t === 'gravpulse') { A.play('power_float', null, { vol: 1, rate: 0.6 }); }
    if (ev.t === 'reflect') F.sparks(ev.p, 8, null, [0.85, 0.95, 1], 8);
  }
  update(dt, hud) {
    const N = this.N, P = this.sim.player(this.pid);
    for (const V of this.st.values()) {
      V.grow = Math.min(1, V.grow + dt * 3); const e = 1 - Math.pow(1 - V.grow, 3); V.shake = Math.max(0, V.shake - dt * 4);
      V.G.scale.setScalar(Math.max(0.01, e * (1 + Math.sin(V.grow * 12) * 0.08 * (1 - V.grow))));
      V.G.position.x = V.s.p[0] + (Math.random() - 0.5) * 0.06 * V.shake; V.G.position.z = V.s.p[2] + (Math.random() - 0.5) * 0.06 * V.shake;
      if (V.s.kind === 'turret' && V.s._head) V.s._head.rotation.y = V.s.aim - (V.s.yaw || 0);
      if (V.s.kind === 'barrier') V.G.position.y = V.s.p[1] + (V.s.liftT > 0 ? Math.min(2.5, (4.5 - V.s.liftT) * 3) * Math.min(1, V.s.liftT) : 0);
    }
    for (const Pd of this.pads.values()) Pd.holo.rotation.y += dt * 1.5;
    // panel
    const el = this.el, ph = el.querySelector('.ph');
    if (N.result) ph.textContent = N.result === 'won' ? 'صمدت السينما' : 'سقط الباب';
    else ph.textContent = N.phase === 'build' ? `وقت البناء: ${Math.ceil(N.t)} · [F] عند الباب: ابدأ الآن` : `الموجة ${N.wave} من ${N.waves} · بقيت ${N.alive + N.queue.length} نسخة`;
    el.querySelector('.door u').style.width = (N.door.hp / N.door.maxHp * 100).toFixed(1) + '%';
    this.doorHit = Math.max(0, (this.doorHit || 0) - dt * 3); el.querySelector('.door').classList.toggle('hit', this.doorHit > 0.2);
    el.querySelector('.sc').textContent = `الخردة: ${N.scrap}`; this.flash = Math.max(0, (this.flash || 0) - dt * 2); el.querySelector('.sc').classList.toggle('no', this.flash > 0);
    if (N.event === 'bell') el.querySelector('.noise u').style.width = Math.min(100, N.noise / 90 * 100).toFixed(0) + '%';
    // the prompt on a pad
    let pr = '';
    if (P && !N.result) {
      for (const pd of N.pads) { if (pd.built) continue; if ((pd.p[0] - P.body.p[0]) ** 2 + (pd.p[2] - P.body.p[2]) ** 2 < 2.2 * 2.2) { const c = N.B[pd.kind].cost; pr = N.scrap >= c ? `[F] ابنِ ${NAME[pd.kind]} — ${c} خردة` : `${NAME[pd.kind]}: تحتاج ${c} خردة`; break; } }
      if (!pr && N.phase === 'build' && (N.door.p[0] - P.body.p[0]) ** 2 + (N.door.p[2] - P.body.p[2]) ** 2 < 36) pr = '[F] ابدأ الموجة الآن';
    }
    if (hud) hud.extPrompt = pr;
  }
  dispose() { this.g.scene.remove(this.root); this.el.remove(); }
}
