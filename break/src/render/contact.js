// Upgrade 50 (switch 'contact'): soft shadows and shade where things touch, on every quality.
//  - low quality had neither. Its sun or moon now casts: one shadow map of the still world, drawn once and kept until you have
//    walked a few metres (so most frames pay nothing for it), read four times with the card's own smoothing for a soft edge;
//  - ambient occlusion for low: corners, gaps and the foot of every wall, worked out in the third-size step of upgrades 47/48;
//  - people and clones, on every quality: the ground darkens under the feet and a soft shape stretches away from the light.
// Medium and high keep their marched shadows (upgrade 6) and fine occlusion (upgrade 4) and gain a wider, softer one.
import * as THREE from 'three/webgpu';
import { Fn, abs, clamp, dot, cross, exp, float, length, normalize, select, textureSize, max, min, mix, mul, normalWorld, oneMinus, positionWorld, rtt, screenUV, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { defineUp, upOn } from './upgrades.js';
let G = null;
export const U_CONTACT = defineUp('contact', '50 · ظلال ناعمة وتلامس', { desc: 'ظل القمر والشمس على الجودة المنخفضة، وتعتيم ناعم في الزوايا وتحت الأقدام', onChange: () => G?.buildPost() });

// ---- the still world's shadow map (low quality) ----
const SIZE = 1024, HALF = 34, depth = new THREE.DepthTexture(SIZE, SIZE); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
const RT = new THREE.RenderTarget(SIZE, SIZE, { depthTexture: depth, generateMipmaps: false }), cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, 190), plain = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); plain.colorNode = vec4(0, 0, 0, 1); plain.fog = false;
const S = { m: uniform(new THREE.Matrix4()), k: uniform(0), at: uniform(new THREE.Vector3()) };
export const sunShade = (n) => { // 1 = the sun reaches this point
  const p = positionWorld, q = S.m.mul(vec4(p.add(n.mul(0.09)), 1)).xyz, e = 1.4 / SIZE; let s = float(0);
  for (const [x, y] of [[-0.75, -0.6], [0.75, 0.6]]) s = s.add(texture(depth, q.xy.add(vec2(x * e, y * e))).compare(q.z.sub(0.0011)));
  const inside = smoothstep(HALF, HALF * 0.8, length(p.sub(S.at))); return mix(float(1), s.mul(0.5), inside.mul(S.k).mul(U_CONTACT));
};
const was = { p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), t: 0, scene: null }, D = new THREE.Vector3(), F = new THREE.Vector3(), C = new THREE.Vector3(), B = new THREE.Matrix4(), hid = [];
export const shadeReset = () => { was.p.set(1e9, 0, 0); S.k.value = 0; };
export function shadeFrame(gfx, sun, sunC) { // sun: direction to the light
  const on = upOn('contact') && Math.max(sunC.r, sunC.g, sunC.b) > 0.02 && sun.y > 0.08; if (!on) { S.k.value = 0; was.p.set(1e9, 0, 0); return; }
  const r = gfx.r, c = gfx.cam; c.getWorldDirection(F); F.y = 0; if (F.lengthSq() < 1e-6) F.z = -1; C.copy(c.position).addScaledVector(F.normalize(), HALF * 0.3); C.y = c.position.y - 1.6; D.copy(sun).normalize();
  const now = performance.now(); if (was.scene === gfx.scene && was.p.distanceTo(C) < 7 && was.d.dot(D) > 0.9995 && now - was.t < 4000 && !gfx.still) return;
  was.scene = gfx.scene; was.p.copy(C); was.d.copy(D); was.t = now;
  cam.position.copy(C).addScaledVector(D, 95); cam.up.set(0, 1, 0); if (Math.abs(D.y) > 0.98) cam.up.set(0, 0, 1); cam.lookAt(C); cam.coordinateSystem = r.coordinateSystem; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  gfx.scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && (!o.castShadow || o.isSkinnedMesh || o.material?.transparent || o.count === 0)) { hid.push(o); } }); // people get their own below
  const L = hid.map((o) => o.layers.mask); for (const o of hid) o.layers.mask = 0;
  const kids = c.children.filter((o) => o.visible); for (const o of kids) o.visible = false;
  const bg = gfx.scene.background, ov = gfx.scene.overrideMaterial, prev = r.getRenderTarget(); gfx.scene.overrideMaterial = plain; r.setRenderTarget(RT); r.render(gfx.scene, cam); r.setRenderTarget(prev); gfx.scene.overrideMaterial = ov; gfx.scene.background = bg;
  hid.forEach((o, i) => { o.layers.mask = L[i]; }); hid.length = 0; for (const o of kids) o.visible = true;
  const z = r.coordinateSystem === THREE.WebGPUCoordinateSystem ? [1, 0] : [0.5, 0.5];
  S.m.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).premultiply(B.set(0.5, 0, 0, 0.5, 0, -0.5, 0, 0.5, 0, 0, z[0], z[1], 0, 0, 0, 1)); S.at.value.copy(C); S.k.value = 1;
}

