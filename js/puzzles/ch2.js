import {puzzle,WL,range,pad,perms,subsets,L,ORD,LET,PEOPLE,scr,doc,plq,note,tb,ul,svg,sym,say} from '../kit.js';
puzzle('2.1',{kind:'anchor',star:2,room:'chairs',title:'الكراسي الخمسة',frag:['20:35','اجتماع بخمسة كراسي. المحضر يذكر أربعة أسماء.'],
 intro:'خمسة كراسي حول طاولة. أربعة لها أصحاب، والخامس لطفلة لا يذكرها المحضر.',
 gen(r){const W=['Voss','Elena','Reed','Adler','W-05'],sg=r.sample(range(0,15),5),P=perms([0,1,2,3,4]);let sol,clues,lie;
  const nm=i=>L(W[i]),mk=()=>{const a=r.i(0,4),b=(a+r.i(1,4))%5,k=r.i(1,5);return r.pick([
    {s:`${nm(a)} جلس على كرسي رقمه ${k%2?'فردي':'زوجي'}`,t:p=>p[a]%2===(k%2?0:1)},
    {s:`${nm(a)} جلس بجانب ${nm(b)}`,t:p=>[1,4].includes(Math.abs(p[a]-p[b]))},
    {s:`${nm(a)} لم يجلس بجانب ${nm(b)}`,t:p=>![1,4].includes(Math.abs(p[a]-p[b]))},
    {s:`${nm(a)} لم يجلس على الكرسي ${k}`,t:p=>p[a]!==k-1},
    {s:`رقم كرسي ${nm(a)} أكبر من رقم كرسي ${nm(b)}`,t:p=>p[a]>p[b]}])};
  for(;;){sol=r.pick(P);const a=r.i(0,4),sc={s:`الكرسي الذي تحته ${sym(sg[sol[a]])} سحبه ${nm(a)}`,t:p=>p[a]===sol[a]};clues=[sc];let g=0;
   while(clues.length<5&&g++<80){const c=mk();if(c.t(sol)&&!clues.some(x=>x.s===c.s)){const now=P.filter(p=>clues.every(x=>x.t(p))).length,nx=P.filter(p=>clues.concat(c).every(x=>x.t(p))).length;if(nx<now)clues.push(c)}if(P.filter(p=>clues.every(x=>x.t(p))).length===1)break}
   if(P.filter(p=>clues.every(x=>x.t(p))).length!==1||clues.length<4)continue;lie=mk();if(!lie.t(sol)&&!P.some(p=>[...clues,lie].every(x=>x.t(p))))break}
  const sw=r.sample([0,1,2,3,4],2),half=Math.ceil((clues.length-1)/2),rc=r.shuf([...clues.slice(1+half,-1).map(c=>`<li>${c.s}</li>`),`<li class="type2">${lie.s}</li>`]),inv=[0,1,2,3,4].map(c=>sol.indexOf(c));
  const wl=clues[clues.length-1].s.replace(/<[^>]+>/g,'');return{wall:['سطر سقط من المحضر',wl],ev:{see:v=>{const q=[...sg];if(v.c)[q[sw[0]],q[sw[1]]]=[q[sw[1]],q[sw[0]]];return scr(`<div class="row">${q.map((s,i)=>`<div class="chair">${sym(s)}<small>كرسي ${i+1}</small></div>`).join('')}</div>`,v.c?'العلامات تحت الكراسي… هل كانت هكذا؟':'العلامات المحفورة تحت الكراسي')},
   hear:say('تسجيل الاجتماع.',{html:clues[0].s,s:'الكرسي ذو العلامة التي أمامك في النص، سحبه صاحبه أولًا.'},...clues.slice(1,1+half).map(c=>c.s.replace(/<[^>]+>/g,'')),{child:1,s:'هل أجلس هنا يا أمي؟'}),
   rec:doc('محضر الاجتماع 14.10.2004',`<ul>${rc.join('')}<li>${WL}</li></ul>`),
   know:plq('ARCHIVE','','السطر المطبوع بخط مختلف تصحيح لاحق ولا يُعتمد. الكراسي في دائرة، فالكرسي 1 يجاور الكرسي 5. وما رآه الشاهد أولًا هو شهادته.')},
   lock:{type:'assign',rows:[1,2,3,4,5].map(i=>['كرسي '+i,W]),label:'أعد كل كرسي إلى صاحبه'},sol:inv.join('-'),fail:'light',
   hints:['سطر واحد في المحضر مطبوع بخط مختلف. لا تستخدموه.','العلامات تغيّرت بعد أول نظرة. الأولى هي الصحيحة.',`كرسي W-05 رقمه ${sol[4]+1}.`]}}});
