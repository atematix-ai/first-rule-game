// Sky presets, one per district. A district's look.sky names one; everything about the sky dome,
// fog, ambient, the main directional light and the reflection environment comes from here, so a
// district is restyled by data, never by code. Colours are linear RGB.
import * as THREE from 'three/webgpu';
import { vec3, mix, smoothstep, positionWorld, positionView, cameraPosition, mx_fractal_noise_float, uniform, time, oneMinus, max, fog, reference, exp } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { setGrade } from './gfx.js';
import { FAST } from './fast.js';
import { hdriSky, reapplySky } from './hdri.js';
import { volumeLook } from './volume.js';
import { setMirrorSky, balance, onRelight } from './real.js';
import { defineUp, upOn } from './upgrades.js';
import { NIGHT_SKIES } from './nightglow.js';

// Upgrades 33 and 34: another sky for two districts, taken when the district is opened. Off: the presets below as they were.
defineUp('corelook', '33 · الحيّ الخامس: سماء القواعد', { desc: 'عاصفة نيلية فوق أفق من جمر، وحلقات القاعدة تدور في السماء، وأبراج مطوية بنوافذ مستقيمة. يظهر عند دخول الحيّ' });
defineUp('portlook', '34 · الميناء: شمس أهدأ', { desc: 'وهج أقلّ حول الشمس وسماء أعمق، فتظهر التفاصيل عند النظر إليها. يظهر عند دخول الحيّ' });
const RESTYLE = {
  core: ['corelook', {
    lo: [0.075, 0.08, 0.125], hi: [0.007, 0.009, 0.022], glow: [0.7, 0.27, 0.09], glowH: 0.2, clouds: 0.85, cloudCol: [0.035, 0.04, 0.07], cloudLift: 0.02, rings: [1.0, 0.62, 0.3],
    sunCol: [1.0, 0.93, 0.82], sunPow: 260, halo: 0.14, fog: [0.085, 0.07, 0.085], fogDensity: 0.0085, hemi: [0x8094c8, 0x33190a, 0.72], light: [0xffe4c4, 2.7],
    env: [[0.2, 0.17, 0.2], [0.06, 0.07, 0.13], [0.5, 0.2, 0.08]], envI: 0.6, grade: { contrast: 1.2, sat: 1.06, shadow: [0.88, 0.97, 1.12], high: [1.1, 1.0, 0.88], exposure: 0.86 }, air: 0.28,
  }],
  port_day: ['portlook', {
    lo: [0.4, 0.55, 0.76], hi: [0.07, 0.2, 0.5], glow: [0.2, 0.17, 0.12], cloudCol: [0.78, 0.8, 0.84], cloudLift: 0.22, sunPow: 900, sunGain: 9, halo: 0.16,
    fog: [0.36, 0.47, 0.62], grade: { contrast: 1.2, sat: 1.12, shadow: [0.88, 0.96, 1.1], high: [1.04, 1.0, 0.94] }, air: 0.45,
  }],
};

