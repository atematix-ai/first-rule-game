// Upgrade 47 (switch 'citynight'): the whole city at night, its signs and lamps glowing.
//  - the port and the glass tower, which stood in daylight, get a night of their own: the port under a big moon with sodium
//    light on the horizon, the tower over a violet city glow. (The survival loop's days stay days: they are a rule of play.)
//    Taken when a district is opened, like upgrades 33 and 34;
//  - a light bloom round whatever shines. Low quality had none: it is read from the frame's own small copies, so it
//    needs no extra drawing. Medium and high get a slightly wider one at night.
import * as THREE from 'three/webgpu';
import { Fn, float, max, oneMinus, rtt, screenUV, textureBicubicLevel, uniform, vec3, vec4, dot } from 'three/tsl';
import { FAST } from './fast.js';
import { chosen, defineUp, upOn } from './upgrades.js';
import { A, mistCol, quickAir } from './beams.js';
import { contactOwner, shadeAt } from './contact.js';
import { lensAt } from './rain.js';
let G = null; const KEEP = uniform(0.04);
defineUp('citynight', '47 · ليل ولافتات تتوهّج', { desc: 'الميناء والبرج يصيران ليلًا عند دخولهما، وتوهّج خفيف حول اللافتات والمصابيح والنوافذ على كل الجودات', onChange: () => G?.buildPost() });
const NIGHT = { port_day: 'port_night', tower_dusk: 'tower_night' };
export const nightSky = (id) => (upOn('citynight') && NIGHT[id]) || id;
export const NIGHT_SKIES = {
  port_night: {
    lo: [0.03, 0.045, 0.095], hi: [0.004, 0.009, 0.03], glow: [0.34, 0.17, 0.07], glowH: 0.14, clouds: 0.5, cloudCol: [0, 0, 0], cloudLift: 0,
    sun: [0.42, 0.36, -0.83], sunCol: [0.78, 0.86, 1.0], sunPow: 900, sunGain: 7, halo: 0.3,
    fog: [0.045, 0.055, 0.085], fogDensity: 0.0068, hemi: [0x5a78b4, 0x2c2018, 0.6], light: [0xa8c2f4, 1.25], lightOff: [26, 26, -30],
    env: [[0.1, 0.1, 0.13], [0.04, 0.06, 0.11], [0.3, 0.17, 0.08]], envI: 0.5, abyss: 0.5,
    grade: { contrast: 1.14, sat: 1.1, shadow: [0.88, 0.97, 1.13], high: [1.08, 1.0, 0.9] },
  },
  tower_night: {
    lo: [0.12, 0.06, 0.15], hi: [0.008, 0.01, 0.036], glow: [0.42, 0.14, 0.24], glowH: 0.24, clouds: 0.4, cloudCol: [0.02, 0.01, 0.03], cloudLift: 0,
    sun: [0.5, 0.42, -0.76], sunCol: [0.82, 0.86, 1.0], sunPow: 700, sunGain: 7, halo: 0.3,
    fog: [0.075, 0.05, 0.1], fogDensity: 0.0052, hemi: [0x6a7ccc, 0x2c1a24, 0.6], light: [0xb4c4ff, 1.3], lightOff: [28, 26, -34],
    env: [[0.16, 0.1, 0.18], [0.05, 0.06, 0.13], [0.34, 0.12, 0.2]], envI: 0.6, abyss: 0.7,
    grade: { contrast: 1.16, sat: 1.12, shadow: [0.86, 0.94, 1.15], high: [1.1, 1.0, 0.9] },
  },
};
// how dark a place may get before the fill light lifts it (fast path): a night may be darker than the 0.6 / 0.48 used so far
export const nightFloor = (id) => (upOn('citynight') && !['dusty_day', 'grey_day', 'port_day', 'tower_dusk', 'core'].includes(id) ? 0.64 : 1);
export const glowGain = () => (upOn('citynight') ? 1.35 : 1);
// low quality: the glow and the air of upgrade 48 are soft, so both are worked out once at a third of the size and laid over the
// sharp frame with a single look. p: the scene pass, c: its picture. The glow comes from three small copies of the frame,
// smoothly enlarged; only what is brighter than a lit wall counts
export function quickSoft(gfx, p, c) {
  G = gfx; const t = p.getTexture('output'), glow = upOn('citynight') && (!FAST.light || chosen('citynight')), air = upOn('beams'), shade = upOn('contact'), small = glow || air; t.generateMipmaps = small; t.minFilter = small ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; gfx._soft?.renderTarget?.dispose(); gfx._soft = null; contactOwner(gfx); if (!small && !shade) return c;
  const soft = Fn(() => {
    let o = air ? quickAir(p, c) : vec4(0);
    if (glow) { const at = (l) => textureBicubicLevel(c.sample(screenUV), float(l)).rgb.max(0), b = at(2.6).mul(0.4).add(at(4).mul(0.35)).add(at(5.4).mul(0.35)).toVar(), l = dot(b, vec3(0.3, 0.55, 0.15)); o = vec4(o.rgb.add(b.mul(max(l.sub(KEEP.mul(2)), 0).div(l.add(0.5))).mul(1.5)), o.a); }
    if (shade) { const f = o.a, q = shadeAt(p.getTextureNode('depth'), A.pi, A.cw).toVar(); return vec4(o.rgb.add(mistCol().mul(f)), oneMinus(oneMinus(f).mul(oneMinus(q)))); } // upgrade 50: shade first, mist over it
    return vec4(o.rgb.add(mistCol().mul(o.a)), o.a);
  })();
  const R = gfx._soft = rtt(soft, null, null, { resolutionScale: 0.3, type: THREE.HalfFloatType });
  if (gfx.lensOn) { const L = lensAt(), q = c.sample(L.uv).level(small ? L.k.mul(1.6) : float(0)), r = R.sample(L.uv); return vec4(q.rgb.mul(oneMinus(r.a)).add(r.rgb).mul(L.shade), 1); } // upgrade 51
  return vec4(c.rgb.mul(oneMinus(R.a)).add(R.rgb), 1);
}
export const glowOwner = (gfx) => { G = gfx; };
