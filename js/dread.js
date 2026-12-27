// مخرج الرعب: يراقب ما يفعله اللاعب ويختار اللحظة. قاعدته: هدوء طويل، ثم حدث واحد لا يتكرر قريبًا.
import {THREE,fx} from './gfx.js';
import {W,ZEND,Avatar} from './world.js';
import * as A from './audio.js';
const R=Math.random,pick=a=>a[Math.floor(R()*a.length)],pi=Math.PI;
/* الشاهدة: تظهر وتختفي، ورأسها مائل */
class Ghost{
  constructor(w){this.g=new THREE.Group();const m=w.ghostM;if(m){const G=m.geo.clone(),bend=a=>{const p=a.array;for(let i=0;i<p.length;i+=3){const y=p[i+1],k=Math.max(0,Math.min(1,(y-1.4)/.14));if(!k)continue;const t=.5*k,x=p[i],h=y-1.4;p[i]=x*Math.cos(t)-h*Math.sin(t);p[i+1]=1.4+x*Math.sin(t)+h*Math.cos(t);p[i+2]-=k*.05}};bend(G.attributes.position);for(const q of G.morphAttributes.position||[])bend(q);m.mats.forEach((q,i)=>{q.roughness=i===1?.42:.95;q.color?.setScalar(i===0?.2:.72);if(q.map){q.emissive=new THREE.Color(0xffffff);q.emissiveMap=q.map;q.emissiveIntensity=i===1?.07:.004}});this.m=new THREE.Mesh(G,m.mats);this.m.morphTargetInfluences=[0,0];this.m.castShadow=true;this.m.frustumCulled=false;this.m.scale.set(.88,1.1,.9);this.g.add(this.m)}this.g.visible=false;w.sc.add(this.g)}
  show(x,z,yaw,y=0){this.on=1;this.g.visible=true;this.g.position.set(x,y,z);this.g.rotation.y=yaw}
  walk(ph,a=1){if(!this.m)return;const s=Math.sin(ph);this.m.morphTargetInfluences[0]=Math.max(0,s)*a;this.m.morphTargetInfluences[1]=Math.max(0,-s)*a}
  hide(){this.on=0;this.g.visible=false;this.walk(0,0)}
}
export class Dread{
  constructor(G,ls){this.G=G;this.ghost=new Ghost(G.world);this.level=ls.get('dread',2);this.cd=38;this.fcd=14;this.last=[];this.ev=null;this.t=0;this.jump=70;this.wr=0;this.n=0;this.log=[]}
  set(l){this.level=l;if(!l)this.stop()}
  stop(){this.ev?.end?.();this.ev=null;this.ghost.hide();this.fake?.dispose();this.fake=null;for(const f of this.G.world.ceil||[])f.dk=0;A.duck(1)}
  look(x,z){const p=this.G.p,dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)||1;return[(-Math.sin(p.yaw)*dx-Math.cos(p.yaw)*dz)/d,d]}
  face(x,z){const p=this.G.p;return Math.atan2(-(p.x-x),-(p.z-z))}
  sting(v=1){if(this.level<2)v*=.35;A.play('stinger',{v});fx.glitch.value=Math.max(fx.glitch.value,.7*v)}
  black(s){fx.dark.value=.94;clearTimeout(this.bt);this.bt=setTimeout(()=>{if(!this.G.peak)fx.dark.value=0},s*1000)}
  // أقرب باب غرفة في حالة معينة
  door(open,max=9){const p=this.G.p,S=this.G.S;return this.G.world.rooms.filter(r=>!!S.dr?.[r.i]===open&&Math.abs(r.z-p.z)<max&&!this.G.world.barred(r,S,0)).sort((a,b)=>Math.abs(a.z-p.z)-Math.abs(b.z-p.z))[0]}
  list(){const G=this.G,p=G.p,w=G.world,S=G.S,hall=Math.abs(p.x)<W+.1,cy=Math.cos(p.yaw),dz=cy>0?-1:1,along=Math.abs(cy)>.8,gh=this.ghost,far=(a,b)=>p.z+dz*(a+R()*(b-a)),ok=z=>z>ZEND+1.5&&z<2.4,L=[];
    const add=(id,c,f)=>{if(c&&!this.last.includes(id))L.push([id,f])};
    /* تقف في آخر الممر. تختفي إن سلّطت عليها الضوء أو اقتربت */
    add('stand',hall&&along&&ok(p.z+dz*12),()=>{const z=far(10,14),x=(R()-.5)*1.6;gh.show(x,z,this.face(x,z));A.at('whisper2',x,z,p,{v:.9,fall:.05});let t=0,l=0;return dt=>{t+=dt;const [c,d]=this.look(x,z);if(c>.93&&G.p.f)l+=dt;gh.g.rotation.y=this.face(x,z);if(l>1.6||d<6.5||t>14){this.black(.35);A.play('light');gh.hide();return 1}}});
    /* خطوات خلفك تتوقف حين تلتفت */
    add('behind',hall,()=>{let n=0,t=0;return dt=>{t-=dt;const bx=p.x+Math.sin(p.yaw)*2.2,bz=p.z+Math.cos(p.yaw)*2.2;if(this.bx==null&&t<0&&n<6){t=.5;n++;A.at('step5',bx,bz,p,{v:.5+n*.12});if(n===5)[this.bx,this.bz]=[Math.max(-1.2,Math.min(1.2,bx)),bz]}if(this.bx!=null){this.w=(this.w||0)+dt;const [c,d]=this.look(this.bx,this.bz);if(c>.75&&d>1&&!gh.on){gh.show(this.bx,this.bz,this.face(this.bx,this.bz));this.sting(.9);this.gt=.38}if(gh.on&&(this.gt-=dt)<0||this.w>7||d>6&&!gh.on){if(!gh.on)A.at('gasp',this.bx,this.bz,p);gh.hide();this.bx=null;this.w=0;return 1}}}});
    /* تعبر الممر راكضة من جدار إلى جدار */
    add('cross',hall&&along&&ok(p.z+dz*9),()=>{const z=far(7,10),s=pick([-1,1]);let x=-s*2.3;A.at('run',0,z,p,{v:1.2,fall:.05});let ph=0;return dt=>{x+=s*dt*5.2;ph+=dt*17;gh.show(x,z,-s*pi/2);gh.walk(ph,1);if(s*x>2.3){gh.hide();return 1}}});
    /* المصابيح تنطفئ واحدًا بعد آخر نحوك */
    add('lamps',hall,()=>{const f=[...w.ceil].filter(q=>q.i).sort((a,b)=>Math.abs(b.cz-p.z)-Math.abs(a.cz-p.z));let i=0,t=0;A.play('riser',{v:.6});return dt=>{t-=dt;if(t<0){if(i<f.length){f[i].dk=1;A.at('breaker',0,f[i].cz,p,{v:.8});i++;t=2.6/f.length}else if(i===f.length){i++;t=2.4;A.play('breath',{v:.9})}else{for(const q of f)q.dk=0;A.play('light',{v:.5});const z=p.z+dz*4.5;if(ok(z)&&along&&R()<.6){gh.show(0,z,this.face(0,z));this.sting(.8);setTimeout(()=>gh.hide(),320)}return 1}}}});
    /* باب مفتوح ينغلق بقوة، أو باب مغلق ينفتح وحده */
    {const d=this.door(true,7);add('slam',d,()=>{G.act('door',{i:d.i,c:1});setTimeout(()=>A.at('slam',d.s*W,d.z,p,{v:1.2,fall:.05}),60);fx.glitch.value=.3;return()=>1})}
    {const d=this.door(false,8);add('open',hall&&d,()=>{d.slow=5;G.act('door',{i:d.i});A.at('creak',d.s*W,d.z,p,{v:1.2,fall:.06});return()=>1});
    /* ضربات من داخل الغرفة، ثم كف دامية على الزجاج */
      add('slaps',d&&Math.abs(p.z-d.z)<6,()=>{let n=0,t=0;return dt=>{t-=dt;if(t<0){if(n<4){n++;t=n===3?1.1:.28;A.at('slap',d.s*W,d.z,p,{v:1.3,fall:.05});w.doorHand(d,n)}else{A.at('rattle',d.s*W,d.z,p,{v:1,fall:.05});return 1}}}})}
    /* كتابة باسمك على حائط كان فارغًا */
    add('write',hall&&this.wr<4,()=>{this.wr++;const s=pick([-1,1]),z=Math.max(ZEND+3,Math.min(1,p.z-dz*(3+R()*2))),n=S.names[G.me],m=w.decal('bwrite',s*(W-.008),1.6,z,-s*pi/2,2.7,1.2,'w'+this.t,{t:pick([`${n}، لا تلتفت`,`${n} ليس منهم`,'أنا خلفكم','كنتم خمسة','هل أنت متأكد؟']),ro:.16,ord:5});A.at('scrape',s*W,z,p,{v:.45,fall:.08});return()=>1});
    /* صمت تام، ثم نفس في أذنك */
    add('silence',1,()=>{A.duck(0);let t=0;return dt=>{t+=dt;if(t>5.5&&!this.sl){this.sl=1;A.play(pick(['whisper','breath','gasp']),{pan:pick([-.95,.95]),v:1.3})}if(t>8.5){this.sl=0;A.duck(1);return 1}}});
    /* شاهد خامس يحمل اسم أحدكم */
    add('double',hall&&along&&ok(p.z+dz*11)&&w.av,()=>{const o=S.names.map((_,i)=>i).filter(i=>i!==G.me),i=o.length?pick(o):G.me,a=this.fake=new Avatar(w,S.chars?.[i]??i,S.names[i]);const x=(R()-.5)*1.4,z=far(9,12);let t=0;return dt=>{t+=dt;a.update({x,z,y:dz>0?pi:0,c:0,f:0},dt,G.gfx.cam);a.g.rotation.y=dz>0?pi:0;const [,d]=this.look(x,z);if(d<4.2||t>11){a.dispose();this.fake=null;this.black(.5);A.play('static',{v:.7});if(d<4.2)G.sub(`${S.names[i]} لم يكن هنا.`);return 1}}});
    /* أصوات بعيدة */
    for(const k of['pipe','scrape','cry','hum','creak','run','whisper2'])add('s:'+k,1,()=>{const s=pick([-1,1]);A.at(k,p.x+(R()-.5)*8,p.z+s*(6+R()*9),p,{v:.9,fall:.07});return()=>1});
    return L}
  run(id){const e=this.list().find(q=>q[0]===id);if(e)this.go(e);return!!e}
  go([id,f]){this.last.push(id);if(this.last.length>5)this.last.shift();this.log.push(id);this.bx=null;this.w=0;this.ev=f()}
  update(dt,busy){this.t+=dt;const G=this.G,S=G.S,p=G.p,mz=G.world.mz;
    /* طبقات الصوت والخوف */const c=S.cnt/5,near=mz?.near||0;A.layer('tension',mz||!this.level?0:G.peak?.55:c*.34+(this.ev?.2:0));A.layer('maze',mz?.8:0);const fr=this.level?Math.max(near,this.ev&&this.ghost.on?.5:0,c>.75?.25:0):0;fx.fear.value+=(fr-fx.fear.value)*Math.min(1,dt*2.5);
    if(near>.35){this.st=(this.st||0)-dt;if(this.st<0){this.st=2.4;A.play('static',{v:near*.55})}}
    if(!this.level||S.ph!=='play'||G.peak){if(this.ev)this.stop();this.cd=Math.max(this.cd,20);return}
    if(mz){if(this.ev)this.stop();mz.update(dt,p,G);return}
    /* وأنت تركّز داخل لغز */
    if(busy){if(this.ev&&!this.was){}this.was=1;this.fcd-=dt;if(this.fcd<0){this.fcd=17+R()*22;this.foc=(this.foc||0)+1;const s=pick([-.95,.95]),d=this.door(false,5),k=pick(['whisper','breath','slap','creak','step','whisper','knock','gasp','drop','scrape']);if(k==='step'){for(let i=0;i<5;i++)setTimeout(()=>A.play('step5',{pan:s*(1-i*.15),v:.35+i*.14}),i*520)}else if(k==='slap'){A.play('slap',{pan:s,v:1});setTimeout(()=>A.play('slap',{pan:s,v:1.2}),260)}else A.play(k,{pan:s,v:k==='creak'?.8:1.1});if(R()<.45){document.body.classList.add('flick');setTimeout(()=>document.body.classList.remove('flick'),900)}}
      if(this.ev&&!this.fake&&!this.ghost.on&&this.ev(dt))this.ev=null;return}
    if(this.was){this.was=0;this.fcd=Math.max(this.fcd,9);if(this.level>1&&this.foc>=2&&this.t>this.jump&&!this.ev&&R()<.45){this.jump=this.t+170;this.foc=0;const s=pick([-.55,.55]),a=p.yaw+s,x=p.x-Math.sin(a)*1.5,z=p.z-Math.cos(a)*1.5,[X,Z]=G.world.hit(x,z,.2);if(Math.hypot(X-x,Z-z)<.05){this.ghost.show(X,Z,this.face(X,Z));this.sting(1);setTimeout(()=>{this.ghost.hide();this.black(.3)},300);this.cd=45;this.log.push('close');return}}}
    if(this.ev){if(this.ev(dt)){this.ev=null;this.cd=(this.level>1?26:48)+R()*30-c*12}return}
    this.cd-=dt*(p.f?1:1.5);if(this.cd<0){const L=this.list(),v=L.filter(q=>q[0][1]!==':');const e=pick(R()<.68&&v.length?v:L);if(e)this.go(e);else this.cd=5}}
}