puzzle('2.2',{kind:'anchor',last:1,star:3,room:'phones',title:'الهاتف',frag:['20:58','رن الهاتف مرة واحدة. الصوت كان لطفلة.'],
 intro:'هاتفان. كل هاتف يعطي نصف الرسالة، ولا ينفع نصف دون الآخر.',
 gen(r){const C=['الأحمر','الأزرق','الأصفر','الأسود'],d=C.map(()=>r.i(0,9)),o=r.shuf([0,1,2,3]),bl=r.i(1,4),pre=r.sample(range(1,9),4);
  const hw=[bl-1,r.pick([0,1,2,3].filter(i=>i!==bl-1))].sort();return{wall:hw.map(i=>`${i+1} ${i?'ومضات':'ومضة'} ← ${pre[i]}`),all:['hear'],ev:{see:{html:scr('<div class="row"><div><i class="lamp" data-l="0"></i><small>هاتف 1</small></div><div><i class="lamp" data-l="1"></i><small>هاتف 2</small></div></div><p>لمبة الخط الحقيقي تومض ثم تصمت. اللمبة الأخرى تومض بلا توقف.</p>','لوحة الخطوط'),mount(el){const t0=performance.now(),q=el.querySelectorAll('.lamp'),id=setInterval(()=>{if(!el.isConnected)return clearInterval(id);const t=(performance.now()-t0)/1000%(bl*.6+2);q[0].classList.toggle('on',t<bl*.6&&t%.6<.3);q[1].classList.toggle('on',(performance.now()-t0)%360<180)},40)}},
   hear:v=>{const h=v.n>1?v.p%2:v.c%2;return h?say({b:440},'الهاتف الثاني.','الترتيب:',...o.map(i=>C[i])):say({b:440},'الهاتف الأول.',...r2(C,d))},
   rec:doc('دليل التحويلات',tb(['عدد ومضات الخط','يبدأ الرمز بالرقم'],pre.map((p,i)=>[i+1,hw.includes(i)?WL:p]))),
   know:plq('R07','THE PHONE RINGS ONCE. ANSWER ON THE SECOND RING.','هاتفان، وكل واحد يرن مرة. كل سماعة تحمل نصف الرسالة. من كان وحده يرفع السماعة مرتين.')},
   lock:{type:'digits',len:5,label:'رمز غرفة المراقبة'},sol:pre[bl-1]+o.map(i=>d[i]).join(''),fail:'count',
   after:{key:'lights',q:'GUIDE: "سأطفئ النور الآن. هذه الغرفة فيها خمسة كراسي، لكن القاعدة لا تنطبق عليّ."',opts:['أمسكوا بأيدي بعض','اركضوا إلى الباب']},
   hints:['هاتف يعطي أرقامًا بألوان، والآخر يعطي ترتيب الألوان.','الرمز خمسة أرقام: رقم من الدليل حسب عدد الومضات، ثم الأربعة بالترتيب.',`عدد ومضات الخط ${bl}.`]};
  function r2(C,d){return C.map((c,i)=>`${c} ${d[i]}`)}}});
