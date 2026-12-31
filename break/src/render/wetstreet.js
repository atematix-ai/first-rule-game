// Upgrade 46 (switch 'wetstreet'): the street after rain, as a mirror.
//  - standing water in the low spots of the road and the market's paving: dead flat, dark, holding the shop fronts, signs and
//    lamps the right way up (upside down); a thin film between them that smears the same lights;
//  - the cinema's street and the clear nights are damp too: the rain has just stopped;
//  - low quality gets a true mirror for the first time: the scene drawn small, every other frame, without rain, smoke or
//    small things (planar.js). Before, it had lamp streaks and sky only. Medium and high already had the mirror (upgrade 7):
//    here their puddles get wider, flatter and brighter.
import { cameraViewMatrix, float, mix, normalWorldGeometry, normalize, positionWorld, smoothstep, texture, time, uniform, vec2, vec3, vec4, oneMinus } from 'three/tsl';
import { defineUp } from './upgrades.js';
import { waves } from './waters.js';
export const U_STREET = defineUp('wetstreet', '46 · شارع مبلول كالمرآة', { desc: 'بِرَك تعكس المحلات واللافتات والمصابيح انعكاسًا حقيقيًا، وطبقة ماء رقيقة بينها، وشارع السينما رطب بعد المطر' });
export const STREET = { damp: uniform(0) };
const GROUND = { asphalt: 1, tile: 0.85, roofslab: 0.7, stone: 0.5 };
export const isGround = (name) => GROUND[name] || 0;
export function streetLook(look, id) { STREET.damp.value = look.wet ? Math.max(0.8, +look.wet) : id === 'base' || look.sky === 'night_rain' ? 0.75 : 0; }
const level = () => smoothstep(0.9, 0.98, normalWorldGeometry.y);
// 0 dry .. 1 standing water
export const pools = (share = 1) => smoothstep(0.43, 0.5, texture(waves(), positionWorld.xz.div(17)).w.mul(0.8).add(texture(waves(), positionWorld.xz.div(5.3)).w.mul(0.2))).mul(share).mul(STREET.damp);
export function addStreetWater(m, name) { // medium and high
  const g = isGround(name); if (!g) return; const up = level().mul(U_STREET), p = pools(g).mul(up), film = STREET.damp.mul(up).mul(g), r0 = m.roughnessNode || float(m.roughness);
  const w = texture(waves(), positionWorld.xz.div(2.3).add(vec2(time.mul(0.015), time.mul(0.01)))).xy.sub(0.5).mul(0.03), still = normalize(cameraViewMatrix.mul(vec4(w.x, 1, w.y, 0)).xyz);
  m.roughnessNode = mix(mix(r0, r0.min(0.3), film.mul(0.7)), float(0.05), p); m.colorNode = m.colorNode.mul(oneMinus(film.mul(0.18).add(p.mul(0.4)))); if (m.normalNode) m.normalNode = mix(m.normalNode, still, p);
}