export const SKIES = {
  // D1 — night rain over the market: low clouds lit orange by the city, a cold moon, lightning
  night_rain: {
    lo: [0.05, 0.06, 0.1], hi: [0.012, 0.016, 0.03], glow: [0.42, 0.2, 0.12], glowH: 0.35, clouds: 0.7, cloudCol: [0, 0, 0], cloudLift: 0,
    sun: [-0.35, 0.45, -0.82], sunCol: [0.6, 0.7, 0.9], sunPow: 200, sunGain: 4, halo: 0.25,
    fog: [0.05, 0.045, 0.08], fogDensity: 0.016, hemi: [0x5a6a90, 0x2a1a12, 0.9], light: [0x9ab0dd, 0.9], lightOff: [-14, 30, -30],
    env: [[0.08, 0.06, 0.08], [0.03, 0.04, 0.07], [0.25, 0.12, 0.08]], envI: 0.5, lightning: true,
    grade: { contrast: 1.12, sat: 1.05, shadow: [0.9, 0.97, 1.12], high: [1.08, 1.0, 0.9] },
  },
  // D2 — the opera at night: clear deep-blue sky with a big moon through the high windows, warm gold inside
  opera_night: {
    lo: [0.025, 0.03, 0.06], hi: [0.004, 0.006, 0.018], glow: [0.18, 0.13, 0.06], glowH: 0.25, clouds: 0.25, cloudCol: [0, 0, 0], cloudLift: 0,
    sun: [0.3, 0.55, -0.78], sunCol: [0.75, 0.8, 0.95], sunPow: 400, sunGain: 6, halo: 0.35,
    fog: [0.04, 0.032, 0.022], fogDensity: 0.018, hemi: [0x7a6a50, 0x140e08, 0.6], light: [0xb8c8f0, 1.1], lightOff: [12, 34, -26],
    env: [[0.12, 0.09, 0.05], [0.02, 0.02, 0.04], [0.3, 0.2, 0.08]], envI: 0.45,
    grade: { contrast: 1.15, sat: 1.08, shadow: [0.92, 0.95, 1.1], high: [1.1, 1.02, 0.86] },
  },
  // D3 — grey day over the floating port: bright overcast, sea haze, a pale sun behind clouds
  port_day: {
    lo: [0.5, 0.66, 0.86], hi: [0.1, 0.26, 0.6], glow: [0.25, 0.22, 0.16], glowH: 0.12, clouds: 0.75, cloudCol: [0.95, 0.95, 0.97], cloudLift: 0.3,
    sun: [0.5, 0.42, -0.75], sunCol: [1.0, 0.92, 0.78], sunPow: 500, sunGain: 14, halo: 0.45,
    fog: [0.48, 0.6, 0.76], fogDensity: 0.0062, hemi: [0xbcc8da, 0x4a4034, 0.9], light: [0xffe2b8, 3.8], lightOff: [30, 24, -26],
    env: [[0.6, 0.66, 0.74], [0.3, 0.4, 0.6], [0.25, 0.22, 0.18]], envI: 0.5, abyss: 0.5,
    grade: { contrast: 1.18, sat: 1.12, shadow: [0.86, 0.95, 1.12], high: [1.06, 1.0, 0.92] },
  },
  // the survival loop's days: a hot dusty noon, and a grey wet one
  dusty_day: {
    lo: [0.74, 0.64, 0.48], hi: [0.22, 0.38, 0.62], glow: [0.4, 0.3, 0.16], glowH: 0.2, clouds: 0.35, cloudCol: [0.95, 0.88, 0.76], cloudLift: 0.2,
    sun: [0.45, 0.6, 0.62], sunCol: [1.0, 0.9, 0.7], sunPow: 420, sunGain: 14, halo: 0.55,
    fog: [0.62, 0.53, 0.4], fogDensity: 0.007, hemi: [0xd8ccb4, 0x5a4a34, 0.85], light: [0xffe0ac, 3.9], lightOff: [22, 34, 30],
    env: [[0.66, 0.58, 0.46], [0.34, 0.42, 0.56], [0.36, 0.3, 0.2]], envI: 0.5,
    grade: { contrast: 1.18, sat: 1.06, shadow: [0.9, 0.95, 1.08], high: [1.08, 1.0, 0.9] },
  },
  grey_day: {
    lo: [0.42, 0.45, 0.48], hi: [0.2, 0.23, 0.28], glow: [0.1, 0.1, 0.1], glowH: 0.2, clouds: 0.9, cloudCol: [0.5, 0.52, 0.56], cloudLift: 0.35,
    sun: [0.45, 0.6, 0.62], sunCol: [0.8, 0.84, 0.9], sunPow: 200, sunGain: 2, halo: 0.3,
    fog: [0.36, 0.39, 0.42], fogDensity: 0.012, hemi: [0xaab4c0, 0x3a3834, 1.0], light: [0xd0dae8, 1.7], lightOff: [22, 34, 30],
    env: [[0.42, 0.45, 0.5], [0.26, 0.3, 0.36], [0.16, 0.16, 0.15]], envI: 0.55,
    grade: { contrast: 1.16, sat: 0.96, shadow: [0.92, 0.98, 1.08], high: [1.02, 1.0, 0.97] },
  },
  // D4 — the glass tower at sunset: cold white-blue above, a low orange sun on the horizon
  tower_dusk: {
    lo: [1.0, 0.46, 0.22], hi: [0.07, 0.12, 0.32], glow: [0.75, 0.3, 0.12], glowH: 0.22, clouds: 0.4, cloudCol: [0.95, 0.55, 0.4], cloudLift: 0.12,
    sun: [0.55, 0.08, -0.83], sunCol: [1.0, 0.6, 0.3], sunPow: 300, sunGain: 12, halo: 0.7,
    fog: [0.36, 0.3, 0.38], fogDensity: 0.0048, hemi: [0x9ab0e0, 0x5a3a2a, 0.6], light: [0xffa868, 3.6], lightOff: [30, 10, -40],
    env: [[0.8, 0.6, 0.55], [0.25, 0.35, 0.6], [0.7, 0.35, 0.18]], envI: 0.7, abyss: 0.7,
    grade: { contrast: 1.22, sat: 1.12, shadow: [0.84, 0.92, 1.15], high: [1.12, 1.0, 0.86], exposure: 0.9 },
  },
  ...NIGHT_SKIES, // upgrade 47: the port and the tower at night
  // D5 — the System's heart: the folded city hangs in a violet sky whose glow takes the colour of the current rule
  core: {
    lo: [0.2, 0.1, 0.3], hi: [0.03, 0.015, 0.07], glow: [0.4, 0.2, 0.55], glowH: 0.5, clouds: 0.8, cloudCol: [0.12, 0.05, 0.2], cloudLift: 0.1,
    sun: [0.0, 0.85, -0.5], sunCol: [0.95, 0.85, 1.0], sunPow: 120, sunGain: 3, halo: 0.3,
    fog: [0.12, 0.07, 0.18], fogDensity: 0.01, hemi: [0xa888f0, 0x180a28, 0.75], light: [0xf0e0ff, 2.2], lightOff: [-10, 36, -20],
    env: [[0.3, 0.2, 0.4], [0.08, 0.05, 0.15], [0.3, 0.15, 0.35]], envI: 0.55, tinted: true, abyss: 0.6,
    grade: { contrast: 1.3, sat: 1.12, shadow: [0.82, 0.96, 1.12], high: [1.12, 1.0, 0.96], exposure: 0.92 },
  },
};

