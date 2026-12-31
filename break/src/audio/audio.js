// Temporary audio: every sound is synthesised in code at load (no files, no licences needed).
// Each sound id matches a slot in data/slots.json; a slot with "use": true loads its file instead.
// Music: adaptive layers (calm / tense / fight) built from an Egyptian maqsum rhythm (doum/tek)
// on the Hijaz scale, so the score has its own identity.
const SR = 44100;
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
function buf(sec) { return new Float32Array(Math.ceil(sec * SR)); }
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
// one-pole filters
function lp(x, f) { const k = 1 - Math.exp(-2 * Math.PI * f / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += (x[i] - y) * k; x[i] = y; } return x; }
function hp(x, f) { const k = 1 - Math.exp(-2 * Math.PI * f / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += (x[i] - y) * k; x[i] = x[i] - y; } return x; }
function bp(x, f, q = 1) { // biquad band-pass
  const w = 2 * Math.PI * f / SR, al = Math.sin(w) / (2 * q), b0 = al, b2 = -al, a0 = 1 + al, a1 = -2 * Math.cos(w), a2 = 1 - al;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const y = (b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y; } return x;
}
const sat = (x, k = 1.5) => { for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / Math.tanh(k); return x; };
const mixIn = (a, b, g = 1, off = 0) => { for (let i = 0; i < b.length && i + off < a.length; i++) a[i + off] += b[i] * g; return a; };
const norm = (x, peak = 0.9) => { let m = 1e-6; for (const v of x) m = Math.max(m, Math.abs(v)); const k = peak / m; for (let i = 0; i < x.length; i++) x[i] *= k; return x; };
function noise(sec, d = 0.1, a = 0.001) { const x = buf(sec); for (let i = 0; i < x.length; i++) x[i] = rnd() * env(i / SR, a, d); return x; }
function sweep(sec, f0, f1, d, wave = 'sine', a = 0.002) { const x = buf(sec); let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / SR, f = f1 + (f0 - f1) * Math.exp(-t / (sec * 0.25)); ph += f / SR; const s = wave === 'saw' ? (ph % 1) * 2 - 1 : wave === 'sq' ? (ph % 1 < 0.5 ? 1 : -1) : Math.sin(ph * 2 * Math.PI); x[i] = s * env(t, a, d); } return x; }
function bells(sec, freqs, d = 0.3, a = 0.001) { const x = buf(sec); for (const [f, g = 1, dd = d] of freqs.map((v) => (Array.isArray(v) ? v : [v]))) for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] += Math.sin(2 * Math.PI * f * t) * env(t, a, dd) * g; } return x; }
function clinks(sec, n, lo, hi, spread = 0.25) { const x = buf(sec); for (let k = 0; k < n; k++) { const off = Math.floor(Math.random() * spread * SR), f = lo + Math.random() * (hi - lo), d = 0.03 + Math.random() * 0.12; for (let i = 0; i + off < x.length && i < SR * 0.4; i++) { const t = i / SR; x[i + off] += Math.sin(2 * Math.PI * f * t) * Math.exp(-t / d) * (0.3 + Math.random() * 0.2); } } return x; }
function formant(sec, f0, f1, forms, vib = 5, rough = 0) { // vocal-ish: saw through formant band-passes
  const src = buf(sec); let ph = 0; for (let i = 0; i < src.length; i++) { const t = i / SR, f = (f0 + (f1 - f0) * t / sec) * (1 + Math.sin(t * vib * 6.28) * 0.03) * (1 + rnd(rough)); ph += f / SR; src[i] = ((ph % 1) * 2 - 1) * env(t, 0.03, sec * 0.5); }
  const out = buf(sec); for (const [ff, g] of forms) mixIn(out, bp(src.slice(), ff, 6), g); return out;
}

