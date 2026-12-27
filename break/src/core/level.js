// Builds a level from data: each space runs its generator, which returns boxes (collision + look)
// and marks (spawns, cover, player start, exits, triggers). Generators live in core/gen/.
import { Rng } from './rng.js';
import { GENERATORS } from './gen/index.js';

export function buildLevel(world, levelData, seed) {
  const L = { spaces: [], marks: [], parts: [], groups: {}, data: levelData };
  for (const sp of levelData.spaces) {
    const gen = GENERATORS[sp.gen];
    if (!gen) throw new Error('no generator ' + sp.gen);
    const rng = new Rng(seed + ':' + sp.id);
    const out = { boxes: [], marks: [], parts: [], lights: [], props: [] };
    const api = makeApi(out, sp);
    gen(api, sp, rng);
    const space = { id: sp.id, def: sp, at: sp.at || [0, 0, 0], yaw: sp.yaw || 0, bounds: null, marks: out.marks, lights: out.lights, props: out.props, boxIds: [] };
    // transform local -> world (translation + yaw)
    const [ox, oy, oz] = space.at, c = Math.cos(space.yaw), s = Math.sin(space.yaw);
    const T = (x, z) => [ox + x * c + z * s, oz - x * s + z * c];
    let bmin = [1e9, 1e9, 1e9], bmax = [-1e9, -1e9, -1e9];
    for (const b of out.boxes) {
      const [wx, wz] = T(b.x, b.z);
      const wb = world.add({ ...b, x: wx, y: b.y + oy, z: wz, yaw: (b.yaw || 0) + space.yaw, space: sp.id });
      if (b.shootOnly) { wb.solid = false; wb.shootable = true; }
      if (b.off) { wb.dead = true; wb.solid = false; }
      if (b.grp) (L.groups[b.grp] ||= { boxes: [], decos: [] }).boxes.push(wb);
      space.boxIds.push(wb.id); L.parts.push(wb);
      bmin = [Math.min(bmin[0], wb.minx), Math.min(bmin[1], wb.miny), Math.min(bmin[2], wb.minz)];
      bmax = [Math.max(bmax[0], wb.maxx), Math.max(bmax[1], wb.maxy), Math.max(bmax[2], wb.maxz)];
    }
    for (const m of out.marks) { const [wx, wz] = T(m.p[0], m.p[2]); m.p = [wx, m.p[1] + oy, wz]; if (m.yaw != null) m.yaw += space.yaw; m.space = sp.id; if (m.r2) { const [ax, az] = T(m.r2[0], m.r2[2]); m.r2 = [ax, m.r2[1] + oy, az]; } L.marks.push(m); }
    for (const l of out.lights) { const [wx, wz] = T(l.p[0], l.p[2]); l.p = [wx, l.p[1] + oy, wz]; }
    for (const p of out.props) { const [wx, wz] = T(p.p[0], p.p[2]); p.p = [wx, p.p[1] + oy, wz]; p.yaw = (p.yaw || 0) + space.yaw; p.space = sp.id; }
    for (const p of out.parts) {
      const [wx, wz] = T(p.x, p.z), d = { ...p, x: wx, y: p.y + oy, z: wz, yaw: (p.yaw || 0) + space.yaw, visualOnly: true, space: sp.id };
      if (d.to) { const [tx, tz] = T(d.to[0], d.to[2]); d.to = [tx, d.to[1] + oy, tz]; }
      L.parts.push(d); if (d.grp) (L.groups[d.grp] ||= { boxes: [], decos: [] }).decos.push(d);
    }
    space.bounds = { min: bmin, max: bmax };
    L.spaces.push(space);
  }
  return L;
}

// Helper API handed to generators. All sizes in metres, local to the space origin.
function makeApi(out, sp) {
  const A = {
    // solid box by centre + size
    box(x, y, z, w, h, d, mat = 'concrete', o = {}) { const b = { x, y, z, hx: w / 2, hy: h / 2, hz: d / 2, mat, ...o }; out.boxes.push(b); return b; },
    // solid box by min corner (feet) + size, sitting on y
    block(x, y, z, w, h, d, mat, o) { return A.box(x, y + h / 2, z, w, h, d, mat, o); },
    ramp(x, y, z, w, h, d, yaw, mat = 'concrete', o = {}) { return A.box(x, y + h / 2, z, w, h, d, mat, { ramp: 1, yaw, ...o }); },
    // decoration that does not collide (signs, cables, frames). kind tells the renderer what to draw.
    deco(kind, x, y, z, o = {}) { const p = { kind, x, y, z, ...o }; out.parts.push(p); return p; },
    mark(t, x, y, z, o = {}) { const m = { t, p: [x, y, z], ...o }; out.marks.push(m); return m; },
    light(x, y, z, color, intensity, range, o = {}) { out.lights.push({ p: [x, y, z], color, intensity, range, ...o }); },
    prop(kind, x, y, z, o = {}) { const p = { kind, p: [x, y, z], ...o }; out.props.push(p); return p; },
    size: sp.size || {},
  };
  return A;
}
