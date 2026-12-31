// HUD (DOM overlay, Arabic, RTL). Reads sim state; reacts to sim events. No reading required to
// play: everything important is also shown as shape/colour (rule ring, damage arcs, cooldown fill).
import { gunOf } from '../core/weapons.js';
import { DISTRICTS, ENDINGS } from './save.js';
import { kept } from './menu.js';
import { keyed, keyName } from '../input/keys.js';
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const KEYS = { burn: 'p1', silence: 'p2', float: 'p3', mirror: 'p4' };

// the death screen: causes that are not an enemy's own blow, and a tip per enemy
const DEATH = { rule: ['قاعدة الحيّ', 'راقب شريط القاعدة أعلى الشاشة، وتصرّف قبل أن يمتلئ.'], fall: ['السقوط', 'القفزة في الهواء والاندفاع يعيدانك إلى الحافة.'], reflect: ['ضربتك المرتدّة', 'الرصاص يرتدّ عن القشرة، أمّا القواعد المسروقة فلا ترتدّ.'],
  water: ['موجة البحر', 'اصعد إلى مكان عالٍ قبل أن تصل.'], fire: ['النار', 'ابتعد عن اللهب، ولا تعبره إلا مندفعًا.'], wave: ['الموجة', 'اقفز لحظة وصولها إليك.'], glass: ['مطر الزجاج', 'اخرج من الدائرة قبل أن تكتمل.'], hand: ['يد الساعة', 'اقفز فوقها أو اسبقها.'] };
const DTIP = { runner: 'اضربه قبل أن يصل، أو اركله حين يقترب.', gunner: 'اكسر خط نظره بساتر، ثم التفّ عليه.', shield: 'الركل يفتح درعه، وظهره مكشوف.', sniper: 'تحرّك حين ترى خطه الضوئي.', grenadier: 'لا تبقَ في مكان واحد، فقذائفه بطيئة.', wasp: 'اندفع جانبًا حين تنقضّ.', brute: 'اقفز فوق ضربته الأرضية.',
  caller: 'ابدأ به: هو من يستدعي الباقين.', phantom: 'لا تُدر ظهرك له: ينتقل خلفك حين لا تنظر إليه.', crawler: 'انظر إلى الأرض، وأبقِه بعيدًا.', twin: 'ضربتك الأولى ترتدّ عليك ثم تنكسر قشرته، فابدأ بطلقة ضعيفة.', guard: 'الحرّاس يتناوبون: التفّ وهم يعبّئون.', warden: 'له أربع طلقات ثم يختبئ ليعبّئ.', medic: 'أسقط المسعف أولًا.' };
