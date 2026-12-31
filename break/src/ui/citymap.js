// The city drawn as a map: the cinema in the middle, the places to search tonight, and the five districts of the story.
// Which places are open comes from core/daynight.js; this file only draws and reports what was picked.
import { placeOpen } from '../core/daynight.js';
import { Rng } from '../core/rng.js';
import * as SAVE from './save.js';
const NS = 'http://www.w3.org/2000/svg', sv = (t, a = {}, x) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (x != null) e.textContent = x; return e; };
const W = 150, H = 100, X = (x) => x * W / 100, HQ = [50, 50];
// roads, the river mouth and city blocks: drawn once from a fixed seed, so the map never changes
function ground(g, C) {
  g.append(sv('rect', { width: W, height: H, fill: '#0d1216' }), sv('path', { d: `M${W} 40 C 141 44 137 52 139 62 C 141 74 128 80 118 86 C 112 90 108 96 106 ${H} L ${W} ${H} Z`, fill: '#10242e' }), sv('path', { d: `M139 62 C 141 74 128 80 118 86 C 112 90 108 96 106 ${H}`, fill: 'none', stroke: '#2b5566', 'stroke-width': 0.5 }));
  const r = new Rng('citymap'), pts = [...C.places.map((p) => p.at), ...C.districts.map((d) => d.at), HQ], sea = (x, y) => x > 104 && y > 38 && (x - 104) * 0.62 + (y - 38) > 44, B = sv('g', { fill: '#1a2227' });
  for (let x = 2; x < W - 3; x += 5.4) for (let y = 2; y < H - 4; y += 4.6) { const w = r.range(2.4, 4.5), h = r.range(2, 3.7); if (sea(x + w, y + h) || r.chance(0.1) || pts.some(([a, b]) => Math.hypot(X(a) - x - w / 2, b - y - h / 2) < 4.6)) continue; B.append(sv('rect', { x: x.toFixed(1), y: y.toFixed(1), width: w.toFixed(1), height: h.toFixed(1), opacity: r.range(0.5, 1).toFixed(2) })); }
  g.append(B); const at = (id) => C.places.find((p) => p.id === id).at, road = (a, b) => g.append(sv('path', { d: `M${X(a[0])} ${a[1]} Q ${X(a[0])} ${b[1]} ${X(b[0])} ${b[1]}`, fill: 'none', stroke: '#4a565c', 'stroke-width': 0.9, 'stroke-linecap': 'round' }));
  road(HQ, at('quarter')); for (const p of C.places) for (const l of p.links) road(p.at, at(l)); for (const d of C.districts) { const n = [...C.places].sort((a, b) => Math.hypot(a.at[0] - d.at[0], a.at[1] - d.at[1]) - Math.hypot(b.at[0] - d.at[0], b.at[1] - d.at[1]))[0]; road(n.at, d.at); }
}
export class CityMap {
  constructor(D, o) { this.D = D; this.o = o; this.el = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'citymap', role: 'group', 'aria-label': 'خريطة المدينة' }); const g = sv('g'); ground(g, D.city); this.pins = sv('g'); this.el.append(g, this.pins); }
  // sel = the picked place; night = false shows the map without anything to pick but the districts
  draw({ day, sel, night, held = {}, raid }) {
    const C = this.D.city, s = SAVE.load(), G = this.pins; G.textContent = '';
    const pin = (at, cls, label, sub, on) => { const g = sv('g', { class: 'pin ' + cls, transform: `translate(${X(at[0])} ${at[1]})` }); g.append(sv('circle', { r: 5.5, class: 'phit' }), cls.startsWith('dist') ? sv('path', { d: 'M0 -2.6 L2.6 0 L0 2.6 L-2.6 0 Z' }) : sv('circle', { r: 2.3 }), sv('text', { y: 6.4 }, label)); if (sub) g.append(sv('text', { y: 9.3, class: 'psub' }, sub)); if (on) { g.setAttribute('tabindex', 0); g.setAttribute('role', 'button'); g.setAttribute('aria-label', label); g.onclick = on; g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on(); } }; } G.append(g); };
    pin(HQ, 'hq', '', null, null);
    for (const d of C.districts) { const open = s.open.includes(d.id), done = !!s.done[d.id]; pin(d.at, 'dist' + (done ? ' done' : open ? '' : ' shut'), open ? SAVE.DISTRICTS[d.id].name : 'مغلق', done ? 'كُسرت قاعدته' : open ? 'مهمة قصة' : null, open ? () => this.o.onDistrict(d.id) : null); }
    for (const p of C.places) { const open = placeOpen(p, day, s.done); pin(p.at, 'place' + (open ? '' : ' shut') + (held[p.id] >= day ? ' free' : '') + (raid ? ' raid' : '') + (p.id === sel && night ? ' sel' : ''), p.name, open ? (held[p.id] >= day ? 'محرَّر' : null) : `الليلة ${p.day}`, night ? () => this.o.onPick(p.id) : null); }
  }
}
