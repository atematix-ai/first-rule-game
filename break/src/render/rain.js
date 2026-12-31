// Upgrade 51 (switch 'rainlens'): rain worked out entirely by the graphics card, and drops on the lens.
//  - drops fall through the street, not with the camera: each has its own place in a box that wraps round you, its own speed
//    and length, leans with a gusting wind, and shines where a street lamp stands behind or beside it;
//  - each splash is a ring on whatever surface is there (roof, awning, pavement: the picture-from-above of upgrade 35) with a
//    small crown over it. These replace the splashes the processor used to throw one by one;
//  - water gathers on the lens while you stand in the open, faster when you look up: beads that swell and dry, a few that run
//    down and leave a trail. They bend the picture behind them. Drawn into one small texture, read once per pixel, and only in
//    places where it rains; they keep to the edges, away from the crosshair.
// The street of the headquarters gets a light drizzle of its own (seen and heard only; no rule depends on it).
import * as THREE from 'three/webgpu';
import { Fn, abs, atan, clamp, dot, exp, float, floor, fract, hash, instanceIndex, length, max, mix, normalize, oneMinus, positionLocal, select, sin, smoothstep, sqrt, step, texture, time, uniform, uv, varying, vec2, vec3, vec4, cameraPosition, screenUV } from 'three/tsl';
import { defineUp, upOn } from './upgrades.js';
let W = null, G = null;
export const U_RAIN = defineUp('rainlens', '51 · مطر وقطرات على العدسة', { desc: 'مطر يلمع حول المصابيح ويميل مع الريح، ورذاذ حيث يقع، وقطرات ماء على العدسة', onChange: () => { if (W) rainSwitch(); } });
export const DRIZZLE = { base: 0.4 };
const LP = Array.from({ length: 4 }, () => uniform(new THREE.Vector4(0, -999, 0, 0))), LC = Array.from({ length: 4 }, () => uniform(new THREE.Vector3())), CAM = uniform(new THREE.Vector3()), PX = uniform(0.002), _z = new THREE.Vector2();
const wrap = (h, c, w) => h.mul(w).sub(c).div(w).fract().sub(0.5).mul(w); // a fixed place in the world, seen from a box that follows you