// make a buffer loop without a click: crossfade the tail into the head
function loopify(x, fade = 0.4) { const n = Math.floor(fade * SR), L = x.length - n; const y = new Float32Array(L); for (let i = 0; i < L; i++) y[i] = x[i]; for (let i = 0; i < n; i++) { const k = i / n; y[i] = x[i] * k + x[L + i] * (1 - k); } return y; }
const power_tail = () => lp(noise(2, 0.7, 0.2), 500);
const R = {
  wpn_knock: () => { const x = buf(0.5); mixIn(x, hp(noise(0.01, 0.002), 3000), 0.8); mixIn(x, sweep(0.3, 170, 50, 0.07), 1); mixIn(x, bp(noise(0.12, 0.04), 2200, 0.8), 0.9); mixIn(x, lp(noise(0.5, 0.22), 900), 0.35); return norm(sat(x, 2)); },
  wpn_roar: () => { const x = buf(1.0); mixIn(x, hp(noise(0.015, 0.004), 2000), 1); mixIn(x, sweep(0.6, 110, 32, 0.16), 1.3); mixIn(x, lp(noise(0.35, 0.09), 2500), 1.2); mixIn(x, lp(noise(1, 0.38), 500), 0.6); for (let k = 0; k < 8; k++) mixIn(x, hp(noise(0.01, 0.003), 1500), 0.3, Math.floor((0.05 + Math.random() * 0.25) * SR)); return norm(sat(x, 3)); },
  wpn_roar_pump: () => { const x = buf(0.35); mixIn(x, bells(0.08, [1300, 2400], 0.02), 0.6); mixIn(x, hp(noise(0.05, 0.015), 1500), 0.8); mixIn(x, bells(0.1, [1100, 2100], 0.025), 0.6, Math.floor(0.16 * SR)); mixIn(x, hp(noise(0.05, 0.02), 1200), 0.9, Math.floor(0.16 * SR)); return norm(x, 0.7); },
  wpn_knock_reload: () => { const x = buf(0.9); mixIn(x, bells(0.05, [1800, 3100], 0.015), 0.6, Math.floor(0.08 * SR)); mixIn(x, hp(noise(0.04, 0.01), 2000), 0.6, Math.floor(0.08 * SR)); mixIn(x, bells(0.06, [1500, 2600], 0.02), 0.9, Math.floor(0.62 * SR)); mixIn(x, hp(noise(0.05, 0.012), 1500), 0.9, Math.floor(0.62 * SR)); return norm(x, 0.6); },
  wpn_roar_reload: () => { const x = buf(0.3); mixIn(x, lp(noise(0.12, 0.05), 3000), 0.6); mixIn(x, bells(0.05, [1600, 2900], 0.015), 0.6, Math.floor(0.1 * SR)); return norm(x, 0.55); },
  // the other weapons. Each has its own body (low sweep), crack (high noise) and one odd thing that names it
  wpn_pulse: () => { const x = buf(0.6); mixIn(x, hp(noise(0.012, 0.003), 2600), 1); mixIn(x, sweep(0.35, 210, 44, 0.06), 1.1); mixIn(x, bp(noise(0.16, 0.045), 1700, 0.7), 1); mixIn(x, lp(noise(0.6, 0.2), 800), 0.4); return norm(sat(x, 1.6), 0.8); },
  wpn_hive: () => { const x = buf(0.35); mixIn(x, hp(noise(0.008, 0.002), 3200), 0.9); mixIn(x, sweep(0.2, 260, 80, 0.035), 0.9); mixIn(x, bp(noise(0.1, 0.028), 2600, 0.8), 0.9); mixIn(x, sweep(0.12, 520, 380, 0.03, 'saw'), 0.15); return norm(sat(x, 1.4), 0.65); },
  wpn_saw: () => { const x = buf(0.45); mixIn(x, hp(noise(0.01, 0.003), 2200), 0.9); mixIn(x, sweep(0.3, 150, 40, 0.06), 1.2); mixIn(x, lp(noise(0.2, 0.05), 2000), 0.9); mixIn(x, bells(0.12, [900, 1420], 0.02), 0.3); return norm(sat(x, 1.8), 0.75); },
  wpn_stake: () => { const x = buf(0.6); mixIn(x, sweep(0.18, 420, 90, 0.05, 'saw'), 0.5); lp(x, 2400); mixIn(x, bells(0.5, [[196, 1, 0.12], [294, 0.5, 0.09]]), 0.8); mixIn(x, bp(noise(0.25, 0.07, 0.01), 1300, 0.7), 0.6); return norm(x, 0.65); },
  wpn_arc: () => { const x = buf(0.22); for (let k = 0; k < 9; k++) mixIn(x, hp(noise(0.012, 0.003), 2400), 0.7, Math.floor(Math.random() * 0.18 * SR)); mixIn(x, sweep(0.22, 122, 118, 0.2, 'saw'), 0.35); return norm(x, 0.45); },
  wpn_sticky: () => { const x = buf(0.7); mixIn(x, sweep(0.35, 190, 60, 0.09), 1.2); mixIn(x, lp(noise(0.25, 0.06), 1100), 0.9); mixIn(x, bells(0.15, [820], 0.03), 0.25); return norm(x, 0.7); },
  wpn_disc: () => { const x = buf(0.8); mixIn(x, bells(0.8, [[1240, 1, 0.22], [1860, 0.6, 0.16], [2790, 0.3, 0.1]]), 0.5); mixIn(x, bp(noise(0.4, 0.12, 0.02), 1900, 0.8), 0.7); mixIn(x, sweep(0.15, 240, 90, 0.04), 0.7); return norm(x, 0.6); },
  wpn_rail: () => { const x = buf(1.8); mixIn(x, hp(noise(0.02, 0.005), 1800), 1.2); mixIn(x, sweep(0.9, 1500, 60, 0.12, 'saw'), 0.45); mixIn(x, sweep(1, 90, 26, 0.3), 1.3); mixIn(x, lp(noise(1.8, 0.6), 600), 0.6); return norm(sat(x, 1.8), 0.95); },
  wpn_quiet: () => { const x = buf(0.25); mixIn(x, bp(noise(0.09, 0.02), 1500, 0.8), 1); mixIn(x, sweep(0.12, 130, 60, 0.03), 0.7); mixIn(x, bells(0.05, [2300, 3400], 0.01), 0.3, Math.floor(0.04 * SR)); return norm(lp(x, 3200), 0.4); },
  wpn_charge: () => { const x = sweep(0.9, 180, 1300, 0.9, 'saw', 0.05); for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] = Math.sin(6.283 * (160 * t + 520 * t * t) * 0.9) * t * 0.8; } return norm(x, 0.35); },
  swing: () => { const x = buf(0.3); mixIn(x, noise(0.28, 0.07, 0.07), 1); return norm(bp(x, 850, 0.8), 0.45); },
  swing_hit: () => norm(mixIn(mixIn(sweep(0.25, 170, 45, 0.06), bells(0.4, [[620, 0.6, 0.12], [930, 0.4, 0.08]]), 0.5), hp(noise(0.05, 0.012), 1200), 0.8), 0.8),
  mode_click: () => norm(mixIn(bells(0.05, [1500, 2700], 0.012), hp(noise(0.02, 0.005), 2000), 0.6), 0.35),
  dry: () => norm(mixIn(buf(0.1), bells(0.05, [2500, 4000], 0.01)), 0.4),
  impact_concrete: () => { const x = hp(noise(0.12, 0.025), 800); for (let k = 0; k < 4; k++) mixIn(x, hp(noise(0.02, 0.005), 2500), 0.3, Math.floor(Math.random() * 0.08 * SR)); return norm(x, 0.5); },
  impact_metal: () => norm(mixIn(hp(noise(0.05, 0.01), 2000), bells(0.4, [2300, 3150, 4470], 0.12), 0.7), 0.5),
  impact_flesh: () => { const x = bp(noise(0.08, 0.02), 3200, 1.2); mixIn(x, bells(0.15, [3800, 5200, 6900], 0.04), 0.5); mixIn(x, sweep(0.08, 300, 120, 0.02), 0.6); return norm(x, 0.7); },
  headshot: () => norm(mixIn(bells(0.5, [[1760, 1, 0.25], [2640, 0.6, 0.2], [4100, 0.4, 0.12]]), hp(noise(0.03, 0.008), 3000), 0.5), 0.6),
  hitmark: () => norm(bells(0.06, [2100, 3300], 0.015), 0.4),
  shatter: () => { const x = clinks(1.2, 40, 2200, 7500, 0.3); mixIn(x, bp(noise(0.3, 0.06), 2500, 0.7), 0.8); mixIn(x, sweep(0.2, 200, 60, 0.05), 0.5); return norm(x, 0.8); },
  enemy_shot: () => { const x = sweep(0.18, 1400, 260, 0.06, 'saw'); lp(x, 3500); mixIn(x, hp(noise(0.03, 0.01), 2000), 0.4); return norm(sat(x, 1.5), 0.6); },
  enemy_alert: () => norm(formant(0.7, 170, 290, [[700, 1], [1150, 0.7], [2600, 0.35]], 7, 0.01), 0.6),
  enemy_runner_attack: () => norm(formant(0.22, 210, 160, [[600, 1], [1000, 0.6]], 3, 0.04), 0.6),
  enemy_die: () => { const x = formant(0.5, 260, 90, [[500, 1], [900, 0.5]], 9, 0.02); mixIn(x, clinks(0.6, 18, 2000, 6000, 0.15), 0.7); return norm(x, 0.7); },
  enemy_brute_alert: () => norm(sat(formant(1.1, 70, 55, [[300, 1], [600, 0.7], [1200, 0.3]], 3, 0.05), 2), 0.8),
  windup: () => norm(sweep(0.35, 300, 900, 0.25, 'saw'), 0.25),
  step: () => norm(mixIn(sweep(0.06, 110, 50, 0.02), lp(noise(0.05, 0.012), 1200), 0.5), 0.35),
  jump: () => norm(bp(noise(0.2, 0.06, 0.02), 900, 0.7), 0.3),
  land: () => norm(mixIn(sweep(0.15, 90, 40, 0.05), lp(noise(0.12, 0.04), 900), 0.8), 0.6),
  slide: () => { const x = noise(0.7, 0.3, 0.03); lp(x, 1500); hp(x, 200); return norm(x, 0.35); },
  dash: () => { const x = buf(0.35); let y = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = rnd() * env(t, 0.05, 0.12); } bp(x, 1200, 0.6); mixIn(x, sweep(0.3, 200, 500, 0.12), 0.3); return norm(x, 0.5); },
  mantle: () => norm(mixIn(lp(noise(0.2, 0.06), 800), sweep(0.12, 120, 70, 0.04), 0.5), 0.35),
  hurt: () => norm(mixIn(sweep(0.25, 140, 45, 0.08), lp(noise(0.2, 0.06), 600), 0.6), 0.7),
  pdeath: () => { const x = buf(2.5); mixIn(x, sweep(1, 80, 25, 0.4), 1); mixIn(x, bells(2.5, [[3100, 0.15, 1.6]]), 1); return norm(x, 0.8); },
  revive: () => norm(bells(0.8, [[523, 1, 0.4], [659, 0.8, 0.4], [784, 0.7, 0.5]]), 0.5),
  pickup: () => norm(sweep(0.12, 900, 1700, 0.05), 0.25),
  shard: () => norm(bells(0.2, [[2637, 1, 0.08], [3520, 0.5, 0.06]]), 0.22),
  reward: () => { const x = buf(1.4); [523, 659, 784, 1046].forEach((f, i) => mixIn(x, bells(0.9, [[f, 1, 0.5], [f * 2, 0.3, 0.3]]), 0.7, Math.floor(i * 0.09 * SR))); return norm(x, 0.6); },
  ui_click: () => norm(bells(0.04, [1800], 0.01), 0.3),
  explode: () => { const x = buf(2.2); mixIn(x, sweep(0.9, 75, 22, 0.35), 1.4); mixIn(x, lp(noise(0.8, 0.2), 1800), 1.2); mixIn(x, lp(noise(2.2, 0.8), 400), 0.6); for (let k = 0; k < 25; k++) mixIn(x, hp(noise(0.01, 0.003), 2000), 0.25, Math.floor((0.1 + Math.random() * 1.2) * SR)); return norm(sat(x, 2.5)); },
  fire_loop: () => { const x = lp(noise(2, 99, 0), 1200); for (let k = 0; k < 60; k++) mixIn(x, hp(noise(0.008, 0.002), 3000), 0.5, Math.floor(Math.random() * 1.98 * SR)); return norm(x, 0.4); },
  power_burn: () => { const x = buf(1.6); const w = noise(1.2, 0.5, 0.15); bp(w, 700, 0.5); mixIn(x, w, 1); mixIn(x, sweep(1, 90, 40, 0.3), 0.8); for (let k = 0; k < 30; k++) mixIn(x, hp(noise(0.01, 0.003), 2500), 0.3, Math.floor(Math.random() * 1.4 * SR)); return norm(x, 0.8); },
  combo: () => { const x = buf(1.6); [[293.7, 1], [311.1, 0.5], [370, 0.8], [440, 0.7], [587.3, 0.5]].forEach(([f, g]) => mixIn(x, bells(1.6, [[f, g, 0.7], [f * 2.01, g * 0.4, 0.4]]))); mixIn(x, sweep(0.5, 60, 30, 0.2), 1); return norm(sat(x, 1.4), 0.8); },
  rule_warn: () => { const x = buf(0.6); mixIn(x, sweep(0.12, 70, 40, 0.04), 1); mixIn(x, sweep(0.12, 70, 40, 0.04), 0.8, Math.floor(0.2 * SR)); mixIn(x, hp(noise(0.6, 0.3, 0.2), 3000), 0.25); return norm(x, 0.6); },
  wave: () => { const x = sweep(1.4, 110, 108, 0.6, 'saw', 0.15); lp(x, 900); mixIn(x, sweep(1.4, 55, 54, 0.6, 'saw', 0.15), 0.5); return norm(sat(x, 1.5), 0.6); },
  kick_boot: () => norm(mixIn(sweep(0.2, 160, 50, 0.05), bp(noise(0.1, 0.03), 1500, 0.8), 0.6), 0.7),
  bowl: () => norm(mixIn(sweep(0.25, 120, 40, 0.07), clinks(0.3, 8, 1500, 4000, 0.05), 0.6), 0.7),
  // district 1: rain, thunder, places, set pieces, the Guard
  rain_loop: () => { const x = noise(4, 99, 0); lp(x, 5000); hp(x, 400); for (let k = 0; k < 900; k++) mixIn(x, bp(noise(0.012, 0.003), 2500 + Math.random() * 4000, 2), 0.25 + Math.random() * 0.3, Math.floor(Math.random() * 3.98 * SR)); return loopify(norm(x, 0.5)); },
  thunder: () => { const x = buf(5); mixIn(x, lp(noise(5, 1.6, 0.01), 260), 1.4); for (let k = 0; k < 6; k++) mixIn(x, lp(noise(0.6, 0.25), 600 + Math.random() * 500), 0.6, Math.floor(Math.random() * 1.5 * SR)); mixIn(x, sweep(2, 50, 28, 0.9), 0.7); return norm(sat(x, 1.3), 0.9); },
  amb_alley: () => { const x = lp(noise(6, 99, 0), 300); for (let k = 0; k < 40; k++) mixIn(x, bells(0.08, [1400 + Math.random() * 1600], 0.02), 0.2, Math.floor(Math.random() * 5.9 * SR)); const h = buf(6); for (let i = 0; i < h.length; i++) h[i] = Math.sin(2 * Math.PI * 100 * i / SR) * 0.08 + Math.sin(2 * Math.PI * 200 * i / SR) * 0.03; mixIn(x, h, 1); return loopify(norm(x, 0.45)); },
  amb_cloth: () => { const x = lp(noise(6, 99, 0), 700); for (let k = 0; k < 14; k++) { const f = bp(noise(0.4, 0.12, 0.05), 900 + Math.random() * 600, 0.6); mixIn(x, f, 0.7, Math.floor(Math.random() * 5.5 * SR)); } for (let k = 0; k < 5; k++) mixIn(x, sweep(0.5, 180, 120, 0.2, 'saw'), 0.05, Math.floor(Math.random() * 5.4 * SR)); return loopify(norm(x, 0.45)); },
  amb_tram: () => { const x = buf(6); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = (Math.sin(2 * Math.PI * 50 * t) + 0.5 * Math.sin(2 * Math.PI * 150 * t) + 0.25 * Math.sin(2 * Math.PI * 250 * t)) * 0.18 * (1 + 0.3 * Math.sin(t * 1.7)); } mixIn(x, lp(noise(6, 99, 0), 1500), 0.3); for (let k = 0; k < 18; k++) mixIn(x, hp(noise(0.01, 0.003), 4000), 0.5, Math.floor(Math.random() * 5.9 * SR)); return loopify(norm(x, 0.45)); },
  amb_roofs: () => { const x = buf(6); const w = noise(6, 99, 0); bp(w, 500, 0.4); for (let i = 0; i < x.length; i++) x[i] = w[i] * (0.6 + 0.4 * Math.sin(i / SR * 0.9)); for (let k = 0; k < 4; k++) { const o = Math.floor(Math.random() * 5 * SR); mixIn(x, formant(0.5, 420, 380, [[900, 1], [1800, 0.3]], 12, 0), 0.1, o); mixIn(x, formant(0.4, 430, 360, [[900, 1]], 12, 0), 0.08, o + Math.floor(0.55 * SR)); } return loopify(norm(x, 0.45)); },
  amb_spice: () => { const x = lp(noise(6, 99, 0), 400); for (let k = 0; k < 6; k++) mixIn(x, sweep(0.9, 140 + Math.random() * 80, 90, 0.4, 'saw'), 0.05, Math.floor(Math.random() * 5 * SR)); for (let k = 0; k < 50; k++) mixIn(x, hp(noise(0.004, 0.001), 5000), 0.2, Math.floor(Math.random() * 5.9 * SR)); return loopify(norm(x, 0.4)); },
  amb_clock: () => { const x = lp(noise(4, 99, 0), 400); for (let k = 0; k < 4; k++) { mixIn(x, mixIn(bp(noise(0.05, 0.015), 1700, 2), bells(0.2, [880, 1320], 0.06), 0.6), 0.9, Math.floor(k * SR)); mixIn(x, sweep(0.3, 80, 50, 0.1), 0.6, Math.floor(k * SR)); } return loopify(norm(x, 0.5)); },
  crash: () => { const x = buf(2.2); mixIn(x, sweep(0.8, 90, 30, 0.3), 1.2); mixIn(x, lp(noise(1.2, 0.35), 2200), 1); mixIn(x, clinks(1.5, 25, 800, 3500, 0.6), 0.7); for (let k = 0; k < 8; k++) mixIn(x, lp(noise(0.15, 0.05), 900), 0.5, Math.floor((0.1 + Math.random()) * SR)); return norm(sat(x, 1.4), 0.9); },
  water_rush: () => { const x = noise(3.5, 1.4, 0.4); lp(x, 1800); for (let k = 0; k < 200; k++) mixIn(x, bp(noise(0.02, 0.006), 600 + Math.random() * 1600, 3), 0.4, Math.floor(Math.random() * 3.4 * SR)); return norm(x, 0.7); },
  zap: () => { const x = buf(0.5); for (let k = 0; k < 7; k++) mixIn(x, sat(sweep(0.06, 3000 + Math.random() * 3000, 200, 0.02, 'sq'), 3), 0.5, Math.floor(Math.random() * 0.4 * SR)); mixIn(x, hp(noise(0.4, 0.15), 2500), 0.6); return norm(x, 0.7); },
  motor: () => { const x = buf(2); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = ((t * 90) % 1 - 0.5) * 0.4 * env(t, 0.2, 99); } lp(x, 600); mixIn(x, bells(0.1, [2400], 0.03), 0.2, Math.floor(1.6 * SR)); return loopify(norm(x, 0.5)); },
  zip: () => { const x = buf(1.6); let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; ph += (900 + t * 700) / SR; x[i] = Math.sin(ph * 2 * Math.PI) * 0.3 * env(t, 0.1, 0.9) + rnd() * 0.25 * env(t, 0.05, 1); } bp(x, 1500, 0.5); return norm(x, 0.5); },
  goal: () => norm(bells(0.9, [[587, 1, 0.3], [880, 0.7, 0.5]]), 0.35),
  space_in: () => { const x = buf(2.4); mixIn(x, sweep(2.4, 55, 52, 1.1, 'saw', 0.3), 0.5); lp(x, 700); [293.7, 370, 440].forEach((f, i) => mixIn(x, bells(1.6, [[f, 1, 0.9], [f * 2, 0.3, 0.6]]), 0.5, Math.floor(i * 0.12 * SR))); return norm(x, 0.6); },
  sub_blip: () => norm(bells(0.08, [1200], 0.02), 0.12),
  boss_roar: () => norm(sat(mixIn(formant(2.2, 70, 48, [[320, 1], [700, 0.8], [1400, 0.4]], 4, 0.08), lp(noise(2, 0.8, 0.1), 900), 0.8), 2.5), 0.95),
  boss_slam: () => { const x = buf(2.4); mixIn(x, sweep(1.2, 70, 24, 0.5), 1.6); mixIn(x, lp(noise(1, 0.3), 1200), 1.2); mixIn(x, power_tail(), 0.5); return norm(sat(x, 1.8), 0.95); },
  flame_jet: () => { const x = noise(3, 99, 0.1); bp(x, 500, 0.4); for (let k = 0; k < 120; k++) mixIn(x, hp(noise(0.01, 0.003), 3000), 0.5, Math.floor(Math.random() * 2.98 * SR)); return norm(sat(x, 1.6), 0.8); },
  clock_strike: () => norm(bells(5, [[196, 1, 2.6], [392, 0.6, 1.8], [587, 0.35, 1.2], [523.2, 0.2, 0.9], [1046, 0.15, 0.5]]), 0.9),
  hand_tick: () => norm(mixIn(bp(noise(0.12, 0.03), 900, 1.2), sweep(0.25, 120, 60, 0.08), 0.9), 0.8),
  boss_die: () => { const x = buf(5); mixIn(x, sweep(3, 90, 20, 1.2, 'saw'), 0.6); lp(x, 900); mixIn(x, clinks(3, 90, 1500, 7000, 2.5), 0.8); mixIn(x, lp(noise(4, 1.5, 0.3), 1500), 0.8); return norm(sat(x, 1.5), 0.95); },
  // ---- district 2..5 (procedural stand-ins; slots in data/slots.json)
  bell_toll: () => norm(bells(6, [[110, 1, 4.5], [220, 0.7, 3.2], [264, 0.5, 2.6], [330, 0.4, 2], [440, 0.3, 1.5], [587, 0.18, 1], [880, 0.1, 0.6]]), 0.95),
  hand_bell: () => norm(mixIn(bells(1.2, [[1320, 1, 0.5], [1980, 0.6, 0.35], [2640, 0.3, 0.2]]), bells(1.2, [[1350, 0.8, 0.45], [2010, 0.4, 0.3]]), 0.7, Math.floor(0.18 * SR)), 0.7),
  ting: () => norm(bells(0.6, [[2400, 1, 0.25], [3600, 0.5, 0.15], [5100, 0.25, 0.08]]), 0.6),
  glass: () => norm(mixIn(clinks(1.2, 40, 2500, 9000, 0.4), hp(noise(0.5, 0.15), 3000), 0.5), 0.8),
  blink: () => norm(mixIn(sweep(0.25, 1800, 200, 0.08, 'sine'), hp(noise(0.2, 0.05), 4000), 0.4), 0.6),
  rule_shift: () => norm(mixIn(sweep(1.2, 60, 240, 0.5, 'saw'), bells(1.2, [[330, 0.4, 0.8], [495, 0.3, 0.6]]), 0.6), 0.85),
  organ: () => { const x = buf(3); for (const f of [65.4, 98, 130.8, 196, 261.6]) mixIn(x, lp(sweep(3, f, f, 2.2, 'saw'), 1600), 0.4); return norm(sat(x, 1.2), 0.9); },
  train: () => { const x = lp(noise(5, 2.5, 0.4), 500); for (let k = 0; k < 10; k++) mixIn(x, sweep(0.12, 90, 60, 0.05), 0.7, Math.floor((0.4 + k * 0.38) * SR)); mixIn(x, sweep(2.5, 700, 660, 1.6, 'sq'), 0.25, Math.floor(0.2 * SR)); return norm(x, 0.95); },
  wind_gust: () => norm(bp(noise(3, 1.4, 0.3), 500, 0.5), 0.7),
  creak: () => norm(mixIn(bp(sweep(1.5, 140, 90, 0.9, 'saw'), 700, 3), bp(noise(1.2, 0.4), 300, 1), 0.4), 0.7),
  amb_opera: () => { const x = lp(noise(4, 99, 0), 250); mixIn(x, bells(4, [[55, 0.15, 3.5]]), 0.5); return norm(x, 0.45); },
  amb_metro: () => { const x = lp(noise(4, 99, 0), 180); for (let k = 0; k < 3; k++) mixIn(x, bp(noise(0.4, 0.2), 3000, 2), 0.15, Math.floor(k * 1.3 * SR)); mixIn(x, sweep(4, 50, 50, 4), 0.25); return norm(x, 0.5); },
  amb_port: () => { const x = bp(noise(4, 99, 0), 400, 0.4); for (let k = 0; k < 2; k++) mixIn(x, formant(0.5, 1400, 1700, [[1800, 1], [2600, 0.5]], 7, 0.1), 0.12, Math.floor((0.7 + k * 2) * SR)); return norm(x, 0.55); },
  amb_tower: () => { const x = lp(noise(4, 99, 0), 900); mixIn(x, sweep(4, 120, 120, 4), 0.12); mixIn(x, sweep(4, 240.5, 240.5, 4), 0.06); return norm(x, 0.4); },
  amb_core: () => { const x = buf(4); for (const f of [55, 82.4, 110.3]) mixIn(x, sweep(4, f, f * 1.01, 4), 0.25); mixIn(x, lp(noise(4, 99, 0), 300), 0.4); return norm(x, 0.5); },
  // what the floor is made of
  step_metal: () => norm(mixIn(mixIn(sweep(0.09, 160, 70, 0.02), bells(0.18, [[610, 0.6, 0.05], [1130, 0.35, 0.035], [1890, 0.2, 0.02]]), 0.7), hp(noise(0.03, 0.006), 2200), 0.3), 0.34),
  step_wood: () => norm(mixIn(mixIn(sweep(0.12, 190, 85, 0.03), bells(0.1, [[240, 0.7, 0.03], [420, 0.4, 0.02]]), 0.7), lp(noise(0.05, 0.01), 1500), 0.4), 0.36),
  step_tile: () => norm(mixIn(mixIn(sweep(0.06, 130, 60, 0.018), hp(noise(0.02, 0.004), 2600), 0.6), bells(0.05, [2100, 3300], 0.008), 0.2), 0.32),
  step_dirt: () => { const x = lp(noise(0.14, 0.035, 0.012), 1800); mixIn(x, sweep(0.08, 95, 50, 0.025), 0.6); for (let k = 0; k < 5; k++) mixIn(x, hp(noise(0.015, 0.004), 2500), 0.12, Math.floor(Math.random() * 0.09 * SR)); return norm(x, 0.32); },
  step_soft: () => norm(mixIn(lp(noise(0.1, 0.03, 0.01), 600), sweep(0.08, 80, 45, 0.025), 0.6), 0.24),
  step_wet: () => { const x = sweep(0.2, 110, 50, 0.02); mixIn(x, bp(noise(0.16, 0.045, 0.01), 2600, 0.7), 0.7); for (let k = 0; k < 3; k++) mixIn(x, sweep(0.05, 900 + Math.random() * 500, 1900, 0.015), 0.1, Math.floor((0.03 + Math.random() * 0.1) * SR)); return norm(x, 0.34); },
  // far away: only the low part arrives, smeared by the streets
  far_shots: () => { const x = buf(3.4); let t = 0.05; for (let g = 0; g < 2 + Math.random() * 2; g++) { for (let k = 0; k < 3 + Math.random() * 5; k++) { mixIn(x, lp(noise(0.3, 0.05), 700), 0.6 + Math.random() * 0.4, Math.floor(t * SR)); t += 0.1; } t += 0.35 + Math.random() * 0.4; } const y = lp(x.slice(), 420); mixIn(x, y, 0.6, Math.floor(0.19 * SR)); mixIn(x, y, 0.4, Math.floor(0.42 * SR)); return norm(lp(x, 800), 0.6); },
  far_boom: () => { const x = lp(noise(3, 0.7, 0.03), 160); mixIn(x, sweep(1.2, 60, 28, 0.4), 0.8); mixIn(x, x.slice(), 0.4, Math.floor(0.5 * SR)); return norm(lp(x, 260), 0.8); },
  amb_hall: () => { const x = lp(noise(8, 99, 0), 220); for (let i = 0; i < x.length; i++) x[i] *= 1.2; for (let k = 0; k < 150; k++) mixIn(x, hp(noise(0.008, 0.002), 1800), 0.05, Math.floor(k * 0.0525 * SR)); for (let k = 0; k < 26; k++) mixIn(x, bp(noise(0.02, 0.005), 1400 + Math.random() * 1800, 1), 0.3, Math.floor(Math.random() * 7.8 * SR)); for (let k = 0; k < 9; k++) mixIn(x, lp(formant(0.25 + Math.random() * 0.3, 110 + Math.random() * 90, 100, [[500, 1], [900, 0.5]], 4, 0.05), 700), 0.07, Math.floor(Math.random() * 7.3 * SR)); return norm(loopify(x), 0.45); },
  amb_street: () => { const x = bp(noise(8, 99, 0), 420, 0.4); for (let i = 0; i < x.length; i++) x[i] *= 0.55 + 0.45 * Math.sin(i / SR * 0.8) * Math.sin(i / SR * 0.31); for (let k = 0; k < 3; k++) mixIn(x, sweep(1.1, 330 + k * 70, 290, 0.4, 'sine', 0.3), 0.05, Math.floor(Math.random() * 6 * SR)); mixIn(x, sweep(8, 50, 50, 8), 0.06); return norm(loopify(x), 0.45); },
  amb_square: () => { const x = lp(noise(8, 99, 0), 520); for (let i = 0; i < x.length; i++) x[i] *= 0.7 + 0.3 * Math.sin(i / SR * 0.6); for (let k = 0; k < 10; k++) mixIn(x, sweep(0.09, 2600 + Math.random() * 1200, 3400, 0.04, 'sine', 0.01), 0.06, Math.floor(Math.random() * 7.7 * SR)); return norm(loopify(x), 0.4); },
  vox1: () => norm(formant(0.15, 150, 142, [[620, 1], [1150, 0.6], [2500, 0.2]], 4, 0.02), 0.6),
  vox2: () => norm(formant(0.13, 158, 146, [[420, 1], [1900, 0.5], [2600, 0.2]], 4, 0.02), 0.6),
  vox3: () => norm(formant(0.18, 146, 128, [[480, 1], [860, 0.7], [2400, 0.15]], 4, 0.02), 0.6),
  sting_win: () => { const x = buf(3); [0, 4, 7, 12].forEach((s, i) => mixIn(x, bells(2.4, [[146.83 * 2 ** (s / 12), 1, 0.9], [293.66 * 2 ** (s / 12), 0.5, 0.6]]), 0.5, Math.floor(i * 0.16 * SR))); mixIn(x, sweep(0.5, 150, 60, 0.18), 0.8); return norm(x, 0.7); },
  sting_lose: () => { const x = buf(3); [[0, 0], [-1, 0.45], [-4, 0.95]].forEach(([s, t]) => mixIn(x, bells(2, [[146.83 * 2 ** (s / 12), 1, 0.8], [73.4 * 2 ** (s / 12), 0.8, 1]]), 0.6, Math.floor(t * SR))); mixIn(x, sweep(1, 80, 30, 0.4), 0.7); return norm(x, 0.7); },
  // music hits
  m_doum: () => norm(mixIn(sweep(0.5, 150, 70, 0.18), lp(noise(0.05, 0.01), 500), 0.3), 0.9),
  m_tek: () => norm(mixIn(bp(noise(0.08, 0.02), 3500, 1.5), bells(0.08, [1900, 2700], 0.02), 0.6), 0.6),
  heart: () => { const x = buf(0.9); mixIn(x, sweep(0.18, 70, 38, 0.07), 1); mixIn(x, sweep(0.16, 64, 36, 0.06), 0.7, Math.floor(0.26 * SR)); return norm(lp(x, 300), 0.9); },
  drip: () => { const x = buf(0.6); mixIn(x, sweep(0.12, 900, 2400, 0.04), 0.8); mixIn(x, bells(0.5, [[1320, 0.3, 0.2]]), 1, Math.floor(0.05 * SR)); return norm(x, 0.45); },
  whoosh: () => { const x = noise(1.6, 0.6, 0.9); bp(x, 700, 0.5); return norm(x, 0.7); },
  ricochet: () => { const x = sweep(0.5, 5200, 1400, 0.18, 'sine'); mixIn(x, hp(noise(0.02, 0.006), 3000), 0.8); mixIn(x, bells(0.4, [2900, 4100], 0.1), 0.4); return norm(x, 0.7); },
  m_ka: () => norm(bp(noise(0.06, 0.012), 2500, 2), 0.4),
  m_kick: () => norm(sat(mixIn(sweep(0.4, 140, 42, 0.12), hp(noise(0.01, 0.002), 2000), 0.3), 2), 0.9),
  m_snare: () => norm(mixIn(bp(noise(0.25, 0.08), 1800, 0.6), sweep(0.1, 250, 180, 0.04), 0.5), 0.7),
};

