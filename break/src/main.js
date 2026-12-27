// Boot + game loop. Fixed 60 Hz simulation, render every frame with interpolation.
// The title screen is live: a bot fights in the arena behind the menu (no static images).
import { Gfx, THREE, FX as PFX } from './render/gfx.js';
import { loadData, browserReader } from './core/data.js';
import { Sim } from './core/sim.js';
import { Bot } from './core/bot.js';
import { WorldView } from './render/world.js';
import { Actors } from './render/actors.js';
import { FX } from './render/fx.js';
import { View } from './render/view.js';
import { Hud } from './ui/hud.js';
import { Input } from './input/input.js';
import { Audio } from './audio/audio.js';
import { Menu } from './ui/menu.js';

const qs = new URLSearchParams(location.search);
const G = window.G = { ready: false, qs };
const STEP = 1 / 60;
const bootBar = document.querySelector('#boot .bar i');
const progress = (k) => { if (bootBar) bootBar.style.width = (k * 100).toFixed(0) + '%'; };

class Game {
  constructor(gfx, data, audio, input, o) {
    this.gfx = gfx; this.D = data; this.audio = audio; this.input = input; this.o = o;
    this.sim = new Sim(data, { seed: o.seed ?? (Math.random() * 1e6 | 0), difficulty: o.diff || 'normal', level: o.level || 'arena', god: qs.has('god'), unlockAll: qs.has('all') });
    this.pid = this.sim.addPlayer('p1', o.char || 'layla');
    this.bots = [];
    if (o.attract || o.bot) this.bots.push(new Bot(this.sim, this.pid, { skill: 0.75 }));
    for (let i = 1; i < (o.players || 1); i++) { const id = this.sim.addPlayer('bot' + i); this.bots.push(new Bot(this.sim, id, { skill: 0.7 })); }
    this.world = new WorldView(gfx, this.sim);
    this.actors = new Actors(gfx, this.sim);
    this.fx = new FX(gfx, this.sim, this.actors);
    this.view = new View(gfx, this.sim, this.pid, data);
    this.view.vm.visible = !o.attract;
    this.hud = o.attract ? null : new Hud(document.getElementById('hudroot'), this.sim, this.pid, data);
    this.acc = 0; this.t = 0; this.hitstop = 0; this.slowmo = 0; this.pend = {}; this.hurt = 0; this.orbit = 0;
    const P = this.sim.player(this.pid); input.yaw = P.body.yaw; input.pitch = 0;
    this.fireLoop = null;
  }
  dispose() {
    const s = this.gfx.scene;
    for (const o of [...s.children]) if (o !== this.gfx.cam) s.remove(o);
    this.gfx.cam.remove(this.view.vm); this.fireLoop?.s.stop();
  }
  tick(dt) {
    const sim = this.sim;
    // inputs: local player (human) or bots
    for (const b of this.bots) sim.input(b.id, b.think(STEP));
    if (!this.o.attract && !this.o.bot) {
      const inp = this.forced ? { ...this.forced, yaw: this.input.yaw, pitch: this.input.pitch } : this.input.read(STEP);
      for (const k of ['wslot', 'next', 'prev']) if (this.pend[k] != null) { inp[k] = this.pend[k]; delete this.pend[k]; }
      sim.input(this.pid, inp);
    }
    for (const P of sim.players) P.body._pp = [...P.body.p];
    for (const e of sim.enemies) e._pp = [...e.body.p];
    sim.step(STEP);
    for (const ev of sim.drainEvents()) this.react(ev);
  }
  frame(dt) {
    this.t += dt;
    const scale = this.hitstop > 0 ? 0.06 : this.slowmo > 0 ? 0.35 : 1;
    this.hitstop -= dt; this.slowmo -= dt;
    if (!this.paused) {
      this.acc += dt * scale; let n = 0;
      while (this.acc >= STEP && n < 5) { this.tick(STEP); this.acc -= STEP; n++; }
      if (n === 5) this.acc = 0;
    }
    const alpha = Math.min(1, this.acc / STEP);
    const P = this.sim.player(this.pid);
    let look = { yaw: this.input.yaw, pitch: this.input.pitch };
    if (this.o.attract) { // orbit camera around the action
      this.orbit += dt * 0.07; const r = 16;
      this.gfx.cam.position.set(Math.cos(this.orbit) * r, 7 + Math.sin(this.t * 0.2) * 1.5, Math.sin(this.orbit) * r);
      this.gfx.cam.lookAt(P.body.p[0] * 0.5, 1.5, P.body.p[2] * 0.5);
    } else {
      if (this.o.bot) look = { yaw: P.body.yaw, pitch: P.body.pitch };
      this.view.update(dt, alpha, look);
    }
    this.actors.update(dt, alpha, this.gfx.cam.position);
    this.projectiles();
    this.fx.update(dt, this.gfx.cam);
    this.world.update(dt, this.t);
    this.hud?.update(dt);
    // post: hurt, low hp desaturation, power tint
    const hpk = P.alive ? P.hp / P.maxHp : 0;
    this.hurt = Math.max(0, this.hurt - dt * 1.8);
    PFX.hurt.value = Math.min(1, this.hurt + (hpk < 0.35 ? (0.35 - hpk) * 1.6 : 0) + (P.heat >= 1 ? 0.4 + Math.sin(this.t * 20) * 0.15 : 0));
    PFX.sat.value += ((P.alive ? 0.75 + hpk * 0.3 : 0.1) - PFX.sat.value) * Math.min(1, dt * 4);
    PFX.power.value = Math.max(0, PFX.power.value - dt * 2);
    PFX.flash.value = Math.max(0, PFX.flash.value - dt * 3);
    // music intensity: fight when aware enemies are near, tense when enemies exist
    if (this.audio.ready) {
      this.audio.setListener(this.gfx.cam);
      const act = this.sim.activity();
      this.audio.setIntensity(act === 'combat' ? 2 : this.sim.enemies.some((e) => e.alive) ? 1 : 0);
      const burning = this.sim.enemies.filter((e) => e.alive && e.st.burn > 0).length + this.sim.zones.filter((z) => z.kind === 'burn' || z.kind === 'fire').length;
      if (burning && !this.fireLoop) this.fireLoop = this.audio.loop('fire_loop', 0);
      if (this.fireLoop) this.fireLoop.g.gain.setTargetAtTime(Math.min(0.5, burning * 0.12), this.audio.ctx.currentTime, 0.3);
    }
  }
  projectiles() {
    for (const p of this.sim.proj) {
      if (p.owner === 'enemy') {
        const col = p.kind === 'snipe' ? [1, 0.2, 0.15] : p.kind === 'firebomb' ? [1, 0.5, 0.1] : [1, 0.25, 0.2];
        const sp = Math.hypot(...p.v) || 1;
        this.fx.spark.add({ p: [...p.p], v: p.v.map((x) => x * 0.001), life: 0.017, t: 0, s0: 0.07, s1: 0.07, stretch: 0, c: col, a: 2 });
        this.fx.spark.add({ p: [p.p[0] - p.v[0] / sp * 0.6, p.p[1] - p.v[1] / sp * 0.6, p.p[2] - p.v[2] / sp * 0.6], v: p.v.map((x) => x / sp * 30), life: 0.017, t: 0, s0: 0.04, s1: 0.04, stretch: 0.04, c: col, a: 1.5 });
      }
    }
  }
  // sim events -> sound, effects, camera, HUD
  react(ev) {
    const A = this.audio, F = this.fx, me = ev.who === this.pid;
    this.view.onEvent(ev); this.hud?.onEvent(ev); this.actors.onEvent(ev);
    const W = ev.w ? this.sim.W[ev.w] : null;
    switch (ev.t) {
      case 'shot': {
        A.play('wpn_' + ev.w, me ? null : ev.p, { vol: me ? 0.9 : 0.8, var: 0.05, max: 4 });
        if (ev.w === 'roar') setTimeout(() => A.play('wpn_roar_pump', me ? null : ev.p, { vol: 0.6 }), 330);
        const from = me && !this.o.attract && !this.o.bot ? this.view.muzzleW.toArray() : [ev.p[0], ev.p[1] - 0.15, ev.p[2]];
        for (const e of ev.ends) F.tracer(from, e, W.tracer === 'pellet' ? [1, 0.75, 0.45] : [1, 0.85, 0.6], W.tracer === 'pellet' ? 0.012 : 0.02, 0.05);
        F.flashLight(from, 0xffb070, W.id === 'roar' ? 40 : 18, 9, 0.06);
        F.puff(from, 1, [0.6, 0.58, 0.55], 0.12, 0.3, 0.5);
        break;
      }
      case 'impact': {
        const metal = ev.mat === 'metal' || ev.mat === 'rail' || ev.mat === 'container';
        F.sparks(ev.p, metal ? 7 : 3, ev.n, metal ? [1, 0.8, 0.45] : [1, 0.6, 0.3], metal ? 8 : 5);
        F.puff(ev.p, 1, ev.mat === 'brick' ? [0.45, 0.25, 0.2] : ev.mat === 'crate' ? [0.45, 0.35, 0.25] : [0.55, 0.53, 0.5], 0.18, 0.5, 0.7);
        if (ev.n) F.decals.add(ev.p, ev.n, ev.w === 'roar' ? 0.06 : 0.09);
        A.play(metal ? 'impact_metal' : 'impact_concrete', ev.p, { vol: 0.35, max: 5, rev: 0.2 });
        break;
      }
      case 'hit': {
        const pp = ev.p;
        F.shards.burst(pp, [0, 0, 0], ev.head ? 4 : 2, 0.5, 0.6);
        F.glow(pp, [1, 0.3, 0.2], 0.4, 0.12);
        F.sparks(pp, 3, null, [1, 0.35, 0.25], 5);
        if (ev.who === this.pid) { A.play(ev.head ? 'headshot' : 'impact_flesh', ev.head ? null : pp, { vol: ev.head ? 0.5 : 0.6, max: 4 }); if (!ev.kill) A.play('hitmark', null, { vol: 0.35, max: 2 }); }
        break;
      }
      case 'kill': {
        const glow = new THREE.Color(this.D.enemies.list.find((x) => x.id === ev.type)?.glow || '#ff3b2f');
        F.shards.burst(ev.p, ev.v, Math.round(26 * ev.scale), 1, ev.scale);
        F.glow([ev.p[0], ev.p[1] + 1.1 * ev.scale, ev.p[2]], [glow.r, glow.g, glow.b], 1.6 * ev.scale, 0.25);
        for (let i = 0; i < 10; i++) F.add.add({ p: [ev.p[0], ev.p[1] + 1 * ev.scale, ev.p[2]], v: [(Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4], g: -1, drag: 2, life: 0.7, t: 0, s0: 0.08, s1: 0.02, c: [glow.r, glow.g, glow.b], a: 2 });
        F.puff([ev.p[0], ev.p[1] + 0.8, ev.p[2]], 3, [0.85, 0.83, 0.8], 0.35, 0.6, 0.9);
        A.play('shatter', ev.p, { vol: 0.9, max: 5 }); A.play('enemy_die', ev.p, { vol: 0.45, max: 3 });
        if (ev.by === this.pid) { this.hitstop = Math.max(this.hitstop, ev.head ? 0.05 : ev.how === 'roar' ? 0.045 : 0.03); PFX.flash.value = Math.max(PFX.flash.value, 0.03); }
        break;
      }
      case 'eshot': A.play('enemy_shot', ev.p, { vol: 0.55, max: 5 }); { const P = this.actors.map.get(ev.e); F.flashLight(ev.p, 0xff4030, 10, 6, 0.05); F.glow(ev.p, [1, 0.3, 0.2], 0.35, 0.06); } break;
      case 'alert': A.play(this.sim.enemies.find((e) => e.id === ev.e)?.type === 'brute' ? 'enemy_brute_alert' : 'enemy_alert', ev.p, { vol: 0.5, max: 2, var: 0.15 }); break;
      case 'windup': { const e = this.sim.enemies.find((x) => x.id === ev.e); if (e) A.play('windup', e.body.p, { vol: 0.5, max: 3, rate: ev.kind === 'slam' ? 0.6 : 1 }); break; }
      case 'leap': { const e = this.sim.enemies.find((x) => x.id === ev.e); if (e) A.play('enemy_runner_attack', e.body.p, { vol: 0.6, max: 3, var: 0.12 }); break; }
      case 'spawn': F.glow([ev.p[0], ev.p[1] + 1, ev.p[2]], [1, 0.3, 0.2], 1.5, 0.5); F.ring.add({ p: [ev.p[0], ev.p[1] + 0.05, ev.p[2]], v: [0, 0, 0], life: 0.6, t: 0, s0: 0.3, s1: 2.5, c: [1, 0.3, 0.2], a: 1, flat: 1 }); break;
      case 'explode': F.explosion(ev.p, ev.r, ev.how); A.play('explode', ev.p, { vol: 1, max: 4, ref: 6 }); if (ev.how === 'meteor' || ev.how === 'shatter' || ev.how === 'vacuum') PFX.flash.value = 0.15; break;
      case 'shock': F.ring.add({ p: [ev.p[0], ev.p[1] + 0.1, ev.p[2]], v: [0, 0, 0], life: 0.4, t: 0, s0: 0.5, s1: ev.r * 2, c: [1, 0.6, 0.4], a: 1.4, flat: 1 }); F.puff(ev.p, 10, [0.5, 0.48, 0.45], 0.8, 0.5, 1.2); A.play('land', ev.p, { vol: 1, rate: 0.5, ref: 8 }); break;
      case 'slam': F.shards.burst(ev.p, [0, 0, 0], 6, 0.6, 0.8); F.puff([ev.p[0], ev.p[1] + 1, ev.p[2]], 3); A.play('bowl', ev.p, { vol: 0.8 }); break;
      case 'bowl': A.play('bowl', ev.p, { vol: 0.9 }); F.shards.burst(ev.p, [0, 0, 0], 5, 0.6, 0.8); break;
      case 'thud': if (ev.big) { F.puff(ev.p, 4, [0.5, 0.48, 0.45], 0.5, 0.4, 1); A.play('land', ev.p, { vol: 0.8, rate: 0.7 }); } break;
      case 'ignite': F.glow([ev.p[0], ev.p[1] + 1, ev.p[2]], [1, 0.45, 0.1], 1.4, 0.3); A.play('power_burn', ev.p, { vol: 0.25, rate: 1.6, max: 3 }); break;
      case 'rulekill': break;
      case 'power': { A.play('power_' + ev.id, ev.p, { vol: 1, ref: 8 }); const c = new THREE.Color(this.D.powers.list.find((p) => p.id === ev.id)?.color || '#fff'); F.ring.add({ p: [ev.p[0], ev.p[1] + 0.1, ev.p[2]], v: [0, 0, 0], life: 0.5, t: 0, s0: 0.5, s1: ev.r * 2.2, c: [c.r, c.g, c.b], a: 2, flat: 1 }); if (me) { PFX.power.value = 1; PFX.powerCol.value.copy(c); } break; }
      case 'combo': A.play('combo', null, { vol: 0.8 }); PFX.flash.value = 0.2; this.slowmo = 0.45; F.glow([ev.p[0], ev.p[1] + 1, ev.p[2]], [1, 0.9, 0.7], 3, 0.4); break;
      case 'step': if (me) A.play('step', null, { vol: 0.22, var: 0.15, max: 2, rev: 0 }); break;
      case 'jump': case 'djump': if (me) A.play('jump', null, { vol: 0.4, max: 2 }); break;
      case 'land': if (me) A.play('land', null, { vol: Math.min(0.9, ev.v / 12), max: 2 }); break;
      case 'slide': if (me) A.play('slide', null, { vol: 0.5, max: 1 }); break;
      case 'dash': if (me) A.play('dash', null, { vol: 0.6, max: 2 }); break;
      case 'mantle': if (me) A.play('mantle', null, { vol: 0.5 }); break;
      case 'pdmg': if (me) { this.hurt = Math.min(1, this.hurt + ev.dmg / 30); A.play('hurt', null, { vol: Math.min(0.8, 0.3 + ev.dmg / 30), max: 2 }); } break;
      case 'pdeath': if (me) A.play('pdeath', null, { vol: 0.9 }); break;
      case 'revive': A.play('revive', null, { vol: 0.6 }); break;
      case 'reload': if (me) A.play(ev.w === 'roar' ? 'wpn_roar_reload' : 'wpn_knock_reload', null, { vol: 0.6, rev: 0 }); break;
      case 'shell': if (me) A.play('wpn_roar_reload', null, { vol: 0.55, rev: 0 }); break;
      case 'empty': if (me) A.play('dry', null, { vol: 0.5 }); break;
      case 'switch': if (me) A.play('ui_click', null, { vol: 0.4 }); break;
      case 'pickup': if (ev.who === this.pid) A.play(ev.kind === 'shard' ? 'shard' : 'pickup', null, { vol: 0.5, max: 3, var: 0.1 }); break;
      case 'reward': A.play('reward', null, { vol: 0.8 }); PFX.flash.value = 0.12; break;
      case 'wave': A.play('wave', null, { vol: 0.6 }); break;
      case 'kick': if (me) { A.play('kick_boot', null, { vol: 0.8 }); if (ev.hit) this.hitstop = 0.06; } break;
      case 'rulewarn': if (me) A.play('rule_warn', null, { vol: 0.7 }); break;
      case 'block': F.sparks(ev.p || [0, 0, 0], 8, null, [1, 0.85, 0.5], 9); A.play('impact_metal', ev.p, { vol: 0.6 }); break;
      case 'propbreak': if (ev.kind !== 'barrel') { F.puff(ev.p, 4, [0.45, 0.35, 0.25], 0.5, 0.5, 1); A.play('impact_concrete', ev.p, { vol: 0.8, rate: 0.6 }); } break;
      case 'prophit': F.sparks([ev.p[0], ev.p[1] + 0.5, ev.p[2]], 4, null, [1, 0.7, 0.3], 6); break;
    }
  }
}

async function boot() {
  progress(0.1);
  const gfx = G.gfx = await new Gfx().init(document.getElementById('c'), qs.get('q') || localStorage.getItem('q') || 'auto');
  progress(0.3);
  const data = G.data = await loadData(browserReader());
  progress(0.5);
  const input = G.input = new Input(gfx.r.domElement, { sens: +(localStorage.getItem('sens') || 1) });
  const audio = G.audio = new Audio(data);
  const menu = G.menu = new Menu(document.getElementById('ui'), { gfx, audio, input });
  let game = null;
  const start = (o) => { if (game) game.dispose(); game = G.game = new Game(gfx, data, audio, input, o); return game; };
  start({ attract: true, seed: 7 });
  progress(0.9);
  // compile shaders before showing anything
  try { await gfx.r.compileAsync?.(gfx.scene, gfx.cam); } catch { }
  progress(1);
  document.getElementById('boot').classList.add('gone');
  menu.onPlay = async (o) => {
    try { await audio.init(); audio.resume(); } catch (e) { console.warn('audio', e); }
    start({ ...o }); menu.hideAll(); input.lock(); game.paused = false;
  };
  menu.onResume = () => { input.lock(); game.paused = false; menu.hideAll(); };
  menu.onQuit = () => { start({ attract: true, seed: 7 }); menu.title(); };
  input.onUnlock = () => { if (game && !game.o.attract && !game.o.bot) { game.paused = true; menu.pause(); } };
  input.onPause = input.onUnlock;
  if (qs.has('play') || qs.has('bot')) { // tools: start straight into the game (bot drives the player)
    if (!qs.has('nosound')) await audio.init().catch(() => { });
    start({ bot: qs.has('bot'), seed: +(qs.get('seed') || 3), players: +(qs.get('players') || 1) }); menu.hideAll();
  } else menu.title();
  G.ready = true;
  let last = performance.now();
  const loop = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    game.frame(dt); gfx.render();
    if (G.statsCb) G.statsCb(gfx.stats());
  };
  if (!qs.has('still')) gfx.r.setAnimationLoop(loop);
  // tools: advance the game by n seconds of sim time and render one frame (deterministic captures)
  G.advance = async (sec, fdt = 1 / 30) => { for (let t = 0; t < sec; t += fdt) game.frame(fdt); gfx.render(); return gfx.stats(); };
  G.shot = async () => G.gfx.capture();
  // tools: stage scenes for screenshots / tests
  G.dbg = {
    spawn: async (type, dist = 6, ang = 0, o = {}) => { const { spawnEnemy } = await import('./core/enemies.js'); const S = game.sim, P = S.player(game.pid), y = P.body.yaw + ang; const e = spawnEnemy(S, type, [P.body.p[0] - Math.sin(y) * dist, P.body.p[1], P.body.p[2] - Math.cos(y) * dist], { instant: true, aware: o.aware ?? true, yaw: P.body.yaw + Math.PI }); return e.id; },
    clear: () => { game.sim.enemies.length = 0; if (game.sim.director) { game.sim.director.queue = []; game.sim.director.state = 'rest'; game.sim.director.t = 999; } },
    give: async (w) => { const { giveWeapon } = await import('./core/weapons.js'); giveWeapon(game.sim, game.sim.player(game.pid), w); },
    power: (id) => { const P = game.sim.player(game.pid); P.pw[id].owned = true; P.pw[id].cd = 0; },
    place: (x, y, z, yaw = 0, pitch = 0) => { const P = game.sim.player(game.pid); P.body.p = [x, y, z]; P.body.yaw = yaw; P.body.pitch = pitch; G.input.yaw = yaw; G.input.pitch = pitch; },
    input: (inp) => { game.forced = inp; },
    freeze: (on = true) => { for (const e of game.sim.enemies) e.frozen = on; },
  };
}
boot().catch((e) => { console.error(e); G.error = e.message + '\n' + e.stack; document.getElementById('boot').innerHTML = '<div class="s" style="font:14px monospace;direction:ltr;white-space:pre-wrap;max-width:90vw">' + e.message + '\n' + e.stack + '</div>'; });
