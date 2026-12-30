// The survival loop's own screen: which night or day is next, its weather, what is in the store and what each
// thing does. Opened from the title and from the map by the cinema door.
import * as SAVE from './save.js';
import { fromToken, nameOf, rarOf } from '../core/gear.js';
import { dayPlan, kitFor, nightPlan, placeOf, placeOpen } from '../core/daynight.js';
import { jobsFor } from '../core/jobs.js';
import { stepOf, tonight } from '../core/story.js';
import { bendDay, bendNight, eliteBase, worldEvent } from '../core/endless.js';
import { CityMap } from './citymap.js';
const TASK = { radio: 'اجمع ثلاث قطع راديو', cut: 'اقطع ثلاثة هوائيات للنظام', save: 'اعثر على ناجٍ محاصر' };
const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export const gearName = (D, t) => { const it = fromToken(D, t); return it ? `${nameOf(D, it)} (${D.gear.rarity[rarOf(D, it)].name})` : ''; };
export const gainLines = (D, g = {}) => [...Object.entries(g).filter(([k, n]) => typeof n === 'number' && n && D.loot.items[k]).map(([k, n]) => `${D.loot.items[k].name} ${n > 0 ? '+' : '−'}${Math.abs(n)}`), ...(g.gear || []).map((t) => gearName(D, t)), ...(g.people ? ['ناجٍ انضمّ إلى المقر'] : []), ...(g.jobs || []).map((n) => `مهمة: ${n} ✓`), ...(g.quest ? [`حكاية «${g.quest}» تقدّمت ✓`] : []), ...(g.notes ? [`مذكرات جديدة: ${g.notes}`] : []), ...(g.seals ? [`أختام +${g.seals}`] : []), ...(g.xp ? [`خبرة +${g.xp}`] : [])];
export class LoopUI {
  constructor(root, data, o) {
    this.D = data; this.o = o; root.insertAdjacentHTML('beforeend', '<div class="menu hidden card loop" id="m-loop"><div class="h"></div><div class="go"><div class="mapbox"></div><div class="wx"><b></b><span></span><p class="pl"></p></div></div><div class="jobs"></div><div class="stash"></div><div class="kit"></div><div class="btns"><button class="main" id="l-go"></button><button id="l-gear">المخزن: عتاد، تاجر، ورشة</button><button id="l-back">رجوع</button></div></div>');
    this.place = 'quarter'; this.map = new CityMap(data, { onPick: (id) => this.pick(id), onDistrict: (id) => { o.click(); this.hide(); o.onDistrict(id); } });
    this.e = document.getElementById('m-loop'); this.e.querySelector('.mapbox').append(this.map.el); document.getElementById('l-go').onclick = () => { o.click(); this.hide(); o.onGo(this.place); }; document.getElementById('l-gear').onclick = () => { o.click(); this.hide(); o.onGear(); }; document.getElementById('l-back').onclick = () => { o.click(); this.hide(); o.onBack(); };
  }
  pick(id) { this.o.click(); this.place = id; this.show(); }
  hide() { this.e.classList.add('hidden'); }
  show() {
    const D = this.D, L = SAVE.loop(D), night = L.phase === 'night', P = placeOf(D, this.place), open = placeOpen(P, L.day, SAVE.load().done), W = worldEvent(D, L.day), pl = night ? bendNight(nightPlan(L.day, P), W?.fx) : bendDay(dayPlan(L.day), W?.fx), kit = kitFor(D, L), q = (s) => this.e.querySelector(s), U = D.loot.use;
    q('.h').textContent = night ? `الليلة ${L.day}: البحث` : `النهار ${L.day}: الدفاع`; q('.wx b').textContent = pl.name; q('.wx span').textContent = night ? `مهمة الليلة: ${TASK[pl.task]}. عُد قبل الفجر.` : `${pl.d} ${pl.waves.length} موجات${pl.boss ? '، والأخيرة ثقيلة' : ''}.`;
    if (W) q('.wx span').append(mk('em', 'we', `${W.name}: ${W.d}${eliteBase(L.day) ? ' قد تلقى نسخًا من النخبة، مضيئة وأقوى.' : ''}`));
    this.map.draw({ day: L.day, sel: this.place, night }); const T = q('.pl'); T.textContent = ''; if (night) { T.append(mk('b', '', P.name), mk('span', '', P.d), mk('small', '', `تجد فيه: ${P.find}.`), mk('small', '', `النسخ: ${pl.clones} · وقت البحث: ${Math.round((D.levels.scav.time - P.far + (kit.time || 0)) / 6) / 10} دقيقة${P.rich ? ' · غنائم أندر ' + '◆'.repeat(P.rich) : ''}`)); const qs = stepOf(D, tonight(D, L, P.id)); if (qs) T.append(mk('small', 'tale', `حكاية «${qs.Q.name}»: ${qs.S.goal}`)); if (!open) T.append(mk('small', 'no', `يُفتح في الليلة ${P.day}` + (P.done ? ` أو بعد كسر قاعدة ${SAVE.DISTRICTS[P.done].name}.` : '.'))); }
    document.getElementById('l-go').disabled = night && !open;
    const J = q('.jobs'), dn = L.jobs[night ? 'night' : 'dayl']; J.textContent = ''; J.append(mk('b', '', 'لوحة المهام')); for (const j of jobsFor(D, L.day, L.phase)) J.append(mk('span', dn.includes(j.id) ? 'ok' : '', `${j.name} · ${j.pay} ◆${dn.includes(j.id) ? ' ✓' : ''}`));
    const S = q('.stash'); S.textContent = ''; for (const [k, n] of Object.entries(L.stash)) { const d = mk('div', 'it'); d.append(mk('i', '', n), mk('b', '', D.loot.items[k].name), mk('small', '', D.loot.items[k].use)); S.append(d); }
    const out = [`${kit.bag.med} ضمادة`]; if (kit.bag.armor) out.push(`${kit.bag.armor} لوح درع`); for (const k of ['ap', 'fire']) if (kit.bag[k]) out.push(`${kit.bag[k]} ${this.D?.loot?.items[k]?.name || (k === 'ap' ? 'طلقة خارقة' : 'طلقة حارقة')}`); if (kit.meal) out.push(`وجبة (+${kit.mealHp} صحة)`); if (!night) { if (kit.scrap) out.push(`${kit.scrap * U.scrapPer} نقطة بناء إضافية`); if (kit.parts || kit.door) out.push(`باب أقوى بـ ${Math.round((kit.parts * U.partDoor + (kit.door || 0)) * 100)}%`); }
    q('.kit').textContent = 'يخرج معك: ' + out.join('، ') + '.' + (L.people ? ` في المقر ${L.people} من الناجين.` : ''); document.getElementById('l-go').textContent = night ? 'اخرج إلى الليل' : 'افتح باب السينما';
    this.e.classList.remove('hidden'); document.body.classList.add('inmenu');
  }
}
