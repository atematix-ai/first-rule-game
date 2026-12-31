// Procedural materials (TSL). No texture files needed; every material can be overridden by a
// texture slot later (data/slots.json -> tex_*). Patterns use world space so boxes of any size
// never stretch, and a procedural bump gives surface relief.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, positionWorld, normalWorld, positionView, normalView, faceDirection, mx_noise_float,
  mx_fractal_noise_float, mx_worley_noise_float, cameraViewMatrix, floor, fract, abs, mix, smoothstep, step, max, min, select, sin, uniform,
  color, time, length, clamp, pow, dot, cameraPosition, positionLocal, normalLocal, uv, oneMinus, vertexColor, hash, exp, fwidth } from 'three/tsl';

// Screen-derivative bump from any procedural height value (view-space normal out)
export const procBump = Fn(([h, s]) => {
  const dHdxy = vec2(h.dFdx(), h.dFdy()).mul(s);
  const vSigmaX = positionView.dFdx().normalize(), vSigmaY = positionView.dFdy().normalize(), vN = normalView;
  const R1 = vSigmaY.cross(vN), R2 = vN.cross(vSigmaX);
  const fDet = vSigmaX.dot(R1).mul(faceDirection);
  const vGrad = fDet.sign().mul(dHdxy.x.mul(R1).add(dHdxy.y.mul(R2)));
  return fDet.abs().mul(vN).sub(vGrad).normalize();
});

// Bump in real units on top of a given (already perturbed) view normal: h is a height in metres (times s),
// and the screen derivatives are not normalised, so a 2 mm pore tilts the normal like a 2 mm pore would
// whatever the distance (Mikkelsen's surface-gradient bump). Used by the fine detail of upgrade 2.
export const procBumpOn = Fn(([h, s, vN]) => {
  const dHdxy = vec2(h.dFdx(), h.dFdy()).mul(s);
  const vSigmaX = positionView.dFdx(), vSigmaY = positionView.dFdy();
  const R1 = vSigmaY.cross(vN), R2 = vN.cross(vSigmaX);
  const fDet = vSigmaX.dot(R1).mul(faceDirection);
  const vGrad = fDet.sign().mul(dHdxy.x.mul(R1).add(dHdxy.y.mul(R2)));
  return fDet.abs().mul(vN).sub(vGrad).normalize();
});

// World-space planar uv picked by the dominant normal axis (walls get xy / zy, floors xz)
export const wuv = Fn(() => {
  const n = normalWorld.abs();
  const uvx = vec2(positionWorld.z, positionWorld.y), uvy = vec2(positionWorld.x, positionWorld.z), uvz = vec2(positionWorld.x, positionWorld.y);
  return select(n.y.greaterThan(max(n.x, n.z)), uvy, select(n.x.greaterThan(n.z), uvx, uvz));
});

const N3 = (s) => positionWorld.mul(s);
import { defineUp } from './upgrades.js';
import { floorShine, puddleDark, quickWater, U_WATER } from './waters.js';
import { addPhoto, photoFast, PHOTO_NAMES } from './photo.js';
import { addWear, wearFast } from './wear.js';
import { addStreetWater, isGround } from './wetstreet.js';
import { FAST, fastWindows } from './fast.js';
import { realFacade, facadeTint, paneLight, addMatter, addWetLights, U_FACADE, U_MATTER } from './real.js';

// ---- Upgrade 1: procedural noise at three sizes (switch 'noise') -----------------------------------------
// Broad patches (~7 m), medium variation (~1 m) and fine grain (~4 cm), all in world metres so every surface
// gets the same real-world scale. Each family of materials uses it its own way (floors scuff, walls get grime
// blotches, paint fades, metal oxidises, fabric fades), and the fine grain fades out with distance so it never
// shimmers. Mixed in by a 0/1 uniform: off = the material exactly as before.
const U_NOISE = defineUp('noise', '1 · Procedural noise', { desc: 'Three-size colour and wear variation on large surfaces' });
const NOISE_OF = { asphalt: 'floor', tile: 'floor', deck: 'floor', stone: 'floor', roofslab: 'floor', rubble: 'floor', carpet: 'soft',
  concrete: 'wall', brick: 'wall', brickwin: 'wall', plaster: 'wall', plasterwin: 'wall', steel: 'metal', metal: 'metal', ribbed: 'metal',
  container: 'paint', paint: 'paint', paintd: 'paint', paintm: 'paint', wood: 'wood', crate: 'wood', roofwood: 'wood',
  velvet: 'soft', fabric: 'soft', awning: 'soft', marble: 'polish', sterile: 'polish', panel: 'polish', subway: 'polish', gold: 'polish', dialface: 'polish' };
const NOISE_P = { // brightness swing of each size (broad, medium, fine), warm/cool drift of the broad patches, kind of wear
  floor: [0.26, 0.13, 0.1, 0.05, 'scuff'], wall: [0.24, 0.12, 0.08, 0.06, 'grime'], paint: [0.2, 0.09, 0.06, 0.04, 'fade'],
  metal: [0.2, 0.1, 0.07, 0.05, 'oxide'], wood: [0.22, 0.11, 0.07, 0.05, 'fade'], soft: [0.2, 0.09, 0.09, 0.03, 'fade'], polish: [0.08, 0.04, 0.02, 0.02, ''],
};
const lum3 = (c) => vec3(dot(c, vec3(0.2126, 0.7152, 0.0722)));
function surfaceNoise(col, [b, md, f, hue, wear]) {
  const p = positionWorld;
  const B = mx_noise_float(p.mul(0.14)).mul(0.5).add(0.5);                // broad patches
  const M = mx_noise_float(p.mul(1.1).add(17.3)).mul(0.5).add(0.5);       // medium variation
  const fk = oneMinus(smoothstep(6, 22, length(p.sub(cameraPosition))));  // fine grain only up close
  const F = mx_noise_float(p.mul(26).add(41.7)).mul(fk);                  // fine grain (-1..1)
  const k = float(1).add(B.sub(0.5).mul(b * 2)).add(M.sub(0.5).mul(md * 2)).add(F.mul(f));
  let c = col.mul(k).mul(mix(vec3(1 + hue, 1, 1 - hue), vec3(1 - hue, 1, 1 + hue), B));
  const W = B.mul(0.55).add(M.mul(0.45));
  if (wear === 'scuff') c = mix(c, lum3(c).mul(1.18), smoothstep(0.55, 0.85, W).mul(0.45));          // pale scuffed paths
  if (wear === 'grime') c = c.mul(oneMinus(smoothstep(0.56, 0.88, W).mul(0.3)));                    // dark grime blotches
  if (wear === 'fade') c = mix(c, mix(lum3(c), c, 0.6).mul(1.12), smoothstep(0.55, 0.9, B).mul(0.4)); // sun-faded areas
  if (wear === 'oxide') c = mix(c, c.mul(vec3(1.05, 0.84, 0.68)), smoothstep(0.6, 0.9, W).mul(0.5));  // warm oxidised patches
  return c;
}

// ---- Upgrade 2: normal detail (switch 'normals') ----------------------------------------------------------
// Small relief that catches the light, per material family, sized in real metres (depths about 4-5x real, as
// game normal maps are, or soft light would show nothing): pores and hairline cracks
// in stone and concrete, trowel bumps and sand in render, orange peel and scratches on paint and metal, grain
// in wood, weave in cloth. Every layer fades by its own size against the pixel's footprint (fwidth), so a
// detail smaller than a pixel is gone before it can shimmer; glossy wet patches lose it too (water fills it).
export const U_NORMALS = defineUp('normals', '2 · Normal detail', { desc: 'Pores, cracks, grain, weave and scratches that catch the light' });
const PX = () => length(fwidth(positionWorld));                                    // metres per pixel here
export const lod = (freq) => oneMinus(smoothstep(0.18, 0.5, PX().mul(freq)));      // 1 while the feature is several pixels wide
const nz = (p) => mx_noise_float(p).mul(0.5).add(0.5);
const BUMP_OF = { asphalt: 'stone', tile: 'tile', stone: 'stone', roofslab: 'stone', rubble: 'stone', concrete: 'stone', deck: 'metal',
  brick: 'render', brickwin: 'render', plaster: 'render', plasterwin: 'render', steel: 'metal', metal: 'metal', ribbed: 'metal', rail: 'metal',
  container: 'paint', paint: 'paint', paintd: 'paint', paintm: 'paint', wood: 'wood', crate: 'wood', roofwood: 'wood',
  carpet: 'pile', velvet: 'pile', fabric: 'weave', awning: 'weave', marble: 'polish', sterile: 'polish', panel: 'polish', subway: 'polish', gold: 'metal', dialface: 'polish' };
