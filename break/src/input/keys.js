// Every keyboard control, its default keys, and the player's own choice (kept in this browser).
// The arrow keys, Ctrl and the number keys always work beside whatever is chosen here.
export const ACTIONS = [
  ['f', 'أمام', 'KeyW'], ['b', 'خلف', 'KeyS'], ['l', 'يسار', 'KeyA'], ['r', 'يمين', 'KeyD'],
  ['jump', 'قفز / تسلّق الحافة', 'Space'], ['crouch', 'انزلاق أثناء الركض، وانحناء عند الوقوف', 'KeyC'], ['dash', 'اندفاع', 'ShiftLeft'], ['cover', 'احتمِ بأقرب جدار', 'KeyN'],
  ['reload', 'إعادة التعبئة', 'KeyR'], ['melee', 'ركلة', 'KeyV'], ['mode', 'طلقة / رشّ', 'KeyB'], ['heal', 'ضمادة', 'KeyH'], ['use', 'بحث (باستمرار)، بناء، إنعاش رفيقك', 'KeyF'],
  ['p1', 'قاعدة السوق: الاشتعال', 'KeyQ'], ['p2', 'قاعدة الأوبرا: الصمت', 'KeyE'], ['p3', 'قاعدة الميناء: الطفو', 'KeyZ'], ['p4', 'قاعدة البرج: المرآة', 'KeyX'],
  ['cam', 'الكاميرا: العين / خلف الكتف', 'KeyT'], ['shoulder', 'تبديل الكتف', 'KeyG'], ['inspect', 'فحص السلاح', 'KeyI'], ['ammo', 'نوع الذخيرة', 'KeyY'],
];
const ALWAYS = { ArrowUp: 'f', ArrowDown: 'b', ArrowLeft: 'l', ArrowRight: 'r', ControlLeft: 'crouch', ShiftRight: 'dash' };
const DEF = Object.fromEntries(ACTIONS.map(([id, , code]) => [id, code])), TAKEN = /^(Escape|Tab|F\d+|Digit\d|Arrow\w+|Meta\w+|Alt\w+|Control\w+|ShiftRight)$/;
let own = {}; try { const k = JSON.parse(localStorage.getItem('set_keys') || '{}'); for (const id in DEF) if (typeof k?.[id] === 'string' && !TAKEN.test(k[id])) own[id] = k[id]; } catch { }
const codeOf = (id) => own[id] || DEF[id];
export let KEYMAP = {}; // code -> action
const build = () => { KEYMAP = { ...ALWAYS }; for (const id in DEF) KEYMAP[codeOf(id)] = id; }; build();
const keep = () => { build(); try { localStorage.setItem('set_keys', JSON.stringify(own)); } catch { } };
// choose a key; when another action had it, the two trade places. false for keys the browser or the game needs
export function setKey(id, code) { if (TAKEN.test(code) || !DEF[id]) return false; const was = codeOf(id), other = Object.keys(DEF).find((a) => a !== id && codeOf(a) === code); own[id] = code; if (other) own[other] = was; keep(); return true; }
export function resetKeys() { own = {}; keep(); }
const NAMES = { Space: 'Space', ShiftLeft: 'Shift', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Enter: 'Enter', CapsLock: 'Caps' };
export const keyName = (id) => { const c = codeOf(id); return NAMES[c] || c.replace(/^Key|^Numpad/, ''); };
// a sentence that names a default key, said with the player's own key
const LETTER = { F: 'use', Q: 'p1', E: 'p2', Z: 'p3', X: 'p4', H: 'heal' };
export const keyed = (t) => t.replace(/\[([FQEZXH])\]/g, (_, k) => `[${keyName(LETTER[k])}]`).replace(/اضغط (باستمرار )?([FQEZXH])(?![A-Za-z])/g, (_, h, k) => `اضغط ${h || ''}${keyName(LETTER[k])}`);