export function newRain(world, sky, share) {
  const q = world.g.q, low = q.post === 'min', n = Math.round((low ? 1900 : q.post === 'high' ? 7000 : 4200) * share), i = instanceIndex.toFloat(), h1 = hash(i), h2 = hash(i.add(9173)), h3 = hash(i.add(20011)), h4 = hash(i.add(31013));
  const R = 34, H = 20, near = h4.mul(h4), v = hash(i.add(41017)).mul(5).add(13), gust = sin(time.mul(0.37)).mul(sin(time.mul(0.91)).mul(0.5).add(0.5)).mul(0.09).add(0.11), y = wrap(h3.sub(time.mul(v).div(H)), CAM.y, H).add(H * 0.12);
  const x = wrap(h1.add(y.add(CAM.y).mul(gust).div(R)), CAM.x, R), z = wrap(h2, CAM.z, R), at = vec3(x, y, z), wp = at.add(CAM), S = sky(wp), d = length(vec2(x, z));
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
  const side = normalize(vec3(z.negate(), 0, x).add(vec3(0.001, 0, 0))), long = v.mul(0.05).add(0.1), real = near.mul(0.005).add(0.009), wide = max(d.mul(PX).mul(1.15), real); // never thinner than a pixel (it would break into dots): fainter instead
  m.positionNode = at.add(side.mul(positionLocal.x.mul(wide)).add(vec3(gust, 1, 0).mul(positionLocal.y.mul(long))).mul(S.mul(step(1.1, d))));
  let L = vec3(0); for (let k = 0; k < 4; k++) { const o = LP[k].xyz.sub(wp), d2 = dot(o, o); L = L.add(LC[k].div(d2.mul(0.7).add(1)).mul(clamp(oneMinus(d2.mul(LP[k].w)), 0, 1))); }
  const light = varying(vec3(0.17, 0.195, 0.26).add(L.mul(0.2)).mul(oneMinus(smoothstep(R * 0.3, R * 0.5, d))).mul(real.div(wide).pow(0.45)));
  m.colorNode = light.mul(oneMinus(abs(uv().x.sub(0.5)).mul(2))).mul(uv().y.mul(oneMinus(uv().y)).mul(3)).mul(3);
  const g = new THREE.Group(), rain = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, n); rain.frustumCulled = false; rain.renderOrder = 5; g.add(rain);
  if (sky.top) { // splashes: even = the ring, odd = its crown
    const N = Math.round((low ? 260 : 900) * share) * 2, a = floor(i.div(2)), odd = i.div(2).fract().greaterThan(0.25), k0 = hash(a.add(511)), T = time.mul(k0.mul(0.8).add(1.9)).add(k0.mul(37)), cyc = floor(T), t = fract(T), id = a.add(cyc.mod(997).mul(211));
    const r = 22, sx = wrap(hash(id), CAM.x, r), sz = wrap(hash(id.add(7001)), CAM.z, r), wx = sx.add(CAM.x), wz = sz.add(CAM.z), top = sky.top(vec2(wx, wz)), sy = top.sub(CAM.y).add(0.025), dd = length(vec2(sx, sz)), ok = step(sy, 6).mul(step(-14, sy)), sd = normalize(vec3(sz.negate(), 0, sx).add(vec3(0.001, 0, 0)));
    const ring = vec3(positionLocal.x, 0, positionLocal.y).mul(t.mul(0.22).add(0.04)), crown = sd.mul(positionLocal.x.mul(0.13)).add(vec3(0, positionLocal.y.add(0.5).mul(0.15).mul(sin(t.mul(3.1).min(3.1))), 0));
    const s = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }); s.positionNode = vec3(sx, sy, sz).add(select(odd, crown, ring).mul(ok));
    let Q = vec3(0); for (let k = 0; k < 4; k++) { const o = LP[k].xyz.sub(vec3(wx, top, wz)), d2 = dot(o, o); Q = Q.add(LC[k].div(d2.mul(0.7).add(1)).mul(clamp(oneMinus(d2.mul(LP[k].w)), 0, 1))); }
    const lit = varying(vec3(0.05, 0.06, 0.08).add(Q.mul(0.14)).mul(oneMinus(t)).mul(oneMinus(smoothstep(r * 0.32, r * 0.5, dd)))), kind = varying(select(odd, float(1), float(0))), p = uv().sub(0.5).mul(2), rr = length(p);
    s.colorNode = lit.mul(mix(smoothstep(0.62, 0.85, rr).mul(smoothstep(1, 0.88, rr)), smoothstep(0.35, 0, abs(abs(p.x).sub(uv().y.mul(0.6).add(0.15)))).mul(oneMinus(uv().y)).mul(1.2), kind)).mul(2.4);
    const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), s, N); o.frustumCulled = false; o.renderOrder = 4; g.add(o);
  }
  return g;
}
// which rain is on show; main.js hides both under a roof
export function rainStart(world) { W = world; G = world.g; amount = 0; }
export function rainSwitch() { if (!W?.rainOld && !W?.rainNew) return; const on = upOn('rainlens'); if (W.rainNew) W.rainNew.visible = on; if (W.rainOld) W.rainOld.visible = !on; setLens(W.g, !!W.rainNew && on); }
export const rainReset = (gfx) => { W = null; setLens(gfx, false); };
function setLens(gfx, on) { if (!!gfx.lensOn === on) return; gfx.lensOn = on; gfx.buildPost(); }
export const rainLamps = (lamps) => { for (let i = 0; i < 4; i++) { const l = lamps[i]; if (!l) { LC[i].value.set(0, 0, 0); continue; } LP[i].value.set(l[0], l[1], l[2], 1 / 400); LC[i].value.set(...(l[4] || [1, 0.8, 0.5])).multiplyScalar(Math.min(l[3], 14) / 3); } };

