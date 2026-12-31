// Upgrades 23-27: buildings that stand out, metal that is metal and glass that is glass, wet ground that carries the
// lights, a clearer light balance, a crisp picture. Each has its own switch and changes nothing when off.
import * as THREE from 'three/webgpu';
import { vec2, vec3, vec4, float, uniform, uniformArray, mix, smoothstep, step, fract, floor, max, min, abs, clamp, dot, pow, exp, atan, hash, length, normalize, reflect, fwidth, oneMinus,
  positionWorld, normalWorld, normalWorldGeometry, normalView, cameraPosition, cameraViewMatrix, mx_noise_float, vertexColor } from 'three/tsl';
import { defineUp, upOn } from './upgrades.js';

export const U_FACADE = defineUp('facade', '23 · مبانٍ أوضح', { desc: 'نوافذ غاطسة بإطار وعتبة وظل، وجدران بخامة مصوّرة وأثر المطر والغبار' });
export const U_MATTER = defineUp('matter', '24 · معدن وزجاج وخشن', { desc: 'المعدن يلمع وتظهر خدوشه، والزجاج يعكس السماء والمدينة، والخشن يبقى خشنًا' });
export const U_WET = defineUp('wetlights', '25 · أرض تعكس الأضواء', { desc: 'طبقة ماء رقيقة، ومسارات ضوء طويلة تحت المصابيح على الأرض المبتلّة' });

// ---- the sky and the city round you, as a mirror sees them: the same colours the sky dome is drawn with, a dark
// skyline with lit windows on the horizon, and the sun or moon. Costs no extra render, so low quality has it too.
export const SK = { lo: uniform(new THREE.Color(0.05, 0.06, 0.1)), hi: uniform(new THREE.Color(0.01, 0.02, 0.03)), glow: uniform(new THREE.Color(0.4, 0.2, 0.1)), sun: uniform(new THREE.Vector3(0, 1, 0)), sunC: uniform(new THREE.Color(1, 1, 1)), night: uniform(1) };
export function setMirrorSky(K, sunU, sunColU) {
  SK.lo.value.setRGB(...K.lo); SK.hi.value.setRGB(...K.hi); SK.glow.value.setRGB(...K.glow); SK.sun.value = sunU.value; SK.sunC.value = sunColU.value; // the same objects: they follow upgrade 5
  SK.night.value = K.lo[0] + K.lo[1] + K.lo[2] < 0.7 ? 1 : 0;
}
// r: direction, soft 0 (mirror) .. 1 (satin)
export function mirrorSky(r, soft) {
  const e = r.y, az = atan(r.z, r.x).mul(7), id = floor(az), top = hash(id.add(40)).mul(0.24).add(0.05);
  const sky = mix(vec3(SK.lo), vec3(SK.hi), smoothstep(0, 0.6, e)).add(vec3(SK.glow).mul(oneMinus(smoothstep(-0.05, 0.4, e)).pow(2)));
  const cell = vec2(az.mul(5), e.mul(60)), f = fract(cell), c = floor(cell);
  const lamp = step(0.6, hash(c.x.mul(13.7).add(c.y.mul(91.3)).add(500))).mul(step(0.25, f.x)).mul(step(0.3, f.y));
  const crisp = oneMinus(smoothstep(0.05, 0.3, soft));
  const town = mix(vec3(SK.lo).mul(0.35), vec3(SK.hi).mul(0.6).add(0.02), float(0.3)).add(vec3(1, 0.68, 0.36).mul(mix(float(0.12), lamp.mul(0.55), crisp)).mul(SK.night));
  const inTown = oneMinus(smoothstep(top, top.add(soft.mul(0.3)).add(0.004), e)).mul(smoothstep(-0.12, 0, e));
  const s = max(dot(r, normalize(vec3(SK.sun))), 0), sun = vec3(SK.sunC).mul(pow(s, mix(float(500), float(24), soft)).mul(mix(float(5), float(0.8), soft)));
  return mix(sky.add(sun.mul(oneMinus(inTown))), town, inTown.mul(0.85)).mul(smoothstep(-0.6, 0, e).mul(0.75).add(0.25));
}
const eyeDir = () => normalize(positionWorld.sub(cameraPosition));
const px = () => length(fwidth(positionWorld));
const seen = (size) => oneMinus(smoothstep(size * 0.35, size * 1.1, px())); // 1 while a detail of this size is more than a pixel
const nz = (p) => mx_noise_float(p).mul(0.5).add(0.5);
const wuv = () => { const a = normalWorld.abs(), p = positionWorld; return a.y.greaterThan(max(a.x, a.z)).select(p.xz, a.x.greaterThan(a.z).select(p.zy, p.xy)); };
const toView = (w) => normalize(cameraViewMatrix.mul(vec4(w, 0)).xyz);

