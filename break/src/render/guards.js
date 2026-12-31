// Draws the Guardians: living people in helmets and vests (see src/core/guards.js), with the same bodies, walk and
// hands as the friends. A knocked-out guard folds to the ground and the light of the chip on the helmet goes out.
import { People } from './people.js';

const GUN = { guard: 'pulse', warden: 'roar', medic: 'knock' }, WHO = { guard: ['guardA', 'guardB', 'guardC'], warden: ['warden'], medic: ['medic'] };
export const BARK = { spotted: 'هدف أمامنا!', flank: 'سألتفّ من الجانب', push: 'تقدّموا، سأغطّيكم', cover: 'غطّوني!', hurt: 'أُصبت! أتراجع', reload: 'أعيد التلقيم!', mend: 'اثبت، سأعالجك', search: 'فقدتُه. فتّشوا المكان', body: 'سقط واحد منا! فتّشوا', open: 'أحدٌ مرّ من هنا' };
export class GuardView {
  constructor(gfx, sim) { this.sim = sim; this.people = new People(gfx); }
  onEvent(ev, hud) {
    this.people.onEvent(ev); if (ev.t === 'bark') { const c = this.cam; if (c && Math.hypot(c.x - ev.p[0], c.z - ev.p[2]) < 28) hud?.onEvent({ t: 'say', who: 'حارس', text: BARK[ev.k] }); }
  }
  update(dt, alpha, cam) {
    this.cam = cam; const L = [];
    for (const e of this.sim.enemies) { if (!e.def.human) continue; const b = e.body, pp = e._pp || b.p, W = WHO[e.type] || WHO.guard, v = b.v, moving = Math.hypot(v[0], v[2]);
      L.push({ id: 'g' + e.id, who: W[e.id % W.length], p: [0, 1, 2].map((i) => pp[i] + (b.p[i] - pp[i]) * alpha), yaw: e.yaw, v, gun: GUN[e.type], aim: 0, at3: e.aware ? this.sim.player(e.target)?.body.p : null, ready: !e.aware || (moving > 4 && !(e.hitT < 0.3)), dead: !e.alive, pose: e.alive ? null : 'down', crouch: e.alive && b.h < 1.4 ? 0.7 : 0, air: e.state === 'air', hit: e.hitT < 0.35 ? 1 - e.hitT / 0.35 : 0, out: !e.alive }); }
    this.people.update(dt, L);
  }
  dispose() { this.people.dispose(); }
}