// ---- people: feet of the nearest eight ----
const N = 8, FT = Array.from({ length: N }, () => uniform(new THREE.Vector4(0, -999, 0, 1))), LD = Array.from({ length: N }, () => uniform(new THREE.Vector3())), list = [];
export const foot = (p, r = 0.42) => { list.push([p.x, p.y, p.z, r]); };
// the light that throws each one's shape: the strongest lamp near it, or the sun
export function footFrame(eye, lamps, sun, sunK) {
  list.sort((a, b) => (a[0] - eye.x) ** 2 + (a[2] - eye.z) ** 2 - (b[0] - eye.x) ** 2 - (b[2] - eye.z) ** 2);
  for (let i = 0; i < N; i++) {
    const f = list[i]; if (!f) { FT[i].value.set(0, -999, 0, 1); continue; } FT[i].value.set(f[0], f[1], f[2], f[3]);
    let k = sunK, x = -sun.x / Math.max(sun.y, 0.35), z = -sun.z / Math.max(sun.y, 0.35);
    for (const l of lamps) { const dx = f[0] - l[0], dy = l[1] - f[1], dz = f[2] - l[2], d2 = dx * dx + dy * dy + dz * dz, q = l[3] / (d2 * 0.8 + 0.4); if (q > k && dy > 1) { k = q; x = dx / dy; z = dz / dy; } }
    const h = Math.hypot(x, z), s = h > 1.5 ? 1.5 / h : 1; LD[i].value.set(x * s * 1.6, z * s * 1.6, Math.min(1, k * 0.9 + 0.25));
  }
  list.length = 0;
}
const feet = (wp) => { let o = float(0); for (let i = 0; i < N; i++) {
  const v = wp.sub(FT[i].xyz), low = oneMinus(smoothstep(0.1, 0.32, abs(v.y))), d = LD[i].xy, t = clamp(dot(v.xz, d).div(dot(d, d).max(0.01)), 0, 1), q = v.xz.sub(d.mul(t)), r = FT[i].w, w = r.mul(mix(float(0.6), float(1.05), t));
  o = max(o, low.mul(max(exp(dot(v.xz, v.xz).div(r.mul(r)).mul(-1.5)).mul(0.7), exp(dot(q, q).div(w.mul(w)).mul(-1.8)).mul(oneMinus(t.mul(0.75))).mul(LD[i].z).mul(0.6))));
} return o; };

// how much of the light is kept from this point of the screen (0..0.8). at(u): depth; pi, cw: the camera's matrices
export function shadeAt(d, pi, cw, radius = 0.75, strength = 1.5) {
  // a view-space point from a depth, without a matrix product for every look
  const gl = G.r.coordinateSystem !== THREE.WebGPUCoordinateSystem, sx = pi.element(0).x.toVar(), sy = pi.element(1).y.toVar(), wa = pi.element(2).w.toVar(), wb = pi.element(3).w.toVar();
  const at = (q) => { const e = d.sample(q).r; return vec3(q.x.mul(2).sub(1).mul(sx), oneMinus(q.y.mul(2)).mul(sy), -1).div((gl ? e.mul(2).sub(1) : e).mul(wa).add(wb)); }, near = (a, b) => select(abs(a.z).lessThan(abs(b.z)), a, b);
  const u = screenUV, P = at(u).toVar(), px = vec2(1).div(vec2(textureSize(d, 0))), X = near(at(u.add(vec2(px.x, 0))).sub(P).toVar(), P.sub(at(u.sub(vec2(px.x, 0)))).toVar()), Y = near(P.sub(at(u.add(vec2(0, px.y)))).toVar(), at(u.sub(vec2(0, px.y))).sub(P).toVar()), n = normalize(cross(X, Y)).toVar(), dist = P.z.negate(), rs = clamp(float(radius).mul(0.62).div(dist.max(0.8)), 0.004, 0.22);
  let o = float(0); const T = 7; for (let i = 0; i < T; i++) { // a fixed spiral: no noise to blur away
    const a = i * 2.39996 + 0.4, k = Math.sqrt((i + 0.6) / T), uv = u.add(vec2(Math.cos(a) * k * 0.62, Math.sin(a) * k).mul(rs)), v = at(uv).sub(P).toVar(), l2 = dot(v, v);
    o = o.add(max(dot(v, n).sub(dist.mul(0.004).add(0.03)), 0).div(l2.add(0.06)).mul(clamp(oneMinus(l2.div(radius * radius * 2.6)), 0, 1)));
  }
  const far = oneMinus(smoothstep(35, 60, dist)), wp = cw.mul(vec4(P, 1)).xyz;
  return clamp(max(o.mul(strength / T).min(0.62), feet(wp)).mul(far).mul(smoothstep(0.5, 1.1, dist)), 0, 0.8); // not on the gun in your hands
}
// medium and high: worked out at a third of the size, multiplied into the light before the glow
export function contactOver(gfx, c, d) {
  G = gfx; gfx._cont?.renderTarget?.dispose(); gfx._cont = null; if (!upOn('contact')) return c;
  const pi = uniform(gfx.cam.projectionMatrixInverse), cw = uniform(gfx.cam.matrixWorld), R = gfx._cont = rtt(vec4(vec3(shadeAt(d, pi, cw, 1.6, 0.7)), 1), null, null, { resolutionScale: 0.4, type: THREE.HalfFloatType });
  return vec4(c.rgb.mul(oneMinus(R.r)), 1);
}
export const contactOwner = (gfx) => { G = gfx; };