function detailHeight(kind) {
  const p = positionWorld, u = wuv();
  if (kind === 'stone' || kind === 'tile') { // aggregate (~8 cm), pores (~1.5 cm), hairline cracks (cells ~1.5 m)
    const agg = nz(p.mul(12)).mul(lod(12));
    const pores = smoothstep(0.6, 0.72, nz(p.mul(65).add(3.1))).mul(lod(65));
    const crack = oneMinus(smoothstep(0.0, 0.012, mx_worley_noise_float(p.mul(0.7)).sub(0.06).abs())).mul(lod(40)).mul(kind === 'tile' ? 0.4 : 1);
    return [agg.mul(0.006).sub(pores.mul(0.008)).sub(crack.mul(0.01)), 1];
  }
  if (kind === 'render') { // trowel undulation (~40 cm), sand (~1 cm)
    const trowel = mx_fractal_noise_float(p.mul(2.4), 2, 2, 0.5).mul(lod(5));
    const sand = nz(p.mul(95)).mul(lod(95));
    return [trowel.mul(0.02).add(sand.mul(0.003)), 1];
  }
  if (kind === 'metal' || kind === 'paint') { // orange peel (~2 cm) and fine scratches in scattered patches
    const peel = nz(p.mul(55)).mul(lod(55));
    const line = oneMinus(smoothstep(0.0, 0.05, mx_noise_float(vec3(u.x.mul(1.6), u.y.mul(70), 0.3)).abs()));
    const scr = line.mul(smoothstep(0.55, 0.75, nz(p.mul(1.3)))).mul(lod(70));
    return [peel.mul(kind === 'paint' ? 0.0012 : 0.0008).sub(scr.mul(0.002)), 1];
  }
  if (kind === 'wood') { // grain along the board and open pores
    const grain = nz(vec3(u.x.mul(90), u.y.mul(2.5), 0.7)).mul(lod(90));
    const pores = smoothstep(0.65, 0.8, nz(vec3(u.x.mul(140), u.y.mul(12), 0.2))).mul(lod(140));
    return [grain.mul(0.003).sub(pores.mul(0.002)), 1];
  }
  if (kind === 'weave') { // canvas threads (~3 mm)
    const w = sin(u.x.mul(2100)).mul(sin(u.y.mul(2100))).mul(0.5).add(0.5).mul(lod(330));
    const slub = nz(vec3(u.x.mul(30), u.y.mul(300), 0.1)).mul(lod(300));
    return [w.mul(0.0015).add(slub.mul(0.0008)), 1];
  }
  if (kind === 'pile') { // carpet / velvet pile
    const pile = nz(p.mul(160)).mul(lod(160)), tuft = nz(p.mul(28)).mul(lod(28));
    return [pile.mul(0.003).add(tuft.mul(0.004)), 1];
  }
  // polish: a faint orange peel and the odd fine scratch
  const peel = nz(p.mul(45)).mul(lod(45));
  const scr = oneMinus(smoothstep(0.0, 0.04, mx_noise_float(vec3(u.x.mul(2), u.y.mul(90), 1.7)).abs())).mul(smoothstep(0.65, 0.8, nz(p.mul(0.9)))).mul(lod(90));
  return [peel.mul(0.0004).sub(scr.mul(0.001)), 1];
}
// ---- Upgrade 3: roughness that behaves like the real thing (switch 'rough') --------------------------------
// Each family keeps its own real-world level (the material's roughness, wet puddles included) and gets variation
// across the surface so reflections are never perfectly even: floors have damp patches and paths polished by feet,
// walls damp patches, paint and metal greasy hand smudges, polished stone and tiles dull smears, wood oiled and
// dry boards, cloth stays matte with a slight nap.
export const U_BRICKWIN = defineUp('brickwin', '15 · Brick facades', { desc: 'Tall brick walls in the districts get windows with rooms, sills, lintels, shutters and soot' });
export const BRICK_FLOOR = uniform(0); // ground height of the level the windows count floors from
export const U_ROUGH = defineUp('rough', '3 · Roughness', { desc: 'Real roughness per material, with smudges, wear and damp patches' });
const ROUGH_OF = { asphalt: 'floor', tile: 'floor', stone: 'floor', roofslab: 'floor', rubble: 'floor', deck: 'floor', concrete: 'wall', brick: 'wall', brickwin: 'wall', plaster: 'wall', plasterwin: 'wall',
  steel: 'metal', metal: 'metal', ribbed: 'metal', rail: 'metal', container: 'metal', paint: 'metal', paintd: 'metal', paintm: 'metal', gold: 'metal',
  wood: 'wood', crate: 'wood', roofwood: 'wood', carpet: 'soft', velvet: 'soft', fabric: 'soft', awning: 'soft', spice: 'soft',
  marble: 'polish', sterile: 'polish', panel: 'polish', subway: 'polish', dialface: 'polish', glass: 'polish' };
export function roughVar(r, fam, p = positionWorld) {
  const S = nz(p.mul(2.3).add(5.1)), D = nz(p.mul(0.35).add(9.7)), V = nz(p.mul(6).add(2.2));
  const smudge = smoothstep(0.6, 0.76, S), damp = smoothstep(0.62, 0.8, D);
  let o;
  if (fam === 'floor') { const path = smoothstep(0.55, 0.85, nz(p.mul(0.14)).mul(0.55).add(nz(p.mul(1.1).add(17.3)).mul(0.45))); o = r.mul(V.mul(0.3).add(0.85)).mul(oneMinus(damp.mul(0.4))).mul(oneMinus(path.mul(0.22))); }
  else if (fam === 'wall') o = r.mul(V.mul(0.2).add(0.9)).mul(oneMinus(damp.mul(0.3)));
  else if (fam === 'metal') o = r.mul(V.mul(0.3).add(0.85)).mul(oneMinus(smudge.mul(0.35)));
  else if (fam === 'wood') o = r.mul(V.mul(0.4).add(0.8));
  else if (fam === 'soft') o = r.mul(V.mul(0.16).add(0.92));
  else { // polish: dull smears and a hazy lane where feet pass, the rest stays mirror-like
    const lane = smoothstep(0.5, 0.75, nz(p.mul(0.3).add(3.3)));
    o = r.add(smudge.mul(0.16)).add(lane.mul(0.12)).add(V.mul(0.04));
  }
  return clamp(o, 0.03, 1);
}
// Dry base levels brought to real values where the first pass was off: glazed tile and polished stone are
// glossier, enamel paint is satin, anti-slip deck is rougher (ratios keep each material's own wet/rust maps)
const REAL = { tile: 0.55, marble: 0.6, sterile: 0.7, paint: 0.75, paintd: 0.75, deck: 1.3, crate: 1.1 };
function addRough(m, name, fam) {
  const r0 = m.roughnessNode || float(m.roughness ?? 1);
  const r = REAL[name] ? clamp(r0.mul(REAL[name]), 0.03, 1) : r0;
  m.roughnessNode = mix(r0, roughVar(r, fam), U_ROUGH);
}
function addDetail(m, kind) {
  const base = m.normalNode || normalView;
  const [h, s] = detailHeight(kind);
  const rough = m.roughnessNode || float(m.roughness ?? 1);
  const k = kind === 'polish' ? float(1) : smoothstep(0.1, 0.35, rough); // wet / polished patches are filled smooth
  const far = oneMinus(smoothstep(12, 35, length(positionWorld.sub(cameraPosition))));
  m.normalNode = mix(base, procBumpOn(h.mul(k).mul(far), float(s), base), U_NORMALS);
}
// Global wetness / grime controls (the night/rain later drives these)
export const ENV = { wet: uniform(0.0), dirt: uniform(1.0) };

