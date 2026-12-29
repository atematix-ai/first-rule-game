// The contracts board: three offers, the skills that seals buy, and the records. `src` is where the record lives:
// this browser's save, or the server's copy in co-op (there the board only shows, and the host picks in the room).
import { contracts, perkCost, tierOf, worldEvent } from '../core/endless.js';
import { gearName } from './loopui.js';
const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export const seals = (n) => (n === 1 ? 'ختم واحد' : n === 2 ? 'ختمان' : n > 2 && n < 11 ? `${n} أختام` : `${n} ختمًا`);
export class DealUI {
  constructor(root, D, o) {
    this.D = D; this.o = o; root.insertAdjacentHTML('beforeend', '<div class="menu hidden card deal" id="m-deal"><div class="h">عقود المدينة</div><p class="dsub"></p><div class="deals"></div><h4></h4><div class="perks"></div><p class="rec"></p><div class="btns"><button id="dl-back">رجوع</button></div></div>');
    this.e = document.getElementById('m-deal'); document.getElementById('dl-back').onclick = () => { o.click(); this.hide(); this.back(); };
  }
  hide() { this.e.classList.add('hidden'); }
  show(src, back, go) { this.src = src; this.back = back; this.go = go; this.draw(); this.e.classList.remove('hidden'); document.body.classList.add('inmenu'); }
  draw() {
    if (!this.src) return; const D = this.D, E = D.endless, L = this.src.get().loop, q = (s) => this.e.querySelector(s), W = worldEvent(D, L.day);
    q(".dsub").textContent = `المستوى ${tierOf(L) + 1}. كل ثلاثة عقود ناجحة ترفع المستوى، والصعوبة والأجر معه. بعد كل عقد تنهيه، نجح أو فشل، تأتي ثلاثة جديدة.` + (W ? ` في المدينة الآن: ${W.name}.` : '');
    const box = q('.deals'); box.textContent = '';
    for (const c of contracts(D, L)) {
      const d = mk('div', 'deal ' + c.type); d.append(mk('b', '', c.name), mk('small', '', c.place ? D.city.places.find((p) => p.id === c.place).name : c.boss ? 'ساحة الحاكم، ومعك رفيقان' : 'سينما النصر'), mk('p', '', c.d));
      const M = mk('div', 'mods'); for (const id of c.mods) { const m = E.mods.find((x) => x.id === id), s = mk('span', '', m.name); s.title = m.d; s.append(mk('small', '', m.d)); M.append(s); } d.append(M, mk('div', 'pay', `${c.pay.shard} ◆ · ${seals(c.pay.seals)} · ${gearName(D, c.pay.gear)}`));
      if (this.go) { const b = mk('button', 'main', 'اقبل العقد'); b.onclick = () => { this.o.click(); this.hide(); this.go(c.slot); }; d.append(b); } box.append(d);
    }
    q('h4').textContent = `مهارات دائمة — معك ${L.end.seals ? seals(L.end.seals) : 'صفر أختام'}`; const P = q('.perks'); P.textContent = '';
    for (const p of E.perks) { const h = L.end.perks[p.id] || 0, max = h >= E.perkMax, c = perkCost(L, p.id), b = mk('button', ''); b.append(mk('b', '', p.name), mk('small', '', `${p.d} لكل درجة`), mk('i', '', '●'.repeat(h) + '○'.repeat(E.perkMax - h)), mk('span', '', max ? 'اكتملت' : seals(c))); b.disabled = max || L.end.seals < c; b.onclick = () => { this.src.act({ op: 'perk', id: p.id }); this.o.done(); this.draw(); }; P.append(b); }
    const ec = Object.values(L.end.echo).reduce((a, n) => a + n, 0); q('.rec').textContent = `عقود ناجحة: ${L.end.wins} من ${L.end.n} · أصداء حكام هزمتها: ${ec} · أطول صمود: ${L.end.best} موجة`;
  }
}
