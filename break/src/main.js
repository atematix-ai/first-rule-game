// Boot + game loop. Fixed 60 Hz simulation, render every frame with interpolation.
// The title screen is live: a bot fights in the arena behind the menu (no static images).
import { Gfx, THREE, FX as PFX } from './render/gfx.js';
import { setPhotoQuality, photosReady } from './render/photo.js';
import { loadData, browserReader } from './core/data.js';
import { Sim } from './core/sim.js';
import { isAuto } from './core/ease.js';
import { Bot } from './core/bot.js';
import { WorldView } from './render/world.js';
import { MissionView } from './render/missionview.js';
import { SystemView, loadSystemModel } from './render/systemview.js';
import { Lobby } from './ui/lobby.js';
import { Screens } from './ui/screens.js';
import { keep, kept } from './ui/menu.js';
import { LobbyStage, Prologue } from './render/stage.js';
import { Acted } from './render/acted.js';
import { dyeOf, fitClean } from './core/rank.js';
import * as SAVE from './ui/save.js';
import { Actors, loadActorModels } from './render/actors.js';
import { FX } from './render/fx.js';
import { View, loadHands } from './render/view.js';
import { loadBaked } from './render/baked.js';
import { Hud } from './ui/hud.js';
import { Input } from './input/input.js';
import { Touch } from './input/touch.js';
import { Soundscape } from './audio/scape.js';
import { Audio } from './audio/audio.js';
import { Menu } from './ui/menu.js';
import { Tutor } from './ui/tutor.js';
import { Tree } from './ui/tree.js';
import { Coop } from './ui/coop.js';
import { Casings } from './render/casings.js';
import { shed } from './render/lod.js';
import { ThirdCam, person, TP, setTP, swapShoulder } from './render/thirdcam.js';
import { GuardView } from './render/guards.js';
import { FAST } from './render/fast.js';
import { warm } from './render/warm.js';
import { addFits, People, loadPeople, loadWho } from './render/people.js';
import { BaseLife } from './render/baselife.js';
import { NightView } from './render/nightview.js';
import { upPanel, setUp, upList, UP } from './render/upgrades.js';
import { hdriInfo } from './render/hdri.js';
import { planarTrack } from './render/planar.js';
import { AirFX } from './render/airfx.js';
import { ScavView } from './render/scavview.js';
import { GearUI } from './ui/gearui.js';
import { DealUI } from './ui/dealui.js';
import { contractKit, contracts } from './core/endless.js';
import { gainLines, LoopUI } from './ui/loopui.js';
import { easedToday, equip, isFreed, kitFor, matesKit, placeOf, placeOpen, powersFor } from './core/daynight.js';
import { questState, tonight } from './core/story.js';
import { closeTally } from './core/jobs.js';

const qs = new URLSearchParams(location.search);
const G = window.G = { ready: false, qs };
const STEP = 1 / 60;
const bootBar = document.querySelector('#boot .bar i');
const progress = (k) => { if (bootBar) bootBar.style.width = (k * 100).toFixed(0) + '%'; };