function std(o) { const m = new THREE.MeshStandardNodeMaterial(o); return m; }
// a floor under a roof: the same material built with no rain on it (material name + '_in')
let DRY = false; const WET = () => (DRY ? float(0) : ENV.wet);
const VC = () => vertexColor().xyz;
// Rain on the ground: puddles that gather where the noise is low, and on every wet horizontal
// surface a field of ripple rings (one per 0.5 m cell, random phase) bent into the normal.
const flat = () => smoothstep(0.6, 0.9, normalWorld.y);
export const rainRipple = Fn(() => {
  const q = positionWorld.xz.div(0.5), cell = floor(q), f = fract(q).sub(0.5);
  const h1 = hash(cell.x.add(cell.y.mul(57.0))), t = fract(time.mul(0.9).add(h1));
  const d = length(f.add(vec2(h1.sub(0.5).mul(0.4), fract(h1.mul(7.3)).sub(0.5).mul(0.4))));
  const ring = exp(abs(d.sub(t.mul(0.42))).mul(-34)).mul(oneMinus(t)).mul(sin(d.mul(60).sub(time.mul(12))).mul(0.5).add(0.5));
  return ring.mul(ENV.wet).mul(flat());
});
function wetten(m, baseCol, baseRough, bumpH, bumpS) {
  const pud = smoothstep(0.58, 0.66, mx_fractal_noise_float(N3(0.14), 3, 2, 0.5).mul(0.5).add(0.5)).mul(flat());
  const w = clamp(WET().mul(flat()).mul(0.4).add(pud.mul(WET())), 0, 1);
  m.colorNode = baseCol.mul(mix(float(1), float(0.5), w));
  m.roughnessNode = mix(baseRough, float(0.08), w);
  m.normalNode = procBump(bumpH.mul(oneMinus(w.mul(0.85))).add((DRY ? float(0) : rainRipple()).mul(0.6)), bumpS);
  return m;
}

