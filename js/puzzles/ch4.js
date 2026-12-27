import {puzzle,WL,range,pad,L,ORD,LET,scr,doc,plq,note,tb,ul,svg,sym,say} from '../kit.js';
puzzle('4.1',{kind:'anchor',star:4,room:'stage',title:'إعادة التمثيل',frag:['21:38','خمس علامات على المسرح. ظلّ بحجم طفلة على الخامسة.'],
 intro:'خمس علامات على الأرض. قفوا حيث وقف الأطفال، بترتيب وقوفهم.',
 gen(r){const m=r.shuf([1,2,3,4,5]),o=r.shuf([0,1,2,3]),j=r.pick([0,1,2]);
  const hw=r.sample([0,1,2,3],2).sort();return{wall:hw.map(i=>`الشاهد ${i+1} وقف على ${m[i]}`),ev:{see:scr(svg(400,150,`<rect width="400" height="150" fill="#171310"/>${range(1,5).map(p=>`<ellipse cx="${p*70-10}" cy="128" rx="24" ry="7" fill="none" stroke="#c99a5b"/><text x="${p*70-10}" y="146" fill="#c99a5b" font-size="11" text-anchor="middle">${p}</text>${m[4]===p?`<path d="M${p*70-20} 122v-34a10 10 0 0 1 20 0v34z" fill="#000" stroke="#3a2a1a"/><circle cx="${p*70-10}" cy="72" r="9" fill="#000"/>`:`<path d="M${p*70-26} 122v-60a16 16 0 0 1 32 0v60z" fill="#050505"/><circle cx="${p*70-10}" cy="34" r="13" fill="#050505"/>`}`).join('')}`,'direction:ltr'),'من نافذة المراقبة: ظلال على الجدار، وأحدها أقصر'),
   hear:say('الجلسة 000.',...o.map((w,i)=>`${['أولًا','ثانيًا','ثالثًا','رابعًا'][i]}: الشاهد ${w+1} إلى علامته`),{child:1,s:'وأنا؟ أين أقف؟'}),
   rec:doc('مخطط المسرح',tb(['الشاهد','العلامة كما يراها المراقب'],[0,1,2,3].map(w=>[L('W-0'+(w+1)),hw.includes(w)?WL:m[w]]))),
   know:plq('R11','NEVER STAND WHERE A WITNESS STOOD','المخطط والنافذة من جهة المراقب. من يقف على المسرح يرى العلامات معكوسة: الأولى هي الخامسة.')},
   lock:{type:'seq',len:4,cols:5,items:range(1,5).map(i=>'علامة '+i),ids:range(1,5),label:'العلامات كما تراها من على المسرح'},sol:o.map(w=>6-m[w]).join('-'),fail:'count',won:'العلامة الخامسة فارغة. عليها ظل بلا صاحب.',
   hints:['الترتيب من السمع، والمواضع من السجل.','اطرحوا كل موضع من 6، لأنكم في الجهة المقابلة.',`أول علامة هي ${6-m[o[0]]}.`]}}});
