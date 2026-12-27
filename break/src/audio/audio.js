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

const R = {
  wpn_knock: () => { const x = buf(0.5); mixIn(x, hp(noise(0.01, 0.002), 3000), 0.8); mixIn(x, sweep(0.3, 170, 50, 0.07), 1); mixIn(x, bp(noise(0.12, 0.04), 2200, 0.8), 0.9); mixIn(x, lp(noise(0.5, 0.22), 900), 0.35); return norm(sat(x, 2)); },
  wpn_roar: () => { const x = buf(1.0); mixIn(x, hp(noise(0.015, 0.004), 2000), 1); mixIn(x, sweep(0.6, 110, 32, 0.16), 1.3); mixIn(x, lp(noise(0.35, 0.09), 2500), 1.2); mixIn(x, lp(noise(1, 0.38), 500), 0.6); for (let k = 0; k < 8; k++) mixIn(x, hp(noise(0.01, 0.003), 1500), 0.3, Math.floor((0.05 + Math.random() * 0.25) * SR)); return norm(sat(x, 3)); },
  wpn_roar_pump: () => { const x = buf(0.35); mixIn(x, bells(0.08, [1300, 2400], 0.02), 0.6); mixIn(x, hp(noise(0.05, 0.015), 1500), 0.8); mixIn(x, bells(0.1, [1100, 2100], 0.025), 0.6, Math.floor(0.16 * SR)); mixIn(x, hp(noise(0.05, 0.02), 1200), 0.9, Math.floor(0.16 * SR)); return norm(x, 0.7); },
  wpn_knock_reload: () => { const x = buf(0.9); mixIn(x, bells(0.05, [1800, 3100], 0.015), 0.6, Math.floor(0.08 * SR)); mixIn(x, hp(noise(0.04, 0.01), 2000), 0.6, Math.floor(0.08 * SR)); mixIn(x, bells(0.06, [1500, 2600], 0.02), 0.9, Math.floor(0.62 * SR)); mixIn(x, hp(noise(0.05, 0.012), 1500), 0.9, Math.floor(0.62 * SR)); return norm(x, 0.6); },
  wpn_roar_reload: () => { const x = buf(0.3); mixIn(x, lp(noise(0.12, 0.05), 3000), 0.6); mixIn(x, bells(0.05, [1600, 2900], 0.015), 0.6, Math.floor(0.1 * SR)); return norm(x, 0.55); },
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
  // music hits
  m_doum: () => norm(mixIn(sweep(0.5, 150, 70, 0.18), lp(noise(0.05, 0.01), 500), 0.3), 0.9),
  m_tek: () => norm(mixIn(bp(noise(0.08, 0.02), 3500, 1.5), bells(0.08, [1900, 2700], 0.02), 0.6), 0.6),
  m_ka: () => norm(bp(noise(0.06, 0.012), 2500, 2), 0.4),
  m_kick: () => norm(sat(mixIn(sweep(0.4, 140, 42, 0.12), hp(noise(0.01, 0.002), 2000), 0.3), 2), 0.9),
  m_snare: () => norm(mixIn(bp(noise(0.25, 0.08), 1800, 0.6), sweep(0.1, 250, 180, 0.04), 0.5), 0.7),
};

const HIJAZ = [0, 1, 4, 5, 7, 8, 10]; // D Eb F# G A Bb C
const note = (deg, oct = 0) => 146.83 * 2 ** ((HIJAZ[((deg % 7) + 7) % 7] + 12 * (oct + Math.floor(deg / 7))) / 12);