const BUILD = {
  // a near facade with a room behind every window (interior mapping, see interiorWindows below)
  facade() { const m = std({ roughness: 0.9, metalness: 0 }); const I = interiorWindows({ dayK: 0, glow: 2.4, cellW: 2.6, cellH: 3.3 }); return facadeMat(m, I); },
  asphalt() {
    const n = mx_fractal_noise_float(N3(0.6), 4, 2.0, 0.5).mul(0.5).add(0.5);
    const grit = mx_noise_float(N3(14)).mul(0.5).add(0.5);
    const puddle = smoothstep(0.66, 0.7, mx_fractal_noise_float(N3(0.16), 3, 2, 0.5).mul(0.5).add(0.5));
    const crack = oneMinus(smoothstep(0.0, 0.035, mx_worley_noise_float(N3(0.35)).sub(0.0).abs().mul(0.08))).mul(0.6);
    const base = mix(vec3(0.045, 0.045, 0.05), vec3(0.11, 0.105, 0.1), n.mul(grit.mul(0.5).add(0.5)));
    const m = std({ roughness: 0.9, metalness: 0 });
    const wet = clamp(puddle.add(ENV.wet), 0, 1);
    m.colorNode = base.mul(mix(float(1), float(0.55), wet)).mul(oneMinus(crack.mul(0.5)));
    m.roughnessNode = mix(float(0.92).sub(grit.mul(0.12)), float(0.14), wet);
    m.normalNode = procBump(grit.mul(0.6).add(n).mul(oneMinus(wet)), float(0.02));
    return m;
  },
  concrete() {
    const u = wuv(); const n = mx_fractal_noise_float(N3(0.8), 4, 2, 0.5).mul(0.5).add(0.5);
    const pores = smoothstep(0.62, 0.7, mx_noise_float(N3(22)).mul(0.5).add(0.5));
    const seam = oneMinus(smoothstep(0.0, 0.012, abs(fract(u.y.div(1.2)).sub(0.5)).sub(0.488))).mul(0.5);
    const stain = smoothstep(0.3, 0.9, mx_fractal_noise_float(vec3(positionWorld.x.mul(0.3), positionWorld.y.mul(0.06), positionWorld.z.mul(0.3)), 3, 2, .5).mul(.5).add(.5)).mul(ENV.dirt);
    const m = std({ roughness: 0.85 });
    m.colorNode = mix(vec3(0.33, 0.32, 0.3), vec3(0.47, 0.46, 0.43), n).mul(oneMinus(pores.mul(0.35))).mul(oneMinus(seam)).mul(oneMinus(stain.mul(0.35)));
    m.roughnessNode = float(0.8).add(pores.mul(0.15));
    m.normalNode = procBump(n.mul(0.5).sub(pores.mul(0.6)).sub(seam), float(0.015));
    return m;
  },
  brick() {
    const u = wuv(); const bw = float(0.25), bh = float(0.0833);
    const row = floor(u.y.div(bh)); const ux = u.x.div(bw).add(row.mod(2).mul(0.5));
    const fx = fract(ux), fy = fract(u.y.div(bh));
    const mortar = max(oneMinus(smoothstep(0.0, 0.06, min(fx, oneMinus(fx)).mul(bw).div(0.25).mul(4))), oneMinus(smoothstep(0.0, 0.1, min(fy, oneMinus(fy)).mul(1.5))));
    const id = mx_noise_float(vec3(floor(ux), row, 0.5).mul(1.7)).mul(0.5).add(0.5);
    const n = mx_noise_float(N3(9)).mul(0.5).add(0.5);
    const soot = smoothstep(0.2, 0.9, mx_fractal_noise_float(vec3(positionWorld.x.mul(.2), positionWorld.y.mul(.4), positionWorld.z.mul(.2)), 3, 2, .5).mul(.5).add(.5));
    const brickC = mix(vec3(0.32, 0.12, 0.08), vec3(0.5, 0.24, 0.15), id).mul(n.mul(0.3).add(0.75));
    const m = std({ roughness: 0.9 });
    m.colorNode = mix(brickC, vec3(0.32, 0.3, 0.27), mortar).mul(oneMinus(soot.mul(0.5)));
    m.normalNode = procBump(oneMinus(mortar).add(n.mul(0.15)), float(0.02));
    return m;
  },
  metal() {
    const u = wuv(); const n = mx_fractal_noise_float(N3(1.5), 3, 2, .5).mul(.5).add(.5);
    const tread = smoothstep(0.35, 0.5, sin(u.x.add(u.y).mul(40)).mul(sin(u.x.sub(u.y).mul(40))));
    const rust = smoothstep(0.55, 0.75, mx_fractal_noise_float(N3(0.7), 4, 2, .5).mul(.5).add(.5));
    const m = std({ metalness: 0.9, roughness: 0.4 });
    m.colorNode = mix(vec3(0.45, 0.46, 0.47).mul(n.mul(0.3).add(0.7)), vec3(0.35, 0.16, 0.07), rust);
    m.metalnessNode = mix(float(0.9), float(0.2), rust); m.roughnessNode = mix(float(0.35), float(0.85), rust).add(tread.mul(0.1));
    m.normalNode = procBump(tread.mul(0.5).add(rust.mul(0.3)), float(0.01));
    return m;
  },
  crate() {
    const u = wuv(); const n = mx_noise_float(vec3(u.x.mul(0.6), u.y.mul(18), 0.3)).mul(.5).add(.5);
    const plank = fract(u.y.mul(4.2)); const gap = oneMinus(smoothstep(0.0, 0.06, min(plank, oneMinus(plank))));
    const grain = mx_noise_float(vec3(u.x.mul(1.2), u.y.mul(60), 0)).mul(0.5).add(0.5);
    const m = std({ roughness: 0.8 });
    m.colorNode = mix(vec3(0.36, 0.24, 0.13), vec3(0.55, 0.4, 0.24), n.mul(0.6).add(grain.mul(0.4))).mul(oneMinus(gap.mul(0.7)));
    m.normalNode = procBump(oneMinus(gap).add(grain.mul(0.1)), float(0.02));
    return m;
  },
  container() {
    const u = wuv(); const rib = sin(u.x.mul(Math.PI * 2 / 0.3)).mul(0.5).add(0.5);
    const rust = smoothstep(0.6, 0.8, mx_fractal_noise_float(N3(0.5), 4, 2, .5).mul(.5).add(.5));
    const streak = smoothstep(0.5, 1, mx_noise_float(vec3(positionWorld.x.mul(3), positionWorld.y.mul(0.2), positionWorld.z.mul(3))).mul(.5).add(.5)).mul(0.4);
    const m = std({ metalness: 0.5, roughness: 0.55 });
    m.colorNode = mix(vec3(0.07, 0.25, 0.3), vec3(0.3, 0.13, 0.06), rust).mul(oneMinus(streak)).mul(rib.mul(0.15).add(0.85));
    m.roughnessNode = mix(float(0.5), float(0.9), rust);
    m.normalNode = procBump(rib, float(0.06));
    return m;
  },
  rail() { const m = std({ metalness: 0.85, roughness: 0.35, color: 0x8a8f94 }); return m; },
  tile() {
    const u = wuv(), g = u.div(0.5), f = fract(g), id = floor(g);
    const grout = oneMinus(smoothstep(0.0, 0.05, min(min(f.x, oneMinus(f.x)), min(f.y, oneMinus(f.y)))));
    const chk = fract(id.x.add(id.y).mul(0.5)).mul(2);
    const var1 = hash(id.x.add(id.y.mul(91.0))), wear = mx_fractal_noise_float(N3(0.4), 3, 2, .5).mul(.5).add(.5);
    const c = mix(vec3(0.42, 0.33, 0.24), vec3(0.62, 0.56, 0.46), chk).mul(var1.mul(0.2).add(0.85)).mul(wear.mul(0.35).add(0.7));
    const m = std({ roughness: 0.6 });
    return wetten(m, mix(c, vec3(0.16, 0.15, 0.14), grout).mul(VC()), float(0.55).add(grout.mul(0.4)), oneMinus(grout).add(var1.mul(0.1)), float(0.02));
  },
  plaster() {
    const n = mx_fractal_noise_float(N3(0.9), 4, 2, 0.5).mul(0.5).add(0.5);
    const pn = mx_fractal_noise_float(N3(0.75), 4, 2, 0.5).mul(0.5).add(0.5);
    const peel = smoothstep(0.725, 0.735, pn), peelRim = smoothstep(0.7, 0.725, pn).mul(oneMinus(peel));
    const streak = smoothstep(0.45, 1.0, mx_noise_float(vec3(positionWorld.x.mul(2.5), positionWorld.y.mul(0.12), positionWorld.z.mul(2.5))).mul(.5).add(.5)).mul(0.3);
    const splash = oneMinus(smoothstep(0.0, 1.4, positionWorld.y)).mul(n.mul(0.4).add(0.6)).mul(0.35); // grime where the rain splashes up
    const base = VC().mul(n.mul(0.25).add(0.8)).mul(oneMinus(streak)).mul(oneMinus(peelRim.mul(0.35))).mul(oneMinus(splash));
    const brickUnder = mix(vec3(0.42, 0.4, 0.37), vec3(0.4, 0.22, 0.15), step(0.5, mx_noise_float(N3(2.0)).mul(.5).add(.5))).mul(n.mul(0.4).add(0.7)); // grey render, brick in places
    const m = std({ roughness: 0.92 });
    // tops of buildings are roofs: dark bitumen with patched seams, wet like the street
    const top = smoothstep(0.75, 0.95, normalWorld.y);
    const patch = smoothstep(0.5, 0.55, mx_noise_float(N3(0.3)).mul(.5).add(.5));
    const roof = mix(vec3(0.13, 0.125, 0.12), vec3(0.2, 0.17, 0.14), patch).mul(n.mul(0.35).add(0.75));
    const wall = mix(base, brickUnder, peel);
    const wm = wetten(m, mix(wall, roof, top), mix(float(0.92), float(0.7), top), n.mul(0.4).add(peel.mul(0.8)).mul(oneMinus(top)).add(n.mul(top).mul(0.3)), float(0.02));
    wm.colorNode = mix(wall, roof.mul(mix(float(1), float(0.5), ENV.wet.mul(0.7))), top);
    return wm;
  },
  // upgrade 15 (switch 'brickwin'): tall brick walls in the districts get windows with a room behind each, a stone
  // sill and lintel, closed shutters on some, soot streaks above the lit ones; the ground floor stays bare brick.
  // Off: the plain brick it replaces (the same material, so the switch is live).
  brickwin() {
    const m = BUILD.brick(), base = m.colorNode, bn = m.normalNode, I = interiorWindows({ dayK: 0, glow: 1.5, cellW: 2.8, cellH: 3.3 });
    const up = smoothstep(3.3, 3.5, positionWorld.y.sub(BRICK_FLOOR)).mul(oneMinus(smoothstep(0.4, 0.6, normalWorld.y.abs()))).mul(U_BRICKWIN);
    const { fu, fy, r2, r3 } = I;
    const box = (a, b, c, d) => step(a, fu).mul(step(fu, b)).mul(step(c, fy)).mul(step(fy, d));
    const sill = box(0.1, 0.9, 0.13, 0.21).mul(up), lintel = box(0.12, 0.88, 0.82, 0.9).mul(up);
    const reveal = box(0.16, 0.84, 0.21, 0.82).mul(oneMinus(box(0.2, 0.84, 0.21, 0.78))).mul(up);
    const shut = step(0.74, r3.mul(0.6).add(r2.mul(0.4))).mul(up);
    const slat = fract(fy.mul(22)).sub(0.5).abs().mul(2), split = step(fu.sub(0.5).abs(), 0.012);
    const shutC = mix(vec3(0.2, 0.26, 0.22), vec3(0.34, 0.22, 0.14), step(0.5, r2)).mul(slat.mul(0.35).add(0.65)).mul(oneMinus(split.mul(0.6)));
    const soot = box(0.14, 0.86, 0.9, 1.0).mul(up).mul(fy.sub(0.9).div(0.1).oneMinus()).mul(step(0.4, r2));
    const drip = box(0.12, 0.88, 0.0, 0.13).mul(up).mul(smoothstep(0.35, 0.9, mx_noise_float(vec3(fu.mul(14).add(I.cu.mul(3.1)), fy.mul(0.6), 0.5)).mul(.5).add(.5)));
    const w = I.win.mul(up), glass = w.mul(oneMinus(shut));
    let col = mix(base, vec3(0.55, 0.52, 0.46), sill.max(lintel));
    col = col.mul(oneMinus(drip.mul(0.4))).mul(oneMinus(reveal.mul(0.6))).mul(oneMinus(soot.mul(0.5)));
    col = mix(col, vec3(0.03, 0.035, 0.04), glass);
    m.colorNode = mix(col, shutC, w.mul(shut));
    { const P = paneLight(I.cu, I.cy, I.isX); m.emissiveNode = I.emissive.mul(up).mul(oneMinus(shut)).mul(mix(float(1), oneMinus(P.F), U_MATTER)).add(P.light.mul(glass).mul(U_MATTER)); }
    m.roughnessNode = mix(float(0.9), float(0.08), glass); m.metalnessNode = I.metal.mul(glass);
    m.normalNode = bn; // the window parts are flat; the brick keeps its mortar bump
    return m;
  },
  // plaster facades with rooms behind the upper-floor windows (the ground floor keeps its shutters)
  plasterwin() {
    const m = BUILD.plaster(), I = interiorWindows({ dayK: 0, glow: 1.35, cellW: 2.6, cellH: 3.2 });
    const up = smoothstep(3.3, 3.5, positionWorld.y).mul(oneMinus(smoothstep(0.4, 0.6, normalWorld.y.abs())));
    const { fu, fy, r2, r3 } = I;
    const box = (a, b, c, d) => step(a, fu).mul(step(fu, b)).mul(step(c, fy)).mul(step(fy, d));
    // plaster trim round the opening, a sill under it, a dark reveal inside the frame (fake depth: deeper on top and left)
    const trim = box(0.11, 0.89, 0.15, 0.88).mul(up), sill = box(0.09, 0.91, 0.13, 0.2).mul(up);
    const reveal = box(0.16, 0.84, 0.22, 0.82).mul(oneMinus(box(0.19, 0.84, 0.22, 0.78))).mul(up);
    // closed wooden shutters on some windows (slats), the rest show their room
    const shut = step(0.72, r3.mul(0.6).add(r2.mul(0.4))).mul(up);
    const slat = fract(fy.mul(22)).sub(0.5).abs().mul(2), split = step(fu.sub(0.5).abs(), 0.012);
    const shutC = mix(mix(vec3(0.16, 0.3, 0.24), vec3(0.32, 0.2, 0.12), step(0.5, r2)), vec3(0.18, 0.26, 0.36), step(0.8, r3)).mul(slat.mul(0.35).add(0.65)).mul(oneMinus(split.mul(0.6)));
    // rust-brown drips running down from each sill
    const drip = box(0.12, 0.88, 0.0, 0.14).mul(up).mul(smoothstep(0.35, 0.9, mx_noise_float(vec3(fu.mul(14).add(I.cu.mul(3.1)), fy.mul(0.6), 0.5)).mul(.5).add(.5))).mul(fy.div(0.14).mul(0.6).add(0.4));
    const w = I.win.mul(up), glass = w.mul(oneMinus(shut));
    let col = mix(m.colorNode, m.colorNode.mul(1.18).add(0.03), trim.max(sill));
    col = col.mul(oneMinus(drip.mul(0.45))).mul(oneMinus(reveal.mul(0.55)));
    col = mix(col, vec3(0.03, 0.035, 0.04), glass);
    m.colorNode = mix(col, shutC, w.mul(shut));
    const P = paneLight(I.cu, I.cy, I.isX); m.emissiveNode = I.emissive.mul(up).mul(oneMinus(shut)).mul(mix(float(1), oneMinus(P.F), U_MATTER)).add(P.light.mul(glass).mul(U_MATTER)).add(shutC.mul(w).mul(shut).mul(step(0.45, r2)).mul(0.08));
    m.roughnessNode = mix(m.roughnessNode, float(0.08), glass); m.metalnessNode = I.metal.mul(glass);
    return m;
  },
  wood() {
    const u = wuv(), pl = fract(u.x.mul(3.3)), gap = oneMinus(smoothstep(0.0, 0.05, min(pl, oneMinus(pl))));
    const grain = mx_noise_float(vec3(u.x.mul(30), u.y.mul(1.4), 0.2)).mul(.5).add(.5), id = hash(floor(u.x.mul(3.3)));
    const c = mix(vec3(0.24, 0.15, 0.08), vec3(0.42, 0.29, 0.17), grain.mul(0.6).add(id.mul(0.4))).mul(oneMinus(gap.mul(0.6))).mul(VC());
    return wetten(std({ roughness: 0.8 }), c, float(0.8), oneMinus(gap).add(grain.mul(0.15)), float(0.02));
  },
  rubble() {
    const w = mx_worley_noise_float(N3(2.2)), n = mx_fractal_noise_float(N3(3), 3, 2, .5).mul(.5).add(.5);
    const m = std({ roughness: 0.95 });
    m.colorNode = mix(vec3(0.2, 0.18, 0.16), vec3(0.45, 0.4, 0.34), n).mul(w.mul(0.6).add(0.5)).mul(VC());
    m.normalNode = procBump(w.add(n.mul(0.5)), float(0.08));
    return m;
  },
  stone() {
    const u = wuv(), bw = float(0.9), bh = float(0.45), row = floor(u.y.div(bh)), ux = u.x.div(bw).add(row.mod(2).mul(0.5));
    const fx = fract(ux), fy = fract(u.y.div(bh));
    const joint = max(oneMinus(smoothstep(0.0, 0.04, min(fx, oneMinus(fx)))), oneMinus(smoothstep(0.0, 0.08, min(fy, oneMinus(fy)))));
    const id = hash(floor(ux).add(row.mul(31.0))), n = mx_fractal_noise_float(N3(2.5), 3, 2, .5).mul(.5).add(.5);
    const c = mix(vec3(0.5, 0.45, 0.37), vec3(0.66, 0.6, 0.5), id).mul(n.mul(0.3).add(0.75));
    return wetten(std({ roughness: 0.85 }), mix(c, vec3(0.2, 0.18, 0.16), joint).mul(VC()), float(0.85), oneMinus(joint).add(n.mul(0.2)), float(0.025));
  },
  roofslab() {
    const n = mx_fractal_noise_float(N3(0.7), 4, 2, .5).mul(.5).add(.5);
    const tar = smoothstep(0.55, 0.6, mx_fractal_noise_float(N3(0.25), 3, 2, .5).mul(.5).add(.5));
    const c = mix(vec3(0.24, 0.235, 0.22).mul(n.mul(0.3).add(0.8)), vec3(0.04, 0.04, 0.045), tar).mul(VC());
    return wetten(std({ roughness: 0.85 }), c, mix(float(0.88), float(0.35), tar), n, float(0.015));
  },
  roofwood() {
    const u = wuv(), beam = fract(u.x.div(1.2)), b = smoothstep(0.0, 0.1, min(beam, oneMinus(beam)));
    const m = std({ roughness: 0.9 });
    m.colorNode = mix(vec3(0.06, 0.04, 0.03), vec3(0.2, 0.13, 0.08), b).mul(VC());
    m.normalNode = procBump(b, float(0.05));
    return m;
  },
  // ---- deco materials: colour comes from the vertex colours the deco builders write
  paint() {
    const n = mx_fractal_noise_float(N3(1.3), 3, 2, .5).mul(.5).add(.5), g = mx_noise_float(N3(18)).mul(.5).add(.5);
    const m = std({ roughness: 0.75 });
    m.colorNode = VC().mul(n.mul(0.3).add(0.75)).mul(g.mul(0.12).add(0.9));
    m.normalNode = procBump(g.mul(0.3).add(n.mul(0.2)), float(0.01));
    return m;
  },
  paintd() { const m = BUILD.paint(); m.side = THREE.DoubleSide; return m; },
  paintm() {
    const n = mx_fractal_noise_float(N3(1.7), 3, 2, .5).mul(.5).add(.5), rust = smoothstep(0.62, 0.8, mx_fractal_noise_float(N3(0.9), 3, 2, .5).mul(.5).add(.5));
    const m = std({ roughness: 0.45, metalness: 0.6 });
    m.colorNode = mix(VC().mul(n.mul(0.25).add(0.8)), vec3(0.3, 0.14, 0.06), rust.mul(0.7));
    m.roughnessNode = mix(float(0.4), float(0.85), rust); m.metalnessNode = mix(float(0.65), float(0.2), rust);
    return m;
  },
  ribbed() {
    const r = sin(positionWorld.y.mul(Math.PI * 2 / 0.09)).mul(0.5).add(0.5), n = mx_fractal_noise_float(N3(1.1), 3, 2, .5).mul(.5).add(.5);
    const m = std({ roughness: 0.5, metalness: 0.5 });
    m.colorNode = VC().mul(r.mul(0.25).add(0.7)).mul(n.mul(0.3).add(0.75));
    m.normalNode = procBump(r, float(0.03));
    return m;
  },
  fabric() {
    const u = uv(), weave = sin(positionLocal.x.mul(260)).mul(sin(positionLocal.y.mul(260))).mul(0.5).add(0.5), n = mx_noise_float(N3(2)).mul(.5).add(.5);
    const m = std({ roughness: 0.95, side: THREE.DoubleSide });
    m.colorNode = VC().mul(weave.mul(0.12).add(0.85)).mul(n.mul(0.25).add(0.8));
    return m;
  },
  awning() {
    const st = step(0.5, fract(positionLocal.x.mul(1.1)));
    const m = std({ roughness: 0.9, side: THREE.DoubleSide });
    m.colorNode = mix(VC(), vec3(0.85, 0.82, 0.74), st.mul(0.85)).mul(mx_noise_float(N3(1.5)).mul(0.15).add(0.85));
    return m;
  },
  spice() {
    const g = mx_noise_float(N3(40)).mul(.5).add(.5), n = mx_noise_float(N3(3)).mul(.5).add(.5);
    const m = std({ roughness: 1 });
    m.colorNode = VC().mul(g.mul(0.3).add(0.75)).mul(n.mul(0.2).add(0.9));
    m.normalNode = procBump(g, float(0.01));
    return m;
  },
  glass() {
    const m = std({ roughness: 0.06, metalness: 0.1 });
    m.colorNode = VC(); m.envMapIntensity = 1.4;
    return m;
  },
  water() {
    const m = std({ roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.85 });
    m.colorNode = VC();
    m.normalNode = procBump(rainRipple().mul(1.5).add(mx_noise_float(vec3(positionWorld.x.mul(0.8), time.mul(0.4), positionWorld.z.mul(0.8))).mul(0.2)), float(0.03));
    return m;
  },
  // ---- district 2: the opera and the metro
  marble() { // cream marble with grey veins, polished; colour multiplies the vertex tint
    const w = mx_worley_noise_float(N3(0.45)), v1 = oneMinus(smoothstep(0.0, 0.035, w.sub(0.12).abs()));
    const n = mx_fractal_noise_float(N3(1.2), 4, 2, .5).mul(.5).add(.5), v2 = oneMinus(smoothstep(0.0, 0.02, mx_fractal_noise_float(N3(0.9), 3, 2, .5).abs()));
    const c = mix(vec3(0.78, 0.74, 0.66), vec3(0.9, 0.87, 0.8), n).mul(oneMinus(v1.mul(0.35).add(v2.mul(0.25)))).mul(VC());
    const m = std({ roughness: 0.14 }); m.colorNode = c; m.roughnessNode = float(0.12).add(n.mul(0.1)); return m;
  },
  gold() {
    const n = mx_fractal_noise_float(N3(2.5), 3, 2, .5).mul(.5).add(.5), tarn = smoothstep(0.55, 0.8, mx_fractal_noise_float(N3(0.8), 3, 2, .5).mul(.5).add(.5));
    const m = std({ metalness: 1, roughness: 0.3 });
    m.colorNode = mix(vec3(0.85, 0.62, 0.25), vec3(0.35, 0.26, 0.12), tarn.mul(0.7)).mul(n.mul(0.2).add(0.85)).mul(VC());
    m.roughnessNode = mix(float(0.22), float(0.6), tarn); return m;
  },
  velvet() {
    const n = mx_noise_float(N3(6)).mul(.5).add(.5), sheen = oneMinus(normalView.z.abs()).pow(2);
    const m = std({ roughness: 1 }); m.colorNode = VC().mul(n.mul(0.15).add(0.75)).add(VC().mul(sheen.mul(0.6))); return m;
  },
  subway() { // small glossy wall tiles (metro), the vertex colour sets the band colour
    const u = wuv(), g = vec2(u.x.div(0.3), u.y.div(0.15)), row = floor(g.y), gx = g.x.add(row.mod(2).mul(0.5)), f = vec2(fract(gx), fract(g.y));
    const grout = oneMinus(smoothstep(0.0, 0.06, min(min(f.x, oneMinus(f.x)), min(f.y, oneMinus(f.y)).mul(2))));
    const dirt = smoothstep(0.4, 1, mx_fractal_noise_float(vec3(positionWorld.x.mul(0.4), positionWorld.y.mul(0.15), positionWorld.z.mul(0.4)), 3, 2, .5).mul(.5).add(.5));
    const id = hash(floor(gx).add(row.mul(73.0)));
    const m = std({ roughness: 0.12 });
    m.colorNode = mix(VC().mul(id.mul(0.08).add(0.92)), vec3(0.12, 0.12, 0.1), grout).mul(oneMinus(dirt.mul(0.45)));
    m.roughnessNode = mix(float(0.1), float(0.8), grout.max(dirt.mul(0.6)));
    m.normalNode = procBump(oneMinus(grout), float(0.01)); return m;
  },
  // ---- district 3: the port
  steel() { // painted hull plate with weld seams and rivets
    const u = wuv(), f = vec2(fract(u.x.div(2.4)), fract(u.y.div(1.2)));
    const seam = oneMinus(smoothstep(0.0, 0.01, min(min(f.x, oneMinus(f.x)).mul(2.4), min(f.y, oneMinus(f.y)).mul(1.2))));
    const rv = vec2(fract(u.x.div(0.3)), fract(u.y.div(1.2))), riv = oneMinus(smoothstep(0.02, 0.05, length(vec2(rv.x.sub(0.5).mul(0.3), min(rv.y, oneMinus(rv.y)).mul(1.2).sub(0.06)))));
    const rust = smoothstep(0.6, 0.8, mx_fractal_noise_float(N3(0.6), 4, 2, .5).mul(.5).add(.5)), drip = smoothstep(0.55, 1, mx_noise_float(vec3(positionWorld.x.mul(4), positionWorld.y.mul(0.15), positionWorld.z.mul(4))).mul(.5).add(.5)).mul(0.35);
    const m = std({ metalness: 0.4, roughness: 0.6 });
    m.colorNode = mix(VC(), vec3(0.32, 0.14, 0.06), rust.max(drip.mul(0.6))).mul(oneMinus(seam.mul(0.4)));
    m.roughnessNode = mix(float(0.55), float(0.9), rust);
    m.normalNode = procBump(riv.mul(0.6).sub(seam.mul(0.5)).add(rust.mul(0.2)), float(0.02)); return m;
  },
  deck() { // anti-slip steel deck, painted, worn along walk lines
    const u = wuv(), d = sin(u.x.add(u.y).mul(30)).mul(sin(u.x.sub(u.y).mul(30))), dia = smoothstep(0.5, 0.7, d);
    const wear = smoothstep(0.4, 0.9, mx_fractal_noise_float(N3(0.3), 3, 2, .5).mul(.5).add(.5));
    const m = std({ metalness: 0.6, roughness: 0.55 });
    m.colorNode = mix(VC(), vec3(0.4, 0.4, 0.4), wear.mul(0.6)).mul(dia.mul(0.15).add(0.85));
    m.normalNode = procBump(dia, float(0.008)); return m;
  },
  // ---- district 4: the glass tower
  panel() { // clean white wall panels with thin dark seams
    const u = wuv(), f = vec2(fract(u.x.div(1.2)), fract(u.y.div(2.4)));
    const seam = oneMinus(smoothstep(0.0, 0.006, min(min(f.x, oneMinus(f.x)).mul(1.2), min(f.y, oneMinus(f.y)).mul(2.4))));
    const m = std({ roughness: 0.35 }); m.colorNode = VC().mul(oneMinus(seam.mul(0.55))).mul(mx_noise_float(N3(0.5)).mul(0.04).add(0.97));
    m.normalNode = procBump(oneMinus(seam), float(0.004)); return m;
  },
  mirror() { const m = std({ metalness: 1, roughness: 0.03 }); m.colorNode = VC(); return FAST.on ? m : roomMirror(m, VC()); }, // upgrade 37
  glasswall() { const m = std({ metalness: 0.3, roughness: 0.04, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }); m.colorNode = VC(); m.envMapIntensity = 1.6; return m; },
  carpet() {
    const g = mx_noise_float(N3(55)).mul(.5).add(.5), u = wuv(), tile = fract(u.x.div(0.5)).sub(0.5).abs().max(fract(u.y.div(0.5)).sub(0.5).abs()), edge = smoothstep(0.46, 0.5, tile);
    const m = std({ roughness: 1 }); m.colorNode = VC().mul(g.mul(0.25).add(0.75)).mul(oneMinus(edge.mul(0.25))); return m;
  },
  // ---- district 5: the System's heart
  sterile() { // white glossy factory tiles with the System's red hairlines
    const u = wuv(), g = u.div(1.0), f = fract(g), line = oneMinus(smoothstep(0.0, 0.01, min(min(f.x, oneMinus(f.x)), min(f.y, oneMinus(f.y)))));
    const pulse = sin(time.mul(1.5).sub(positionWorld.x.add(positionWorld.z).mul(0.15))).mul(0.5).add(0.5);
    const m = std({ roughness: 0.18 }); m.colorNode = VC().mul(oneMinus(line.mul(0.3)));
    m.emissiveNode = vec3(0.9, 0.1, 0.08).mul(line.mul(pulse.mul(0.8).add(0.2))); return m;
  },
  dialface() {
    const n = mx_fractal_noise_float(N3(0.8), 3, 2, .5).mul(.5).add(.5), vein = oneMinus(smoothstep(0.0, 0.04, mx_worley_noise_float(N3(0.5)).sub(0.1).abs())).mul(0.25);
    const m = std({ roughness: 0.4, side: THREE.DoubleSide });
    m.colorNode = VC().mul(n.mul(0.2).add(0.85)).mul(oneMinus(vein));
    return m;
  },
};
// upgrade 22: photographed surfaces, laid inside the recipes so walls with windows (brickwin, plasterwin) get them too
for (const n of PHOTO_NAMES) { const f = BUILD[n]; BUILD[n] = () => addPhoto(f(), n); }

