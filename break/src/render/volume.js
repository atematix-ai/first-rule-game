// Upgrade 10: volumetric light (switch 'volume').
// The main light (sun by day, moon by night, the light through the windows indoors) lights the air itself. For every
// pixel we walk the view ray through the air in front of the first surface, and at each step ask the sun's shadow
// map whether that bit of air is lit: where a wall, a container stack or a column blocks part of the light, the air
// behind it stays dark, so the light shows up as beams and shafts. The air's density drifts slowly (a 3D noise
// moving with the wind), thins with height, and scatters forward, so it glows most when you look toward the light.
// How much air there is depends on the place: a light haze in the port and over the tower at dusk, dust in the
// opera, the core and the cinema, thick wet air in the market's rain; indoor spaces get a little more dust.
// Half resolution, 24 steps on high (the temporal AA smooths the dither), 14 on medium; off on low (no shadows).
import * as THREE from 'three/webgpu';
import { Fn, uniform, uniformArray, atan, sqrt, uv, vec2, vec3, vec4, float, texture, texture3D, rtt, getViewPosition, interleavedGradientNoise,
  screenCoordinate, Loop, length, dot, mix, smoothstep, min, max, exp, pow, select, time, clamp } from 'three/tsl';
import { balance } from './real.js';
import { defineUp } from './upgrades.js';
import { U_BEAM } from './beams.js';

let GFX = null;
export const U_VOL = defineUp('volume', '10 · Volumetric light', { desc: 'Beams of the main light in the air where things block it; drifting haze, dust or fog by place', onChange: () => GFX?.buildPost() });

// per district: density per metre, height scale (m), forward scattering (0..0.9), tint of the air
const LOOK = {
  night_rain: { d: 0.07, H: 10, g: 0.5, tint: [0.85, 0.9, 1.0], lamps: 3.5 },   // rain and low fog under a moon: thick, cool
  opera_night: { d: 0.035, H: 30, g: 0.6, tint: [1.0, 0.92, 0.8], lamps: 3.0 },  // dust in the halls
  port_day: { d: 0.006, H: 25, g: 0.62, tint: [0.92, 0.96, 1.0], lamps: 1.0 },  // clear day over the water: a light haze (more washed the sky and the cranes out)
  dusty_day: { d: 0.012, H: 20, g: 0.65, tint: [1.0, 0.92, 0.78], lamps: 0.6 }, // dust hanging in the sun
  grey_day: { d: 0.012, H: 25, g: 0.4, tint: [0.92, 0.96, 1.0], lamps: 1.2 },
  tower_dusk: { d: 0.026, H: 40, g: 0.72, tint: [1.0, 0.9, 0.82], lamps: 1.8 }, // sunset haze
  port_night: { d: 0.03, H: 14, g: 0.55, tint: [0.88, 0.94, 1.0], lamps: 3.2 },
  tower_night: { d: 0.024, H: 40, g: 0.6, tint: [0.95, 0.92, 1.0], lamps: 2.8 },
  core: { d: 0.035, H: 40, g: 0.6, tint: [0.95, 0.9, 1.0], lamps: 3.0 },         // dust in the machine
};
const DEF = { d: 0.03, H: 30, g: 0.6, tint: [1, 0.95, 0.9], lamps: 2.5 };
export const VOL = {
  dens: uniform(DEF.d), H: uniform(DEF.H), g: uniform(DEF.g), tint: uniform(new THREE.Color(...DEF.tint)), indoor: 0, indoorK: 1,
  camPos: uniform(new THREE.Vector3()), y0: uniform(0), sunDir: uniform(new THREE.Vector3(0, 1, 0)), sunCol: uniform(new THREE.Color(0, 0, 0)),
  shM: uniform(new THREE.Matrix4()), on: uniform(0), frame: uniform(0), lamps: uniform(0.7),
  // the four lamps that light the air around you the most: position + reach, colour x strength
  LP: uniformArray([0, 1, 2, 3].map(() => new THREE.Vector4(0, -1e4, 0, 1))), LC: uniformArray([0, 1, 2, 3].map(() => new THREE.Vector4())),
};
let SKYID = null;
export function volumeLook(skyId, air = 1) { SKYID = skyId; let L = LOOK[skyId] || DEF; if (air !== 1) L = { ...L, d: L.d * air }; VOL.base = L; VOL.dens.value = L.d; VOL.H.value = L.H; VOL.g.value = L.g; VOL.tint.value.setRGB(...L.tint); VOL.lamps.value = L.lamps; }

