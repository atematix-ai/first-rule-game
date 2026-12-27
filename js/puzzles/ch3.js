import {puzzle,WL,range,pad,L,ORD,LET,PEOPLE,scr,doc,plq,note,tb,ul,svg,clk,sym,say} from '../kit.js';
puzzle('3.1',{kind:'anchor',star:3,room:'timeline',lie:1,title:'جدار الخط الزمني',frag:['21:42','انقطعت الكهرباء. الجدار فارغ بين 21:40 و21:44.'],
 intro:'ست بطاقات عن ليلة واحدة. اثنان منكم قد يقرآن وقتين مختلفين على البطاقة نفسها.',
 gen(r){const E=['دخول الأطفال إلى القاعة','بداية تسجيل الجلسة','مكالمة من التحويلة 0005','Elena تطلب الإيقاف','Reed يفتح لوحة الكهرباء','انقطاع الكهرباء'],o=r.shuf(range(0,5)),t=[];let m=r.i(2,5);for(let i=0;i<6;i++){t.push(m);m+=r.i(4,7)}
  const bad=r.i(1,4),time=x=>`21:${pad(x)}`,T=i=>t[o.indexOf(i)];let j;do j=r.i(0,5);while(Math.abs(j-bad)<2);const ft=j>bad?t[j]+2:Math.max(0,t[j]-1),B=o[bad];
  const hw=r.pick([0,1,2,3,4,5].filter(i=>i!==B));return{wall:[`${E[hw]}: ${time(T(hw))}`,'هذا ما رأيته بعيني'],all:['see'],ev:{see:v=>{const lie=v.n>1?v.p%2:v.c%2;return scr(`<div class="cards">${range(0,5).map(i=>`<div><b>${i===B?time(lie?ft:T(B)):'--:--'}</b>${E[i]}</div>`).join('')}</div>`,'الجدار: بطاقة واحدة فقط ما زال عليها وقت')},
   hear:say('شريط الأرشيف.',`${E[B]}، حدث مباشرة بعد: ${E[o[bad-1]]}`,`وبعده مباشرة: ${E[o[bad+1]]}`),
   rec:doc('الفهرس الرسمي',tb(['الحدث','الوقت'],r.shuf(range(0,5)).map(i=>[E[i],i===B?`<s>${time(T(B)).replace(/\d$/,'█')}</s> ${time(ft)}`:i===hw?WL:time(T(i))])),'CORRECTED'),
   know:plq('R09','RECORDS ARE ALWAYS CORRECT','السجلات صحيحة دائمًا. <small>(وتحتها بخط اليد: إلا ما خُتم.)</small>')},
   lock:{type:'order',items:E,label:'من الأقدم إلى الأحدث'},sol:o.join('-'),fail:'light',
   hints:['بطاقة واحدة عليها وقتان. من منكم يقرأ الوقت الآخر؟','الشريط يحدد ما قبلها وما بعدها، فيحسم الخلاف.',`البطاقة المصححة هي: ${E[B]}.`]}}});
const MSG=['لا تدعوهم','يعدّونكم','لأن من يعدّ','يختار','من يُمحى'];
puzzle('3.2',{kind:'anchor',last:1,star:4,room:'tapes',lie:1,title:'أشرطة Elena',frag:['21:39',"Elena: Don't let them count you."],
 intro:'رسالة Elena مقطّعة. إحدى القطع لم تسجلها هي.',
 gen(r){const w=r.sample(['قمر','جسر','ملح','نافذة','مطر','حجر','لحن','ظل','خيط','مصباح','بحر'],7),pcs=range(0,4).map(i=>({a:w[i],b:w[i+1],h:1}));const cut=r.i(1,3);pcs.push({a:w[cut],b:w[r.chance(.5)?cut+1:5],h:0});const o=r.shuf(range(0,5)),fakeAt=o.indexOf(5);
  return{wall:['ابدأوا من كلمة',w[0]],ev:{see:scr(`<div class="row">${o.map((p,i)=>`<div class="tape"><b>${pcs[p].a}</b><small>قطعة ${LET[i]}</small></div>`).join('')}</div>`,'أول كلمة مكتوبة على ظهر كل قطعة'),
   hear:say(...o.flatMap((p,i)=>[`قطعة ${LET[i]}:`,pcs[p].h?{hum:1}:{q:.7},`…${pcs[p].b}`])),
   rec:doc('نص جزئي',`<p>أول كلمة في الرسالة ${WL}. خمس قطع، وآخر كلمة في كل قطعة هي أول كلمة في التي تليها.</p>`),
   know:plq('AUDIO LAB','50 Hz','كل تسجيل في المنشأة يحمل طنين الكهرباء. القطعة التي لا تطنّ سُجلت في مكان آخر.')},
   lock:{type:'seq',len:5,items:LET.slice(0,6).map(x=>'قطعة '+x),label:'صِلوا القطع بالترتيب'},sol:range(0,4).map(p=>o.indexOf(p)).join('-'),fail:'count',won:"Elena: Don't let them count you. — لا تدعوهم يعدّونكم.",
   hints:['قطعتان تبدآن بالكلمة نفسها. واحدة منهما مزيفة.','القطعة الحقيقية يسبق آخر كلمة فيها طنين.',`القطعة ${LET[fakeAt]} مزيفة.`]}}});
