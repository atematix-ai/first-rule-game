// Procedural materials (TSL). No texture files needed; every material can be overridden by a
// texture slot later (data/slots.json -> tex_*). Patterns use world space so boxes of any size
// never stretch, and a procedural bump gives surface relief.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, positionWorld, normalWorld, positionView, normalView, faceDirection, mx_noise_float,
  mx_fractal_noise_float, mx_worley_noise_float, floor, fract, abs, mix, smoothstep, step, max, min, select, sin, uniform,
  color, time, length, clamp, pow, dot, cameraPosition, positionLocal, normalLocal, uv, oneMinus } from 'three/tsl';

// Screen-derivative bump from any procedural height value (view-space normal out)
export const procBump = Fn(([h, s]) => {
  const dHdxy = vec2(h.dFdx(), h.dFdy()).mul(s);
  const vSigmaX = positionView.dFdx().normalize(), vSigmaY = positionView.dFdy().normalize(), vN = normalView;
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
// Global wetness / grime controls (the night/rain later drives these)
export const ENV = { wet: uniform(0.0), dirt: uniform(1.0) };

function std(o) { const m = new THREE.MeshStandardNodeMaterial(o); return m; }

const BUILD = {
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
};

const cache = {};
export function mat(name) {
  if (!cache[name]) cache[name] = (BUILD[name] || BUILD.concrete)();
  return cache[name];
}

// Clone porcelain: glossy off-white shell with hairline cracks and a sub-surface warm tint.
export function porcelain(glow = 0xff3b2f) {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 });
  const crack = oneMinus(smoothstep(0.0, 0.03, mx_worley_noise_float(positionLocal.mul(6)).sub(0.06).abs())).mul(0.7);
  const n = mx_noise_float(positionLocal.mul(4)).mul(0.5).add(0.5);
  m.colorNode = mix(vec3(0.86, 0.84, 0.8), vec3(0.95, 0.93, 0.9), n).mul(oneMinus(crack.mul(0.6)));
  m.emissiveNode = color(glow).mul(crack.mul(0.0));
  return m;
}
export function glowMat(c, k = 4) { const m = new THREE.MeshBasicNodeMaterial({ color: c }); m.colorNode = color(c).mul(k); m.fog = false; return m; }
