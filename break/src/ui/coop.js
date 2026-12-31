// The co-op screens: connect, room lobby (code, characters, mission), the team panel during a match,
// and the "connection lost" notice. Text from other players is only ever set as plain text.
import { dyeOf, fitOpen, needText } from '../core/rank.js';
import { NetClient } from '../net/client.js';
import { cleanCode, cleanName } from '../net/protocol.js';
import { DISTRICTS, NIGHTS, ORDER, load } from './save.js';

const ERR = { noroom: 'لا توجد غرفة بهذا الرمز.', full: 'الغرفة ممتلئة (أربعة لاعبين).', started: 'بدأت المهمة في هذه الغرفة. انتظر حتى تنتهي.', notready: 'لم يستعدّ الجميع بعد.', locked: 'لم يصل صاحب الغرفة إلى هذه المهمة بعد.', serverfull: 'الخادم ممتلئ الآن. حاول بعد قليل.', slowdown: 'محاولات كثيرة. انتظر دقيقة.', version: 'نسخة اللعبة تختلف عن نسخة الخادم. أعد تحميل الصفحة.', replaced: 'فُتحت اللعبة بمقعدك من نافذة أخرى.', cantbuy: 'لا يمكن شراء هذه العقدة.', flood: 'أغلق الخادم الاتصال.', badmsg: 'أغلق الخادم الاتصال.' };
const GONE = { kicked: 'أخرجك صاحب الغرفة.', crash: 'حدث خطأ في الخادم وأُغلقت الغرفة. ما جمعته قبل آخر حفظ محفوظ.', noroom: 'أُغلقت الغرفة.', noseat: 'انتهت مدة حجز مقعدك.' };
const DIFF = { auto: 'تلقائي', easy: 'سهل', normal: 'عادي', hard: 'صعب' };
const store = { get: (k) => { try { return JSON.parse((k === 'seat' ? sessionStorage : localStorage).getItem('breakit_coop_' + k) || 'null'); } catch { return null; } }, set: (k, v) => { try { (k === 'seat' ? sessionStorage : localStorage).setItem('breakit_coop_' + k, JSON.stringify(v)); } catch { } } };
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class Coop {
  constructor(root, o) {
    this.o = o; this.D = o.data; const c = this.c = new NetClient(o.data, { store });
    root.insertAdjacentHTML('beforeend', `
      <div class="menu hidden card coop" id="m-coop"><div class="h">اللعب مع الأصدقاء</div>
        <div class="msgline" id="co-msg" role="status"></div>
        <div id="co-in">
          <label>اسمك <input id="co-name" maxlength="16" autocomplete="off"></label>
          <label>عنوان الخادم <input id="co-url" dir="ltr" autocomplete="off" placeholder="wss://"></label>
          <div class="btns"><button class="main" id="co-new">أنشئ غرفة خاصة</button></div>
          <label>رمز الغرفة <input id="co-code" dir="ltr" maxlength="6" autocomplete="off" placeholder="ABCDE"></label>
          <div class="btns"><button id="co-join">انضمّ بالرمز</button></div></div>
        <div id="co-room" class="hidden">
          <div class="code"><span>رمز الغرفة</span><b id="co-c" dir="ltr"></b><button id="co-copy">انسخ رابط الدعوة</button></div>
          <div class="seats" id="co-seats"></div>
          <div class="chars" id="co-chars"></div><div class="lobby cofits"><div class="fits" id="co-fits"></div></div>
          <div class="opts"><label>المهمة <select id="co-level"></select></label><label>الصعوبة <select id="co-diff"></select></label>
            <label>رفاق يديرهم الحاسوب <select id="co-bots"><option>0</option><option>1</option><option>2</option><option>3</option></select></label></div>
          <div class="btns row"><button class="main" id="co-go"></button><button id="co-gear">عتادك ومخزنك</button><button id="co-deal">العقود والمهارات</button><button id="co-tree">شجرة التطوير الجماعية</button></div></div>
        <div class="btns"><button id="co-back">رجوع</button></div></div>
      <div id="co-net" class="hidden" role="status"></div><div id="co-team"></div>`);
    const $ = this.$ = (id) => document.getElementById('co-' + id); this.e = document.getElementById('m-coop');
    $('name').value = store.get('name') || ''; const q = new URLSearchParams(location.search); this.invite = cleanCode(q.get('room')); if (this.invite) $('code').value = this.invite;
    $('url').value = q.get('server') || store.get('url') || '';
    $('new').onclick = () => this.enter({ t: 'create' }); $('join').onclick = () => { const code = cleanCode($('code').value); if (code.length !== 5) { this.msg('اكتب الرمز المكوّن من خمسة أحرف.'); return; } this.enter({ t: 'join', code }); };
    $('back').onclick = () => { this.o.click(); if (c.room) { c.leave(); this.view(); } else { this.hide(); c.close(); this.o.onBack(); } };
    $('go').onclick = () => { this.o.click(); const me = this.mine; c.send(this.host ? { t: 'start' } : { t: 'ready', on: !me?.ready }); };
    $('level').onchange = () => { const [level, n] = $('level').value.split(':'); c.send(level === 'deal' ? { t: 'opt', level, slot: +n } : level === 'scav' || level === 'raid' ? { t: 'opt', level, place: n || 'quarter' } : { t: 'opt', level, night: +(n || 1) }); }; $('diff').onchange = () => c.send({ t: 'opt', diff: $('diff').value }); $('bots').onchange = () => c.send({ t: 'opt', bots: +$('bots').value });
    $('copy').onclick = async () => { const u = new URL(location.href); u.search = ''; u.searchParams.set('room', c.room.code); if (c.url !== this.sameUrl()) u.searchParams.set('server', c.url); try { await navigator.clipboard.writeText(u.href); this.msg('نُسخ رابط الدعوة.'); } catch { this.msg(u.href); } };
    $('gear').onclick = () => { this.o.click(); this.hide(); this.o.gear(); };
    $('deal').onclick = () => { this.o.click(); this.hide(); this.o.deals(); };
    $('tree').onclick = () => { this.o.click(); this.hide(); this.o.tree({ load: () => this.c.profile, buy: (n) => { c.send({ t: 'buy', id: n.id }); return false; } }); };
    c.on.room = () => { this.msg(''); if (!this.inMatch) this.view(); }; c.on.profile = () => { this.o.onProfile?.(); this.view(); };
    c.on.err = (m) => m.code.startsWith?.('gear:') ? this.o.gearErr(m.code.slice(5)) : this.msg(ERR[m.code] || 'خطأ: ' + m.code); c.on.gone = (m) => { this.net(''); this.end(); this.msg(GONE[m.why] || 'خرجت من الغرفة.'); };
    c.on.start = (S) => { this.inMatch = true; this.hide(); this.net('نجهّز المهمة…'); setTimeout(() => { this.net(''); this.o.onStart(S).catch((e) => { console.error(e); c.leave(); this.end(); this.msg('تعذّر تجهيز المهمة.'); }); }, 60); }; c.on.lobby = () => this.end();
    c.on.retrying = () => this.net('انقطع الاتصال. نحاول الرجوع، ومقعدك محجوز…'); c.on.back = () => this.net('عاد الاتصال. ندخل المهمة…'); c.on.resumed = () => this.net('');
    c.on.lost = () => { this.net(''); this.end(); this.msg('ضاع الاتصال بالخادم.'); }; c.on.end = (m) => this.o.onEnd(m);
  }
  get mine() { return this.c.room?.seats.find((s) => s.pid === this.c.pid); }
  get host() { return this.c.room?.host === this.c.pid; }
  sameUrl() { return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host; }
  msg(t) { this.$('msg').textContent = t; }
  net(t) { const e = this.$('net'); e.textContent = t; e.classList.toggle('hidden', !t); }
  async show(text = '') {
    this.e.classList.remove('hidden'); document.body.classList.add('inmenu'); this.msg(text); this.view();
    // the page may itself come from a co-op server: then no address is needed
    if (!this.$('url').value) try { const h = await (await fetch('/health', { cache: 'no-store' })).json(); if (h.game === 'break-it') this.$('url').value = this.sameUrl(); } catch { }
    if (!this.$('url').value && !text) this.msg('لا يوجد خادم عام بعد. اكتب عنوان خادم يشغّله أحدكم.');
  }
  hide() { this.e.classList.add('hidden'); }
  end() { this.inMatch = false; this.$('team').textContent = ''; this.o.onLobby(); this.show(' '); }
  async enter(m) {
    this.o.click(); const c = this.c, name = cleanName(this.$('name').value) || 'لاعب'; let u = this.$('url').value.trim(); if (!u) { this.msg('اكتب عنوان الخادم.'); return; }
    if (!/^wss?:\/\//.test(u)) u = (location.protocol === 'https:' ? 'wss://' : 'ws://') + u.replace(/^https?:\/\//, ''); store.set('name', name); store.set('url', u);
    this.msg('نتصل بالخادم…'); try { if (c.state !== 'on' || c.url !== u || c.name !== name) { c.close(); await c.connect(u, name); } this.msg(''); c.send(m); }
    catch (e) { this.msg(ERR[e.code] || (location.protocol === 'https:' && u.startsWith('ws:') ? 'هذه الصفحة آمنة (https) فلا تتصل إلا بخادم عنوانه wss.' : 'تعذّر الاتصال بالخادم. تأكد من العنوان ومن أنه يعمل.')); }
  }
  // after a page reload: take the seat back if the server still holds it
  async resume() { const s = store.get('seat'); if (!s || Date.now() - s.at > 6 * 3600e3) return false; try { await this.c.connect(s.url, store.get('name') || 'لاعب'); this.c.send({ t: 'rejoin', code: s.code, token: s.token }); return true; } catch { store.set('seat', null); return false; } }
  view() {
    const c = this.c, R = c.room; this.$('in').classList.toggle('hidden', !!R); this.$('room').classList.toggle('hidden', !R); this.$('back').textContent = R ? 'اخرج من الغرفة' : 'رجوع'; if (!R) return;
    this.$('c').textContent = R.code; const seats = this.$('seats'), chars = this.$('chars'); seats.textContent = chars.textContent = '';
    const CH = Object.fromEntries(this.D.chars.map((x) => [x.id, x]));
    for (let i = 0; i < 4; i++) {
      const s = R.seats[i], d = mk('div', 'seat' + (s ? '' : ' empty')); seats.append(d); if (!s) { d.append(mk('b', '', i < R.seats.length + R.opt.bots ? 'رفيق من الحاسوب' : 'مقعد فارغ')); continue; }
      d.style.setProperty('--c', CH[s.char]?.color || '#fff'); d.append(mk('b', '', s.name + (s.pid === c.pid ? ' (أنت)' : '')), mk('span', '', CH[s.char]?.name || ''), mk('small', '', !s.on ? 'انقطع اتصاله' : s.pid === R.host ? 'صاحب الغرفة' : s.ready ? 'جاهز' : 'لم يستعدّ'));
      if (this.host && s.pid !== c.pid) { const k = mk('button', 'kick', 'أخرجه'); k.onclick = () => c.send({ t: 'kick', pid: s.pid }); d.append(k); }
    }
    for (const x of this.D.chars.slice(0, 4)) { const by = R.seats.find((s) => s.char === x.id), b = mk('button', 'chr' + (by?.pid === c.pid ? ' me' : ''), x.name); b.style.setProperty('--c', x.color); b.disabled = !!by; b.onclick = () => { this.o.click(); c.send({ t: 'char', char: x.id }); }; chars.append(b); }
    const F0 = this.$('fits'), pr = c.profile, rec = pr && { loop: pr.loop, done: pr.done, endings: pr.endings }; F0.textContent = ''; if (rec) for (const f of this.D.ranks.fits) { const ok = fitOpen(this.D, rec, f.id), b = mk('button', ((this.mine?.fit || 'own').split('~')[0] === f.id ? 'on' : '') + (ok ? '' : ' lock')), t = ok ? f.name : `${f.name}: ${needText(this.D, f.id)}`; b.title = t; b.setAttribute('aria-label', t); b.style.background = f.jacket ? `linear-gradient(135deg,${f.jacket} 50%,${f.pants} 50%)` : `linear-gradient(135deg,${CH[this.mine?.char]?.color || '#888'} 50%,#2a343b 50%)`; b.disabled = !ok; b.onclick = () => { this.o.click(); c.send({ t: 'fit', fit: f.id + dyeOf(this.D, load().dyes?.[this.mine?.char]) }); }; F0.append(b); }
    this.$('deal').style.display = c.profile?.endings?.length ? '' : 'none';
    const L = this.$('level'), open = new Set(R.open); L.textContent = '';
    for (const id of ORDER) { const p = mk('option', '', DISTRICTS[id].name + (open.has(id) ? '' : ' — مغلق')); p.value = id; p.disabled = !open.has(id); L.append(p); }
    for (const n of [1, 2, 3, 4]) { const ok = R.nights.includes(n), p = mk('option', '', 'دفاع عن المقر: ' + NIGHTS[n].name + (ok ? '' : ' — مغلق')); p.value = 'night:' + n; p.disabled = !ok; L.append(p); }
    if (R.loop) for (const q of this.D.city.places.slice(1)) { const day = R.loop.phase === 'night', ok = day && R.loop.places?.includes(q.id), p = mk('option', '', `ليل ${R.loop.day}: ${q.name}` + (ok ? '' : ' — مغلق')); p.value = 'scav:' + q.id; p.disabled = !ok; L.append(p); }
    if (R.loop?.phase === 'day') for (const q of this.D.city.places) { const ok = R.loop.raid && R.loop.places?.includes(q.id), p = mk('option', '', `هجوم النهار ${R.loop.day}: ${q.name}` + (ok ? '' : ' — مغلق')); p.value = 'raid:' + q.id; p.disabled = !ok; L.append(p); }
    if (R.loop) for (const [id, ph, nm] of [['scav', 'night', 'ليل البحث'], ['day', 'day', 'نهار الدفاع']]) { const ok = R.loop.phase === ph, p = mk('option', '', `${nm} ${R.loop.day}` + (ok ? '' : ph === 'day' ? ' — بعد الليل' : ' — بعد النهار')); p.value = id; p.disabled = !ok; L.append(p); }
    (R.loop?.deals || []).forEach((c, i) => { const p = mk('option', '', `عقد: ${c.name}` + (c.place ? ` — ${this.D.city.places.find((q) => q.id === c.place).name}` : '')); p.value = 'deal:' + i; p.title = c.d; L.append(p); });
    { const p = mk('option', '', 'ساحة التدريب'); p.value = 'arena'; L.append(p); } L.value = R.opt.level === 'deal' ? 'deal:' + (R.opt.slot || 0) : R.opt.level === 'night' ? 'night:' + R.opt.night : R.opt.level === 'scav' && R.opt.place && R.opt.place !== 'quarter' ? 'scav:' + R.opt.place : R.opt.level === 'raid' ? 'raid:' + (R.opt.place || 'quarter') : R.opt.level;
    const F = this.$('diff'); F.textContent = ''; for (const d of Object.keys(this.D.balance.difficulty).filter((k) => !k.startsWith('_'))) { const p = mk('option', '', DIFF[d] || d); p.value = d; F.append(p); } F.value = R.opt.diff; this.$('bots').value = R.opt.bots;
    for (const k of [L, F, this.$('bots')]) k.disabled = !this.host;
    const go = this.$('go'), wait = R.seats.some((s) => s.pid !== R.host && !s.ready && s.on); go.textContent = this.host ? (wait ? 'ننتظر استعداد الجميع' : 'ابدأ المهمة') : this.mine?.ready ? 'لست جاهزًا' : 'أنا جاهز'; go.disabled = this.host && wait;
  }
  // ---- during the match: who is with you, their health, who needs help
  team(game, dt) {
    if ((this.tt = (this.tt || 0) - dt) > 0) return; this.tt = 0.2; const sim = game.sim, box = this.$('team'), R = this.c.room, me = sim.player(game.pid); box.style.display = game.ended ? 'none' : ''; if (!me || game.ended) { this.prompt = ''; return; } const CH = Object.fromEntries(this.D.chars.map((x) => [x.id, x]));
    const list = sim.players.filter((p) => p !== me); while (box.children.length > list.length + 1) box.lastChild.remove(); while (box.children.length < list.length + 1) { const d = mk('div', 'mate'); d.append(mk('b'), mk('i'), mk('small')); d.children[1].append(mk('u')); box.append(d); }
    list.forEach((p, i) => { const d = box.children[i], s = R?.seats.find((q) => q.pid === p.id), D = Math.round(Math.hypot(p.body.p[0] - me.body.p[0], p.body.p[2] - me.body.p[2])); d.className = 'mate' + (p.down ? ' down' : !p.alive ? ' dead' : ''); d.style.setProperty('--c', CH[p.char?.id]?.color || '#fff'); d.children[0].textContent = s ? s.name : (CH[p.char?.id]?.name || '') + ' (حاسوب)'; d.querySelector('u').style.width = Math.max(0, p.hp / p.maxHp * 100) + '%'; d.children[2].textContent = p.down ? `سقط! أنعشه (${p.downT}) · ${D} م` : !p.alive ? 'يعود حالًا' : s && !s.on ? 'انقطع — يلعب الحاسوب مكانه' : D + ' م'; });
    const last = box.lastChild; last.className = 'mate ping'; last.children[0].textContent = ''; last.children[1].style.display = 'none'; last.children[2].textContent = `${Math.round(this.c.rtt)} مللي ثانية`;
    const dn = !me.down && list.find((p) => p.down && Math.hypot(p.body.p[0] - me.body.p[0], p.body.p[1] - me.body.p[1], p.body.p[2] - me.body.p[2]) < 2.6); this.prompt = dn ? `اضغط F باستمرار لإنعاش ${R?.seats.find((q) => q.pid === dn.id)?.name || CH[dn.char?.id]?.name || 'رفيقك'}${dn.reviveP > 0 ? ' · ' + Math.round(dn.reviveP * 100) + '%' : ''}` : '';
  }
}
