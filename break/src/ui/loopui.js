// The survival loop's own screen: which night or day is next, its weather, what is in the store and what each
// thing does. Opened from the title and from the map by the cinema door.
import * as SAVE from './save.js';
import { fromToken, nameOf, rarOf } from '../core/gear.js';
import { dayPlan, kitFor, nightPlan } from '../core/daynight.js';
const TASK = { radio: 'اجمع ثلاث قطع راديو', cut: 'اقطع ثلاثة هوائيات للنظام', save: 'اعثر على ناجٍ محاصر' };
const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export const gearName = (D, t) => { const it = fromToken(D, t); return it ? `${nameOf(D, it)} (${D.gear.rarity[rarOf(D, it)].name})` : ''; };
export const gainLines = (D, g = {}) => [...Object.entries(g).filter(([k, n]) => typeof n === 'number' && n && D.loot.items[k]).map(([k, n]) => `${D.loot.items[k].name} ${n > 0 ? '+' : '−'}${Math.abs(n)}`), ...(g.gear || []).map((t) => gearName(D, t)), ...(g.people ? ['ناجٍ انضمّ إلى المقر'] : [])];
export class LoopUI {
  constructor(root, data, o) {
    this.D = data; this.o = o; root.insertAdjacentHTML('beforeend', '<div class="menu hidden card loop" id="m-loop"><div class="h"></div><div class="wx"><b></b><span></span></div><div class="stash"></div><div class="kit"></div><div class="btns"><button class="main" id="l-go"></button><button id="l-gear">المخزن: عتاد، تاجر، ورشة</button><button id="l-back">رجوع</button></div></div>');
    this.e = document.getElementById('m-loop'); document.getElementById('l-go').onclick = () => { o.click(); this.hide(); o.onGo(); }; document.getElementById('l-gear').onclick = () => { o.click(); this.hide(); o.onGear(); }; document.getElementById('l-back').onclick = () => { o.click(); this.hide(); o.onBack(); };
  }
  hide() { this.e.classList.add('hidden'); }
  show() {
    const D = this.D, L = SAVE.loop(D), night = L.phase === 'night', pl = night ? nightPlan(L.day) : dayPlan(L.day), kit = kitFor(D, L), q = (s) => this.e.querySelector(s), U = D.loot.use;
    q('.h').textContent = night ? `الليلة ${L.day}: البحث` : `النهار ${L.day}: الدفاع`; q('.wx b').textContent = pl.name; q('.wx span').textContent = night ? `مهمة الليلة: ${TASK[pl.task]}. ابحث في مباني الحي، وعُد قبل الفجر.` : `${pl.d} ${pl.waves.length} موجات${pl.boss ? '، والأخيرة ثقيلة' : ''}.`;
    const S = q('.stash'); S.textContent = ''; for (const [k, n] of Object.entries(L.stash)) { const d = mk('div', 'it'); d.append(mk('i', '', n), mk('b', '', D.loot.items[k].name), mk('small', '', D.loot.items[k].use)); S.append(d); }
    const out = [`${kit.bag.med} ضمادة`]; if (kit.bag.armor) out.push(`${kit.bag.armor} لوح درع`); if (kit.meal) out.push(`وجبة (+${U.mealHp} صحة)`); if (!night) { if (kit.scrap) out.push(`${kit.scrap * U.scrapPer} نقطة بناء إضافية`); if (kit.parts) out.push(`باب أقوى بـ ${Math.round(kit.parts * U.partDoor * 100)}%`); }
    q('.kit').textContent = 'يخرج معك: ' + out.join('، ') + '.' + (L.people ? ` في المقر ${L.people} من الناجين.` : ''); document.getElementById('l-go').textContent = night ? 'اخرج إلى الليل' : 'افتح باب السينما';
    this.e.classList.remove('hidden'); document.body.classList.add('inmenu');
  }
}