const HIJAZ = [0, 1, 4, 5, 7, 8, 10]; // D Eb F# G A Bb C
const note = (deg, oct = 0) => 146.83 * 2 ** ((HIJAZ[((deg % 7) + 7) % 7] + 12 * (oct + Math.floor(deg / 7))) / 12);
// maqamat (semitones; Bayati has its quarter tone) and one musical identity per place: tempo, mode, metre,
// percussion pattern, timbres. Same three layers everywhere (calm / tense / fight) so the mix logic is shared.
const MODES = { hijaz: HIJAZ, nahawand: [0, 2, 3, 5, 7, 8, 11], rast: [0, 2, 3.5, 5, 7, 9, 10.5], kurd: [0, 1, 3, 5, 7, 8, 10], bayati: [0, 1.5, 3, 5, 7, 8, 10], saba: [0, 1.5, 3, 4, 7, 8, 10], whole: [0, 2, 4, 6, 8, 10, 11] };
export const STYLES = {
  d1: { name: 'السوق: مقسوم، حجاز', bpm: 104, mode: 'hijaz', root: 146.83, n: 16, perc: { 0: 'm_doum', 3: 'm_tek', 6: 'm_tek', 8: 'm_doum', 10: 'm_tek', 14: 'm_tek' }, ka: 1, pluck: 'triangle', kicks: [0, 4, 8, 12], snares: [4, 12], chords: [[0, 4], [3, 7], [-1, 4], [0, 4]], pad: 0.06 },
  d2: { name: 'الأوبرا: فالس، نهاوند', bpm: 88, mode: 'nahawand', root: 130.81, n: 12, perc: { 0: 'm_doum', 4: 'm_tek', 8: 'm_tek' }, pluck: 'sine', bell: 1, kicks: [0], snares: [4, 8], chords: [[0, 4], [5, 2], [3, 0], [4, 1]], pad: 0.08, padType: 'triangle' },
  d3: { name: 'الميناء: صعيدي، راست', bpm: 116, mode: 'rast', root: 164.81, n: 16, perc: { 0: 'm_doum', 2: 'm_doum', 6: 'm_tek', 8: 'm_doum', 12: 'm_tek', 14: 'm_tek' }, pluck: 'square', kicks: [0, 6, 8], snares: [4, 12], chords: [[0, 4], [3, 5], [4, 1], [0, 4]], pad: 0.05 },
  d4: { name: 'البرج: إلكتروني، كرد', bpm: 122, mode: 'kurd', root: 138.59, n: 16, perc: { 0: 'm_ka', 4: 'm_ka', 8: 'm_ka', 12: 'm_ka', 14: 'm_tek' }, arp: 1, pluck: 'sine', kicks: [0, 4, 8, 12], snares: [4, 12], chords: [[0, 2], [5, 0], [3, 5], [4, 6]], pad: 0.05 },
  d5: { name: 'النظام: سباعي، صبا', bpm: 98, mode: 'saba', root: 123.47, n: 14, perc: { 0: 'm_doum', 4: 'm_tek', 7: 'm_doum', 10: 'm_tek', 12: 'm_tek' }, glitch: 1, arp: 1, pluck: 'sawtooth', kicks: [0, 7], snares: [4, 10], chords: [[0, 3], [1, 4], [2, 5], [0, 3]], pad: 0.08 },
  base: { name: 'المقر: هادئ، بياتي', bpm: 90, mode: 'bayati', root: 146.83, n: 16, perc: { 0: 'm_doum', 6: 'm_tek', 8: 'm_tek', 12: 'm_doum' }, pluck: 'triangle', kicks: [0, 8], snares: [4, 12], chords: [[0, 4], [3, 6], [2, 4], [0, 4]], pad: 0.07 },
  scav: { name: 'المدينة ليلًا: بطيء، كرد', bpm: 72, mode: 'kurd', root: 123.47, n: 16, perc: { 0: 'm_doum', 10: 'm_ka' }, pluck: 'sine', kicks: [0, 6, 8], snares: [4, 12], chords: [[0, 4], [5, 2], [3, 0], [1, 5]], pad: 0.075, padType: 'triangle' },
  night: { name: 'الليل: حجاز سريع', bpm: 112, mode: 'hijaz', root: 138.59, n: 16, perc: { 0: 'm_doum', 3: 'm_tek', 6: 'm_doum', 8: 'm_doum', 11: 'm_tek', 14: 'm_tek' }, ka: 1, pluck: 'square', kicks: [0, 4, 8, 12], snares: [4, 12], chords: [[0, 4], [1, 5], [-1, 4], [0, 4]], pad: 0.06 },
};
const styleFor = (lv) => (STYLES[lv] ? lv : lv === 'day' || lv === 'raid' ? 'night' : 'd1');