export class Hud {
  constructor(root, sim, pid, data) {
    this.sim = sim; this.pid = pid; this.D = data; this.root = root;
    root.innerHTML = `
      <div class="hud" id="hud"><div class="scopev" id="scopev"></div>
        <div class="xh" id="xh"><i></i><i></i><i></i><i></i><b class="hm" id="hm"></b>
          <svg class="rule" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" id="rulec"/></svg></div>
        <div class="dmg" id="dmg"></div>
        <div class="top"><div class="wave" id="wave"></div><div class="obj" id="obj"></div></div>
        <div class="msg" id="msg"></div>
        <div class="warn" id="warn">تحرّك!</div>
        <div class="rb" id="rb"><b></b><div class="rbm"><i></i></div></div>
        <div class="feed" id="feed"></div>
        <div class="hp"><div class="hpbar"><div id="hpf"></div><div id="hpg"></div></div><span id="hpt">100</span></div>
        <div class="ammo"><span class="wname" id="wname"></span><span class="mag" id="mag"></span><span class="res" id="res"></span></div>
        <div class="powers" id="powers"></div>
        <div class="shards"><span id="shards">0</span> <i>◆</i></div>
        <div class="down" id="downmsg"></div>
        <div class="mk" id="mk"><i></i><span></span></div>
        <div class="goal" id="goal"><b></b><span></span><small></small></div>
        <div class="boss" id="boss"><div class="bn"></div><div class="bb"><i></i><u></u></div><div class="bp"></div></div>
        <div class="holdb" id="holdb"><div class="ht">احمِ الترام</div><div class="hb"><i></i></div></div>
        <div class="sub" id="sub"></div>
        <div class="card" id="card"><small></small><b></b></div>
        <div class="prompt" id="prompt"></div>
        <div class="cine" id="cine"><div class="bar t"></div><div class="bar b"></div><div class="ct"><b></b><small></small></div><div class="skip">للتخطي: مسافة أو A</div></div>
        <div class="end" id="end"></div>
        <div class="fade" id="fade"></div>
        <div class="death" id="death"><b>انكسرت</b><span></span><p></p><i><u></u></i></div>
      </div>`;
    this.e = { rb: $('#rb'), xh: $('#xh'), hm: $('#hm'), dmg: $('#dmg'), wave: $('#wave'), obj: $('#obj'), msg: $('#msg'), warn: $('#warn'), hpf: $('#hpf'), hpg: $('#hpg'), hpt: $('#hpt'), wname: $('#wname'), mag: $('#mag'), res: $('#res'), powers: $('#powers'), rulec: $('#rulec'), shards: $('#shards'), feed: $('#feed'), down: $('#downmsg'), fade: $('#fade') };
    this.pw = {};
    for (const p of data.powers.list) {
      const d = el('div', 'pw locked', `<div class="ic" style="--c:${p.color}">${iconFor(p.id)}</div><div class="cd"></div><kbd>${keyName(KEYS[p.id])}</kbd>`);
      d.title = p.name; this.e.powers.appendChild(d); this.pw[p.id] = d;
    }
    for (const k of ['mk', 'goal', 'boss', 'holdb', 'sub', 'card', 'prompt', 'cine', 'end']) this.e[k] = $('#' + k);
    this.subs = []; this.cardT = 0; this.bossE = null;
    if (sim.mission) { this.e.wave.style.display = 'none'; }
    this.hmT = 0; this.msgT = 0; this.ghost = 1; this.streak = 0; this.streakT = 0; this.lastHp = 100;
  }
  show(on) { $('#hud').style.display = on ? '' : 'none'; }
  flash(text, t = 2.2) { this.message(text, t); }
  ruleCard(name) { this.message('<small>القاعدة تغيّرت</small><br>' + name, 2.6, 'big'); this.e.rb.classList.remove('flash'); void this.e.rb.offsetWidth; this.e.rb.classList.add('flash'); }
  message(html, t = 2.2, cls = '') { const m = this.e.msg; m.innerHTML = html; m.className = 'msg on ' + cls; this.msgT = t; }
  // what broke you, one thing to try, and the time until you are back
  deathScreen() {
    const h = this.lastHit, d = $('#death'); let by = DEATH[h?.how]?.[0], tip = DEATH[h?.how]?.[1];
    if (!by && h?.from) { // the nearest enemy to where the blow came from
      let best = null, bd = 16; for (const e of this.sim.enemies) { const q = e.body.p, k = (q[0] - h.from[0]) ** 2 + (q[1] - h.from[1]) ** 2 + (q[2] - h.from[2]) ** 2; if (k < bd) { bd = k; best = e; } }
      if (best) { by = best.def?.name || 'الزعيم'; tip = DTIP[best.type]; }
    }
    d.children[1].textContent = by ? `أسقطك: ${by}` : ''; d.children[2].textContent = tip || 'لا تقف مكانك: الاندفاع يفلتك من أغلب الضربات.';
    d.querySelector('u').style.animationDuration = this.D.balance.player.respawnTime + 's'; d.className = 'death'; void d.offsetWidth; d.className = 'death on';
  }
  onEvent(ev) {
    const me = ev.who === this.pid || ev.by === this.pid;
    switch (ev.t) {
      case 'hit': if (ev.who === this.pid && ev.how !== 'burn') { this.hmT = 0.12; this.e.hm.className = 'hm on' + (ev.kill ? ' kill' : '') + (ev.head ? ' head' : ''); } break;
      case 'kill': if (ev.by === this.pid) { this.hmT = 0.25; this.e.hm.className = 'hm on kill'; this.streak++; this.streakT = 2.5; if (this.streak >= 3) this.feed(`تحطيم ×${this.streak}`); } break;
      case 'pdmg': if (ev.who === this.pid) { this.damageArc(ev.from); this.lastHit = ev; } break;
      case 'rounds': if (ev.who === this.pid) this.feed(ev.none ? 'لا ذخيرة خاصة معك' : ev.out ? `نفدت الطلقات ال${this.D.rounds[ev.out].name}` : ev.id ? `طلقات ${this.D.rounds[ev.id].name}` : 'طلقات عادية'); break;
      case 'nocover': if (ev.who === this.pid) this.feed('لا جدار قريبًا تحتمي به'); break;
      case 'wave': this.e.wave.textContent = `الموجة ${ev.n}`; this.message(`<b>الموجة ${ev.n}</b>`, 1.6, 'big'); break;
      case 'waveclear': this.message('انتهت الموجة — التقط أنفاسك', 2); break;
      case 'reward': { const W = this.sim.W[ev.what], P = this.D.powers.list.find((p) => p.id === ev.what); const name = W?.name || P?.name || ({ dash3: 'اندفاع ثالث', djump: 'قفزة في الهواء', reloadkill: 'التعبئة بالقتل' })[ev.what] || ev.what; this.message(`<small>${P ? 'قاعدة مسروقة' : 'مكافأة'}</small><b>${name}</b>${P ? `<small>اضغط ${KEYS[P.id]}: ${P.feel || ''}</small>` : W ? `<small>${W.feel || ''}</small>` : ''}`, 4.5, 'reward'); break; }
      case 'combo': if (me) { const c = this.sim.combo(ev.id); this.feed(`<b>${c?.name || ev.id}</b>`, 'combo'); } break;
      case 'rulewarn': if (ev.who === this.pid) this.warnT = 1.5; break;
      case 'pdown': if (ev.who === this.pid) this.e.down.textContent = 'سقطت — يستطيع رفيقك أن ينعشك'; break;
      case 'revive': if (ev.who === this.pid) this.e.down.textContent = ''; break;
      case 'pdeath': if (ev.who === this.pid) { this.e.fade.className = 'fade on'; this.deathScreen(); } break;
      case 'prespawn': if (ev.who === this.pid) { this.e.fade.className = 'fade'; this.e.down.textContent = ''; $('#death').className = 'death'; } break;
      case 'nomed': if (me) this.feed('لا ضمادات معك'); break;
      case 'platebreak': if (me) this.feed('انكسر لوح الدرع'); break;
      case 'nopower': if (ev.who === this.pid) this.feed('لم تسرق هذه القاعدة بعد'); break;
      case 'checkpoint': this.feed('نقطة رجوع'); break;
      case 'say': if (ev.text) { this.subs.push({ who: ev.who, text: ev.text, t: 0, dur: Math.max(2.6, ev.text.length * 0.085) }); if (this.subs.length > 2) this.subs.shift(); this.drawSubs(); } break;
      case 'goal': this.e.goal.querySelector('b').textContent = ev.text; this.e.goal.classList.remove('new'); void this.e.goal.offsetWidth; this.e.goal.classList.add('new'); break;
      case 'space': { const M = this.sim.mission; this.e.card.querySelector('small').textContent = `${M?.def?.name || ''} · ${ev.i + 1} / ${M?.spaces.length || 6}`; this.e.card.querySelector('b').textContent = ev.name; this.cardT = 3.6; this.e.card.className = 'card on'; break; }
      case 'boss': this.bossE = ev.e; this.e.boss.querySelector('.bn').textContent = ev.name; this.e.boss.className = 'boss on'; this.bossPhase(1); break;
      case 'bossphase': this.bossPhase(ev.phase); break;
      case 'bossdead': this.e.boss.className = 'boss'; this.bossE = null; break;
      case 'hold': this.e.holdb.className = 'holdb' + (ev.on ? ' on' : ''); break;
      case 'holdp': this.e.holdb.querySelector('i').style.width = (ev.p * 100).toFixed(1) + '%'; this.e.holdb.classList.toggle('out', !ev.inZone); break;
      case 'cine': { const C = this.D.cines?.[ev.id]; this.cineOn(true, C); break; }
      case 'cineEnd': this.cineOn(false); break;
      case 'pitfall': if (ev.who === this.pid) this.feed('عُدتَ إلى ساحة القتال'); break;
    }
  }
  bossPhase(n) { this.e.boss.querySelector('.bp').innerHTML = [1, 2, 3].map((i) => `<i class="${i < n ? 'done' : i === n ? 'cur' : ''}"></i>`).join(''); }
  drawSubs() { this.e.sub.innerHTML = this.subs.map((s) => `<div><b>${s.who || ''}</b> ${s.text}</div>`).join(''); }
  black(on) { this.e.fade.className = 'fade' + (on ? ' black' : ''); }
  cineOn(on, C) {
    if (!on && this.e.fade.classList.contains('black')) this.black(false);
    this.e.cine.className = 'cine' + (on ? ' on' : ''); document.getElementById('hud').classList.toggle('incine', on);
    this.cineC = on ? C : null; this.cineT = 0; this.e.cine.querySelector('.ct').className = 'ct';
  }
  endScreen(st, cb) {
    const E = this.e.end; E.className = 'end on ' + (st.won === false ? 'lose' : 'win');
    const mm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const D = DISTRICTS[st.level] || DISTRICTS.d1, EN = st.ending && ENDINGS[st.ending];
    const head = st.head || (EN ? `<small>النهاية</small><b>${EN.t}</b>` : `<small>انتهى ${D.n}: ${D.name}</small><b>القاعدة انكسرت</b>`);
    const nx = st.nx ? `<div class="nx">${st.nx}</div>` : EN ? `<div class="nx">${EN.d}</div>` : `<div class="nx">سرقت قاعدة <b>${D.rule}</b>. ${D.use}</div>`;
    E.innerHTML = `<div class="in">${head}
      <div class="st"><div><i>${mm(st.time)}</i>الوقت</div><div><i>${st.kills}</i>نسخة محطّمة</div><div><i>${st.deaths}</i>سقطة</div><div><i>${st.combos}</i>تركيبة</div></div>
      ${nx}
      <div class="btns">${cb.base ? `<button class="main" id="e-base">${cb.baseLabel || 'إلى المقر'}</button>` : ''}${cb.next ? `<button ${cb.base ? '' : 'class="main"'} id="e-next">${cb.nextLabel || 'الحيّ التالي'}</button>` : ''}<button ${cb.next || cb.base ? '' : 'class="main"'} id="e-again">${cb.againLabel || 'العب مجددًا'}</button>${cb.credits ? '<button id="e-cr">الأسماء</button>' : ''}<button id="e-menu">القائمة الرئيسية</button></div></div>`;
    if (cb.next) E.querySelector('#e-next').onclick = cb.next; if (cb.base) E.querySelector('#e-base').onclick = cb.base;
    if (cb.credits) E.querySelector('#e-cr').onclick = cb.credits;
    E.querySelector('#e-again').onclick = cb.again; E.querySelector('#e-menu').onclick = cb.menu;
  }
  feed(html, cls = '') { const d = el('div', 'f ' + cls, html); this.e.feed.prepend(d); setTimeout(() => d.classList.add('out'), 1800); setTimeout(() => d.remove(), 2400); while (this.e.feed.children.length > 4) this.e.feed.lastChild.remove(); }
  damageArc(from) {
    const P = this.sim.player(this.pid); if (!P || !from) return;
    const a = Math.atan2(from[0] - P.body.p[0], from[2] - P.body.p[2]) - Math.atan2(-Math.sin(P.body.yaw), -Math.cos(P.body.yaw));
    const d = el('div', 'arc'); d.style.transform = `rotate(${-a}rad)`; this.e.dmg.appendChild(d); setTimeout(() => d.remove(), 900);
  }
  update(dt, cam) {
    const P = this.sim.player(this.pid); if (!P) return;
    if (this.sim.cx) { const X = this.sim.cx, c = X.c; if (!this.cxEl) { this.cxEl = el('div', 'cxp', '<b></b><span></span>'); $('#hud').appendChild(this.cxEl); this.cxEl.firstChild.textContent = c.name; } const t = c.boss ? `سقطات متبقية للفريق: ${X.lives}` : `${c.goal}: ${X.k} من ${c.n}${X.met() ? ' ✓' : ''}`; if (t !== this.cxT) this.cxEl.lastChild.textContent = this.cxT = t; this.cxEl.classList.toggle('ok', X.met()); }
    this.updateMission(dt, P, cam); this.marks(cam);
    const A = P.arsenal, W = gunOf(this.sim, P, A.cur), S = A.st[A.cur], ads = A.ads || 0;
    // crosshair spread
    const b = P.body, moving = Math.hypot(b.v[0], b.v[2]) / 8.6;
    const spread = W.spread + (W.spreadMove || 0) * moving + (b.onGround ? 0 : W.spreadAir || 0);
    const gap = 6 + spread * 7 * (1 - ads * (1 - (W.adsSpread ?? 0.6))) + Math.abs(P.rec[0]) * 200;
    this.e.xh.classList.toggle('aim', ads > 0.6 && W.kind !== 'melee'); (this.scopeE ||= $('#scopev')).classList.toggle('on', !!this.scoped);
    this.e.xh.style.setProperty('--g', gap.toFixed(1) + 'px');
    this.hmT -= dt; if (this.hmT <= 0) this.e.hm.className = 'hm';
    // hp
    const hp = Math.max(0, P.hp) / P.maxHp; this.ghost += (hp - this.ghost) * Math.min(1, dt * (hp < this.ghost ? 2 : 10));
    this.e.hpf.style.width = (hp * 100).toFixed(1) + '%'; this.e.hpg.style.width = (this.ghost * 100).toFixed(1) + '%';
    this.e.hpt.textContent = Math.ceil(Math.max(0, P.hp)); this.e.hpf.className = hp < 0.3 ? 'low' : '';
    // ammo
    this.e.wname.textContent = W.name; const ml = W.kind === 'melee'; this.e.mag.textContent = ml ? '—' : A.reloading ? '…' : Math.floor(S.mag); this.e.res.textContent = ml ? '' : (S.reserve === Infinity ? '∞' : S.reserve) + (W.modes ? [' · رشّ [B]', ' · طلقة [B]', ' · ٣ طلقات [B]'][S.semi | 0] : '');
    this.e.mag.className = 'mag' + (S.mag <= Math.ceil(W.mag * 0.25) ? ' low' : '');
    const rd = P.rd && P.bag?.[P.rd] > 0 ? this.D.rounds[P.rd] : null, rt = rd ? `${rd.name} ${P.bag[P.rd]}` : ''; if (rt !== this.rdT) { this.rdT = rt; if (!this.rdEl) { this.rdEl = el('span', 'rounds'); $('.ammo', this.root).appendChild(this.rdEl); } this.rdEl.textContent = rt; if (rd) this.rdEl.style.color = rd.col; }
    // powers
    for (const [id, d] of Object.entries(this.pw)) {
      const st = P.pw[id], def = this.D.powers.list.find((p) => p.id === id);
      d.className = 'pw' + (st.owned ? '' : ' locked') + (st.owned && st.cd <= 0 ? ' ready' : '');
      d.querySelector('.cd').style.height = st.owned ? (st.cd / def.cooldown * 100).toFixed(0) + '%' : '0%';
    }
    // the district rule: a badge top-left (name + meter), and its meter as the ring round the crosshair
    const R = this.sim.rule, RN = { still: 'ممنوع الوقوف', sound: 'ممنوع الصوت', lowgrav: 'لا جاذبية', reflect: 'كل ضربة ترتدّ' };
    const shift = this.sim.ruleBase?.id === 'shift';
    let meter = R?.id === 'still' ? Math.min(1, P.heat || 0) : R?.id === 'sound' ? Math.min(1, this.sim.noiseLvl) : 0;
    if (R && (this.rbId !== R.id || this.rbShift !== shift)) { this.rbId = R.id; this.rbShift = shift; this.e.rb.className = 'rb on r_' + R.id; this.e.rb.querySelector('b').textContent = (shift ? 'القاعدة الآن: ' : 'القاعدة: ') + (RN[R.id] || R.id); }
    if (!R && this.rbId) { this.rbId = null; this.e.rb.className = 'rb'; }
    const bar = shift ? 1 - (this.sim.shiftT || 0) / (this.sim.ruleBase.period || 30) : meter;
    this.e.rb.querySelector('i').style.width = (bar * 100).toFixed(0) + '%';
    const heat = meter;
    this.e.rulec.style.strokeDashoffset = (251 * (1 - heat)).toFixed(1); this.e.rulec.style.opacity = heat > 0.05 ? 1 : 0;
    this.warnT = (this.warnT || 0) - dt; this.e.warn.textContent = R?.id === 'sound' ? 'اهدأ!' : 'تحرّك!'; this.e.warn.className = 'warn' + ((R?.id === 'sound' ? heat > 0.7 : heat > 0.35) || this.warnT > 0 ? ' on' : '') + (heat >= 1 ? ' burn' : '');
    // wave objective
    const D = this.sim.director;
    if (D) { const alive = this.sim.enemies.filter((e) => e.alive).length; this.e.obj.textContent = D.state === 'fight' ? `بقيت ${alive + D.queue.length} نسخة` : `الموجة التالية بعد ${Math.ceil(D.t)}`; }
    if (P.bag) { if (!this.kitEl) { this.kitEl = el('div', 'kitp'); $('#hud').appendChild(this.kitEl); } const h = `<span>ضمادات ${P.bag.med || 0}${document.body.classList.contains('touch') ? '' : ` [${keyName('heal')}]`}</span>` + (P.armor > 0 || P.bag.armor > 0 ? `<span class="ar">درع ${Math.ceil(P.armor || 0)}${P.bag.armor > 0 ? ' +' + P.bag.armor : ''}</span>` : ''); if (h !== this.kitH) this.kitEl.innerHTML = this.kitH = h; }
    this.e.shards.textContent = P.shards;
    this.msgT -= dt; if (this.msgT <= 0 && this.e.msg.classList.contains('on')) this.e.msg.classList.remove('on');
    this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;
    if (P.down) this.e.down.textContent = `سقطت — ${Math.ceil(P.downT)} ثانية` + (P.reviveP > 0 ? ` · ${Math.round(P.reviveP * 100)}%` : '');
  }
}
// an optional yellow arrow over every enemy in plain sight (settings), for those who miss them in the dark
Hud.prototype.marks = function (cam) {
  const M = this.mks ||= [...Array(10)].map(() => $('#hud').appendChild(el('div', 'emk'))), b = this.sim.player(this.pid).body; let n = 0;
  if (kept('mark', '0') === '1' && cam && !this.cineC) for (const e of this.sim.enemies) {
    if (n >= M.length) break; if (!e.alive || e.cloak) continue; const q = e.body.p, y = q[1] + e.body.h + 0.35, dx = q[0] - b.p[0], dz = q[2] - b.p[2]; if (dx * dx + dz * dz > 2500) continue;
    if (((this.mkT = (this.mkT || 0) + 1) + e.id) % 9 === 0 || e._see === undefined) e._see = this.sim.world.los(b.p[0], b.p[1] + b.eye, b.p[2], q[0], q[1] + e.body.h * 0.8, q[2]); if (!e._see) continue;
    const m = cam.matrixWorldInverse.elements, pr = cam.projectionMatrix.elements, vx = m[0] * q[0] + m[4] * y + m[8] * q[2] + m[12], vy = m[1] * q[0] + m[5] * y + m[9] * q[2] + m[13], vz = m[2] * q[0] + m[6] * y + m[10] * q[2] + m[14]; if (vz > -0.3) continue;
    const s = M[n++].style; s.display = 'block'; s.transform = `translate(${(((pr[0] * vx) / -vz + 1) / 2 * innerWidth - 9).toFixed(0)}px,${((1 - (pr[5] * vy) / -vz) / 2 * innerHeight - 16).toFixed(0)}px)`;
  }
  for (; n < M.length; n++) if (M[n].style.display !== 'none') M[n].style.display = 'none';
};
Hud.prototype.updateMission = function (dt, P, cam) {
  const M = this.sim.mission || (this.extGoal ? { goal: this.extGoal } : null); // in the city: the way to the next gate
  if (this.extGoal && this.extGoal.text !== this.extGoalT) this.e.goal.querySelector('b').textContent = this.extGoalT = this.extGoal.text;
  // subtitles fade out one by one
  let ch = false; for (const s of this.subs) s.t += dt; while (this.subs.length && this.subs[0].t > this.subs[0].dur) { this.subs.shift(); ch = true; } if (ch) this.drawSubs();
  if (!M) { const pr = this.extPrompt || ''; if (pr !== this.lastPr) { this.e.prompt.textContent = keyless(pr); this.e.prompt.className = 'prompt' + (pr ? ' on' : ''); this.lastPr = pr; } return; }
  this.cardT -= dt; if (this.cardT <= 0 && this.e.card.classList.contains('on')) this.e.card.className = 'card';
  // cine title card
  if (this.cineC) { this.cineT += dt; const c = (this.cineC.cards || []).find((q) => this.cineT > q.at && this.cineT < q.at + q.dur) || this.cineC.card, ct = this.e.cine.querySelector('.ct'); if (c) { ct.querySelector('b').textContent = c.title; ct.querySelector('small').textContent = c.sub || ''; ct.className = 'ct' + (c.pos === 'top' ? ' top' : '') + (c.cls ? ' ' + c.cls : '') + (this.cineT > c.at && this.cineT < c.at + c.dur ? ' on' : ''); } }
  // objective: text + distance + an on-screen marker that sticks to the edges
  const G = M.goal, gp = G?.p || (M.boss && !M.boss.dead && M.boss.mode !== 'climb' ? M.boss.e.body.p : null);
  const gEl = this.e.goal; gEl.style.display = G && !this.cineC ? '' : 'none';
  if (G) gEl.querySelector('small').textContent = M.far ? `الهدف البعيد: ${M.far.text}` : '';
  const mk = this.e.mk;
  if (gp && cam && !this.cineC) {
    const d = Math.hypot(gp[0] - P.body.p[0], gp[1] - P.body.p[1], gp[2] - P.body.p[2]);
    gEl.querySelector('span').textContent = d > 4 ? `${Math.round(d)} م` : '';
    const v = this.tmpV ||= { x: 0, y: 0, z: 0 };
    const e = cam.matrixWorldInverse.elements, pr = cam.projectionMatrix.elements;
    const x = gp[0], y = gp[1] + 1.2, z = gp[2];
    const vx = e[0] * x + e[4] * y + e[8] * z + e[12], vy = e[1] * x + e[5] * y + e[9] * z + e[13], vz = e[2] * x + e[6] * y + e[10] * z + e[14];
    let sx, sy; const behind = vz > -0.1;
    const cx = (pr[0] * vx + pr[8] * vz) / -vz, cy = (pr[5] * vy + pr[9] * vz) / -vz;
    sx = behind ? (vx > 0 ? 1 : -1) * 0.92 : Math.max(-0.92, Math.min(0.92, cx)); sy = behind ? -0.6 : Math.max(-0.85, Math.min(0.85, cy));
    mk.style.display = d > 3 ? '' : 'none'; mk.style.transform = `translate(${((sx + 1) / 2 * innerWidth).toFixed(0)}px, ${((1 - sy) / 2 * innerHeight).toFixed(0)}px)`;
    mk.classList.toggle('edge', behind || Math.abs(cx) > 0.92 || Math.abs(cy) > 0.85);
    mk.querySelector('span').textContent = d > 4 ? Math.round(d) : '';
  } else mk.style.display = 'none';
  // boss bar
  if (this.bossE != null) { const B = M.boss, e = B?.e; if (e) { const k = Math.max(0, e.hp / e.maxHp); this.e.boss.querySelector('i').style.width = (k * 100).toFixed(1) + '%'; this.bossGhost = (this.bossGhost ?? 1) + (k - (this.bossGhost ?? 1)) * Math.min(1, dt * 2); this.e.boss.querySelector('u').style.width = (this.bossGhost * 100).toFixed(1) + '%'; } }
  // context prompts: zip lines and lifts
  let pr = '';
  if (P.zip) pr = 'مسافة: اقفز عن الحبل';
  else if (M.zips?.some((m) => (m.p[0] - P.body.p[0]) ** 2 + (m.p[2] - P.body.p[2]) ** 2 < 9 && Math.abs(P.body.p[1] - m.p[1]) < 2.5)) pr = 'اقترب من الحبل لتنزلق';
  else if (M.elevs?.some((E) => !E.v && (E.m.p[0] - P.body.p[0]) ** 2 + (E.m.p[2] - P.body.p[2]) ** 2 < 4 && Math.abs(P.body.p[1] - E.y) < 1)) pr = 'المصعد يتحرك حين تقف عليه';
  if (!pr && this.extPrompt) pr = this.extPrompt;
  if (pr !== this.lastPr) { this.e.prompt.textContent = keyless(pr); this.e.prompt.className = 'prompt' + (pr ? ' on' : ''); this.lastPr = pr; }
};
function iconFor(id) {
  return { burn: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4 1-6 1-9z"/></svg>',
    silence: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6" stroke-width="2" stroke="currentColor" fill="none"/></svg>',
    float: '<svg viewBox="0 0 24 24"><path d="M12 3l6 6h-4v6h-4V9H6zM5 19h14v2H5z"/></svg>',
    mirror: '<svg viewBox="0 0 24 24"><path d="M12 2l8 4v6c0 5-4 9-8 10-4-1-8-5-8-10V6z"/></svg>' }[id];
}

// on a phone the hints lose their key names: there is a button for it on the screen
const keyless = (t) => (document.body.classList.contains('touch') ? t.replace(/\s*\[[A-Z]\]\s*/g, ' ').replace(/اضغط باستمرار F|اضغط F/g, 'اضغط الزر').trim() : keyed(t));
