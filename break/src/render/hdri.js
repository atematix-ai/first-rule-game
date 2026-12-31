// Upgrade 5: a real HDRI lights each district (switch 'hdri'). One photographed sky per sky preset, picked to
// fit the place and time of day (all CC0, Poly Haven; see CREDITS.txt). The HDRI becomes the scene's
// environment, so it lights every PBR material and every reflection; the drawn sky dome stays as the backdrop.
//
// Lining up the main light: on load the HDRI is scanned for its brightest spot (the sun, the moon glow, the
// brightest ceiling lamp). The light above a clip level inside that spot is cut out of the HDRI and handed to
// the district's directional light instead, so the energy is not counted twice and the light casts shadows:
// same direction, same colour, same strength (in the same units as the rest of the HDRI). The HDRI is turned
// round the vertical so its spot sits at the azimuth of the sun or moon the district already draws, and the
// drawn disc moves to the spot's elevation, so dome, light and HDRI agree. One scale per district keeps the
// overall exposure where it was (the brightness of level ground under sky + sun), so only the light's
// character changes: its colour, softness and the sun-to-sky balance of a real place.
import * as THREE from 'three/webgpu';
import { FAST } from './fast.js';
// the sky picture arrives after the place is built and changes every material: whoever prepares a place waits for it
let LATE = null; export const skyReady = () => LATE;
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { defineUp, upOn } from './upgrades.js';
import { balance } from './real.js';

export const HDRI = {
  night_rain: { file: 'moonless_golf_1k.hdr', why: 'a dark moonless night, sodium lamps low on the horizon: wet ground reflects dark sky and warm glints' },
  opera_night: { file: 'st_fagans_interior_1k.hdr', why: 'a lit historic interior: warm walls, ceiling lamps' },
  port_day: { file: 'quarry_01_1k.hdr', why: 'clear afternoon sky over open flat ground, low strong sun' },
  dusty_day: { file: 'quarry_01_1k.hdr', why: 'a clear afternoon over dry open ground, the same dust-coloured bounce light' },
  tower_dusk: { file: 'venice_sunset_1k.hdr', why: 'a city at sunset, the sun on the horizon (the tower already sets it there)' },
  port_night: { file: 'moonless_golf_1k.hdr', why: 'a dark night with lamps low on the horizon, like quay lights' },
  tower_night: { file: 'moonless_golf_1k.hdr', why: 'the same night above the city' },
  core: { file: 'empty_warehouse_01_1k.hdr', why: 'an industrial hall lit by long tube lamps' },
};

let CUR = null; // the sky now on screen: { W, id, S, K, sun, hemi, sunU, sunColU, old }
defineUp('hdri', '5 · HDRI sky light', { desc: 'A real photographed sky lights and reflects on every material; the sun lines up with it', onChange: () => CUR && apply(CUR) });

