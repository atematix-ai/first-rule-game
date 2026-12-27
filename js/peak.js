// ذرى الحركة: خمس مطاردات بلا وحوش. الخطر هو المكان نفسه.
import {THREE,fx} from './gfx.js';
import {W,ZEND} from './world.js';
import {Rng} from './kit.js';
import * as A from './audio.js';
const GOAL=ZEND+2.4;
export class Peak{
  constructor(G,k,seed){this.G=G;this.k=k;this.t=0;this.r=new Rng(seed+':peak:'+k);this.g=new THREE.Group();G.world.root.add(this.g);this.st=0;this.hits=0;this.sol=[];this.done=0;this.goal='';
    const M=G.world.M,box=(m,x,y,z,w,h,d)=>{const q=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);q.position.set(x,y,z);q.castShadow=q.receiveShadow=true;this.g.add(q);return q};
    if(k===1){this.front=6;for(const [z,s] of[[-6,1],[-13.5,-1],[-22,1],[-28.5,-1],[-37,1]]){box(M.steel,s*.65,1,z,2.2,2,.25);this.sol.push(G.world.addSolid(s*.65,z,2.2,.25))}}
    if(k===2){const Z=this.r.shuf([-6.5,-15.5,-23,-31.5]);this.br=Z.map((z,i)=>{const s=this.r.pick([-1,1]);box(M.steel,s*(W-.12),1.4,z,.2,.7,.5);const l=box(M.lampR,s*(W-.25),1.62,z,.06,.12,.12),lb=G.world.label(String(i+1),.3,.3,{bg:'#c9b13a',fg:'#111'});lb.position.set(s*(W-.23),1.3,z);lb.rotation.y=-s*Math.PI/2;this.g.add(lb);const it={t:'breaker',i,x:s*(W-.2),y:1.4,z,r:1.7,label:'قاطع '+(i+1)};G.world.inter.push(it);return{l,it}});this.nx=0}
    if(k===3){this.sh=[-5,-11,-15.8,-21.5,-27.5,-33,-38].map((z,i)=>{const p=[-1,1].map(s=>box(i%2?M.steel:M.wood,s*2.6,1.2,z,1.9,2.4,.7));const S=[-1,1].map(s=>G.world.addSolid(s*2.6,z,1.9,.7));this.sol.push(...S);return{z,p,S,sp:.62+this.r.f()*.4,ph:this.r.f()*6}})}
    if(k===4){this.mvp=1;this.nxT=3.5;this.gr=0}
    if(k===5){const Z=[-4,-13,-21.5,-29,-38],o=this.r.shuf([0,1,2,3,4]);this.pt=Z.map((z,i)=>{const s=i%2?1:-1;box(M.steel,s*1.4,.55,z,.35,1.1,.35);const l=box(M.lampY.clone(),s*1.4,1.18,z,.2,.14,.2);G.world.inter.push({t:'post',i,x:s*1.4,y:1.1,z,r:1.7,label:'محطة '+(i+1)});return{l,dead:14+Z.length*2+o.indexOf(i)*11,ok:0}})}
    G.tp(0,1.6,0);A.play('peak');fx.red.value=1}
  use(it){if(it.t==='breaker'){if(it.i===this.nx){this.nx++;this.br[it.i].l.material=this.G.world.M.lampG;A.play('solved')}else{A.play('wrong');this.nx=0;this.br.forEach(b=>b.l.material=this.G.world.M.lampR);this.G.toast('الترتيب: 1 ثم 2 ثم 3 ثم 4')}}
    if(it.t==='post'){const p=this.pt[it.i];if(!p.ok&&this.t<p.dead){p.ok=1;p.l.material.emissive.set(0x48ff9a);A.play('solved')}}}
  strike(max){this.hits++;A.play('light');fx.glitch.value=1;this.G.toast(`${max-this.hits} محاولات باقية`);if(this.hits>=max)this.end(false)}
  end(ok){if(this.done)return;this.done=1;this.ok=ok;this.G.act('peak',{ok});this.G.toast(ok?'نجوت. انتظر الباقين.':'أمسكك المكان. انتظر الباقين.');if(!ok){fx.dark.value=.7}}
  update(dt,p){this.t+=dt;if(this.done){this.goal=this.ok?'نجوت. انتظر الباقين.':'لم تنجُ. انتظر الباقين.';return}const at=p.z<GOAL,w=this.G.world;
    if(this.k===1){this.goal='اركض إلى نهاية الممر قبل الظلام';if(this.t>4)this.front-=dt*(2.55+this.t*.028);for(const f of w.ceil)if(f.on&&f.cz>this.front){f.on=0;A.play('breaker',{pan:0})}if(p.z>this.front)return this.end(false);if(at)this.end(true)}
    if(this.k===2){const left=Math.max(0,95-this.t);this.goal=this.nx<4?`شغّل القاطع ${this.nx+1} · ${Math.ceil(left)} ث`:`إلى المصعد في آخر الممر · ${Math.ceil(left)} ث`;if(this.nx===4&&at)return this.end(true);if(left<=0)this.end(false);if(((this.t*2)|0)!==this.lb&&left<20){this.lb=(this.t*2)|0;A.play('heartbeat')}}
    if(this.k===3){this.goal='راقب الرفوف واعبر حين تنفتح';for(const s of this.sh){const c=Math.sin(this.t*s.sp+s.ph),g=Math.max(.12,Math.min(1,.55+c*.9))*W;s.p[0].position.x=-g-.95;s.p[1].position.x=g+.95;s.S.forEach((q,i)=>{const x=(i?1:-1)*(g+.95);q.x0=x-.95;q.x1=x+.95});if(g<.25&&!s.was){s.was=1;A.play('shelf',{v:Math.max(.1,1-Math.abs(p.z-s.z)/12)})}if(g>.5)s.was=0;if(g<.42&&Math.abs(p.z-s.z)<.5&&!(this.inv>this.t)){this.inv=this.t+1.5;this.G.tp(0,s.z+1.6,p.yaw);this.strike(3);return}}if(at)this.end(true);if(this.t>108)this.end(false)}
    if(this.k===4){if(this.t>this.nxT){this.mvp^=1;this.nxT=this.t+(this.mvp?2.2+this.r.f()*2.6:1.6+this.r.f()*1.5);this.gr=0;for(const f of w.ceil)f.c.set(this.mvp?0xd3e6f2:0xff3a26)}this.goal=this.mvp?'الخطوات تتحرك. تحرّك معها.':'سكتت الخطوات. قف!';if(this.mvp){this.ls=(this.ls||0)-dt;if(this.ls<=0){this.ls=.46;A.play('step5',{pan:Math.sin(this.t)*.7})}}else if(p.sp>.5){this.gr+=dt;if(this.gr>.45){this.gr=-2;this.strike(3)}}if(at)this.end(true);if(this.t>118)this.end(false)}
    if(this.k===5){let L=0,nd=1e9;this.pt.forEach((q,i)=>{if(!q.ok){L++;nd=Math.min(nd,q.dead);const r=q.dead-this.t;q.l.material.emissiveIntensity=r<8?(Math.sin(this.t*(r<4?22:10))>0?6:.4):3;if(r<0)this.lost=1}});this.goal=`المس المحطات قبل أن تظلم. باقي ${L} · الأقرب ${Math.max(0,Math.ceil(nd-this.t))} ث`;if(this.lost)return this.end(false);if(!L)this.end(true)}}
  dispose(){const w=this.G.world;w.root.remove(this.g);w.solid=w.solid.filter(s=>!this.sol.includes(s));w.inter=w.inter.filter(i=>i.t!=='breaker'&&i.t!=='post');for(const f of w.ceil){f.on=1;f.c.set(0xd3e6f2)}fx.red.value=0;fx.dark.value=0}
}