const SEG={0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcdfg'},SP={a:[0,0,1,0],b:[1,0,1,1],c:[1,1,1,2],d:[0,2,1,2],e:[0,1,0,2],f:[0,0,0,1],g:[0,1,1,1]};
puzzle('4.2',{kind:'anchor',last:1,star:4,room:'kids',title:'رسومات الأطفال',frag:['21:41','رسمة أرنب، وتحتها اسم: Nora.'],
 intro:'خطوط على الجدران لا معنى لها، إلا لمن ينظر من ارتفاع طفل.',
 gen(r){const CO=[['أحمر','#d2503f'],['أزرق','#4b86d6'],['أصفر','#d9b63f'],['أخضر','#5aa865']],dg=CO.map(()=>r.i(0,9)),ang=CO.map(()=>r.i(-4,4)*10),o=r.shuf([0,1,2,3]),kid=r.shuf(['سامي','ليلى','عمر','دينا']);
  const hw=r.sample([0,1,2,3],2);return{wall:hw.map(i=>({sq:CO[i][1],t:kid[i]})),ev:{see:v=>({html:scr(`<div class="kids"></div><label>ارتفاع العين <b id="kh">1.6</b> م<input type="range" id="ks1" min="60" max="170" value="160"></label><label>زاوية الوقوف <b id="ka">0</b>°<input type="range" id="ks2" min="-50" max="50" step="10" value="0"></label>`,v.c?'جدار الأطفال. هناك طفل خامس في الرسمة الآن.':'جدار الأطفال'),mount(el){const q=s=>el.querySelector(s),dr=()=>{const h=+q('#ks1').value,a=+q('#ks2').value;q('#kh').textContent=(h/100).toFixed(1);q('#ka').textContent=a;q('.kids').innerHTML=CO.map((c,k)=>svg(90,120,[...SEG[dg[k]]].map((s,i)=>{const [x,y,X,Y]=SP[s],e=(h-100)*.5,b=(a-ang[k])*.6,sx=((i*37+k*17)%7-3)/3,sy=((i*23+k*11)%5-2)/2,dx=e*sx+b*(i%2?1:-1),dy=e*sy+b*((i%3)-1);return`<line x1="${25+x*40+dx}" y1="${18+y*40+dy}" x2="${25+X*40+dx}" y2="${18+Y*40+dy}" stroke="${c[1]}" stroke-width="7" stroke-linecap="round"/>`}).join(''))).join('')+(v.c?svg(60,120,'<circle cx="30" cy="50" r="12" fill="none" stroke="#b9b1a0" stroke-width="3"/><path d="M30 62v30M16 74h28M30 92l-9 20M30 92l9 20M24 40l-4-24M36 40l4-24" stroke="#b9b1a0" stroke-width="3"/>'):'')};el.addEventListener('input',dr);dr()}}),
   hear:say('صندوق الموسيقى. الترتيب:',...o.flatMap((i,k)=>[{b:[523,587,659,784][k]},kid[i]])),
   rec:doc('دفتر حضور الأطفال',tb(['الطفل','لون القلم'],kid.map((k,i)=>[k,hw.includes(i)?WL:CO[i][0]]))),
   know:doc('ملاحظة بخط Elena','<p class="handw">الأطفال يرون من حيث يقفون. متر واحد من الأرض، وكل رسمة لها زاويتها.</p>')},
   lock:{type:'digits',len:4,label:'خزانة الأطفال'},sol:o.map(i=>dg[i]).join(''),fail:'light',
   after:{key:'file5',q:'في الخزانة أربعة ملفات بأسمائكم أنتم: W-01 إلى W-04. والخامس فيه رسمة أرنب فقط، وكلمة Nora.',opts:['خذوا ملف W-05','اتركوه مكانه']},
   hints:['خفّضوا ارتفاع العين إلى متر واحد.','كل رسمة تكتمل من زاوية مختلفة. حرّكوا الزاوية ببطء.',`أول رقم باللون ال${CO[o[0]][0]}.`]}}});
const trace=(ms,W,H,y0)=>{let x=-1,y=y0,dx=1,dy=0,p=[[x,y]];for(let k=0;k<60;k++){x+=dx;y+=dy;p.push([x,y]);if(x<0||y<0||x>=W||y>=H)return{end:[x,y],p};const m=ms.find(q=>q.x===x&&q.y===y);if(m){if(m.o==='/')[dx,dy]=[-dy,-dx];else[dx,dy]=[dy,dx]}}return{end:null,p}};
puzzle('4.3',{kind:'var',star:4,room:'mirrors',title:'غرفة المرايا',frag:['21:28','شعاع واحد مرّ على خمس مرايا.'],
 intro:'أديروا المرايا حتى يصل الشعاع إلى الحساس، دون أن يلمس عين أحد.',
 gen(r){const W=6,H=5;let ms,y0,sols,tgt,init;do{const cs=r.sample(range(0,W*H-1),7);ms=cs.map(c=>({x:c%W,y:Math.floor(c/W)}));y0=r.i(0,H-1);init=ms.map(()=>r.i(0,1));const all=range(0,127).map(m=>{const o=ms.map((q,i)=>({...q,o:m>>i&1?'/':'\\'}));return{m,t:trace(o,W,H,y0)}}).filter(a=>a.t.end&&a.t.p.filter(p=>ms.some(q=>q.x===p[0]&&q.y===p[1])).length>=4);if(!all.length){sols=0;continue}tgt=r.pick(all).t.end;sols=1}while(!sols||tgt[0]===-1);
  const ok=a=>{const o=ms.map((q,i)=>({...q,o:a[i]==='1'?'/':'\\'})),e=trace(o,W,H,y0).end;return!!e&&e[0]===tgt[0]&&e[1]===tgt[1]};
  const side=tgt[0]>=W?`الجدار الأيمن، الصف ${tgt[1]+1}`:tgt[1]<0?`الجدار الأعلى، العمود ${tgt[0]+1}`:`الجدار الأسفل، العمود ${tgt[0]+1}`;
  const grid=(st,beam)=>svg(W*50+60,H*50+60,`<g transform="translate(30,30)">${range(0,W*H-1).map(c=>`<rect x="${c%W*50}" y="${Math.floor(c/W)*50}" width="50" height="50" fill="#0c1216" stroke="#22303a"/>`).join('')}${beam?`<polyline points="${trace(ms.map((q,i)=>({...q,o:st[i]==='1'?'/':'\\'})),W,H,y0).p.map(([x,y])=>`${x*50+25},${y*50+25}`).join(' ')}" fill="none" stroke="#ff6a55" stroke-width="3"/>`:''}${ms.map((q,i)=>{const X=q.x*50+25,Y=q.y*50+25;return`<g data-m="${i}" style="cursor:pointer"><rect x="${X-25}" y="${Y-25}" width="50" height="50" fill="transparent"/><path d="${st[i]==='1'?`M${X-15} ${Y+15}L${X+15} ${Y-15}`:`M${X-15} ${Y-15}L${X+15} ${Y+15}`}" stroke="#bfe3f5" stroke-width="5"/><text x="${X+12}" y="${Y+22}" font-size="10" fill="#7fa8c9">${i+1}</text></g>`}).join('')}<path d="M-26 ${y0*50+15}l18 10-18 10z" fill="#ff6a55"/></g>`,'direction:ltr');
  let sol='';for(let m=0;m<128;m++){const a=range(0,6).map(i=>m>>i&1).join('');if(ok(a)){sol=a;break}}
  return{wall:['مرآة  /  : من اليسار إلى أعلى','مرآة  \\  : من اليسار إلى أسفل'],ev:{see:scr(grid(init,1),'الغبار يكشف الشعاع في الوضع الأول للمرايا'),
   hear:say({b:900},`الحساس يصفر عند ${side}`),
   rec:doc('مخطط الغرفة',`<p>سبع مرايا، وكل مرآة لها وضعان. الصفوف من أعلى إلى أسفل، والأعمدة من اليسار إلى اليمين.</p>`),
   know:plq('OPTICS','ANGLE IN = ANGLE OUT',`المرآة تلفّ الشعاع ربع دورة. اتجاه كل وضع ${WL}.`)},
   lock:{type:'custom',label:'أديروا المرايا',mount(el,set){const st=init.map(String);const d=()=>{el.innerHTML=grid(st,0);set(st.join(''))};el.onclick=e=>{const g=e.target.closest('[data-m]');if(g){const i=g.dataset.m;st[i]=st[i]==='1'?'0':'1';d()}};d()}},sol,check:ok,fail:'light',
   hints:['السمع يحدد مكان الحساس. ارجعوا منه إلى الوراء.','تتبعوا الشعاع مربعًا مربعًا. كل مرآة تلفّه تسعين درجة.',`وضع صحيح ممكن: المرآة 1 على ${sol[0]==='1'?'/':'\\'}.`]}}});
const MOR={A:'.-',B:'-...',C:'-.-.',D:'-..',E:'.',F:'..-.',G:'--.',H:'....',K:'-.-',L:'.-..',M:'--',N:'-.',O:'---',R:'.-.',S:'...',T:'-',U:'..-',V:'...-',W:'.--'};
puzzle('4.4',{kind:'var',star:5,room:'silent',title:'الغرفة الصامتة',frag:['21:44','في الغرفة الصامتة تكلّم أحدهم بالضوء.'],
 intro:'لا صوت هنا. الضوء وحده يتكلم.',
 gen(r){const K=Object.keys(MOR),w=range(0,4).map(()=>r.pick(K)),rev=r.chance(.5),sent=rev?[...w].reverse():w;const T=[];let t=.8;for(const c of sent){for(const q of MOR[c]){const d=q==='.'?.25:.75;T.push([t,t+d]);t+=d+.25}t+=1.1}const tot=t+1.5;
  return{wall:['نبضة واحدة: اقرأ من أول رمز','نبضتان: اقرأ من الآخر'],ev:{see:{html:scr('<div class="mlamp"></div><p>وميض مصباح خلف زجاج مضبّب. الوقفة الطويلة تفصل بين الرموز.</p>','النافذة'),mount(el){const t0=performance.now(),l=el.querySelector('.mlamp'),id=setInterval(()=>{if(!el.isConnected)return clearInterval(id);const t=(performance.now()-t0)/1000%tot;l.classList.toggle('on',T.some(([a,b])=>t>=a&&t<b))},30)}},
   hear:say({x:1},{b:90},...(rev?[{q:.3},{b:90}]:[]),{x:1},{s:rev?'(نبضتان)':'(نبضة واحدة)',mute:1}),
   rec:doc('جدول مورس',`<div class="morse" dir="ltr">${K.map(k=>`<span><b>${k}</b> ${MOR[k].replace(/\./g,'•').replace(/-/g,'—')}</span>`).join('')}</div>`),
   know:doc('ملاحظة',note(`في الغرفة الصامتة تكلّم بالضوء. عدّ النبضات قبل الصمت، ومعناها ${WL}.`))},
   lock:{type:'text',len:5,label:'الرموز الخمسة'},sol:w.join(''),fail:'light',
   hints:['النبضات التي تسبق الصمت مهمة.','ومضة قصيرة نقطة، وطويلة شرطة.',`أول حرف في الجواب ${w[0]}.`]}}});
puzzle('4.5',{kind:'var',star:4,room:'lamps',title:'الأضواء الخمسة',frag:['21:36','خمس لمبات. الخامسة لا تضيء لأحد.'],
 intro:'الرقم لا يظهر إلا حين تُضاء لمبتان متجاورتان وحدهما.',
 gen(r){const n=range(0,2).map(()=>r.i(10,99)),lab=r.shuf([0,1,2,3,4]),o=r.shuf([0,1,2]),f=[0,1,2].map(i=>220+o.indexOf(i)*180);
  return{wall:['من أخفض نغمة','إلى أعلى نغمة'],ev:{see:{html:scr('<div class="wall5"></div><div class="row sw"></div>','جدار الظلال. المفاتيح علاماتها مختلطة'),mount(el){const on=[0,0,0,0,0],w=el.querySelector('.wall5'),s=el.querySelector('.sw');s.innerHTML=lab.map((x,i)=>`<button data-i="${i}">مفتاح ${LET[i]}</button>`).join('');const d=()=>{const L5=on.map((x,i)=>x?i:-1).filter(i=>i>=0),p=L5.length===2&&L5[1]-L5[0]===1?L5[0]:-1;w.innerHTML=`<div class="row">${on.map((x,i)=>`<i class="lamp ${x?'on':''}"></i>`).join('')}</div><div class="shadow">${L5.length===5?'انقطع الضوء':p===3?'ظل طفلة':p>=0?n[p]:'ظلال بلا شكل'}</div>`;[...s.children].forEach((b,i)=>b.classList.toggle('sel',!!on[lab[i]]))};s.onclick=e=>{const b=e.target.closest('button');if(!b)return;on[lab[b.dataset.i]]^=1;d()};d()}},
   hear:say('طنين اللمبات من الأخفض إلى الأعلى:',...o.flatMap(i=>[{b:f[i]},`زوج يبدأ باللمبة ${i+1}`])),
   rec:doc('لوحة المفاتيح',`<p>اللمبات مرقمة على الجدار من اليمين: 1 إلى 5. علامات المفاتيح نُزعت، ولا أحد أعادها إلى مكانها.</p>`),
   know:plq('R05','KEEP THE LIGHTS ON IN ROOMS WITH FIVE CHAIRS',`الرقم يظهر للمبتين متجاورتين فقط. الترتيب يتبع النغمة، واتجاهه ${WL}. اللمبة الخامسة ليست لكم.`)},
   lock:{type:'digits',len:6,label:'ثلاثة أرقام من خانتين'},sol:o.map(i=>n[i]).join(''),fail:'light',
   hints:['جربوا مفتاحًا واحدًا كل مرة لتعرفوا لمبته.','ثلاثة أزواج تعطي أرقامًا: 1 و2، ثم 2 و3، ثم 3 و4.',`الرقم الأول يأتي من الزوج الذي يبدأ باللمبة ${o[0]+1}.`]}}});
puzzle('4.6',{kind:'var',star:5,room:'blackbox',title:'الصندوق الأسود',frag:['21:46','فُتحت فتحة الصيانة M-3. لم يسجلها أحد.'],
 intro:'خمسة دخلوا، وأربعة خرجوا. الأبواب لا تكذب، لكنها لا تعرف كل المخارج.',
 gen(r){const out=[r.i(48,52)];while(out.length<4)out.push(out[out.length-1]+r.i(1,2));const k=r.i(2,9),fast=r.pick([3,4,6,7]),D=r.sample([1,2,4,5,6,7],4),last=r.pick([8,9]),t=42+k;
  return{wall:[`M-3 خلف الباب ${last}`,`M-4 خلف الباب ${17-last}`],ev:{see:scr(tb(['ساعة الأبواب','الحدث'],[...out.map((m,i)=>[L('21:'+pad(m+fast)),`خروج من الباب ${D[i]}`]),[L('21:'+pad(42+fast)),`انقطاع الكهرباء`]].sort((a,b)=>a[0]>b[0]?1:-1)),'سجل الأبواب'),
   hear:say('لاسلكي ليلة الحادثة.',{x:1},'Reed: معي الطفلة.',`مرّت ${k} دقائق على انقطاع الكهرباء`,`نحن خلف الباب ${last}`,'لن نمر على أي قارئ.'),
   rec:doc('مخطط الفتحات',tb(['الفتحة','تقع خلف'],r.shuf([['M-1','الباب 2'],['M-2','الباب 5'],['M-3','الباب '+last],['M-4','الباب '+(17-last)]]).map(x=>[L(x[0]),/3|4/.test(x[0])?WL:x[1]]))),
   know:plq('GATE LOG','5 IN / 4 OUT','انقطعت الكهرباء الساعة 21:42 بتوقيت المنشأة. ساعة الأبواب ليست مضبوطة عليها. الأبواب لا تسجل إلا الخروج، والفتحات بلا قارئ.')},
   lock:{type:'digits',len:5,label:'رقم الفتحة ثم وقت الخروج (HHMM)'},sol:'321'+pad(t),fail:'light',won:'الخروج الخامس: 21:'+pad(t)+' عبر M-3.',
   hints:['الخروج الخامس غير موجود في سجل الأبواب.','الوقت المطلوب بتوقيت المنشأة: 21:42 زائد ما قاله Reed.','رقم الفتحة 3.']}}});
puzzle('4.7',{kind:'var',star:4,room:'exam',lie:1,title:'اختبار بطاقة الشاهد',frag:['22:30','سُئل أربعة أطفال: كم كنتم؟ قالوا: أربعة.'],
 intro:'ثلاثة أسئلة عن الحادثة. الإجابة المعتمدة والإجابة الصحيحة ليستا شيئًا واحدًا.',
 gen(r){const Q=[['لون معطف المرأة',['أبيض','رمادي','أسود']],['عدد الكراسي',['أربعة','خمسة','ستة']],['من أطفأ النور',['Voss','Reed','Elena']]],tr=[0,1,0],q=r.i(0,2),oth=tr.map((t,i)=>{let x;do x=r.i(0,2);while(x===t);return x}),ap=tr.map((t,i)=>i===q?oth[i]:t);
  const one=(k)=>Q.map((x,i)=>x[1][i===q?(k===0?tr[i]:ap[i]):(i===(q+1)%3&&k===3)?oth[i]:tr[i]]);const t=k=>tb(['السؤال','الجواب'],Q.map((x,i)=>[x[0],L(one(k)[i])]));
  const ts=tr.join('-'),as=ap.join('-');
  return{wall:['ورقة طفل',...Q.map((x,i)=>`${x[0]}؟ ${one(3)[i]}`)],ev:{see:scr(t(0),'صورة من ليلة الحادثة، غير مختومة'),hear:say('الفاحص يقرأ:',...Q.map((x,i)=>`${x[0]}؟ ${one(1)[i]}`)),rec:doc('الإجابات المعتمدة',t(2),'CORRECTED'),
   know:doc('شهادة رابعة',`<p>كتبها طفل ${WL}.</p>`)+plq('EXAM','AGREED IS APPROVED','الشهادة المعتمدة هي التي يتفق عليها أكثر الشهود. الصورة لا تصوّت، لكنها لا تكذب.')},
   lock:{type:'assign',rows:Q,label:'أجيبوا عن الأسئلة الثلاثة'},sol:as,check:a=>a===as||a===ts,bonus:a=>a===ts,fail:'count',
   hints:['رتبوا إجابات الشهادات الأربع في جدول.','إجابة الأغلبية تفتح الباب. وإجابة الصورة غير المختومة تفتحه أيضًا، وتمحو فجوة.',`الخلاف على سؤال: ${Q[q][0]}.`]}}});
const OB=[['لمبات',[4,3,5]],['باب',['أبيض','أحمر','مفتوح']],['ساعة',['10:14','21:42','بلا عقارب']],['لوحة',['R03','R01','فارغة']],['كرسي',['واحد','لا يوجد','مقلوب']]];
const cor=(st,label)=>svg(230,150,`<rect width="230" height="150" fill="#0b1013"/><path d="M0 0l75 45v60L0 150zM230 0l-75 45v60l75 45z" fill="#26313a"/><path d="M0 150l75-45h80l75 45z" fill="#141b20"/><rect x="75" y="45" width="80" height="60" fill="#1b242a"/><rect x="100" y="58" width="30" height="47" fill="${['#c9ced0','#b8231b','#000'][st[1]]}"/>${range(1,OB[0][1][st[0]]).map(i=>`<ellipse cx="115" cy="${i*9}" rx="${26-i*3}" ry="2.4" fill="#e9f3f8"/>`).join('')}<circle cx="42" cy="58" r="12" fill="#d9d5c6"/>${st[2]===2?'':st[2]?'<path d="M42 58l-7-6M42 58l3 9" stroke="#111" stroke-width="2"/>':'<path d="M42 58l-7-5M42 58l9-2" stroke="#111" stroke-width="2"/>'}<rect x="172" y="50" width="34" height="22" fill="#8a969c"/><text x="189" y="65" font-size="12" text-anchor="middle" fill="#111">${['R03','R01',''][st[3]]}</text>${st[4]===1?'':`<g transform="translate(168,104)${st[4]===2?' rotate(180 12 14)':''}"><path d="M4 0v28M4 14h16v14" stroke="#c99a5b" stroke-width="4" fill="none"/></g>`}<text x="8" y="144" fill="#7fa8c9" font-size="11">${label}</text>`,'direction:ltr');
puzzle('4.8',{kind:'var',star:4,room:'loop',title:'الممر المتكرر',frag:['21:50','الممر نفسه مرّ خمس مرات. مرة منها كان مختلفًا.'],
 intro:'الممر يعيد نفسه خمس مرات. كل واحد منكم يرى فيه شيئًا مختلفًا.',
 gen(r,{n}){const ab=range(0,4).map(()=>r.chance(.55)?[r.i(0,4),r.i(1,2),r.i(0,3)]:null);if(!ab.some(x=>x))ab[2]=[1,1,1];if(ab.every(x=>x))ab[3]=null;
  return{wall:['غريب عند واحد؟ ارجعوا كلكم','لا أحد يرى غريبًا؟ تقدّموا'],all:['see'],ev:{see:v=>scr(`<div class="row">${ab.map((a,i)=>{const s=[0,0,0,0,0];if(a&&(v.n<2||a[2]%v.n===v.p))s[a[0]]=a[1];return cor(s,`LOOP ${i+1}`)}).join('')}</div>`,'ما تراه أنت في الدورات الخمس'),
   hear:say('GUIDE:',...range(1,5).map(i=>`الدورة ${i}`),'الجميع يرى الشيء نفسه. دائمًا.'),
   rec:doc('صورة مرجعية للممر الطبيعي',cor([0,0,0,0,0],'REFERENCE')),
   know:plq('LOOP PROTOCOL','',`متى تتقدمون ومتى ترجعون؟ القاعدة ${WL}.`)},
   lock:{type:'assign',rows:range(1,5).map(i=>['الدورة '+i,['تقدّموا','ارجعوا']]),label:'قراركم في كل دورة'},sol:ab.map(a=>a?1:0).join('-'),fail:'count',
   hints:['كل لاعب يقارن دوراته بالصورة المرجعية ويصف الفرق.','شذوذ واحد عند أي لاعب يكفي للرجوع.',`عدد دورات الرجوع ${ab.filter(x=>x).length}.`]}}});
