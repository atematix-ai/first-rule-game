// Visual upgrades, each with its own on/off switch so it can be compared before and after.
//   URL:     ?up_noise=0   (turn one off at load; =1 forces it on)
//   In game: F2 opens the panel (the game pauses while it is open); choices are remembered (localStorage 'up').
//   Tools:   G.up.set('noise', false)
// A "live" upgrade is a uniform (0/1) mixed into its shaders, so it flips instantly with no recompile.
// A "rebuild" upgrade calls its onChange (e.g. rebuilds the post chain).
import { uniform } from 'three/tsl';

const qs = new URLSearchParams(location.search);
let saved = {}; try { saved = JSON.parse(localStorage.getItem('up') || '{}'); } catch { }
const LIST = [];
export const UP = {};

export function defineUp(id, label, o = {}) {
  if (UP[id]) return UP[id];
  let on = o.on ?? true;
  if (id in saved) on = !!saved[id];
  if (qs.has('up_' + id)) on = qs.get('up_' + id) !== '0';
  if (qs.has('up_all')) on = qs.get('up_all') !== '0' && (qs.get('up_' + id) ?? '1') !== '0';
  const u = uniform(on ? 1 : 0); u.upId = id;
  LIST.push({ id, label, desc: o.desc || '', u, onChange: o.onChange || null });
  LIST.sort((x, y) => parseFloat(x.label) - parseFloat(y.label)); // panel in upgrade order, whatever loads first
  UP[id] = u; return u;
}
export const chosen = (id) => id in saved || qs.has('up_' + id) || qs.has('up_all'); // the player (or the address) decided this one
export const upOn = (id) => !!UP[id] && UP[id].value > 0.5;
export function setUp(id, on, keep = true) { // keep: remember the choice
  const e = LIST.find((x) => x.id === id); if (!e) return false;
  e.u.value = on ? 1 : 0; if (keep) saved[id] = !!on; if (keep) try { localStorage.setItem('up', JSON.stringify(saved)); } catch { }
  e.onChange?.(!!on); render(); return true;
}
export function onUpChange(id, fn) { const e = LIST.find((x) => x.id === id); if (e) e.onChange = fn; }
export const upList = () => LIST.map((e) => ({ id: e.id, label: e.label, on: e.u.value > 0.5 }));

// ---- the panel
let el = null;
function render() {
  if (!el) return;
  el.querySelector('.ul').innerHTML = LIST.map((e) => `<label><input type="checkbox" data-id="${e.id}" ${e.u.value > 0.5 ? 'checked' : ''}> <b>${e.label}</b><small>${e.desc}</small></label>`).join('')
    || '<small>No upgrades yet.</small>';
}
export function upPanel(onOpen, onClose) {
  el = document.createElement('div'); el.className = 'uppanel'; el.dir = 'ltr';
  el.innerHTML = `<div class="uh" dir="rtl">ترقيات الشكل <small>شغّل كل ترقية أو أطفئها وقارن. F2 للإغلاق.</small></div><div class="ul"></div>
    <div class="ub"><button data-a="all1">الكل يعمل</button><button data-a="all0">الكل مغلق</button><button data-a="shut">إغلاق</button></div>`;
  el.style.cssText = 'position:fixed;top:16px;left:16px;z-index:50;background:#0b0d12ee;color:#eee;font:13px/1.4 system-ui,sans-serif;padding:12px 14px;border-radius:10px;min-width:260px;display:none;box-shadow:0 6px 24px #0008';
  const css = document.createElement('style');
  css.textContent = '.uppanel .uh{font-weight:600;margin-bottom:8px}.uppanel .uh small{display:block;font-weight:400;opacity:.6}.uppanel label{display:block;padding:4px 0;cursor:pointer}.uppanel label small{display:block;opacity:.55;margin-left:22px}.uppanel button{margin:8px 6px 0 0;background:#222833;color:#eee;border:1px solid #3a4250;border-radius:6px;padding:4px 10px;cursor:pointer}';
  document.head.appendChild(css); document.body.appendChild(el);
  el.addEventListener('change', (e) => { const id = e.target.dataset?.id; if (id) setUp(id, e.target.checked); });
  el.addEventListener('click', (e) => { const a = e.target.dataset?.a; if (a === 'shut') { dispatchEvent(new KeyboardEvent('keydown', { code: 'F2' })); return; } if (a) for (const x of LIST) setUp(x.id, a === 'all1'); });
  addEventListener('keydown', (e) => {
    if (e.code !== 'F2') return; e.preventDefault();
    const open = el.style.display === 'none'; el.style.display = open ? '' : 'none'; render();
    (open ? onOpen : onClose)?.();
  });
  render();
}
