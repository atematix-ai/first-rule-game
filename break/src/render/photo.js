// ---- Upgrade 22: photographed surfaces (switch 'photo') ---------------------------------------------------
// Real CC0 photo scans (Poly Haven, see CREDITS.txt) for the big surfaces: colour, relief and roughness, laid in
// world metres at their real size. Each photo is divided by its own average and multiplied by the colour the
// surface already had, so every district keeps its palette; puddles stay as they were (the material's own low
// roughness marks where it is wet). Until a picture has arrived, and with the switch off, the surface is exactly
// the old one. Low quality loads half-size pictures (1 MB in all) and skips the second, repeat-hiding sample.
import * as THREE from 'three/webgpu';
import { vec2, vec3, vec4, float, texture, uniform, mix, max, select, smoothstep, normalize, positionWorld, normalWorld, normalView, cameraViewMatrix, mx_noise_float, vertexColor } from 'three/tsl';
import { defineUp } from './upgrades.js';

export const U_PHOTO = defineUp('photo', '22 · Photographed surfaces', { desc: 'Real CC0 photo scans for asphalt, brick, concrete, plaster, wood, stone, tiles and painted metal' });
const MEAN = { asphalt: [0.1162, 0.1151, 0.1054], roof: [0.2403, 0.2243, 0.2135], concrete: [0.2672, 0.2364, 0.16], brick: [0.4314, 0.1961, 0.1049], plaster: [0.2734, 0.2256, 0.157],
  planks: [0.1606, 0.1387, 0.1111], boards: [0.1837, 0.1083, 0.0614], tiles: [0.2044, 0.1698, 0.1557], blocks: [0.4431, 0.3375, 0.194], paint: [0.05, 0.0747, 0.0346], plate: [0.0482, 0.0338, 0.0123] };
// t photo, m metres one photo covers, base own colour (tint: times the vertex colour), k contrast of the photo,
// n relief strength, over: keep the surface's own pattern and lay the photo on top, two: hide the repeat, rot: turned 90
const PHOTO = {
  asphalt: { t: 'asphalt', m: 3, base: [0.075, 0.074, 0.074], k: 1, n: 1, two: 1 },
  roofslab: { t: 'roof', m: 3, base: [0.18, 0.176, 0.166], tint: 1, k: 1, n: 1, two: 1 },
  concrete: { t: 'concrete', m: 3.2, base: [0.29, 0.282, 0.262], k: 1.9, n: 1.6, stain: 1 },
  brick: { t: 'brick', m: 2.7, base: [0.34, 0.165, 0.11], k: 1, n: 1 },
  plaster: { t: 'plaster', m: 3.4, over: 1, k: 0.6, n: 1, two: 1 },
  facade: { t: 'plaster', m: 3.4, over: 1, k: 0.75, n: 1, two: 1 },
  wood: { t: 'planks', m: 2.4, base: [0.32, 0.215, 0.12], tint: 1, k: 1, n: 1 },
  crate: { t: 'boards', m: 1.7, base: [0.42, 0.3, 0.175], k: 0.8, n: 1, rot: 1 },
  tile: { t: 'tiles', m: 2, base: [0.45, 0.385, 0.305], tint: 1, k: 1, n: 1 },
  stone: { t: 'blocks', m: 1.9, base: [0.45, 0.4, 0.33], tint: 1, k: 1.9, n: 1.8 },
  deck: { t: 'plate', m: 1.2, base: [0.75, 0.75, 0.75], tint: 1, k: 0.5, n: 0.8 },
  container: { t: 'paint', m: 3, over: 1, k: 0.8, n: 1 },
  steel: { t: 'paint', m: 3, over: 1, k: 0.7, n: 1 },
  paintm: { t: 'paint', m: 2.2, over: 1, k: 0.7, n: 1 },
};
let LOW = false; export const setPhotoQuality = (low) => { LOW = low; };
const files = {}, loader = new THREE.TextureLoader();
function photo(t, colourOnly) {
  if (files[t]) return files[t];
  const F = files[t] = { ready: uniform(0) }; let left = colourOnly ? 1 : 2;
  const get = (f, srgb) => { const x = loader.load(new URL(`../../assets/photo/${LOW ? 's/' : ''}${t}_${f}`, import.meta.url).href, () => { if (!--left) F.ready.value = 1; });
    x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = LOW ? 2 : 6; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x; };
  F.c = get('c.webp', true); if (colourOnly) return F; F.n = get('n.jpg', false); return F;
}
export const photosReady = () => Object.values(files).every((f) => f.ready.value > 0);