class Game {
  constructor(gfx, data, audio, input, o) {
    this.gfx = gfx; this.D = data; this.audio = audio; this.input = input; this.o = o;
    audio.setStyle?.(o.show === 'lobby' ? 'base' : o.show ? 'scav' : o.attract ? 'd1' : o.level);
    const sv = SAVE.load();
    // online co-op: the sim is a copy filled by the server; it is drawn here but never stepped here
    this.net = o.net || null;
    this.sim = this.net ? this.net.makeReplica().sim : new Sim(data, { seed: o.seed ?? (Math.random() * 1e6 | 0), difficulty: o.diff || (o.attract || o.bot ? 'normal' : kept('diff', 'auto')), ease: o.attract ? undefined : kept('ease'), level: o.level || 'arena', god: qs.has('god'), unlockAll: qs.has('all'), space: o.space || qs.get('space') || undefined,
      ups: o.attract || o.bot ? (o.ups || []) : sv.ups, night: o.night, stage: o.stage ?? Math.max(1, SAVE.stage(sv)), day: o.day, place: o.place, scrap: o.scrap, doorBonus: o.doorBonus, extraTime: o.extraTime, hq: o.hq, quest: o.quest, contract: o.contract, freed: o.freed, eased: o.eased });
    this.pid = this.net ? this.net.pid : this.sim.addPlayer('p1', o.char || 'layla');
    if (o.kit && !this.net) equip(this.sim, this.sim.player(this.pid), o.kit, powersFor(sv.done));
    this.bots = [];
    { const c = o.char || 'layla', R = { loop: SAVE.loop(data), done: sv.done, endings: sv.endings }, f = fitClean(data, R, (sv.fits?.[c] || 'own') + '~' + (sv.dyes?.[c] || []).join('.')) || 'own' + dyeOf(data, sv.dyes?.[c]); if (!this.net && !o.attract && f !== 'own') this.sim.player(this.pid).fit = f; }
    if ((o.attract || o.bot) && !o.show) this.bots.push(new Bot(this.sim, this.pid, { skill: 0.75 }));
    const others = ['layla', 'salim', 'nour', 'yassin'].filter((c) => c !== (o.char || 'layla'));
    for (let i = 1; i < (o.players || 1); i++) { const id = this.sim.addPlayer('bot' + i, others[(i - 1) % 3]); if (o.contract?.boss) equip(this.sim, this.sim.player(id), o.kit, powersFor(sv.done)); this.bots.push(new Bot(this.sim, id, { skill: 0.7 })); }
    // the survival loop alone: friends come along, stay close, help up, and leave the choices to the player
    if (!this.net && o.mates) { for (let i = 0; i < o.mates; i++) { const id = this.sim.addPlayer('bot' + (i + 1), others[i]), M = this.sim.player(id), f = fitClean(data, { loop: SAVE.loop(data), done: sv.done, endings: sv.endings }, (sv.fits?.[others[i]] || 'own') + '~' + (sv.dyes?.[others[i]] || []).join('.')) || 'own' + dyeOf(data, sv.dyes?.[others[i]]); M.mate = true; if (f !== 'own') M.fit = f; equip(this.sim, M, matesKit(o.day || 1), powersFor(sv.done)); this.bots.push(new Bot(this.sim, id, { skill: 0.7, lead: this.pid })); } this.sim.setMods(); }
    this.world = new WorldView(gfx, this.sim);
    this.actors = new Actors(gfx, this.sim);
    this.fx = new FX(gfx, this.sim, this.actors); this.air = new AirFX(gfx, this.sim, this.world);
    this.mview = this.sim.mission ? new MissionView(gfx, this.sim, this.world, this.fx) : null;
    this.sview = this.o.level === 'd5' ? new SystemView(gfx, this.sim, this.fx) : null;
    if (!o.attract) loadWho(['layla', 'salim', 'nour', 'yassin', ...({ d3: ['abu'], d4: ['adam'], d5: ['adam'] }[o.level] || [])]); // the cast of this district's last scene
    if (!o.attract) { audio.rain(!!this.world.look.rain); this.world.onFlash = () => setTimeout(() => audio.play('thunder', null, { vol: 0.7 + Math.random() * 0.3, rate: 0.85 + Math.random() * 0.3, rev: 0.3 }), 300 + Math.random() * 1500); }
    // the friends: other players (co-op) drawn as people; the base's residents; the night's towers
    this.allies = this.net || this.sim.players.length > 1 ? new People(gfx) : null;
    this.view = new View(gfx, this.sim, this.pid, data);
    this.view.vm.visible = !o.attract; this.casings = new Casings(gfx, this.sim); this.guards = new GuardView(gfx, this.sim); this.third = o.attract ? null : new ThirdCam(gfx, this.sim, this.pid, this.view);
    this.hud = o.attract ? null : new Hud(document.getElementById('hudroot'), this.sim, this.pid, data); this.tutor = this.hud && !o.bot && !o.show && !qs.has('still') ? new Tutor(this) : null;
    if (o.level === 'base') this.base = new BaseLife(gfx, this.sim, data, this.pid, { stage: this.sim.opts.stage, char: o.char || 'layla', heard: sv.heard, onHeard: SAVE.heard, actions: o.baseActions || {}, label: o.baseLabel, wants: o.wants, onQuest: o.onQuest, hq: o.hq, people: o.people, day: o.day0, lost: o.lost });
    if (this.sim.night) this.nview = new NightView(gfx, this.sim, this.fx, audio, document.getElementById('hudroot'), this.pid);
    if (this.sim.scav && !o.show) this.scview = new ScavView(gfx, this.sim, this.fx, audio, document.getElementById('hudroot'), this.pid, this);
    this.scape = new Soundscape(this);
    if (o.show === 'lobby') this.show = new LobbyStage(gfx, this.sim); else if (o.show === 'film') { this.sim.enemies.length = 0; this.show = new Prologue(gfx, this.sim, this.fx, audio, o.film); }
    this.acc = 0; this.t = 0; this.hitstop = 0; this.slowmo = 0; this.pend = {}; this.hurt = 0; this.orbit = 0;
    const P = this.sim.player(this.pid); input.yaw = P.body.yaw; input.pitch = 0;
    this.fireLoop = null;
  }
  dispose() {
    if (!this.net && !this.o.attract && !this.o.bot && isAuto(this.sim)) keep('ease', this.sim.ease.toFixed(3)); // the next fight starts where this one left off
    const s = this.gfx.scene;
    for (const o of [...s.children]) if (o !== this.gfx.cam) s.remove(o);
    this.show?.dispose(); this.acted?.stop(); this.base?.dispose(); this.nview?.dispose(); this.scview?.dispose(); this.allies?.dispose(); this.guards.dispose(); this.third?.dispose(); if (this.hud) this.hud.extPrompt = '';
    this.gfx.cam.remove(this.view.vm); this.fireLoop?.s.stop(); this.audio.stopBeds?.(); try { this.fwLoop?.s.stop(); } catch { }
  }
  // online: read the controls, predict, send; the server does the rest
  netTick() {
    const sim = this.sim; let inp = this.netbot && this.net.rep.clock != null ? this.netbot.think(STEP) : this.forced ? { ...this.forced } : this.paused ? {} : this.input.read(STEP);
    if (this.netbot) { this.input.yaw = inp.yaw ?? this.input.yaw; this.input.pitch = inp.pitch ?? this.input.pitch; }
    if (inp.jump && sim.mission?.cine) this.skipCine();
    for (const k of ['wslot', 'next', 'prev']) if (this.pend[k] != null) { inp[k] = this.pend[k]; delete this.pend[k]; }
    inp = { ...inp, yaw: this.input.yaw, pitch: this.input.pitch }; this.lastInp = inp;
    for (const ev of this.net.tick(inp, STEP)) if (ev.quiet) this.reactQuiet(ev); else this.react(ev);
  }
  // things that happened before this player (re)joined: put the scenery and the HUD right, without the noise
  reactQuiet(ev) {
    if (ev.t === 'space') { const amb = this.sim.mission?.def?.spaces?.[ev.i]?.amb; if (amb) this.audio.amb(amb, 0.5); return; }
    if (ev.t === 'cine' && this.sim.mission?.cine?.id !== ev.id) return;
    this.hud?.onEvent(ev); this.world.onEvent(ev); this.mview?.onEvent(ev); this.sview?.onEvent(ev); if (ev.t === 'build' || ev.t === 'sbreak') this.nview?.onEvent(ev);
  }
  tick(dt) {
    const sim = this.sim; if (this.show) return; if (this.local) { if (!this.o.bot && this.input.read(STEP).jump) this.skipCine(); return; } // a staged scene: nothing in the world moves by itself
    if (this.net) { this.netTick(); return; }
    // inputs: local player (human) or bots
    for (const b of this.bots) sim.input(b.id, b.think(STEP));
    if (!this.o.attract && !this.o.bot) {
      const inp = this.forced ? { ...this.forced, yaw: this.input.yaw, pitch: this.input.pitch } : this.input.read(STEP);
      if (inp.jump && sim.mission?.cine) this.skipCine(); // gamepad A skips too
      for (const k of ['wslot', 'next', 'prev']) if (this.pend[k] != null) { inp[k] = this.pend[k]; delete this.pend[k]; }
      sim.input(this.pid, inp); this.lastInp = inp;
    }
    for (const P of sim.players) P.body._pp = [...P.body.p];
    for (const e of sim.enemies) e._pp = [...e.body.p];
    sim.step(STEP);
    for (const ev of sim.drainEvents()) this.react(ev);
  }
  frame(dt) {
    this.t += dt; this.dt = dt;
    const scale = this.net ? 1 : this.hitstop > 0 ? 0.06 : this.slowmo > 0 ? 0.35 : 1;
    this.hitstop -= dt; this.slowmo -= dt;
    if (!this.paused || this.net) {
      this.acc += dt * scale; let n = 0;
      while (this.acc >= STEP && n < (this.net ? 12 : 5)) { this.tick(STEP); this.acc -= STEP; n++; }
      if (n === (this.net ? 12 : 5)) this.acc = 0;
    }
    const alpha = Math.min(1, this.acc / STEP);
    const P = this.sim.player(this.pid);
    let look = { yaw: this.input.yaw, pitch: this.input.pitch };
    if (this.show) this.show.update(dt); else if (this.o.attract) { // orbit camera around the action
      this.orbit += dt * 0.07; const r = 16;
      this.gfx.cam.position.set(Math.cos(this.orbit) * r, 7 + Math.sin(this.t * 0.2) * 1.5, Math.sin(this.orbit) * r);
      this.gfx.cam.lookAt(P.body.p[0] * 0.5, 1.5, P.body.p[2] * 0.5);
    } else {
      if (this.o.bot) look = { yaw: P.body.yaw, pitch: P.body.pitch };
      this.view.update(dt, alpha, look);
      if (this.local && ((this.local.t += this.paused ? 0 : dt) > this.local.dur)) { const f = this.local.end; this.local = null; this.hud?.cineOn(false); f?.(); }
      if (this.local) for (const [at, who, text] of this.acted.words(this.local.id)) if (this.local.t >= at && !this.local[at]) { this.local[at] = 1; this.hud?.onEvent({ t: 'say', who, text }); }
      const C = this.sim.mission?.cine || this.local;
      this.view.vm.visible = !C && !this.sil && !this.noGun && !this.base;
      if (this.third) { this.third.alpha = alpha; this.third.update(dt, !!C || this.sil || this.noGun); }
      if (C) this.cineCam(C); else if (this.acted?.id) this.acted.stop();
      if (this.allies) this.allies.root.visible = !this.acted?.id;
    }
    this.actors.update(dt, alpha, this.gfx.cam.position);
    this.projectiles();
    this.fx.update(dt, this.gfx.cam); this.casings.update(dt); this.air.update(dt, this.gfx.cam, this.mview?.water);
    this.world.update(dt, this.t, this.gfx.cam); planarTrack(this.sim.player(this.pid)?.body, this.mview?.water, dt); this.mview?.update(dt, this.t, this.gfx.cam); this.sview?.update(dt, this.t, this.gfx.cam);
    this.input.aim = this.view.aimK || 1; if (this.hud) this.hud.scoped = this.view.hideGun;
    if (!this.local) this.base?.update(dt, this.hud, this.lastInp); this.nview?.update(dt, this.hud); this.scview?.update(dt, this.hud);
    if (!this.gpre && this.sim.scav?.task.id === 'save') { this.gpre = true; loadWho(['surv' + this.sim.scav.day % 6]); } // so the rescued person is there the moment they are freed
    if (this.sim.scav?.guest && !this.allies) this.allies = new People(this.gfx);
    if (this.sim.scav?.turned) this.turnWeather(); // (here too, for somebody who joined after it turned)
    if (this.allies) this.allies.update(dt, this.sim.players.filter((q) => q.id !== this.pid && q.alive).map((q) => person(this.sim, q, alpha)).concat(this.rescued(dt)));
    this.guards.update(dt, alpha, this.gfx.cam.position);
    if (this.net && G.coop) { G.coop.team(this, dt); if (this.hud && ((!this.nview && !this.scview) || G.coop.prompt)) this.hud.extPrompt = G.coop.prompt || ''; }
    this.hud?.update(dt, this.gfx.cam); this.tutor?.update(dt);
    // under a roof: no rain drops, muffled rain
    if (this.world.rain && (this.roofT = (this.roofT || 0) - dt) <= 0) {
      this.roofT = 0.25; const c = this.gfx.cam.position, inside = !!this.show?.dry || !!this.acted?.C || !this.sim.world.los(c.x, c.y, c.z, c.x, c.y + 40, c.z);
      if (inside !== this.inside) { this.inside = inside; this.world.rain.visible = !inside && !this.sil && !this.world.dry; if (!this.world.dry) this.audio.rain?.(true, inside ? 0.12 : 0.32); }
    }
    const F = this.sim.mission?.fw; if (this.fwLoop && F?.p) { const d = Math.hypot(F.p[0] - P.body.p[0], F.p[2] - P.body.p[2]); this.fwLoop.g.gain.setTargetAtTime(Math.max(0, 1 - d / 40) * 0.9, this.audio.ctx.currentTime, 0.2); }
    // post: hurt, low hp desaturation, power tint
    const hpk = P.alive ? P.hp / P.maxHp : 0;
    this.hurt = Math.max(0, this.hurt - dt * 1.8);
    PFX.hurt.value = Math.min(1, this.hurt + (hpk < 0.35 ? (0.35 - hpk) * 1.6 : 0) + (P.heat >= 1 ? 0.4 + Math.sin(this.t * 20) * 0.15 : 0));
    PFX.sat.value += ((P.alive ? 0.75 + hpk * 0.3 : 0.1) - PFX.sat.value) * Math.min(1, dt * 4);
    PFX.power.value = Math.max(0, PFX.power.value - dt * 2);
    PFX.flash.value = Math.max(0, PFX.flash.value - dt * 3);
    // music intensity: fight when aware enemies are near, tense when enemies exist
    if (this.audio.ready) {
      this.audio.setListener(this.gfx.cam); if (!this.o.attract && !this.paused || this.o.show === 'lobby') this.scape.update(dt);
      const act = this.sim.activity();
      this.audio.setIntensity(act === 'combat' ? 2 : this.sim.enemies.some((e) => e.alive) ? 1 : 0);
      const burning = this.sim.enemies.filter((e) => e.alive && e.st.burn > 0).length + this.sim.zones.filter((z) => z.kind === 'burn' || z.kind === 'fire').length;
      if (burning && !this.fireLoop) this.fireLoop = this.audio.loop('fire_loop', 0);
      if (this.fireLoop) this.fireLoop.g.gain.setTargetAtTime(Math.min(0.5, burning * 0.12), this.audio.ctx.currentTime, 0.3);
    }
  }
  // the person being walked home (core/guest.js), drawn from their own eased position
  rescued(dt) {
    const g = this.sim.scav?.guest; if (!g || g.state > 2) return []; const p = g.body.p, q = this.gp && Math.hypot(this.gp[0] - p[0], this.gp[2] - p[2]) < 3 ? this.gp : (this.gp = [...p]), k = Math.min(1, dt * 14); for (let i = 0; i < 3; i++) q[i] += (p[i] - q[i]) * k;
    return [{ id: 'guest', who: 'surv' + this.sim.scav.day % 6, p: q, yaw: g.body.yaw, v: g.body.v, pose: g.state === 2 ? 'down' : null, crouch: g.hp < 50 ? 0.3 : 0 }];
  }
  projectiles() {
    // pylon threads: a stream of light from the pylon's eye to each clone it protects
    if ((this.linkT = (this.linkT || 0) + 1) % 2 === 0) for (const e of this.sim.enemies) if (e.alive && e.linked?.length) for (const id of e.linked) {
      const o = this.sim.enemies.find((x) => x.id === id); if (!o?.alive) continue;
      const a = [e.body.p[0], e.body.p[1] + 2.3, e.body.p[2]], b = [o.body.p[0], o.body.p[1] + 1.1, o.body.p[2]], k = Math.random();
      this.fx.spark.add({ p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], v: [(b[0] - a[0]) * 0.8, (b[1] - a[1]) * 0.8, (b[2] - a[2]) * 0.8], life: 0.25, t: 0, s0: 0.06, s1: 0.03, stretch: 0.03, c: [0.5, 0.9, 1], a: 2 });
    }
    for (const p of this.sim.proj) {
      if (p.owner === 'enemy') {
        const col = p.kind === 'snipe' ? [1, 0.2, 0.15] : p.kind === 'firebomb' ? [1, 0.5, 0.1] : p.kind === 'needle' ? [1, 0.85, 0.25] : p.kind === 'copy' ? [0.6, 0.9, 1] : p.kind === 'note' ? [1, 0.8, 0.4] : [1, 0.25, 0.2];
        const sp = Math.hypot(...p.v) || 1;
        this.fx.spark.add({ p: [...p.p], v: p.v.map((x) => x * 0.001), life: 0.017, t: 0, s0: 0.07, s1: 0.07, stretch: 0, c: col, a: 2 });
        this.fx.spark.add({ p: [p.p[0] - p.v[0] / sp * 0.6, p.p[1] - p.v[1] / sp * 0.6, p.p[2] - p.v[2] / sp * 0.6], v: p.v.map((x) => x / sp * 30), life: 0.017, t: 0, s0: 0.04, s1: 0.04, stretch: 0.04, c: col, a: 1.5 });
      }
    }
  }
  // live cinematic: camera rails from data/cines.json, over the running world
  cineCam(C) {
    if (C === this.local) { this.acted.update(this.dt || 1 / 60, C); return; }
    const def = this.D.cines?.[C.id]; if (!def) return;
    let t = C.t, sh = def.shots[0];
    for (const s of def.shots) { sh = s; if (t <= s.dur) break; t -= s.dur; }
    const k = Math.min(1, t / sh.dur), e = k * k * (3 - 2 * k), L = (a, b) => a.map((v, i) => v + ((b || a)[i] - v) * e);
    const cam = this.gfx.cam; this.acted ||= new Acted(this.gfx, this.world, this.fx, this.audio, this.D, this.o.char);
    if (this.acted.update(this.dt || 1 / 60, C)) void 0; else if (sh.orbit) { const O = sh.orbit, a = O.a0 + (O.a1 - O.a0) * e; cam.position.set(O.c[0] + Math.cos(a) * O.r, O.y0 + (O.y1 - O.y0) * e, O.c[2] + Math.sin(a) * O.r); }
    else cam.position.set(...L(sh.from, sh.to));
    if (!this.acted.id) { const lk = L(sh.look, sh.lookTo); cam.lookAt(lk[0], lk[1], lk[2]); }
    // timed effects (the hook): black, hush, sounds, shake, shots and ricochets, light flashes
    C.done ||= {};
    (def.fx || []).forEach(([at, kind, a, b], i) => {
      if (C.t < at || C.done[i]) return; C.done[i] = 1; const A = this.audio, F = this.fx, H = this.hud;
      if (kind === 'black') H?.black?.(a);
      else if (kind === 'hush') A.hush?.(!!a);
      else if (kind === 'sound') A.play(a, b || null, { vol: 1 });
      else if (kind === 'shake') C.shake = a;
      else if (kind === 'shot') { F.tracer(a, b, [1, 0.35, 0.25], 0.05, 0.25); A.play('enemy_shot', a, { vol: 1 }); }
      else if (kind === 'ricochet') { F.tracer(a, b, [1, 0.9, 0.5], 0.06, 0.35); F.sparks(a, 40, null, [1, 0.8, 0.4], 10); F.flashLight(a, 0xffe0a0, 10, 8, 0.12); A.play('ricochet', a, { vol: 1 }); C.shake = 0.35; }
      else if (kind === 'burst') { F.sparks(a, 70, null, [1, 0.6, 0.25], 14); F.flashLight(a, 0xff7a30, 16, 14, 0.25); A.play('impact_metal', a, { vol: 1 }); A.play('shatter', a, { vol: 0.8 }); C.shake = 0.6; }
    });
    if (C.shake > 0.001) { const k = C.shake; cam.position.x += (Math.random() - 0.5) * 0.12 * k; cam.position.y += (Math.random() - 0.5) * 0.12 * k; cam.rotation.z += (Math.random() - 0.5) * 0.05 * k; C.shake *= 0.9; }
    for (const [at, key] of def.lines || []) if (C.t >= at && !(C.said ||= {})[key]) { C.said[key] = 1; const l = this.D.story?.lines?.[key]; this.hud?.onEvent({ t: 'say', who: l?.who, text: l?.ar }); }
  }
  // a story scene outside a district (the first morning at the headquarters)
  playActed(id, end) { const A = this.acted ||= new Acted(this.gfx, this.world, this.fx, this.audio, this.D, this.o.char); if (!A.has(id)) { end?.(); return false; } this.local = { id, t: 0, dur: A.len(id), end }; this.hud?.cineOn(true, null); return true; }
  // the weather turns in the middle of a night: the rain starts or stops, the fog comes in or lifts
  turnWeather() { const W = this.sim.scav?.plan.turn; if (!W || this.wxDone) return; this.wxDone = true; const w = this.world, wet = W.rain; w.turn(W); this.inside = undefined; this.audio.rain?.(wet, 0.32); if (wet) this.audio.play('thunder', null, { vol: 0.6 }); }
  skipCine() { if (this.local) { if (this.local.t > 0.6) this.local.t = this.local.dur; return; } const C = this.sim.mission?.cine; if (!C || C.t <= 0.6) return; if (!this.net) C.skip = true; else if (this.t - (this.skipT || -9) > 1) { this.skipT = this.t; this.net.send({ t: 'skip' }); } }
  // sim events -> sound, effects, camera, HUD
  react(ev) {
    const A = this.audio, F = this.fx, me = ev.who === this.pid;
    this.view.onEvent(ev); this.third?.onEvent(ev); this.allies?.onEvent(ev); this.guards.onEvent(ev, this.hud); this.hud?.onEvent(ev); this.tutor?.onEvent(ev); this.actors.onEvent(ev); this.nview?.onEvent(ev); this.scview?.onEvent(ev, this.hud); this.air?.onEvent(ev);
    if (ev.t === 'cxend' && !this.net && !this.o.bot && !this.o.attract) setTimeout(() => this.onDealDone?.({ ...ev, time: this.sim.time }), 300);
    if (ev.t === 'scavend' && !this.net && !this.o.bot && !this.o.attract) setTimeout(() => this.onScavDone?.({ ...ev, time: this.sim.time }), ev.won ? 900 : 1600);
    if (ev.t === 'nightend' && !this.net && !this.o.bot && !this.o.attract) setTimeout(() => this.onNightDone?.({ ...ev, shards: this.sim.night.shards + (this.sim.player(this.pid)?.shards || 0), time: this.sim.time }), ev.won ? 2200 : 1600); this.world.onEvent(ev); this.mview?.onEvent(ev); this.sview?.onEvent(ev);
    const W = ev.w ? this.sim.W[ev.w] : null;
    const ST = this.stats ||= { kills: 0, deaths: 0, combos: 0 };
    if (ev.t === 'kill' && ev.by === this.pid) ST.kills++;
    if (ev.t === 'pdeath' && me) ST.deaths++;
    if (ev.t === 'combo' && me) ST.combos++;
    if (ev.t === 'mission' && ev.what === 'done' && !this.net && !this.o.bot && !this.o.attract) setTimeout(() => this.onMissionDone?.({ ...ST, time: this.sim.time, level: this.o.level, ending: this.sim.stats.ending }), 600);
    switch (ev.t) {
      case 'space': { const amb = this.sim.mission?.def?.spaces?.[ev.i]?.amb; if (amb) A.amb(amb, 0.5); if (ev.i > 0) A.play('space_in', null, { vol: 0.5, rev: 0 }); break; }
      case 'goal': A.play('goal', null, { vol: 0.5, rev: 0 }); break;
      case 'say': this.scape.voice(ev.who, ev.text); break;
      case 'grp': if (ev.act === 'fall' || ev.act === 'blast') { const G = this.world.groups[ev.id]; const p = G ? [G.pivot.x, G.pivot.y, G.pivot.z] : null; A.play('crash', p, { vol: 1, ref: 8 }); if (p) { F.puff(p, 10, [0.5, 0.46, 0.42], 2.5, 1, 3); this.view.addTrauma(0.4); } } else if (ev.act === 'open') { const G = this.world.groups[ev.id]; A.play('motor', G ? [G.pivot.x, G.pivot.y, G.pivot.z] : null, { vol: 0.6 }); } break;
      case 'flood': A.play('water_rush', null, { vol: 0.8 }); break;
      case 'retreat': F.puff(ev.p, 8, [0.4, 0.4, 0.42], 1.2, 0.8, 2); break;
      // district rules and the new clones
      case 'toll': A.play('bell_toll', null, { vol: 1 }); this.view.addTrauma(0.35); this.hud?.flash?.('الجرس دقّ — موجة قادمة', 2.5); break;
      case 'rule': { const RN = { still: 'ممنوع الوقوف', sound: 'ممنوع الصوت', lowgrav: 'لا جاذبية', reflect: 'كل ضربة ترتدّ' }; A.play('rule_shift', null, { vol: 0.8 }); this.hud?.ruleCard?.(RN[ev.id] || ''); this.world.setRuleTint?.(ev.id); break; }
      case 'rulewarnshift': A.play('hand_tick', null, { vol: 0.6 }); break;
      // district 5: the System's heart
      case 'sysrule': this.world.setRuleTint?.(ev.id); break;
      case 'sysmask': { const MN = { guard: 'قناع الحارس', bell: 'قناع الجرس', scale: 'قناع الميزان', mirror: 'قناع المرآة' }; A.play('bell_toll', null, { vol: 0.5, rate: 1.4 }); this.hud?.flash?.(MN[ev.who] || '', 1.4); this.view.addTrauma(0.25); break; }
      case 'bridgefold': A.play('crash', null, { vol: 1, rate: 0.6 }); A.play('creak', null, { vol: 0.9 }); this.view.addTrauma(0.7); this.hud?.flash?.('الجسر يُطوى خلفكم!', 2); break;
      case 'gravflip': if (ev.on) { A.play('rule_shift', null, { vol: 1, rate: 0.6 }); this.view.addTrauma(0.5); this.hud?.flash?.('الجاذبية تنقلب!', 1.8); } else { A.play('land', null, { vol: 1, rate: 0.7 }); this.view.addTrauma(0.4); } break;
      case 'spill': F.puff([ev.p[0], ev.p[1] + 0.6, ev.p[2]], 14, [0.55, 0.85, 0.65], 2.2, 1.4, 3); A.play('water_rush', ev.p, { vol: 0.7 }); break;
      case 'lineson': A.play('motor', null, { vol: 0.5 }); break;
      case 'linesstop': A.play('rule_warn', null, { vol: 0.6, rate: 0.6 }); this.hud?.flash?.('توقّفت الخطوط', 1.8); break;
      case 'roomstretch': A.play('crash', null, { vol: 0.8, rate: 0.5 }); A.play('wind_gust', null, { vol: 0.8 }); this.view.addTrauma(0.4); this.world.roomCold?.(); break;
      case 'spinerule': break;
      case 'spinebreak': A.play('crash', null, { vol: 0.9, rate: 0.7 }); this.view.addTrauma(0.5); this.hud?.flash?.('المنصّات تتفكّك!', 1.8); break;
      case 'heartopen': A.play('rule_shift', null, { vol: 1, rate: 0.5 }); this.view.addTrauma(0.8); this.hud?.flash?.('القلب ينفتح… آدم في داخله', 3); break;
      case 'enginerise': A.play('motor', ev.p, { vol: 0.9, rate: 0.7 }); break;
      case 'adamhold': if (ev.on) this.hud?.flash?.('تمسّك به!', 1.2); break;
      case 'ending': A.play('rule_shift', null, { vol: 1, rate: ev.id === 'together' ? 1.2 : 0.4 }); this.view.addTrauma(ev.id === 'free' ? 1 : 0.5); break;
      case 'pulledup': break;
      case 'reflect': if (ev.to) F.tracer(ev.p, ev.to, [0.7, 0.9, 1], 0.03, 0.12); F.sparks(ev.p, 8, null, [0.8, 0.95, 1], 7); A.play('ting', ev.p, { vol: 0.9, ref: 6 }); if (ev.crack) A.play('glass', ev.p, { vol: 0.7, ref: 6 }); break;
      case 'shell': { const e = this.sim.enemies.find((x) => x.id === ev.e); if (e && ev.crack) { A.play('glass', e.body.p, { vol: 0.6, ref: 5 }); F.sparks([e.body.p[0], e.body.p[1] + 1.2, e.body.p[2]], 10, null, [0.8, 0.95, 1], 6); } break; }
      case 'called': A.play('hand_bell', ev.p, { vol: 0.9, ref: 8 }); F.puff(ev.p, 6, [0.9, 0.75, 0.4], 1.2, 1.2, 0.8); break;
      case 'blink': F.puff([ev.a[0], ev.a[1] + 1, ev.a[2]], 6, [0.6, 0.8, 0.9], 0.9, 0.5, 0.6); F.puff([ev.b[0], ev.b[1] + 1, ev.b[2]], 6, [0.6, 0.8, 0.9], 0.9, 0.5, 0.6); A.play('blink', ev.b, { vol: 0.9, ref: 5 }); break;
      case 'dash': { const e = this.sim.enemies.find((x) => x.id === ev.e); if (e) A.play('dash', e.body.p, { vol: 0.5, ref: 6 }); break; }
      case 'eshock': A.play('zap', ev.p, { vol: 1, ref: 6 }); break;
      case 'zipon': A.play('zip', null, { vol: 0.7, rev: 0 }); break;
      case 'elev': if (ev.moving) A.play('motor', ev.p, { vol: 0.7 }); break;
      case 'fwstart': A.play('boss_roar', null, { vol: 0.35, rate: 1.6 }); this.fwLoop = A.loop('fire_loop', 0.0); break;
      case 'fwstop': if (this.fwLoop) { this.fwLoop.g.gain.setTargetAtTime(0, A.ctx.currentTime, 0.5); const L = this.fwLoop; setTimeout(() => { try { L.s.stop(); } catch { } }, 3000); this.fwLoop = null; } break;
      case 'boss': A.play('clock_strike', null, { vol: 0.9 }); setTimeout(() => A.play('boss_roar', null, { vol: 0.9 }), 900); A.setIntensity(2); break;
      case 'bossroar': A.play('boss_roar', null, { vol: 0.8 }); break;
      case 'bosswave': if (ev.kind === 'toll' || ev.kind === 'high') A.play('bell_toll', ev.p, { vol: 1, ref: 12, rate: ev.hi ? 1.5 : 1 }); else A.play('boss_slam', ev.p, { vol: 1, ref: 10 }); this.view.addTrauma(0.6); break;
      case 'bossnote': this.hud?.flash?.(ev.hi ? 'انخفض!' : 'اقفز!', 0.8); break;
      case 'crackwarn': A.play('creak', ev.p, { vol: 1, ref: 10 }); F.puff([ev.p[0], ev.p[1] + 6, ev.p[2]], 8, [0.6, 0.55, 0.5], 1.5, 1, 2); break;
      case 'bellsilence': A.play('bell_toll', ev.p, { vol: 1, rate: 0.5 }); this.hud?.flash?.('صمت', 2.5); break;
      case 'bosscrate': A.play('wind_gust', ev.from, { vol: 0.8, ref: 10 }); break;
      case 'bosscrateland': A.play('crash', ev.p, { vol: 1, ref: 12 }); break;
      case 'bosshook': F.tracer(ev.from, ev.to, [0.9, 0.9, 0.95], 0.06, 0.35); A.play(ev.hit ? 'zip' : 'dash', ev.to, { vol: 0.9, ref: 8 }); if (ev.hit) this.hud?.flash?.('الخطّاف!', 0.8); break;
      case 'lurch': A.play('creak', null, { vol: 1, rate: 0.7 }); this.view.addTrauma(0.9); break;
      case 'creak': A.play('creak', ev.p, { vol: 1, ref: 12 }); break;
      case 'gravnear0': A.play('rule_shift', null, { vol: 1, rate: 0.6 }); this.hud?.flash?.('الجاذبية تكاد تختفي', 2.5); break;
      case 'scalefloat': A.play('wind_gust', ev.p, { vol: 1 }); break;
      case 'linkhit': F.tracer(ev.p, ev.to, [0.75, 0.95, 1], 0.025, 0.14); break;
      case 'mirrorhint': this.hud?.flash?.('ضربتك ارتدّت عليك! اضرب الانعكاسات', 2.6); break;
      case 'mimage': F.glow([ev.p[0], ev.p[1] + 2, ev.p[2]], [0.7, 0.9, 1], 3, 0.6); A.play('blink', ev.p, { vol: 0.7, ref: 6 }); break;
      case 'sprinkle': A.play('water_rush', null, { vol: 0.6 }); A.play('rule_warn', null, { vol: 0.8 }); this.hud?.flash?.('الرشّاشات! الماء يكشف الأشباح', 2.2); break;
      case 'coolfail': A.play('rule_warn', null, { vol: 1 }); A.play('wind_gust', ev.p, { vol: 1, rate: 0.7 }); this.hud?.flash?.('المراوح تسحبك! ابتعد عنها', 2.5); this.view.addTrauma(0.4); break;
      case 'coolback': A.play('motor', null, { vol: 0.5, rate: 0.6 }); break;
      case 'domeflip': A.play('rule_shift', null, { vol: 1, rate: 0.7 }); this.world.flipCity?.(this.sim.mission?.boss?.centre || [0, 0, 0]); this.view.addTrauma(0.6); this.hud?.flash?.('انقلبت القاعة', 2); break;
      case 'domecrack': A.play('glass', null, { vol: 1, rate: 0.6 }); A.play('wind_gust', null, { vol: 1 }); this.hud?.flash?.('القبة تتشقّق!', 2); break;
      case 'gust': A.play('wind_gust', null, { vol: 0.9 }); this.hud?.flash?.('ريح!', 0.9); this.view.addTrauma(0.15); break;
      case 'cradlesnap': A.play('crash', ev.p, { vol: 1, ref: 10 }); this.hud?.flash?.('انقطع الحبل!', 1.4); break;
      case 'mirrorstrike': A.play('glass', ev.p, { vol: 1, rate: 1.4, ref: 10 }); break;
      case 'mirrorshatter': A.play('glass', ev.p, { vol: 1, rate: 0.7 }); A.play('crash', ev.p, { vol: 0.8 }); F.sparks([ev.p[0], ev.p[1] + 2.5, ev.p[2]], 60, null, [0.85, 0.95, 1], 14); this.view.addTrauma(0.7); break;
      case 'steam': for (let i = 0; i < 6; i++) F.puff([ev.p[0], ev.p[1], ev.p[2] - i * 2], 5, [0.9, 0.92, 0.95], 1.4, 0.8, 1.6); A.play('wind_gust', ev.p, { vol: 0.9, rate: 1.6, ref: 8 }); break;
      case 'glassrain': F.sparks([ev.p[0], ev.p[1] + 0.3, ev.p[2]], 24, null, [0.85, 0.95, 1], 8); A.play('glass', ev.p, { vol: 0.8, ref: 8 }); break;
      case 'organ': A.play('organ', ev.p, { vol: 1, ref: 30 }); this.view.addTrauma(1); PFX.flash.value = 0.25; this.hud?.flash?.('الأرغن', 1.5); break;
      case 'train': A.play('train', ev.p, { vol: 1, ref: 30 }); this.hud?.flash?.('قطار! ابتعدوا عن السكة', 3); break;
      case 'quake': this.view.addTrauma(Math.min(1, (ev.k || 0.5) * 0.7)); break;
      case 'shatter': A.play('glass', ev.p, { vol: 1, ref: 10 }); F.sparks(ev.p, Math.min(40, ev.n || 20), null, [1, 0.95, 0.85], 9); break;
      case 'bosssweep': if (ev.on !== false) A.play('flame_jet', null, { vol: 0.8 }); break;
      case 'hands': if (ev.on) { A.play('clock_strike', null, { vol: 1 }); this.handTick = 0; } break;
      case 'bossphase': A.play('clock_strike', null, { vol: 1, rate: ev.phase === 3 ? 0.8 : 1 }); A.play('boss_roar', null, { vol: 0.9 }); break;
      case 'bossdead': A.play('boss_die', null, { vol: 1 }); this.slowmo = 1.4; break;
      case 'cine': if (ev.id === 'd1_end') A.amb('amb_clock', 0.3); break;
      case 'shot': {
        A.play(ev.q ? 'wpn_quiet' : 'wpn_' + ev.w, me ? null : ev.p, { vol: me ? 0.9 : 0.8, var: 0.05, max: 4 });
        if (ev.w === 'roar') setTimeout(() => A.play('wpn_roar_pump', me ? null : ev.p, { vol: 0.6 }), 330);
        const from = me && !this.o.attract && !this.o.bot ? this.view.muzzleW.toArray() : [ev.p[0], ev.p[1] - 0.15, ev.p[2]];
        const rc = ev.r === 'ap' ? [0.5, 0.85, 1.3] : ev.r === 'fire' ? [1.6, 0.5, 0.12] : null; for (const e of ev.ends) F.tracer(from, e, rc || (W.tracer === 'pellet' ? [1, 0.75, 0.45] : [1, 0.85, 0.6]), W.tracer === 'pellet' ? 0.012 : 0.02, 0.05);
        F.flashLight(from, 0xffb070, (W.id === 'roar' ? 40 : 18) * (ev.q ? 0.15 : 1), 9, 0.06);
        F.puff(from, 1, [0.6, 0.58, 0.55], 0.12, 0.3, 0.5);
        const Sh = this.sim.player(ev.who)?.body; if (Sh) this.casings.shot(ev.w, from, me ? this.input.yaw : Sh.yaw, Sh.v);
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
        const human = this.sim.enemies.find((x) => x.id === ev.e)?.def.human; if (!human) F.shards.burst(pp, [0, 0, 0], ev.head ? 4 : 2, 0.5, 0.6); else F.puff(pp, 2, [0.3, 0.3, 0.32], 0.15, 0.5, 0.4);
        F.glow(pp, [1, 0.3, 0.2], 0.4, 0.12);
        F.sparks(pp, 3, null, [1, 0.35, 0.25], 5);
        if (ev.who === this.pid) { A.play(ev.head ? 'headshot' : 'impact_flesh', ev.head ? null : pp, { vol: ev.head ? 0.5 : 0.6, max: 4 }); if (!ev.kill) A.play('hitmark', null, { vol: 0.35, max: 2 }); }
        break;
      }
      case 'kill': {
        if (!ev.boss && this.D.enemies.list.find((x) => x.id === ev.type)?.human) { // a person: the chip burns out and they drop asleep
          const q = [ev.p[0], ev.p[1] + 1.6, ev.p[2]]; F.sparks(q, 14, null, [1, 0.4, 0.3], 5); F.flashLight(q, 0xff5040, 8, 5, 0.12); A.play('zap', q, { vol: 0.5, rate: 1.5, ref: 5 }); A.play('enemy_die', ev.p, { vol: 0.35, max: 3, rate: 0.8 });
          if (ev.by === this.pid) this.hitstop = Math.max(this.hitstop, 0.03); break; }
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
      case 'bark': A.play('enemy_alert', ev.p, { vol: 0.35, max: 2, rate: 0.7, var: 0.2, ref: 5 }); break;
      case 'mend': F.glow([ev.p[0], ev.p[1] + 1, ev.p[2]], [0.4, 1, 0.5], 0.5, 0.4); break;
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
      case 'step': if (me || this.sim.player(ev.who)) this.scape.step(ev.p || this.sim.player(ev.who).body.p, me); break;
      case 'jump': case 'djump': if (me) A.play('jump', null, { vol: 0.4, max: 2 }); break;
      case 'land': if (me) A.play('land', null, { vol: Math.min(0.9, ev.v / 12), max: 2 }); break;
      case 'cover': if (me) A.play('mantle', null, { vol: 0.35, rate: ev.on ? 1.2 : 1.5 }); break;
      case 'slide': if (me) A.play('slide', null, { vol: 0.5, max: 1 }); break;
      case 'dash': if (me) A.play('dash', null, { vol: 0.6, max: 2 }); break;
      case 'mantle': if (me) A.play('mantle', null, { vol: 0.5 }); break;
      case 'pdmg': if (me) { this.hurt = Math.min(1, this.hurt + ev.dmg / 30); A.play('hurt', null, { vol: Math.min(0.8, 0.3 + ev.dmg / 30), max: 2 }); } break;
      case 'pdeath': if (me) A.play('pdeath', null, { vol: 0.9 }); break;
      case 'heal': if (me || ev.to === this.pid) A.play('revive', null, { vol: 0.4, rate: 1.3 }); if (ev.to) { const n = (id) => (id === this.pid ? 'أنت' : id === 'guest' ? 'الناجي' : this.sim.player(id)?.char?.name || ''); if (me) this.hud?.feed(`ضمّدتَ ${n(ev.to)}`); else if (ev.to === this.pid) this.hud?.feed(`${n(ev.who)}: اثبت، انتهيت`); } break;
      case 'guesthurt': if (this.t - (this.ghT || -9) > 0.6) { this.ghT = this.t; A.play('hurt', ev.p, { vol: 0.6, rate: 1.15, ref: 6 }); } break;
      case 'guestup': A.play('revive', ev.p, { vol: 0.7 }); break;
      case 'weather': this.turnWeather(); break;
      case 'captain': A.play('boss_roar', null, { vol: 0.6, rate: 1.2 }); break;
      case 'plate': if (me) A.play('mantle', null, { vol: 0.5, rate: 1.4 }); break;
      case 'platebreak': if (me) A.play('glass', null, { vol: 0.5, rate: 0.7 }); break;
      case 'revive': A.play('revive', null, { vol: 0.6 }); break;
      case 'reload': if (me) A.play(ev.w === 'roar' ? 'wpn_roar_reload' : 'wpn_knock_reload', null, { vol: 0.6, rev: 0 }); break;
      case 'shell': if (me) A.play('wpn_roar_reload', null, { vol: 0.55, rev: 0 }); break;
      case 'beam': { let a = me && !this.o.bot && !this.o.attract ? this.view.muzzleW.toArray() : [ev.p[0], ev.p[1] - 0.15, ev.p[2]]; for (const c of ev.chain || []) { const b = Array.isArray(c) ? c : c.p; if (!b) continue; let q = a; for (let i = 1; i <= 4; i++) { const k = i / 4, j = i < 4 ? 0.12 : 0, z = [0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * k + (Math.random() - 0.5) * 2 * j); F.tracer(q, z, [0.6, 0.85, 1], 0.012, 0.06); q = z; } a = b; } A.play('wpn_arc', me ? null : ev.p, { vol: 0.5, max: 2 }); F.flashLight(ev.p, 0x88c8ff, 8, 7, 0.06); break; }
      case 'charge': A.play('wpn_charge', me ? null : ev.p, { vol: 0.5, rev: 0 }); break;
      case 'rounds': if (me) A.play('mode_click', null, { vol: 0.6, rev: 0 }); break;
      case 'mode': if (me) { A.play('mode_click', null, { vol: 0.6, rev: 0 }); this.hud?.feed(['رشّ متواصل', 'طلقة واحدة', 'ثلاث طلقات'][ev.semi | 0]); } break;
      case 'swing': A.play('swing', me ? null : ev.p, { vol: 0.7 }); if (ev.hit || ev.wall) { A.play('swing_hit', me ? null : ev.p, { vol: ev.hit ? 0.9 : 0.6, rate: ev.w === 'maul' ? 0.75 : 1.1 }); } break;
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

// shaders made ready before a place is shown, but never waited for past ms
const prepare = (gfx, ms, tell) => (qs.get('warm') === '0' ? Promise.resolve() : warm(gfx, G.game, ms, tell));
const kept0 = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
async function boot() {
  progress(0.1);
  // a page that never got as far as drawing (a card too weak for the quality it was given) opens on the fast path next time
  const hung = !qs.has('q') && kept('opening', ''), note = (v) => { try { v ? (localStorage.setItem('set_opening', v), t0 = performance.now()) : localStorage.removeItem('set_opening'); } catch { } };
  let t0 = 0; addEventListener('pagehide', () => { if (performance.now() - t0 < 8000) note(''); }); // closed at once by choice, not stuck
  if (hung) { try { localStorage.setItem('q', 'low'); } catch { } }
  const q0 = qs.get('q') || kept0('q');
  const gfx = G.gfx = await new Gfx().init(document.getElementById('c'), q0 || 'auto'); note(gfx.qName);
  setPhotoQuality(gfx.small);
  progress(0.3);
  const data = G.data = await loadData(browserReader());
  addFits(data.ranks.fits, data.ranks.dye); gfx.fovBase = +kept('fov', gfx.fovBase); gfx.updateFov();
  if (!qs.has('nomodels')) { G.people = loadPeople(undefined, gfx.small); if (qs.has('play') || qs.has('bot')) await G.people; }
  if (!qs.has('nomodels')) await Promise.all([loadActorModels(), loadHands(), loadBaked(gfx.small), (qs.get('level') === 'd5' || qs.get('level') === 'menu' || !qs.get('level')) ? loadSystemModel() : null]);
  progress(0.5);
  const input = G.input = new Input(gfx.r.domElement, { sens: +(localStorage.getItem('sens') || 1) });
  const audio = G.audio = new Audio(data);
  for (const k of ['master', 'sfx', 'music']) audio.vol[k] = +kept('v_' + k, audio.vol[k]);
  const screens = G.screens = new Screens(document.getElementById('ui'));
  const menu = G.menu = new Menu(document.getElementById('ui'), { gfx, audio, input });
  let game = null;
  let start = (o) => { if (game) game.dispose(); game = G.game = new Game(gfx, data, audio, input, o); return game; };
  start({ attract: true, seed: 7 });
  progress(0.9);
  // compile shaders before showing anything
  await prepare(gfx, 12000);
  progress(1);
  document.getElementById('boot').classList.add('gone');
  // the name, rule and mood on the loading card of a place
  const card = (o) => { const d = SAVE.DISTRICTS[o.level]; if (d) return { over: d.n, name: d.name, rule: `«${d.rule}»` }; if (o.level === 'scav') { const p = placeOf(data, o.place); return { over: `الليلة ${o.day}`, name: p.name, rule: 'ابحث، ثم عُد قبل الفجر.' }; } if (o.level === 'raid') return { over: `هجوم النهار ${o.day}`, name: placeOf(data, o.place).name, rule: 'خذ النقاط الثلاث، ثم أسقط القائد.' }; if (o.level === 'day') return { over: `النهار ${o.day}`, name: 'سينما النصر', rule: 'لا تدع الباب يسقط.' }; if (o.level === 'night') return { over: `الليلة ${o.night}`, name: SAVE.NIGHTS[o.night].name, rule: 'احموا الباب.' }; if (o.level === 'base') return { over: 'المقر', name: 'سينما النصر', rule: 'لا أحد يُترك.' }; return { name: 'ساحة التدريب', rule: 'جرّب كل شيء.' }; };
  // heavy steps happen behind the loading card: build the place, prepare its shaders, then show it
  const open = async (o, c) => { menu.hideAll(); document.body.classList.add('inmenu'); if (game) game.paused = true; if (c) await screens.loading(c); await G.people; note(gfx.qName); G.restartDrawn?.(); start(o); game.paused = true; if (c) { await prepare(gfx, 25000, (k) => screens.bar(0.4 + k * 0.6)); await screens.loaded(); } game.paused = false; return game; };
  let opening = 0;
  menu.onPlay = async (o) => {
    const my = ++opening; if (!o.attract) input.lock(); // asked for now, while the click still counts
    try { await audio.init(); audio.resume(); } catch (e) { console.warn('audio', e); }
    if (my !== opening) return; if (o.level === 'd5') await loadSystemModel();
    if (o.level === 'base' && !o.baseActions) o = { ...baseOpts(), ...o };
    if (!o.char) o.char = SAVE.load().char || 'layla';
    if (o.level === 'd1' && !SAVE.load().film && !Object.keys(SAVE.load().done).length) await film();
    if (my !== opening) return; menu.inBase = false; await open({ ...o }, o.quick ? null : card(o)); document.body.classList.remove('inmenu'); if (!input.locked) input.lock();
    if (o.level === 'base' && SAVE.stage() >= 1 && !SAVE.load().heard.includes('cine_morning')) game.playActed('morning', () => SAVE.heard('cine_morning'));
  };
  // the prologue: once before the first district, and whenever asked for from the lobby
  const film = () => new Promise(async (done) => {
    await loadWho(['adam', 'layla', 'salim', 'nour', 'yassin']);
    const end = () => { if (!screens.onSkip) return; screens.onSkip = null; screens.film(false); const s = SAVE.load(); s.film = 1; SAVE.save(s); done(); };
    await open({ attract: true, show: 'film', level: 'scav', place: 'lab', day: 1, seed: 3, film: { say: (w, t, d) => screens.say(w, t, d), black: (b) => screens.black(b), title: () => screens.title(), done: end } }, { over: 'قبل كل شيء', name: 'المعمل B3', rule: '' }); screens.onSkip = end; screens.film(true); if (game.show.t > 60) end();
  });
  // the lobby
  const lobby = G.lobby = new Lobby(document.getElementById('ui'), data, { click: () => audio.play?.('ui_click', null, { vol: 0.4 }), onPlay: (o) => menu.onPlay(o), onBase: () => G.toBase(), onLoop: () => { G.from = 'lobby'; G.loop.show(); }, modes: (mode, s, L) => { const open = s.endings.length > 0, t = contracts(data, L); mode('عقود المدينة', open ? `ما بعد القصة: ${t.map((c) => c.name).join('، ')}` : 'تُفتح بعد أن تنهي القصة بأي نهاية', () => G.showDeals(), '', !open); }, onCoop: () => menu.onCoop(), onGear: () => gearUI.show(mySave, () => { gearUI.hide(); lobby.show(); }), onSettings: () => menu.openSet('lobby'), onCredits: () => screens.credits(() => lobby.show()), onFilm: async () => { await film(); menu.onLobby(); }, onBack: () => { start({ attract: true, seed: 7 }); menu.title(); }, onNew: () => { if (G.newAsk && performance.now() - G.newAsk < 6000) { SAVE.newGame(); menu.refresh(); G.newAsk = 0; } else { G.newAsk = performance.now(); } lobby.show(); if (G.newAsk) lobby.ask('اضغط «لعبة جديدة» مرة ثانية للتأكيد.'); }, onReload: () => { menu.refresh(); lobby.show(); } });
  menu.onLobby = async () => { const my = ++opening; try { await audio.init(); audio.resume(); } catch { } if (my !== opening) return; if (!(game?.show instanceof LobbyStage)) await open({ attract: true, show: 'lobby', level: 'base', stage: Math.max(1, SAVE.stage()), hq: baseOpts().hq, people: SAVE.loop(data).people, char: 'layla' }, { over: 'المقر', name: 'صالة التجهيز', rule: 'اختر من يدخل، وبأي سلاح.' }); if (my === opening) lobby.show(game.show); };
  // back to the fight. After Esc the browser refuses the mouse for about a second, so ask again until it is given,
  // and keep the world still until then: nobody is shot while the mouse is not theirs
  let back = 0;
  const regain = (then) => {
    const my = ++back, t0 = performance.now(), H = document.getElementById('ready'), free = () => game?.forced || input.touch || !input.c.requestPointerLock; menu.hideAll(); H.textContent = 'استعد…';
    const end = () => { H.classList.add('hidden'); then(); }, step = () => {
      if (my !== back || !game) { H.classList.add('hidden'); return; } if (input.locked || free()) return end(); const t = performance.now() - t0; if (t > 180) H.classList.remove('hidden');
      if (t > 2600) { H.textContent = 'اضغط على الشاشة لتتابع'; if (!document.hidden) { input.onRegain = () => { input.onRegain = null; regain(then); }; } return; }
      input.lock(); setTimeout(step, 170);
    }; input.lock(); if (free()) end(); else setTimeout(step, 60);
  };
  menu.onResume = () => { if (game.net) { input.lock(); game.paused = false; menu.hideAll(); return; } regain(() => { game.paused = false; audio.hush?.(false); }); };
  menu.onRetry = () => { const o = { ...game.o }, sp = game.sim.mission?.space?.id; audio.hush?.(false); if (sp && SAVE.DISTRICTS[o.level]) o.space = sp; menu.onPlay(o); };
  menu.onHall = () => { audio.hush?.(false); menu.hideAll(); menu.onLobby(); }; menu.onLooks = () => { menu.hideAll(); document.body.classList.add('inmenu'); G.upShow?.(); };
  // what the pause screen says about this place
  menu.info = () => {
    if (!game) return null; const o = game.o, sim = game.sim, M = sim.mission, P = sim.player(game.pid), d = SAVE.DISTRICTS[o.level], mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const c = card(o) || {}, x = { place: d ? [`${d.n}: ${d.name}`, M?.space?.name].filter(Boolean).join('، ') : [c.over, c.name].filter(Boolean).join(': ') || 'ساحة التدريب', rule: d ? d.rule : (c.rule || 'جرّب واكسر').replace(/[«».]/g, ''), col: { d1: '#ff5a2e', d2: '#d9a441', d3: '#7fb6d8', d4: '#8fe0e8', d5: '#b48cff', base: '#7fe07a', scav: '#6f9be8', day: '#ffb95a', raid: '#ff8a4a', night: '#6f9be8' }[o.level], goal: M?.goal?.text || (o.level === 'scav' ? 'املأ حقيبتك، ثم عُد إلى باب السينما قبل الفجر.' : o.level === 'raid' ? 'قف عند كل نقطة حتى تصير لكم، ثم أسقط القائد.' : ''), hall: !game.net, stats: [] };
    if (o.level !== 'base') { x.stats.push(['الوقت', mm(sim.time ?? sim.t ?? 0)], ['نسخ مكسورة', P?.kills || 0], ['سقطات', sim.stats.deaths]); if (P?.shards != null) x.stats.push(['شظايا معك', Math.round(P.shards)]); }
    if (!game.net && o.level !== 'base') { x.retry = d ? 'أعد هذا المكان من بدايته' : 'أعد المحاولة من البداية'; x.risk = d ? 'ما كسرته في هذا الحيّ بعد آخر نهاية لن يُحفظ.' : o.level === 'scav' ? 'ما في الحقيبة الآن سيضيع.' : 'هذه المحاولة لن تُحسب.'; }
    return x;
  };
  menu.onDiff = (d) => { if (game && !game.net && !game.o.attract && !game.o.diff) { game.sim.opts.difficulty = d; game.sim.setMods(); } };
  menu.onQuit = () => { if (game.net) { game.net.leave(); G.coop.end(); return; } start({ attract: true, seed: 7 }); menu.title(); };
  // a finished district: stats card, then again or back to the menu
  const hookEnd = () => {
    if (!game || game.o.attract) return;
    game.onMissionDone = (st) => {
      if (game.o.contract) return; // a ruler's echo ends through the contract
      game.paused = true; game.ended = true; menu.hideAll(); document.body.classList.remove('inmenu'); input.unlock?.(); document.exitPointerLock?.();
      const sv = SAVE.finish(game.o.level, st), nx = SAVE.ORDER[SAVE.ORDER.indexOf(game.o.level) + 1];
      menu.refresh?.();
      const close = () => { game.hud.e.end.className = 'end'; };
      SAVE.bankShards(game.sim.player(game.pid)?.shards || 0);
      const night = SAVE.pendingNight(); audio.play('sting_win', null, { vol: 0.8 });
      game.hud?.endScreen(st, { credits: st.ending ? () => { close(); menu.onQuit(); menu.hideAll(); screens.credits(() => menu.title()); } : null, again: () => { close(); menu.onPlay({ level: game.o.level }); }, menu: () => { close(); menu.onQuit(); },
        base: game.o.level !== 'arena' ? () => { close(); G.toBase(); } : null, baseLabel: night ? `إلى المقر — الليلة ${night} تنتظر` : 'إلى المقر',
        next: nx && sv.open.includes(nx) ? () => { close(); menu.onPlay({ level: nx }); } : null });
    };
    // the survival loop: a run is written to the save only here, when it is over
    const loopEnd = (phase, r) => {
      if (game.o.contract) { dealEnd(phase, r); return; }
      game.paused = true; game.ended = true; menu.hideAll(); document.body.classList.remove('inmenu'); input.unlock?.(); document.exitPointerLock?.();
      const P = game.sim.player(game.pid), day = game.sim.opts.day, raid = phase === 'raid', sh = phase !== 'day' ? (r.won || !raid ? P.shards : Math.round(P.shards / 2)) : r.won ? r.shards : Math.round(r.shards / 2), bank = SAVE.bankShards(sh);
      SAVE.setLost(!r.won); const q = SAVE.settleLoop(data, game.o.kit || kitFor(data, SAVE.loop(data)), { phase, won: r.won, place: r.raid, bag: P.bag, store: P.store, found: game.sim.scav?.haul(P, r.won), people: r.people, tally: closeTally(game.sim, game.pid), story: game.sim.scav?.tale.result() }); if (q.pay) bank.bank = SAVE.bankShards(q.pay).bank; menu.refresh();
      const close = () => { game.hud.e.end.className = 'end'; }, L = gainLines(data, q.gain), n = q.loop;
      const head = raid ? `<small>هجوم النهار ${day}</small><b>${r.won ? 'حُرّر المكان' : 'انسحبتم'}</b>` : phase === 'night' ? `<small>الليلة ${day}</small><b>${r.won ? 'عدتم قبل الفجر' : 'أُغلق الباب'}</b>` : `<small>النهار ${day}</small><b>${r.won ? 'صمدت السينما' : 'سقط الباب'}</b>`;
      const why = raid ? (r.won ? 'المكان لنا الآن. موجات اليوم أخفّ، والليالي هناك أهدأ. ' : r.why === 'falls' ? 'سقطتَ خمس مرات، فانسحب الفريق. ' : 'انتهى الوقت، ووصل مدد النظام. ') : phase === 'night' ? (r.won ? '' : 'ضاع ما في الحقيبة، وبقي ما وضعته في المخزن. ') : r.won ? `الباب صمد بـ ${Math.round(r.door * 100)}% من قوّته. ` : 'ليلة أخرى تجمع فيها ما ينقصك، ثم يعود النهار نفسه. ';
      audio.play(r.won ? 'sting_win' : 'sting_lose', null, { vol: 0.8 });
      game.hud?.endScreen({ won: r.won, time: r.time, kills: game.stats?.kills || 0, deaths: game.stats?.deaths || 0, combos: game.stats?.combos || 0, head, nx: `${why}${L.length ? 'المخزن: ' + L.join(' · ') + '. ' : ''}رصيد الشظايا: <b>${bank.bank}</b>` },
        { next: () => { close(); game.ended = false; G.loop.show(); }, nextLabel: n.phase === 'day' ? `النهار ${n.day}: الدفاع` : `الليلة ${n.day}: البحث`, base: SAVE.stage() >= 1 ? () => { close(); G.toBase(); } : null, again: () => { close(); G.loop.show(); }, againLabel: 'المخزن', menu: () => { close(); menu.onQuit(); } });
    };
    // a contract over: paid here, and the next three are on the board
    const dealEnd = (phase, r) => {
      if (game.ended) return; game.paused = true; game.ended = true; menu.hideAll(); document.body.classList.remove('inmenu'); input.unlock?.(); document.exitPointerLock?.();
      const c = game.o.contract, X = game.sim.cx, P = game.sim.player(game.pid), won = phase === 'boss' ? r.won : c.type === 'stand' ? X.met() : r.won && X.met(), sh = phase === 'day' ? r.shards : P.shards; SAVE.bankShards(won ? sh : Math.round(sh / 2));
      const q = SAVE.settleLoop(data, game.o.kit, { phase, won, bag: P.bag, store: P.store, contract: c, k: X.k, found: [...(game.sim.scav?.haul(P, r.won) || []), ...(won ? [c.pay.gear] : [])], people: 0, tally: closeTally(game.sim, game.pid) }), bank = SAVE.bankShards(q.pay); menu.refresh();
      const close = () => { game.hud.e.end.className = 'end'; }, G1 = gainLines(data, q.gain); audio.play(won ? 'sting_win' : 'sting_lose', null, { vol: 0.8 });
      game.hud?.endScreen({ won, time: r.time ?? game.sim.time, kills: game.stats?.kills || 0, deaths: game.stats?.deaths || 0, combos: game.stats?.combos || 0, head: `<small>${c.name}</small><b>${won ? 'تمّ العقد' : 'لم يتمّ العقد'}</b>`, nx: `${c.boss ? '' : `${c.goal}: ${X.k} من ${c.n}. `}${G1.length ? G1.join(' · ') + '. ' : ''}رصيد الشظايا: <b>${bank.bank}</b>` },
        { again: () => { close(); game.ended = false; G.showDeals(); }, againLabel: 'العقود', menu: () => { close(); menu.onQuit(); } });
    };
    game.onDealDone = (r) => dealEnd('boss', r);
    game.onScavDone = (r) => loopEnd(r.raid ? 'raid' : 'night', r);
    game.onNightDone = (r) => {
      if (r.day) { loopEnd('day', r); return; }
      game.paused = true; game.ended = true; menu.hideAll(); document.body.classList.remove('inmenu'); input.unlock?.(); document.exitPointerLock?.();
      const n = game.o.night || 1; SAVE.finishNight(n, { won: r.won, door: r.door }); const bank = SAVE.bankShards(r.won ? r.shards : Math.round(r.shards / 2));
      const close = () => { game.hud.e.end.className = 'end'; };
      audio.play(r.won ? 'sting_win' : 'sting_lose', null, { vol: 0.8 });
      game.hud?.endScreen({ won: r.won, time: r.time, kills: game.stats?.kills || 0, deaths: game.stats?.deaths || 0, combos: game.stats?.combos || 0,
        head: r.won ? `<small>الليلة ${n}: ${SAVE.NIGHTS[n].name}</small><b>صمدت السينما</b>` : `<small>الليلة ${n}: ${SAVE.NIGHTS[n].name}</small><b>سقط الباب</b>`,
        nx: (r.won ? `الباب صمد بـ ${Math.round(r.door * 100)}% من قوّته. ` : 'النسخ دخلت الصالة. أعيدوا البناء وحاولوا مجددًا. ') + `في رصيدكم الآن <b>${bank.bank}</b> شظية لشجرة التطوير.` },
        { base: () => { close(); G.toBase(); }, again: () => { close(); menu.onPlay({ level: 'night', night: n, stage: n }); }, againLabel: r.won ? 'العب الليلة مجددًا' : 'حاول مجددًا', menu: () => { close(); menu.onQuit(); } });
    };
  };
  // the base: the screen picks a district, Nour's bench opens the tree, the door starts the night that waits
  const tree = G.tree = new Tree(document.getElementById('ui'), data, () => audio.play('ui_click', null, { vol: 0.4 }));
  const pauseFor = () => { game.paused = true; input.unlock?.(); document.exitPointerLock?.(); };
  const resume = () => regain(() => { game.paused = false; });
  tree.onClose = () => { if (tree.src !== SAVE && G.coop) { G.coop.show(' '); return; } if (game && !game.o.attract && !game.ended) resume(); else menu.title(); };
  tree.onBuy = () => audio.play('reward', null, { vol: 0.5 });
  // what the gates of the city show: districts open or broken, places that can be searched tonight
  const cityNow = () => { const s = SAVE.load(), l = SAVE.loop(data); return { open: [...s.open], done: Object.keys(s.done), night: l.phase === 'night', day: l.day, places: l.phase === 'night' ? data.city.places.filter((p) => placeOpen(p, l.day, s.done)).map((p) => p.id) : [] }; };
  const wayLabel = (m) => {
    const c = cityNow(); if (m.id === 'gate') { const d = SAVE.DISTRICTS[m.d], pre = SAVE.DISTRICTS[SAVE.ORDER[SAVE.ORDER.indexOf(m.d) - 1]]; return c.open.includes(m.d) ? `بوابة ${d.name}: «${d.rule}»${c.done.includes(m.d) ? ' (كُسرت)' : ''}` : `البوابة مغلقة. اكسر قاعدة ${pre?.name || ''} أولًا`; }
    const p = placeOf(data, m.d); return c.places.includes(m.d) ? `الليلة ${c.day}: ابحث في ${p.name}` : !c.night ? `${p.name}: البحث في الليل. الآن نهار ${c.day}، والدفاع أولًا` : `${p.name}: يُفتح من الليلة ${p.day}`;
  };
  const baseOpts = () => ({ level: 'base', hq: { ...SAVE.loop(data).hq, ch: { ...SAVE.loop(data).ch }, done: SAVE.stage(), goods: { ...SAVE.loop(data).stash }, ends: [...SAVE.load().endings], city: cityNow() }, people: SAVE.loop(data).people, day0: SAVE.loop(data).day, lost: SAVE.load().lost, char: SAVE.load().char || 'layla', baseActions: {
    gate: (m) => { if (cityNow().open.includes(m.d)) menu.onPlay({ level: m.d }); }, place: (m) => { if (cityNow().places.includes(m.d)) { pauseFor(); G.loop.place = m.d; G.loop.show(); } },
    screen: () => { pauseFor(); menu.inBase = true; menu.refresh(); menu.title(); },
    bench: () => { pauseFor(); tree.show(); },
    map: () => { pauseFor(); G.loop.show(); }, board: () => { pauseFor(); G.loop.show(); },
    ...Object.fromEntries([['clinic', 'hq'], ['radio', 'hq'], ['forge', 'work'], ['stall', 'shop'], ['rack', 'store'], ['store', 'store']].map(([id, tab]) => [id, () => openGear(tab)])),
    door: () => { const n = SAVE.pendingNight(); if (n) menu.onPlay({ level: 'night', night: n, stage: n }); },
  }, baseLabel: (m) => { if (m.id === 'gate' || m.id === 'place') return wayLabel(m); if (m.id !== 'door') return m.label; const n = SAVE.pendingNight(); return n ? `الباب: الليلة ${n} — «${SAVE.NIGHTS[n].name}» تبدأ` : null; } });
  // a station's screen inside the base; when a station was built the hall is rebuilt around the player
  const openGear = (tab) => { pauseFor(); const seen = () => { const l = SAVE.loop(data); return JSON.stringify([l.hq, l.ch]); }, was = seen(); gearUI.show(mySave, async () => { gearUI.hide(); if (seen() === was) { resume(); return; } const b = game.sim.player(game.pid).body, p = [...b.p], yaw = input.yaw; await G.toBase(true); const n = game.sim.player(game.pid).body; n.p = p; n.yaw = input.yaw = yaw; }, tab); };
  const wants = (who) => { const l = SAVE.loop(data); return data.quests.quests.find((q) => q.who === who && ['new', 'back'].includes(questState(data, l, q))); };
  G.toBase = (quick) => menu.onPlay({ ...baseOpts(), wants, onQuest: () => openGear('tale'), quick });
  // the survival loop: the store screen, then the night or the day it leads to
  const playLoop = (place, raid = false) => { const l = SAVE.loop(data), night = l.phase === 'night', kit = kitFor(data, l, raid ? 'raid' : l.phase), U = data.loot.use; menu.onPlay({ level: raid ? 'raid' : night ? 'scav' : 'day', day: l.day, place, kit, mates: SAVE.mates(), freed: night && isFreed(l, placeOf(data, place).id) || undefined, eased: !night && !raid && easedToday(l) || undefined, char: SAVE.load().char || 'layla', scrap: kit.scrap * U.scrapPer + (kit.people || 0) * 10 + (kit.stock || 0), doorBonus: kit.parts * U.partDoor + (kit.door || 0), extraTime: kit.time || 0, quest: l.phase === 'night' ? tonight(data, l, placeOf(data, place).id) : null }); };
  G.loop = new LoopUI(document.getElementById('ui'), data, { click: () => audio.play?.('ui_click', null, { vol: 0.4 }), onGo: playLoop, onDistrict: (id) => menu.onPlay({ level: id }), onBack: () => { if (game?.show) lobby.show(); else if (game && game.o.level === 'base' && !game.ended) resume(); else if (game.o.attract) menu.title(); else menu.onQuit(); } });
  // contracts, open once the story has an ending
  G.deals = new DealUI(document.getElementById('ui'), data, { click: () => audio.play?.('ui_click', null, { vol: 0.4 }), done: () => audio.play?.('reward', null, { vol: 0.4 }) });
  const playDeal = (slot) => { const l = SAVE.loop(data), c = contracts(data, l)[slot], kit = contractKit(kitFor(data, l, c.level === 'day' ? 'day' : 'night'), c), U = data.loot.use; menu.onPlay({ level: c.level, space: c.space, day: c.day, place: c.place, contract: c, players: c.boss ? 3 : 1, kit, char: SAVE.load().char || 'layla', scrap: kit.scrap * U.scrapPer + (kit.people || 0) * 10 + (kit.stock || 0), doorBonus: kit.parts * U.partDoor + (kit.door || 0), extraTime: kit.time || 0 }); };
  G.showDeals = () => G.deals.show(mySave, () => (game?.show ? lobby.show() : game?.o.attract ? menu.title() : menu.onQuit()), playDeal);
  // the store screen, over the local save here and over the server's copy in co-op
  const gearUI = G.gear = new GearUI(document.getElementById('ui'), data, { click: () => audio.play?.('ui_click', null, { vol: 0.4 }), done: (op) => audio.play?.({ buy: 'reward', craft: 'swing_hit', up: 'reward', mod: 'mode_click', unmod: 'mode_click', sell: 'shard' }[op] || 'mantle', null, { vol: 0.4 }) });
  const mySave = { get: () => ({ loop: SAVE.loop(data), bank: SAVE.load().bank }), act: (a) => SAVE.gearAct(data, a) };
  G.loop.o.onGear = () => gearUI.show(mySave, () => { menu.refresh(); G.loop.show(); });
  // Tab at night: the bag. Alone, the world waits; with friends it does not
  const bag = (on) => { const v = game?.scview; if (!v || on === !!G.bagOpen) return; G.bagOpen = on; if (on) { document.exitPointerLock?.(); if (!game.net) game.paused = true; v.bag(true, (k) => { if (game.net) game.net.send({ t: 'drop', k }); else { game.sim.scav.drop(game.sim.player(game.pid), k); v.drawBag(game.sim.player(game.pid)); } }); } else { v.bag(false); if (game.net) input.lock(); else resume(); } };
  addEventListener('keydown', (e) => { if (e.code === 'Tab' && game?.scview && !game.o.attract && !game.ended && (!game.paused || G.bagOpen)) { e.preventDefault(); if (!e.repeat) bag(!G.bagOpen); } else if (e.code === 'Escape' && G.bagOpen) { e.preventDefault(); bag(false); } });
  addEventListener('bagclose', () => bag(false));
  menu.onLoop = () => { menu.hideAll(); G.loop.show(); };
  menu.onTree = () => { menu.hideAll(); tree.show(); };
  // ---- co-op: rooms, and matches that run on the server
  const coop = G.coop = new Coop(document.getElementById('ui'), {
    data, click: () => audio.play?.('ui_click', null, { vol: 0.4 }), onBack: () => menu.title(), tree: (src) => tree.show(src), gear: () => gearUI.show({ get: () => ({ loop: coop.c.profile.loop, bank: coop.c.profile.bank }), act: (a) => { coop.c.send({ t: 'gear', a }); return null; } }, () => coop.show(' '), 'store'), deals: () => G.deals.show({ get: () => ({ loop: coop.c.profile.loop }), act: (a) => coop.c.send({ t: 'gear', a }) }, () => coop.show(' ')), gearErr: (w) => gearUI.why(w), onProfile: () => { gearUI.draw(); if (!G.deals.e.classList.contains('hidden')) G.deals.draw(); if (tree.open && tree.src !== SAVE) tree.draw(); },
    onStart: async (S) => {
      try { await audio.init(); audio.resume(); } catch (e) { console.warn('audio', e); }
      if (S.level === 'd5') await loadSystemModel(); if (coop.c.S !== S) return;
      start({ net: coop.c, level: S.level, night: S.night, stage: S.stage, char: S.players.find((p) => p.id === S.pid)?.char });
      menu.hideAll(); menu.online(true); document.body.classList.remove('inmenu'); input.lock(); game.paused = false;
      if (qs.has('netbot')) game.netbot = new Bot(game.sim, game.pid, { skill: 0.8 }); // tests: a bot's hands on this client's controls
      // tell the server only once this page has really drawn the place: the first pictures can take seconds on a slow
      // graphics card, and the world must not run while a player cannot see it yet
      const g = game; for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
      if (game === g && coop.c.S === S) coop.c.loaded();
    },
    onLobby: () => { menu.online(false); document.exitPointerLock?.(); start({ attract: true, seed: 7 }); menu.hideAll(); document.body.classList.add('inmenu'); },
    onEnd: (r) => setTimeout(() => {
      if (!game?.net) return; game.ended = true; document.exitPointerLock?.(); const close = () => { game.hud.e.end.className = 'end'; }, host = coop.host;
      const st = { time: r.time, kills: r.kills, deaths: r.deaths, combos: r.combos, level: r.level, ending: r.ending };
      if (r.night) st.head = `<small>الليلة ${r.night}: ${SAVE.NIGHTS[r.night].name}</small><b>${r.won ? 'صمدت السينما' : 'سقط الباب'}</b>`;
      if (r.deal) { st.won = r.won; st.head = `<small>${r.deal.name}</small><b>${r.won ? 'تمّ العقد' : 'لم يتمّ العقد'}</b>`; st.nx = `${gainLines(data, r.gain || {}).join(' · ')}. جمعتَ <b>${r.got}</b> شظية. يُحفظ على الخادم.`; }
      else if (r.day) { st.head = `<small>${r.level === 'scav' ? 'الليلة' : r.level === 'raid' ? 'هجوم النهار' : 'النهار'} ${r.day}</small><b>${r.level === 'raid' ? (r.won ? 'حُرّر المكان' : 'انسحبتم') : r.level === 'scav' ? (r.won ? 'عدتم قبل الفجر' : 'أُغلق الباب') : r.won ? 'صمدت السينما' : 'سقط الباب'}</b>`; const L = gainLines(data, r.gain || {}); st.nx = `${L.length ? 'مخزنك: ' + L.join(' · ') + '. ' : ''}جمعتَ <b>${r.got}</b> شظية. يُحفظ على الخادم، منفصلًا عن اللعب الفردي.`; }
      else if (!r.ending) st.nx = `جمعتَ <b>${r.got}</b> شظية، وأنعشت رفاقك ${r.revives} مرة. تقدّم اللعب الجماعي يُحفظ على الخادم، منفصلًا عن قصتك الفردية.`;
      game.hud?.endScreen(st, { again: () => { if (coop.host) { close(); coop.c.send({ t: 'again' }); } }, againLabel: host ? 'ارجعوا إلى الغرفة' : 'ننتظر صاحب الغرفة', menu: () => { close(); menu.onQuit(); } });
    }, 2500),
  });
  menu.onCoop = () => { menu.hideAll(); coop.show(); };
  const start0 = start; start = (o) => { const g = start0(o); hookEnd(); return g; };
  addEventListener('keydown', (e) => { if (['Space', 'Enter', 'Escape'].includes(e.code)) game?.skipCine(); });
  // F2: the visual-upgrades panel (each upgrade on/off to compare); the game holds still while it is open
  upPanel(() => { G.upOpen = true; if (game && !game.o.attract) game.paused = true; input.unlock?.(); document.exitPointerLock?.(); },
    () => { G.upOpen = false; if (game?.o.show === 'lobby') lobby.show(); else if (game && !game.o.attract && !game.ended) { audio.hush?.(false); resume(); } });
  G.upShow = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'F2' }));
  G.up = { set: setUp, list: upList, u: UP, hdri: hdriInfo };
  // co-op: a match can start long after this player's last click, so the mouse may need one more
  // Esc steps back one screen; on the pause screen it returns to the game (the first Esc, which frees the mouse, opened it)
  addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || e.repeat || e.defaultPrevented) return; const seen = (id) => { const x = document.getElementById(id); return x && !x.classList.contains('hidden') && x.offsetParent !== null || x && getComputedStyle(x).display !== 'none' && !x.classList.contains('hidden'); };
    if (G.upOpen || G.bagOpen) return; for (const [m, b] of [['m-keys', 'b-back2'], ['m-set', 'b-back'], ['m-gear', 'g-back'], ['m-creds', 'cr-back']]) if (seen(m)) { if (m === 'm-keys' && menu.asked) return; e.preventDefault(); document.getElementById(b).click(); return; }
    if (seen('m-pause') && performance.now() - menu.pausedAt > 250) { e.preventDefault(); menu.click(); menu.onResume(); }
  });
  input.onNoLock = () => { if (game?.net && !game.paused) G.coop.net('اضغط على الشاشة لتتحكم'); };
  input.onCanvasClick = () => { if (input.onRegain) { input.onRegain(); return; } if (game?.net && !game.paused && !game.ended) { G.coop.net(''); input.lock(); } };
  input.onUnlock = () => { if (G.upOpen || G.bagOpen) return; if (game && !game.o.attract && !game.o.bot && !game.ended) { if (menu.m.pause.classList.contains('hidden') === false || document.body.classList.contains('inmenu')) return; back++; document.getElementById('ready').classList.add('hidden'); input.onRegain = null; game.paused = true; if (!game.net) audio.hush?.(true); menu.pause(); } };
  input.onPause = input.onUnlock;
  const touch = G.touch = new Touch(input, { force: qs.get('touch') === '1', playing: () => game && !game.o.attract && !game.ended && !G.upOpen && !G.bagOpen && !document.body.classList.contains('inmenu') && (!game.paused || (game.net && document.querySelector('#m-pause.hidden'))) && !game.forced, bag: () => game?.scview, act: { pause: () => input.onUnlock(), bag: () => bag(!G.bagOpen), cam: () => input.onCam() } });
  input.onTouchLock = () => touch.full(); addEventListener('blur', () => touch.clear()); document.addEventListener('visibilitychange', () => { if (document.hidden && touch.on && game && !game.paused) input.onUnlock(); }); (function tf() { touch.frame(); requestAnimationFrame(tf); })();
  input.onCam = () => { if (!game || game.o.attract) return; setTP(!TP.on); game.hud?.feed(TP.on ? 'الكاميرا: خلف الكتف' : 'الكاميرا: من عين اللاعب'); }; input.onShoulder = () => { if (TP.on) swapShoulder(); }; input.onInspect = () => { if (game?.view && !game.o.attract) game.view.showcase = 1.2; }; G.TP = TP;
  if (qs.has('play') || qs.has('bot')) { // tools: start straight into the game (bot drives the player)
    if (!qs.has('nosound')) await audio.init().catch(() => { });
    start({ bot: qs.has('bot'), seed: +(qs.get('seed') || 3), players: +(qs.get('players') || 1), level: qs.get('level') || 'arena', night: +(qs.get('night') || 1), stage: qs.has('stage') ? +qs.get('stage') : undefined, char: qs.get('char') || undefined, ...(['scav', 'day', 'raid'].includes(qs.get('level')) ? { day: +(qs.get('day') || 1), place: qs.get('place') || undefined, mates: +(qs.get('mates') || 0), kit: kitFor(data, SAVE.loop(data)) } : {}) }); menu.hideAll(); if (qs.get('warm') === '1') { const t = performance.now(); game.paused = true; await prepare(gfx, 60000); game.paused = false; G.warmMs = Math.round(performance.now() - t); }
  } else { menu.title(); if (coop.invite) menu.onCoop(); coop.resume(); }
  G.ready = true;
  let last = performance.now(), drawn = 0, told = 0, eased = 0; gfx.gov.shed = () => shed(() => { if (!eased++) game.hud?.feed?.('خُفّفت بعض المؤثرات ليبقى اللعب سلسًا.'); }); G.restartDrawn = () => { drawn = 0; };
  const loop = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    game.frame(dt); gfx.frameDt = dt; gfx.render(); gfx.gov.frame(dt * 1000); if (++drawn === 6) note('');
    if (gfx.gov.slow === 3 && !FAST.on && !told) { told = 1; game.hud?.feed?.('اللعبة ثقيلة على هذا الجهاز. اختر الجودة «منخفضة» من الإعدادات.'); try { if (!qs.has('q')) localStorage.setItem('q', 'low'); } catch { } }
    if (G.statsCb) G.statsCb(gfx.stats());
  };
  if (!qs.has('still')) gfx.r.setAnimationLoop(loop);
  else gfx.still = true;
  // tools: advance the game by n seconds of sim time and render one frame (deterministic captures)
  G.advance = async (sec, fdt = 1 / 30) => { for (let t = 0; t < sec; t += fdt) game.frame(fdt); gfx.frameDt = sec; gfx.render(); return gfx.stats(); };
  G.shot = async () => G.gfx.capture();
  // tools: stage scenes for screenshots / tests
  G.photosReady = photosReady;
  G.dbg = {
    spawn: async (type, dist = 6, ang = 0, o = {}) => { const { spawnEnemy } = await import('./core/enemies.js'); const S = game.sim, P = S.player(game.pid), y = P.body.yaw + ang; const e = spawnEnemy(S, type, [P.body.p[0] - Math.sin(y) * dist, P.body.p[1], P.body.p[2] - Math.cos(y) * dist], { instant: true, aware: o.aware ?? true, yaw: P.body.yaw + Math.PI }); return e.id; },
    clear: () => { game.sim.enemies.length = 0; if (game.sim.director) { game.sim.director.queue = []; game.sim.director.state = 'rest'; game.sim.director.t = 999; } },
    give: async (w) => { const { giveWeapon } = await import('./core/weapons.js'); giveWeapon(game.sim, game.sim.player(game.pid), w); },
    power: (id) => { const P = game.sim.player(game.pid); P.pw[id].owned = true; P.pw[id].cd = 0; },
    place: (x, y, z, yaw = 0, pitch = 0) => { const P = game.sim.player(game.pid); P.body.p = [x, y, z]; P.body.yaw = yaw; P.body.pitch = pitch; G.input.yaw = yaw; G.input.pitch = pitch; },
    input: (inp) => { game.forced = inp; },
    freeze: (on = true) => { for (const e of game.sim.enemies) e.frozen = on; },
    // character test: the five people in a row in front of the camera (pose, walk speed, facing), for close-up shots
    lineup: async (o = {}) => {
      const { People } = await import('./render/people.js'); const L = new People(gfx), who = o.who || ['layla', 'salim', 'nour', 'yassin', 'abu'];
      const P = game.sim.player(game.pid).body.p, yaw = game.sim.player(game.pid).body.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      let t = 0; const f0 = game.frame.bind(game);
      game.frame = (dt) => { f0(dt); t += dt; L.update(dt, who.map((w, i) => { const off = (i - (who.length - 1) / 2) * (o.gap ?? 0.9), d = o.dist ?? 2.6, sp = o.speed || 0, walkD = (o.walkAlong ? sp * t : 0);
        return { id: 'lu' + i, who: w, p: [P[0] + fx * d + rx * (off + walkD), o.y ?? 0, P[2] + fz * d + rz * (off + walkD)], yaw: yaw + Math.PI + (o.turn || 0), v: o.walkAlong ? [rx * sp, 0, rz * sp] : [Math.sin(yaw) * sp, 0, Math.cos(yaw) * sp], pose: o.pose, talk: o.talk || 0, at: o.look ? [P[0], 1.6, P[2]] : null };
      })); };
      if (o.nogun) game.noGun = true;
      if (o.light) { const THREE = await import('three/webgpu'); const k = new THREE.PointLight(0xfff0e0, o.light, 12, 1.6), f = new THREE.PointLight(0xa0c0ff, o.light * 0.35, 12, 1.6);
        k.position.set(P[0] + fx * 0.3 + rx * 1.2, 2.3, P[2] + fz * 0.3 + rz * 1.2); f.position.set(P[0] + fx * (o.dist ?? 2.6) * 1.6 - rx * 1.5, 2.0, P[2] + fz * (o.dist ?? 2.6) * 1.6 - rz * 1.5); gfx.scene.add(k, f); }
      game.lineup = L; return true;
    },
    // silhouette test: every surface black, sky white, no fog, rain or weapon
    // silhouette test: black shapes on white. depth=true (interiors, no sky): grey by distance, near dark -> far light
    sil: async (depth) => {
      const THREE = await import('three/webgpu'); const T = await import('three/tsl'); const blk = new THREE.MeshBasicNodeMaterial({ color: 0x000000 }); const S = gfx.scene;
      if (depth) blk.colorNode = T.vec3(T.smoothstep(1.5, 45, T.positionView.z.negate()).pow(0.8));
      S.traverse((o) => { if (o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) { if (o === game.world.sky || o === game.world.rain || o.material?.blending === THREE.AdditiveBlending || o.material?.transparent) o.visible = false; else o.material = blk; } });
      S.background = new THREE.Color(0xffffff); S.fog = null; S.fogNode = null; S.environment = null; game.view.vm.visible = false; game.world.farProxy && (game.world.farProxy.visible = false);
      game.sil = true; document.getElementById('hud').style.display = 'none';
    },
  };
}
boot().catch((e) => { console.error(e); if (e.message === 'no-webgl2') { document.getElementById('boot').innerHTML = '<div class="t">تعذّر تشغيل الرسوم</div><div class="s" style="font:18px/1.8 system-ui;max-width:34em">المتصفح لا يستطيع استعمال بطاقة الشاشة (WebGL2 غير متاح). فعّل «تسريع الأجهزة» من إعدادات المتصفح، أو حدّث المتصفح وتعريف بطاقة الشاشة، ثم أعد فتح الصفحة.</div>'; return; } G.error = e.message + '\n' + e.stack; document.getElementById('boot').innerHTML = '<div class="s" style="font:14px monospace;direction:ltr;white-space:pre-wrap;max-width:90vw">' + e.message + '\n' + e.stack + '</div>'; });