const cache = {};
// the fast path (fast.js): each surface as one colour or photo. c: its own colour (none: the vertex colour), s: shine, o: material options
const D2 = { side: THREE.DoubleSide }, QUICK = { metal: { c: [0.36, 0.34, 0.33], s: 0.25 }, container: { c: [0.13, 0.22, 0.24] }, rail: { c: [0.3, 0.31, 0.33], s: 0.3 }, rubble: { t: [0.32, 0.29, 0.25] }, roofwood: { t: [0.13, 0.085, 0.055] }, fabric: { o: D2 }, awning: { o: D2 }, dialface: { o: D2 },
  glass: { s: 1 }, water: { s: 1, o: { transparent: true, opacity: 0.85 } }, glasswall: { s: 1, o: { transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide } }, marble: { t: [0.84, 0.8, 0.73], s: 0.5 }, gold: { t: [0.75, 0.53, 0.22], s: 0.5 }, mirror: { t: [0.6, 0.65, 0.72], s: 1 }, sterile: { s: 0.5 }, panel: { s: 0.25 }, subway: { s: 0.5 }, tile: { s: 0.3 }, stone: { s: 0.12 }, asphalt: { s: 0.25 }, paintm: { s: 0.2 } };
function quick(name, dry) {
  const Q = QUICK[name] || {}, base = name.replace('win', ''), own = Q.c ? vec3(...Q.c) : Q.t ? vec3(...Q.t).mul(VC()) : VC(), m = std(Q.o || {}); let F = { color: photoFast(base, name.startsWith('plaster') ? own.mul(vec3(0.6, 0.57, 0.52)) : own) || own, shine: Q.s || 0 }; F.color = wearFast(name, F.color); // upgrade 45
  if (name === 'facade' || name.endsWith('win')) F = { ...fastWindows(name === 'facade' ? vec3(0.2, 0.18, 0.165) : F.color, { W: 2.6, H: 3.3 }), shine: 0 };
  if (name === 'sterile') { const u = wuv(), f = fract(u), l = step(min(min(f.x, oneMinus(f.x)), min(f.y, oneMinus(f.y))), 0.01); F.emissive = vec3(0.6, 0.07, 0.05).mul(l); }
  { const P = { marble: 0.55, tile: 0.12, stone: 0.06, wood: 0.05, asphalt: 0.02, roofslab: 0.02, deck: 0.04, concrete: 0.02, sterile: 0.5, dialface: 0.25, panel: 0 }[name]; if (P) { const wet = dry ? float(0) : ENV.wet, g = dry ? 0 : isGround(name); F.emissive = (F.emissive || vec3(0)).add(floorShine(wet, P, g)); F.color = F.color.mul(puddleDark(wet, g)); } else if (name === 'water') { F.emissive = quickWater(); F.color = VC().mul(oneMinus(U_WATER.mul(0.8))); } } // upgrade 42
  m.userData.fast = F; m.name = name; return m;
}
// upgrade 7: the floor-type surfaces that can be flat and shiny (water reflects a little less straight on)
const PLANAR_F0 = { asphalt: 0.04, tile: 0.04, stone: 0.04, roofslab: 0.04, rubble: 0.04, deck: 0.04, marble: 0.04, sterile: 0.04, panel: 0.04, subway: 0.04, glass: 0.04, water: 0.02 };
export function mat(full) {
  if (!cache[full] && FAST.on) return (cache[full] = quick(full.replace(/_in$/, ''), /_in$/.test(full)));
  if (!cache[full]) {
    const name = full.replace(/_in$/, ''); DRY = name !== full; const DRY0 = DRY;
    const m = cache[full] = (BUILD[name] || BUILD.concrete)(), P = NOISE_P[NOISE_OF[name]]; DRY = false;
    if (P && m.colorNode) m.colorNode = mix(m.colorNode, surfaceNoise(m.colorNode, P), U_NOISE);
    if (BUMP_OF[name]) addDetail(m, BUMP_OF[name]);
    if (ROUGH_OF[name]) addRough(m, name, ROUGH_OF[name]);
    addMatter(m, name); addWear(m, name); if (!DRY0) addStreetWater(m, name); addWetLights(m, name, U_MIRROR(), DRY0 ? float(0) : ENV.wet); // upgrades 24, 25
    if (PLANAR_F0[name] != null) addPlanar(m, PLANAR_F0[name]);
    if (SSS_OF[name]) addSSS(m, SSS_OF[name]); // upgrade 9: soft surfaces let light in
  }
  return cache[full];
}

