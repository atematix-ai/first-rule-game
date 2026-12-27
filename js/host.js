// منطق اللعبة كله. يعمل عند المضيف فقط، ولا يلمس الرسم، حتى يمكن اختباره وحده.
import {Rng,PUZZLES,SOLO,range,pad} from './kit.js';
export const CH=[null,{t:'الوصول',en:'ARRIVAL'},{t:'الكرسي الفارغ',en:'THE EMPTY CHAIR'},{t:'السجل الخاطئ',en:'THE WRONG RECORD'},{t:'إعادة البناء',en:'RECONSTRUCTION'},{t:'القاعدة الأولى',en:'THE FIRST RULE'}];
export const PEAKS=[null,{t:'الإطفاء',d:'الأضواء تنطفئ خلفك واحدًا بعد الآخر. اركض إلى نهاية الممر.',s:70},{t:'المصعد',d:'المصعد يعدّ خمسة ولن ينتظر. شغّل القواطع الأربعة ثم اركبه.',s:95},{t:'الرفوف',d:'الرفوف تنغلق على الممر. راقب إيقاعها واعبر.',s:110},{t:'الخطوة الخامسة',d:'هناك خطوات لا تخص أحدًا منكم. تحرّك حين تتحرك، وقف حين تقف.',s:120},{t:'العد الأخير',d:'خمس محطات ستنطفئ واحدة بعد الأخرى. المس كل محطة قبل أن تظلم.',s:85}];
export const ORDERS=[{k:'dark',d:'أطفئ كشافك عشر ثوانٍ. لا تقل لأحد لماذا.'},{k:'still',d:'قف ساكنًا خمس عشرة ثانية، مهما ناداك أحد.'},{k:'low',d:'اجلس على الأرض عشر ثوانٍ في مكان يراك فيه زملاؤك.'}];
// أحداث الجلسة: تُستخدم في السجل وفي طقس التحقق
export const EVT={solve:a=>`حُلّ لغز "${PUZZLES[a]?.title||a}"`,gap:a=>`سُجلت فجوة في "${PUZZLES[a]?.title||a}"`,take:(a,n)=>`اختفى ${n[a]||'أحدكم'}`,back:(a,n)=>`عاد ${n[a]||'أحدكم'} من الجناح الهادئ`,light:(a,n)=>`انطفأ ضوء على شارة ${n[a]||'أحدكم'}`,cnt:a=>`بلغ العدّاد ${a}`,hint:a=>`طُلبت مساعدة في "${PUZZLES[a]?.title||a}"`,peak:a=>`نجوتم من "${PEAKS[a]?.t}"`,ch:a=>`بدأ الفصل ${a}`};
const FAKE=['وجد أحدكم مفتاحًا أزرق في المطبخ','رن الهاتف خمس مرات متتالية','فُتح الباب الأحمر وأُغلق وحده','سُمع بكاء من خلف المرآة في الردهة','احترق مصباح العارض مرتين','وقف أحدكم على السلم الخلفي','قرأ GUIDE أسماءكم بالعكس','سقطت حقيبة من سير الأشعة'];
export const FRAG_CODE=(seed,ch)=>{const r=new Rng(seed+':code:'+ch);return range(1,4).map(()=>r.i(0,9)).join('')};
export function planChapter(seed,ch){const r=new Rng(seed+':plan:'+ch),A=Object.values(PUZZLES).filter(p=>p.ch===ch),an=A.filter(p=>p.kind==='anchor'),first=an.find(p=>!p.last),last=an.find(p=>p.last);const v=r.sample(A.filter(p=>p.kind==='var').map(p=>p.id),3);return[first.id,...v,last.id]}
export function genPuzzle(S,id,n,alt=0){const g=PUZZLES[id].gen(new Rng(`${S.seed}:${id}:${alt}`),{n,facts:S.facts,codes:S.codes});if(g.wall){g.wall=g.wall.map(q=>typeof q==='string'?q.replace(/<[^>]+>/g,''):q);g.hints=[g.hints[0]+' وجزء من الحل على حائط الغرفة، ولا يظهر إلا بالكشاف.',...g.hints.slice(1)]}return g}
export function fragLock(S,ch){const r=new Rng(S.seed+':frag:'+ch),ids=S.order,T=ids.map(i=>PUZZLES[i].frag),m=t=>+t[0].slice(0,2)*60+ +t[0].slice(3),cut=21*60+42;
  const items=ids.map((id,i)=>{const d=m(T[i])-cut,rel=r.chance(.5)&&d&&Math.abs(d)<60&&S.solved[id]!==2;return{x:T[i][1],w:rel?(d<0?`قبل انقطاع الكهرباء بـ ${-d} دقيقة`:`بعد انقطاع الكهرباء بـ ${d} دقيقة`):T[i][0],gap:S.solved[id]===2}});
  return{items,sol:range(0,4).sort((a,b)=>m(T[a])-m(T[b])).join('-')}}