export function addPhoto(m, name, sw = U_PHOTO) {
  const P = PHOTO[name]; if (!P) return m;
  const F = photo(P.t), on = sw.mul(F.ready), a = normalWorld.abs(), p = positionWorld;
  // the face's own two axes in the world (the same choice as wuv): u, v and the directions they grow in
  const top = a.y.greaterThan(max(a.x, a.z)), side = a.x.greaterThan(a.z);
  let q = select(top, p.xz, select(side, p.zy, p.xy)), T = select(top, vec3(1, 0, 0), select(side, vec3(0, 0, 1), vec3(1, 0, 0))), B = select(top, vec3(0, 0, 1), vec3(0, 1, 0));
  if (P.rot) { q = vec2(q.y, q.x.negate()); const t = T; T = B; B = t.negate(); }
  const u = q.div(P.m), c0 = m.colorNode, r0 = m.roughnessNode || float(m.roughness ?? 1), n0 = m.normalNode || normalView;
  let c = texture(F.c, u).rgb;
  if (P.two && !LOW) { // a second, turned and rescaled look at the photo in slow patches: no visible repeat
    const u2 = vec2(u.x.mul(0.54).sub(u.y.mul(0.62)), u.x.mul(0.62).add(u.y.mul(0.54))).add(0.37);
    c = mix(c, texture(F.c, u2).rgb, smoothstep(-0.15, 0.15, mx_noise_float(p.mul(0.45).add(7.7))));
  }
  const s = texture(F.n, u), mean = MEAN[P.t], rel = mix(vec3(1), c.div(vec3(...mean)).min(3), P.k).max(0.05).mul(P.stain ? smoothstep(-0.5, 0.6, mx_noise_float(vec3(p.x.mul(0.5), p.y.mul(0.12), p.z.mul(0.5)))).mul(0.4).add(0.72) : float(1)); // stain: damp runs down old concrete
  const dry = smoothstep(0.16, 0.5, r0);
  const base = P.over ? c0 : (P.tint ? vec3(...P.base).mul(vertexColor().xyz) : vec3(...P.base)).mul(mix(float(0.5), float(1), dry));
  m.colorNode = mix(c0, base.mul(rel), on);
  m.roughnessNode = mix(r0, mix(r0, P.over ? r0.mul(s.b.mul(0.5).add(0.7)).min(1) : s.b.max(0.3), dry), on);
  const d = s.xy.mul(2).sub(1).mul(P.n), w = cameraViewMatrix.mul(vec4(T.mul(d.x).add(B.mul(d.y)), 0)).xyz;
  m.normalNode = mix(n0, normalize((P.over ? n0 : normalView).add(w.mul(dry))), on);
  return m;
}
// the fast path's surface: the photo's colour at its real size over the surface's own colour, one texture read
export function photoFast(name, own) {
  const P = PHOTO[name]; if (!P) return null;
  const F = photo(P.t, true), a = normalWorld.abs(), p = positionWorld, q = select(a.y.greaterThan(max(a.x, a.z)), p.xz, select(a.x.greaterThan(a.z), p.zy, p.xy)), u = (P.rot ? vec2(q.y, q.x.negate()) : q).div(P.m);
  const rel = mix(vec3(1), texture(F.c, u).rgb.div(vec3(...MEAN[P.t])).min(3), P.k).max(0.05), base = P.over ? own : P.tint ? vec3(...P.base).mul(vertexColor().xyz) : vec3(...P.base);
  return base.mul(mix(vec3(1), rel, F.ready));
}
export const PHOTO_NAMES = Object.keys(PHOTO).filter((n) => n !== 'facade'); // facades take theirs with upgrade 23