puzzle('2.3',{kind:'var',star:2,room:'monitors',title:'الشاشات الست عشرة',frag:['21:15','الكاميرا أظهرت خمسة أشخاص في لقطة واحدة.'],
 intro:'ست عشرة كاميرا، وواحدة منها تعيد شريطًا قديمًا.',
 gen(r){const Z=['الممر الغربي','المطبخ','المصعد','الأرشيف'],cam=r.shuf(range(1,16)),zone=c=>Math.floor(cam.indexOf(c)/4),ev=[r.i(0,3),0];do ev[1]=r.i(0,3);while(ev[1]===ev[0]);
  const fz=r.pick(ev),fk=cam[fz*4+r.i(0,3)],off=(c,t)=>c!==fk&&((t===1&&zone(c)===ev[0])||(t===2&&zone(c)===ev[1]));const T=['21:14','21:15','21:16'];
  const hw=r.i(0,3);return{wall:[`كاميرات ${Z[hw]}`,cam.slice(hw*4,hw*4+4).sort((a,b)=>a-b).join('  ·  ')],ev:{see:scr(T.map((t,k)=>`<div class="cams"><small>${t}</small>${range(1,16).map(c=>`<i class="${off(c,k)?'dark':''}">${c}</i>`).join('')}</div>`).join(''),'الإطار الداكن: الضوء مطفأ في المكان'),
   hear:say('أصوات من الممرات.',`الساعة ${T[1]}: انطفأ النور في ${Z[ev[0]]}`,{k:1},`الساعة ${T[2]}: عاد النور، وانطفأ في ${Z[ev[1]]}`),
   rec:doc('سجل الكاميرات',tb(['المكان','أرقام الكاميرات'],Z.map((z,i)=>[z,i===hw?WL:cam.slice(i*4,i*4+4).sort((a,b)=>a-b).join('، ')]))),
   know:doc('ملاحظة',note('البث المسجَّل لا يعرف ماذا حدث الآن. راقب من لم ينطفئ معه النور.'))},
   lock:{type:'digits',len:2,label:'رقم الكاميرا الملفقة (خانتان)'},sol:pad(fk),fail:'light',
   hints:['السمع يقول أين انطفأ النور ومتى.','كل كاميرات المكان نفسه يجب أن تظلم معًا.',`الكاميرا الكاذبة في ${Z[fz]}.`]}}});
puzzle('2.4',{kind:'var',star:3,room:'archive',lie:1,title:'المحضر المحجوب',frag:['20:41','أربع نسخ من محضر واحد، ولا نسختان متطابقتان.'],
 intro:'السطر نفسه في أربع نسخ، وكل نسخة محجوبة بطريقة. إحداها "مصححة".',
 gen(r){const d=range(0,5).map(()=>r.i(0,9)),hide=r.shuf([0,1,2,3,r.i(0,3),r.i(0,3)]),li=r.i(0,3);let pos;do pos=r.i(0,5);while(hide[pos]===li);const nd=(d[pos]+r.i(1,9))%10;
  const S=['نُقلت الحقيبة','من الغرفة','إلى الخزانة','عند الدقيقة','بأمر رقم','ومعها ملف'],cp=k=>d.map((x,i)=>hide[i]===k?'█':k===li&&i===pos?nd:x),words=c=>c.map((x,i)=>`${S[i]} <b>${x}</b>`).join('، ');
  const cnt=[0,1,2,3].map(k=>k===li?13:12),nmz=['النسخة البنفسجية','النسخة المُملاة','النسخة الورقية','نسخة اللوحة'];
  return{wall:['السطر الأصلي، كلمة كلمة',{tally:12}],ev:{see:scr(`<p class="uv">${words(cp(0))}</p>`,'تحت الضوء البنفسجي'),hear:say('النسخة المملاة.',...cp(1).map((x,i)=>`${S[i]} ${x==='█'?'':x}`).flatMap((s,i)=>cp(1)[i]==='█'?[s,{b:1000}]:[s])),
   rec:doc('نسخة ورقية',`<p>${words(cp(2))}</p>`),know:doc('نسخة معلقة',`<p>${words(cp(3))}</p>`)+doc('فهرس الأرشيف',`<p>عدد كلمات السطر الأصلي محفور حزوزًا ${WL}.</p>`+tb(['النسخة','عدد كلماتها'],nmz.map((x,i)=>[x,cnt[i]])))},
   lock:{type:'digits',len:6,label:'أرقام السطر الستة بالترتيب'},sol:d.join(''),fail:'light',
   hints:['قارنوا كل خانة بين النسخ الأربع.','النسخة التي يخالف عدد كلماتها الأصل هي المصححة. استبعدوها.',`النسخة الكاذبة هي ${nmz[li]}.`]}}});