const cache = {};
const lumOf = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// scan, cut the brightest spot out, return the texture and what the light needs
function analyse(tex) {
  const { width: W, height: H, data } = tex.image, n = W * H;
  const dPhi = (2 * Math.PI) / W, dTh = Math.PI / H;
  const sinT = new Float32Array(H); for (let y = 0; y < H; y++) sinT[y] = Math.sin((y + 0.5) * dTh);
  // average radiance (solid-angle weighted)
  let sum = 0, wsum = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; sum += lumOf(data[i], data[i + 1], data[i + 2]) * sinT[y]; wsum += sinT[y]; }
  const avg = sum / wsum;
  // brightest spot: the coarse cell (about 5.6 degrees) whose 3x3 neighbourhood holds the most light
  const GW = 64, GH = 32, cw = W / GW, ch = H / GH, grid = new Float32Array(GW * GH);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; grid[Math.floor(y / ch) * GW + Math.floor(x / cw)] += lumOf(data[i], data[i + 1], data[i + 2]) * sinT[y]; }
  let best = -1, bx = 0, by = 0;
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    let s = 0; for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const yy = gy + oy; if (yy < 0 || yy >= GH) continue; s += grid[yy * GW + ((gx + ox + GW) % GW)]; }
    if (s > best) { best = s; bx = gx; by = gy; }
  }
  // inside that spot (+-2 cells), everything above the clip level becomes the directional light
  const T = 8 * avg; let er = 0, eg = 0, eb = 0, cx = 0, cy = 0, cz = 0;
  const x0 = Math.floor((bx - 2) * cw), x1 = Math.ceil((bx + 3) * cw), y0 = Math.max(0, Math.floor((by - 2) * ch)), y1 = Math.min(H, Math.ceil((by + 3) * ch));
  for (let y = y0; y < y1; y++) for (let xx = x0; xx < x1; xx++) {
    const x = (xx + W) % W, i = (y * W + x) * 4, L = lumOf(data[i], data[i + 1], data[i + 2]);
    if (L <= T) continue;
    const k = 1 - T / L, dw = dPhi * dTh * sinT[y];
    const r = data[i] * k * dw, g = data[i + 1] * k * dw, b = data[i + 2] * k * dw, e = lumOf(r, g, b);
    er += r; eg += g; eb += b;
    const th = (y + 0.5) * dTh, ph = ((x + 0.5) / W - 0.5) * 2 * Math.PI;  // three's equirect: u = atan2(z, x) / 2pi + 0.5
    cx += Math.sin(th) * Math.cos(ph) * e; cy += Math.cos(th) * e; cz += Math.sin(th) * Math.sin(ph) * e;
    data[i] *= 1 - k; data[i + 1] *= 1 - k; data[i + 2] *= 1 - k;   // cut it out
  }
  const E = lumOf(er, eg, eb), dir = new THREE.Vector3(cx, cy, cz).normalize();
  // cosine-weighted sky radiance seen by level ground (what lights a floor), after the cut
  let up = 0;
  for (let y = 0; y < H / 2; y++) { const c = Math.cos((y + 0.5) * dTh); for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; up += lumOf(data[i], data[i + 1], data[i + 2]) * c * sinT[y] * dPhi * dTh; } }
  up /= Math.PI;
  // mean radiance over the whole sphere after the cut: what a surface facing any way sees on average
  let sm = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; sm += lumOf(data[i], data[i + 1], data[i + 2]) * sinT[y]; }
  const mean = sm / wsum;
  // half floats filter everywhere (float32 does not on every GPU)
  const half = new Uint16Array(n * 4);
  for (let i = 0; i < n * 4; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(data[i], 65000));
  const t = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = true; t.needsUpdate = true;
  return { tex: t, dir, col: E > 0 ? new THREE.Color(er / E, eg / E, eb / E) : new THREE.Color(1, 1, 1), E, up, mean, avg };
}

export function loadHdri(id) {
  const h = HDRI[id]; if (!h) return Promise.resolve(null);
  const file = new URLSearchParams(location.search).get('hdri_' + id) || h.file; h.used = file; // ?hdri_<sky>=<file> to try another
  return (cache[id] ||= new HDRLoader().setDataType(THREE.FloatType).loadAsync('assets/hdri/' + file).then(analyse).catch((e) => { console.warn('hdri', id, e); return null; }));
}

// called by the sky builder: remember the district's own light, then put the HDRI in when it is ready
export function hdriSky(c) {
  if (FAST.on) return; // the fast path lights from the preset's own colours
  const S = c.S, sun = c.sun;
  c.old = { env: S.environment, envI: S.environmentIntensity, rot: S.environmentRotation.y, col: sun.color.clone(), I: sun.intensity,
    hemi: c.hemi.intensity, sunDir: c.sunU.value.clone(), sunCol: c.sunColU.value.clone() };
  CUR = c;
  if (upOn('hdri') && HDRI[c.id]) LATE = loadHdri(c.id).then((h) => { if (CUR === c) apply(c); });
}