// ---- 23 -------------------------------------------------------------------------------------------------
// The window sits 22 cm behind the wall: the view ray is carried to the glass, so the opening shows its lit or
// shaded sides as you walk past. Then a frame with a mullion and a transom, a sill that throws a shadow, storey
// bands, rain streaks under sills, dust at the foot. wall: the wall's own colour node (photographed plaster).
export function realFacade(I, wall, wallRough) {
  const { W, H, fu, fy, dU, dY, dIn, win, r1, r2, isX, out } = I, up = step(normalWorld.y.abs(), 0.5), D = 0.22;
  const gu = fu.add(dU.div(dIn.max(0.12)).mul(D / W)), gy = fy.add(dY.div(dIn.max(0.12)).mul(D / H));
  const inG = step(0.16, gu).mul(step(gu, 0.84)).mul(step(0.22, gy)).mul(step(gy, 0.82)).mul(win), side = win.mul(oneMinus(inG));
  const topSide = step(0.82, gy), sillSide = step(gy, 0.22);
  // frame, mullion, transom (5 cm), fading out before they get thinner than a pixel
  const fr = 0.055 / W, fv = 0.055 / H, near = seen(0.07);
  const bars = max(max(step(gu, 0.16 + fr).max(step(0.84 - fr, gu)), step(gy, 0.22 + fv).max(step(0.82 - fv, gy))), step(abs(gu.sub(0.5)), fr * 0.5).max(step(abs(gy.sub(0.64)), fv * 0.5))).mul(inG).mul(near);
  const box = (a, b, c, d) => step(a, fu).mul(step(fu, b)).mul(step(c, fy)).mul(step(fy, d)).mul(up);
  const sill = box(0.12, 0.88, 0.175, 0.22), trim = box(0.13, 0.87, 0.22, 0.85).mul(oneMinus(win)), under = box(0.12, 0.88, 0.12, 0.175);
  const band = step(fy, 0.05).mul(up), underBand = step(0.93, fy).mul(up);
  const streak = box(0.14, 0.86, 0, 0.175).mul(smoothstep(0.4, 0.9, nz(vec3(fu.mul(26).add(I.cu.mul(3.7)), fy.mul(0.8), 1.3)))).mul(fy.div(0.175).mul(0.7).add(0.3));
  const foot = oneMinus(smoothstep(0, 2.2, positionWorld.y)).mul(up);
  let c = wall.mul(oneMinus(streak.mul(0.45))).mul(oneMinus(under.mul(0.4))).mul(oneMinus(underBand.mul(0.35))).mul(oneMinus(foot.mul(0.3)));
  c = mix(c, wall.mul(1.3).add(0.025), sill.max(trim).max(band));
  c = mix(c, wall.mul(mix(mix(float(0.62), float(0.3), topSide), float(0.95), sillSide)), side);
  const frameC = mix(mix(vec3(0.42, 0.4, 0.36), vec3(0.09, 0.1, 0.11), step(0.45, r1)), vec3(0.2, 0.11, 0.06), step(0.8, r1));
  c = mix(c, frameC, bars); const glass = inG.mul(oneMinus(bars));
  c = mix(c, vec3(0.02, 0.024, 0.028), glass);
  // the ledge and sill edges catch light: a small upward tilt on their top edge
  const lip = smoothstep(0.03, 0.05, fy).mul(band).add(smoothstep(0.205, 0.22, fy).mul(sill)).mul(near);
  return { color: c, glass, lip, up, rough: mix(mix(wallRough, float(0.45), bars), float(0.05), glass) };
}
export const facadeTint = (I) => { // four wall colours, one per building
  const t = I.tone; return mix(mix(vec3(0.4, 0.33, 0.25), vec3(0.36, 0.35, 0.33), step(0.3, t)), mix(vec3(0.44, 0.39, 0.31), vec3(0.33, 0.24, 0.2), step(0.82, t)), step(0.58, t));
};