// Clone porcelain: glossy off-white shell with hairline cracks and a sub-surface warm tint.
export const nameOf = (m) => Object.keys(cache).find((k) => cache[k] === m); // tools: a material's name
export function porcelain(glow = 0xff3b2f) {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 });
  const crack = oneMinus(smoothstep(0.0, 0.03, mx_worley_noise_float(positionLocal.mul(6)).sub(0.06).abs())).mul(0.7);
  const n = mx_noise_float(positionLocal.mul(4)).mul(0.5).add(0.5);
  m.colorNode = mix(vec3(0.86, 0.84, 0.8), vec3(0.95, 0.93, 0.9), n).mul(oneMinus(crack.mul(0.6)));
  m.emissiveNode = color(glow).mul(crack.mul(0.0)); m.userData.fast = { color: vec3(0.9, 0.88, 0.84), emissive: vec3(0), shine: 0.4 };
  return m;
}
// self-lit (windows, lamps, neon tubes): vertex colour x strength, with a faint mains flicker
export function glowVC(k = 3, fog = true) {
  const m = new THREE.MeshBasicNodeMaterial({ fog });
  const fl = sin(time.mul(9).add(positionWorld.x.mul(3.1)).add(positionWorld.z.mul(2.3))).mul(0.04).add(0.96);
  m.colorNode = VC().mul(k).mul(fl);
  return m;
}
export function glowMat(c, k = 4) { const m = new THREE.MeshBasicNodeMaterial({ color: c }); m.colorNode = color(c).mul(k); m.fog = false; return m; }

