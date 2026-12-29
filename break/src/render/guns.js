// First-person models of every weapon after the first two, and the attachments that bolt onto them.
// Metres; the grip sits near the origin and the barrel points along -z. Each builder returns the same record
// view.js uses for the pistol and the shotgun, plus `at`: where a sight, a muzzle piece or a fore grip goes,
// and `eye`: the point that is brought to the middle of the screen when aiming.
import * as THREE from 'three/webgpu';
import { RB, CY, part, mergeGroup } from './view.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), H = Math.PI / 2;
const tube = (r, len, s = 14) => CY(r, r, len, s);
const rows = (g, n, f) => { for (let i = 0; i < n; i++) g.add(f(i)); };
function make(fill, o) { // fill(gun, group) adds parts; children marked keep stay loose for animation
  const root = new THREE.Group(), gun = new THREE.Group(); root.add(gun); const loose = fill(gun) || {}; mergeGroup(gun); for (const k in loose) if (loose[k]) { loose[k].userData.keep = true; gun.add(loose[k]); }
  return { root, gun, ...loose, kind: 'long', ...o };
}
const irons = (g, M, y, z0, z1) => { g.add(part(RB(0.006, 0.018, 0.012, 0.002), M.metal, -0.009, y + 0.008, z0)); g.add(part(RB(0.006, 0.018, 0.012, 0.002), M.metal, 0.009, y + 0.008, z0)); g.add(part(RB(0.005, 0.018, 0.008, 0.002), M.accent, 0, y + 0.007, z1)); };
const rail = (g, M, y, z, n) => rows(g, n, (i) => part(RB(0.026, 0.008, 0.009, 0.002), M.poly, 0, y, z - i * 0.016));
const grip = (g, M, z, y = -0.07) => { g.add(part(RB(0.036, 0.115, 0.05, 0.014), M.poly, 0, y, z, -0.28)); g.add(part(RB(0.008, 0.008, 0.055, 0.003), M.metal, 0, y + 0.02, z - 0.055)); g.add(part(RB(0.007, 0.03, 0.008, 0.003), M.worn, 0, y + 0.036, z - 0.045, 0.3)); };

