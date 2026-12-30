// Input: keyboard + mouse (pointer lock) + gamepad + touch (touch.js) -> the same input object the sim reads.
// Mouse look is applied every frame (no tick lag); the sim gets yaw/pitch each tick.
import { KEYMAP } from './keys.js';
export class Input {
  constructor(canvas, opts = {}) {
    this.c = canvas; this.k = {}; this.yaw = 0; this.pitch = 0; this.sens = opts.sens ?? 1; this.invert = false; this.locked = false; this.mouse = {}; this.wslot = null; this.wheel = 0; this.enabled = true;
    this.gpPrev = {}; this.onPause = null; this.taps = {}; // a quick press between two slow frames still counts
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape') return; if (!this.enabled) return; if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) return; // typing a name or a room code
      if (KEYMAP[e.code]) { this.k[KEYMAP[e.code]] = true; e.preventDefault(); }
      if (!e.repeat) { const a = KEYMAP[e.code]; if (a) this.taps[a] = performance.now(); if (a === 'cam') this.onCam?.(); else if (a === 'shoulder') this.onShoulder?.(); else if (a === 'inspect') this.onInspect?.(); }
      if (/^Digit[1-9]$/.test(e.code)) this.wslot = +e.code.slice(5) - 1;
    });
    addEventListener('keyup', (e) => { if (KEYMAP[e.code]) this.k[KEYMAP[e.code]] = false; });
    addEventListener('blur', () => { this.k = {}; this.mouse = {}; this.taps = {}; });
    canvas.addEventListener('mousedown', (e) => { if (!this.locked) { this.onCanvasClick?.(); return; } this.mouse[e.button] = true; this.taps['m' + e.button] = performance.now(); e.preventDefault(); });
    addEventListener('mouseup', (e) => { this.mouse[e.button] = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      const s = 0.0022 * this.sens * (this.aim || 1); this.yaw -= e.movementX * s; this.pitch -= e.movementY * s * (this.invert ? -1 : 1);
      this.pitch = Math.max(-1.52, Math.min(1.52, this.pitch));
    });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; if (!this.locked) { this.k = {}; this.mouse = {}; this.taps = {}; this.onUnlock?.(); } });
  }
  // the browser only allows this right after a click; when it says no, onNoLock can ask for one
  lock() { if (this.touch) { this.locked = true; this.onTouchLock?.(); return; } const no = () => { if (!this.locked) this.onNoLock?.(); }, plain = () => { try { this.c.requestPointerLock()?.catch?.(no); } catch { no(); } }; try { const p = this.c.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(plain); } catch { plain(); } }
  look(x, y) { this.yaw -= x; this.pitch = Math.max(-1.52, Math.min(1.52, this.pitch - y * (this.invert ? -1 : 1))); }
  // read gamepad and produce the input object for this tick
  read(dt) {
    const k = { ...this.k }, m = { ...this.mouse }, now = performance.now();
    for (const a in this.taps) if (now - this.taps[a] < 500) { if (/^m\d$/.test(a)) m[a[1]] = true; else k[a] = true; } this.taps = {};
    const inp = { mz: (k.f ? 1 : 0) - (k.b ? 1 : 0), mx: (k.r ? 1 : 0) - (k.l ? 1 : 0), jump: !!k.jump, crouch: !!k.crouch, dash: !!k.dash, fire: !!m[0], alt: !!m[2], melee: !!k.melee || !!m[3] || !!m[4], reload: !!k.reload, use: !!k.use, mode: !!k.mode, cover: !!k.cover, ammo: !!k.ammo, heal: !!k.heal, p1: !!k.p1, p2: !!k.p2, p3: !!k.p3, p4: !!k.p4 };
    if (this.touch) { const t = this.t; if (t.mx || t.mz) { inp.mx = t.mx; inp.mz = t.mz; } for (const n of ['jump', 'crouch', 'dash', 'fire', 'alt', 'melee', 'reload', 'use', 'heal', 'cover', 'p1', 'p2', 'p3', 'p4']) if (t[n]) inp[n] = true; }
    if (this.wslot != null) { inp.wslot = this.wslot; this.wslot = null; }
    if (this.wheel) { inp[this.wheel > 0 ? 'next' : 'prev'] = true; this.wheel = 0; }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find((p) => p && p.connected);
    if (gp) {
      const dz = (v) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
      const lx = dz(gp.axes[0]), ly = dz(gp.axes[1]), rx = dz(gp.axes[2]), ry = dz(gp.axes[3]);
      if (lx || ly) { inp.mx = lx; inp.mz = -ly; }
      const sens = 3.2 * this.sens * (this.aim || 1); this.yaw -= Math.sign(rx) * rx * rx * sens * dt; this.pitch -= Math.sign(ry) * ry * ry * sens * dt * 0.7; this.pitch = Math.max(-1.52, Math.min(1.52, this.pitch));
      const B = (i) => gp.buttons[i]?.pressed;
      inp.jump ||= B(0); if (B(1) && !this.gpPrev[1]) this.padCov = !lx && !ly; if (B(1)) inp[this.padCov ? 'cover' : 'crouch'] = true; // standing still: take cover; moving: slide
       inp.reload ||= B(2); inp.use ||= B(3); inp.dash ||= B(4); inp.melee ||= B(5);
      inp.alt ||= (gp.buttons[6]?.value > 0.4); inp.fire ||= (gp.buttons[7]?.value > 0.4);
      inp.p1 ||= B(12); inp.p2 ||= B(14); inp.p3 ||= B(15); inp.p4 ||= B(13);
      if (B(3) && !this.gpPrev[3]) this.yTap = (this.yTap || 0) + 1;
      inp.heal ||= B(11); inp.mode ||= B(8);
      if (B(9) && !this.gpPrev[9]) this.onPause?.();
      if (B(10) && !this.gpPrev[10]) inp.next = true;
      this.gpPrev = Object.fromEntries(gp.buttons.map((b, i) => [i, b.pressed]));
      this.pad = true;
    }
    inp.yaw = this.yaw; inp.pitch = this.pitch;
    return inp;
  }
}