puzzle('2.5',{kind:'var',star:2,room:'cups',title:'الأكواب الباردة',frag:['21:20','خمسة أكواب ما زالت دافئة بعد عشرين عامًا.'],
 intro:'خمسة أكواب، وما زالت دافئة. رتبوا أصحابها حسب من غادر أولًا.',
 gen(r){const W=[...PEOPLE,'الضيف'];let c;do c=W.map((w,i)=>({w,i,pap:r.chance(.5),open:r.chance(.5),m:r.i(4,14)*2}));while(new Set(c.map(x=>x.m)).size<5||new Set(c.map(x=>90-x.m*rate(x))).size<5||c.every(x=>x.pap===c[0].pap)||c.every(x=>x.open===c[0].open)||c.some(x=>90-x.m*rate(x)<20)||same(c));
  function rate(x){return .5*(x.pap?2:1)*(x.open?2:1)}function same(c){const a=[...c].sort((x,y)=>y.m-x.m).map(x=>x.i).join(),b=[...c].sort((x,y)=>x.m*rate(x)<y.m*rate(y)?1:-1).map(x=>x.i).join();return a===b}
  const o=r.shuf(c);
  const hw=r.sample([0,1,2,3,4],2);return{wall:hw.map(i=>`${W[i]}: كوب ${c[i].pap?'ورقي':'خزفي'}`),ev:{see:scr(`<div class="row">${o.map(x=>`<div><div class="cup" style="--h:${(90-x.m*rate(x))/90}">${90-x.m*rate(x)}°</div><small>${L(x.w)}</small></div>`).join('')}</div>`,'كاميرا حرارية'),
   hear:say('من المطبخ:','الأكواب المكشوفة:',...o.filter(x=>x.open).map(x=>x.w),'والباقي عليه غطاء.'),
   rec:doc('طلب المطبخ',tb(['الاسم','نوع الكوب'],r.shuf(c).map(x=>[L(x.w),hw.includes(x.i)?WL:x.pap?'ورقي':'خزفي']))),
   know:plq('KITCHEN','','بدأت كل الأكواب من 90 درجة. الخزفي المغطى يفقد نصف درجة كل دقيقة. الورق يضاعف السرعة، والكشف يضاعفها مرة أخرى.')},
   lock:{type:'order',items:W.map(x=>L(x)),label:'من غادر أولًا إلى من غادر أخيرًا'},sol:[...c].sort((x,y)=>y.m-x.m).map(x=>x.i).join('-'),fail:'count',
   hints:['الأبرد ليس بالضرورة أول من غادر.','الدقائق = (90 − الحرارة) ÷ سرعة التبريد. السرعات: 0.5 أو 1 أو 2.',`أول من غادر هو ${[...c].sort((x,y)=>y.m-x.m)[0].w}.`]}}});