const v3 = (a) => vec3(a[0], a[1], a[2]);

// the same rings as thin arcs, for the fast path: the sky's shader stays as cheap as it was
function ringMeshes(c) {
  const R = 345, geo = [[], []];
  for (let k = 1; k < 10; k++) {
    const a = (k + 0.5) / 9, n = 2 + k % 3, fade = Math.min(1, (a - 0.12) / 0.12) * (1 - Math.max(0, Math.min(1, (a - 0.75) / 0.4))) * 0.4; if (fade <= 0.01) continue;
    for (let i = 0; i < n; i++) {
      const g = new THREE.RingGeometry(R * Math.sin(a) - 1, R * Math.sin(a) + 1, Math.ceil(72 / n), 1, i * Math.PI * 2 / n + k * 2.4, Math.PI * 2 / n * 0.58).toNonIndexed(); g.translate(0, 0, -R * Math.cos(a));
      const v = new Float32Array(g.attributes.position.count * 3); for (let q = 0; q < v.length; q++) v[q] = c[q % 3] * fade; g.setAttribute('color', new THREE.BufferAttribute(v, 3)); geo[k % 2].push(g);
    }
  }
  const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0.6, -0.8));
  return geo.map((list, s) => { const m = new THREE.MeshBasicNodeMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }), o = new THREE.Mesh(mergeGeometries(list), m), h = new THREE.Group(); h.quaternion.copy(tilt); h.add(o); o.frustumCulled = false; o.onBeforeRender = () => { o.rotation.z = performance.now() * (s ? 1 : -1) * 2e-5; }; return h; });
}

