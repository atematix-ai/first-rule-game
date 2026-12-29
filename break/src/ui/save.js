import { cleanLoop, settle } from '../core/daynight.js';
import { act } from '../core/gear.js';
// Progress kept in the browser (localStorage): which districts are open, the best run of each, the ending
// reached. Nothing personal is stored. ?unlock in the address opens every district (for testing).
const KEY = 'firstrule2_save';
export const ORDER = ['d1', 'd2', 'd3', 'd4', 'd5'];
export const DISTRICTS = {
  d1: { n: 'الحيّ الأول', name: 'السوق', rule: 'ممنوع الوقوف', use: 'اضغط Q: تشتعل كل نسخة واقفة.' },
  d2: { n: 'الحيّ الثاني', name: 'الأوبرا والمترو', rule: 'ممنوع الصوت', use: 'اضغط E: يُصمّ كل ما حولك، وتضرب النسخ الصمّاء ضعفًا.' },
  d3: { n: 'الحيّ الثالث', name: 'الميناء الطائر', rule: 'لا جاذبية', use: 'اضغط Z: ترتفع النسخ في الهواء عاجزة.' },
  d4: { n: 'الحيّ الرابع', name: 'برج الزجاج', rule: 'كل ضربة ترتدّ', use: 'اضغط X: كل ضربة تصيبك ترتدّ على صاحبها.' },
  d5: { n: 'الحيّ الأخير', name: 'قلب النظام', rule: 'قاعدتك أنت', use: '' },
};
export const ENDINGS = {
  mine: { t: 'قاعدتك', d: 'كسرتَ النظام، وكتبتَ قاعدتك بيدك. المدينة تتبعك الآن.' },
  free: { t: 'بلا قواعد', d: 'حطّمتَ المحرّك. لا قاعدة لأحد بعد اليوم، ولا نظام يحمي أحدًا.' },
  together: { t: 'معًا', d: 'تمسّكتم بآدم حتى عاد. النظام انطفأ، والقاعدة الأولى صارت: لا أحد يُترك.' },
};

export function load() {
  let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { }
  s ||= { open: ['d1'], done: {}, endings: [] };
  s.bank ??= 0; s.ups ??= []; s.nights ??= {}; s.scrap ??= 0; s.heard ??= [];
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('unlock')) s.open = [...ORDER];
  return s;
}
// a new game: the old record is set aside, never erased; the two can be swapped back
const OLD = KEY + '_old';
export function hasOld() { try { return !!localStorage.getItem(OLD); } catch { return false; } }
export function newGame() { try { localStorage.setItem(OLD, localStorage.getItem(KEY) || '{}'); localStorage.removeItem(KEY); } catch { } }
export function swapOld() { try { const a = localStorage.getItem(KEY), b = localStorage.getItem(OLD); if (!b) return; localStorage.setItem(KEY, b); if (a) localStorage.setItem(OLD, a); else localStorage.removeItem(OLD); } catch { } }
export function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { } }
// a district finished: open the next one, keep the best time
export function finish(level, st) {
  const s = load(); if (!ORDER.includes(level)) return s;
  const prev = s.done[level];
  s.done[level] = { time: Math.round(prev ? Math.min(prev.time, st.time) : st.time), deaths: st.deaths, at: Date.now() };
  const nx = ORDER[ORDER.indexOf(level) + 1]; if (nx && !s.open.includes(nx)) s.open.push(nx);
  if (st.ending && !s.endings.includes(st.ending)) s.endings.push(st.ending);
  s.last = nx || level; save(s); return s;
}
// shards carried home from a district or a night (the upgrade currency) and scrap (for the night's defences)
export function bankShards(n, scrap = 0) { const s = load(); s.bank += Math.max(0, Math.round(n)); s.scrap += Math.max(0, Math.round(scrap)); save(s); return s; }
// buy an upgrade node: enough shards, and every node it needs already owned
export function buy(node) {
  const s = load(); if (s.ups.includes(node.id) || s.bank < node.cost || !(node.req || []).every((r) => s.ups.includes(r))) return false;
  s.bank -= node.cost; s.ups.push(node.id); save(s); return true;
}
// nights: night n opens once district n is done (n = 1..4); done[n] = best result
export const NIGHTS = {
  1: { name: 'الشارع النائم', d: 'ضباب كثيف. نسخ سريعة، وثقيلة واحدة.' },
  2: { name: 'ليلة الجرس', d: 'كل برج يطلق النار يستدعي موجة زائدة. ألغام الصمت تُسكته.' },
  3: { name: 'ليلة الطفو', d: 'الجاذبية تنقطع، والنسخ تهبط من السماء، والحواجز تطير.' },
  4: { name: 'ليلة المرايا', d: 'النسخ تردّ ضربات الأبراج، وأشباح أصدقائك تقاتلك.' },
};
export function nightOpen(n, s = load()) { return !!s.done['d' + n]; }
export function pendingNight(s = load()) { for (let n = 1; n <= 4; n++) if (nightOpen(n, s) && !s.nights[n]?.won) return n; return 0; }
export function finishNight(n, st) { const s = load(); const won = !!st.won; if (won || !s.nights[n]) s.nights[n] = { won, door: st.door, at: Date.now() }; save(s); return s; }
// the district the "continue" button opens
export function heard(id) { const s = load(); if (!s.heard.includes(id)) { s.heard.push(id); save(s); } }
export function stage(s = load()) { return ORDER.filter((d) => s.done[d]).length; }
export function next(s = load()) { if (!Object.keys(s.done).length) return 'd1'; return s.last && s.open.includes(s.last) ? s.last : s.open[s.open.length - 1] || 'd1'; }
// ---- the survival loop (day/night): kept beside the story, changed only when a run ends
export function loop(D) { return cleanLoop(load().loop, D); }
export function gearAct(D, a) { const s = load(), q = act(D, cleanLoop(s.loop, D), s.bank, a); if (q.ok) { s.loop = q.loop; s.bank = q.bank; save(s); } return q; }
export function settleLoop(D, kit, r) { const s = load(), q = settle(D, cleanLoop(s.loop, D), kit, r); s.loop = q.loop; save(s); return q; }
export function setLost(x) { const s = load(); s.lost = x ? 1 : 0; save(s); }
