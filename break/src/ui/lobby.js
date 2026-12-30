// The lobby: a friend on the cinema's stage, in the outfit and with the gun you chose; every way to play beside it.
import * as SAVE from './save.js';
import { ENDINGS, NIGHTS } from './save.js';
import { nameOf, rarOf, worn } from '../core/gear.js';
import { DYES, dyeOf, fitOpen, needText, rankOf } from '../core/rank.js';
const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const SLOTS = [['k', 'الأساسي'], ['a', 'سلاح ١'], ['b', 'سلاح ٢'], ['c', 'سلاح ٣'], ['m', 'يدوي'], ['vest', 'السترة'], ['pack', 'الحقيبة']];
export class Lobby {
  constructor(root, D, o) {
    this.D = D; this.o = o; this.hand = 'k';
    root.insertAdjacentHTML('beforeend', '<div class="menu hidden lobby" id="m-lobby"><header class="pro"><b class="rk"></b><div class="xp"><i></i></div><span class="xt"></span><span class="bk"></span><span class="en"></span></header><nav class="modes"></nav><section class="who"><div class="tabs"></div><h3></h3><q></q><p></p><h4>الزيّ</h4><div class="fits"></div><small class="need"></small><div class="dyes"></div><h4>العتاد</h4><div class="slots"></div><div class="wt"></div></section><footer class="btns row"><button id="lo-set">الإعدادات</button><button id="lo-film">المقدّمة</button><button id="lo-cr">الأسماء</button><button id="lo-back">القائمة الرئيسية</button></footer></div>');
    this.e = document.getElementById('m-lobby'); const B = { set: 'onSettings', film: 'onFilm', cr: 'onCredits', back: 'onBack' }; for (const k in B) document.getElementById('lo-' + k).onclick = () => { o.click(); this.hide(); o[B[k]](); };
    let x = null; this.e.addEventListener('pointerdown', (e) => { if (e.target === this.e) { x = e.clientX; this.stage && (this.stage.hold = true); this.e.setPointerCapture(e.pointerId); } }); this.e.addEventListener('pointermove', (e) => { if (x != null && this.stage) { this.stage.spin += (e.clientX - x) * 0.012; x = e.clientX; } }); const up = () => { x = null; if (this.stage) this.stage.hold = false; }; this.e.addEventListener('pointerup', up); this.e.addEventListener('pointercancel', up);
  }
  ask(t) { this.e.querySelector('.need').textContent = t; }
  hide() { this.e.classList.add('hidden'); }
  show(stage) { if (stage) this.stage = stage; this.e.classList.remove('hidden'); document.body.classList.add('inmenu'); this.draw(); }
  draw() {
    const D = this.D, s = SAVE.load(), L = SAVE.loop(D), q = (c) => this.e.querySelector(c), rec = { loop: L, done: s.done, endings: s.endings }, R = rankOf(D, L.xp), who = s.char || 'layla', C = D.chars.find((c) => c.id === who); s.fits ||= {}; const fit = fitOpen(D, rec, s.fits[who]) ? s.fits[who] : 'own';
    q('.rk').textContent = `${R.i + 1} · ${R.name}`; q('.xp i').style.width = Math.round(R.k * 100) + '%'; q('.xt').textContent = R.next ? `${L.xp} / ${R.next} خبرة` : `${L.xp} خبرة`; q('.bk').textContent = `${s.bank} ◆ شظية`; q('.en').textContent = `النهايات ${s.endings.length}/${Object.keys(ENDINGS).length} · أطول صمود: النهار ${L.best}`;
    // ways to play
    const M = q('.modes'); M.textContent = ''; const mode = (t, d, f, c = '', no = false) => { const b = mk('button', c); b.append(mk('b', '', t), mk('span', '', d)); b.disabled = no; b.onclick = () => { this.o.click(); this.hide(); f(); }; M.append(b); };
    const nx = SAVE.next(s), d = SAVE.DISTRICTS[nx], fresh = !Object.keys(s.done).length, n = SAVE.pendingNight(s);
    mode(fresh ? 'ابدأ القصة' : 'تابع القصة', `${d.n}: ${d.name} — «${d.rule}»`, () => this.o.onPlay({ level: nx }), 'main');
    if (SAVE.stage(s) >= 1) mode('المقر', n ? `سينما النصر. الليلة ${n} «${NIGHTS[n].name}» تنتظر` : 'سينما النصر: الناس والمحطات والحكايات', () => this.o.onBase());
    mode('الليل والنهار', L.phase === 'day' ? `النهار ${L.day}: دافع عن السينما` : `الليلة ${L.day}: ابحث في المدينة`, () => this.o.onLoop());
    this.o.modes?.(mode, s, L); mode('العب مع الأصدقاء', 'غرفة خاصة برمز، من لاعبين إلى أربعة', () => this.o.onCoop()); mode('ساحة التدريب', 'جرّب السلاح والقواعد', () => this.o.onPlay({ level: 'arena' }));
    if (!fresh || L.runs) mode('لعبة جديدة', 'يُحفظ تقدّمك الحالي جانبًا ويمكن استرجاعه', () => this.o.onNew(), 'quiet'); if (SAVE.hasOld()) mode('استرجع التقدّم السابق', 'يبدّل بينه وبين الحالي', () => { SAVE.swapOld(); this.o.onReload(); }, 'quiet');
    // who
    const T = q('.tabs'); T.textContent = ''; for (const c of D.chars.slice(0, 4)) { const b = mk('button', c.id === who ? 'on' : '', c.name); b.style.setProperty('--c', c.color); b.onclick = () => { this.o.click(); const z = SAVE.load(); z.char = c.id; SAVE.save(z); this.draw(); }; T.append(b); }
    q('h3').textContent = C.name; q('h3').style.color = C.color; q('q').textContent = C.line; q('.who p').textContent = C.desc;
    const F = q('.fits'), N = q('.need'); F.textContent = N.textContent = ''; for (const f of D.ranks.fits) { const open = fitOpen(D, rec, f.id), b = mk('button', (f.id === fit ? 'on' : '') + (open ? '' : ' lock')); b.title = f.name; b.setAttribute('aria-label', f.name + (open ? '' : '، مغلق')); b.style.background = f.jacket ? `linear-gradient(135deg,${f.jacket} 50%,${f.pants} 50%)` : `linear-gradient(135deg,${C.color} 50%,#2a343b 50%)`; b.onclick = () => { this.o.click(); if (!open) { N.textContent = `«${f.name}»: ${needText(D, f.id)}`; return; } const z = SAVE.load(); (z.fits ||= {})[who] = f.id; SAVE.save(z); this.draw(); }; F.append(b); if (f.id === fit) N.textContent = `«${f.name}»`; }
    // colours over the outfit: the first dot of each row is the outfit's own
    const DY = q('.dyes'), dy = [...(s.dyes?.[who] || [])], dye = dyeOf(D, dy); DY.textContent = ''; DYES.forEach((k, i) => {
      const r = mk('div', 'dye'); r.append(mk('small', '', ['السترة', 'البنطال', 'اللمسة', 'الشعر'][i])); const v = D.ranks.dye[k][(dy[i] || 0) - 1] ? dy[i] : 0;
      ['', ...D.ranks.dye[k]].forEach((c, n) => { const b = mk('button', n === v ? 'on' : ''); b.setAttribute('aria-label', n ? `لون ${n}` : 'الأصلي'); b.title = n ? '' : 'الأصلي'; if (c) b.style.background = c; b.onclick = () => { this.o.click(); const z = SAVE.load(), a = [0, 1, 2, 3].map((j) => (z.dyes ||= {})[who]?.[j] || 0); a[i] = n; z.dyes[who] = a; SAVE.save(z); this.draw(); }; r.append(b); }); DY.append(r);
    });
    // gear: what each slot holds; a gun can be put in the hand to look at it
    if (!worn(L, this.hand)) this.hand = 'k'; const S = q('.slots'); S.textContent = ''; for (const [k, nm] of SLOTS) { const it = worn(L, k), b = mk('button', this.hand === k ? 'on' : ''); b.append(mk('small', '', nm), mk('span', '', it ? nameOf(D, it) : 'فارغ')); if (it) b.style.setProperty('--r', D.gear.rarity[rarOf(D, it)].color); b.onclick = () => { this.o.click(); if (it?.k === 'gun') { this.hand = k; this.draw(); } else { this.hide(); this.o.onGear(); } }; S.append(b); }
    const g = mk('button', 'gearb', 'غيّر العتاد والملحقات'); g.onclick = () => { this.o.click(); this.hide(); this.o.onGear(); }; q('.wt').textContent = ''; q('.wt').append(g);
    const G = worn(L, this.hand); this.stage?.set({ who: fit === 'own' && !dye ? who : who + '+' + fit + dye, gun: G?.id || 'knock', mods: G?.m || {} });
  }
}