// a 32³ tile of smooth value noise for the drifting density (one trilinear fetch per step)
function noiseTex() {
  const S = 32, raw = new Float32Array(S * S * S), out = new Uint8Array(S * S * S);
  let s = 7; const R = () => ((s = Math.imul(s, 48271) % 2147483647) >>> 0) / 2147483647;
  for (let i = 0; i < raw.length; i++) raw[i] = R();
  const at = (x, y, z) => raw[((z + S) % S) * S * S + ((y + S) % S) * S + ((x + S) % S)];
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0; for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) a += at(x + i, y + j, z + k);
    out[z * S * S + y * S + x] = Math.round((a / 27) * 255);
  }
  const t = new THREE.Data3DTexture(out, S, S, S); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
let NOISE = null, DUMMY = null, SH = null;

// the scattered light as a half-resolution texture node, or null where it can't run
export function volumetric(gfx, depthNode, steps) {
  GFX = gfx;
  if (!gfx.r.shadowMap.enabled) return null;
  NOISE ||= noiseTex();
  if (!DUMMY) { DUMMY = new THREE.DepthTexture(1, 1); DUMMY.compareFunction = THREE.LessEqualCompare; }
  SH = texture(DUMMY);
  const projInv = uniform(gfx.cam.projectionMatrixInverse), camW = uniform(gfx.cam.matrixWorld);
  const MAXD = 32; // the shadow box is 48 m across, centred 8 m ahead of the camera: the march stays inside it
  const node = Fn(() => {
    const u = uv();
    const vp = getViewPosition(u, depthNode.sample(u).r, projInv);
    const wp = camW.mul(vec4(vp, 1)).xyz;
    const toP = wp.sub(VOL.camPos), dist = length(toP), dir = toP.div(max(dist, 1e-4));
    const L = min(dist, MAXD), dt = L.div(steps);
    const j = interleavedGradientNoise(screenCoordinate.xy.add(vec2(VOL.frame.mul(5.588), VOL.frame.mul(3.41))));
    const wind = vec3(0.35, 0.04, 0.22).mul(time);
    const acc = float(0).toVar();
    Loop(steps, ({ i }) => {
      const p = VOL.camPos.add(dir.mul(float(i).add(j).mul(dt)));
      const sc = VOL.shM.mul(vec4(p, 1)), c = sc.xyz.div(sc.w), suv = vec2(c.x, c.y.oneMinus());
      const inBox = suv.x.greaterThan(0.002).and(suv.x.lessThan(0.998)).and(suv.y.greaterThan(0.002)).and(suv.y.lessThan(0.998)).and(c.z.lessThan(1));
      const lit = select(inBox, SH.sample(clamp(suv, 0, 1)).compare(c.z.sub(0.0015)), float(0)); // past the box: no air (the distance fog is there)
      const n = texture3D(NOISE, p.mul(1 / 9).add(wind.mul(1 / 9))).r.mul(1.6).add(0.2);          // 0.2 .. 1.8, drifting
      const h = exp(max(p.y.sub(VOL.y0), 0).div(mix(VOL.H, VOL.H.mul(0.45), U_BEAM)).negate());                                // thinner with height
      acc.addAssign(lit.mul(n).mul(h));
    });
    // forward scattering (Henyey–Greenstein): bright toward the light, faint away from it
    const g = VOL.g, cosT = dot(dir, VOL.sunDir);
    const phase = float(1).sub(g.mul(g)).div(pow(float(1).add(g.mul(g)).sub(g.mul(2).mul(cosT)), 1.5).mul(4 * Math.PI));
    const sunAir = vec3(VOL.sunCol).mul(vec3(VOL.tint)).mul(phase.mul(acc).mul(dt).mul(VOL.dens).mul(VOL.on).mul(2));
    // lamps, chandeliers, neon, muzzle flashes: their glow in the air up to the first surface. The light falls off as
    // 1/d², and the integral of that along the ray has a closed form, so no marching (they cast no shadows here):
    // ∫ dt / (h² + (t-b)²) = (atan((L-b)/h) - atan(-b/h)) / h, with b the distance along the ray to the lamp's
    // nearest point and h how far the ray passes from it. Faded out beyond the lamp's own reach.
    const lampAir = vec3(0).toVar();
    for (let k = 0; k < 4; k++) {
      const lp = VOL.LP.element(k), lc = VOL.LC.element(k), o = lp.xyz.sub(VOL.camPos);
      const b = dot(o, dir), h = sqrt(max(dot(o, o).sub(b.mul(b)), 0.04));
      const I = atan(L.sub(b).div(h)).sub(atan(b.negate().div(h))).div(h);
      const reach = clamp(float(1).sub(length(o).div(lp.w.mul(1.5))), 0, 1);
      const q = dir.mul(clamp(b, 0, L)).sub(o), down = smoothstep(-0.2, 0.75, q.y.negate().div(length(q).max(0.05))), tight = float(1).div(h.mul(h).mul(0.12).add(1)); // upgrade 48: a lamp lights the air close round and under it
      lampAir.addAssign(lc.xyz.mul(I.mul(mix(float(1), mix(float(0.3), float(1.6), down).mul(tight), U_BEAM)).mul(reach).mul(1 / (4 * Math.PI))));
    }
    return vec4(sunAir.add(lampAir.mul(VOL.dens).mul(VOL.lamps)), 1);
  })();
  const R = rtt(node, null, null, { resolutionScale: 0.5, type: THREE.HalfFloatType });
  gfx._volR?.renderTarget?.dispose(); gfx._volR = R;
  return R;
}