puzzle('2.6',{kind:'var',star:3,room:'phones',lie:1,title:'المكالمة المقلَّدة',frag:['21:18','صوت W-02 على الخط، وW-02 واقف في الغرفة.'],
 intro:'أربع مكالمات بصوت أصدقائكم. واحدة فقط من صديق حقيقي.',
 gen(r){const ext=r.sample(range(1100,1899),6),val=ext.slice(0,3),k=r.shuf([0,1,2,3]),code=range(0,3).map(()=>String(r.i(1000,9999)));
  // k[0] حقيقي، k[1] تحويلة سليمة لكنه يكرر، k[2] يجيب لكن 0005، k[3] يكرر ومن تحويلة مجهولة
  const E=[];E[k[0]]=val[0];E[k[1]]=val[1];E[k[2]]='0005';E[k[3]]=ext[4];const see=r.pick(['مروحة سقف تدور ببطء','كرسيًا مقلوبًا','ساعة واقفة','بابًا أحمر']);
  const T=i=>i===k[0]||i===k[2]?['ماذا ترى أمامك الآن؟','أرى '+see+'.']:['ماذا ترى أمامك الآن؟','أنا بخير. أدخلوا الرمز.'];
  const hw=r.i(0,2);return{wall:['وهذه تعمل أيضًا',String(val[hw])],ev:{see:scr(tb(['المكالمة','التحويلة المضيئة'],range(0,3).map(i=>[i+1,L(E[i])])),'لوحة التحويلات'),
   hear:say(...range(0,3).flatMap(i=>[{b:440},`مكالمة ${i+1}:`,{own:1,s:'أنا بخير. أدخلوا الرمز '+code[i].split('').join(' ')},T(i)[0],{own:1,s:T(i)[1]}])),
   rec:doc('سجل المكالمات',`<p>التحويلات العاملة هذه الليلة:</p><p class="big">${L(r.shuf(val.filter((_,i)=>i!==hw)).join(' · '))}</p><p>وواحدة ثالثة ${WL}.</p><p>التحويلة ${L('0005')} غير موجودة.</p>`),
   know:plq('R04','IF YOU HEAR YOUR OWN VOICE, DO NOT ANSWER IT','المقلِّد يكرر ما قيل من قبل، ولا يجيب عن سؤال جديد.')},
   lock:{type:'digits',len:4,label:'رمز المكالمة الحقيقية'},sol:code[k[0]],fail:'count',
   hints:['لا تكفي قناة واحدة: افحصوا التحويلة والإجابة معًا.','المكالمة الحقيقية من تحويلة عاملة، وصاحبها يصف ما يراه.',`المكالمة ${k[1]+1} من تحويلة سليمة لكنها تقليد.`]}}});
puzzle('2.7',{kind:'var',star:3,room:'projector',title:'دوّار العارض',frag:['20:52','شريحة ناقصة: خمسة أطفال في صورة واحدة.'],
 intro:'شريحة سُحبت من الدوّار. حددوا فتحتها، ثم أعيدوا الصحيحة من الدرج.',
 gen(r){const k=r.i(2,11),SC=['الأطفال','الموظفون','المبنى','التجارب'],CL=['#c94b3f','#3f77c9','#d0b23f','#4f9e58'],CN=['أحمر','أزرق','أصفر','أخضر'],mp=r.shuf([0,1,2,3]);
  const idx=range(1,12).map(()=>[r.i(0,3),r.i(1998,2004)]),t=idx[k-1],D=[];D.push([...t]);D.push([t[0],t[1]===2004?1999:t[1]+1]);D.push([(t[0]+1)%4,t[1]]);while(D.length<6){const x=[r.i(0,3),r.i(1998,2004)];if(!D.some(y=>String(y)===String(x)))D.push(x)}const sh=r.shuf(D),ans=sh.findIndex(x=>String(x)===String(t));
  const hw=r.sample([0,1,2,3],2);return{wall:hw.map(i=>({sq:CL[mp[i]],t:SC[i]})),ev:{see:scr(`<div class="row">${sh.map((x,i)=>`<div class="slide" style="border-color:${CL[mp[x[0]]]}"><b>${x[1]}</b><small>شريحة ${LET[i]}</small></div>`).join('')}</div>`,'الدرج: لون الإطار وسنة الشريحة'),
   hear:say('الدوّار يدور من الفتحة 1. الفتحة الفارغة لا تنقر.',...range(1,12).map(i=>i===k?{q:.7}:{k:1})),
   rec:doc('فهرس العرض',tb(['الفتحة','القسم','السنة'],idx.map((x,i)=>[i+1,SC[x[0]],x[1]]))),
   know:plq('SLIDE FRAMES','',SC.map((s,i)=>`${s}: ${hw.includes(i)?WL:'إطار '+CN[mp[i]]}`).join('. ')+'.')},
   lock:{type:'assign',rows:[['الفتحة',range(1,12)],['الشريحة',LET.slice(0,6)]],label:'أعد الشريحة المفقودة'},sol:`${k-1}-${ans}`,fail:'dark',
   hints:['عدّوا النقرات. الفراغ بين نقرتين هو الفتحة.','رقم الفتحة يعطي القسم والسنة من الفهرس، والقسم يعطي اللون.',`الفتحة رقم ${k}.`]}}});
