// Static level visuals built from the sim's level boxes (merged per material = few draw calls),
// plus sky, sun, city backdrop and dynamic props (barrels). Reads sim state only.
import { FAST, fastWindows } from './fast.js';
import { buildInstCity, buildInstStreet, cityReset, cityTick, oldCity, reskinned, SHOPWORDS } from './cityinst.js';
import * as THREE from 'three/webgpu';
import { lodOrder, lodTick } from './lod.js';
import { shadeReset } from './contact.js';
import { beamReset, beamTick, searchlights } from './beams.js';
import { nightSky, nightFloor } from './nightglow.js';
import { streetLook } from './wetstreet.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cameraPosition, color, vec3, vec2, float, mix, smoothstep, normalWorld, positionWorld, floor, fract, mx_noise_float, mx_fractal_noise_float, step, uniform, time, sin, uv, abs, max, oneMinus, positionLocal, vertexColor, texture, hash, instanceIndex, attribute, normalize, length, atan, clamp } from 'three/tsl';
import { mat, glowMat, glowVC, ENV, interiorWindows, facadeMat } from './mats.js';
import { setWetLamps, balance } from './real.js';
import { DECO, Kit, NeonAtlas, signDeco } from './decos.js';
import { SKIES, buildSkyPreset } from './skies.js';
import { openSky, skyOver } from './shelter.js';
import { DRIZZLE, newRain, rainReset, rainStart, rainSwitch } from './rain.js';
import { mirrorPlaces } from './mirrors.js';
import { shadowSetup, shadowFollow, recvScan } from './shadows.js';
import { defineUp, upOn } from './upgrades.js';
defineUp('halllight', '20 · نور السينما', { desc: 'ضوء دافئ هادئ يملأ صالة المقر، فتظهر المحطات والناس.' });
import { setGrade } from './gfx.js';
import { DECO2 } from './decos2.js';
import { DECO3 } from './decos3.js';
import { DECO4 } from './decos4.js';
import { DECO5 } from './decos5.js';
import { DECO6 } from './decos6.js';
import { DECO7 } from './decos7.js';
import { DECO8 } from './decos8.js';
import { buildWalls, dressed, swapWall, wallsTick } from './facades.js';
import { sea as seaWaves, cityGround } from './waters.js';
import { dressDoors, swings, swing } from './doors.js';
import { volumeLook, volumeTick } from './volume.js';
Object.assign(DECO, DECO2, DECO3, DECO4, DECO5, DECO6, DECO7, DECO8);
// meshes that belong to one upgrade switch: shown or hidden with it
const UPMESH = {};
defineUp('street', '17 · تفاصيل المباني', { desc: 'أطر الأبواب والنوافذ والزجاج المكسور والأفاريز والمواسير ووحدات التكييف في أماكن الليل', onChange: (on) => { for (const m of UPMESH.street || []) m.visible = on; } });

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
    this.look = sim.level.data.look || {}; this.night = !!SKIES[this.look.sky]; this.skyId = nightSky(this.look.sky); gfx.scene.userData.nightK = nightFloor(this.skyId); // upgrade 47
    volumeLook(this.skyId, this.look.air); // upgrade 10: how much air this place has
    ENV.wet.value = +this.look.wet || 0; streetLook(this.look, sim.level.id || sim.level.data.id);
    this.atlas = new NeonAtlas(); this.mcache = {}; this.groups = {}; this.anims = []; this.emitters = [];
    beamReset(); shadeReset(); cityReset(); this.buildSky(); this.buildStatic(); this.buildDecos(); this.buildCity(); this.buildProps();
    mirrorPlaces(this.sim.level.parts);
    const drz = DRIZZLE[this.sim.level.id || this.sim.level.data.id] || 0; rainReset(gfx); if (this.look.rain || this.look.rainLater || drz) this.buildRain(drz); this.dry = !this.look.rain && !!this.look.rainLater; if (this.dry) this.rain.visible = false; // upgrade 51
    this.atlas.draw();
    shadowSetup(this); // upgrade 6, once everything that casts exists
    gfx.sun = this.sun; // upgrade 7 keeps its shadow map still while it draws the mirror view
  }
  buildSky() {
    if (this.night) return this.buildNight();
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
    S.fog = new THREE.FogExp2(0x3a2a30, 0.009); S.fogNode = null; setGrade();
    // environment for PBR reflections
    S.userData.amb = { sky: [0.35, 0.24, 0.24], gnd: [0.4, 0.2, 0.12], I: 0.6 };
    if (!FAST.on) try {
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
    for (const s of this.sim.level.spaces) for (const l of s.lights.slice(0, 12)) {
      const L = new THREE.PointLight(l.color, l.intensity, l.range, 1.6); L.position.set(...l.p); S.add(L); l.obj = L;
    }
  }
  // night rain: low clouds lit orange from below by the city, a cold moon behind them, lightning
  buildNight() {
    const g = this.g, S = g.scene;
    const R = buildSkyPreset(this, this.skyId);
    this.sky = R.sky; this.lightning = R.lightning; this.skyTint = R.tint; this.hemi = R.hemi; this.sun = R.sun; this.sunOff = R.sunOff; this.hemiBase = R.hemiBase; if (this.look?.fill) S.add(this.fill = new THREE.HemisphereLight(0xffd9ac, 0x5a3c28, upOn('halllight') ? this.look.fill : 0)); // a lived-in hall: soft light everywhere, whatever the sky does
    // a pool of point lights follows the camera and takes the nearest level lamps (shader cost stays flat)
    this.levelLights = this.sim.level.spaces.flatMap((s) => s.lights);
    this.pool = []; for (let i = 0; i < Math.min(8, g.q.maxLights); i++) { const P = new THREE.PointLight(0xffffff, 0, 10, 1.6); S.add(P); this.pool.push(P); }
    this.poolT = 0;
  }
  buildStatic() {
    const groups = {};
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const PL = ['#c9b48f', '#b9c2b8', '#c7a79a', '#d8d2c4', '#8fa3b3', '#c99a6a'].map((c) => new THREE.Color(c));
    this.groupBoxes = {}; const walls = [], swap = {};
    for (const b of this.sim.level.parts) {
      if (b.visualOnly) continue;
      if (b.sign) { (this.groupBoxes[b.grp] ||= []).push(b); continue; }
      if (b.mat === 'inv') continue;
      if (b.grp) { (this.groupBoxes[b.grp] ||= []).push(b); continue; }
      let k = b.mat || 'concrete';
      // upgrade 15: tall outdoor brick walls in the five districts take the windowed brick (live switch inside it)
      if (k === 'brick' && b.hy * 2 >= 7 && /^d[1-5]$/.test(this.sim.level.data.id || '')) k = 'brickwin';
      let geo;
      if (b.ramp) geo = wedge(b.hx * 2, b.hy * 2, b.hz * 2);
      else if (b.mat === 'rail') { this.addRail(b); continue; }
      else if (b.mat === 'crate' || b.mat === 'container') geo = new RoundedBoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2, 2, Math.min(0.06, b.hx * 0.2));
      else geo = new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2);
      geo = geo.index ? geo.toNonIndexed() : geo;
      for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a);
      q.setFromAxisAngle(up, b.yaw || 0); m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(1, 1, 1));
      geo.applyMatrix4(m4); this.tint(geo, b, PL);
      // upgrade 39: the same wall twice, with drawn windows (as before) and plain, with built ones
      const D = dressed(b, this.sim.level); if (D) { walls.push({ b, d: D }); if (D.mat !== k) { (swap[k + '|0'] ||= []).push(geo); (swap[D.mat + '|1'] ||= []).push(geo.clone()); continue; } }
      (groups[reskinned(b, this.sim.level.data.id) ? k + '|old' : k] ||= []).push(geo);
      if (b.mat === 'container') this.containerTrim(b);
    }
    for (const [k, list] of Object.entries(groups)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat(k.split('|')[0]));
      mesh.castShadow = k !== 'asphalt'; mesh.receiveShadow = true; this.root.add(mesh); if (k.endsWith('|old')) oldCity(mesh);
    }
    buildWalls(this, walls);
    for (const [key, list] of Object.entries(swap)) { const [k, n] = key.split('|'), mesh = new THREE.Mesh(mergeGeometries(list), mat(k)); mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh); swapWall(mesh, n === '1'); }
  }
  tint(geo, b, PL) {
    const sh = b.shade ?? (Math.abs(Math.sin(b.x * 12.9 + b.z * 78.2) * 43758) % 1);
    const c = b.col ? new THREE.Color(b.col).multiplyScalar(0.94 + sh * 0.1) : b.mat === 'plaster' ? PL[Math.floor(sh * PL.length) % PL.length] : new THREE.Color().setScalar(b.mat === 'brick' ? 0.82 + sh * 0.25 : 0.9 + sh * 0.12);
    const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  // material for a deco key (vertex-coloured), cached
  dmat(k) {
    if (this.mcache[k]) return this.mcache[k];
    let m;
    const brokenFlicker = () => { const h = hash(floor(positionWorld.x).add(floor(positionWorld.z).mul(13.0))); return mix(float(1), step(0.25, hash(floor(time.mul(11)).add(h.mul(100)))), step(0.8, h)); };
    if (k === 'glow') m = glowVC(3);
    else if (k === 'face') { m = glowVC(1.5, false); }
    else if (k === 'neon') { m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); m.colorNode = vertexColor().xyz.mul(texture(this.atlas.tex).a.mul(5)).mul(brokenFlicker()); }
    else if (k === 'neonsoft') { m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.colorNode = vertexColor().xyz.mul(1.6); m.opacityNode = texture(this.atlas.tex).a; }
    else if (k === 'fire') m = fireMat();
    else if (k === 'shaft') { // a light shaft: additive, bright where you look across it, faint edge-on, dust drifting through
      m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
      const v = positionWorld.sub(cameraPosition).normalize(), across = normalWorld.dot(v).abs();
      const dust = mx_fractal_noise_float(positionWorld.mul(0.9).add(vec3(time.mul(0.05), time.mul(0.12), 0)), 3, 2, 0.5).mul(0.5).add(0.55);
      const along = smoothstep(0.0, 0.25, uv().y).mul(smoothstep(1.0, 0.8, uv().y)); // fades at the lamp (no bar of light at the apex) and at the far end
      m.colorNode = vertexColor().xyz.mul(across.pow(2.2)).mul(dust).mul(along).mul(0.16);
    }
    else m = mat(k);
    return (this.mcache[k] = m);
  }
  // decorations: static ones merge per material; grouped ones (things that fall, open, slide) get their own object
  buildDecos() {
    for (const k in UPMESH) UPMESH[k].length = 0;
    const buckets = {}, gparts = {}, A = this.atlas, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const push = (d, K) => {
      if (d.pitch || d.roll) q.setFromEuler(new THREE.Euler(d.pitch || 0, d.yaw || 0, d.roll || 0, 'YXZ')); else q.setFromAxisAngle(up, d.yaw || 0);
      m4.compose(new THREE.Vector3(d.x, d.y, d.z), q, new THREE.Vector3(1, 1, 1));
      for (const p of K.parts) { p.g.applyMatrix4(m4); if (d.off) p.off = true; if (d.grp) (gparts[d.grp] ||= []).push(p); else (buckets[d.up ? p.m + '|' + d.up : p.m] ||= []).push(p.g); }
    };
    const signs = [];
    for (let d of this.sim.level.parts) {
      if (!d.visualOnly || !DECO[d.kind]) continue;
      if (d.kind === 'neon' && !d.grp && SHOPWORDS.has(d.text)) { signs.push(d); d = { ...d, up: 'oldsign' }; } // upgrade 44 gives each shop a name of its own
      const K = new Kit(); try { DECO[d.kind](K, d, A); } catch (e) { console.warn('deco', d.kind, e); continue; }
      push(d, K);
      if (d.kind === 'stallburn') this.emitters.push({ p: [d.x, d.y + 0.5, d.z], kind: 'fire', r: 1.2 });
      // street lamps throw a cone of light into the rain/fog at night (not by day)
      if (d.kind === 'pole' && !['port_day', 'dusty_day', 'grey_day'].includes(this.skyId)) { const S = new Kit(); DECO.lampshaft(S, { h: 6.0, r: 2.3, col: '#ffcf90' }); for (const p of S.parts) p.g.translate(1.3, 6.1, 0); push(d, S); }
      if (d.kind === 'clockface') this.clockFace = d;
      if (d.far) this.farDeco = d;
    }
    // grouped collision boxes (gates, slabs, signs) + their decos
    const PL = ['#c9b48f', '#b9c2b8', '#c7a79a', '#d8d2c4', '#8fa3b3', '#c99a6a'].map((c) => new THREE.Color(c));
    for (const [name, list] of Object.entries(this.groupBoxes)) for (const b of list) {
      if (b.sign) { const K = new Kit(); signDeco(K, b, A); push({ x: b.x, y: b.y, z: b.z, yaw: b.yaw, grp: name }, K); continue; }
      let geo = b.ramp ? wedge(b.hx * 2, b.hy * 2, b.hz * 2) : new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2);
      geo = geo.index ? geo.toNonIndexed() : geo; this.tint(geo, b, PL);
      q.setFromAxisAngle(up, b.yaw || 0); m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(1, 1, 1)); geo.applyMatrix4(m4);
      (gparts[name] ||= []).push({ g: geo, m: b.mat, off: b.off });
    }
    for (const [key, list] of Object.entries(buckets)) {
      const [k, up1] = key.split('|'), mesh = new THREE.Mesh(mergeGeometries(list), this.dmat(k)); if (up1 === 'oldsign') oldCity(mesh); else if (up1) { mesh.visible = upOn(up1); (UPMESH[up1] ||= []).push(mesh); } mesh.castShadow = !['glow', 'neon', 'neonsoft', 'fire', 'face', 'fabric', 'shaft'].includes(k); mesh.receiveShadow = true; this.root.add(mesh);
    }
    for (const [name, parts] of Object.entries(gparts)) {
      const box = new THREE.Box3(); for (const p of parts) { p.g.computeBoundingBox(); box.union(p.g.boundingBox); }
      const pivot = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
      const obj = new THREE.Group(); obj.position.copy(pivot); const by = {};
      for (const p of parts) { p.g.translate(-pivot.x, -pivot.y, -pivot.z); (by[p.m] ||= []).push(p.g); }
      for (const [k, list] of Object.entries(by)) { const mesh = new THREE.Mesh(mergeGeometries(list), this.dmat(k)); mesh.castShadow = k !== 'glow' && k !== 'fire'; mesh.receiveShadow = true; obj.add(mesh); }
      obj.visible = !parts.every((p) => p.off); this.root.add(obj);
      this.groups[name] = { obj, pivot: pivot.clone(), size: box.getSize(new THREE.Vector3()), fire: parts.some((p) => p.m === 'fire') };
    }
    dressDoors(this); // upgrade 40
    buildInstStreet(this, signs); // upgrade 44
    if (this.clockFace) this.buildClockHands(this.clockFace);
  }
  buildClockHands(d) {
    const r = d.r || 10, g = new THREE.Group(); g.position.set(d.x, d.y + r, d.z + 0.25);
    const mk = (len, w) => { const p = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.12), this.dmat('paintm')); m.position.y = len / 2 - 0.6; const geo = m.geometry; this.tint(geo, { mat: 'x', x: 0, z: 0, shade: 0.1 }, []); p.add(m); g.add(p); return p; };
    this.hHour = mk(r * 0.55, 0.5); this.hMin = mk(r * 0.85, 0.3); this.root.add(g);
  }
  // events from the sim that change the world: groups fall / open / appear, the square floods
  onEvent(ev) {
    if (ev.t === 'grp') this.animGroup(ev.id, ev.act, ev);
    if (ev.t === 'thunder' && this.lightning) this.flashT = 0.6;
  }
  animGroup(id, act, ev) {
    const G = this.groups[id]; if (!G) return; this.cover?.change(id, act);
    const o = G.obj, rnd = (a) => (Math.random() - 0.5) * a;
    if (act === 'appear') { o.visible = true; G.anim = { kind: 'appear', t: 0 }; }
    else if (act === 'remove') o.visible = false;
    else if (act === 'open') G.anim = G.fire ? { kind: 'douse', t: 0 } : { kind: swings(G) ? 'swing' : 'open', t: 0 };
    else if (act === 'fall') {
      const fl = this.sim.world.floorAt(G.pivot.x, G.pivot.z, 0.5, G.pivot.y - 0.2) ?? G.pivot.y - 12;
      const topple = G.size.y > Math.max(G.size.x, G.size.z) * 0.8;
      G.anim = { kind: 'fall', t: 0, vy: 0, floor: fl, topple, rx: topple ? 1.35 : rnd(0.5), rz: topple ? rnd(0.3) : rnd(0.5), burn: ev.burn };
    }
    else if (act === 'blast') G.anim = { kind: 'blast', t: 0, v: [rnd(6), 16, rnd(6)], s: [rnd(3), rnd(2), rnd(3)] };
    else if (act === 'break') G.anim = { kind: 'break', t: 0 };
    else if (act === 'rise') G.anim = { kind: 'rise', t: 0, s: [rnd(0.3), rnd(0.2), rnd(0.3)] };
    else if (act === 'slide' && (ev.to || ev.back)) { const to = ev.back ? G.pivot.clone() : new THREE.Vector3(ev.to[0], o.position.y, ev.to[2]); G.anim = { kind: 'slide', t: 0, from: o.position.clone(), to, dy: 0, dur: ev.dur || 1.6 }; }
    else if (act === 'slide') { const B = this.sim.level.groups.tramB?.boxes[0]; if (B) G.anim = { kind: 'slide', t: 0, from: o.position.clone(), to: new THREE.Vector3(B.x, o.position.y, B.z), dy: (B.yaw || 0) - (this.sim.level.groups.tramA?.boxes[0]?.yaw || 0) }; }
    if (G.anim && !this.anims.includes(G)) this.anims.push(G);
  }
  stepAnims(dt) {
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const G = this.anims[i], A = G.anim, o = G.obj; if (!A) { this.anims.splice(i, 1); continue; } A.t += dt; let done = false;
      if (A.kind === 'appear') { const k = Math.min(1, A.t / 0.35); o.position.y = G.pivot.y - (1 - k) * 1.5; done = k >= 1; }
      else if (A.kind === 'open') { const k = Math.min(1, A.t / 1.4); o.position.y = G.pivot.y + (k * k * (3 - 2 * k)) * (G.size.y + 0.4); if (k >= 1) { o.visible = false; done = true; } }
      else if (A.kind === 'swing') done = swing(G, A.t);
      else if (A.kind === 'douse') { const k = Math.min(1, A.t / 0.8); o.scale.set(1, Math.max(0.001, 1 - k), 1); if (k >= 1) { o.visible = false; done = true; } }
      else if (A.kind === 'fall') {
        const k = Math.min(1, A.t / (A.topple ? 1.1 : 0.9));
        A.vy -= 24 * dt; o.position.y = Math.max(A.floor + (A.topple ? 0.2 : 0), o.position.y + A.vy * dt);
        o.rotation.x = A.rx * (A.topple ? k * k : k); o.rotation.z = A.rz * k;
        if (A.burn && A.t > 1.6) { o.visible = false; done = true; }
        if (o.position.y <= A.floor + 0.21 && k >= 1) { done = true; this.dust = [o.position.x, A.floor, o.position.z]; }
      }
      else if (A.kind === 'blast') { A.v[1] -= 9 * dt; o.position.x += A.v[0] * dt; o.position.y += A.v[1] * dt; o.position.z += A.v[2] * dt; o.rotation.x += A.s[0] * dt; o.rotation.y += A.s[1] * dt; o.rotation.z += A.s[2] * dt; if (A.t > 3) { o.visible = false; done = true; } }
      else if (A.kind === 'rise') { o.position.y += (0.6 + A.t * 1.4) * dt; o.rotation.x += A.s[0] * dt; o.rotation.y += A.s[1] * dt; o.rotation.z += A.s[2] * dt; if (A.t > 9) { o.visible = false; done = true; } }
      else if (A.kind === 'break') { const k = Math.min(1, A.t / 0.5); o.position.y = G.pivot.y - k * 0.5; o.rotation.z = k * 0.12; done = k >= 1; }
      else if (A.kind === 'slide') { const k = Math.min(1, A.t / (A.dur || 1.6)), e = 1 - (1 - k) ** 3; o.position.lerpVectors(A.from, A.to, e); o.rotation.y = -A.dy * e; done = k >= 1; }
      if (done) { G.anim = null; this.anims.splice(i, 1); }
    }
  }
  // the weather turns in the middle of a night (core/daynight.js turnOf): rain on or off, the fog thickens or lifts slowly
  turn(W) { this.dry = !W.rain; this.fogK = [1, W.fogDensity / (this.look.fogDensity || W.fogDensity)]; }
  buildRain(drz) {
    const G = this.rain = new THREE.Group(); G.renderOrder = 5; const sky2 = skyOver(this.sim.level.parts); this.rainNew = newRain(this, sky2, this.look.rain || this.look.rainLater ? 1 : drz); G.add(this.rainNew); this.cover = sky2; this.g.scene.add(G); rainStart(this); if (!this.look.rain && !this.look.rainLater) { this.rainAt = uniform(new THREE.Vector3()); rainSwitch(); return; }
    const n = Math.round(2600 * this.g.q.particles); this.rainAt = uniform(new THREE.Vector3());
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const i = instanceIndex.toFloat(), h1 = hash(i), h2 = hash(i.add(17.3)), h3 = hash(i.add(41.7));
    const R = 20, H = 18, fall = time.mul(1.15);
    const ox = h1.mul(2).sub(1).mul(R), oz = h2.mul(2).sub(1).mul(R), oy = fract(h3.sub(fall)).mul(H).sub(H * 0.4);
    const side = normalize(vec3(oz.negate(), 0, ox).add(vec3(0.001, 0, 0)));
    const drop = vec3(ox, oy, oz), sky = openSky(this.sim.level.parts, this.rainAt.add(drop)); // upgrade 35: nothing falls under a roof
    m.positionNode = drop.add(side.mul(positionLocal.x.mul(0.018)).add(vec3(positionLocal.y.mul(0.12), positionLocal.y.mul(0.75), 0)).mul(sky.node));
    const fade = oneMinus(smoothstep(8, R, length(vec2(ox, oz))));
    m.colorNode = vec3(0.55, 0.62, 0.78).mul(0.5).mul(fade).mul(uv().y);
    const mesh = this.rainOld = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, n); mesh.frustumCulled = false; mesh.renderOrder = 5;
    G.add(mesh); this.cover = { change: (...a) => { sky.change(...a); sky2.change(...a); } }; rainSwitch();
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
    const rng = this.sim.rng.fork('city'), list = [], blocks = [];
    const B = this.sim.bounds, cx = (B.min[0] + B.max[0]) / 2, cz = (B.min[2] + B.max[2]) / 2;
    const R0 = Math.max(B.max[0] - B.min[0], B.max[2] - B.min[2]) / 2 + 14;
    const bd = this.look.backdrop || (this.night ? 'corridor' : 'ring'); searchlights(this, cx, cz); this.g.world = this; // upgrade 48
    if (bd === 'corridor') { // a long district: dark blocks along both sides of the corridor, windows lit
      for (let z = B.max[2] + 20; z > B.min[2] - 30; z -= rng.range(10, 16)) for (const s of [-1, 1]) {
        const w = rng.range(10, 18), d = rng.range(9, 15), h = rng.range(18, 50), x = s * rng.range(46, 78);
        const geo = new THREE.BoxGeometry(w, h, d); geo.translate(x, h / 2 - 12, z); list.push(geo);
      }
    } else if (bd === 'below') { // high up: the whole city spread far below (glass tower)
      for (let i = 0; i < 160; i++) {
        const a = rng.range(0, Math.PI * 2), r = rng.range(60, 300), w = rng.range(10, 26), h = rng.range(10, 70), dd = w * rng.range(0.7, 1.3);
        blocks.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, y: this.look.groundY ?? -140, w, d: dd, h });
        const geo = new THREE.BoxGeometry(w, h, dd); geo.translate(cx + Math.cos(a) * r, (this.look.groundY ?? -140) + h / 2, cz + Math.sin(a) * r); list.push(geo);
      }
    } else if (bd === 'folded') { // the folded city: blocks standing on a curling wave overhead (the System's heart)
      for (let i = 0; i < 140; i++) {
        const u = rng.range(-1, 1), v = rng.range(0, Math.PI * 1.25), R = 150, w = rng.range(8, 18), h = rng.range(10, 40);
        const geo = new THREE.BoxGeometry(w, h, w); geo.translate(0, h / 2, 0);
        if (upOn('corelook')) { const lp = geo.attributes.position.clone(), k = i * 2.2 * 7; for (let q = 0; q < lp.count; q++) lp.setXYZ(q, lp.getX(q) + k, lp.getY(q), lp.getZ(q) + k); geo.setAttribute('lp', lp); geo.setAttribute('ln', geo.attributes.normal.clone()); } // the block's own directions: its windows stay upright on it
        const m4 = new THREE.Matrix4().makeRotationX(-v).setPosition(cx + u * 220, -60 + Math.sin(v) * R + 40, cz - 120 + Math.cos(v) * R * -1);
        geo.applyMatrix4(m4); list.push(geo);
      }
    } else if (bd === 'sea') { // floating port: far skyline low on the horizon, the sea far below
      { const g = new THREE.PlaneGeometry(3000, 3000, 1, 1); g.rotateX(-Math.PI / 2); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([0.08, 0.2, 0.26], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const sea = new THREE.Mesh(g, mat('water')); sea.position.set(cx, this.look.seaY ?? -40, cz); this.root.add(sea); seaWaves(sea); }
      for (let i = 0; i < 60; i++) {
        const a = rng.range(Math.PI * 0.9, Math.PI * 2.1), r = rng.range(260, 330), w = rng.range(10, 22), h = rng.range(8, 40); blocks.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, y: -30, w, d: w, h });
        const geo = new THREE.BoxGeometry(w, h, w); geo.translate(cx + Math.cos(a) * r, -30 + h / 2, cz + Math.sin(a) * r); list.push(geo);
      }
    }
    for (let i = 0; i < (bd === 'ring' ? 46 : 0); i++) {
      const a = (i / 46) * Math.PI * 2 + rng.range(-0.05, 0.05), r = R0 + rng.range(0, 40);
      const w = rng.range(8, 18), d = rng.range(8, 18), h = rng.range(14, 60);
      const geo = new THREE.BoxGeometry(w, h, d); geo.translate(cx + Math.cos(a) * r, h / 2 - 1, cz + Math.sin(a) * r);
      list.push(geo);
    }
    if (bd === 'ring') cityGround(this.root, this.sim.level, cx, cz);
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 });
    const own = bd === 'folded' && upOn('corelook') ? { p: attribute('lp', 'vec3'), n: attribute('ln', 'vec3') } : {};
    if (FAST.on) { const F = fastWindows(vec3(0.16, 0.15, 0.15), { glow: this.night ? 2 : 0.5, ...own }); m.userData.fast = F; }
      else if (own.p) { const F = fastWindows(vec3(0.1, 0.095, 0.1), { glow: 7, share: 0.34, ...own }); m.colorNode = F.color; m.emissiveNode = F.emissive; }
      else if (bd !== 'folded' && this.g.q.detail > 0) {
      // rooms behind every window (interior mapping): see mats.js interiorWindows
      const DK = { night_rain: 0, opera_night: 0, port_day: 1, dusty_day: 1, grey_day: 0.9, tower_dusk: 0.35, core: 0.2, port_night: 0, tower_night: 0 };
      const I = interiorWindows({ dayK: DK[this.skyId] ?? 0.3, glow: this.night ? 2.4 : 1.6 });
      facadeMat(m, I);
    } else {
    const p = positionWorld, n = normalWorld.abs();
    const u = mix(p.x, p.z, step(n.z, n.x)); // horizontal coord along the facade
    const cell = vec2(floor(u.div(2.2)), floor(p.y.div(3.1)));
    const lit = step(0.62, mx_noise_float(vec3(cell.x, cell.y, floor(p.x.add(p.z).div(40))).mul(0.71)).mul(0.5).add(0.5));
    const fu = fract(u.div(2.2)), fy = fract(p.y.div(3.1));
    const win = step(0.2, fu).mul(step(fu, 0.8)).mul(step(0.25, fy)).mul(step(fy, 0.8)).mul(step(n.y, 0.5));
    m.colorNode = mix(vec3(0.05, 0.05, 0.06), vec3(0.09, 0.1, 0.12), win);
    m.emissiveNode = vec3(1.0, 0.72, 0.4).mul(win.mul(lit).mul(2.2));
    }
    const mesh = new THREE.Mesh(mergeGeometries(list), m), all = new THREE.Group(); this.root.add(all); all.add(mesh); this.cityMesh = all;
    if (bd !== 'folded') { oldCity(mesh); all.add(buildInstCity(this, bd, blocks, B)); } // upgrade 44: the same skyline, built
    if (this.night) {
      // the far goal: the lit clock face. Beyond the camera's far plane a proxy disc stands in for it
      const fd = this.clockFace || this.farDeco;
      if (fd) { const d = fd, r = d.r || d.farR || 10; this.farTarget = new THREE.Vector3(d.x, d.y + r, d.z); this.farR = r; const pm = glowMat(d.farCol ?? 0xffd9a0, 1.6); this.farProxy = new THREE.Mesh(new THREE.CircleGeometry(1, 48), pm); this.farProxy.visible = false; this.root.add(this.farProxy); }
      return;
    }
    // a far landmark: the Guard's tower with a red eye (district 1 landmark, visible everywhere)
    const tw = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 4.5, 90, 8), m); shaft.position.y = 44; tw.add(shaft);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8), glowMat(0xff2a1a, 6)); eye.position.y = 92; tw.add(eye);
    tw.position.set(cx - 30, 0, cz - R0 - 60); this.root.add(tw); this.towerEye = eye;
  }
  updateFar(cam) {
    const T = this.farTarget, d = T.distanceTo(cam.position), lim = cam.far * 0.8;
    if (d < lim) { this.farProxy.visible = false; return; }
    const k = lim / d; this.farProxy.visible = true;
    this.farProxy.position.copy(cam.position).lerp(T, k); this.farProxy.scale.setScalar(this.farR * k); this.farProxy.lookAt(cam.position);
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
      if (pr.kind === 'sack') { const b = new THREE.Mesh(this.sackGeo ||= new THREE.SphereGeometry(0.45, 12, 8).scale(1, 0.85, 0.8).translate(0, 0.38, 0), this.sackMat ||= new THREE.MeshStandardNodeMaterial({ color: 0x8a6a42, roughness: 1 })); b.castShadow = true; g.add(b); this.root.add(g); this.propMeshes.set(pr.id, g); continue; }
      const body = new THREE.Mesh(geo, pr.kind === 'barrel' ? red : mat('crate')); body.castShadow = true; body.receiveShadow = true; g.add(body);
      if (pr.kind === 'barrel') { const r = new THREE.Mesh(rings, stripe); g.add(r); }
      this.root.add(g); this.propMeshes.set(pr.id, g);
    }
  }
  // the System's heart: the sky glow takes the colour of the rule in force
  // district 5: the friends' room goes cold when its walls fly away
  roomCold() { for (const s of this.sim.level.spaces) for (const l of s.lights) if (l.grp === 'roomwarm') { l.color = 0x8ab0ff; l.intensity = 2.5; if (l.obj) { l.obj.color.setHex(0x8ab0ff); l.obj.intensity = 2.5; } } }
  setRuleTint(id) { const C = { still: [0.9, 0.25, 0.05], sound: [0.75, 0.55, 0.15], lowgrav: [0.2, 0.6, 0.9], reflect: [0.6, 0.8, 0.95] }[id] || [0, 0, 0]; this.tintTo = C; }
  // the Mirror's dome turns over: the city below swings up overhead
  flipCity(c) {
    if (!this.cityMesh || this.flipPiv) return;
    const piv = this.flipPiv = new THREE.Group(); piv.position.set(c[0], c[1], c[2]); this.root.add(piv);
    this.cityMesh.position.set(-c[0], -c[1], -c[2]); piv.add(this.cityMesh); this.flipT = 0;
  }
  update(dt, t, cam) {
    cityTick(cam, dt, this.g.scene.fog?.density || 0); beamTick(t); if (!this.lodAt) { this.lodAt = 1; lodOrder(this); } if (cam) lodTick(this, cam, dt); wallsTick(cam, this.g.qName || this.g.q?.name); volumeTick(this.sim, cam, dt); // upgrade 10: thicker dust under a roof
    this.stepAnims(dt); if (this.fogK && this.g.scene.fog && this.fogK[0] !== this.fogK[1]) { const [a, b] = this.fogK, n = Math.abs(b - a) < 0.01 ? b : a + (b - a) * Math.min(1, dt * 0.35); this.g.scene.fog.density *= n / a; this.fogK[0] = n; }
    if (this.flipPiv && this.flipT < 1) { this.flipT = Math.min(1, this.flipT + dt / 2.6); const k = this.flipT * this.flipT * (3 - 2 * this.flipT); this.flipPiv.rotation.z = k * Math.PI; }
    if (this.skyTint && this.tintTo) { const c = this.skyTint.value, k = Math.min(1, dt * 1.5); c.r += (this.tintTo[0] - c.r) * k; c.g += (this.tintTo[1] - c.g) * k; c.b += (this.tintTo[2] - c.b) * k; }
    if (cam) {
      if (this.rain) { this.rain.position.copy(cam.position); this.rainAt.value.copy(cam.position); }
      if (this.sky) this.sky.position.copy(cam.position);
      if (this.sun?.castShadow && !this.shadowHome && this.g.r.shadowMap.enabled) shadowSetup(this); // quality raised from low in-game
      if (this.fill) this.fill.intensity = upOn('halllight') ? this.look.fill : 0;
      if (this.sun?.castShadow && this.shadowHome && upOn('shadows')) {
        shadowFollow(this, cam, this.sunOff || this.shadowHome.pos.clone().sub(this.shadowHome.tgt).toArray(), dt);
        if ((this.recvT = (this.recvT || 0) - dt) <= 0) { this.recvT = 2; recvScan(this); }
      }
      else if (this.night && this.sun) { const o = this.sunOff; const c = cam.position; this.sun.target.position.set(Math.round(c.x), 0, Math.round(c.z)); this.sun.position.set(Math.round(c.x) + o[0], o[1] + Math.max(0, c.y), Math.round(c.z) + o[2]); }
      if (this.pool && (this.poolT -= dt) <= 0) {
        this.poolT = 0.25; const c = cam.position;
        const near = this.levelLights.map((l) => [l, (l.p[0] - c.x) ** 2 + (l.p[1] - c.y) ** 2 + (l.p[2] - c.z) ** 2]).filter((x) => x[1] < 60 * 60).sort((a, b) => a[1] - b[1]);
        { const W = this.sim.world, seen = []; for (const [l] of near.slice(0, 16)) { if (seen.length < 6 && W.los(c.x, c.y, c.z, l.p[0], l.p[1] - 0.15, l.p[2])) seen.push(l); } setWetLamps(seen); } // a lamp behind a wall leaves no streak
        const kL = balance(this.skyId).lamp;
        this.pool.forEach((P, i) => { const L = near[i]?.[0]; if (!L) { P.intensity = 0; return; } P.position.set(...L.p); P.color.set(L.color); P.distance = L.range; P.intensity = L.intensity * 0.9 * kL; });
      }
      if (this.farProxy) this.updateFar(cam);
    }
    if (this.lightning) {
      this.flashT = (this.flashT || 0) - dt; if (this.flashT <= 0 && Math.random() < dt * 0.04) { this.flashT = 0.5; this.onFlash?.(); }
      const f = this.flashT > 0 ? (Math.sin(this.flashT * 40) > 0 ? 1 : 0.3) * this.flashT * 2 : 0; this.lightning.value = f;
      if (this.hemi) this.hemi.intensity = this.hemiBase + f * 2.5;
    }
    if (this.hMin) { const k = t * -0.35; this.hMin.rotation.z = k; this.hHour.rotation.z = k / 12 + 1.2; }
    for (const pr of this.sim.props) {
      const g = this.propMeshes.get(pr.id); if (!g) continue;
      if (pr.dead) { if (g.visible) g.visible = false; continue; }
      g.position.set(pr.p[0], pr.p[1], pr.p[2]); g.rotation.set(pr.float > 0 ? Math.sin(pr.rot) * 0.6 : 0, pr.yaw + pr.rot, pr.float > 0 ? Math.cos(pr.rot * 0.7) * 0.4 : 0);
    }
    if (this.towerEye) this.towerEye.scale.setScalar(1 + Math.sin(t * 2) * 0.08);
  }
}

// a sheet of fire (fire gates, the burning wall): scrolling noise, additive
export function fireMat() {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const u = uv(), n = mx_fractal_noise_float(vec3(u.x.mul(5), u.y.mul(3).sub(time.mul(2.4)), time.mul(0.5)), 3, 2, 0.5).mul(0.5).add(0.5);
  const f = smoothstep(0.2, 0.75, n.sub(u.y.mul(0.65)).add(0.3));
  m.colorNode = mix(vec3(1, 0.22, 0.02), vec3(1, 0.85, 0.45), f.mul(f)).mul(f).mul(3.2);
  return m;
}