export class Audio {
  constructor(data) { this.D = data; this.buffers = {}; this.voices = {}; this.ready = false; this.intensity = 0; this.int = [0, 0, 0]; this.muted = false; this.vol = { master: 0.8, sfx: 1, music: 0.55 }; this.styleId = 'd1'; this.S = STYLES.d1; this.fileL = [null, null, null]; }
  async init() {
    if (this.ctx) return;
    const C = this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.master = C.createGain(); this.master.gain.value = this.vol.master;
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    this.master.connect(comp).connect(C.destination);
    this.sfx = C.createGain(); this.sfx.gain.value = this.vol.sfx; this.sfx.connect(this.master);
    this.mus = C.createGain(); this.mus.gain.value = this.vol.music; this.mus.connect(this.master);
    // simple reverb send (procedural impulse) for space
    this.rev = C.createConvolver(); const L = SR * 1.6, ir = C.createBuffer(2, L, SR);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < L; i++) d[i] = rnd() * Math.pow(1 - i / L, 3); }
    this.rev.buffer = ir; this.revG = C.createGain(); this.revG.gain.value = 0.22; this.rev.connect(this.revG).connect(this.master);
    for (const [k, f] of Object.entries(R)) { const x = f(); const b = C.createBuffer(1, x.length, SR); b.copyToChannel(x, 0); this.buffers[k] = b; }
    await this.loadSlots();
    this.ready = true; this.startMusic();
  }
  // slot files override procedural sounds when "use": true
  async loadSlots() {
    const S = this.D.slots?.sounds || {};
    await Promise.all(Object.entries(S).filter(([, s]) => s.use && s.file).map(async ([id, s]) => {
      try { const r = await fetch(s.file); this.buffers[id] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('slot sound', id, e); }
    }));
  }
  resume() { this.ctx?.resume(); }
  setListener(cam) {
    if (!this.ctx) return; const L = this.ctx.listener, p = cam.position, t = this.ctx.currentTime;
    const f = [-Math.sin(cam.rotation.y), 0, -Math.cos(cam.rotation.y)];
    if (L.positionX) { L.positionX.setTargetAtTime(p.x, t, 0.01); L.positionY.setTargetAtTime(p.y, t, 0.01); L.positionZ.setTargetAtTime(p.z, t, 0.01); L.forwardX.setTargetAtTime(f[0], t, 0.01); L.forwardY.setTargetAtTime(0, t, 0.01); L.forwardZ.setTargetAtTime(f[2], t, 0.01); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f[0], 0, f[2], 0, 1, 0); }
  }
  // play a sound: pos = world position or null (2D). o: {vol, rate, var, rev, max}
  play(id, pos = null, o = {}) {
    if (!this.ready || this.muted) return null;
    const b = this.buffers[id]; if (!b) return null;
    const C = this.ctx, list = (this.voices[id] ||= []);
    const max = o.max ?? 6; while (list.length >= max) { try { list.shift().stop(); } catch { } }
    const s = C.createBufferSource(); s.buffer = b; s.playbackRate.value = (o.rate || 1) * (1 + rnd(o.var ?? 0.06));
    const g = C.createGain(); g.gain.value = o.vol ?? 1;
    s.connect(g);
    let out = g;
    if (pos) { const p = C.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = o.ref ?? 3; p.rolloffFactor = 1.1; p.maxDistance = 200; p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; g.connect(p); out = p; }
    out.connect(this.sfx); if (o.rev !== 0) { const rs = C.createGain(); rs.gain.value = o.rev ?? 0.5; out.connect(rs).connect(this.rev); }
    s.start(); list.push(s); s.onended = () => { const i = list.indexOf(s); if (i >= 0) list.splice(i, 1); };
    return s;
  }
  loop(id, vol = 0.5) { if (!this.ready) return null; const C = this.ctx, s = C.createBufferSource(); s.buffer = this.buffers[id]; s.loop = true; const g = C.createGain(); g.gain.value = vol; s.connect(g).connect(this.sfx); s.start(); return { s, g }; }
  // ambience bed: one loop per place, crossfaded; rain under everything in the open
  amb(id, vol = 0.5) {
    if (!this.ready) return; const C = this.ctx, t = C.currentTime;
    if (this.ambCur?.id === id) return;
    if (this.ambCur) { const o = this.ambCur; o.g.gain.setTargetAtTime(0, t, 0.8); setTimeout(() => { try { o.s.stop(); } catch { } }, 4000); }
    if (!this.buffers[id]) { this.ambCur = null; return; }
    const L = this.loop(id, 0); L.g.gain.setTargetAtTime(vol, t, 1.0); this.ambCur = { id, ...L };
  }
  rain(on, vol = 0.32) { if (!this.ready) return; if (on && !this.rainL) { this.rainL = this.loop('rain_loop', 0); this.rainL.g.gain.setTargetAtTime(vol, this.ctx.currentTime, 1.5); } else if (this.rainL) this.rainL.g.gain.setTargetAtTime(on ? vol : 0, this.ctx.currentTime, 0.8); }
  stopBeds() { for (const L of [this.ambCur, this.rainL]) { try { L?.s.stop(); } catch { } } this.ambCur = null; this.rainL = null; }
  // ---------------- adaptive music (maqsum: DOUM tek - tek DOUM - tek -)
  startMusic() {
    const C = this.ctx; this.step = 0; this.next = C.currentTime + 0.1; this.bar = 0;
    this.layer = [C.createGain(), C.createGain(), C.createGain()]; this.layer.forEach((g, i) => { g.gain.value = i === 0 ? 1 : 0; g.connect(this.mus); });
    this.padOsc(); this.setStyle(this.styleId, true);
    this.timer = setInterval(() => this.schedule(), 25);
  }
  padOsc() {
    const C = this.ctx; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 0.7; const g = C.createGain(); g.gain.value = 0.06; f.connect(g).connect(this.layer[0]);
    this.pad = [0, 4, 7].map((deg, i) => { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = note(deg, -1); o.detune.value = (i - 1) * 7; o.connect(f); o.start(); return o; });
    this.padF = f; this.padG = g;
  }
  note(deg, oct = 0) { const M = MODES[this.S.mode] || HIJAZ; return this.S.root * 2 ** ((M[((deg % 7) + 7) % 7] + 12 * (oct + Math.floor(deg / 7))) / 12); }
  // the music of a place (d1..d5, base, night). A music slot with "use": true replaces that layer's synth with its file.
  setStyle(lv, force = false) {
    const id = styleFor(lv); if (id === this.styleId && !force) return; this.styleId = id; this.S = STYLES[id];
    if (!this.ctx || !this.layer) return;
    const t = this.ctx.currentTime; this.step = 0; this.next = Math.max(this.next, t + 0.05);
    this.pad.forEach((o) => { o.type = this.S.padType || 'sawtooth'; }); this.padG.gain.setTargetAtTime(this.S.pad, t, 0.5);
    for (const L of this.fileL) { try { L?.s.stop(); } catch { } } this.fileL = [null, null, null];
    const M = this.D.slots?.music || {};
    ['calm', 'tense', 'fight'].forEach(async (layer, i) => {
      const sl = M[`${id}_${layer}`]; if (!sl?.use || !sl.file) return;
      try {
        const r = await fetch(sl.file), b = await this.ctx.decodeAudioData(await r.arrayBuffer()); if (this.styleId !== id) return;
        const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true; src.connect(this.layer[i]); src.start(); this.fileL[i] = { s: src };
      } catch (e) { console.warn('music slot', id, layer, e); }
    });
  }
  // the hook's silence: music, rain and the place's bed drop out; one-off sounds still play
  hush(on) {
    if (!this.ready) return; const t = this.ctx.currentTime;
    this.mus.gain.setTargetAtTime(on ? 0 : this.vol.music, t, on ? 0.05 : 0.6);
    if (this.rainL) this.rainL.g.gain.setTargetAtTime(on ? 0 : 0.32, t, on ? 0.05 : 0.8);
    if (this.ambCur) this.ambCur.g.gain.setTargetAtTime(on ? 0 : 0.5, t, on ? 0.05 : 0.8);
  }
  hit(id, t, g, layer, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = this.buffers[id]; s.playbackRate.value = rate; const gn = this.ctx.createGain(); gn.gain.value = g; s.connect(gn).connect(this.layer[layer]); s.start(t); }
  tone(f, t, d, g, layer, type = 'sawtooth', cut = 1200) { const C = this.ctx, o = C.createOscillator(), gn = C.createGain(), fl = C.createBiquadFilter(); o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cut; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(fl).connect(gn).connect(this.layer[layer]); o.start(t); o.stop(t + d + 0.05); }
  schedule() {
    const C = this.ctx; if (!C || C.state !== 'running') return;
    const S = this.S, spb = 60 / S.bpm / 4; // 16th
    // crossfade layers toward intensity
    for (let i = 0; i < 3; i++) { const want = i <= this.intensity ? 1 : 0; this.layer[i].gain.setTargetAtTime(want * (i === 2 ? 0.9 : 1), C.currentTime, 1.2); }
    const F = this.fileL;
    while (this.next < C.currentTime + 0.12) {
      const n = S.n, s = this.step % n, t = this.next, bar = Math.floor(this.step / n);
      const chord = S.chords[bar % S.chords.length];
      if (s === 0) this.pad.forEach((o, i) => o.frequency.setTargetAtTime(this.note(chord[0] + i * 2, -1), t, 0.3));
      if (!F[0]) { // calm: sparse plucks (oud, or bells at the opera)
        if ((s === 0 || s === Math.round(n * 0.625)) && Math.random() < 0.7) this.tone(this.note(chord[0] + [0, 2, 4, 1][Math.floor(Math.random() * 4)], 1), t, S.bell ? 1.6 : 0.6, S.bell ? 0.045 : 0.05, 0, S.pluck, S.bell ? 4500 : 2500);
      }
      if (!F[1]) { // tense: the place's rhythm, an arpeggio in the glass and the core, glitches in the core
        const p = S.perc[s]; if (p) this.hit(p, t, p === 'm_doum' ? 0.7 : 0.4, 1, 1 + rnd(0.02));
        if (S.ka && s % 2 === 1 && Math.random() < 0.4) this.hit('m_ka', t, 0.25, 1);
        if (S.arp && s % 2 === 0) this.tone(this.note(chord[(s / 2) % 2] + [0, 2, 4, 7][(s / 2) % 4], 1), t, spb * 1.6, 0.03, 1, 'sine', 3200);
        if (S.glitch && Math.random() < 0.1) this.hit('m_ka', t, 0.3, 1, 2 + Math.random() * 2);
      }
      if (!F[2]) { // fight: kick + snare + bass ostinato + stabs
        if (S.kicks.includes(s)) this.hit('m_kick', t, 0.8, 2);
        if (S.snares.includes(s)) this.hit('m_snare', t, 0.5, 2);
        if (s % 2 === 0) this.tone(this.note(chord[0] + (s % 8 === 6 ? 1 : 0), -2), t, spb * 1.8, 0.11, 2, 'sawtooth', 500);
        if ((s === 2 || s === 7 || s === 11) && bar % 2 === 1) this.tone(this.note(chord[1] + [0, 1, 2, -1][s % 4], 1), t, 0.25, 0.06, 2, S.bell ? 'triangle' : 'square', 1800);
      }
      this.next += spb; this.step++;
    }
  }
  setIntensity(i) { this.intensity = i; }
  setVolume(k, v) { this.vol[k] = v; ({ master: this.master, sfx: this.sfx, music: this.mus })[k]?.gain && (({ master: this.master, sfx: this.sfx, music: this.mus })[k].gain.value = v); }
}