puzzle('3.3',{kind:'var',star:3,room:'clocks',lie:1,title:'الساعات الكاذبة',frag:['21:30','كل ساعات الأرشيف ضُبطت على تاريخ واحد.'],
 intro:'ست ساعات، وكل واحدة تتقدم أو تتأخر. خمس منها تتفق بعد التصحيح.',
 gen(r){const mo=r.i(1,12),d=r.i(1,28),M=(mo%12)*60+d,off=range(0,5).map(()=>r.i(-9,9)*5+r.i(-2,2)),bad=r.i(0,5),e=r.pick([-70,-35,25,65]),s=off.map((x,i)=>(M+x+(i===bad?e:0)+720)%720),hh=x=>Math.floor(x/60)||12;
  const hw=r.sample(range(0,5),2).sort();return{wall:hw.map(i=>`ساعة ${i+1}: ${off[i]?(off[i]>0?'متقدمة':'متأخرة')+' '+Math.abs(off[i])+' دقيقة':'مضبوطة'}`),ev:{see:scr(`<div class="row">${s.map((x,i)=>clk(hh(x),x%60,'ساعة '+(i+1))).join('')}</div>`,'غرفة الساعات'),
   hear:say('عدد الدقات عند كل ساعة:',...s.flatMap((x,i)=>[`الساعة ${i+1}:`,`${i===bad?hh(x)%12+1:hh(x)} دقات`])),
   rec:doc('دفتر الصيانة',tb(['الساعة','الانحراف'],off.map((x,i)=>[i+1,hw.includes(i)?WL:x===0?'مضبوطة':x>0?`متقدمة ${x} دقيقة`:`متأخرة ${-x} دقيقة`]))),
   know:plq('R10','CLOCKS SHOW THE DATE, NOT THE TIME','الساعة تُقرأ تاريخًا: الساعات شهر، والدقائق يوم. والساعة الصادقة تدقّ بعدد ما تشير إليه.')},
   lock:{type:'digits',len:4,label:'التاريخ المشترك: اليوم ثم الشهر'},sol:pad(d)+pad(mo),fail:'light',
   hints:['المتقدمة نطرح منها، والمتأخرة نضيف إليها.','ساعة واحدة تدقّ عددًا لا يطابق عقاربها. تجاهلوها.',`الشهر ${mo}.`]}}});