export const BUILD = {
  pulse: (M) => make((g) => {
    g.add(part(RB(0.05, 0.062, 0.3, 0.012), M.metal, 0, 0.02, -0.08), part(RB(0.044, 0.05, 0.13, 0.01), M.poly, 0, -0.012, -0.02), part(RB(0.052, 0.052, 0.2, 0.014), M.poly, 0, 0.02, -0.32));
    rows(g, 5, (i) => part(RB(0.055, 0.012, 0.018, 0.004), M.metal, 0, 0.02, -0.25 - i * 0.034)); g.add(part(tube(0.011, 0.16), M.metal, 0, 0.024, -0.48, H), part(tube(0.017, 0.045), M.worn, 0, 0.024, -0.55, H));
    g.add(part(RB(0.042, 0.075, 0.05, 0.014), M.poly, 0, 0.0, 0.27), part(tube(0.013, 0.16), M.metal, 0, 0.022, 0.16, H), part(RB(0.034, 0.03, 0.15, 0.01), M.poly, 0, 0.03, 0.2));
    g.add(part(RB(0.004, 0.02, 0.07, 0.002), M.worn, 0.027, 0.03, -0.07), part(RB(0.01, 0.01, 0.03, 0.003), M.metal, 0.03, 0.042, 0.0), part(RB(0.006, 0.01, 0.09, 0.002), M.accent, 0.027, 0.004, -0.15), part(RB(0.006, 0.01, 0.09, 0.002), M.accent, -0.027, 0.004, -0.15));
    rail(g, M, 0.055, 0.03, 13); irons(g, M, 0.06, 0.03, -0.38); grip(g, M, 0.055); return { mag: part(RB(0.03, 0.13, 0.055, 0.008), M.worn, 0, -0.09, -0.075, 0.18) };
  }, { muzzle: V(0, 0.024, -0.58), grip: V(0, -0.07, 0.055), fore: V(0, -0.02, -0.3), magY: -0.09, eye: V(0, 0.074, -0.02), at: { sight: V(0, 0.06, -0.06), muzzle: V(0, 0.024, -0.565), grip: V(0, -0.02, -0.33) } }),
  hive: (M) => make((g) => {
    g.add(part(RB(0.05, 0.07, 0.24, 0.016), M.poly, 0, 0.015, -0.06), part(RB(0.044, 0.03, 0.2, 0.01), M.metal, 0, 0.05, -0.07)); g.add(part(tube(0.02, 0.1), M.metal, 0, 0.022, -0.22, H), part(tube(0.012, 0.03), M.worn, 0, 0.022, -0.28, H));
    rows(g, 3, (i) => part(RB(0.045, 0.01, 0.012, 0.003), M.poly, 0, 0.044, -0.19 - i * 0.022)); // six dark cells in the side: the "hive"
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.add(part(CY(0.009, 0.009, 0.004, 6), i === 2 ? M.accent : M.metal, s * 0.026, 0.028 - (i % 2) * 0.02, -0.14 + i * 0.017, 0, 0, H));
    g.add(part(RB(0.008, 0.012, 0.2, 0.003), M.metal, 0.022, 0.03, 0.15), part(RB(0.008, 0.012, 0.2, 0.003), M.metal, -0.022, 0.03, 0.15), part(RB(0.056, 0.07, 0.014, 0.005), M.metal, 0, 0.0, 0.25)); irons(g, M, 0.066, 0.03, -0.18); grip(g, M, 0.045);
    g.add(part(RB(0.03, 0.06, 0.03, 0.01), M.poly, 0, -0.045, -0.17)); return { mag: part(RB(0.026, 0.17, 0.036, 0.006), M.worn, 0, -0.105, -0.055) };
  }, { muzzle: V(0, 0.022, -0.3), grip: V(0, -0.07, 0.045), fore: V(0, -0.05, -0.17), magY: -0.105, eye: V(0, 0.08, 0), at: { sight: V(0, 0.066, -0.03), muzzle: V(0, 0.022, -0.29), grip: V(0, -0.02, -0.17) } }),
  saw: (M) => make((g) => {
    g.add(part(RB(0.075, 0.085, 0.28, 0.016), M.metal, 0, 0.01, -0.04), part(RB(0.055, 0.05, 0.16, 0.016), M.poly, 0, 0.0, 0.18)); g.add(part(RB(0.012, 0.012, 0.16, 0.005), M.metal, 0, 0.1, -0.1), part(RB(0.012, 0.05, 0.012, 0.004), M.metal, 0, 0.075, -0.03), part(RB(0.012, 0.05, 0.012, 0.004), M.metal, 0, 0.075, -0.17));
    g.add(part(CY(0.075, 0.075, 0.07, 22), M.worn, 0.0, -0.1, -0.08, 0, 0, H), part(CY(0.05, 0.05, 0.076, 22), M.poly, 0.0, -0.1, -0.08, 0, 0, H)); rows(g, 7, (i) => part(RB(0.05, 0.012, 0.01, 0.003), M.brass, 0.045 - i * 0.004, -0.02 - i * 0.008, -0.09, 0, 0, 0.3));
    g.add(part(RB(0.05, 0.045, 0.12, 0.014), M.poly, 0, -0.04, -0.27), part(RB(0.006, 0.012, 0.1, 0.002), M.accent, 0.039, 0.025, -0.05)); irons(g, M, 0.052, 0.04, -0.17); grip(g, M, 0.075, -0.08);
    const barrels = new THREE.Group(); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; barrels.add(part(tube(0.0095, 0.36, 10), M.metal, Math.cos(a) * 0.024, Math.sin(a) * 0.024, -0.18, H)); } for (const z of [-0.02, -0.19, -0.345]) barrels.add(part(CY(0.04, 0.04, 0.016, 18), M.worn, 0, 0, z, H)); mergeGroup(barrels); barrels.position.set(0, 0.015, -0.18); return { barrels };
  }, { muzzle: V(0, 0.015, -0.56), grip: V(0, -0.08, 0.075), fore: V(0, -0.055, -0.27), eye: V(0, 0.066, 0), at: { sight: V(0, 0.053, 0.0), grip: V(0, -0.05, -0.29) } }),
  stake: (M) => make((g) => {
    g.add(part(RB(0.044, 0.05, 0.34, 0.012), M.poly, 0, -0.005, -0.08), part(RB(0.03, 0.014, 0.4, 0.004), M.metal, 0, 0.026, -0.15), part(RB(0.04, 0.08, 0.14, 0.016), M.poly, 0, -0.02, 0.17)); // stock with a groove rail
    for (const s of [-1, 1]) { rows(g, 5, (i) => part(RB(0.045, 0.016 - i * 0.0015, 0.018, 0.004), M.metal, s * (0.03 + i * 0.036), 0.02, -0.33 + i * i * 0.006, 0, s * (0.12 + i * 0.12))); g.add(part(tube(0.0018, 0.29, 5), M.brass, s * 0.095, 0.024, -0.1, H, 0, s * 0.72)); }
    g.add(part(CY(0.02, 0.02, 0.05, 14), M.worn, 0, 0.02, -0.36, H), part(RB(0.006, 0.01, 0.08, 0.002), M.accent, 0.024, 0.0, -0.06), part(RB(0.006, 0.01, 0.08, 0.002), M.accent, -0.024, 0.0, -0.06)); irons(g, M, 0.036, 0.04, -0.33); grip(g, M, 0.06);
    const bolt = new THREE.Group(); bolt.add(part(tube(0.0075, 0.34, 10), M.metal, 0, 0, 0, H), part(CY(0, 0.0105, 0.05, 10), M.worn, 0, 0, -0.19, -H)); for (let i = 0; i < 3; i++) bolt.add(part(RB(0.002, 0.024, 0.05, 0.001), M.shell, 0, 0.012, 0.14, 0, 0, i * 2.09)); mergeGroup(bolt); bolt.position.set(0, 0.043, -0.2); return { bolt };
  }, { muzzle: V(0, 0.043, -0.42), grip: V(0, -0.07, 0.06), fore: V(0, -0.045, -0.2), eye: V(0, 0.062, 0), at: { sight: V(0, 0.036, 0.0) } }),
  arc: (M) => make((g) => {
    g.add(part(RB(0.06, 0.07, 0.24, 0.02), M.poly, 0, 0.0, -0.03), part(CY(0.034, 0.034, 0.12, 20), M.metal, 0, 0.012, -0.2, H)); rows(g, 7, (i) => part(new THREE.TorusGeometry(0.036, 0.0045, 8, 22), M.brass, 0, 0.012, -0.155 - i * 0.015)); // the coil
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + H, x = Math.cos(a), y = Math.sin(a); g.add(part(RB(0.008, 0.012, 0.16, 0.003), M.metal, x * 0.034, 0.012 + y * 0.034, -0.33, y * 0.12, -x * 0.12, 0), part(new THREE.SphereGeometry(0.009, 12, 8), M.accent, x * 0.024, 0.012 + y * 0.024, -0.41)); }
    g.add(part(tube(0.012, 0.13), M.accent, 0.036, 0.03, 0.0, H), part(tube(0.016, 0.02), M.metal, 0.036, 0.03, 0.07, H), part(tube(0.016, 0.02), M.metal, 0.036, 0.03, -0.07, H), part(RB(0.05, 0.05, 0.1, 0.016), M.poly, 0, -0.01, 0.13)); g.add(part(RB(0.04, 0.045, 0.06, 0.012), M.poly, 0, -0.045, -0.15)); grip(g, M, 0.05);
    return { mag: part(CY(0.024, 0.024, 0.08, 18), M.worn, 0, -0.062, -0.055) };
  }, { muzzle: V(0, 0.012, -0.42), grip: V(0, -0.07, 0.05), fore: V(0, -0.055, -0.15), magY: -0.062, eye: V(0, 0.07, 0), at: { grip: V(0, -0.05, -0.17) } }),
  sticky: (M) => make((g) => {
    g.add(part(CY(0.04, 0.04, 0.22, 22), M.metal, 0, 0.02, -0.32, H), part(CY(0.047, 0.047, 0.03, 22), M.worn, 0, 0.02, -0.43, H), part(CY(0.032, 0.032, 0.008, 22), M.poly, 0, 0.02, -0.445, H)); g.add(part(RB(0.055, 0.07, 0.17, 0.016), M.metal, 0, 0.015, 0.02), part(RB(0.045, 0.06, 0.15, 0.018), M.poly, 0, -0.005, 0.18));
    g.add(part(RB(0.05, 0.04, 0.12, 0.014), M.poly, 0, -0.035, -0.29)); irons(g, M, 0.058, 0.05, -0.41); grip(g, M, 0.065);
    const drum = new THREE.Group(); drum.add(part(CY(0.066, 0.066, 0.11, 24), M.poly, 0, 0, 0, H)); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; drum.add(part(CY(0.021, 0.021, 0.114, 14), M.worn, Math.cos(a) * 0.041, Math.sin(a) * 0.041, 0, H), part(CY(0.012, 0.012, 0.118, 12), M.accent, Math.cos(a) * 0.041, Math.sin(a) * 0.041, 0, H)); } mergeGroup(drum); drum.position.set(0, 0.0, -0.13); return { drum };
  }, { muzzle: V(0, 0.02, -0.46), grip: V(0, -0.07, 0.065), fore: V(0, -0.05, -0.29), eye: V(0, 0.072, 0), at: {} }),
  disc: (M) => make((g) => {
    g.add(part(RB(0.05, 0.05, 0.3, 0.014), M.poly, 0, -0.03, -0.06), part(RB(0.17, 0.012, 0.2, 0.005), M.metal, 0, 0.002, -0.24)); for (const s of [-1, 1]) g.add(part(RB(0.012, 0.03, 0.24, 0.004), M.metal, s * 0.09, 0.012, -0.26), part(RB(0.005, 0.01, 0.16, 0.002), M.accent, s * 0.097, 0.012, -0.26));
    g.add(part(CY(0.026, 0.03, 0.07, 18), M.worn, 0, -0.035, -0.24), part(RB(0.045, 0.06, 0.12, 0.016), M.poly, 0, -0.03, 0.14)); irons(g, M, 0.02, 0.05, -0.36); grip(g, M, 0.055, -0.09);
    const blade = new THREE.Group(); blade.add(part(CY(0.072, 0.072, 0.006, 30), M.metal, 0, 0, 0), part(CY(0.022, 0.022, 0.014, 18), M.brass, 0, 0, 0)); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; blade.add(part(RB(0.018, 0.005, 0.012, 0.001), M.worn, Math.cos(a) * 0.076, 0, Math.sin(a) * 0.076, 0, -a + 0.5, 0)); } mergeGroup(blade); blade.position.set(0, 0.02, -0.26); return { blade };
  }, { muzzle: V(0, 0.02, -0.38), grip: V(0, -0.09, 0.055), fore: V(0, -0.075, -0.24), eye: V(0, 0.045, 0), at: {} }),
  rail: (M) => make((g) => {
    g.add(part(RB(0.05, 0.07, 0.26, 0.012), M.poly, 0, 0.0, -0.02), part(RB(0.04, 0.09, 0.2, 0.02), M.poly, 0, -0.02, 0.22), part(RB(0.03, 0.02, 0.12, 0.008), M.leather, 0, 0.034, 0.2)); for (const s of [-1, 1]) g.add(part(RB(0.014, 0.034, 0.56, 0.004), M.metal, s * 0.021, 0.022, -0.42)); // two rails, a glowing gap
    g.add(part(RB(0.01, 0.008, 0.54, 0.002), M.accent, 0, 0.018, -0.42)); rows(g, 6, (i) => part(RB(0.066, 0.05, 0.016, 0.005), M.worn, 0, 0.02, -0.2 - i * 0.085)); for (const s of [-1, 1]) g.add(part(CY(0.013, 0.013, 0.13, 14), M.brass, s * 0.037, -0.012, -0.06, H));
    rail(g, M, 0.042, 0.06, 9); irons(g, M, 0.046, 0.05, -0.62); g.add(part(RB(0.04, 0.03, 0.1, 0.01), M.poly, 0, -0.02, -0.3)); grip(g, M, 0.08); return { mag: part(RB(0.03, 0.07, 0.07, 0.008), M.worn, 0, -0.06, -0.06) };
  }, { muzzle: V(0, 0.02, -0.71), grip: V(0, -0.07, 0.08), fore: V(0, -0.035, -0.3), magY: -0.06, eye: V(0, 0.06, 0), at: { sight: V(0, 0.046, 0.0), muzzle: V(0, 0.02, -0.7), grip: V(0, -0.035, -0.3) } }),
  bar: (M) => make((g) => {
    g.add(part(CY(0.0115, 0.0115, 0.5, 8), M.metal, 0, 0.2, 0), part(CY(0.0145, 0.0145, 0.17, 14), M.leather, 0, 0.02, 0)); rows(g, 5, (i) => part(CY(0.0122, 0.0122, 0.02, 8), i % 2 ? M.shell : M.metal, 0, 0.16 + i * 0.05, 0)); // the painted steel, worn
    for (let i = 0; i < 7; i++) { const a = i / 6 * 2.5; g.add(part(CY(0.0118, 0.0118, 0.026, 8), M.metal, 0, 0.45 + Math.sin(a) * 0.045, -0.045 + Math.cos(a) * 0.045, -a)); } for (const s of [-1, 1]) g.add(part(RB(0.009, 0.05, 0.012, 0.003), M.metal, s * 0.008, 0.46, -0.088, 0.35)); g.add(part(RB(0.024, 0.04, 0.008, 0.002), M.worn, 0, -0.075, -0.004, -0.2));
  }, { kind: 'melee', muzzle: V(0, 0.45, 0), grip: V(0, 0.02, 0), fore: V(0, -0.02, 0), eye: V(0, 0, 0), at: {} }),
  maul: (M) => make((g) => {
    g.add(part(CY(0.016, 0.02, 0.62, 12), M.leather, 0, 0.2, 0), part(CY(0.021, 0.021, 0.14, 14), M.poly, 0, 0.0, 0), part(CY(0.024, 0.024, 0.05, 14), M.worn, 0, 0.48, 0)); g.add(part(RB(0.1, 0.1, 0.2, 0.02), M.metal, 0, 0.52, 0), part(RB(0.108, 0.108, 0.03, 0.008), M.worn, 0, 0.52, -0.085), part(RB(0.108, 0.108, 0.03, 0.008), M.worn, 0, 0.52, 0.085), part(RB(0.102, 0.012, 0.1, 0.003), M.accent, 0, 0.52, 0));
  }, { kind: 'melee', muzzle: V(0, 0.52, 0), grip: V(0, 0.04, 0), fore: V(0, 0.2, 0), eye: V(0, 0, 0), at: {}, two: true }),
};
// where attachments go on the first two guns (their models live in view.js)
export const AT0 = { knock: { eye: V(0, 0.078, 0), at: { sight: V(0, 0.062, 0.0), muzzle: V(0, 0.035, -0.255) } }, roar: { eye: V(0, 0.062, 0), at: { sight: V(0, 0.04, 0.02), grip: V(0, -0.04, -0.25) } } };
// ---- attachments: small models with their own aiming height
const glassM = (hex, o) => { const m = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: o, depthWrite: false }); m.userData.glass = true; return m; };
export const MODS = {
  dot: (M) => { const g = new THREE.Group(); g.add(part(RB(0.034, 0.012, 0.05, 0.004), M.poly, 0, 0.006, 0), part(RB(0.006, 0.04, 0.03, 0.002), M.poly, -0.02, 0.03, -0.004), part(RB(0.006, 0.04, 0.03, 0.002), M.poly, 0.02, 0.03, -0.004), part(RB(0.046, 0.006, 0.03, 0.002), M.poly, 0, 0.05, -0.004)); mergeGroup(g); const l = part(new THREE.PlaneGeometry(0.036, 0.036), glassM(0x7fb0c8, 0.12), 0, 0.03, -0.01), d = part(new THREE.CircleGeometry(0.0017, 16), new THREE.MeshBasicMaterial({ color: 0xff2010, depthTest: false, fog: false, toneMapped: false, transparent: true }), 0, 0.031, -0.009); d.renderOrder = 5; g.add(l, d); g.userData.eye = 0.031; return g; },
  scope: (M) => { const g = new THREE.Group(); g.add(part(CY(0.016, 0.016, 0.17, 20), M.poly, 0, 0.04, -0.02, H), part(CY(0.024, 0.017, 0.05, 20), M.metal, 0, 0.04, -0.125, H), part(CY(0.018, 0.021, 0.04, 20), M.metal, 0, 0.04, 0.08, H), part(CY(0.009, 0.009, 0.02, 14), M.worn, 0, 0.062, -0.02), part(CY(0.009, 0.009, 0.02, 14), M.worn, 0.02, 0.04, -0.02, 0, 0, H)); for (const z of [-0.06, 0.03]) g.add(part(RB(0.022, 0.03, 0.014, 0.003), M.metal, 0, 0.014, z)); mergeGroup(g); g.add(part(new THREE.CircleGeometry(0.0205, 20), glassM(0x5a7fd0, 0.55), 0, 0.04, -0.1505, 0, Math.PI, 0), part(new THREE.CircleGeometry(0.018, 20), glassM(0x203050, 0.8), 0, 0.04, 0.1005)); g.userData.eye = 0.04; g.userData.scope = true; return g; },
  hush: (M) => { const g = new THREE.Group(); g.add(part(CY(0.0215, 0.0215, 0.17, 20), M.poly, 0, 0, -0.085, H)); rows(g, 4, (i) => part(CY(0.0225, 0.0225, 0.006, 20), M.metal, 0, 0, -0.03 - i * 0.036, H)); g.add(part(CY(0.008, 0.008, 0.004, 14), M.metal, 0, 0, -0.171, H)); mergeGroup(g); g.userData.len = 0.17; return g; },
  brake: (M) => { const g = new THREE.Group(); g.add(part(CY(0.019, 0.019, 0.06, 16), M.worn, 0, 0, -0.03, H)); rows(g, 3, (i) => part(RB(0.044, 0.01, 0.007, 0.002), M.metal, 0, 0, -0.015 - i * 0.015)); mergeGroup(g); g.userData.len = 0.06; return g; },
  grip: (M) => { const g = new THREE.Group(); g.add(part(RB(0.03, 0.012, 0.05, 0.004), M.metal, 0, -0.004, 0), part(CY(0.014, 0.017, 0.075, 14), M.poly, 0, -0.045, 0, 0.08)); mergeGroup(g); return g; },
  // these three show in the store; on the gun they change the magazine itself
  bigmag: (M) => { const g = new THREE.Group(); g.add(part(RB(0.035, 0.18, 0.06, 0.008), M.worn, 0, 0, 0, 0.1), part(RB(0.04, 0.02, 0.066, 0.005), M.poly, 0, -0.092, 0.009, 0.1)); rows(g, 4, (i) => part(RB(0.037, 0.006, 0.062, 0.002), M.metal, 0, 0.05 - i * 0.03, -0.005 + i * 0.003, 0.1)); return mergeGroup(g); },
  quickmag: (M) => { const g = new THREE.Group(); g.add(part(RB(0.035, 0.11, 0.06, 0.008), M.worn, 0, 0.01, 0), part(new THREE.TorusGeometry(0.026, 0.007, 8, 18), M.leather, 0, -0.065, 0, 0, H, 0), part(RB(0.04, 0.02, 0.066, 0.005), M.shell, 0, -0.04, 0)); return mergeGroup(g); },
  fireload: (M) => load(M, M.accent), steelload: (M) => load(M, M.metal),
};
function load(M, tip) { const g = new THREE.Group(); g.add(part(RB(0.13, 0.05, 0.07, 0.006), M.poly, 0, -0.03, 0)); for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) g.add(part(CY(0.011, 0.011, 0.07, 14), M.brass, -0.045 + i * 0.03, 0.02, -0.016 + k * 0.032), part(CY(0.002, 0.0105, 0.03, 14), tip, -0.045 + i * 0.03, 0.07, -0.016 + k * 0.032)); return mergeGroup(g); }
// bolt a gun's attachments on; returns what aiming needs to know
export function dress(M, G, id, m = {}) {
  for (const o of G.worn || []) G.gun.remove(o); G.worn = []; const A = G.at || AT0[id]?.at || {}, e = G.eye0 ||= (G.eye || AT0[id]?.eye || V(0, 0.07, 0)).clone(); G.eye = e.clone(); G.scope = false; G.mz0 ||= G.muzzle.clone(); G.muzzle = G.mz0.clone(); if (G.mag) G.mag.scale.y = m.mag === 'bigmag' ? 1.45 : 1;
  for (const [s, k] of Object.entries(m)) { const at = A[s]; if (!at || !MODS[k]) continue; const o = MODS[k](M); o.userData.keep = true; o.position.copy(at); G.gun.add(o); G.worn.push(o); if (s === 'sight') { G.eye.y = at.y + o.userData.eye; G.eye.z = at.z; G.scope = !!o.userData.scope; } if (s === 'muzzle') G.muzzle.z = at.z - o.userData.len; }
  return G;
}
// models for the store only
export const WEARABLE = {
  vest: (M) => { const g = new THREE.Group(); for (const z of [-0.07, 0.07]) g.add(part(RB(0.34, 0.36, 0.05, 0.022), M.sleeve, 0, 0, z)); for (const s of [-1, 1]) g.add(part(RB(0.07, 0.05, 0.19, 0.02), M.sleeve, s * 0.12, 0.2, 0), part(RB(0.04, 0.2, 0.15, 0.015), M.leather, s * 0.175, -0.06, 0)); g.add(part(RB(0.25, 0.2, 0.03, 0.012), M.poly, 0, 0.05, 0.105)); rows(g, 3, (i) => part(RB(0.085, 0.09, 0.04, 0.012), M.leather, -0.1 + i * 0.1, -0.12, 0.11)); g.add(part(RB(0.05, 0.012, 0.006, 0.002), M.accent, 0.07, 0.11, 0.124)); return mergeGroup(g); },
  pack: (M) => { const g = new THREE.Group(); g.add(part(RB(0.32, 0.4, 0.18, 0.05), M.sleeve, 0, 0, 0), part(RB(0.33, 0.12, 0.2, 0.04), M.leather, 0, 0.17, 0.005), part(RB(0.24, 0.18, 0.07, 0.025), M.sleeve, 0, -0.08, 0.11), part(CY(0.05, 0.05, 0.34, 18), M.poly, 0, 0.27, 0, 0, 0, H)); for (const s of [-1, 1]) g.add(part(RB(0.025, 0.3, 0.012, 0.004), M.leather, s * 0.09, 0.03, 0.105), part(RB(0.035, 0.03, 0.014, 0.004), M.brass, s * 0.09, 0.09, 0.112), part(RB(0.07, 0.16, 0.12, 0.025), M.sleeve, s * 0.18, -0.09, 0)); return mergeGroup(g); },
};
