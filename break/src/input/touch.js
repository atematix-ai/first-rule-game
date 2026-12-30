// Touch: a floating stick on the left half, look on the right half, round buttons on the right. It only fills
// input.t (read by Input.read) and turns input.yaw/pitch, so the game itself does not know about fingers.
// opts.playing() says when the pads are on screen; opts.act = { pause, bag, cam } are the small buttons on top.
const BTN = [ // id, sign, place (from the right / bottom edge, in vmin), size, input name, hold
  ['fire', '◎', 7, 17, 19, 'fire'], ['aim', '⌖', 28, 9, 13, 'alt', 'toggle'], ['jump', '⤒', 6, 39, 14, 'jump'], ['dash', '»', 23, 25, 13, 'dash'], ['crouch', '⤓', 43, 7, 12, 'crouch'],
  ['reload', '⟳', 23, 41, 11, 'reload'], ['melee', '✕', 39, 22, 11, 'melee'], ['heal', '✚', 38, 38, 11, 'heal'], ['cover', '▙', 54, 22, 11, 'cover'], ['ammo', '⁍', 54, 38, 10, 'ammo'],
];
const SM = [['pause', 'Ⅱ'], ['bag', '▤'], ['cam', '⇄']];
export class Touch {
  constructor(input, opts) {
    this.i = input; this.o = opts; input.t = {}; this.f = new Map(); this.on = false; this.shown = null;
    const el = this.el = document.createElement('div'); el.id = 'touch'; el.dir = 'ltr';
    el.innerHTML = `<div class="stk"><i></i></div>${BTN.map((b) => `<b data-k="${b[0]}" style="right:calc(${b[2]}vmin + env(safe-area-inset-right));bottom:${b[3]}vmin;width:${b[4]}vmin;height:${b[4]}vmin;font-size:${b[4] * 0.5}vmin">${b[1]}</b>`).join('')}<b class="use" data-k="use">استخدم</b><div class="sm">${SM.map((s) => `<b data-s="${s[0]}">${s[1]}</b>`).join('')}</div><p>أدر الهاتف بالعرض</p>`;
    document.getElementById('hudroot').after(el); this.stk = el.querySelector('.stk'); this.knob = this.stk.firstChild; this.useB = el.querySelector('.use');
    el.addEventListener('pointerdown', (e) => this.down(e)); el.addEventListener('pointermove', (e) => this.move(e));
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => this.up(e)); el.addEventListener('contextmenu', (e) => e.preventDefault());
    // a finger anywhere turns the pads on; a real mouse move turns them off again (tablets with a mouse, laptops with a touch screen)
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.enable(true); }, true);
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && this.on && Math.hypot(e.movementX, e.movementY) > 3 && !this.f.size) this.enable(false); }, true);
    if (opts.force || matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches) this.enable(true);
  }
  enable(v) { if (v === this.on) return; this.on = v; this.i.touch = v; document.body.classList.toggle('touch', v); if (!v) this.clear(); }
  clear() { this.f.clear(); this.i.t = {}; this.stk.classList.remove('on'); for (const b of this.el.querySelectorAll('b.dn')) b.classList.remove('dn'); }
  // a phone fills the screen and turns sideways if the browser allows it (only right after a tap)
  full() { if (!this.on || document.fullscreenElement) return; const d = document.documentElement; try { d.requestFullscreen?.({ navigationUI: 'hide' })?.then?.(() => screen.orientation?.lock?.('landscape')?.catch?.(() => {}), () => {}); } catch { /* not allowed here */ } }
  frame() { const v = this.on && !!this.o.playing(); if (v !== this.shown) { this.shown = v; this.el.classList.toggle('on', v); if (!v) this.clear(); } if (!v) return; const pr = !!document.querySelector('#prompt.on'); if (pr !== this.pr) { this.pr = pr; this.el.classList.toggle('pr', pr); } const bg = !!this.o.bag?.(); if (bg !== this.bg) { this.bg = bg; this.el.classList.toggle('hasbag', bg); } }
  hud(x, y) { // the weapon counter and the power icons are part of the HUD: a tap on them works
    const hit = (n, k = 8) => { const r = n?.getBoundingClientRect(); return r && r.width && x > r.left - k && x < r.right + k && y > r.top - k && y < r.bottom + k; };
    if (hit(document.querySelector('#hudroot .ammo'), 14)) { this.i.wheel = 1; return 'w'; } const p = [...document.querySelectorAll('#hudroot .pw')].findIndex((n) => hit(n, 5)); return p >= 0 ? 'p' + (p + 1) : null;
  }
  down(e) {
    e.preventDefault(); const T = this.i.t, x = e.clientX, y = e.clientY, b = e.target.closest?.('b'); try { this.el.setPointerCapture(e.pointerId); } catch { /* a made-up event */ }
    if (b?.dataset.s) { this.clear(); this.o.act[b.dataset.s]?.(); return; }
    if (b) { const d = BTN.find((q) => q[0] === b.dataset.k), k = d ? d[5] : 'use'; if (d?.[6]) { T[k] = !T[k]; b.classList.toggle('dn', T[k]); this.f.set(e.pointerId, { look: 1, x, y }); return; } T[k] = true; b.classList.add('dn'); this.f.set(e.pointerId, { b, k, look: 1, x, y }); return; }
    const h = this.hud(x, y); if (h) { if (h !== 'w') { T[h] = true; this.f.set(e.pointerId, { k: h }); } return; }
    if (x < innerWidth * 0.42 && ![...this.f.values()].some((q) => q.stick)) { this.f.set(e.pointerId, { stick: 1, x, y }); this.stk.style.left = x + 'px'; this.stk.style.top = y + 'px'; this.knob.style.transform = ''; this.stk.classList.add('on'); } else this.f.set(e.pointerId, { look: 1, x, y });
  }
  move(e) {
    const q = this.f.get(e.pointerId); if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y;
    if (q.stick) { const R = Math.min(innerWidth, innerHeight) * 0.14, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / R), g = k < 0.18 ? 0 : (k - 0.18) / 0.82; this.i.t.mx = dx / l * g; this.i.t.mz = -dy / l * g; this.knob.style.transform = `translate(${dx / l * k * R}px,${dy / l * k * R}px)`; return; }
    if (q.look) { q.x = e.clientX; q.y = e.clientY; const s = 2.6 / Math.max(innerWidth, innerHeight) * this.i.sens * (this.i.aim || 1); this.i.look(dx * s, dy * s); }
  }
  up(e) { const q = this.f.get(e.pointerId); if (!q) return; this.f.delete(e.pointerId); if (q.stick) { this.i.t.mx = this.i.t.mz = 0; this.stk.classList.remove('on'); } if (q.k) { this.i.t[q.k] = false; q.b?.classList.remove('dn'); } }
}