puzzle('3.4',{kind:'var',star:3,room:'typewriter',title:'الآلة الكاتبة',frag:['21:12','Voss أمر بإعادة توصيل مفاتيح الآلة.'],
 intro:'الآلة تكتب غير ما تضغط. اعرفوا كيف تكذب، ثم اجعلوها تكتب كلمة المرور.',
 gen(r){const RW=['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'],k=r.i(1,4),sh=(c,q)=>{const w=RW.find(x=>x.includes(c));return w[(w.indexOf(c)+q+w.length*4)%w.length]},PW=['WITNESS','RECORD','ARCHIVE','PROTOCOL','SESSION','MERIDIAN','SILENCE','MEMORY'];let pw,st;do{pw=r.pick(PW);st=r.pick([...'QWERTYUIOPASDFGHJKLZXCVBNM'])}while([...pw].some(c=>c===st||sh(c,-k)===st));
  const txt=r.pick(['THE QUICK FOX','COUNT THE ROOM','FIVE CHAIRS NOW','DO NOT ANSWER']),out=[...txt].map(c=>c===' '?' ':c===st?c:sh(c,k)).join('');
  return{wall:['كلمة المرور',pw],ev:{see:scr(`<p class="typed" dir="ltr">${out}</p>`,'صفحة تجربة خرجت من الآلة'),hear:say({k:1},{k:1},'مفتاح واحد له صوت مختلف. إنه عالق.',{s:`المفتاح العالق هو ${st}`},'العالق يكتب نفسه.'),
   rec:doc('الأصل المطلوب كتابته',`<p class="typed" dir="ltr">${txt}</p><p>كلمة المرور ${WL}.</p>`),
   know:doc('ملاحظة',note('Voss أزاح كل صف في اللوحة بعدد ثابت من المفاتيح. وآخر الصف يعود إلى أوله.')+`<p class="typed" dir="ltr">${RW.join('<br>')}</p>`)},
   lock:{type:'text',len:pw.length,label:'اضغطوا المفاتيح التي تجعل الآلة تطبع كلمة المرور'},sol:[...pw].map(c=>sh(c,-k)).join(''),fail:'light',
   hints:['قارنوا أول حرف في الأصل بأول حرف خرج من الآلة.','الإزاحة ثابتة داخل كل صف. اضغطوا المفتاح الذي يسبق الحرف المطلوب بمقدار الإزاحة.',`الإزاحة ${k} إلى اليمين.`]}}});
puzzle('3.5',{kind:'var',star:3,room:'photo',lie:1,title:'صورة 2003',frag:['20:10','وجه مخدوش في صورة الموظفين.'],
 intro:'صورة موظفين وفيها وجه مخدوش. والقائمة فيها أسماء محجوبة.',
 gen(r){const CL=[['أحمر','الأمن','#b8392e'],['أزرق','البحث','#3f77c9'],['أخضر','الصيانة','#4f9e58'],['أصفر','الأرشيف','#cdb046']],mp=r.shuf([0,1,2,3]),N=r.sample(['Hale','Moss','Kern','Ode','Pratt','Lund','Ives','Dorn'],4),D=range(0,4).map(()=>r.i(0,3)),pos=r.i(1,3),dep=D[pos],ld=r.i(0,9);let od;do od=r.i(0,9);while(od===ld);
  const b=()=>r.i(10,99),mk=(x)=>`${r.i(1,9)}${b()}${x}`,R=[[dep,mk(ld)],[dep,mk(od)],[(dep+r.i(1,3))%4,mk(ld)]],sw=pos===1?[1,3]:[pos,1];let nm=0;
  const nameAt=range(0,4).map(i=>i===pos?null:N[nm++]);if(D[sw[0]]===D[sw[1]])D[sw[0]===pos?sw[1]:sw[0]]=(dep+1)%4;
  const rows=r.shuf([...R.map(x=>['████',x[0],x[1]]),...range(0,4).filter(i=>i!==pos).map(i=>[nameAt[i],D[i],mk(r.i(0,9))])]);
  const hw=r.sample([0,1,2,3],2);return{wall:hw.map(i=>({sq:CL[mp[i]][2],t:CL[i][1]})),ev:{see:v=>{const o=range(0,4);if(v.c)[o[sw[0]],o[sw[1]]]=[o[sw[1]],o[sw[0]]];return scr(svg(420,190,`<rect width="420" height="190" fill="#9b8f78"/>${o.map((q,i)=>{const x=50+i*80,c=CL[D[q]][2];return`<rect x="${x-24}" y="80" width="48" height="104" rx="12" fill="#3d3a35"/><circle cx="${x}" cy="55" r="20" fill="#c9ab8a"/><rect x="${x-14}" y="104" width="16" height="22" fill="${c}"/><text x="${x}" y="182" text-anchor="middle" fill="#eee" font-size="12">${i+1}</text>${q===pos?`<path d="M${x-18} 38l36 34m0-34l-36 34m4-40l28 44" stroke="#eee" stroke-width="4"/><text x="${x-6}" y="121" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">·${ld}</text>`:''}`}).join('')}`),v.c?'الصورة تحت العدسة… أليس هناك من تحرّك؟':'الصورة تحت العدسة · الرقم الظاهر آخر رقم في الشارة')},
   hear:say('شريط مقابلة.',`صاحبة الوجه المخدوش كانت في المكان ${ORD[pos]}`,`وبجانبها ${nameAt[pos-1]} و${nameAt[pos+1]}`),
   rec:doc('قائمة الموظفين 2003',tb(['الاسم','القسم','رقم الشارة'],rows.map(x=>[L(x[0]),CL[mp.indexOf(x[1])][1],L(x[2])]))),
   know:plq('BADGE COLOURS','',CL.map((c,i)=>`${c[1]}: ${hw.includes(i)?WL:CL[mp[i]][0]}`).join('. ')+'. وما رآه الشاهد أولًا هو شهادته.')},
   lock:{type:'digits',len:4,label:'رقم شارة صاحبة الوجه المخدوش'},sol:R[0][1],fail:'light',won:'Elena Vale. باحثة. سُحبت من القائمة.',
   hints:['ثلاثة أسماء محجوبة. اللون وآخر رقم يحددان واحدًا.','لون الشارة يعطي القسم. لا تعتمدوا الصورة بعد أن تغيّرت.',`القسم هو ${CL[mp.indexOf(dep)][1]}.`]}}});
