// لعب جماعي بلا حسابات: Supabase Realtime يعرّف اللاعبين ببعضهم، ثم يتصلون مباشرة (WebRTC).
// من تعذر عليه الاتصال المباشر تصله الرسائل عبر الخادم بمعدل أقل. المفتاح أدناه عام بطبيعته، ولا توجد بيانات محفوظة.
const URL_='wss://lkqfjgpyvqvxrczvfhkw.supabase.co/realtime/v1/websocket',KEY='sb_publishable_pcpwCocygi2zx2GqzB-P_Q_kEcJkWdE';
const Q=new URLSearchParams(location.search),LOCAL=/^(localhost|127\.0\.0\.1)$/.test(location.hostname),RT=LOCAL&&/^ws:\/\/(localhost|127\.0\.0\.1):\d+$/.test(Q.get('rt')||'')?Q.get('rt'):URL_,RELAY=LOCAL&&Q.has('relay');
const ICE=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}],MAX=6,now=()=>performance.now(),okId=c=>typeof c==='string'&&/^[a-z0-9]{3,12}$/.test(c);
export class P2P{
  constructor(cid){this.cid=cid;this.me={cid};this.P=new Map();this.d1={};this.d2={};this.ref=0;this.live=1;this.full=0}
  /* ---- الخادم ---- */
  join(room){this.topic='realtime:tfr-'+room;return new Promise(r=>{let done=0;const f=v=>{if(!done){done=1;clearTimeout(t);r(v)}},t=setTimeout(()=>f(false),12000);this.ready=()=>f(true);this.fail=()=>f(false);this.open()}).then(v=>{if(!v){this.leave();return false}this.iv=setInterval(()=>this.tick(),33);this.kv=setInterval(()=>this.alive(),1000);this.sig({t:'hi'});return true})}
  open(){const w=this.ws=new WebSocket(`${RT}?apikey=${KEY}&vsn=1.0.0`);
    w.onopen=()=>{this.tx('phx_join',{config:{broadcast:{self:false,ack:false},presence:{enabled:false},private:false}});this.jr=String(this.ref)};
    w.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}if(m.topic!==this.topic)return;if(m.event==='phx_reply'&&m.ref===this.jr){if(m.payload?.status==='ok'){this.up=1;this.tries=0;this.ready();if(this.again)this.sig({t:'hi'});this.again=1}else this.fail()}else if(m.event==='broadcast'&&m.payload?.event==='m')this.heard(m.payload.payload)};
    w.onclose=()=>{this.up=0;if(this.ws!==w||!this.live)return;if(!this.again)return this.fail();setTimeout(()=>this.live&&this.open(),Math.min(15000,1000*2**(this.tries=(this.tries||0)+1)))};w.onerror=()=>{}}
  tx(event,payload,topic=this.topic){if(this.ws?.readyState===1)this.ws.send(JSON.stringify({topic,event,payload,ref:String(++this.ref)}))}
  sig(o){if(this.up||o.t==='hi')this.tx('broadcast',{type:'broadcast',event:'m',payload:{...o,from:this.cid}})}
  /* ---- الرسائل ---- */
  peer(c){let p=this.P.get(c);if(!p){if(this.P.size>=MAX)return null;p={c,s:{},t:now(),n:0,at:0};this.P.set(c,p)}return p}
  heard(m){if(!m||typeof m!=='object'||!okId(m.from)||m.from===this.cid||m.to&&m.to!==this.cid)return;
    if(m.t==='bye')return this.gone(m.from);const p=this.peer(m.from);if(!p)return;p.t=now();
    if(m.t==='hi'){this.full=1;if(!m.to)this.sig({t:'hi',to:m.from});if(!p.ok&&!RELAY&&this.cid<m.from&&(!p.pc||!m.to))this.call(p)}
    else if(m.t==='o'||m.t==='a')this.answer(p,m);
    else if(m.t==='s'&&!p.ok)this.merge(p,m.s)}
  merge(p,s){if(!s||typeof s!=='object'||Array.isArray(s))return;p.t=now();const o={...p.s};for(const k in s)if(/^[A-Za-z]{1,8}$/.test(k)){if(s[k]===null)delete o[k];else o[k]=s[k]}o.cid=p.c;p.s=o}
  /* ---- الاتصال المباشر ---- */
  pc(p){this.shut(p);const c=p.pc=new RTCPeerConnection({iceServers:ICE});p.at=now();p.n++;c.onconnectionstatechange=()=>{if(p.pc===c&&/failed|closed/.test(c.connectionState))this.shut(p)};return c}
  chan(p,d){p.dc=d;d.onopen=()=>{if(p.dc!==d)return;p.ok=1;p.n=0;this.put(p,this.me)};d.onmessage=e=>{if(typeof e.data!=='string'||e.data.length>2e5)return;let m;try{m=JSON.parse(e.data)}catch{return}if(m.bye)this.gone(p.c);else this.merge(p,m)};d.onclose=()=>{if(p.dc===d)this.shut(p)}}
  put(p,o){try{if(p.dc.bufferedAmount<5e5){p.dc.send(JSON.stringify(o));return 1}}catch{}return 0}
  shut(p){p.ok=0;const c=p.pc;p.pc=p.dc=null;try{c?.close()}catch{}}
  async sdp(p,c,t){await new Promise(r=>{if(c.iceGatheringState==='complete')return r();c.onicegatheringstatechange=()=>c.iceGatheringState==='complete'&&r();setTimeout(r,1800)});if(p.pc===c&&c.localDescription)this.sig({t,to:p.c,d:c.localDescription.sdp})}
  async call(p){try{const c=this.pc(p);this.chan(p,c.createDataChannel('g'));await c.setLocalDescription(await c.createOffer());await this.sdp(p,c,'o')}catch{this.shut(p)}}
  async answer(p,m){if(RELAY||typeof m.d!=='string'||m.d.length>2e4)return;try{if(m.t==='o'){if(this.cid<p.c)return;const c=this.pc(p);c.ondatachannel=e=>this.chan(p,e.channel);await c.setRemoteDescription({type:'offer',sdp:m.d});await c.setLocalDescription(await c.createAnswer());await this.sdp(p,c,'a')}else if(p.pc?.signalingState==='have-local-offer')await p.pc.setRemoteDescription({type:'answer',sdp:m.d})}catch{this.shut(p)}}
  /* ---- النبض ---- */
  set(o){for(const k in o){const v=o[k];if(v===null)delete this.me[k];else this.me[k]=v;this.d1[k]=this.d2[k]=v}}
  tick(){const t=now(),L=[...this.P.values()];if(Object.keys(this.d1).length){const o=this.d1;this.d1={};for(const p of L)if(p.ok&&!this.put(p,o))p.miss=1;else if(p.ok&&p.miss){p.miss=0;this.put(p,this.me)}}
    const n=L.filter(p=>!p.ok).length;if(!n){this.d2={};this.full=1;return}
    if(t-(this.rt||0)<150+100*L.length)return;const all=this.full||t-(this.ft||0)>3000,o=all?this.me:this.d2;if(all){this.ft=t;this.full=0}if(Object.keys(o).length){this.rt=t;this.d2={};this.sig({t:'s',s:o})}}
  alive(){const t=now();if(t-(this.hb||0)>25000){this.hb=t;this.tx('heartbeat',{},'phoenix')}this.set({k:Math.round(t)});
    for(const p of[...this.P.values()]){if(t-p.t>12000)this.gone(p.c);else if(!p.ok&&!RELAY&&this.cid<p.c&&p.n<4&&t-p.at>9000)this.call(p)}
    if(document.hidden)this.tick()}
  gone(c){const p=this.P.get(c);if(p){this.shut(p);this.P.delete(c)}}
  peers(){return[...this.P.values()].filter(p=>p.s.cid).map(p=>p.s)}
  direct(){return[...this.P.values()].map(p=>!!p.ok)}
  leave(){if(!this.live)return;this.live=0;clearInterval(this.iv);clearInterval(this.kv);for(const p of this.P.values())if(p.ok)this.put(p,{bye:1});this.sig({t:'bye'});const w=this.ws;this.ws=null;setTimeout(()=>{for(const p of this.P.values())this.shut(p);this.P.clear();try{w?.close()}catch{}},60)}
}
