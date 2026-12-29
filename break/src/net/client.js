// The connection to a co-op server: lobby messages, the match stream, latency, and coming back after a drop.
// Works in the browser and in Node (tests). Nothing here touches the page.
import { VERSION, GRACE } from './protocol.js';
import { Replica } from './replica.js';

export class NetClient {
  constructor(data, o = {}) { this.D = data; this.o = o; this.room = null; this.rep = null; this.on = {}; this.rtt = 0; this.bytes = 0; this.state = 'off'; this.store = o.store || { get: () => null, set: () => { } }; }
  emit(k, v) { this.on[k]?.(v); }
  connect(url, name) {
    this.url = url; this.name = name; this.closed = false; clearTimeout(this.retryT);
    return new Promise((ok, bad) => {
      let ws; try { ws = new WebSocket(url); } catch (e) { bad(e); return; }
      this.ws = ws; this.state = 'connecting'; const T = setTimeout(() => { try { ws.close(); } catch { } bad(new Error('timeout')); }, 8000);
      ws.onopen = () => this.send({ t: 'hello', v: VERSION, name, profile: this.store.get('profile') });
      ws.onmessage = (e) => { this.bytes += e.data.length; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'hi') { clearTimeout(T); this.state = 'on'; this.pinger(); ok(m); } this.recv(m, bad); };
      ws.onclose = () => { clearTimeout(T); clearInterval(this.pingT); if (this.ws !== ws) return; const was = this.state; this.state = 'off'; bad(new Error('closed')); if (!this.closed && was === 'on') this.dropped(); };
      ws.onerror = () => { };
    });
  }
  pinger() { clearInterval(this.pingT); this.pingT = setInterval(() => this.send({ t: 'ping', c: Math.round(performance.now()) }), 1000); }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  recv(m, bad) {
    switch (m.t) {
      case 'hi': this.store.set('profile', m.auth); this.profile = m.profile; break;
      case 'profile': this.profile = m.profile; this.emit('profile', m.profile); break;
      case 'token': this.token = m.token; this.pid = m.pid; this.store.set('seat', { url: this.url, code: m.code, token: m.token, at: Date.now() }); break;
      case 'room': this.room = m.room; this.emit('room', m.room); break;
      case 'start': if (this.rep && this.S?.match === m.s.match) { this.S = m.s; this.rep.reset(); this.loaded(); this.emit('resumed'); break; } this.rep = null; this.S = m.s; this.emit('start', m.s); break;
      case 's': if (this.rep) { this.rep.onSnap(m); } break;
      case 'end': this.emit('end', m); break;
      case 'lobby': this.rep = null; this.emit('lobby'); break;
      case 'pong': this.rtt = this.rtt ? this.rtt * 0.8 + (performance.now() - m.c) * 0.2 : performance.now() - m.c; break;
      case 'err': if (m.fatal) { this.closed = true; bad?.(Object.assign(new Error(m.code), { code: m.code })); } this.emit('err', m); break;
      case 'gone': this.leaveLocal(); this.emit('gone', m); break;
    }
  }
  // build the local copy of the match (heavy), then tell the server this player is ready
  makeReplica() { this.rep = new Replica(this.D, this.S); this.k = 0; return this.rep; }
  loaded() { this.send({ t: 'loaded' }); }
  // one local tick: predict, send inputs every second tick, hand back the events to show
  tick(inp, dt) { const ev = this.rep.tick(inp, dt); if (++this.k % 2 === 0) { const m = this.rep.takeInputs(); if (m) this.send(m); } return ev; }
  // ---- a lost connection: try again with the seat token until the server's grace time is over
  dropped() {
    const seat = this.store.get('seat'); if (!seat || !this.room) { this.emit('lost'); return; }
    this.emit('retrying'); const t0 = Date.now(); let wait = 500;
    const go = async () => {
      if (this.closed) return;
      if (Date.now() - t0 > GRACE * 1000) { this.leaveLocal(); this.emit('lost'); return; }
      try { await this.connect(this.url, this.name); this.send({ t: 'rejoin', code: seat.code, token: seat.token }); this.emit('back'); }
      catch { wait = Math.min(5000, wait * 1.7); this.retryT = setTimeout(go, wait); }
    };
    this.retryT = setTimeout(go, wait);
  }
  leaveLocal() { this.room = null; this.rep = null; this.token = null; this.store.set('seat', null); }
  leave() { this.send({ t: 'leave' }); this.leaveLocal(); }
  close() { this.closed = true; clearTimeout(this.retryT); clearInterval(this.pingT); try { this.ws?.close(); } catch { } this.state = 'off'; }
}