export class Audio {
  constructor(data) { this.D = data; this.buffers = {}; this.voices = {}; this.ready = false; this.intensity = 0; this.int = [0, 0, 0]; this.muted = false; this.vol = { master: 0.8, sfx: 1, music: 0.55 }; }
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
  // ---------------- adaptive music (maqsum: DOUM tek - tek DOUM - tek -)
  startMusic() {
    const C = this.ctx; this.bpm = 104; this.step = 0; this.next = C.currentTime + 0.1; this.bar = 0;
    this.layer = [C.createGain(), C.createGain(), C.createGain()]; this.layer.forEach((g, i) => { g.gain.value = i === 0 ? 1 : 0; g.connect(this.mus); });
    this.padOsc();
    this.timer = setInterval(() => this.schedule(), 25);
  }
  padOsc() {
    const C = this.ctx; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 0.7; const g = C.createGain(); g.gain.value = 0.06; f.connect(g).connect(this.layer[0]);
    this.pad = [0, 4, 7].map((deg, i) => { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = note(deg, -1); o.detune.value = (i - 1) * 7; o.connect(f); o.start(); return o; });
    this.padF = f;
  }
  hit(id, t, g, layer, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = this.buffers[id]; s.playbackRate.value = rate; const gn = this.ctx.createGain(); gn.gain.value = g; s.connect(gn).connect(this.layer[layer]); s.start(t); }
  tone(f, t, d, g, layer, type = 'sawtooth', cut = 1200) { const C = this.ctx, o = C.createOscillator(), gn = C.createGain(), fl = C.createBiquadFilter(); o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cut; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(fl).connect(gn).connect(this.layer[layer]); o.start(t); o.stop(t + d + 0.05); }
  schedule() {
    const C = this.ctx; if (!C || C.state !== 'running') return;
    const spb = 60 / this.bpm / 4; // 16th
    // crossfade layers toward intensity
    for (let i = 0; i < 3; i++) { const want = i <= this.intensity ? 1 : 0; this.layer[i].gain.setTargetAtTime(want * (i === 2 ? 0.9 : 1), C.currentTime, 1.2); }
    while (this.next < C.currentTime + 0.12) {
      const s = this.step % 16, t = this.next, bar = Math.floor(this.step / 16);
      const chord = [[0, 4], [3, 7], [-1, 4], [0, 4]][bar % 4];
      if (s === 0) { this.pad.forEach((o, i) => o.frequency.setTargetAtTime(note(chord[0] + i * 2, -1), t, 0.3)); }
      // calm layer: sparse oud-like plucks + ka
      if ((s === 0 || s === 10) && Math.random() < 0.7) this.tone(note(chord[0] + [0, 2, 4, 1][Math.floor(Math.random() * 4)], 1), t, 0.6, 0.05, 0, 'triangle', 2500);
      // tense layer: maqsum on darbuka (doum . tek . . tek doum . tek . . . tek . . .)
      const pat = { 0: 'm_doum', 3: 'm_tek', 6: 'm_tek', 8: 'm_doum', 10: 'm_tek', 14: 'm_tek' };
      if (pat[s]) this.hit(pat[s], t, pat[s] === 'm_doum' ? 0.7 : 0.4, 1, 1 + rnd(0.02));
      if (s % 2 === 1 && Math.random() < 0.4) this.hit('m_ka', t, 0.25, 1);
      // fight layer: kick + snare + bass ostinato + hijaz stabs
      if (s % 4 === 0) this.hit('m_kick', t, 0.8, 2);
      if (s === 4 || s === 12) this.hit('m_snare', t, 0.5, 2);
      if (s % 2 === 0) this.tone(note(chord[0] + (s % 8 === 6 ? 1 : 0), -2), t, spb * 1.8, 0.11, 2, 'sawtooth', 500);
      if ((s === 2 || s === 7 || s === 11) && bar % 2 === 1) this.tone(note(chord[1] + [0, 1, 2, -1][s % 4], 1), t, 0.25, 0.06, 2, 'square', 1800);
      this.next += spb; this.step++;
    }
  }
  setIntensity(i) { this.intensity = i; }
  setVolume(k, v) { this.vol[k] = v; ({ master: this.master, sfx: this.sfx, music: this.mus })[k]?.gain && (({ master: this.master, sfx: this.sfx, music: this.mus })[k].gain.value = v); }
}
