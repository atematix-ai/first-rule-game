// Everything a place can show is made ready behind the loading card, so nothing is built in the middle of a fight.
// Before this, only what stood in front of the camera was prepared, and for another picture format than the one drawn:
// the first look round, the first clone of each kind, the first muzzle flash each stopped the game while the card worked.
import * as THREE from 'three/webgpu';
import { FAST, fastFrame } from './fast.js';
import { skyReady } from './hdri.js';

// one body of every kind this place may send, only while preparing
function cast(game) {
  const out = [], sim = game?.sim, D = sim?.D; if (!D || game.o.attract) return () => { }; const text = JSON.stringify(sim.level.data), loop = !!(sim.scav || sim.night), away = [0, -60, 0];
  for (const def of D.enemies.list) {
    if (def.noModel || def.human || !(text.includes(`"${def.id}"`) || (loop && !def.boss)) || [...game.actors.map.values()].some((A) => A.e.type === def.id)) continue;
    const id = 'warm:' + def.id; try { game.actors.make({ id, type: def.id, def, scale: 1, yaw: 0, body: { p: away } }); out.push(() => { const A = game.actors.map.get(id); if (A) game.actors.root.remove(A.holder); game.actors.map.delete(id); }); } catch { /* it will be made when it comes */ }
  }
  const P = game.guards?.people; if (P && (loop || /"(guard|gunner2|warden|medic)"/.test(text))) for (const who of ['guardA', 'guardB', 'guardC', 'warden', 'medic']) { const id = 'warm:' + who, A = P.make(id, who); if (A) out.push(() => { P.root.remove(A.holder); P.map.delete(id); }); }
  return () => out.forEach((f) => f());
}
// for a moment nothing is hidden or out of view; returns the way back
function reveal(gfx) {
  const back = []; gfx.scene.traverse((o) => {
    if (o.isLight || o.isCamera) return; const { visible, frustumCulled } = o, mask = o.layers.mask, count = o.isInstancedMesh ? o.count : null;
    if (visible && !frustumCulled && mask & 1 && count !== 0) return;
    back.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; o.layers.mask = mask; if (count === 0) o.count = 0; }); o.visible = true; o.frustumCulled = false; if (o.isMesh) o.layers.enable(0); if (count === 0) o.count = 1;
  });
  return () => back.forEach((f) => f());
}
export async function warm(gfx, game, ms, tell) {
  const r = gfx.r, end = performance.now() + ms, wait = (t) => new Promise((q) => setTimeout(q, t)); let gone = () => { };
  try {
    // the fuller qualities light a place on its first frame and would build everything twice: only what stands in view is built, in the background
    if (!FAST.on) { await Promise.race([skyReady(), wait(Math.min(ms, 6000))]); game?.frame(0); await Promise.race([gfx.scenePass.compileAsync(r), wait(ms)]); return; }
    gone = cast(game); let back = reveal(gfx), job;
    const all = r.compileAsync; try { if (FAST.on) fastFrame(gfx.scene, gfx.cam); r.compileAsync = (s, c, t) => all.call(r, s, c, t ?? null, (a, b) => tell?.(typeof a === 'number' ? (b ? a / b : a) : (a?.loaded ?? 0) / (a?.total || 1))); job = gfx.scenePass.compileAsync(r); } finally { r.compileAsync = all; back(); }
    await Promise.race([job, wait(ms)]); if (performance.now() >= end) return;
    // one hidden picture sends every shape and picture to the card's memory
    back = reveal(gfx); try { gfx.render(); } finally { back(); } await wait(0);
  } catch (e) { console.warn('warm', e); } finally { gone(); }
}