// ---- the lens ----
const RT = new THREE.RenderTarget(480, 270, { depthBuffer: false, type: THREE.UnsignedByteType }); RT.texture.generateMipmaps = false;
const AMT = uniform(0), ASP = uniform(16 / 9), SCN = new THREE.Scene(), OC = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), CLEAR = new THREE.Color(0.5, 0.5, 0); let amount = 0, lastT = 0, mesh = null;
function build() {
  const N = 74, RUN = 14, i = instanceIndex.toFloat(), run = step(i, RUN - 0.5), h = hash(i.add(77)), T = time.div(mix(h.mul(9).add(7), h.mul(4).add(5), run)).add(h.mul(53)), cyc = floor(T).mod(991), t = fract(T), id = i.add(cyc.mul(131)), a = hash(id), b = hash(id.add(3001)), c = hash(id.add(6007)), e = hash(id.add(9001));
  const px = a.mul(2).sub(1), edge = px.sign().mul(abs(px).pow(0.62)), py = b.mul(2).sub(1), size = mix(c.mul(c).mul(0.06).add(0.018), c.mul(0.024).add(0.034), run), swell = smoothstep(0, 0.04, t).mul(oneMinus(smoothstep(0.75, 1, t).mul(oneMinus(run)))), there = step(e, AMT);
  const stick = t.mul(5).add(sin(t.mul(23)).mul(0.13)), slide = smoothstep(0.1, 1, stick.div(5)).mul(2.6), x = edge.add(sin(slide.mul(9).add(h.mul(6))).mul(0.012).mul(run)), y = mix(py, b.mul(0.8).add(0.35).sub(slide), run);
  const s = size.mul(swell).mul(there), tall = mix(float(1), float(7), run); // a runner's quad reaches up over its trail
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false }); m.vertexNode = vec4(x.add(positionLocal.x.mul(2).mul(s).div(ASP)), y.add(positionLocal.y.add(0.5).mul(2).mul(tall).sub(1).mul(s)), 0, 1);
  const R = varying(run), sd = varying(id), u = uv().x.mul(2).sub(1), w = uv().y.mul(2).mul(mix(float(1), float(7), R)).sub(1);
  const frag = Fn(() => {
    const p = vec2(u, w), ang = atan(p.y, p.x), wob = sin(ang.mul(2).add(sd)).mul(0.1).add(sin(ang.mul(3).add(sd.mul(1.7))).mul(0.07)), r = length(p).div(oneMinus(wob).mul(0.86)), bead = smoothstep(1, 0.86, r);
    const thin = oneMinus(w.div(13)).mul(0.42), tr = smoothstep(thin, thin.mul(0.5), abs(u.add(sin(w.mul(1.1).add(sd)).mul(0.12)))).mul(step(0, w)).mul(smoothstep(12.5, 5, w)).mul(R).mul(0.55); // the trail, thinning upward
    const nrm = p.mul(r.mul(r).mul(0.75).add(0.25)), n = mix(vec2(u.mul(1.4), 0), nrm, bead), k = max(bead, tr); return vec4(clamp(n, -1, 1).mul(0.5).add(0.5), 1, k);
  })();
  m.colorNode = frag.xyz; m.opacityNode = frag.w; mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, N); mesh.frustumCulled = false; SCN.add(mesh);
}
const _d = new THREE.Vector3(), _k = new THREE.Color();
export function lensFrame(gfx) { // before the frame
  CAM.value.copy(gfx.cam.position); PX.value = 2 * Math.tan(gfx.cam.fov * Math.PI / 360) / Math.max(1, gfx.r.getDrawingBufferSize(_z).y); if (!gfx.lensOn) return; if (!mesh) build();
  const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; gfx.cam.getWorldDirection(_d); const out = W?.rain?.visible, want = out ? Math.min(1, 0.6 + Math.max(0, _d.y) * 1.2) : 0; amount = gfx.still ? want : amount + (want - amount) * Math.min(1, dt * (want > amount ? 0.45 : 0.3)); AMT.value = amount < 0.01 ? 0 : amount; ASP.value = gfx.cam.aspect;
  const r = gfx.r, prev = r.getRenderTarget(), al = r.getClearAlpha(); r.getClearColor(_k); const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.setClearColor(CLEAR, 1); r.setRenderTarget(RT); r.render(SCN, OC); r.setRenderTarget(prev); r.setClearColor(_k, al); r.toneMapping = tm;
}
// where to look for the picture behind the water, and how much light the drop's edge keeps
export function lensAt(u = screenUV) { const L = texture(RT.texture, u), n = L.xy.mul(2).sub(1), k = L.z; return { uv: clamp(u.sub(vec2(n.x, n.y.negate()).mul(k).mul(vec2(0.085, 0.14))), 0.002, 0.998), k, shade: mix(float(1), oneMinus(dot(n, n).mul(0.26)).add(n.y.mul(0.2)).add(smoothstep(0.4, 0.1, length(n.sub(vec2(-0.42, 0.5)))).mul(0.9)), k) }; }