// returns { sky, lightning, tint } after adding dome, fog, env, hemi and the directional light to the scene
export function buildSkyPreset(W, id) {
  const g = W.g, S = g.scene, RS = RESTYLE[id], K = { ...(SKIES[id] || SKIES.night_rain), ...(RS && upOn(RS[0]) ? RS[1] : {}) }, L = W.look || {};
  if (K.air) volumeLook(id, (L.air ?? 1) * K.air); // less light hanging in the air than the place had
  const lightning = uniform(0), tint = uniform(new THREE.Color(0, 0, 0));
  const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  const d = positionWorld.normalize(), y = d.y;
  const cloud = FAST.on ? d.x.mul(5).add(d.y.mul(9)).sin().mul(d.z.mul(6).sub(d.y.mul(4)).sin()).mul(0.22).add(0.5) : mx_fractal_noise_float(vec3(d.x.mul(3).add(time.mul(0.01)), d.y.mul(6), d.z.mul(3)), 4, 2, 0.5).mul(0.5).add(0.5);
  const glowH = oneMinus(smoothstep(-0.05, K.glowH, y)).pow(2);
  let col = mix(v3(K.lo), v3(K.hi), smoothstep(0.0, 0.6, y));
  col = col.add(v3(K.glow).mul(glowH).mul(cloud.mul(0.8).add(0.4)));
  // clouds: day skies lift them to white, night skies darken toward the base
  const cm = smoothstep(0.45, 0.85, cloud).mul(K.clouds).mul(smoothstep(-0.1, 0.25, y));
  col = mix(col, v3(K.cloudCol).add(K.cloudLift), cm.mul(K.cloudLift > 0 ? 0.85 : 0.5));
  // the drawn sun / moon: uniforms, so upgrade 5 can line it up with its HDRI's brightest spot
  const sunU = uniform(new THREE.Vector3(...K.sun).normalize()), sunColU = uniform(new THREE.Color(...K.sunCol));
  const sd = max(d.dot(sunU), 0);
  col = col.add(vec3(sunColU).mul(sd.pow(K.sunPow).mul(K.sunGain).add(sd.pow(10).mul(K.halo * (FAST.on ? 0.45 : 1)))).mul(oneMinus(cm.mul(0.6))));
  if (K.lightning) col = col.add(vec3(0.5, 0.6, 1).mul(lightning).mul(cloud.mul(1.4)));
  if (K.tinted) col = col.add(tint.mul(glowH.mul(0.9).add(cloud.mul(0.25))));
  if (K.rings && !FAST.on) { // the rule written on the sky: broken rings round one point over the city, turning slowly
    const c = d.dot(vec3(0, 0.6, -0.8)).acos(), a = d.x.div(max(d.y.mul(0.8).add(d.z.mul(0.6)).abs(), 0.05)).atan(), n = c.mul(9), k = n.floor(), f = n.fract().sub(0.5).abs();
    const line = oneMinus(smoothstep(0.0, 0.035, f)), gap = smoothstep(-0.25, 0.1, a.mul(k.mod(3).add(2)).add(time.mul(k.mod(2).mul(2).sub(1)).mul(0.05)).add(k.mul(2.4)).sin());
    col = col.add(v3(K.rings).mul(line).mul(gap).mul(smoothstep(0.15, 0.3, c)).mul(oneMinus(smoothstep(0.75, 1.15, c))).mul(oneMinus(cm.mul(0.75))).mul(0.55));
  }
  skyMat.colorNode = col;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(360, 32, 16), skyMat); sky.frustumCulled = false; S.add(sky);
  if (K.rings && FAST.on) sky.add(...ringMeshes(K.rings));
  S.background = null; setMirrorSky(K, sunU, sunColU);
  const fc = L.fog || K.fog;
  const F = S.fog = new THREE.FogExp2(new THREE.Color(fc[0], fc[1], fc[2]), L.fogDensity || K.fogDensity);
  // fog: the usual squared-exponential haze, plus (floating districts) a haze that thickens below the camera,
  // so looking down off a ledge you look into depth instead of at a flat bottom
  const fd = reference('density', 'float', F), dist = positionView.z.negate();
  const below = cameraPosition.y.sub(positionWorld.y).sub(4).max(0).mul(K.abyss || 0);
  S.fogNode = fog(reference('color', 'color', F), oneMinus(exp(fd.mul(dist).pow(2).add(below.mul(fd).mul(dist).mul(0.6)).negate())));
  const F0 = F.density, rebalance = () => { const B = balance(id); F.density = F0 * B.fog; setGrade({ ...K.grade, exposure: (K.grade?.exposure ?? 1) * B.exp, contrast: (K.grade?.contrast ?? 1) * B.con }); };
  rebalance(); onRelight(() => { rebalance(); reapplySky(); });
  S.userData.amb = { sky: K.env[1].map((v, i) => (v + K.env[0][i]) / 2), gnd: K.env[0].map((v, i) => v * 0.5 + K.env[2][i] * 0.25), I: K.envI };
  if (!FAST.on) try {
    const envScene = new THREE.Scene(); const em = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
    const ey = positionWorld.normalize().y;
    em.colorNode = mix(v3(K.env[0]), v3(K.env[1]), smoothstep(-0.1, 0.5, ey)).add(v3(K.env[2]).mul(oneMinus(smoothstep(-0.05, 0.25, ey)).mul(0.5)));
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), em));
    const pm = new THREE.PMREMGenerator(g.r); S.environment = pm.fromScene(envScene, 0.02).texture; S.environmentIntensity = K.envI;
  } catch (e) { console.warn('env', e); }
  const hemi = new THREE.HemisphereLight(K.hemi[0], K.hemi[1], K.hemi[2]); S.add(hemi);
  const sun = new THREE.DirectionalLight(K.light[0], K.light[1]);
  sun.position.set(...K.lightOff); S.add(sun, sun.target);
  if (g.q.shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(g.q.shadowMap, g.q.shadowMap);
    const c = sun.shadow.camera; c.left = -30; c.right = 30; c.top = 30; c.bottom = -30; c.near = 1; c.far = 110;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  }
  const R = { sky, lightning: K.lightning ? lightning : null, tint, hemi, sun, sunOff: K.lightOff, hemiBase: K.hemi[2] };
  queueMicrotask(() => hdriSky({ W, id, S, K, sun, hemi, sunU, sunColU, dome: sky })); // after the world has taken R
  return R;
}
