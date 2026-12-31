// The store: what you wear, the grid of everything you own, the workshop, and the merchant. One screen for both modes:
// single player acts on the local save, co-op sends the same action to the server and redraws from its answer.
// src = { get: () => ({ loop, bank }), act: (a) => result | null (null: the answer comes later, call draw()) }
import { questState } from '../core/story.js';
import { gearName } from './loopui.js';
import { placeOf } from '../core/daynight.js';
import { MAXLV, cheaper, costOf, lv } from '../core/hq.js';
import { act, defOf, kgOf, nameOf, priceOf, rarOf, sellOf, stockFor, gunStats, WEAR, worn } from '../core/gear.js';
import { icon } from './icons.js';
const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const SLOTS = [['k', 'مسدّسك'], ['a', 'السلاح الأول'], ['b', 'السلاح الثاني'], ['c', 'السلاح الثالث'], ['m', 'سلاح اليد'], ['vest', 'السترة'], ['pack', 'الحقيبة']];
const WHY = { nofit: 'لا مكان لها هنا.', full: 'المخزن ممتلئ. بع شيئًا أو فكّكه أولًا.', poor: 'ينقصك ما يلزم.', sold: 'بيعت هذه القطعة.', noslot: 'لا تركب هنا.', max: 'وصلت إلى أعلى مستوى.', gone: 'لم تعد هذه القطعة موجودة.', bad: 'تعذّر تنفيذ ذلك.', inmatch: 'لا يمكن تغيير العتاد أثناء المهمة.' };
const need = (D, n) => Object.entries(n).map(([k, v]) => `${v} ${k === 'shard' ? 'شظية' : D.loot.items[k].name}`).join('، ');
export const picOf = (it) => `./assets/ui/gear/${it.id}.webp`;
// the numbers worth comparing: [name, value, higher is better]
export function statsOf(D, it) {
  if (it.k === 'vest') return [['الدرع', defOf(D, it).armor[it.r], 1], ['الليالي الباقية', it.d ?? 0, 1]]; if (it.k === 'pack') return [['سعة إضافية (كغ)', defOf(D, it).room[it.r], 1]]; if (it.k === 'mod') return [];
  const W = gunStats(D, it.id, it), melee = W.kind === 'melee', dps = W.dps || (W.dmg || 0) * (W.pellets || 1) * (W.rpm || 60) / 60, o = [['الضرر', Math.round(W.dps || (W.dmg || 0) * (W.pellets || 1)), 1], ['الضرر في الثانية', Math.round(dps), 1]];
  if (!melee) o.push(['المخزن', W.mag, 1], ['التعمير (ث)', +(+W.reload).toFixed(1), 0], ['الارتداد', +((W.recoil?.pitch || 0) * 100).toFixed(1), 0]); else o.push(['المدى (م)', W.range, 1]); return o;
}
export class GearUI {
  constructor(root, data, o) {
    this.D = data; this.o = o; this.tab = 'store'; const e = this.e = mk('div', 'menu hidden card gear'); e.id = 'm-gear'; root.append(e);
    e.innerHTML = '<div class="gh"><button id="g-back">رجوع</button><div class="tabs" role="tablist"></div><div class="purse"></div></div><div class="gb"><div class="wearp"></div><div class="mid"></div><aside class="det"></aside></div><div class="gm" role="status"></div>';
    for (const [id, n] of [['store', 'العتاد'], ['shop', 'التاجر'], ['work', 'الورشة'], ['hq', 'المقر'], ['tale', 'الحكايات']]) { const b = mk('button', 'tab', n); b.setAttribute('role', 'tab'); b.onclick = () => { o.click(); this.tab = id; this.sel = this.selS = null; this.draw(); }; b.dataset.id = id; this.q('.tabs').append(b); }
    this.q('#g-back').onclick = () => { o.click(); this.hide(); this.onBack?.(); };
    addEventListener('pointermove', (ev) => this.dragMove(ev)); addEventListener('pointerup', (ev) => this.dragEnd(ev)); addEventListener('pointercancel', () => this.dragStop());
  }
  q(s) { return this.e.querySelector(s); }
  get open() { return !this.e.classList.contains('hidden'); }
  show(src, onBack, tab = 'store') { this.src = src; this.onBack = onBack; this.tab = tab; this.sel = this.selS = null; this.e.classList.remove('hidden'); document.body.classList.add('inmenu'); this.msg(''); this.draw(); }
  hide() { this.dragStop(); this.e.classList.add('hidden'); }
  msg(t) { this.q('.gm').textContent = t; }
  why(c) { this.msg(WHY[c] || WHY.bad); }
  do(a) { const q = this.src.act(a); if (q && !q.ok) this.why(q.why); else { this.msg(''); if (q) this.o.done?.(a.op); } if (q) this.draw(); }
  itemEl(it, cls) { const D = this.D, b = mk('button', 'gi ' + cls), i = mk('img'); i.src = picOf(it); i.alt = ''; i.draggable = false; b.append(i); b.style.setProperty('--r', D.gear.rarity[rarOf(D, it)].color); b.setAttribute('aria-label', `${nameOf(D, it)}، ${D.gear.rarity[rarOf(D, it)].name}`); const n = Object.keys(it.m || {}).length; if (n) b.append(mk('em', '', '+' + n)); if (it.k === 'vest' && (it.d ?? 0) <= 0) b.classList.add('broken'); return b; }
  pick(it, shop = null) { this.sel = it.u ?? null; this.selS = shop; this.draw(); }
  draw() {
    if (!this.open) return; const D = this.D, { loop: L, bank } = this.L = this.src.get(); for (const b of this.q('.tabs').children) b.setAttribute('aria-selected', b.dataset.id === this.tab);
    const P = this.q('.purse'); P.textContent = ''; P.append(mk('b', '', `${bank} ◆`)); for (const k in D.gear.goods) { const s = mk('span', L.stash[k] ? '' : 'nil'); s.title = D.loot.items[k].name; s.setAttribute('aria-label', `${D.loot.items[k].name} ${L.stash[k] || 0}`); s.append(icon(k), mk('b', '', L.stash[k] || 0)); P.append(s); }
    const W = this.q('.wearp'); W.textContent = ''; for (const [s, n] of SLOTS) { const it = worn(L, s), d = mk('div', 'ws' + (it && it.u === this.sel ? ' sel' : '')); d.dataset.s = s; d.append(mk('small', '', n)); if (it) { const b = this.itemEl(it, 'w'); b.onclick = () => this.pick(it); this.dragOn(b, it); d.append(b); } else d.append(mk('i', '', 'فارغ')); W.append(d); }
    const M = this.q('.mid'); M.textContent = ''; this[this.tab](M, L, bank); this.detail(L, bank);
  }
  // ---- tab 1: the grid
  store(M, L) {
    const D = this.D, [w, h] = D.gear.grid, G = this.gridE = mk('div', 'grid'); G.dir = 'ltr'; G.style.setProperty('--w', w); G.style.setProperty('--h', h); const on = new Set(Object.values(L.wear));
    for (const it of L.gear) { if (on.has(it.u)) continue; const [a, b] = defOf(D, it).size, e = this.itemEl(it, it.u === this.sel ? 'sel' : ''); e.style.gridArea = `${it.y + 1} / ${it.x + 1} / span ${b} / span ${a}`; e.onclick = (ev) => { const two = this.ck === it.u && ev.detail === 2; this.ck = it.u; if (two && it.k !== 'mod') this.do({ op: 'wear', u: it.u }); else this.pick(it); }; this.dragOn(e, it); G.append(e); }
    const r = mk('div', 'gt'); const s = mk('button', '', 'رتّب المخزن'); s.onclick = () => this.do({ op: 'sort' }); r.append(s, mk('small', '', 'اسحب القطعة لتنقلها أو لتلبسها. النقر المزدوج يلبسها مباشرة.')); M.append(G, r);
  }
  // ---- tab 2: the merchant
  shop(M, L, bank) {
    const D = this.D, got = L.shop.day === L.day ? L.shop.got : [], S = stockFor(D, L.day, lv(L, 'stall')), g = mk('div', 'shelf'); M.append(mk('small', 'hint', `بضاعة ${L.phase === 'night' ? 'الليلة' : 'النهار'} ${L.day}. تتغيّر كل يوم. اختر قطعة من مخزنك لتبيعها.`));
    for (const o of S) { const b = o.it ? this.itemEl(o.it, 'sh') : mk('button', 'gi sh good'); if (!o.it) b.append(icon(o.good), mk('u', '', `${o.n}`)); b.append(mk('span', '', o.it ? nameOf(D, o.it) : D.loot.items[o.good].name), mk('b', bank < o.price ? 'no' : '', got.includes(o.i) ? 'بيعت' : `${o.price} ◆`)); b.disabled = got.includes(o.i); if (this.selS?.i === o.i) b.classList.add('sel'); b.onclick = () => (o.it ? this.pick(o.it, o) : this.do({ op: 'buy', i: o.i })); g.append(b); }
    M.append(g); const f = mk('div', 'sellg'); f.append(mk('small', '', 'بع من المواد:')); for (const k in D.gear.goods) { const n = L.stash[k] || 0, c = Math.min(5, n), b = mk('button', '', `${D.loot.items[k].name} ×${c || 5} = ${Math.max(c >= 3 ? 1 : 0, Math.floor(D.gear.goods[k] * (c || 5) * D.gear.sell))} ◆`); b.disabled = !n; b.onclick = () => this.do({ op: 'sell', good: k, n: c }); f.append(b); } M.append(f, mk('small', 'hint', 'عتادك:')); this.store(M, L);
  }
  // ---- tab 3: the workshop
  work(M, L, bank) {
    const D = this.D, g = mk('div', 'recs'); for (const R0 of D.gear.recipes) { const R = { ...R0, need: cheaper(D, L, R0.need) }, id = R.mod || R.vest || R.pack, b = mk('button', 'rec'), ok = Object.entries(R.need).every(([k, n]) => (L.stash[k] || 0) >= n); if (id) { const i = mk('img'); i.src = picOf({ id }); i.alt = ''; b.append(i); } else b.append(icon(R.good || Object.keys(R.give || R.out || {})[0] || 'parts')); b.append(mk('b', '', R.name), mk('small', '', need(D, R.need))); b.disabled = !ok; b.onclick = () => this.do({ op: 'craft', id: R.id }); g.append(b); }
    M.append(mk('small', 'hint', 'اصنع من المواد التي جمعتها، أو اختر قطعة لترقيتها وتركيب ملحقاتها.'), g); this.store(M, L);
  }
  // ---- tab 5: the stories people ask for, and the notes found so far
  tale(M, L) {
    const D = this.D, g = mk('div', 'tales'), N = D.quests.notes, by = (w) => ({ salim: 'سليم', nour: 'نور', yassin: 'ياسين', layla: 'ليلى', abu: 'أبو ياسين' })[w] || D.chat.roles[w]?.name || ''; M.append(g);
    for (const Q of D.quests.quests) {
      const s = questState(D, L, Q), n = L.q[Q.id] || 0, d = mk('div', 'talec ' + s); d.append(mk('b', '', s === 'shut' ? 'حكاية لم تبدأ' : Q.name), mk('small', '', s === 'shut' ? `تبدأ في الليلة ${Q.day}` : by(Q.who)));
      if (s !== 'shut') d.append(mk('p', '', s === 'done' ? Q.end : `«${Q.ask}»`)); if (s === 'on') { const S = Q.steps[n - 1]; d.append(mk('em', '', `${n} من ${Q.steps.length}: ${S.goal} — ${placeOf(D, S.place).name}`)); }
      if (s === 'new' || s === 'back') { const G = Object.entries(Q.gift).filter(([k]) => k !== 'gear').map(([k, v]) => (k === 'shard' ? `${v} شظية` : `${v} ${D.loot.items[k].name}`)).concat(gearName(D, Q.gift.gear)).join('، '), b = mk('button', '', s === 'new' ? 'سأفعل' : `أخبر ${by(Q.who)} بما وجدت: ${G}`); b.onclick = () => this.do({ op: 'quest', id: Q.id }); if (s === 'new' || !Q.choice) d.append(b); else d.append(mk('p', 'gift', `تحصل على: ${G}. والقرار لك، ولا رجوع فيه:`)); }
      // the decision at the end: two ways, each with an effect that stays
      if (Q.choice && (s === 'back' || (s === 'done' && !L.ch[Q.id]))) for (const c of ['a', 'b']) { const x = Q.choice[c], b = mk('button', 'pick'); b.append(mk('b', '', x.name), mk('small', '', x.d)); b.onclick = () => this.do({ op: 'quest', id: Q.id, c }); d.append(b); }
      if (L.ch[Q.id]) { const x = Q.choice[L.ch[Q.id]]; d.append(mk('p', 'chosen', `${x.name}: ${x.t}`), mk('small', 'fx', x.d)); } g.append(d);
    }
    M.append(mk('h4', '', `مذكرات المدينة: ${L.notes.length} من ${N.length}`)); const ns = mk('div', 'notes'); for (const x of N) { if (!L.notes.includes(x.id)) continue; const e = mk('details'); e.append(mk('summary', '', `${x.name} · ${placeOf(D, x.place).name}`), mk('p', '', x.t)); ns.append(e); } if (!L.notes.length) ns.append(mk('small', '', 'في كل مكان تبحث فيه ورقتان تركهما أحد.')); M.append(ns);
  }
  // ---- tab 4: the headquarters: every station, its level, what the next one gives and costs
  hq(M, L, bank) {
    const D = this.D, g = mk('div', 'hqs'); M.append(mk('small', 'hint', `محطات سينما النصر. في المقر ${L.people} من الناجين، يجمعون خردة بعد كل نهار تكسبه.`), g);
    for (const S of D.hq.stations) { const n = lv(L, S.id), c = costOf(D, L, S.id), d = mk('div', 'hqc'), dots = mk('span', 'lv'); dots.setAttribute('aria-label', `المستوى ${n} من ${MAXLV}`); for (let i = 0; i < MAXLV; i++) dots.append(mk('i', i < n ? 'on' : ''));
      const b = mk('button', '', c ? `${n ? 'طوّر' : 'جهّز'}: ${need(D, c)}` : 'اكتملت'); b.disabled = !c || Object.entries(c).some(([k, v]) => (k === 'shard' ? bank : L.stash[k] || 0) < v); b.onclick = () => this.do({ op: 'hq', id: S.id }); d.append(mk('b', '', S.name), dots, mk('small', '', S.d), b); g.append(d); }
  }
  // ---- the chosen item: numbers against what is worn, and everything that can be done with it
  detail(L, bank) {
    const D = this.D, G = D.gear, E = this.q('.det'), it = this.selS ? this.selS.it : L.gear.find((i) => i.u === this.sel); E.textContent = ''; if (!it) { E.append(mk('small', 'hint', 'اختر قطعة لترى تفاصيلها.')); return; }
    const d = defOf(D, it), r = G.rarity[rarOf(D, it)], on = it.u && Object.keys(L.wear).find((s) => L.wear[s] === it.u), W = it.k === 'gun' && D.weapons.list.find((w) => w.id === it.id), i = mk('img', 'pic'); i.src = picOf(it); i.alt = ''; E.style.setProperty('--r', r.color); E.append(i, mk('b', 'nm', nameOf(D, it)), mk('small', 'rr', `${r.name}${d.class ? ' · ' + d.class : ''} · ${kgOf(D, it).toFixed(1)} كغ`)); if (d.d || W?.desc) E.append(mk('p', '', d.d || W.desc));
    // compare: with the same gun if worn, else with the first gun in a like slot
    let C = null; if (!on && it.k !== 'mod') { const like = Object.keys(WEAR).filter((s) => WEAR[s] === (it.k === 'gun' ? (W.kind === 'melee' ? 'melee' : 'gun') : it.k)).map((s) => worn(L, s)).filter(Boolean); C = like.find((x) => x.id === it.id) || like.find((x) => x.u !== 1) || null; }
    const S = statsOf(D, it), Q = C ? statsOf(D, C) : null; if (S.length) { const t = mk('div', 'cmp'); if (C) t.append(mk('small', 'hint', `مقارنة بـ ${nameOf(D, C)} (${G.rarity[rarOf(D, C)].name})`)); for (const [n, v, up] of S) { const o = Q?.find((x) => x[0] === n), row = mk('div', ''); row.append(mk('span', '', n), mk('b', '', v)); if (o && o[1] !== v) { const better = (v > o[1]) === !!up; row.append(mk('i', better ? 'up' : 'dn', `${v > o[1] ? '▲' : '▼'} ${+Math.abs(v - o[1]).toFixed(1)}`)); } t.append(row); } E.append(t); }
    const B = mk('div', 'acts'), add = (t, a, off, c = '') => { const b = mk('button', c, t); b.disabled = !!off; b.onclick = () => { this.o.click(); this.do(a); if (a.op === 'buy') { this.selS = null; this.draw(); } }; B.append(b); };
    if (this.selS) { add(`اشترِ بـ ${this.selS.price} ◆`, { op: 'buy', i: this.selS.i }, bank < this.selS.price || (L.shop.day === L.day && L.shop.got.includes(this.selS.i)), 'main'); E.append(B); return; }
    if (it.k === 'gun' && d.mods.length) { const m = mk('div', 'mods'); for (const s of d.mods) { const id = it.m[s], row = mk('div', ''), have = L.gear.filter((x) => x.k === 'mod' && G.mods[x.id].slot === s && x.id !== id); row.append(mk('span', '', G.slots[s])); if (id) { const b = mk('button', 'on', G.mods[id].name + ' ✕'); b.title = 'انزعها'; b.onclick = () => this.do({ op: 'unmod', u: it.u, s }); row.append(b); } const seen = new Set(); for (const x of have) { if (seen.has(x.id)) continue; seen.add(x.id); const b = mk('button', '', G.mods[x.id].name); b.title = G.mods[x.id].d; b.onclick = () => this.do({ op: 'mod', u: x.u, g: it.u }); row.append(b); } if (!id && !have.length) row.append(mk('i', '', 'فارغ')); m.append(row); } E.append(m); }
    if (it.k === 'mod') { const on2 = L.gear.filter((g) => g.k === 'gun' && G.guns[g.id].mods.includes(d.slot)).slice(0, 5); for (const g of on2) add(`ركّبها على ${nameOf(D, g)}`, { op: 'mod', u: it.u, g: g.u }, g.m[d.slot] === it.id); }
    else if (it.u !== 1) add(on ? 'أعدها إلى المخزن' : it.k === 'gun' ? 'احملها معك' : 'البسها', on ? { op: 'off', u: it.u } : { op: 'wear', u: it.u }, false, 'main');
    if (it.k !== 'mod' && it.r < 3) { const n = cheaper(D, L, G.upgrade[it.r]), { shard, ...m } = n; add(`رقِّها إلى «${G.rarity[it.r + 1].name}»: ${need(D, n)}`, { op: 'up', u: it.u }, bank < shard || Object.entries(m).some(([k, v]) => (L.stash[k] || 0) < v)); }
    if (it.k === 'vest' && it.d < d.wear) add(`أصلحها: ${need(D, cheaper(D, L, G.repair))}`, { op: 'fix', u: it.u }, Object.entries(cheaper(D, L, G.repair)).some(([k, v]) => (L.stash[k] || 0) < v));
    if (it.u !== 1) { add(`بعها بـ ${sellOf(D, it)} ◆`, { op: 'sell', u: it.u }); const v = Math.max(1, Math.round(priceOf(D, it) / 22)); add(`فكّكها: ${v} خردة${Math.floor(v / 4) ? ` و${Math.floor(v / 4)} قطع` : ''}`, { op: 'scrap', u: it.u }); } E.append(B);
  }
  // ---- dragging: onto a grid cell or onto a body slot
  dragOn(e, it) { if (it.u === 1) return; e.addEventListener('pointerdown', (ev) => { if (ev.button) return; const R = e.getBoundingClientRect(); this.dr = { it, e, x0: ev.clientX, y0: ev.clientY, ox: ev.clientX - R.left, oy: ev.clientY - R.top, on: false }; }); }
  cell(ev) { const D = this.D, d = this.dr, R = this.gridE?.isConnected && this.gridE.getBoundingClientRect(); if (!R) return null; const c = R.width / D.gear.grid[0], [w, h] = defOf(D, d.it).size, worn1 = d.e.classList.contains('w'), x = Math.round((ev.clientX - R.left - (worn1 ? w * c / 2 : d.ox)) / c), y = Math.round((ev.clientY - R.top - (worn1 ? h * c / 2 : d.oy)) / c); return x >= 0 && y >= 0 && x + w <= D.gear.grid[0] && y + h <= D.gear.grid[1] ? { x, y, w, h, c } : null; }
  dragMove(ev) {
    const d = this.dr; if (!d) return; if (!d.on) { if (Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 6) return; d.on = true; d.g = d.e.cloneNode(true); d.g.className = 'gi ghost'; const c = (this.gridE?.getBoundingClientRect().width || 480) / this.D.gear.grid[0], [w, h] = defOf(this.D, d.it).size; d.g.style.cssText += `;width:${w * c}px;height:${h * c}px`; document.body.append(d.g); d.m = mk('div', 'mark'); }
    const g = d.g.getBoundingClientRect(); d.g.style.left = ev.clientX - g.width / 2 + 'px'; d.g.style.top = ev.clientY - g.height / 2 + 'px'; const k = this.cell(ev); if (k) { if (d.m.parentNode !== this.gridE) this.gridE.append(d.m); d.m.style.gridArea = `${k.y + 1} / ${k.x + 1} / span ${k.h} / span ${k.w}`; d.m.classList.toggle('bad', !act(this.D, this.L.loop, 0, { op: 'move', u: d.it.u, x: k.x, y: k.y }).ok); } else d.m.remove();
  }
  dragEnd(ev) { const d = this.dr; if (!d) return; if (!d.on) { this.dr = null; return; } const k = this.cell(ev), s = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.ws')?.dataset.s; this.dragStop(); const eat = (e) => e.stopPropagation(); addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => { removeEventListener('click', eat, true); if (s) this.do({ op: 'wear', u: d.it.u, s }); else if (k) this.do({ op: 'move', u: d.it.u, x: k.x, y: k.y }); }, 0); }
  dragStop() { this.dr?.g?.remove(); this.dr?.m?.remove(); this.dr = null; }
}