export function cellClues(S,t){const r=new Rng(`${S.seed}:cell:${t.k}`),C=r.shuf(range(0,7)),pl=C.map((c,i)=>({n:i+1,size:c&1?'واسعة':'ضيقة',pipe:c&2?'أنبوب يقطر':'أنبوب جاف',lamp:c&4?'لمبة صفراء':'لمبة بيضاء'})),me=pl[t.cell-1];
  return{pl,clues:r.shuf([me.size==='واسعة'?'صوته يعود بعد ثانيتين.':'صوته يعود فورًا، كأن الجدران قريبة.',me.pipe==='أنبوب يقطر'?'بين كلماته قطرات منتظمة.':'لا شيء خلف صوته إلا الصمت.',me.lamp==='لمبة صفراء'?'يقول إن يديه تبدوان دافئتي اللون.':'يقول إن كل شيء حوله بلا لون.'])}}
export function verifyCard(S,s){const r=new Rng(`${S.seed}:ver:${s}:${S.vn||0}`),real=r.sample([...new Set(S.log.map(l=>EVT[l[0]](l[1],S.names)))],2);while(real.length<2)real.push('بدأ الفصل '+S.ch);const it=r.shuf([[r.pick(FAKE),1],...real.map(x=>[x,0])]);return{items:it.map(x=>x[0]),sol:it.findIndex(x=>x[1])}}
export class Host{
  constructor(S){this.S=S;this.rnd=Math.random}
  static fresh(seed){return{v:1,seed,ch:0,ph:'lobby',order:[],solved:{},tries:{},hints:{},open:{},cnt:0,gaps:0,lights:{},names:[],chars:[],cids:[],on:{},taken:null,queue:[],mod:{},facts:{solved:[],taken:[],names:[]},codes:[],log:[],peak:null,ord:null,votes:{},st:{t0:0,wrong:0,hint:0,light:0},files:0,vn:0,kn:0,now:0,msg:[]}}
  say(k,...a){const S=this.S;S.mn=(S.mn||0)+1;S.msg.push([S.mn,k,...a]);if(S.msg.length>5)S.msg.shift()}
  log(k,a){this.S.log.push([k,a]);if(this.S.log.length>12)this.S.log.shift()}
  // من أوقف لعبته مؤقتًا لا يُختطف ولا يُحسب عليه شيء، والباقون يكملون
  free(){const S=this.S,F=S.names.map((_,i)=>i).filter(i=>S.on[i]&&S.taken?.s!==i),A=F.filter(i=>!S.pz?.[i]);return A.length?A:F}
  n(){return this.S.names.length||1}
  begin(ch){const S=this.S;S.ch=ch;S.ph='play';S.order=planChapter(S.seed,ch);S.solved={};S.tries={};S.hints={};S.open={};S.peak=null;S.taken=null;S.tkc=0;S.queue=[];S.ord=null;S.dr={};S.ps={};S.kd=0;S.pd=0;S.st={t0:S.now,wrong:0,hint:0,light:0};S.pn=this.n();S.facts.names=[...S.names];this.log('ch',ch);this.say('chapter',ch);
    const r=new Rng(S.seed+':ev:'+ch);S.file=r.chance(.2)?1:0;S.kat=ch===1||this.n()===1&&ch%2?0:ch===2?5:ch===4?4:r.i(2,3);S.pat=ch===2?3:ch===4?2:4===S.kat?2:S.kat===3?4:3}
  solvedN(){return Object.keys(this.S.solved).length}
  addCnt(k=1){const S=this.S;S.cnt+=k;this.say('click',S.cnt);if(S.cnt>=5){S.cnt=0;this.log('cnt',5);this.say('five');const f=this.free();if(this.canTake()&&f.length)this.queueTake(this.isolated(f))}}
  // إحصاء لكل لاعب: أخطاء، اختطافات، أضواء
  stat(s,k){const p=this.S.ps??={};if(s==null||s<0)return;(p[s]??=[0,0,0])[k]++}
  isolated(f){return(this.iso&&f.includes(this.iso()))?this.iso():f[Math.floor(this.rnd()*f.length)]}
  // اختطاف واحد على الأكثر في كل فصل، ولا اختطاف في الفصل الأول. وبعده لا ينطفئ آخر ضوء
  canTake(){const S=this.S;return S.ch>1&&!S.tkc&&!S.taken&&!S.queue.length}
  dim(s){const S=this.S;if(s==null||S.lights[s]==null)return;if(S.lights[s]<=1&&!this.canTake())return this.addCnt();S.lights[s]--;S.st.light++;this.stat(s,2);this.log('light',s);this.say('light',s);if(S.lights[s]<=0){S.lights[s]=0;this.queueTake(s)}else this.addCnt()}
  queueTake(s){if(this.canTake())this.S.queue.push(s)}
  take(s){const S=this.S,r=new Rng(`${S.seed}:take:${++S.kn}`),ids=Object.keys(SOLO),un=ids.filter(q=>!(S.qs||[]).includes(q)),q=r.pick(un.length?un:ids);S.qs=[...(S.qs||[]),q];S.tkc=1;S.lt=s;
    S.taken={s,q,k:S.kn,cell:r.i(1,8),end:S.now+(this.n()===2?600:480)};this.stat(s,1);if(S.facts.taken.length<6)S.facts.taken.push(s);this.log('take',s);this.say('take',s)}
  release(how){const S=this.S,t=S.taken;if(!t)return;S.taken=null;S.lights[t.s]=Math.min(3,Math.max(2,S.lights[t.s])+(how==='done'?1:0));if(this.n()>1&&(how==='time'||how==='fifth'))S.mod[t.s]=1;if(how==='fifth')S.facts.fifth=t.s;this.log('back',t.s);this.say('back',t.s,how)}
  finish(id,how){const S=this.S;if(S.solved[id])return;S.solved[id]=how;if(how===2){S.gaps++;this.log('gap',id)}else{S.facts.solved.push(id);this.log('solve',id)}this.say(how===2?'gap':'solved',id);
    const n=this.solvedN();if(n===S.pat)S.pd=S.now+6;if(n===S.kat)S.kd=S.now+(S.pat===n?14:9);else if(S.ch>1&&n<5&&!S.ord&&this.rnd()<.5){const f=this.free();if(f.length)S.ord={s:f[Math.floor(this.rnd()*f.length)],k:Math.floor(this.rnd()*ORDERS.length),end:S.now+75}}
    if(n===5)S.ph=S.ch===5?'vote':'code';if(S.ph==='vote')this.say('vote')}
  act(s,type,d={}){const S=this.S;const id=d.id,P=PUZZLES[id];
    switch(type){
    case'join':{let i=S.cids.indexOf(d.cid);S.files=Math.max(S.files,d.files|0);if(i<0){const nm=String(d.name||'').slice(0,14),k=S.names.findIndex((x,j)=>x===nm&&!S.on[j]);if(k>=0&&S.ph!=='lobby'){S.cids[k]=d.cid;S.on[k]=1;if(S.pz)delete S.pz[k];return k}if(S.names.length>=4||(S.ph!=='lobby'&&S.ch>0))return -1;i=S.names.length;S.cids.push(d.cid);S.names.push('');S.lights[i]=3}if(S.pz)delete S.pz[i];S.names[i]=String(d.name||'W-0'+(i+1)).replace(/[<>&"']/g,'').slice(0,14);S.chars[i]=(d.ch|0)%4;S.on[i]=1;return i}
    case'pause':{S.pz??={};if(d.on){S.pz[s]=1;if(S.peak&&S.peak.r[s]==null)S.peak.r[s]=2}else delete S.pz[s];break}
    case'start':if(S.ph==='lobby'){this.begin(d.ch>=1&&d.ch<=5?d.ch:1)}break;
    case'door':{const q=d.i|0,o=S.order[q];S.dr??={};if(o&&S.ph!=='lobby'&&!S.peak&&!(PUZZLES[o].last&&this.solvedN()<4)){if(d.c||S.dr[q])delete S.dr[q];else S.dr[q]=1}break}
    case'open':if(P&&!S.open[id])S.open[id]=Math.max(1,Math.round(S.now));break;
    case'solve':{if(S.ph!=='play'||!P||S.solved[id]||!S.order.includes(id)||S.taken&&this.n()>1||(P.last&&this.solvedN()<4))break;const g=genPuzzle(S,id,S.pn),a=String(d.a),ok=g.check?g.check(a):a===g.sol,first=!S.tries[id];
      if(ok){if(P.last&&0);if(d.bet&&first){for(const i in S.lights)if(S.lights[i]>0)S.lights[i]=Math.min(3,S.lights[i]+1);this.say('betwin')}const heal=g.heal||(g.bonus&&g.bonus(a)?1:0);if(heal){S.gaps=Math.max(0,S.gaps-heal);this.say('heal')}this.finish(id,1);if(g.won)this.say('won',id)}
      else{S.tries[id]=(S.tries[id]||0)+1;S.st.wrong++;this.stat(s,0);const pass=first&&!d.bet;this.say('wrong',id,s,pass?1:0);if(d.bet&&first){this.addCnt(2)}else if(pass);else if(g.fail==='light')this.dim(s);else if(g.fail==='count')this.addCnt();else if(g.fail==='gap'){S.gaps++;this.say('gapadd')}else this.say('dark',id);if(P.star>=3&&g.fail==='light');
        if(P.kind==='anchor'&&S.tries[id]>=3&&(S.hints[id]||0)>=3)this.finish(id,2)}break}
    case'hint':if(P&&!S.solved[id]&&(S.hints[id]||0)<3){S.hints[id]=(S.hints[id]||0)+1;S.st.hint++;this.log('hint',id);this.say('hint',id);if(S.hints[id]>2)this.addCnt()}break;
    case'skip':if(P&&S.ph==='play'&&S.order.includes(id)&&!(S.taken&&this.n()>1)&&!(P.last&&this.solvedN()<4)&&!S.solved[id]&&(S.hints[id]||0)>=3)this.finish(id,2);break;
    case'after':if(d.key&&S.facts[d.key]==null&&['door','lights','file5','dup'].includes(d.key)){S.facts[d.key]=d.val|0;this.say('after',d.key,d.val|0)}break;
    case'code':if(S.ph==='code'){const f=fragLock(S,S.ch);if(d.a===f.sol){S.codes[S.ch-1]=FRAG_CODE(S.seed,S.ch);S.ph='card';S.st.t1=S.now;S.queue=[];S.taken=null;this.say('code')}else{this.addCnt();this.say('wrong','code',s)}}break;
    case'next':if(S.ph==='card')this.begin(S.ch+1);break;
    case'peak':if(S.peak&&S.peak.r[s]==null){S.peak.r[s]=d.ok?1:0;this.say(d.ok?'peakok':'peakbad',s)}break;
    case'cell':if(S.taken&&S.taken.s===s)this.release(d.how==='fifth'?'fifth':'done');break;
    case'cellbad':if(S.taken?.s===s)S.taken.end-=20;break;
    case'mem':if(S.taken?.s===s&&(S.taken.m|0)<3){S.taken.m=(S.taken.m|0)+1;S.taken.end+=30;if(S.taken.m===3&&S.lights[s]<3)S.lights[s]++}break;
    case'locate':if(S.taken&&S.taken.s!==s){if((d.c|0)===S.taken.cell)this.release('found');else{this.addCnt();this.say('wrong','cell',s)}}break;
    case'verify':{const m=d.s|0;if(S.mod[m]){const v=verifyCard(S,m);S.vn++;if((d.a|0)===v.sol){delete S.mod[m];this.say('verified',m)}else{this.addCnt();this.say('unverified',m)}}break}
    case'order':if(S.ord&&S.ord.s===s){if(d.ok){S.lights[s]=Math.min(3,S.lights[s]+1);S.oc=[...(S.oc||[]),[s,S.ord.k]].slice(-6)}S.ord=null}break;
    case'file':if(S.file===1){S.file=2;S.files++;this.say('file',S.ch)}break;
    case'vote':if(S.ph==='vote'&&S.on[s]&&this.voteOpts().includes(d.v)){S.votes[s]=d.v;this.tally()}break;
    }return s}
  voteOpts(){const S=this.S,o=['4'];if(S.facts.file5===0&&S.gaps<=5)o.push('5');if(S.gaps<=2)o.push('pub');if(S.files>=5)o.push('blank');return o}
  tally(){const S=this.S,L=S.names.map((_,i)=>i).filter(i=>S.on[i]);if(L.some(i=>!S.votes[i]))return;const c={};for(const i of L)c[S.votes[i]]=(c[S.votes[i]]||0)+1;if(S.solved['5.4']===2)c['4']=(c['4']||0)+1;const m=Math.max(...Object.values(c)),t=Object.keys(c).filter(k=>c[k]===m);S.end=t[Math.floor(this.rnd()*t.length)];S.tie=t.length>1?1:0;S.ph='end';this.say('end',S.end)}
  tick(dt){const S=this.S;S.now=Math.round((S.now+dt)*1000)/1000;if(S.pz){if(S.taken&&S.pz[S.taken.s])S.taken.end+=dt;if(S.ord&&S.pz[S.ord.s])S.ord.end+=dt}if(S.ph!=='play'){if(S.ph==='vote')this.tally0?.();return}
    if(S.taken&&S.now>S.taken.end)this.release('time');
    if(S.taken&&!S.on[S.taken.s])this.release('found');
    if(S.peak){const F=this.free();if(S.now>S.peak.end||F.every(i=>S.peak.r[i]!=null)){for(const i of F)if(!S.peak.r[i]){if(S.lights[i]>1)this.dim(i);else this.addCnt()}if(F.some(i=>S.peak.r[i]===1))this.log('peak',S.peak.k);S.peak=null;this.say('peakend')}return}
    if(S.pd&&S.now>S.pd&&!S.taken){S.pd=0;S.peak={k:S.ch,end:S.now+PEAKS[S.ch].s+6,r:{}};this.say('peak',S.ch);return}
    if(S.kd&&S.now>S.kd&&!S.pd){S.kd=0;const f=this.free(),nw=f.filter(i=>!S.facts.taken.includes(i)),ot=f.filter(i=>i!==S.lt),A=nw.length?nw:ot.length?ot:f;if(f.length)this.queueTake(A[Math.floor(this.rnd()*A.length)])}
    if(!S.taken){const j=S.queue.findIndex(i=>!S.pz?.[i]);if(j>=0){const [q]=S.queue.splice(j,1);if(S.on[q])this.take(q)}}
    if(S.ord&&S.now>S.ord.end)S.ord=null}
}
