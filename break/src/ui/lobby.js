// The lobby: the hall of Cinema Al-Nasr before the show. Four pages over one live stage:
// the programme (every way to play), the friends (who goes in, and in what), the arms (what they carry), the record.
import { featTier } from '../core/feats.js';
import * as SAVE from './save.js';
import { ENDINGS, NIGHTS } from './save.js';
import { WEAR, defOf, nameOf, rarOf, worn } from '../core/gear.js';
import { DYES, dyeOf, fitOpen, needText, rankOf } from '../core/rank.js';
import { picOf, statsOf } from './gearui.js';
const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const SLOTS = [['k', 'المسدّس'], ['a', 'السلاح الأول'], ['b', 'السلاح الثاني'], ['c', 'السلاح الثالث'], ['m', 'سلاح اليد'], ['vest', 'السترة'], ['pack', 'الحقيبة']];
const PAGES = [['play', 'العرض'], ['who', 'الرفاق'], ['arms', 'العتاد'], ['rec', 'السجل']], TINT = { d1: '#ff5a2e', d2: '#d9a441', d3: '#7fb6d8', d4: '#8fe0e8', d5: '#b48cff' };
// the scale of each number in the arms page, so bars can be compared between guns
const FULL = { 'الضرر': 160, 'الضرر في الثانية': 420, 'المخزن': 90, 'التعمير (ث)': 4, 'الارتداد': 100, 'المدى (م)': 4, 'الدرع': 100, 'الليالي الباقية': 12, 'سعة إضافية (كغ)': 24 };
export class Lobby {
  constructor(root, D, o) {
    this.D = D; this.o = o; this.hand = 'k'; this.page = 'play'; this.sel = null;
    root.insertAdjacentHTML('beforeend', `<div class="menu hidden lobby" id="m-lobby"><header class="lt"><div class="mark" aria-hidden="true">اكسرها</div><nav class="pages" role="tablist"></nav><div class="pro"><div class="rk"><b></b><span></span></div><div class="xp"><i></i></div><span class="bk"></span></div></header>
      <section class="pg play"><nav class="modes" aria-label="طرق اللعب"></nav><div class="crew"></div><div class="tick"><div class="stub"><small></small><b></b></div><div class="face"><h2></h2><p></p><button class="go"></button></div></div></section>
      <section class="pg who"><nav class="names"></nav><div class="look"><h4>الزيّ</h4><div class="fits"></div><small class="need"></small><h4>الألوان</h4><div class="dyes"></div></div></section>
      <section class="pg arms"><div class="slots"></div><div class="spec"></div><div class="own"></div></section>
      <section class="pg rec"><div class="ranks"></div><div class="life"></div></section>
      <footer class="btns row"><button id="lo-set">الإعدادات</button><button id="lo-film">المقدّمة</button><button id="lo-cr">الأسماء</button><button id="lo-back">القائمة الرئيسية</button></footer></div>`);
    this.e = document.getElementById('m-lobby'); const B = { set: 'onSettings', film: 'onFilm', cr: 'onCredits', back: 'onBack' }; for (const k in B) document.getElementById('lo-' + k).onclick = () => { o.click(); this.hide(); o[B[k]](); };
    const N = this.q('.pages'); for (const [id, t] of PAGES) { const b = mk('button', '', t); b.dataset.id = id; b.setAttribute('role', 'tab'); b.onclick = () => this.go(id); N.append(b); }
    // drag anywhere that is not a panel to turn the friend or the weapon
    let x = null; this.e.addEventListener('pointerdown', (e) => { if (e.target === this.e || e.target.classList.contains('pg')) { x = e.clientX; this.stage && (this.stage.hold = true); this.e.setPointerCapture(e.pointerId); } }); this.e.addEventListener('pointermove', (e) => { if (x != null && this.stage) { this.stage.spin += (e.clientX - x) * 0.012; x = e.clientX; } }); const up = () => { x = null; if (this.stage) this.stage.hold = false; }; this.e.addEventListener('pointerup', up); this.e.addEventListener('pointercancel', up);
    addEventListener('keydown', (e) => { if (!this.open || e.repeat || e.target.tagName === 'INPUT') return; const i = PAGES.findIndex((p) => p[0] === this.page), n = e.code === 'KeyQ' ? 1 : e.code === 'KeyE' ? -1 : 0; if (n) this.go(PAGES[(i + n + PAGES.length) % PAGES.length][0]); });
  }
  q(s) { return this.e.querySelector(s); }
  get open() { return !this.e.classList.contains('hidden'); }
  go(p) { this.o.click(); this.page = p; this.draw(); }
  ask(t) { this.page = 'play'; this.draw(); this.q('.tick p').textContent = t; }
  hide() { this.e.classList.add('hidden'); }
  show(stage) { if (stage) this.stage = stage; this.e.classList.remove('hidden'); document.body.classList.add('inmenu'); this.draw(); }
  // the look of a friend as the models know it: "layla", or "layla+night~2.0.5.1"
  lookOf(s, L, w) { const rec = { loop: L, done: s.done, endings: s.endings }, f = fitOpen(this.D, rec, s.fits?.[w]) ? s.fits[w] : 'own', d = dyeOf(this.D, s.dyes?.[w] || []); return f === 'own' && !d ? w : w + '+' + f + d; }
  draw() {
    const D = this.D, s = SAVE.load(), L = SAVE.loop(D), R = rankOf(D, L.xp), who = s.char || 'layla'; s.fits ||= {}; this.e.dataset.page = this.page;
    for (const b of this.q('.pages').children) b.setAttribute('aria-selected', b.dataset.id === this.page);
    this.q('.rk b').textContent = R.name; this.q('.rk span').textContent = R.next ? `الرتبة ${R.i + 1}، باقي ${R.next - L.xp} خبرة` : `الرتبة ${R.i + 1}، الأعلى`; this.q('.xp i').style.width = Math.round(R.k * 100) + '%'; this.q('.bk').textContent = `${s.bank} ◆`; this.q('.bk').title = 'الشظايا';
    if (!worn(L, this.hand)) this.hand = 'k'; const it = worn(L, this.hand), gun = it?.k === 'gun' ? it : worn(L, 'k');
    this.stage?.set({ view: this.page, who: this.lookOf(s, L, who), looks: Object.fromEntries(D.chars.slice(0, 4).map((c) => [c.id, this.lookOf(s, L, c.id)])), gun: gun?.id || 'knock', mods: gun?.m || {} });
    this[this.page](s, L, who, R);
  }
  // ---- the programme: pick a show, then take its ticket
  play(s, L, who) {
    const D = this.D, M = this.q('.modes'), list = []; M.textContent = ''; const add = (id, name, d, go, x = {}) => list.push({ id, name, d, go, ...x });
    const nx = SAVE.next(s), d = SAVE.DISTRICTS[nx], fresh = !Object.keys(s.done).length, n = SAVE.pendingNight(s);
    add('story', fresh ? 'ابدأ القصة' : 'تابع القصة', `${d.n}: ${d.name}. اكسر قاعدته، واسرقها، واستعملها.`, () => this.o.onPlay({ level: nx }), { rule: d.rule, place: d.name, col: TINT[nx], stub: ['الحيّ', SAVE.ORDER.indexOf(nx) + 1], cta: 'ادخل الحيّ' });
    if (SAVE.stage(s) >= 1) add('base', 'المقر', n ? `سينما النصر وشوارع المدينة. الليلة ${n} «${NIGHTS[n].name}» تنتظر عند الباب.` : 'سينما النصر وشوارع المدينة: الناس والمحطات والحكايات.', () => this.o.onBase(), { rule: 'لا أحد يُترك', place: 'سينما النصر', col: '#7fe07a', stub: ['الناجون', L.people], cta: 'ادخل المقر' });
    add('loop', 'الليل والنهار', L.phase === 'day' ? `النهار ${L.day}. دافع عن باب السينما حتى المغيب.` : `الليلة ${L.day}. ابحث في المدينة، وعُد قبل الفجر.`, () => this.o.onLoop(), { rule: L.phase === 'day' ? 'لا تدع الباب يسقط' : 'عُد قبل الفجر', place: L.phase === 'day' ? `النهار ${L.day}` : `الليلة ${L.day}`, col: L.phase === 'day' ? '#ffb95a' : '#6f9be8', stub: [L.phase === 'day' ? 'النهار' : 'الليلة', L.day], cta: L.phase === 'day' ? 'جهّز الدفاع' : 'جهّز الحقيبة' });
    this.o.modes?.((name, dd, go, c, no) => add('deals', name, dd, go, { no, rule: 'ما بعد القصة', place: name, col: '#c79aff', stub: ['العقود', 3], cta: 'اختر عقدًا' }), s, L);
    add('coop', 'العب مع الأصدقاء', 'غرفة خاصة برمز، من لاعبين إلى أربعة. تحتاج إلى من يشغّل الخادم.', () => this.o.onCoop(), { rule: 'كلّنا أو لا أحد', place: 'مع الأصدقاء', col: '#7fd8ff', stub: ['اللاعبون', '٢–٤'], cta: 'افتح الغرف' });
    add('arena', 'ساحة التدريب', 'جرّب كل سلاح وكل قاعدة، بلا خسارة.', () => this.o.onPlay({ level: 'arena' }), { rule: 'جرّب واكسر', place: 'ساحة التدريب', col: '#ffc65a', stub: ['الأسلحة', D.weapons.list.length], cta: 'ابدأ التدريب' });
    if (!fresh || L.runs) add('new', 'لعبة جديدة', 'يُحفظ تقدّمك الحالي جانبًا، ويمكنك استرجاعه.', () => this.o.onNew(), { q: 1, stay: 1, rule: 'من البداية', place: 'لعبة جديدة', stub: ['الحيّ', 1], cta: 'ابدأ من جديد' });
    if (SAVE.hasOld()) add('old', 'استرجع التقدّم السابق', 'يبدّل بين تقدّمك الحالي والذي وضعته جانبًا.', () => { SAVE.swapOld(); this.o.onReload(); }, { q: 1, stay: 1, rule: 'كما كان', place: 'التقدّم السابق', stub: ['نسخة', 1], cta: 'استرجع' });
    const cur = list.find((m) => m.id === this.sel) || list[0]; this.sel = cur.id;
    for (const m of list) { const b = mk('button', (m === cur ? 'on' : '') + (m.q ? ' quiet' : '') + (m.no ? ' no' : '')); b.append(mk('b', '', m.name)); if (m.no) b.append(mk('span', '', 'مغلقة')); b.setAttribute('aria-pressed', m === cur); b.onclick = () => { if (this.sel === m.id) return; this.o.click(); this.sel = m.id; this.draw(); }; b.ondblclick = () => !m.no && !m.q && this.take(m); M.append(b); }
    this.stage?.project(cur.rule || cur.name, cur.place || '', cur.col || '#e0c890'); const T = this.q('.tick'); T.style.setProperty('--c', cur.col || '#e0c890'); this.q('.stub small').textContent = cur.stub?.[0] || ''; this.q('.stub b').textContent = cur.stub?.[1] ?? '';
    this.q('.tick h2').textContent = cur.name; this.q('.tick p').textContent = cur.d; const G = this.q('.go'); G.textContent = cur.no ? 'مغلقة الآن' : cur.cta; G.disabled = !!cur.no; G.onclick = () => this.take(cur);
    const C = this.q('.crew'); C.textContent = ''; for (const c of D.chars.slice(0, 4)) { const b = mk('button', c.id === who ? 'on' : '', c.name); b.style.setProperty('--c', c.color); b.title = c.desc; b.onclick = () => this.lead(c.id); C.append(b); }
  }
  take(m) { this.o.click(); if (!m.stay) this.hide(); m.go(); }
  lead(id) { this.o.click(); const z = SAVE.load(); z.char = id; SAVE.save(z); this.draw(); }
  // ---- the friends
  who(s, L, who) {
    const D = this.D, C = D.chars.find((c) => c.id === who), rec = { loop: L, done: s.done, endings: s.endings }, fit = fitOpen(D, rec, s.fits[who]) ? s.fits[who] : 'own', N = this.q('.names'); N.textContent = ''; this.stage?.project(C.line.replace(/[.،].*$/, ''), C.name, C.color, 1);
    for (const c of D.chars.slice(0, 4)) { const on = c.id === who, b = mk('button', on ? 'on' : ''); b.style.setProperty('--c', c.color); b.append(mk('b', '', c.name)); if (on) b.append(mk('q', '', c.line), mk('span', '', c.desc)); b.onclick = () => !on && this.lead(c.id); N.append(b); }
    const F = this.q('.fits'), W = this.q('.need'); F.textContent = W.textContent = '';
    for (const f of D.ranks.fits) { const open = fitOpen(D, rec, f.id), b = mk('button', (f.id === fit ? 'on' : '') + (open ? '' : ' lock')); b.title = f.name; b.setAttribute('aria-label', f.name + (open ? '' : '، مغلق')); b.style.setProperty('--a', f.jacket || C.color); b.style.setProperty('--b', f.pants || '#2a343b'); b.onclick = () => { this.o.click(); if (!open) { W.textContent = `«${f.name}»: ${needText(D, f.id)}`; return; } const z = SAVE.load(); (z.fits ||= {})[who] = f.id; SAVE.save(z); this.draw(); }; F.append(b); if (f.id === fit) W.textContent = `«${f.name}»`; }
    const DY = this.q('.dyes'), dy = [...(s.dyes?.[who] || [])]; DY.textContent = ''; DYES.forEach((k, i) => {
      const r = mk('div', 'dye'); r.append(mk('small', '', ['السترة', 'البنطال', 'اللمسة', 'الشعر'][i])); const v = D.ranks.dye[k][(dy[i] || 0) - 1] ? dy[i] : 0;
      ['', ...D.ranks.dye[k]].forEach((c, n) => { const b = mk('button', n === v ? 'on' : ''); b.setAttribute('aria-label', n ? `لون ${n}` : 'الأصلي'); b.title = n ? '' : 'الأصلي'; if (c) b.style.background = c; b.onclick = () => { this.o.click(); const z = SAVE.load(), a = [0, 1, 2, 3].map((j) => (z.dyes ||= {})[who]?.[j] || 0); a[i] = n; z.dyes[who] = a; SAVE.save(z); this.draw(); }; r.append(b); }); DY.append(r);
    });
  }
  // ---- the arms: seven places on the body, the piece in the light, and what else could go there
  arms(s, L) {
    const D = this.D, S = this.q('.slots'), it = worn(L, this.hand); S.textContent = '';
    for (const [k, nm] of SLOTS) { const x = worn(L, k), b = mk('button', k === this.hand ? 'on' : ''); b.append(mk('small', '', nm)); if (x) { const i = mk('img'); i.src = picOf(x); i.alt = ''; b.append(i); b.style.setProperty('--r', D.gear.rarity[rarOf(D, x)].color); } b.append(mk('b', x ? '' : 'none', x ? nameOf(D, x) : 'فارغ')); b.onclick = () => { this.o.click(); this.hand = k; this.draw(); }; S.append(b); }
    const E = this.q('.spec'); E.textContent = ''; const d = it && defOf(D, it), r = it && D.gear.rarity[rarOf(D, it)]; this.stage?.project(it ? nameOf(D, it) : SLOTS.find((x) => x[0] === this.hand)[1], it ? r.name : 'المكان فارغ', r?.color || '#e0c890', 1); E.style.setProperty('--r', r?.color || '#667');
    if (it) {
      E.append(mk('h2', '', nameOf(D, it)), mk('small', 'rr', [r.name, d.class].filter(Boolean).join('، '))); for (const [n, v, up] of statsOf(D, it)) { const q = mk('div', 'st'), g = mk('i'); g.append(mk('u')); g.firstChild.style.width = Math.max(4, Math.min(100, (up ? v / (FULL[n] || 100) : 1 - v / (FULL[n] || 100)) * 100)) + '%'; q.append(mk('span', '', n), g, mk('b', '', v)); E.append(q); }
      if (d.mods) { const m = mk('ul', 'mo'); for (const x of d.mods) { const li = mk('li', it.m?.[x] ? 'on' : ''); li.append(mk('span', '', D.gear.slots[x]), mk('b', '', it.m?.[x] ? D.gear.mods[it.m[x]].name : 'فارغ')); m.append(li); } E.append(m); }
    } else E.append(mk('h2', '', 'مكان فارغ'), mk('p', '', 'ما تجده في الليل، أو تشتريه من التاجر، يظهر هنا لتلبسه.'));
    const g = mk('button', 'go', 'المخزن والورشة والتاجر'); g.onclick = () => { this.o.click(); this.hide(); this.o.onGear(); }; E.append(g);
    const O = this.q('.own'); O.textContent = ''; if (this.hand === 'k') { O.append(mk('small', '', 'المسدّس معك دائمًا. غيّر ملحقاته من المخزن.')); return; }
    const on = new Set(Object.values(L.wear)), fits = (x) => { const w = WEAR[this.hand], me = D.weapons.list.find((q) => q.id === x.id)?.kind === 'melee'; return x.k === 'gun' ? w === (me ? 'melee' : 'gun') && x.u !== 1 : x.k === w; }, list = L.gear.filter((x) => fits(x) && !on.has(x.u));
    O.append(mk('small', '', list.length ? 'في مخزنك. اضغط لتلبسها:' : 'لا شيء آخر في مخزنك لهذا المكان.'));
    for (const x of list) { const b = mk('button'); const i = mk('img'); i.src = picOf(x); i.alt = ''; b.append(i, mk('b', '', nameOf(D, x))); b.style.setProperty('--r', D.gear.rarity[rarOf(D, x)].color); b.onclick = () => { this.o.click(); const q = SAVE.gearAct(D, { op: 'wear', u: x.u, s: this.hand }); if (!q.ok) { O.querySelector('small').textContent = 'المخزن ممتلئ. أفرغ مكانًا أولًا.'; return; } this.draw(); }; O.append(b); }
    if (it && list.length + 1) { const b = mk('button', 'off', 'أعدها إلى المخزن'); b.onclick = () => { this.o.click(); SAVE.gearAct(D, { op: 'off', u: it.u }); this.draw(); }; O.append(b); }
  }
  // ---- the record: the ladder of ranks, the rules broken, the endings
  rec(s, L, who, R) {
    const D = this.D, K = this.q('.ranks'), E = this.q('.life'); K.textContent = E.textContent = ''; this.stage?.project(R.name, `الرتبة ${R.i + 1}`, '#ffc65a');
    const ol = mk('ol'); D.ranks.ranks.forEach((r, i) => { const li = mk('li', i < R.i ? 'done' : i === R.i ? 'on' : ''), f = D.ranks.fits.find((x) => x.need.rank === i); li.append(mk('b', '', r.name), mk('span', '', f ? `يفتح زيّ «${f.name}»` : ''), mk('i', '', r.xp)); ol.append(li); }); K.append(mk('h4', '', 'سلّم الرتب، بالخبرة'), ol);
    E.append(mk('h4', '', 'القواعد التي كسرتها')); const ul = mk('ul', 'rules'); for (const id of SAVE.ORDER) { const d = SAVE.DISTRICTS[id], x = s.done[id], li = mk('li', x ? 'done' : ''); li.style.setProperty('--c', TINT[id]); li.append(mk('q', '', d.rule), mk('b', '', d.name), mk('span', '', x ? `أفضل وقت ${Math.floor(x.time / 60)}:${String(x.time % 60).padStart(2, '0')}` : s.open.includes(id) ? 'مفتوح' : 'مغلق')); ul.append(li); } E.append(ul);
    { const F = D.ranks.feats, on = F.reduce((a, f) => a + featTier(D, L, f.id), 0); E.append(mk('h4', '', `التحديات: ${on} من ${F.length * 3}`)); const ul = mk('ul', 'feats'); for (const f of F) { const v = L.f?.[f.id] || 0, t = featTier(D, L, f.id), n = f.n[Math.min(t, 2)], w = D.ranks.fits.find((x) => x.need.feat === f.id), li = mk('li', t === 3 ? 'done' : ''), bar = mk('i'), u = mk('u'); u.style.width = Math.min(100, v / n * 100) + '%'; bar.append(u); li.title = w ? `آخره يفتح زيّ «${w.name}»` : ''; li.append(mk('b', '', `${f.name} ${'◆'.repeat(t)}`), mk('span', '', `${Math.min(v, n)} / ${n}`), mk('small', '', f.d.replace('{n}', n) + (t < 3 ? ` (+${f.pay[t]} شظية)` : '') + (w ? `، ${t === 3 ? 'فُتح' : 'وآخره'} زيّ «${w.name}»` : '')), bar); ul.append(li); } E.append(ul); }
    E.append(mk('h4', '', `النهايات: ${s.endings.length} من ${Object.keys(ENDINGS).length}`)); const en = mk('ul', 'ends'); for (const [k, x] of Object.entries(ENDINGS)) { const g = s.endings.includes(k), li = mk('li', g ? 'done' : ''); li.append(mk('b', '', g ? x.t : 'لم تصل إليها بعد'), mk('span', '', g ? x.d : '')); en.append(li); } E.append(en);
    const dl = mk('dl'); for (const [a, b] of [['أطول صمود', `النهار ${L.best}`], ['الناجون في المقر', L.people], ['مذكرات المدينة', `${L.notes.length} من ${D.quests.notes.length}`], ['القواعد المطوّرة', s.ups.length]]) { const d = mk('div'); d.append(mk('dt', '', a), mk('dd', '', b)); dl.append(d); } E.append(dl);
  }
}
