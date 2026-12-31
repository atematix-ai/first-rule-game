// The night search on screen: the drawers, safes and crates (they open and stay open), tonight's job, the
// dropped bags, the way home, and the search panel: time to dawn, the bag and its weight, what F would do here.
// Bodies and doors are instanced per kind, so fifty containers cost about twenty draws.
import { icon } from '../ui/icons.js';
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { color, uv, sin, time, smoothstep, length, float } from 'three/tsl';
import { bagKg, bagRoom, friendHurt, lootKg } from '../core/daynight.js';
import { RAID } from '../core/raid.js';
import { fromToken, kgOf, rarOf } from '../core/gear.js';
import { gearName } from '../ui/loopui.js';
import { FAST } from './fast.js';

const C = (h) => new THREE.Color(h);
function part(w, h, d, x, y, z, col, r = 0.02) { const g = new RoundedBoxGeometry(w, h, d, FAST.on ? 1 : 2, Math.min(r, w / 3, h / 3, d / 3)); g.translate(x, y, z); return paint(g, col); }
function cyl(r, h, x, y, z, col, axis = 'y') { const g = new THREE.CylinderGeometry(r, r, h, 14).toNonIndexed(); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(Math.PI / 2); g.translate(x, y, z); return paint(g, col); }
function paint(g, col) { const c = C(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
// each kind: body parts, door parts (in the hinge's own frame), the hinge and how it opens. Front = +z.
const M = { wood: [0.75, 0], metal: [0.42, 0.75], paint: [0.5, 0.15] };
const KIND = {
  crate: { m: 'wood', body: () => [part(1, 0.62, 0.8, 0, 0.31, 0, '#6a4a2c'), ...[-0.42, 0.42].map((x) => part(0.09, 0.66, 0.84, x, 0.33, 0, '#4a321c')), part(0.9, 0.02, 0.7, 0, 0.625, 0, '#1a120a')], door: () => [part(1.04, 0.1, 0.84, 0, 0.05, 0.42, '#7a5632'), part(0.12, 0.12, 0.88, 0, 0.06, 0.42, '#4a321c')], at: [0, 0.64, -0.42], open: [-1.9, 0, 0] },
  drawer: { m: 'wood', body: () => [part(1.1, 0.88, 0.5, 0, 0.44, -0.02, '#5c3a24'), part(1.16, 0.04, 0.58, 0, 0.9, 0, '#74492c'), part(1.0, 0.3, 0.02, 0, 0.2, 0.235, '#4c2f1c'), cyl(0.02, 0.05, 0, 0.2, 0.27, '#c8a050', 'z')], door: () => [part(1.0, 0.3, 0.42, 0, 0, -0.18, '#643f26'), cyl(0.02, 0.05, -0.2, 0, 0.05, '#c8a050', 'z'), cyl(0.02, 0.05, 0.2, 0, 0.05, '#c8a050', 'z')], at: [0, 0.62, 0.24], slide: 0.32 },
  fridge: { m: 'paint', body: () => [part(0.8, 1.8, 0.66, 0, 0.9, -0.04, '#c4c8c2', 0.05), part(0.66, 1.6, 0.02, 0, 0.9, 0.295, '#e8f0f0'), ...[0.5, 0.9, 1.3].map((y) => part(0.64, 0.02, 0.05, 0, y, 0.3, '#8a9494'))], door: () => [part(0.8, 1.78, 0.07, 0.4, 0, 0, '#d4d8d0', 0.03), part(0.04, 0.5, 0.05, 0.72, 0.1, 0.05, '#7a7e80')], at: [-0.4, 0.9, 0.34], open: [0, -1.9, 0] },
  shelf: { m: 'metal', body: () => [...[-0.87, 0.87].map((x) => part(0.05, 1.9, 0.48, x, 0.95, 0, '#5a6066')), ...[0.12, 0.6, 1.08, 1.56].map((y) => part(1.74, 0.04, 0.48, 0, y, 0, '#6c747a')), part(1.74, 1.8, 0.02, 0, 0.95, -0.23, '#3c4246')], door: () => [[-0.6, 0.2, '#b03a2a'], [-0.35, 0.16, '#3a7ab0'], [0.1, 0.22, '#c8a030'], [0.5, 0.18, '#4a8a4a']].flatMap(([x, h, c]) => [part(0.2, h, 0.2, x, 0.62 + h / 2, 0.02, c), part(0.2, h, 0.2, -x, 1.1 + h / 2, 0.02, c)]), at: [0, 0, 0], gone: 1 },
  cabinet: { m: 'paint', body: () => [part(1.0, 1.9, 0.4, 0, 0.95, -0.02, '#d8dcd8', 0.03), part(0.88, 1.7, 0.02, 0, 0.95, 0.185, '#9aa8a8')], door: () => [part(0.98, 1.86, 0.04, 0.49, 0, 0, '#e8ece8'), part(0.3, 0.1, 0.02, 0.49, 0.3, 0.025, '#c83030'), part(0.1, 0.3, 0.02, 0.49, 0.3, 0.025, '#c83030')], at: [-0.49, 0.95, 0.21], open: [0, -2.1, 0] },
  register: { m: 'metal', body: () => [part(0.5, 0.2, 0.5, 0, 1.15, 0, '#2c3034'), part(0.44, 0.18, 0.12, 0, 1.34, -0.14, '#3a4046'), part(0.36, 0.1, 0.01, 0, 1.35, -0.075, '#70d890'), part(0.4, 0.03, 0.2, 0, 1.26, 0.06, '#c8ccd0')], door: () => [part(0.46, 0.12, 0.4, 0, 0, -0.18, '#4a5056')], at: [0, 1.13, 0.26], slide: 0.28 },
  toolbox: { m: 'metal', body: () => [part(1.1, 0.9, 0.56, 0, 0.47, 0, '#9a2a1c', 0.03), ...[0.2, 0.42].map((y) => part(1.0, 0.18, 0.02, 0, y, 0.285, '#b83424')), ...[0.2, 0.42].map((y) => part(0.7, 0.02, 0.03, 0, y + 0.05, 0.3, '#c8ccd0'))], door: () => [part(1.0, 0.22, 0.46, 0, 0, -0.2, '#b83424'), part(0.7, 0.02, 0.03, 0, 0.05, 0.04, '#c8ccd0')], at: [0, 0.68, 0.27], slide: 0.34 },
  locker: { m: 'metal', body: () => [part(0.9, 1.95, 0.5, 0, 0.975, -0.02, '#4a5a44', 0.02), part(0.8, 1.8, 0.02, 0, 0.975, 0.235, '#1c241a')], door: () => [part(0.88, 1.9, 0.04, 0.44, 0, 0, '#5a6c52'), ...[0.6, 0.68, 0.76].map((y) => part(0.4, 0.02, 0.02, 0.44, y, 0.025, '#2c382a')), part(0.05, 0.2, 0.05, 0.78, 0, 0.03, '#c8ccd0')], at: [-0.44, 0.975, 0.25], open: [0, -1.8, 0] },
  safe: { m: 'metal', body: () => [part(0.8, 0.95, 0.68, 0, 0.475, -0.03, '#30363c', 0.04), part(0.6, 0.72, 0.02, 0, 0.475, 0.315, '#0c0e10')], door: () => [part(0.72, 0.84, 0.1, 0.36, 0, 0, '#464e56', 0.03), cyl(0.12, 0.06, 0.44, 0, 0.07, '#c8a050', 'z'), part(0.3, 0.03, 0.03, 0.44, 0, 0.11, '#c8ccd0')], at: [-0.36, 0.475, 0.34], open: [0, -1.9, 0] },
  drop: { m: 'metal', body: () => [part(1.4, 0.6, 1.0, 0, 0.32, 0, '#3a4a5a', 0.05), ...[-0.5, 0.5].map((x) => part(0.1, 0.64, 1.04, x, 0.33, 0, '#d8a020'))], door: () => [part(1.4, 0.24, 1.0, 0, 0.12, 0.5, '#4a5c70', 0.05), part(0.4, 0.04, 0.4, 0, 0.25, 0.5, '#ff6a3a')], at: [0, 0.62, -0.5], open: [-1.8, 0, 0] },
};
const TASK_COL = { radio: 0x5ad0ff, cut: 0xff6a3a, save: 0x7dff9a, raid: 0xff8a4a };
const VERB = { loot: 'ابحث في', secret: 'لوح مرتخٍ: اسحبه', home: '', task: { radio: 'خذ قطعة الراديو', cut: 'اقطع الهوائي', save: 'حرّر الناجي', raid: '' } };

export class ScavView {
  constructor(gfx, sim, fx, audio, hudRoot, pid, game) {
    this.g = gfx; this.sim = sim; this.V = sim.scav; this.fx = fx; this.audio = audio; this.pid = pid; this.game = game; this.root = new THREE.Group(); gfx.scene.add(this.root);
    this.op = new Map(); this.byKind = {}; this.o3 = new THREE.Object3D(); this.hinge = new THREE.Object3D(); this.o3.add(this.hinge);
    const mats = Object.fromEntries(Object.entries(M).map(([k, [r, m]]) => [k, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: r, metalness: m })])); this.mats = mats;
    for (const c of this.V.cs) (this.byKind[c.kind] ||= { list: [] }).list.push(c);
    for (const [k, B] of Object.entries(this.byKind)) {
      const K = KIND[k], n = B.list.length; B.K = K; B.body = new THREE.InstancedMesh(mergeGeometries(K.body()), mats[K.m], n); B.door = new THREE.InstancedMesh(mergeGeometries(K.door()), mats[K.m], n);
      for (const m of [B.body, B.door]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.root.add(m); } B.list.forEach((c, i) => this.pose(B, c, i, 0));
    }
    // the loose panel in front of each hidden room
    this.panels = this.V.secrets.map((s) => { const m = new THREE.Mesh(mergeGeometries([part(1.5, 2.4, 0.3, 0, 1.2, 0, '#8a7058'), ...[0.5, 1.1, 1.7].map((y) => part(1.4, 0.05, 0.36, 0, y, 0, '#5c4630')), part(0.25, 0.3, 0.2, -0.4, 0.68, 0, '#7a3a2a'), part(0.2, 0.22, 0.2, 0.3, 1.24, 0, '#3a5a7a')]), mats.wood); m.position.set(...s.p); m.castShadow = m.receiveShadow = true; this.root.add(m); return m; });
    // job markers and the way home: a soft ring on the ground
    const ring = (r, hex) => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); const d = length(uv().sub(0.5)).mul(2); m.colorNode = color(hex).mul(smoothstep(float(0.72), float(0.95), d).mul(float(1).sub(smoothstep(float(0.96), float(1), d)))).mul(sin(time.mul(2.5)).mul(0.12).add(0.3)); const o = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), m); o.renderOrder = 2; this.root.add(o); return o; };
    this.home = ring(this.V.home.r, 0xffc070); this.home.position.set(this.V.home.p[0], 0.04, this.V.home.p[2]);
    const tc = TASK_COL[this.V.task.id], tm = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5, emissive: tc, emissiveIntensity: 0.12 });
    const TG = { radio: () => [part(0.5, 0.3, 0.2, 0, 0.35, 0, '#303840'), cyl(0.09, 0.03, -0.12, 0.36, 0.11, '#c8ccd0', 'z'), cyl(0.012, 0.5, 0.2, 0.7, 0, '#c8ccd0'), part(0.6, 0.2, 0.4, 0, 0.1, 0, '#5c3a24')], cut: () => [cyl(0.07, 2.4, 0, 1.2, 0, '#6a727a'), part(0.5, 0.6, 0.35, 0, 0.3, 0, '#2c3238'), part(0.9, 0.05, 0.05, 0, 2.0, 0, '#c8ccd0'), part(0.6, 0.05, 0.05, 0, 2.25, 0, '#c8ccd0'), cyl(0.05, 0.1, 0, 2.45, 0, '#ff5a3a')], save: () => [part(1.4, 0.1, 0.25, 0, 0.6, 0.3, '#6a4a2c'), part(1.4, 0.1, 0.25, 0.1, 1.0, 0.32, '#6a4a2c'), part(0.5, 0.45, 0.4, 0, 0.25, 0, '#5a6a8a', 0.12), cyl(0.13, 0.24, 0, 0.62, 0, '#c89a78')], raid: () => [part(1.1, 0.35, 0.7, 0, 0.18, 0, '#3a4046', 0.05), cyl(0.05, 3.2, 0, 1.6, 0, '#7a828a'), part(0.9, 0.62, 0.04, 0.48, 2.8, 0, '#b83424', 0.01), part(0.5, 0.4, 0.4, -0.35, 0.52, 0, '#2c3238', 0.04), cyl(0.07, 0.12, 0, 3.26, 0, '#ff5a3a')] }[this.V.task.id];
    const tg = mergeGeometries(TG()); this.tasks = this.V.task.spots.map(() => { const G = new THREE.Group(), m = new THREE.Mesh(tg, tm), r = ring(0.9, tc); m.castShadow = true; r.position.y = 0.05; this.root.remove(r); G.add(m, r); this.root.add(G); return { G, m, r }; });
    if (this.V.raid) this.home.visible = false; const mk3 = (hex) => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicNodeMaterial({ color: hex, transparent: true, opacity: 0.85, depthTest: false, fog: false })); m.renderOrder = 9; m.visible = false; this.root.add(m); return m; };
    this.marks = this.V.raid ? this.V.task.spots.map(() => mk3(0xff8a4a)) : []; this.capM = this.V.raid ? mk3(0xff3a2a) : null; this.gM = this.V.task.id === 'save' ? mk3(0x7dff9a) : null;
    this.bagG = mergeGeometries([part(0.5, 0.55, 0.3, 0, 0.3, 0, '#5a5030', 0.1), part(0.36, 0.25, 0.12, 0, 0.22, 0.18, '#6a6040', 0.04)]); this.bags = new Map();
    const el = this.el = document.createElement('div'); el.className = 'scavp';
    el.innerHTML = '<div class="top"><small></small><b></b><div class="jb"></div><div class="lv"><i></i></div></div><div class="bagp"><div class="bh"><span>الحقيبة</span><em></em></div><i class="wg"><u></u></i><div class="its"></div><div class="st"></div></div><div class="sr"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="26"/><circle class="p" cx="30" cy="30" r="26"/></svg></div>';
    hudRoot.appendChild(el); this.q = Object.fromEntries(['.top small', '.top b', '.jb', '.lv', '.lv i', '.bh em', '.wg', '.wg u', '.its', '.st', '.sr', '.sr .p'].map((s) => [s, el.querySelector(s)])); this.txt = {};
    this.q['.top small'].textContent = `${this.V.raid ? 'هجوم النهار' : 'الليلة'} ${this.V.day}، ${this.V.raid ? sim.D.city.places.find((p) => p.id === this.V.plan.place)?.name || '' : this.V.plan.name}`;
  }
  set(k, v) { if (this.txt[k] !== v) { this.txt[k] = v; this.q[k].textContent = v; } }
  pose(B, c, i, a) { // a: 0 closed .. 1 open
    const o = this.o3, h = this.hinge, K = B.K, up = c.kind === 'drop' ? (c.state === 3 ? -50 : Math.max(0, c.fall || 0) * 14) : 0; o.position.set(c.p[0], c.p[1] + up, c.p[2]); o.rotation.set(0, c.yaw, 0); h.position.set(...K.at); h.rotation.set(0, 0, 0); h.scale.setScalar(K.gone ? Math.max(0.001, 1 - a) : 1);
    if (K.open) h.rotation.set(K.open[0] * a, K.open[1] * a, K.open[2] * a); if (K.slide) h.position.z += K.slide * a;
    o.updateMatrixWorld(true); B.body.setMatrixAt(i, o.matrixWorld); B.door.setMatrixAt(i, h.matrixWorld); B.body.instanceMatrix.needsUpdate = B.door.instanceMatrix.needsUpdate = true;
  }
  names(got) { const D = this.sim.D; return Object.entries(got).map(([k, n]) => (k.includes(':') ? `<span style="color:${D.gear.rarity[rarOf(D, fromToken(D, k))].color}">${gearName(D, k)}</span>` : `${D.loot.items[k]?.name || k} ×${n}`)); }
  onEvent(ev, hud) {
    const A = this.audio, me = ev.who === this.pid, F = this.fx;
    switch (ev.t) {
      case 'loot': A.play(ev.kind === 'safe' ? 'crash' : 'mantle', ev.p, { vol: ev.kind === 'safe' ? 0.35 : 0.6, rate: 1.2 }); if (me) { const N = this.names(ev.got || {}); for (const n of N) hud?.feed(`<b>${n}</b>`, 'combo'); if (N.length) A.play('pickup', null, { vol: 0.5 }); if (ev.full) hud?.feed('الحقيبة ممتلئة. أفرغها عند باب السينما'); } break;
      case 'secret': A.play('creak', ev.p, { vol: 1 }); F.puff([ev.p[0], ev.p[1] + 0.6, ev.p[2]], 8, [0.5, 0.45, 0.38], 1.2, 0.8, 2); hud?.flash('مخزن مخفي!', 2); break;
      case 'taskp': A.play('goal', null, { vol: 0.6 }); if (ev.id === 'raid') hud?.message(`<b>النقطة لكم</b><small>${ev.k} من ${ev.n}</small>`, 2.4); else if (ev.n > 1) hud?.flash(`${this.V.task.name}: ${ev.k} من ${ev.n}`, 2); break;
      case 'taskdone': A.play('reward', null, { vol: 0.8 }); hud?.message(`<b>${ev.id === 'save' ? 'الناجي معكم. أوصله إلى السينما' : ev.id === 'raid' ? 'سقط القائد. حُرّر المكان' : 'اكتملت مهمة الليلة'}</b><small>+${ev.pay} شظية</small>`, 3); break;
      case 'note': { const N = this.sim.D.quests.notes.find((x) => x.id === ev.id); A.play('mantle', ev.p, { vol: 0.5, rate: 1.4 }); if (N) { const d = this.noteEl ||= this.el.appendChild(document.createElement('div')); d.className = 'nt on'; d.textContent = ''; const b = document.createElement('b'), p = document.createElement('p'); b.textContent = N.name; p.textContent = N.t; d.append(b, p); this.noteT = 5 + N.t.length * 0.05; } } break;
      case 'storyon': A.play('goal', null, { vol: 0.7 }); hud?.message(`<b>${this.V.tale.q.S.goal}</b><small>ابقَ قربه. ابتعادك يوقف العمل</small>`, 3); break;
      case 'storydone': { const q = this.V.tale.q; A.play('reward', null, { vol: 0.8 }); hud?.message(`<b>${q.S.item}</b><small>حكاية «${q.Q.name}». عُد قبل الفجر</small>`, 3); this.lines = q.S.say.map((l) => [...l]); this.lineT = 1.6; } break;
      case 'supply': A.play('thunder', null, { vol: 0.5 }); F.flashLight([ev.p[0], 6, ev.p[2]], 0xff6a3a, 10, 40, 1.5); hud?.message('<b>إمداد للنظام سقط في الحي</b><small>غنيّ، ومحروس</small>', 3); break;
      case 'hunt': A.play('boss_bell_voice', null, { vol: 0.7 }); hud?.message('<b>فرقة صيد تبحث عنك</b>', 2.6); break;
      case 'captain': hud?.message('<b>القائد قادم ليستردّ النقاط</b><small>أسقطه ويصير المكان لكم</small>', 3.2, 'big'); break;
      case 'guestdown': A.play('rule_warn', null, { vol: 0.7 }); hud?.message('<b>سقط الناجي!</b><small>أنعشه قبل فوات الأوان</small>', 3); break;
      case 'guestup': hud?.flash('نهض الناجي', 1.6); break;
      case 'guestlost': A.play('sting_lose', null, { vol: 0.5 }); hud?.message('<b>لم ننقذه في الوقت</b>', 3); break;
      case 'guesthome': A.play('reward', null, { vol: 0.8 }); hud?.message('<b>وصل الناجي إلى السينما</b><small>ينضمّ إلى المقر إن عدتم قبل الفجر</small>', 3); break;
      case 'weather': hud?.message({ rain: '<b>بدأ المطر</b><small>يخفي صوتك ويقصّر نظرهم</small>', fog: '<b>نزل الضباب</b><small>لا يرونك من بعيد، ولا تراهم</small>', clear: '<b>صفت السماء</b><small>صاروا يرون أبعد</small>' }[ev.id], 3); break;
      case 'wary': if (this.sim.time - (this.waryT || -99) > 20) { this.waryT = this.sim.time; hud?.feed(ev.k === 'body' ? 'وجدوا واحدًا سقط، وبدأوا البحث' : 'لاحظوا ما فتحته، وبدأوا البحث'); } break;
      case 'dawnwarn': if (ev.raid) { A.play('bell_toll', null, { vol: 0.5 }); hud?.message(`<b>${ev.s >= 60 ? 'بقيت دقيقة' : 'بقيت ثلاثون ثانية'} على وصول المدد</b>`, 2.6); break; } A.play('bell_toll', null, { vol: 0.5 }); hud?.message(ev.s >= 60 ? `<b>${ev.s === 120 ? 'بقيت دقيقتان' : 'بقيت دقيقة'} على الفجر</b>` : '<b>الفجر يقترب. عُد الآن!</b>', 2.6); break;
      case 'dawn': A.play('wave', null, { vol: 0.9 }); hud?.message('<b>طلع الفجر</b><small>الباب يُغلق بعد دقيقة</small>', 3.5, 'big'); break;
      case 'bagdrop': if (me) hud?.feed('سقطت حقيبتك حيث وقعت'); break;
      case 'bagback': if (me) { A.play('pickup', null, { vol: 0.6 }); hud?.feed('استعدت الحقيبة'); } break;
      case 'stored': if (me) { A.play('reward', null, { vol: 0.5, rate: 1.2 }); hud?.flash('وصلت الغنائم إلى المخزن', 1.8); } break;
      case 'leaving': hud?.flash('الباب يُفتح. قفوا عنده', 2); break;
      case 'lost': if (this.sim.time - (this.lostT || -9) > 6) { this.lostT = this.sim.time; hud?.feed('فقدوا أثرك'); } break;
    }
  }
  update(dt, hud) {
    const V = this.V, P = this.sim.player(this.pid), S = this.sim, L = S.D.loot;
    for (const B of Object.values(this.byKind)) B.list.forEach((c, i) => { const want = c.state === 1 || c.state === 2 ? 1 : 0, a = this.op.get(c) ?? 0, moving = c.kind === 'drop' && (c.fall > 0 || this.txt['d' + c.i] !== c.state); if (a !== want || moving) { if (this.sim.net && c.kind === 'drop' && this.txt['d' + c.i] === 3 && c.state === 0) c.fall = 1.5; this.txt['d' + c.i] = c.state; const b = a < want ? Math.min(want, a + dt * 2.6) : Math.max(want, a - dt * 2.6); this.op.set(c, b); if (this.sim.net && c.fall > 0) c.fall -= dt; this.pose(B, c, i, 1 - (1 - b) ** 3); } });
    V.secrets.forEach((s, i) => { const m = this.panels[i]; if (s.open && m.position.x < s.p[0] + 1.6) m.position.x = Math.min(s.p[0] + 1.6, m.position.x + dt * 1.6); });
    this.tasks.forEach((t, i) => { const s = V.task.spots[i]; if (!s) return; t.G.position.set(...s.p); t.r.visible = !s.done; t.m.visible = V.task.id === 'cut' || !!V.raid || !s.done; if (V.raid) { t.r.scale.setScalar(RAID.r / 0.9 * (s.on === 2 ? 1 : 1 - (s.k || 0) * 0.6)); const m = this.marks[i]; m.visible = !s.done; m.position.set(s.p[0], s.p[1] + 4.1 + Math.sin(S.time * 2 + i) * 0.12, s.p[2]); m.rotation.y += dt * 1.5; } if (V.task.id === 'cut') t.m.rotation.z += ((s.done ? 0.9 : 0) - t.m.rotation.z) * Math.min(1, dt * 3); });
    const seen = new Set(); for (const b of V.bags) { seen.add(b.id); if (!this.bags.has(b.id)) { const m = new THREE.Mesh(this.bagG, this.mats.wood); m.position.set(...b.p); m.castShadow = true; this.root.add(m); this.bags.set(b.id, m); } } for (const [id, m] of this.bags) if (!seen.has(id)) { this.root.remove(m); this.bags.delete(id); }
    // the panel
    const t = Math.max(0, V.t), late = V.phase === 'late'; this.set('.top b', `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`); this.q['.top b'].className = late || t < 60 ? 'hurry' : ''; const done = V.task.spots.filter((s) => s.done).length;
    this.escort(dt, P); this.set('.jb', V.raid ? this.raidText(P) : V.guest ? this.guestText() : V.task.done ? 'اكتملت مهمة الليلة' : `${V.task.name}${V.task.spots.length > 1 ? ` · ${done} / ${V.task.spots.length}` : ''}`);
    this.q['.lv'].classList.toggle('on', V.calling); if (V.calling) this.q['.lv i'].style.width = (V.out * 100).toFixed(0) + '%';
    const B = P?.bag || {}, LT = P?.loot || [], kg = bagKg(S.D, B) + lootKg(S.D, LT), room = P ? bagRoom(S.D, P) : L.bag; this.set('.bh em', `${kg.toFixed(1)} / ${room} كغ`); this.q['.wg u'].style.width = Math.min(100, kg / room * 100).toFixed(0) + '%'; this.q['.wg'].classList.toggle('full', kg > room - 1);
    this.set('.its', Object.entries(B).filter(([, n]) => n > 0)
      .map(([k, n]) => `${L.items[k].name} ${n}`).concat(LT.length ? [`عتاد ${LT.length}`] : []).join(' · ') || 'فارغة'); if (this.bagV && this.bagK !== (this.bagK = JSON.stringify([B, LT]))) this.drawBag(P);
    const st = Object.entries(P?.store || {}).filter(([, n]) => n > 0).map(([k, n]) => `${L.items[k].name} ${n}`).concat(P?.kept?.length ? [`عتاد ${P.kept.length}`] : []).join(' · '); this.set('.st', st ? 'في المخزن: ' + st : '');
    if (V.raid) this.set('.st', `سقطات الفريق: ${V.raid.falls} من ${RAID.lives}`);
    this.tales(dt, hud, P); const n = P && P.alive && !P.down && !V.result ? V.near(P) : null; let pr = '';
    if (n) pr = n.kind === 'loot' ? `[F] ${VERB.loot} ${n.o.C.name}${n.o.state === 2 ? ' (بقيت أشياء)' : ''}${n.o.C.noise > 15 ? ' — صوته عالٍ' : ''}` : n.kind === 'secret' ? `[F] ${VERB.secret}` : n.kind === 'note' ? `[F] اقرأ: ${n.o.N.name}` : n.kind === 'story' ? `[F] ${n.o.S.kind === 'hold' ? 'شغّل' : 'خذ'} ${n.o.S.item}` : n.kind === 'guest' ? '[F] أنعش الناجي' : n.kind === 'task' ? `[F] ${VERB.task[V.task.id]}` : V.load(P) ? '[F] ضع الغنائم في المخزن' : '[F] أنهِ الليلة وادخل السينما';
    if (!pr && P?.alive && !P.down && !V.result && P.bag?.med > 0) { const Q = friendHurt(S, P); if (Q) pr = `[H] ضمّد ${Q.isGuest ? 'الناجي' : Q.char?.name || 'رفيقك'}`; }
    this.q['.sr'].classList.toggle('on', (P?.useP || 0) > 0.01); this.q['.sr .p'].style.strokeDashoffset = (163.4 * (1 - (P?.useP || 0))).toFixed(1);
    if (hud) hud.extPrompt = pr;
  }
  raidText(P) {
    const V = this.V, sp = V.task.spots, n = sp.filter((s) => s.done).length; if (V.task.done) return 'حُرّر المكان'; if (V.raid.cap != null) return 'أسقط القائد';
    const near = sp.find((s) => !s.done && s.on), far = P && sp.filter((s) => !s.done).map((s) => Math.hypot(s.p[0] - P.body.p[0], s.p[2] - P.body.p[2])).sort((a, b) => a - b)[0];
    return near ? (near.on === 2 ? 'أبعدهم عن النقطة أولًا' : `اثبت هنا: ${Math.floor(near.k * 100)}%`) : `النقاط: ${n} من ${sp.length}، والأقرب على ${Math.round(far || 0)} م`;
  }
  guestText() { const g = this.V.guest; return g.state === 1 ? `أوصل الناجي إلى السينما، صحته ${Math.ceil(g.hp)}` : g.state === 2 ? `الناجي ساقط! أنعشه خلال ${Math.ceil(g.downT)} ث` : g.state === 3 ? 'وصل الناجي إلى السينما' : 'فقدنا الناجي'; }
  // a light over the captain, and over the rescued person when they are hurt or far behind
  escort(dt, P) {
    const V = this.V, g = V.guest; if (this.capM) { const c = V.raid.cap != null && this.sim.enemies.find((e) => e.id === V.raid.cap && e.alive); this.capM.visible = !!c; if (c) { this.capM.position.set(c.body.p[0], c.body.p[1] + 2.7, c.body.p[2]); this.capM.rotation.y += dt * 2; } }
    if (this.gM) { const far = g && P ? Math.hypot(g.body.p[0] - P.body.p[0], g.body.p[2] - P.body.p[2]) : 0; this.gM.visible = !!g && (g.state === 2 || (g.state === 1 && far > 9)); if (g) { this.gM.position.set(g.body.p[0], g.body.p[1] + 2.15, g.body.p[2]); this.gM.rotation.y += dt * 2; } }
  }
  // tonight's story and the two notes: a thing on a crate, a light above it, a line under the job
  tales(dt, hud, P) {
    const T = this.V.tale, q = T.q; if (!this.tg) {
      const glow = (hex) => new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1, emissive: hex, emissiveIntensity: 0.25 }), mark = (hex, s) => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(s), new THREE.MeshBasicNodeMaterial({ color: hex, transparent: true, opacity: 0.85, depthTest: false, fog: false })); m.renderOrder = 9; return m; };
      this.tg = { notes: T.notes.map((n) => { const G = new THREE.Group(), m = new THREE.Mesh(mergeGeometries([part(0.5, 0.5, 0.42, 0, 0.25, 0, '#5c3a24'), part(0.24, 0.015, 0.32, 0, 0.51, 0, '#e8dfc8', 0.004)]), glow(0x6a5a30)); m.castShadow = true; G.add(m); G.position.set(...n.p); this.root.add(G); return G; }) };
      if (q) { const G = this.tg.q = new THREE.Group(); if (q.S.kind !== 'hunt') { const m = new THREE.Mesh(mergeGeometries(q.S.kind === 'hold' ? [part(1.1, 0.95, 0.6, 0, 0.48, 0, '#38424a', 0.04), part(0.5, 0.34, 0.03, -0.2, 0.72, 0.31, '#8fd8c8'), ...[0, 1, 2].map((i) => cyl(0.04, 0.04, 0.2 + i * 0.12, 0.62, 0.32, '#d8a040', 'z')), cyl(0.015, 1.1, 0.45, 1.45, -0.15, '#c8ccd0')] : [part(0.6, 0.5, 0.5, 0, 0.25, 0, '#5c3a24'), part(0.42, 0.1, 0.3, 0, 0.56, 0, '#a8742c', 0.03), part(0.08, 0.11, 0.31, 0, 0.56, 0, '#6a4018')]), glow(0x2a1808)); m.castShadow = true; G.add(m); } G.add(this.tg.mk = mark(0xffb84a, 0.09)); this.root.add(G); }
      const s = this.taleEl = document.createElement('div'); s.className = 'tl'; this.el.querySelector('.top').append(s);
    }
    T.notes.forEach((n, i) => { this.tg.notes[i].children[0].scale.setScalar(1); this.tg.notes[i].visible = !n.got; });
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.noteEl.classList.remove('on');
    if (this.lines?.length && (this.lineT -= dt) <= 0) { const [who, text] = this.lines.shift(); hud?.onEvent({ t: 'say', who: { layla: 'ليلى', salim: 'سليم', nour: 'نور', yassin: 'ياسين' }[who], text }); this.lineT = 1 + text.length * 0.08; }
    if (!q) return; const G = this.tg.q; G.position.set(...q.p); G.visible = q.st < 2 || q.S.kind === 'hold'; this.tg.mk.visible = q.st < 2 && (!P || q.S.kind === 'hunt' || Math.hypot(q.p[0] - P.body.p[0], q.p[2] - P.body.p[2]) > 3); this.tg.mk.position.y = (q.S.kind === 'hunt' ? 2.5 : 1.7) + Math.sin(this.sim.time * 2) * 0.08; this.tg.mk.rotation.y += dt * 1.5;
    const d = P ? Math.round(Math.hypot(q.p[0] - P.body.p[0], q.p[2] - P.body.p[2])) : 0, t = q.st === 2 ? (q.S.kind === 'hold' ? `${q.S.item}: تمّ. عُد قبل الفجر` : `${q.S.item}: معك. عُد به`) : q.st === 1 ? (q.on ? `${q.S.item}: ${Math.ceil(q.t)} ث` : `${q.S.item}: ارجع إليه (${Math.ceil(q.t)} ث)`) : `${q.S.goal} · ${d} م`; if (this.txt.tl !== t) this.taleEl.textContent = this.txt.tl = t;
  }
  // the bag, opened with Tab: what is in it, its weight, and dropping things to make room
  bag(on, drop) { if (on === !!this.bagV) return; if (!on) { this.bagV.remove(); this.bagV = null; return; } this.dropF = drop; this.bagV = document.createElement('div'); this.bagV.className = 'bagv'; this.bagV.append(document.createElement('div')); document.getElementById('hudroot').append(this.bagV); this.bagK = ''; this.drawBag(this.sim.player(this.pid)); }
  drawBag(P) {
    const D = this.sim.D, E = this.bagV.firstChild, mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }; E.textContent = ''; if (!P) return;
    const kg = bagKg(D, P.bag || {}) + lootKg(D, P.loot || []), room = bagRoom(D, P), H = mk('header'), W = mk('div', 'wt'), bar = mk('i'), G = mk('div', 'tiles'), u = mk('u'); u.style.width = Math.min(100, kg / room * 100) + '%'; bar.append(u); W.append(mk('b', '', kg.toFixed(1)), mk('span', '', `من ${room} كغ`), bar); W.classList.toggle('full', kg > room - 1);
    const shut = mk('button', 'shut', 'أغلق'); shut.onclick = () => dispatchEvent(new Event('bagclose')); H.append(mk('h3', '', 'الحقيبة'), W, shut); E.append(H, G);
    const tile = (k, name, w, use, art, col, n) => { const r = mk('div', 'tile'); if (col) r.style.setProperty('--r', col); r.append(art); if (n > 1) r.append(mk('em', '', n)); r.append(mk('b', '', name), mk('small', '', use || ''), mk('span', 'kg', w.toFixed(1) + ' كغ')); const x = mk('button', '', 'ارمِه'); x.setAttribute('aria-label', `ارمِ ${name}`); x.onclick = () => this.dropF(k); r.append(x); G.append(r); };
    for (const t of P.loot || []) { const it = fromToken(D, t), q = D.gear.rarity[rarOf(D, it)], i = mk('img'); i.src = `./assets/ui/gear/${it.id}.webp`; i.alt = ''; tile(t, gearName(D, t), kgOf(D, it), q.name, i, q.color, 1); }
    for (const [k, n] of Object.entries(P.bag || {})) if (n > 0) tile(k, D.loot.items[k].name, D.loot.items[k].kg * n, D.loot.items[k].use, icon(k), null, n);
    if (!G.children.length) G.append(mk('p', 'none', 'الحقيبة فارغة. فتّش الأدراج والخزائن والصناديق في الأماكن المفتوحة.')); E.append(mk('footer', '', 'ما ترميه يبقى على الأرض، ويمكن لغيرك أن يأخذه.'));
  }
  dispose() { this.bagV?.remove(); this.g.scene.remove(this.root); this.root.traverse((o) => { o.geometry?.dispose?.(); }); this.el.remove(); }
}
