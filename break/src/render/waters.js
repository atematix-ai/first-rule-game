// Upgrade 42: water that moves and ground that throws the light back. One small wave texture (made here, 256 px) does it all:
//  - the port's sea: two sets of waves sliding over each other, deep green looked down on, sky at low angles, the sun's
//    broken path, a few white crests, haze only near the horizon;
//  - low quality: the flood gets the same water, and wet or polished floors show the lamps as long streaks, with puddles
//    that hold the sky. The higher qualities already have true mirrors there (upgrades 7 and 25).
import * as THREE from 'three/webgpu';
import { cameraPosition, clamp, dot, float, length, max, mix, normalize, normalWorldGeometry, oneMinus, positionWorld, pow, reflect, smoothstep, texture, time, vec2, vec3, vec4 } from 'three/tsl';
import { defineUp, upOn } from './upgrades.js';
import { LP, LC } from './fast.js';
import { SK } from './real.js';
import { quickMirror } from './planar.js';
import { STREET, U_STREET } from './wetstreet.js';
const SEA = [], CITY = [];
export const U_WATER = defineUp('livewater', '42 · ماء يتحرّك وأرض تعكس', { desc: 'أمواج في بحر الميناء ولمعان الشمس عليها، وعلى الجودة المنخفضة: مصابيح منعكسة على الأرض المبلولة والمصقولة وبِرَك تعكس السماء', onChange: (on) => { for (const s of SEA) s.mesh.material = on ? s.neu : s.old; for (const m of CITY) m.visible = on; } });
// rg: slope of the waves, b: height, a: slow wide patches (where puddles stand). Sums of whole waves, so it tiles.
let TEX = null;
export function waves() {
  if (TEX) return TEX; const N = 256, h = new Float32Array(N * N), w = new Float32Array(N * N), T = Math.PI * 2; let q = 7; const r = () => (q = (q * 48271) % 2147483647) / 2147483647;
  const sum = (o, n, lo, hi, p) => { for (let k = 0; k < n; k++) { const f = lo + r() * (hi - lo), a = r() * T, fx = Math.round(Math.cos(a) * f), fy = Math.round(Math.sin(a) * f), ph = r() * T, g = 1 / Math.max(1, Math.hypot(fx, fy)) ** p; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) o[y * N + x] += Math.sin((x * fx + y * fy) / N * T + ph) * g; } };
  sum(h, 34, 3, 22, 0.9); sum(w, 14, 1, 6, 0.7); const norm = (o) => { let a = 1e9, b = -1e9; for (const v of o) { a = Math.min(a, v); b = Math.max(b, v); } for (let i = 0; i < o.length; i++) o[i] = (o[i] - a) / (b - a); }; norm(h); norm(w);
  const d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]; d.set([128 + dx * 700, 128 + dy * 700, h[i] * 255, w[i] * 255].map((v) => Math.max(0, Math.min(255, v))), i * 4); }
  TEX = new THREE.DataTexture(d, N, N); TEX.wrapS = TEX.wrapT = THREE.RepeatWrapping; TEX.magFilter = THREE.LinearFilter; TEX.minFilter = THREE.LinearMipmapLinearFilter; TEX.generateMipmaps = true; TEX.needsUpdate = true; return TEX;
}
const eye = () => positionWorld.sub(cameraPosition), sun = () => normalize(vec3(SK.sun));
const skyAt = (y) => mix(vec3(SK.lo), vec3(SK.hi), smoothstep(0, 0.6, y)).add(vec3(SK.glow).mul(pow(oneMinus(smoothstep(-0.05, 0.4, y)), 2)));
// scale: metres one tile of waves covers; calm: how flat; far: metres where the haze takes over
function waterColor({ scale, calm, far, speed }) {
  const p = positionWorld.xz, v = eye(), dist = length(v), V = v.div(dist), a = texture(waves(), p.div(scale).add(vec2(time.mul(speed), time.mul(speed * 0.6)))), b = texture(waves(), p.div(scale * 0.37).add(vec2(time.mul(-speed * 1.7), time.mul(speed * 1.1))));
  const wide = texture(waves(), p.div(scale * 9)), s = a.xy.add(b.xy).sub(1).mul(calm), n = normalize(vec3(s.x, 1, s.y)), r = reflect(V, n), up = max(r.y, 0.02), F = float(0.03).add(float(0.97).mul(pow(oneMinus(clamp(dot(V, n).negate(), 0, 1)), 5)));
  const crest = a.z.add(b.z).mul(0.5), deep = mix(vec3(0.004, 0.035, 0.05), vec3(0.02, 0.13, 0.14), smoothstep(0.35, 0.75, crest)).mul(vec3(SK.hi).add(vec3(SK.lo)).mul(0.6).add(0.12));
  const g = max(dot(normalize(vec3(r.x, up, r.z)), sun()), 0), glit = vec3(SK.sunC).mul(pow(g, 260).mul(3).add(pow(g, 24).mul(0.12)));
  const foam = smoothstep(0.72, 0.86, crest.add(wide.w.mul(0.16))).mul(oneMinus(smoothstep(60, 260, dist))).mul(0.5);
  const c = mix(mix(deep, skyAt(up).mul(0.85), F), vec3(0.8, 0.86, 0.88).mul(skyAt(float(0.5)).add(0.1)), foam).add(glit); return far ? mix(c, skyAt(float(0.02)), smoothstep(far * 0.25, far, dist).mul(0.9)) : c;
}
export function sea(mesh) {
  const m = new THREE.MeshBasicNodeMaterial({ fog: false }); m.colorNode = waterColor({ scale: 46, calm: 0.62, far: 1300, speed: 0.012 }); SEA.length = 0; SEA.push({ mesh, old: mesh.material, neu: m }); if (upOn('livewater')) mesh.material = m;
}
// the ground the far city stands on: wet streets between the blocks, holding the glow of the horizon (there was only sky colour)
export function cityGround(root, level, cx, cz) {
  CITY.length = 0; const y = -2.1; if (level.marks.some((m) => m.p?.[1] < -3)) return; // a level that goes underground keeps its sky
  const g = new THREE.CircleGeometry(420, 48); g.rotateX(-Math.PI / 2); const m = new THREE.MeshBasicNodeMaterial({ fog: false }), p = positionWorld, v = eye(), dist = length(v), t = texture(waves(), p.xz.div(60)), st = p.xz.div(34).fract().sub(0.5).abs(), road = smoothstep(0.4, 0.43, max(st.x, st.y)), F = pow(oneMinus(clamp(v.y.div(dist).negate(), 0, 1)), 4);
  const base = mix(vec3(0.018, 0.019, 0.026), vec3(0.03, 0.028, 0.03), road).mul(t.w.mul(0.8).add(0.6)); m.colorNode = mix(base.add(skyAt(float(0.05)).mul(F.mul(0.3).mul(mix(float(0.4), float(1), road)))), skyAt(float(0.0)).mul(0.6), smoothstep(150, 420, dist).mul(0.8));
  const o = new THREE.Mesh(g, m); o.position.set(cx, y - 0.25, cz); o.visible = upOn('livewater'); root.add(o); CITY.push(o);
}
export const quickWater = () => waterColor({ scale: 9, calm: 0.3, far: 0, speed: 0.03 }).mul(U_WATER);
// low quality: what a floor adds to its own colour. wet: uniform 0..1 (rain), polish: 0..1 gloss when dry
// ground: share of standing water this floor takes in upgrade 46 (0: none). Its mirror picture then replaces the plain sky
export function floorShine(wet0, polish, ground = 0) {
  const p = positionWorld, v = eye(), V = normalize(v), damp = STREET.damp.mul(U_STREET).mul(ground), wet = ground ? max(wet0, damp) : wet0, t = texture(waves(), p.xz.div(17)), fine = texture(waves(), p.xz.div(3.1).add(vec2(time.mul(0.02), 0))), flat = smoothstep(0.9, 0.98, normalWorldGeometry.y);
  const pud = (ground ? smoothstep(mix(float(0.5), float(0.42), U_STREET), mix(float(0.58), float(0.5), U_STREET), t.w) : smoothstep(0.5, 0.58, t.w)).mul(wet), gloss = max(pud, wet.mul(0.3).add(polish)), bump = fine.xy.sub(0.5).mul(mix(float(0.16), float(0.05), pud.max(polish * 1.2))), n = normalize(vec3(bump.x, 1, bump.y)), r = reflect(V, n), cosT = clamp(V.y.negate(), 0, 1), F = float(0.05).add(float(0.95).mul(pow(oneMinus(cosT), 5)));
  let L = vec3(0); for (let i = 0; i < 3; i++) { const d = LP[i].xyz.sub(p), q = normalize(d), ac = normalize(r.xz.add(1e-4)).sub(normalize(q.xz.add(1e-4))), tall = r.y.sub(q.y), far = clamp(oneMinus(dot(d, d).mul(LP[i].w).mul(0.2)), 0, 1); const e = oneMinus(dot(ac, ac).mul(26)).max(0), g = oneMinus(tall.mul(tall).mul(5)).max(0); L = L.add(vec3(LC[i]).mul(0.045).min(vec3(1.6)).mul(e.mul(e).mul(g.mul(g))).mul(far)); }
  const c = L.mul(F.mul(1.6).add(0.14)).add(skyAt(r.y.max(0)).mul(F).mul(mix(float(0.5), float(1), pud))).mul(gloss).mul(U_WATER);
  if (!ground) return c.mul(flat);
  const q = quickMirror(bump.mul(mix(float(0.5), float(0.25), pud)), mix(float(2.2), float(0), pud)), Fw = mix(float(0.14), float(0.34), pud).add(mix(float(0.6), float(0.66), pud).mul(pow(oneMinus(cosT), 2.6)));
  return mix(c, q.rgb.mul(Fw).add(L.mul(0.12).mul(gloss)), q.w.mul(damp.min(1))).mul(flat);
}
export const puddleDark = (wet0, ground = 0) => { const wet = ground ? max(wet0, STREET.damp.mul(U_STREET).mul(ground)) : wet0; return oneMinus((ground ? smoothstep(mix(float(0.46), float(0.4), U_STREET), mix(float(0.58), float(0.5), U_STREET), texture(waves(), positionWorld.xz.div(17)).w) : smoothstep(0.46, 0.58, texture(waves(), positionWorld.xz.div(17)).w)).mul(wet).mul(ground ? mix(float(0.45), float(0.62), U_STREET) : 0.45).mul(smoothstep(0.9, 0.98, normalWorldGeometry.y)).mul(U_WATER)); };