// ---- interior mapping: every window of a facade shows a room (back wall, floor, ceiling, side walls) that
// moves with the view, from one box per building and no textures. The ray from the camera enters the window
// and is intersected with the planes of an imaginary room behind it (cellW x cellH x depth).
// Facades must be axis-aligned (world x or z). dayK: 0 night (rooms lit warm, some dark), 1 day (rooms dim, glass reflects).
import { cameraPosition as _camP, hash as _hash, sign as _sign, min as _min, abs as _abs, step as _step, floor as _floor, fract as _fract, mix as _mix, smoothstep as _ss, oneMinus as _om, max as _max } from 'three/tsl';
import { addPlanar, U_MIRROR } from './planar.js';
import { roomMirror } from './mirrors.js';
import { addSSS, SSS_OF } from './sss.js';
export function interiorWindows(o = {}) {
  const W = o.cellW || 2.2, H = o.cellH || 3.1, D = o.depth || 3.2, dayK = o.dayK ?? 0;
  const p = positionWorld, nA = normalWorld.abs();
  const isX = _step(nA.z, nA.x); // facade faces x: the facade runs along z
  const out = _mix(_sign(normalWorld.z), _sign(normalWorld.x), isX);
  const u = _mix(p.x, p.z, isX).mul(out); // along the facade (flipped so rooms are not mirrored)
  const cu = _floor(u.div(W)), cy = _floor(p.y.div(H)), bld = _floor(p.x.add(p.z).div(37));
  const fu = _fract(u.div(W)), fy = _fract(p.y.div(H));
  const V = p.sub(_camP).normalize();
  const dU = _mix(V.x, V.z, isX).mul(out), dY = V.y, dIn = _mix(V.z, V.x, isX).mul(out).negate().max(0.02);
  const eps = (d) => d.add(_sign(d).mul(1e-4)).add(1e-5);
  const ou = fu.mul(W), oy = fy.mul(H);
  const tU = _step(0, dU).mul(W).sub(ou).div(eps(dU)), tY = _step(0, dY).mul(H).sub(oy).div(eps(dY)), tZ = float(D).div(dIn);
  const t = _min(_min(tU, tY), tZ);
  const hu = ou.add(dU.mul(t)), hy = oy.add(dY.mul(t)), hz = dIn.mul(t);
  const back = _step(tZ, t.add(1e-4)), flat = _step(tY, t.add(1e-4)).mul(_om(back)), side = _om(back).mul(_om(flat));
  const floorK = flat.mul(_step(dY, 0)), ceilK = flat.mul(_step(0, dY));
  // per-room look: wall colour, lit or not, light colour, a curtain
  const r1 = _hash(cu.mul(17.1).add(cy.mul(131.7)).add(bld.mul(7.3))), r2 = _hash(cu.mul(5.3).add(cy.mul(71.9)).add(bld.mul(13.1)).add(3.7)), r3 = _hash(cu.mul(9.7).add(cy.mul(23.3)).add(bld.mul(3.1)).add(9.1));
  const wallC = _mix(_mix(vec3(0.55, 0.42, 0.3), vec3(0.35, 0.42, 0.45), _step(0.5, r1)), vec3(0.5, 0.36, 0.32), _step(0.8, r1));
  const floorC = vec3(0.18, 0.12, 0.08), ceilC = vec3(0.7, 0.68, 0.62);
  let alb = wallC.mul(back.mul(1).add(side.mul(0.75))).add(floorC.mul(floorK)).add(ceilC.mul(ceilK));
  // a strip of furniture along the back wall, and a door on some side walls
  alb = alb.mul(_om(back.mul(_step(hy, 0.9)).mul(_step(0.4, r2)).mul(0.5)));
  const lit = _step(_mix(float(0.5), float(0.85), dayK), r2);
  const lightC = _mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.85, 1.0), _step(0.75, r3));
  // light falls off with depth and is strongest at the ceiling lamp
  const lamp = _ss(1.2, 0, hu.sub(W / 2).abs().add(hz.sub(D * 0.55).abs().mul(0.6))).mul(ceilK).mul(3);
  const shade = _om(hz.div(D).mul(0.55)).mul(_ss(-0.2, H, hy).mul(0.4).add(0.6));
  const corner = _ss(0.0, 0.6, _min(hu, float(W).sub(hu))).mul(_ss(0.0, 0.5, _min(hy, float(H).sub(hy)))).mul(0.6).add(0.4); // darker corners
  const inside = alb.mul(shade).mul(corner).mul(lightC).mul(lit.mul(0.85).add(0.03)).add(lightC.mul(lamp).mul(lit).mul(0.8));
  // curtain: a cloth over part of the window, lit from behind
  const cur = _step(0.68, r3).mul(_step(fu, _mix(float(0.3), float(0.45), r1)));
  const fold = fu.mul(70).sin().mul(0.25).add(0.75);
  const curC = _mix(vec3(0.9, 0.6, 0.45), vec3(0.6, 0.75, 0.9), _step(0.5, r1)).mul(fold);
  const room = _mix(inside, lightC.mul(curC).mul(_mix(float(0.04), float(0.55), lit)), cur);
  // the window frame and the wall
  const win = _step(0.16, fu).mul(_step(fu, 0.84)).mul(_step(0.22, fy)).mul(_step(fy, 0.82)).mul(_step(nA.y, 0.5));
  const ledge = _step(fy, 0.06).add(_step(0.97, fy)).min(1);
  const tone = _hash(bld.add(0.5));
  const wall = _mix(_mix(vec3(0.16, 0.14, 0.13), vec3(0.22, 0.2, 0.18), tone), vec3(0.3, 0.28, 0.26), ledge);
  // glass: night shows the room, day mostly reflects (fresnel with the view angle)
  const fres = _om(dIn).pow(2).mul(0.6).add(0.15).add(dayK * 0.35).min(1);
  const color = _mix(wall.mul(o.wallK ?? 1), vec3(0.04, 0.05, 0.06), win);
  const emissive = room.mul(win).mul(_om(fres.mul(0.7))).mul(o.glow ?? 2.2);
  const rough = _mix(float(0.9), float(0.08), win), metal = _mix(float(0), float(0.6), win.mul(fres));
  return { color, emissive, rough, metal, win, fu, fy, cu, cy, r1, r2, r3, W, H, dU, dY, dIn, isX, out, tone, day: dayK };
}
// a whole wall of such windows as a material: the plain one, with upgrade 23 (depth, frames, photographed wall) and
// upgrade 24 (panes that mirror the city) on their switches
export function facadeMat(m, I) {
  if (FAST.on) { m.userData.fast = fastWindows(vec3(0.2, 0.18, 0.165), { W: 2.6, H: 3.3, glow: I.day > 0.5 ? 0.5 : 2 }); return m; }
  m.colorNode = facadeTint(I); m.roughnessNode = float(0.92); m.normalNode = null; addPhoto(m, 'facade', U_FACADE);
  const R = realFacade(I, m.colorNode, m.roughnessNode), nPhoto = m.normalNode;
  const up3 = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
  m.colorNode = mix(I.color, R.color, U_FACADE); m.roughnessNode = mix(I.rough, R.rough, U_FACADE);
  m.normalNode = mix(normalView, mix(nPhoto, normalView, R.glass).add(up3.mul(R.lip.mul(0.9))).normalize(), U_FACADE);
  const glass = mix(I.win, R.glass, U_FACADE), P = paneLight(I.cu, I.cy, I.isX, I.day);
  const room = I.emissive.mul(mix(float(1), R.glass, U_FACADE));
  m.emissiveNode = mix(room, room.mul(oneMinus(P.F)).add(P.light.mul(glass)), U_MATTER);
  m.metalnessNode = mix(I.metal, float(0), max(U_FACADE, U_MATTER));
  return m;
}