// every frame, before the frame is drawn: where the camera and the light are, and the live shadow map
const _v = new THREE.Vector3();
export function volumeFrame(gfx) {
  const sun = gfx.sun; VOL.frame.value = (VOL.frame.value + 1) % 64;
  const map = sun?.castShadow && sun.shadow?.map?.depthTexture;
  VOL.on.value = map && SH ? 1 : 0; if (!VOL.on.value) return;
  if (SH.value !== map) SH.value = map;
  if (VOL.shM.value !== sun.shadow.matrix) VOL.shM.value = sun.shadow.matrix; // the live matrix, updated with the shadow map
  VOL.camPos.value.copy(gfx.cam.position); VOL.y0.value = gfx.cam.position.y - 1.7;
  VOL.sunDir.value.copy(sun.position).sub(_v.copy(sun.target.position)).normalize();
  VOL.sunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
  pickLamps(gfx);
}
let lamps = [], lampT = 0;
const _c = new THREE.Vector3();
function pickLamps(gfx) {
  if (--lampT <= 0) { lampT = 30; lamps = []; gfx.scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && !o.userData.clear) lamps.push(o); }); }
  const cp = gfx.cam.position;
  const best = lamps.filter((l) => l.visible && l.intensity > 0 && l.parent).map((l) => { l.getWorldPosition(_c); const d2 = _c.distanceToSquared(cp); return { l, p: _c.clone(), s: l.intensity / (d2 + 4) }; })
    .sort((a, b) => b.s - a.s).slice(0, 4);
  for (let k = 0; k < 4; k++) {
    const B = best[k], P = VOL.LP.array[k], C = VOL.LC.array[k];
    if (!B) { P.set(0, -1e4, 0, 1); C.set(0, 0, 0, 0); continue; }
    P.set(B.p.x, B.p.y, B.p.z, B.l.distance || 30); { const I = B.l.intensity * (B.l.userData.air ?? 1); C.set(B.l.color.r * I, B.l.color.g * I, B.l.color.b * I, 0); }
  }
}
// a little more dust where there is a roof (by the space the camera is in; eased, so a doorway doesn't pop)
const INDOOR = /^(lobby|back|stage|metro|tunnel|cistern|atrium|office|maze|servers|dome|factory|room|spine|heart)$/;
let inT = 0, indoor = false;
export function volumeTick(sim, cam, dt) {
  if ((inT -= dt) <= 0) { inT = 1; const c = cam.position; const sp = (sim.level?.spaces || []).find((s) => s.bounds && c.x >= s.bounds.min[0] && c.x <= s.bounds.max[0] && c.z >= s.bounds.min[2] && c.z <= s.bounds.max[2]); indoor = INDOOR.test(sp?.id || ''); }
  const B = VOL.base || DEF; VOL.indoorK += ((indoor ? 1.8 : 1) - VOL.indoorK) * Math.min(1, dt * 0.8);
  VOL.dens.value = B.d * VOL.indoorK * (balance(SKYID).air ?? 1); // upgrade 26 thins it where it washed the view out
}