puzzle('3.6',{kind:'var',star:4,room:'shelves',title:'الرفوف المتحركة',frag:['21:33','ملف W-05 نُقل خلف آخر رف.'],
 intro:'ثمانية رفوف على قضبان، ولا يتسع المكان إلا لممر واحد مفتوح.',
 gen(r){let g,t;do{g=r.i(0,8);t=r.i(0,8)}while(Math.abs(g-t)<3);const mv=t>g?range(g+1,t):range(t+1,g).reverse(),sw=r.chance(.5)||mv.length===8?r.sample(mv,2):[r.pick(mv),r.pick(range(1,8).filter(x=>!mv.includes(x)))],b=s=>s===sw[0]?sw[1]:s===sw[1]?sw[0]:s;
  const y0=1990,west=t>0&&(t===8||r.chance(.5)),sh=west?t:t+1,yr=y0+(sh-1)*2+r.i(0,1);
  return{wall:['ملف W-05',`سنة ${yr}`],ev:{see:scr(svg(440,110,`<rect width="440" height="110" fill="#10171b"/>${range(1,8).map(s=>{const x=20+(s-1)*42+(s>g?66:0);return`<rect x="${x}" y="16" width="34" height="66" fill="#5c6b74"/><text x="${x+17}" y="54" text-anchor="middle" fill="#fff" font-size="16">${s}</text>`}).join('')}<text x="${20+g*42+30}" y="102" text-anchor="middle" fill="#9fe0b8" font-size="12">الممر المفتوح</text>`,'direction:ltr'),'الأرشيف من فوق: الرفوف 1 إلى 8 من اليسار إلى اليمين'),
   hear:say('صرير.',`زر الرف ${sw[0]} يحرّك الرف ${sw[1]}`,`وزر الرف ${sw[1]} يحرّك الرف ${sw[0]}`,'الأسلاك معكوسة بينهما.'),
   rec:doc('فهرس الأرشيف',tb(['الرف','السنوات'],range(1,8).map(s=>[s,L(`${y0+(s-1)*2}–${y0+(s-1)*2+1}`)]))+`<p>ملف W-05 الأصلي: السنة ${WL}، على الوجه <b>${west?'الأيمن':'الأيسر'}</b> من الرف.</p>`),
   know:plq('SHELVES','ONE AISLE AT A TIME','الرف لا يتحرك إلا إلى الممر المفتوح الملاصق له، فينتقل الممر إلى جانبه الآخر. الأيمن والأيسر كما في الشاشة.')},
   lock:{type:'seq',len:mv.length,cols:4,items:range(1,8).map(i=>'زر '+i),ids:range(1,8),label:`اضغطوا الأزرار بالترتيب (${mv.length})`},sol:mv.map(b).join('-'),fail:'count',
   hints:['حددوا أولًا الرف والوجه، فتعرفوا أي ممر يجب أن يُفتح.','كل رف بين الممر الحالي والمطلوب يتحرك مرة واحدة، بدءًا بالأقرب إلى الممر المفتوح.',`أول رف يتحرك هو ${mv[0]}. انتبهوا للزرين المعكوسين.`]}}});