// ---- 24 -------------------------------------------------------------------------------------------------
// a pane: every one hangs a hair out of true, so neighbours mirror different bits of the city. Returns the light it adds.
export function paneLight(cu, cy, isX, day = 0) {
  const v = eyeDir(), j = vec2(hash(cu.mul(3.1).add(cy.mul(57.7)).add(300)), hash(cu.mul(11.9).add(cy.mul(23.1)).add(700))).sub(0.5).mul(0.05);
  const n = normalize(normalWorldGeometry.add(vec3(oneMinus(isX).mul(j.x), j.y, isX.mul(j.x)))), cosT = clamp(dot(v, n).negate(), 0, 1);
  const F = float(0.06).add(float(0.94).mul(pow(oneMinus(cosT), 5))).add(day * 0.12).min(1);
  return { F, light: mirrorSky(reflect(v, n), float(0.02)).mul(F) };
}
const KIND = { container: 'coat', steel: 'coat', paintm: 'coat', deck: 'coat', metal: 'bare', rail: 'bare', ribbed: 'bare', gold: 'bare', glass: 'glass', glasswall: 'glass',
  concrete: 'dry', brick: 'dry', plaster: 'dry', stone: 'dry', wood: 'dry', crate: 'dry', rubble: 'dry', roofslab: 'dry', asphalt: 'dry', roofwood: 'dry' };
export function addMatter(m, name) {
  const k = KIND[name]; if (!k) return;
  const c0 = m.colorNode || vec3(m.color.r, m.color.g, m.color.b), r0 = m.roughnessNode || float(m.roughness), m0 = m.metalnessNode || float(m.metalness), p = positionWorld, u = wuv();
  if (k === 'dry') { // rough things scatter light evenly: no sheen unless they are wet
    const dry = smoothstep(0.35, 0.6, r0); m.roughnessNode = mix(r0, mix(r0, r0.max(0.9), dry), U_MATTER); return;
  }
  const add = (e) => { m.emissiveNode = (m.emissiveNode || vec3(0)).add(e.mul(U_MATTER)); };
  const r = reflect(eyeDir(), normalize(normalWorld)), cosT = clamp(dot(eyeDir(), normalWorld).negate(), 0, 1);
  if (k === 'glass') { add(mirrorSky(r, float(0.03)).mul(float(0.07).add(float(0.93).mul(pow(oneMinus(cosT), 5))))); m.roughnessNode = mix(r0, float(0.03), U_MATTER); return; }
  const rusty = smoothstep(0.62, 0.85, r0);
  if (k === 'coat') { // paint over steel: the paint is not metal, the scratches and worn patches through it are
    const worn = smoothstep(0.66, 0.74, nz(p.mul(1.7).add(3.3)).mul(0.55).add(nz(p.mul(9)).mul(0.45))), line = oneMinus(smoothstep(0, 0.05, mx_noise_float(vec3(u.x.mul(1.1), u.y.mul(38), 4.1)).abs())).mul(smoothstep(0.58, 0.72, nz(p.mul(0.8).add(8)))).mul(seen(0.03));
    const bare = worn.max(line.mul(0.8)).mul(oneMinus(rusty));
    m.colorNode = mix(c0, mix(c0, vec3(0.56, 0.55, 0.53), bare), U_MATTER); m.metalnessNode = mix(m0, mix(float(0.05), float(1), bare).mul(oneMinus(rusty)), U_MATTER);
    const rr = mix(mix(r0.mul(0.75), float(0.24), bare), r0.max(0.9), rusty); m.roughnessNode = mix(r0, rr, U_MATTER);
    add(mirrorSky(r, rr.min(1)).mul(mix(vec3(0.04).add(pow(oneMinus(cosT), 5).mul(0.35)), vec3(0.5), bare)).mul(oneMinus(rusty)).mul(0.6)); return;
  }
  // bare metal: fully metal, brushed along its length, coloured highlights; rust stays dull
  const brush = nz(vec3(u.x.mul(2.2), u.y.mul(130), 0.4)).mul(seen(0.012)), rr = mix(float(0.2).add(brush.mul(0.16)), float(0.95), rusty);
  const tint = name === 'gold' ? c0 : mix(c0, c0.max(vec3(0.4, 0.41, 0.42)), 0.6);
  m.colorNode = mix(c0, mix(tint, c0, rusty), U_MATTER); m.metalnessNode = mix(m0, oneMinus(rusty), U_MATTER); m.roughnessNode = mix(r0, rr, U_MATTER);
  add(mirrorSky(r, rr).mul(tint).mul(oneMinus(rusty)).mul(0.7));
}