puzzle('2.8',{kind:'var',star:3,room:'lift',title:'وزن المصعد',frag:['21:25','المصعد حمل خمسة. نزل منه أربعة.'],
 intro:'المصعد لا يتحرك إلا بوزن خمسة أشخاص بالضبط. وأنتم لستم خمسة.',
 gen(r,{n}){let kg,lb,ans,pw,bad,real;do{kg=range(0,5).map(()=>r.i(12,95));lb=kg.map(()=>r.chance(.5));pw=range(0,n-1).map(()=>r.i(54,92));bad=r.i(0,5);real=[...kg];real[bad]=r.i(4,9);const tot=pw.reduce((a,b)=>a+b,0),S=subsets(range(0,5)).filter(s=>s.reduce((a,i)=>a+real[i],tot)===375);ans=S.length===1&&S[0].length>=2&&S[0].includes(bad)?S[0]:null}while(!ans||kg.some((k,i)=>lb[i]&&Math.round(Math.round(k/.4536)*.4536)!==k)||lb.every(x=>!x));
  const hw=r.sample(range(0,5).filter(i=>i!==bad),2).sort();return{wall:hw.map(i=>`صندوق ${LET[i]}: ${lb[i]?Math.round(kg[i]/.4536)+' رطلًا (lb)':kg[i]+' كجم'}`),ev:{see:scr(`<div class="lcd">${pw.reduce((a,b)=>a+b,0)} kg</div><p>أوزانكم من ميزان الدخول: ${pw.join(' + ')}</p>`,'شاشة الحمولة: أنتم فقط'),
   hear:say({b:300},'الحمولة ناقصة.',`الصندوق ${LET[bad]} فارغ. وزنه ${real[bad]} كيلوجرامات فقط.`,'البيان لم يُحدَّث.'),
   rec:doc('بيان الشحن',tb(['الصندوق','الوزن'],kg.map((k,i)=>[LET[i],hw.includes(i)?WL:lb[i]?L(Math.round(k/.4536)+' lb'):L(k+' kg')]))),
   know:plq('SERVICE LIFT','FIVE PERSONS = 375 kg','الوزن المطلوب 375 كجم بالضبط. الرطل (lb) يساوي 0.4536 كجم. قرّبوا إلى أقرب كيلوجرام.')},
   lock:{type:'pick',multi:1,items:LET.slice(0,6).map(x=>'صندوق '+x),ids:range(0,5),label:'حمّلوا الصناديق'},sol:ans.join('-'),fail:'count',
   hints:['ميزوا بين الكيلوجرام والرطل في البيان.','السمع يصحح وزن صندوق واحد. احسبوا الناقص عن 375.',`المطلوب من الصناديق ${375-pw.reduce((a,b)=>a+b,0)} كجم، والصندوق ${LET[bad]} منها.`]}}});
