// الشبكة: داخل claude.ai غرفة الصفحة نفسها، وخارجه اتصال مباشر بين اللاعبين (p2p.js)، وقناة محلية بين التبويبات للتجربة.
import {P2P} from './p2p.js';
export const cid=(()=>{try{let c=sessionStorage.getItem('tfr-cid');if(!c)sessionStorage.setItem('tfr-cid',c=Math.random().toString(36).slice(2,9));return c}catch{return Math.random().toString(36).slice(2,9)}})();
export class Net{
  constructor(){this.me={};this.kind='solo'}
  static async room(){try{return await Promise.race([window.claude?.use?.('room')??null,new Promise(r=>setTimeout(()=>r(null),9000))])}catch{return null}}
  async join(code){const name='g-'+code.toLowerCase();
    if(new URLSearchParams(location.search).has('bc')){this.kind='bc';this.peersM=new Map();this.bc=new BroadcastChannel(name);this.bc.onmessage=e=>{const m=e.data;if(m.bye)this.peersM.delete(m.cid);else this.peersM.set(m.cid,{...m,_t:performance.now()})};addEventListener('pagehide',()=>this.bc.postMessage({cid,bye:1}));return true}
    // داخل claude.ai تمنع الصفحة أي اتصال خارجي، فلا بديل عن غرفتها
    if(!window.claude?.use){this.pp?.leave();const q=new P2P(cid);if(await q.join(name)){this.pp=q;this.kind='p2p';addEventListener('pagehide',()=>q.leave());return true}this.why='تعذر الاتصال بخادم الغرف. تأكد من الإنترنت ثم حاول مرة أخرى. اللعب الفردي يعمل دائمًا.';return false}
    const lobby=await Net.room();if(!lobby)return false;
    try{this.rm=await lobby.join(name);this.kind='room';this.rm.onConnection(c=>this.up=c);return true}catch(e){this.err=e?.code;return false}}
  set(o){Object.assign(this.me,o,{cid});if(this.kind==='p2p')this.pp.set(o);else if(this.kind==='room')this.rm.presence(o.cid?o:{...o,cid}).catch(()=>{});else if(this.kind==='bc'){const t=performance.now();if(t-(this.lt||0)>45||o.a||o.S){this.lt=t;this.bc.postMessage(this.me)}}}
  peers(){if(this.kind==='p2p')return this.pp.peers();
    if(this.kind==='room')return this.rm.peers().filter(p=>!p.sameTab&&p.kind==='viewer'&&p.presence.cid&&p.presence.cid!==cid).map(p=>p.presence);
    if(this.kind==='bc'){const t=performance.now();return[...this.peersM.values()].filter(p=>t-p._t<4000)}return[]}
  leave(){this.rm?.leave?.();this.pp?.leave();this.bc?.postMessage({cid,bye:1});this.bc?.close();this.kind='solo'}
}