// ---- 25 -------------------------------------------------------------------------------------------------
// The lamps nearest you, as a wet floor shows them: long streaks toward the eye, broken by the surface's bumps.
const NL = 6, LP = uniformArray(Array.from({ length: NL }, () => new THREE.Vector4(0, -99, 0, 1))), LC = uniformArray(Array.from({ length: NL }, () => new THREE.Vector4()));
export const LAMPS = { n: 0 };
export function setWetLamps(near) { // [{ p, color, intensity, range }]
  const c = new THREE.Color();
  for (let i = 0; i < NL; i++) { const l = near[i]; if (!l) { LC.array[i].set(0, 0, 0, 0); continue; } LP.array[i].set(l.p[0], l.p[1], l.p[2], l.range || 12); c.set(l.color); const k = Math.min(3, l.intensity * 0.16); LC.array[i].set(c.r * k, c.g * k, c.b * k, 0); }
}
export function addWetLights(m, name, mirrorOn, wet) {
  if (!['asphalt', 'tile', 'stone', 'roofslab', 'deck', 'wood'].includes(name)) return;
  const r0 = m.roughnessNode || float(m.roughness), p = positionWorld, flat = smoothstep(0.9, 0.98, normalWorldGeometry.y);
  // a thin film in the low spots between the puddles while it rains; dry places only keep the puddles they had
  const film = smoothstep(0.42, 0.62, nz(p.mul(0.32).add(21))).mul(0.6).add(0.4).mul(wet).mul(flat), r1 = mix(r0, r0.min(0.34), film.mul(0.85));
  m.roughnessNode = mix(r0, r1, U_WET);
  const gloss = oneMinus(smoothstep(0.12, 0.55, r1)).mul(flat), v = eyeDir(), nW = normalize(mix(normalWorldGeometry, normalWorld, 0.55)), r = reflect(v, nW);
  const cosT = clamp(v.y.negate(), 0, 1), F = float(0.05).add(float(0.95).mul(pow(oneMinus(cosT), 5)));
  let s = vec3(0);
  for (let i = 0; i < NL; i++) {
    const L = LP.element(i), d = L.xyz.sub(p), dl = length(d), t = d.div(dl.max(0.01));
    // sideways the streak is narrow, along the line to the eye it is long
    const flatR = normalize(r.xz.add(1e-4)), flatT = normalize(t.xz.add(1e-4)), across = flatR.x.mul(flatT.y).sub(flatR.y.mul(flatT.x)), ahead = step(0, dot(flatR, flatT)), tall = r.y.sub(t.y);
    const w = r1.mul(0.16).add(0.012);
    s = s.add(LC.element(i).xyz.mul(exp(across.mul(across).div(w.mul(w)).negate())).mul(exp(tall.mul(tall).mul(mix(float(26), float(5), smoothstep(0.05, 0.4, r1))).negate())).mul(ahead).mul(oneMinus(smoothstep(L.w.mul(1.6), L.w.mul(3.2), dl))));
  }
  const sky = mirrorSky(r, r1).mul(oneMinus(mirrorOn)); // where no true mirror is drawn (low quality), the sky and skyline stand in
  m.emissiveNode = (m.emissiveNode || vec3(0)).add(s.mul(F.mul(2.2).add(0.1)).add(sky.mul(F)).mul(gloss).mul(U_WET));
}

// ---- 26 -------------------------------------------------------------------------------------------------
// Light balance per sky: less even fill, a stronger main light and lamps, thinner haze, so shapes separate.
const BAL = {
  night_rain: { air: 0.5, env: 0.8, sun: 1.6, lamp: 1.45, fog: 0.62, exp: 1.12, con: 1.05 }, opera_night: { air: 0.7, env: 0.8, sun: 1.25, lamp: 1.45, fog: 0.65, exp: 1.08, con: 1.04 },
  port_day: { air: 0.4, env: 0.85, sun: 1.12, lamp: 1, fog: 0.62, exp: 0.9, con: 1.06 }, dusty_day: { air: 0.4, env: 0.85, sun: 1.12, lamp: 1, fog: 0.6, exp: 0.97, con: 1.05 }, grey_day: { env: 0.9, sun: 1.25, lamp: 1.1, fog: 0.7, exp: 1.02, con: 1.05 },
  port_night: { air: 0.5, env: 0.85, sun: 1.5, lamp: 1.45, fog: 0.62, exp: 1.12, con: 1.04 }, tower_night: { air: 0.6, env: 0.85, sun: 1.4, lamp: 1.4, fog: 0.7, exp: 1.1, con: 1.03 },
  tower_dusk: { env: 0.85, sun: 1.15, lamp: 1.2, fog: 0.75, exp: 0.98, con: 1.03 }, core: { air: 0.6, env: 0.8, sun: 1.3, lamp: 1.5, fog: 0.7, exp: 1.08, con: 1.03 },
};
const ONE = { env: 1, sun: 1, lamp: 1, fog: 1, exp: 1, con: 1 }; let relight = null;
export const onRelight = (fn) => { relight = fn; };
defineUp('balance', '26 · توازن الإضاءة', { desc: 'ضوء رئيسي ومصابيح أقوى، وتعبئة أقل، وضباب أخفّ، فتنفصل الأشكال', onChange: () => relight?.() });
export const balance = (id) => (upOn('balance') && BAL[id]) || ONE;