function apply(c) {
  const S = c.S, sun = c.sun, o = c.old, W = c.W, B = balance(c.id);
  if (!upOn('hdri') || !HDRI[c.id]) { // the district's own light
    S.environment = o.env; S.environmentIntensity = o.envI * B.env; S.environmentRotation.y = o.rot; c.info = null;
    if (S.background?.isDataTexture) { S.background = null; if (c.dome) c.dome.visible = true; }
    sun.color.copy(o.col); sun.intensity = o.I * B.sun; c.hemi.intensity = o.hemi * B.env; if (W) { W.hemiBase = o.hemi * B.env; W.sunOff = c.K.lightOff; }
    c.sunU.value.copy(o.sunDir); c.sunColU.value.copy(o.sunCol);
    return;
  }
  loadHdri(c.id).then((H) => {
    if (!H || CUR !== c || !upOn('hdri')) return;
    // turn the HDRI so its spot sits at the azimuth of the district's sun / moon
    const want = o.sunDir, azW = Math.atan2(want.z, want.x), azH = Math.atan2(H.dir.z, H.dir.x);
    const a = azW - azH; // three samples the env at R^-1 * dir, so a texel shows up at R * dir: R = RotY(-a) moves azH to azW
    const rot = new THREE.Euler(0, -a, 0); S.environmentRotation.copy(rot);
    const d = H.dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -a).normalize(); // where the spot ends up in the world
    // one scale keeps the exposure: the light a surface gets on average, whichever way it faces (sky, ambient
    // and sun together), stays what it was with the district's own light
    const od = new THREE.Vector3(...c.K.lightOff).normalize(), facing = (v) => (Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z)) / 6;
    const hc = c.hemi.color, hg = c.hemi.groundColor;
    const hemiM = lumOf((hc.r + hg.r) / 2, (hc.g + hg.g) / 2, (hc.b + hg.b) / 2) * o.hemi / Math.PI;
    const E0 = c.K.env[0], E1 = c.K.env[1], E2 = c.K.env[2];
    const envM = o.envI * lumOf(0.45 * E0[0] + 0.45 * E1[0] + 0.12 * E2[0], 0.45 * E0[1] + 0.45 * E1[1] + 0.12 * E2[1], 0.45 * E0[2] + 0.45 * E1[2] + 0.12 * E2[2]);
    const G_old = hemiM + envM + lumOf(o.col.r, o.col.g, o.col.b) * o.I * facing(od) / Math.PI;
    const G_new1 = H.mean + H.E * facing(d) / Math.PI;
    const k = G_old / Math.max(1e-4, G_new1) * (c.K.hdriExp ?? 1);
    S.environment = H.tex; S.environmentIntensity = k * B.env;
    sun.color.copy(H.col); sun.intensity = k * H.E * B.sun;
    c.hemi.intensity = 0; if (W) { W.hemiBase = 0; W.sunOff = [d.x * 50, d.y * 50, d.z * 50]; }
    c.sunU.value.copy(d); const L0 = lumOf(o.sunCol.r, o.sunCol.g, o.sunCol.b); c.sunColU.value.copy(H.col).multiplyScalar(L0);
    c.info = { dir: d.toArray().map((v) => +v.toFixed(4)), file: HDRI[c.id].used, k: +k.toFixed(3), sunI: +(k * H.E).toFixed(3), elev: +(Math.asin(d.y) * 57.3).toFixed(1), col: H.col.toArray().map((v) => +v.toFixed(3)), E: +H.E.toFixed(2), up: +H.up.toFixed(3) };
    if (new URLSearchParams(location.search).has('hdribg')) { S.background = H.tex; S.backgroundRotation.copy(rot); S.backgroundIntensity = k; if (c.dome) c.dome.visible = false; }
  });
}
export const reapplySky = () => CUR && apply(CUR);
export const hdriInfo = () => CUR?.info || null;
