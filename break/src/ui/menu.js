// Title / pause / settings menus (Arabic). The title sits over a live fight (attract mode).
import { TP, setTP } from '../render/thirdcam.js';
import * as SAVE from './save.js';
import { ACTIONS, keyName, resetKeys, setKey } from '../input/keys.js';
import { setTutor, tutorOn } from './tutor.js';
const QN = { low: 'منخفضة', mid: 'متوسطة', high: 'عالية' };
export const keep = (k, v) => { try { localStorage.setItem('set_' + k, v); } catch { } };
export const kept = (k, d) => { try { return localStorage.getItem('set_' + k) ?? d; } catch { return d; } };
export class Menu {
  constructor(root, ctx) {
    this.ctx = ctx; this.root = root;
    root.insertAdjacentHTML('beforeend', `
      <div class="menu front" id="m-title">
        <div class="logo"><div class="t">القاعدة الأولى</div><div class="s">اكسرها</div><div class="tag">النظام وضع قاعدة لكل حيّ. اقتل صاحبها، واسرقها، واستعملها سلاحًا.</div></div>
        <div class="btns"><button id="b-lobby" class="main">ادخل القاعة</button><button id="b-d1"></button><button id="b-loop">الليل والنهار</button><button id="b-coop">العب مع الأصدقاء</button><button id="b-play">ساحة التدريب</button><button id="b-tree" class="hidden">شجرة التطوير</button><button id="b-set">الإعدادات</button><button id="b-keys">التحكم</button></div>
        <div class="dist" id="b-dist"></div>
        <div class="foot">التقدّم يُحفظ في هذا المتصفح.</div>
      </div>
      <div class="menu hidden pz" id="m-pause"><div class="pl"><div class="h">متوقف</div><div class="btns"><button id="b-resume" class="main">تابع</button><button id="b-retry">أعد هذا المكان من بدايته</button><button id="b-set2">الإعدادات</button><button id="b-keys2">التحكم</button><button id="b-up2">ترقيات الشكل</button><button id="b-hall">اخرج إلى القاعة</button><button id="b-quit">القائمة الرئيسية</button></div><p class="ask" role="status"></p></div>
        <div class="info"><div class="wh"></div><q></q><div class="gl"></div><dl></dl></div></div>
      <div class="menu hidden card" id="m-set"><div class="h">الإعدادات</div><div class="sets">
        <fieldset><legend>الصورة</legend>
        <label>الجودة <select id="s-q"><option value="low">منخفضة (الأسرع)</option><option value="lite">خفيفة</option><option value="mid">متوسطة</option><option value="high">عالية</option></select> <small id="s-qn"></small></label>
        <label>مجال الرؤية <input id="s-fov" type="range" min="65" max="100" step="1"></label>
        <label>الكاميرا <select id="s-cam"><option value="1">من عين اللاعب</option><option value="3">من خلف الكتف</option></select></label>
        <label>اهتزاز الكاميرا <input id="s-shake" type="checkbox"></label></fieldset>
        <fieldset><legend>الصوت</legend>
        <label>الصوت <input id="s-vol" type="range" min="0" max="1" step="0.05"></label>
        <label>الموسيقى <input id="s-mus" type="range" min="0" max="1" step="0.05"></label>
        <label>المؤثرات <input id="s-sfx" type="range" min="0" max="1" step="0.05"></label>
        <label>حجم الحوار <select id="s-sub"><option value="1">عادي</option><option value="1.3">كبير</option><option value="1.6">أكبر</option></select></label></fieldset>
        <fieldset><legend>اليد</legend>
        <label>حساسية الفأرة <input id="s-sens" type="range" min="0.2" max="3" step="0.05"></label>
        <label>اعكس الفأرة <input id="s-inv" type="checkbox"></label></fieldset>
        <fieldset><legend>اللعب</legend>
        <label>الصعوبة <select id="s-diff"><option value="auto">تلقائي</option><option value="easy">سهل</option><option value="normal">عادي</option><option value="hard">صعب</option></select> <small>«تلقائي» يخفّ حين تسقط ويشتدّ حين تصمد. للّعب الفردي، وفي الغرف يختارها المضيف.</small></label>
        <label>علامة فوق الأعداء <input id="s-mark" type="checkbox"></label>
        <label>إرشادات البداية <input id="s-tut" type="checkbox"></label></fieldset>
        </div><div class="btns"><button id="b-back">رجوع</button></div></div>
      <div class="menu hidden card" id="m-keys"><div class="h">التحكم</div>
        <table class="keys" id="k-tab"></table>
        <div class="note">يد التحكم مدعومة أيضًا. اضغط على مفتاح في الجدول لتغييره.<br>على الهاتف: النصف الأيسر للحركة، والأيمن للنظر، والأزرار على الشاشة للباقي. اضغط على اسم السلاح لتغييره، وعلى أيقونة القوة لاستعمالها.</div>
        <div class="btns"><button id="b-kreset">أعد المفاتيح الأصلية</button><button id="b-back2">رجوع</button></div></div>`);
    const $ = (id) => document.getElementById(id);
    this.m = { title: $('m-title'), pause: $('m-pause'), set: $('m-set'), keys: $('m-keys') };
    const click = () => ctx.audio.play?.('ui_click', null, { vol: 0.4 });
    $('b-play').onclick = () => { click(); this.onPlay?.({ level: 'arena' }); };
    $('b-d1').onclick = () => { click(); this.onPlay?.({ level: this.cont || 'd1' }); };
    $('b-lobby').onclick = () => { click(); this.onLobby?.(); };
    $('b-loop').onclick = () => { click(); this.onLoop?.(); };
    $('b-coop').onclick = () => { click(); this.onCoop?.(); };
    $('b-tree').onclick = () => { click(); this.onTree?.(); };
    this.click = click; this.refresh();
    $('b-resume').onclick = () => { click(); this.onResume?.(); };
    const sure = (id, f) => { const b = $(id), t = b.textContent; b.onclick = () => { click(); if (this.risk && this.askd !== id) { this.unask(); this.askd = id; this.unasked = () => { b.textContent = t; b.classList.remove('sure'); }; b.textContent = 'اضغط مرة أخرى للتأكيد'; b.classList.add('sure'); this.q('.ask').textContent = this.risk; return; } this.unask(); f(); }; };
    this.sure = sure; sure('b-retry', () => this.onRetry?.()); sure('b-hall', () => this.onHall?.()); $('b-up2').onclick = () => { click(); this.onLooks?.(); };
    $('b-quit').onclick = () => { click(); this.unask(); this.onQuit?.(); };
    const openSet = (from) => () => { click(); $('s-cam').value = TP.on ? '3' : '1'; this.back = from; this.only('set'); };
    const openKeys = (from) => () => { click(); this.back = from; this.only('keys'); };
    $('b-set').onclick = openSet('title'); $('b-set2').onclick = openSet('pause');
    $('b-keys').onclick = openKeys('title'); $('b-keys2').onclick = openKeys('pause');
    $('b-back').onclick = $('b-back2').onclick = () => { click(); if (this.back === 'lobby') { this.hideAll(); this.onLobby?.(); } else this.only(this.back || 'title'); };
    this.openSet = (from) => openSet(from)();
    const q = $('s-q'); q.value = ctx.gfx.qName; q.onchange = () => { localStorage.setItem('q', q.value); if (ctx.gfx.setQuality(q.value) === false) { const u = new URL(location.href), idle = !window.G?.game || G.game.o.attract; u.searchParams.delete('q'); if (idle) location.replace(u); else { history.replaceState(null, '', u); $('s-qn').textContent = 'تُطبَّق حين تعيد فتح اللعبة.'; } } };
    const cs = $('s-cam'); cs.value = TP.on ? '3' : '1'; cs.onchange = () => setTP(cs.value === '3');
    const s = $('s-sens'); s.value = ctx.input.sens; s.oninput = () => { ctx.input.sens = +s.value; localStorage.setItem('sens', s.value); };
    const v = $('s-vol'); v.value = ctx.audio.vol.master; v.oninput = () => { ctx.audio.setVolume('master', +v.value); keep('v_master', v.value); };
    const mu = $('s-mus'); mu.value = ctx.audio.vol.music; mu.oninput = () => { ctx.audio.setVolume('music', +mu.value); keep('v_music', mu.value); };
    const sx = $('s-sfx'); sx.value = ctx.audio.vol.sfx; sx.oninput = () => { ctx.audio.setVolume('sfx', +sx.value); keep('v_sfx', sx.value); };
    const fv = $('s-fov'); fv.value = ctx.gfx.fovBase; fv.oninput = () => { ctx.gfx.fovBase = +fv.value; ctx.gfx.updateFov(); keep('fov', fv.value); };
    const sb = $('s-sub'), sub = () => document.documentElement.style.setProperty('--subk', sb.value); sb.value = kept('subk', '1'); if (!sb.value) sb.value = '1'; sub(); sb.onchange = () => { sub(); keep('subk', sb.value); };
    const sk = $('s-shake'); sk.checked = kept('shake', '1') === '1'; ctx.gfx.shakeK = sk.checked ? 1 : 0; sk.onchange = () => { ctx.gfx.shakeK = sk.checked ? 1 : 0; keep('shake', sk.checked ? '1' : '0'); };
    const inv = $('s-inv'); inv.checked = ctx.input.invert = kept('inv', '0') === '1'; inv.onchange = () => { ctx.input.invert = inv.checked; keep('inv', inv.checked ? '1' : '0'); };
    const df = $('s-diff'); df.value = kept('diff', 'auto'); if (!df.value) df.value = 'auto'; df.onchange = () => { keep('diff', df.value); this.onDiff?.(df.value); };
    const mk = $('s-mark'); mk.checked = kept('mark', '0') === '1'; mk.onchange = () => keep('mark', mk.checked ? '1' : '0');
    const tu = $('s-tut'); tu.checked = tutorOn(); tu.onchange = () => setTutor(tu.checked);
    $('b-kreset').onclick = () => { click(); resetKeys(); this.keys(); }; this.keys();
    document.body.classList.add('inmenu');
  }
  // the table of controls; a key pressed on is asked for again
  keys(wait) {
    const T = document.getElementById('k-tab'); T.textContent = ''; const row = (a, b) => { const r = T.insertRow(); r.insertCell().textContent = a; r.insertCell().append(...b); }, kb = (t) => { const k = document.createElement('kbd'); k.textContent = t; return k; };
    for (const [id, name] of ACTIONS) { const b = document.createElement('button'); b.className = 'kb' + (wait === id ? ' wait' : ''); b.textContent = wait === id ? 'اضغط مفتاحًا…' : keyName(id); b.setAttribute('aria-label', `${name}: ${keyName(id)}`); b.onclick = () => { this.click?.(); this.ask(id); }; row(name, [b]); }
    row('إطلاق', ['زر الفأرة الأيسر']); row('تصويب', ['زر الفأرة الأيمن باستمرار']); row('تغيير السلاح', [kb('1'), '–', kb('8'), ' أو العجلة']); row('الحقيبة (في الليل)', [kb('Tab')]);
  }
  ask(id) {
    this.asked?.(); this.keys(id);
    const on = (e) => { e.preventDefault(); e.stopPropagation(); if (e.code !== 'Escape' && !setKey(id, e.code)) return; stop(); this.keys(); }, stop = this.asked = () => { removeEventListener('keydown', on, true); this.asked = null; }; addEventListener('keydown', on, true);
  }
  // the continue button and the row of districts (closed ones are shown, locked)
  refresh() {
    const s = SAVE.load(), nx = SAVE.next(s), D = SAVE.DISTRICTS[nx], started = Object.keys(s.done).length > 0;
    this.cont = nx; const b = document.getElementById('b-d1'); b.textContent = `${started ? 'تابع القصة' : 'ابدأ القصة'}: ${D.name}`;
    if (SAVE.stage(s) >= 1 && !this.inBase) { this.cont = 'base'; const n = SAVE.pendingNight(s); b.textContent = `المقر: سينما النصر${n ? '، الليلة ' + n + ' تنتظر' : ''}`; }
    { const l = s.loop; document.getElementById('b-loop').textContent = l ? `الليل والنهار: ${l.phase === 'day' ? 'النهار' : 'الليلة'} ${l.day}` : 'الليل والنهار'; }
    document.getElementById('b-tree').classList.toggle('hidden', SAVE.stage(s) < 1 && !s.bank);
    const row = document.getElementById('b-dist'); row.innerHTML = '';
    for (const id of SAVE.ORDER) {
      const d = SAVE.DISTRICTS[id], open = s.open.includes(id), k = document.createElement('button');
      k.className = 'd' + (open ? '' : ' lock') + (s.done[id] ? ' done' : ''); k.disabled = !open; k.title = d.name;
      k.innerHTML = `<i>${SAVE.ORDER.indexOf(id) + 1}</i><span>${open ? d.name : 'مغلق'}</span>`;
      if (open) k.onclick = () => { this.click(); this.onPlay?.({ level: id }); };
      row.appendChild(k);
    }
  }
  only(k) { if (this.asked) { this.asked(); this.keys(); } for (const [n, e] of Object.entries(this.m)) e.classList.toggle('hidden', n !== k); document.body.classList.add('inmenu'); }
  title() { this.only('title'); }
  // the pause screen: where you are, the rule of the place, what to do next, and how it is going.
  // x = { place, rule, col, goal, stats: [[name, value]], risk, retry, hall }
  q(c) { return this.m.pause.querySelector(c); }
  unask() { this.askd = null; this.unasked?.(); this.unasked = null; this.q('.ask').textContent = ''; }
  pause(x = this.info?.()) {
    this.pausedAt = performance.now(); this.unask(); this.only('pause'); if (!x) return; const P = this.m.pause; P.style.setProperty('--c', x.col || '#e0c890'); this.risk = x.risk || ''; this.q('.wh').textContent = x.place || ''; this.q('q').textContent = x.rule || ''; this.q('.gl').textContent = x.goal || ''; this.q('.gl').classList.toggle('hidden', !x.goal);
    const L = this.q('dl'); L.textContent = ''; for (const [a, b] of x.stats || []) { const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b; d.append(t, v); L.append(d); }
    document.getElementById('b-retry').classList.toggle('hidden', !x.retry); if (x.retry) document.getElementById('b-retry').textContent = x.retry; document.getElementById('b-hall').classList.toggle('hidden', !x.hall); this.sure('b-retry', () => this.onRetry?.());
  }
  // a match with friends cannot be paused, only left
  online(on) { this.m.pause.querySelector('.h').textContent = on ? 'المهمة مستمرة' : 'متوقف'; document.getElementById('b-quit').textContent = on ? 'غادر الغرفة' : 'القائمة الرئيسية'; }
  hideAll() { for (const e of Object.values(this.m)) e.classList.add('hidden'); document.body.classList.remove('inmenu'); }
}
