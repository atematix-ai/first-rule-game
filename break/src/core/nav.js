// 2.5D navigation: a grid of walkable layers built from the world boxes, and A* over it.
// Each cell can hold up to 3 floor layers (street, balcony, roof). Agents step <= stepUp,
// jump <= jumpUp, drop <= dropDown.
const CELL = 0.5, LAYERS = 3, HEAD = 1.7, AGENT_R = 0.38;

export class Nav {
  constructor(world, bounds, strict = false) {
    this.w = world; this.c = CELL;
    this.maxIter = 6000; this.eps = 0; // costs are kept as 32-bit floats: with no slack, rounding makes long searches visit cells again and again and give up. The old levels keep 0 (their fights are tuned with it); the big open quarter sets it
    this.x0 = Math.floor(bounds.min[0]) - 1; this.z0 = Math.floor(bounds.min[2]) - 1;
    this.nx = Math.ceil((bounds.max[0] - this.x0) / CELL) + 2; this.nz = Math.ceil((bounds.max[2] - this.z0) / CELL) + 2;
    this.h = new Float32Array(this.nx * this.nz * LAYERS).fill(NaN);
    // underside of whatever hangs over each floor; with 'strict' (houses with real storeys) nobody drops or jumps through a slab. Off in the old levels
    this.over = new Float32Array(this.nx * this.nz * LAYERS).fill(1e9); this.strict = strict;
    this.build();
  }
  idx(i, j, l) { return (j * this.nx + i) * LAYERS + l; }
  cellOf(x, z) { return [Math.floor((x - this.x0) / CELL), Math.floor((z - this.z0) / CELL)]; }
  center(i, j) { return [this.x0 + (i + 0.5) * CELL, this.z0 + (j + 0.5) * CELL]; }
  build(i0 = 0, j0 = 0, i1 = this.nx - 1, j1 = this.nz - 1) {
    const W = this.w, q = [];
    for (let j = Math.max(0, j0); j <= Math.min(this.nz - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(this.nx - 1, i1); i++) {
      for (let l = 0; l < LAYERS; l++) this.h[this.idx(i, j, l)] = NaN;
      const [x, z] = this.center(i, j);
      W.query(x - 0.6, z - 0.6, x + 0.6, z + 0.6, q);
      const tops = [];
      for (const b of q) {
        if (!b.solid || b.nav === 0 || b.ceil) continue;
        const [lx, lz] = World_loc(b, x, z);
        if (Math.abs(lx) > b.hx || Math.abs(lz) > b.hz) continue;
        tops.push(b.ramp ? topAtRamp(b, lz) : b.maxy);
      }
      tops.sort((a, b) => a - b);
      let l = 0;
      for (let k = 0; k < tops.length && l < LAYERS; k++) {
        const y = tops[k]; if (k + 1 < tops.length && tops[k + 1] - y < 0.05) continue;
        if (!this.clear(x, z, y, q)) continue; if (this.strict && tops[k + 1] !== undefined && this.under(x, z, y, q)) continue;
        let ov = 1e9; for (const b of q) if (b.solid && !b.ramp && b.miny > y + 1 && b.miny < ov) { const [lx, lz] = World_loc(b, x, z); if (Math.abs(lx) <= b.hx && Math.abs(lz) <= b.hz) ov = b.miny; }
        this.over[this.idx(i, j, l)] = ov; this.h[this.idx(i, j, l++)] = y;
      }
    }
  }
  // rebuild the cells under a world rectangle (after a floor falls or a gate opens)
  rebuildRect(minx, minz, maxx, maxz) { const [i0, j0] = this.cellOf(minx - 1, minz - 1), [i1, j1] = this.cellOf(maxx + 1, maxz + 1); this.build(i0, j0, i1, j1); }
  // the floor inside a stair: a ramp is solid all the way down
  under(x, z, y, q) { for (const b of q) if (b.solid && b.ramp && b.miny < y + HEAD) { const [lx, lz] = World_loc(b, x, z); if (Math.abs(lx) <= b.hx && Math.abs(lz) <= b.hz && topAtRamp(b, lz) > y + 0.35) return true; } return false; }
  clear(x, z, y, q) {
    for (const b of q) {
      if (!b.solid || b.ramp) continue;
      if (b.miny >= y + HEAD || b.maxy <= y + 0.35) continue;
      // circle vs rect
      const [lx, lz] = World_loc(b, x, z);
      const cx = Math.max(-b.hx, Math.min(b.hx, lx)), cz = Math.max(-b.hz, Math.min(b.hz, lz));
      if ((lx - cx) ** 2 + (lz - cz) ** 2 < AGENT_R * AGENT_R) return false;
    }
    return true;
  }
  // nearest layer index at a cell for a given height
  layerAt(i, j, y, tol = 1.2) {
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1;
    let best = -1, bd = tol;
    for (let l = 0; l < LAYERS; l++) { const h = this.h[this.idx(i, j, l)]; if (Number.isNaN(h)) continue; const d = Math.abs(h - y); if (d <= bd) { bd = d; best = l; } }
    return best;
  }
  // nearest walkable node to (x,y,z) searching outward a few cells
  snap(x, y, z, rad = 6) {
    const [ci, cj] = this.cellOf(x, z);
    for (let r = 0; r <= rad; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const l = this.layerAt(ci + di, cj + dj, y, 1.5); if (l >= 0) return [ci + di, cj + dj, l];
    }
    return null;
  }
  height(n) { return this.h[this.idx(n[0], n[1], n[2])]; }
  // A* from world pos to world pos. Returns array of [x,y,z] waypoints or null.
  path(from, to, o = {}) {
    const stepUp = o.jumpUp ?? 0.55, dropDown = o.dropDown ?? 4, maxIter = o.maxIter ?? this.maxIter;
    const s = this.snap(from[0], from[1], from[2]), g = this.snap(to[0], to[1], to[2], 10);
    if (!s || !g) return null;
    const N = this.nx * this.nz * LAYERS;
    if (!this.gs || this.gs.length !== N) { this.gs = new Float32Array(N); this.came = new Int32Array(N); this.seen = new Uint32Array(N); this.gen = 0; }
    const gen = ++this.gen, gs = this.gs, came = this.came, seen = this.seen;
    const key = (n) => this.idx(n[0], n[1], n[2]), gk = key(g);
    const heap = new Heap();
    const hfn = (i, j) => Math.hypot(i - g[0], j - g[1]);
    const sk = key(s); gs[sk] = 0; came[sk] = -1; seen[sk] = gen; heap.push(sk, hfn(s[0], s[1]));
    let it = 0, found = false;
    while (heap.size && it++ < maxIter) {
      const k = heap.pop(); if (k === gk) { found = true; break; }
      const l = k % LAYERS, cell = (k - l) / LAYERS, i = cell % this.nx, j = (cell - i) / this.nx, y = this.h[k];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= this.nx || nj >= this.nz) continue;
        for (let nl = 0; nl < LAYERS; nl++) {
          const nk = this.idx(ni, nj, nl), ny = this.h[nk]; if (Number.isNaN(ny)) continue;
          const dy = ny - y; if (dy > stepUp || -dy > dropDown) continue; if (this.strict && (dy < -1 ? this.over[nk] < y + 1 : dy > 1 && this.over[k] < ny + 1)) continue;
          if (di && dj) { // no corner cutting
            if (this.layerAt(i + di, j, y, 0.6) < 0 || this.layerAt(i, j + dj, y, 0.6) < 0) continue;
          }
          const c = gs[k] + (di && dj ? 1.414 : 1) + (dy > 0.6 ? 2 : 0) + (-dy > 1 ? 1.5 : 0);
          if (seen[nk] === gen && gs[nk] <= c + this.eps) continue;
          seen[nk] = gen; gs[nk] = c; came[nk] = k; heap.push(nk, c + hfn(ni, nj));
        }
      }
    }
    if (!found) return null;
    const pts = []; let k = gk;
    while (k !== -1) { const l = k % LAYERS, cell = (k - l) / LAYERS, i = cell % this.nx, j = (cell - i) / this.nx; const [x, z] = this.center(i, j); pts.push([x, this.h[k], z]); k = came[k]; if (pts.length > 2000) break; }
    pts.reverse();
    return simplify(pts);
  }
  // random walkable point near p within r (for flanking / wandering)
  randomNear(p, r, rng, tries = 12) {
    for (let t = 0; t < tries; t++) {
      const a = rng.next() * Math.PI * 2, d = r * Math.sqrt(rng.next());
      const n = this.snap(p[0] + Math.cos(a) * d, p[1], p[2] + Math.sin(a) * d, 2); if (n) { const [x, z] = this.center(n[0], n[1]); return [x, this.height(n), z]; }
    }
    return null;
  }
}
function simplify(pts) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1], b = pts[i], c = pts[i + 1];
    const d1x = b[0] - a[0], d1z = b[2] - a[2], d2x = c[0] - b[0], d2z = c[2] - b[2];
    if (Math.abs(d1x * d2z - d1z * d2x) > 1e-4 || Math.abs(b[1] - a[1]) > 0.1 || Math.abs(c[1] - b[1]) > 0.1) out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function World_loc(b, x, z) { const dx = x - b.x, dz = z - b.z; return [dx * b.c - dz * b.s, dx * b.s + dz * b.c]; }
function topAtRamp(b, lz) { const t = Math.min(1, Math.max(0, (lz + b.hz) / (2 * b.hz))); return b.miny + t * 2 * b.hy; }
class Heap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(k, p) { const K = this.k, P = this.p; K.push(k); P.push(p); let i = K.length - 1; while (i > 0) { const pa = (i - 1) >> 1; if (P[pa] <= p) break; K[i] = K[pa]; P[i] = P[pa]; i = pa; } K[i] = k; P[i] = p; }
  pop() { const K = this.k, P = this.p, top = K[0], lk = K.pop(), lp = P.pop(); if (K.length) { let i = 0; const n = K.length; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && P[c + 1] < P[c]) c++; if (P[c] >= lp) break; K[i] = K[c]; P[i] = P[c]; i = c; } K[i] = lk; P[i] = lp; } return top; }
}
