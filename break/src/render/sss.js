// Upgrade 9: subsurface scattering (switch 'sss').
// Light goes into soft things and comes out a little further on. Two parts, added inside each soft material's own
// lighting, once per light (sun, moon, lamps, neon, muzzle flashes), so it follows every light the scene already has:
//  - the shade line softens: light wraps a little past where the surface turns away, tinted by what it travelled
//    through (skin warms to red, a leaf to yellow-green, dyed cloth to its dye);
//  - thin parts glow when the light is behind them: a leaf or an awning against a lamp, the edges of fingers and ears.
// Only skin, cloth, velvet, carpet, leaves and the spice piles get it; metal, stone, wood, glass, paint and the clones'
// porcelain stay as they were. Off: the added light is zero, everything is exactly as before.
import { float, vec3, normalView, positionViewDirection, diffuseColor, abs, oneMinus } from 'three/tsl';
import { defineUp } from './upgrades.js';

export const U_SSS = defineUp('sss', '9 · Subsurface scattering', { desc: 'Skin, cloth, leaves and velvet let light in: softer shade line, thin edges glow against the light' });

// thin at the silhouette (where the surface turns away from you: ear rims, finger edges), thick face-on
export const edgeThin = (k = 0.8, base = 0.12) => oneMinus(abs(normalView.dot(positionViewDirection))).pow(2).mul(k).add(base);

// P: { w: amount 0..1 (node or number), wrap: how far light bends past the shade line, tint: colour of light that went
// under the surface (vec3 node or [r,g,b]), thin: how much passes right through (node or number), power / distortion:
// how tight the glow from behind is (high power = only right in front of the light), scale: its strength }
export function addSSS(m, P) {
  const node = (v) => (Array.isArray(v) ? vec3(...v) : typeof v === 'number' ? float(v) : v);
  const orig = m.setupLightingModel;
  m.setupLightingModel = function (builder) {
    const L = orig.call(this, builder);
    const direct = L.direct;
    L.direct = function (inputs, b) {
      const { lightDirection: Ld, lightColor, reflectedLight } = inputs;
      const N = normalView, V = positionViewDirection;
      const w = U_SSS.mul(node(P.w ?? 1)), wrap = node(P.wrap ?? 0.35), tint = node(P.tint ?? [1, 1, 1]);
      const alb = diffuseColor.rgb.mul(tint);
      // the shade line: wrapped minus plain Lambert = the light that reaches past the terminator
      const nl = N.dot(Ld);
      const band = nl.add(wrap).div(wrap.add(1)).saturate().sub(nl.saturate());
      // from behind: light that came through, strongest looking straight into the light
      const H = Ld.add(N.mul(node(P.distortion ?? 0.3))).normalize();
      const back = V.dot(H.negate()).saturate().pow(node(P.power ?? 3)).mul(node(P.thin ?? 0)).mul(node(P.scale ?? 1));
      reflectedLight.directDiffuse.addAssign(lightColor.mul(alb).mul(band.mul(1 / Math.PI).add(back)).mul(w));
      return direct.call(this, inputs, b);
    };
    return L;
  };
  return m;
}

// per material (mats.js names): what each soft surface does with light
export const SSS_OF = {
  fabric: { wrap: 0.35, thin: 0.9, power: 2, distortion: 0.1, scale: 0.7 },   // hanging cloth, the potted plants' leaves
  awning: { wrap: 0.35, thin: 1, power: 2, distortion: 0.1, scale: 0.8 },     // thin sun cloth: glows from below
  velvet: { wrap: 0.45, thin: 0.06, power: 3 },                               // deep pile: soft shade, nearly opaque
  carpet: { w: 0.6, wrap: 0.3, thin: 0 },
  spice: { w: 0.6, wrap: 0.3, tint: [1, 0.8, 0.6], thin: 0 },                 // powder: soft, a little warm
};
// skin: red light under the surface, thin rims glow
export const SKIN = { wrap: 0.45, tint: [1, 0.42, 0.28], power: 3, distortion: 0.25, scale: 0.6 };
