// HUD (DOM overlay, Arabic, RTL). Reads sim state; reacts to sim events. No reading required to
// play: everything important is also shown as shape/colour (rule ring, damage arcs, cooldown fill).
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const KEYS = { burn: 'Q', silence: 'E', float: 'Z', mirror: 'X' };

export class Hud {
  constructor(root, sim, pid, data) {
    this.sim = sim; this.pid = pid; this.D = data; this.root = root;
    root.innerHTML = `
      <div class="hud" id="hud">
        <div class="xh" id="xh"><i></i><i></i><i></i><i></i><b class="hm" id="hm"></b>
          <svg class="rule" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" id="rulec"/></svg></div>
        <div class="dmg" id="dmg"></div>
        <div class="top"><div class="wave" id="wave"></div><div class="obj" id="obj"></div></div>
        <div class="msg" id="msg"></div>
        <div class="warn" id="warn">اتحرّك!</div>
        <div class="feed" id="feed"></div>
        <div class="hp"><div class="hpbar"><div id="hpf"></div><div id="hpg"></div></div><span id="hpt">100</span></div>
        <div class="ammo"><span class="wname" id="wname"></span><span class="mag" id="mag"></span><span class="res" id="res"></span></div>
        <div class="powers" id="powers"></div>
        <div class="shards"><span id="shards">0</span> <i>◆</i></div>
        <div class="down" id="downmsg"></div>
        <div class="fade" id="fade"></div>
      </div>`;
    this.e = { xh: $('#xh'), hm: $('#hm'), dmg: $('#dmg'), wave: $('#wave'), obj: $('#obj'), msg: $('#msg'), warn: $('#warn'), hpf: $('#hpf'), hpg: $('#hpg'), hpt: $('#hpt'), wname: $('#wname'), mag: $('#mag'), res: $('#res'), powers: $('#powers'), rulec: $('#rulec'), shards: $('#shards'), feed: $('#feed'), down: $('#downmsg'), fade: $('#fade') };
    this.pw = {};
    for (const p of data.powers.list) {
      const d = el('div', 'pw locked', `<div class="ic" style="--c:${p.color}">${iconFor(p.id)}</div><div class="cd"></div><kbd>${KEYS[p.id]}</kbd>`);
      d.title = p.name; this.e.powers.appendChild(d); this.pw[p.id] = d;
    }
    this.hmT = 0; this.msgT = 0; this.ghost = 1; this.streak = 0; this.streakT = 0; this.lastHp = 100;
  }
  show(on) { $('#hud').style.display = on ? '' : 'none'; }
  message(html, t = 2.2, cls = '') { const m = this.e.msg; m.innerHTML = html; m.className = 'msg on ' + cls; this.msgT = t; }
  onEvent(ev) {
    const me = ev.who === this.pid || ev.by === this.pid;
    switch (ev.t) {
      case 'hit': if (ev.who === this.pid && ev.how !== 'burn') { this.hmT = 0.12; this.e.hm.className = 'hm on' + (ev.kill ? ' kill' : '') + (ev.head ? ' head' : ''); } break;
      case 'kill': if (ev.by === this.pid) { this.hmT = 0.25; this.e.hm.className = 'hm on kill'; this.streak++; this.streakT = 2.5; if (this.streak >= 3) this.feed(`تكسير ×${this.streak}`); } break;
      case 'pdmg': if (ev.who === this.pid) this.damageArc(ev.from); break;
      case 'wave': this.e.wave.textContent = `الموجة ${ev.n}`; this.message(`<b>الموجة ${ev.n}</b>`, 1.6, 'big'); break;
      case 'waveclear': this.message('الموجة خلصت — خد نفسك', 2); break;
      case 'reward': { const W = this.sim.W[ev.what], P = this.D.powers.list.find((p) => p.id === ev.what); const name = W?.name || P?.name || ({ dash3: 'اندفاعة تالتة', djump: 'نطة في الهوا' })[ev.what] || ev.what; this.message(`<small>${P ? 'قاعدة مسروقة' : 'مكافأة'}</small><b>${name}</b>${P ? `<small>اضغط ${KEYS[P.id]}: ${P.feel || ''}</small>` : W ? `<small>${W.feel || ''}</small>` : ''}`, 4.5, 'reward'); break; }
      case 'combo': if (me) { const c = this.sim.combo(ev.id); this.feed(`<b>${c?.name || ev.id}</b>`, 'combo'); } break;
      case 'rulewarn': if (ev.who === this.pid) this.warnT = 1.5; break;
      case 'pdown': if (ev.who === this.pid) this.e.down.textContent = 'وقعت — صاحبك يقدر يقوّمك'; break;
      case 'revive': if (ev.who === this.pid) this.e.down.textContent = ''; break;
      case 'pdeath': if (ev.who === this.pid) { this.e.fade.className = 'fade on'; this.message('<b>اتكسرت</b><small>راجع حالًا…</small>', 2.4, 'big dead'); } break;
      case 'prespawn': if (ev.who === this.pid) { this.e.fade.className = 'fade'; this.e.down.textContent = ''; } break;
      case 'nopower': if (ev.who === this.pid) this.feed('لسه مسرقتش القاعدة دي'); break;
      case 'checkpoint': this.feed('نقطة رجوع'); break;
    }
  }
  feed(html, cls = '') { const d = el('div', 'f ' + cls, html); this.e.feed.prepend(d); setTimeout(() => d.classList.add('out'), 1800); setTimeout(() => d.remove(), 2400); while (this.e.feed.children.length > 4) this.e.feed.lastChild.remove(); }
  damageArc(from) {
    const P = this.sim.player(this.pid); if (!P || !from) return;
    const a = Math.atan2(from[0] - P.body.p[0], from[2] - P.body.p[2]) - Math.atan2(-Math.sin(P.body.yaw), -Math.cos(P.body.yaw));
    const d = el('div', 'arc'); d.style.transform = `rotate(${-a}rad)`; this.e.dmg.appendChild(d); setTimeout(() => d.remove(), 900);
  }
  update(dt) {
    const P = this.sim.player(this.pid); if (!P) return;
    const A = P.arsenal, W = this.sim.W[A.cur], S = A.st[A.cur];
    // crosshair spread
    const b = P.body, moving = Math.hypot(b.v[0], b.v[2]) / 8.6;
    const spread = W.spread + (W.spreadMove || 0) * moving + (b.onGround ? 0 : W.spreadAir || 0);
    const gap = 6 + spread * 7 + Math.abs(P.rec[0]) * 200;
    this.e.xh.style.setProperty('--g', gap.toFixed(1) + 'px');
    this.hmT -= dt; if (this.hmT <= 0) this.e.hm.className = 'hm';
    // hp
    const hp = Math.max(0, P.hp) / P.maxHp; this.ghost += (hp - this.ghost) * Math.min(1, dt * (hp < this.ghost ? 2 : 10));
    this.e.hpf.style.width = (hp * 100).toFixed(1) + '%'; this.e.hpg.style.width = (this.ghost * 100).toFixed(1) + '%';
    this.e.hpt.textContent = Math.ceil(Math.max(0, P.hp)); this.e.hpf.className = hp < 0.3 ? 'low' : '';
    // ammo
    this.e.wname.textContent = W.name; this.e.mag.textContent = A.reloading ? '…' : Math.floor(S.mag); this.e.res.textContent = S.reserve === Infinity ? '∞' : S.reserve;
    this.e.mag.className = 'mag' + (S.mag <= Math.ceil(W.mag * 0.25) ? ' low' : '');
    // powers
    for (const [id, d] of Object.entries(this.pw)) {
      const st = P.pw[id], def = this.D.powers.list.find((p) => p.id === id);
      d.className = 'pw' + (st.owned ? '' : ' locked') + (st.owned && st.cd <= 0 ? ' ready' : '');
      d.querySelector('.cd').style.height = st.owned ? (st.cd / def.cooldown * 100).toFixed(0) + '%' : '0%';
    }
    // rule heat ring around the crosshair + edge warning
    const heat = Math.min(1, P.heat || 0);
    this.e.rulec.style.strokeDashoffset = (251 * (1 - heat)).toFixed(1); this.e.rulec.style.opacity = heat > 0.05 ? 1 : 0;
    this.warnT = (this.warnT || 0) - dt; this.e.warn.className = 'warn' + (heat > 0.35 || this.warnT > 0 ? ' on' : '') + (heat >= 1 ? ' burn' : '');
    // wave objective
    const D = this.sim.director;
    if (D) { const alive = this.sim.enemies.filter((e) => e.alive).length; this.e.obj.textContent = D.state === 'fight' ? `${alive + D.queue.length} نسخة فاضلة` : `الموجة الجاية بعد ${Math.ceil(D.t)}`; }
    this.e.shards.textContent = P.shards;
    this.msgT -= dt; if (this.msgT <= 0 && this.e.msg.classList.contains('on')) this.e.msg.classList.remove('on');
    this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;
    if (P.down) this.e.down.textContent = `وقعت — ${Math.ceil(P.downT)} ثانية` + (P.reviveP > 0 ? ` · ${Math.round(P.reviveP * 100)}%` : '');
  }
}
function iconFor(id) {
  return { burn: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4 1-6 1-9z"/></svg>',
    silence: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6" stroke-width="2" stroke="currentColor" fill="none"/></svg>',
    float: '<svg viewBox="0 0 24 24"><path d="M12 3l6 6h-4v6h-4V9H6zM5 19h14v2H5z"/></svg>',
    mirror: '<svg viewBox="0 0 24 24"><path d="M12 2l8 4v6c0 5-4 9-8 10-4-1-8-5-8-10V6z"/></svg>' }[id];
}