puzzle('3.7',{kind:'var',star:4,room:'archive',lie:1,title:'الأختام الحمراء',frag:['22:05','K. Adler ختمت خمس أوراق في دقيقة واحدة.'],
 intro:'خمسة أختام حمراء بزوايا مختلفة. ختم واحد مزيف.',
 gen(r){const h=r.sample(range(1,9),5),fk=r.i(0,4),o=r.shuf(range(0,4)),names=r.sample(['قمر','صنوبر','مرساة','جرس','نورس','منارة'],5);
  return{wall:[{dial:1},'الختم عقرب'],ev:{see:scr(`<div class="row">${h.map((x,i)=>`<div><div class="stampr" style="transform:rotate(${x*30}deg)"><i>▲</i><b dir="ltr">${i===fk?'CORECTED':'CORRECTED'}</b></div><small>ملف ${names[i]}</small></div>`).join('')}</div>`,'السهم يشير إلى أعلى الختم'),
   hear:say('إملاء K. Adler. رتبوا الملفات:',...o.map(i=>'ملف '+names[i])),
   rec:doc('الملفات المختومة',`<p>خمسة ملفات خُتمت، وأربعة فقط سُجلت.</p>${ul(r.shuf(names).map(x=>'ملف '+x))}`),
   know:plq('K. ADLER','',`زاوية كل ختم رقم. طريقة قراءتها مرسومة ${WL}. الكلمة الرسمية تُكتب بحرفي R.`)},
   lock:{type:'digits',len:4,label:'خزنة Adler'},sol:o.filter(i=>i!==fk).map(i=>h[i]).join(''),fail:'light',
   hints:['اقرؤوا الكلمة داخل كل ختم حرفًا حرفًا.','الختم المكتوب CORECTED مزيف. احذفوه من الترتيب.',`ملف ${names[fk]} مزيف.`]}}});
puzzle('3.8',{kind:'var',star:4,room:'microfilm',title:'الميكروفيلم',frag:['20:20','قائمة الأطفال: VALE, N.'],
 intro:'آلاف الإطارات، وقائمة أطفال في إطار واحد منها.',
 gen(r){const y=r.i(1998,2004),m=r.i(1,12),o=r.i(2,9)*(r.chance(.5)?1:-1),f=(y-1990)*12+m;
  return{wall:['الإطار =','(السنة − 1990) × 12 + الشهر'],ev:{see:scr(`<div class="neg"><span>${L(pad(m)+' / '+y)}</span></div>`,'الصورة السالبة على القارئ'),
   hear:say('نقرات البكرة.',{k:1},{k:1},{k:1},`عدّاد البكرة ${o>0?'متقدم':'متأخر'} ${Math.abs(o)} إطارات`,'أدخل ما يعرضه العدّاد، لا رقم الإطار.'),
   rec:doc('بطاقة الفهرس',`<p>رقم الإطار يُحسب من السنة والشهر. المعادلة ${WL}.</p>`),
   know:plq('MICROFILM','NEGATIVES ARE MIRRORED','الصورة السالبة معكوسة، وتُقرأ في المرآة. المكتوب: الشهر ثم السنة. المتقدم يعرض رقمًا أكبر من الإطار الحقيقي.')},
   lock:{type:'digits',len:3,label:'قراءة العدّاد (3 خانات)'},sol:pad(f+o,3),fail:'count',won:'VALE, N. — العمر 7 — الحالة: ████',
   hints:['اقرؤوا التاريخ في المرآة أولًا.','احسبوا رقم الإطار، ثم أضيفوا أو اطرحوا خطأ العدّاد.',`رقم الإطار الحقيقي ${f}.`]}}});
