import {puzzle,WL,range,pad,L,ORD,LET,PUZZLES,scr,doc,plq,note,tb,ul,svg,sym,say} from '../kit.js';
const AZ=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
export const RULES={R01:['WHAT THE WITNESSES AGREE ON BECOMES THE RECORD','ما يتفق عليه الشهود يصبح هو السجل'],R02:['ANSWER WHEN YOUR NAME IS CALLED. ONLY ONCE.','أجب حين يُنادى اسمك، مرة واحدة'],R03:['DOORS MARKED IN RED ARE NOT DOORS.','الباب الأحمر ليس بابًا'],R04:['IF YOU HEAR YOUR OWN VOICE, DO NOT ANSWER IT.','لا تردّ على صوتك'],R05:['KEEP THE LIGHTS ON IN ROOMS WITH FIVE CHAIRS.','أبقِ النور في غرفة الكراسي الخمسة'],R06:['DO NOT COUNT THE PARTICIPANTS ALOUD.','لا تعدّ المشاركين بصوت عالٍ'],R07:['THE PHONE RINGS ONCE. ANSWER ON THE SECOND RING.','الهاتف يرن مرة؛ أجب في الرنة الثانية'],R08:['A PARTICIPANT WHO IS REASSIGNED WILL BE RETURNED.','من يُنقل سيعود'],R09:['RECORDS ARE ALWAYS CORRECT.','السجلات صحيحة دائمًا'],R10:['CLOCKS IN MERIDIAN SHOW THE DATE, NOT THE TIME.','الساعة تعرض التاريخ لا الوقت'],R11:['NEVER STAND WHERE A WITNESS STOOD.','لا تقف حيث وقف شاهد'],R12:['WHEN THE COUNT IS WRONG, DO NOT CORRECT IT.','إذا أخطأ العدّ فلا تصححه']};
puzzle('5.1',{kind:'anchor',star:4,room:'stations',title:'المحطات الخمس',frag:['22:45','خمس محطات في غرفة التحكم. الخامسة تعمل.'],
 intro:'المحطات تسأل عنكم أنتم: ماذا فعلتم الليلة؟ والخامسة تسأل عن شخص لم يكن هنا.',
 gen(r,{facts={}}){const S=(facts.solved||[]).filter(i=>PUZZLES[i]),Q=[],A=[],tt=i=>PUZZLES[i].title,all=Object.keys(PUZZLES);
  for(const c of r.shuf([1,2,3,4]).slice(0,2)){const s=S.filter(i=>+i[0]===c),x=s[0]||c+'.1',o=r.shuf([x,...r.sample(all.filter(i=>i[0]==c&&i!==x),2)]);Q.push([`أول لغز حللتموه في الفصل ${c}`,o.map(tt)]);A.push(o.indexOf(x))}
  const d=facts.door??0;Q.push(['قراركم أمام الباب الذي لم يوجد',['افتحوه','ارفضوا','ابحثوا عن طريق آخر']]);A.push(d);
  const w=facts.taken||[],dn=facts.names||['W-01'];const o=dn.map((x,i)=>x);o.push('لا أحد');Q.push(['أول من نُقل إلى الجناح الهادئ',o]);A.push(w.length?w[0]:o.length-1);
  Q.push([L('W-05')+': ماذا قال لكم الشاهد الخامس الليلة؟',r.shuf(['لا تعدّونا','لم يكن هناك أحد','اتركوا النور'])]);A.push(Q[4][1].indexOf('لم يكن هناك أحد'));
  return{wall:['المحطة الخامسة تكذب','هل سمعتم أحدًا فعلًا؟'],ev:{see:scr(ul(Q.map(q=>q[0].replace(/؟$/,'')+'؟')),'شاشات المحطات'),hear:say('GUIDE:','أجيبوا بما حدث، لا بما كُتب.','السجل ينصحكم بهذه الإجابات:',...Q.map((q,i)=>`${ORD[i]}: ${q[1][(A[i]+1)%q[1].length].replace(/<[^>]+>/g,'')}`)),
   rec:doc('شظايا هذه الليلة',S.length?ul(range(1,4).map(c=>`الفصل ${c}: ${S.filter(i=>+i[0]===c).slice(1).map(tt).join('، ')||'لا شيء'}<br><small>حُلّ قبلها: ████</small>`)):'<p>لا شظايا.</p>'),
   know:doc('دفترك',`<p>لا أحد غيرك يعرف ما فعلته الليلة. GUIDE يقرأ من سجل مصحح.</p><p>نصيحة عن المحطة الخامسة ${WL}.</p>`)},
   lock:{type:'assign',rows:Q,label:'أجيبوا في المحطات الخمس'},sol:A.join('-'),fail:'light',
   hints:['الإجابات من ذاكرتكم، ومن دفتر كل واحد فيكم.','كل ما ينصح به GUIDE هنا خطأ.','المحطة الخامسة: لم يكن هناك أحد.']}}});
puzzle('5.2',{kind:'anchor',last:1,star:5,room:'plaque',title:'القاعدة الأولى',frag:['23:59','كُتبت القاعدة الأولى قبل الجلسة الأولى.'],
 intro:'اللوحة الأولى كانت فارغة طوال الليلة. رموز أبواب الفصول تملأ كلماتها.',
 gen(r,{codes}){const good=['يتفق','الشهود','يصبح','هو','السجل'],W=r.shuf([...good,'يختلف','الأطباء','يُمحى','ليس','الحقيقة']),C=(codes&&codes.length>=4?codes:['1234','5678','9012','3456']).slice(0,4),dig=C.map(c=>[...c].reduce((a,b)=>a+ +b,0)%10);dig.push(dig.reduce((a,b)=>a+b,0)%10);
  // رقم كل كلمة = رقم الفصل + إزاحة ثابتة لكل فراغ مكتوبة في لوحة المعرفة
  const add=good.map((g,i)=>(W.indexOf(g)-dig[i]+10)%10);
  const hw=r.sample([0,1,2,3,4],2).sort();return{wall:hw.map(i=>`الفراغ ${i+1}: أضف ${add[i]}`),ev:{see:scr('<p class="rule1">ما <b>[1]</b> عليه <b>[2]</b> <b>[3]</b> <b>[4]</b> <b>[5]</b>.</p>','اللوحة R01'),
   hear:say({child:0,s:'Elena: كتبتها قبل أول جلسة.'},'Elena: لم أقصد أن تكون قانونًا.','Elena: كنت أصف ما نفعله ببعضنا.'),
   rec:doc('رموز أبواب الفصول',tb(['الفصل','الرمز'],C.map((c,i)=>[i+1,L(c)]))+tb(['الفراغ',...range(1,5)],[['أضف',...add.map((a,i)=>hw.includes(i)?WL:a)]])),
   know:doc('الكلمات المرقمة',`<ol start="0" class="words">${W.map((w,i)=>`<li>${i} — ${w}</li>`).join('')}</ol><p>لكل فراغ من 1 إلى 4: اجمع أرقام رمز الفصل، وأضف رقم الفراغ، وخذ خانة الآحاد. الفراغ الخامس: اجمع آحاد مجاميع الفصول الأربعة بدل الرمز.</p>`)},
   lock:{type:'assign',rows:range(1,5).map(i=>['الفراغ '+i,W]),label:'أكملوا القاعدة الأولى'},sol:good.map(g=>W.indexOf(g)).join('-'),fail:'count',won:'WHAT THE WITNESSES AGREE ON BECOMES THE RECORD',
   hints:['كل فصل مررتم به يعطي كلمة واحدة.','آحاد (مجموع أرقام رمز الفصل + رقم الجدول) هو رقم الكلمة.','الكلمة الأولى: يتفق.']}}});
puzzle('5.3',{kind:'var',star:4,room:'ring',lie:1,title:'حلقة القواعد',frag:['23:05','بعض القواعد خُرقت الليلة. GUIDE خرق أكثرها.'],
 intro:'اثنتا عشرة قاعدة. أضيئوا ما صمد منها، واتركوا ما خُرق.',
 gen(r){const EV={R02:'أجاب W-03 عن اسمه مرتين',R03:'مرّ أحدهم من باب أحمر، فوجد غرفة',R04:'ردّ W-01 على صوته في الإنتركم',R05:'أُطفئ النور في القاعة B وفيها خمسة كراسي',R06:'قيل للمصعد "خمسة" بصوت عالٍ فتحرك',R07:'أُجيب عن الهاتف من أول رنة',R08:'نُقل مشارك ولم يعد',R09:'وُجد سطر كاذب في سجل مختوم',R10:'ساعة عرضت 21:42، ولا يوجد شهر بهذا الرقم',R11:'وقف W-02 على علامة شاهد',R12:'ضُبط العدّاد من 4 إلى 5'},K=Object.keys(EV),br=r.sample(K,r.i(3,5)),lie=r.pick(K.filter(k=>!br.includes(k))),neu=['فُتح باب الأرشيف','عادت الكهرباء إلى المطبخ','سُجلت خمسة أصوات في الممر'];
  const ok=['R01',...K].map((k,i)=>br.includes(k)?0:i+1).filter(x=>x);
  return{wall:['رأيتُ هذا أيضًا',EV[br[0]]],ev:{see:scr(`<div class="ring">${['R01',...K].map(k=>`<i>${k}</i>`).join('')}</div>`,'حلقة من اثنتي عشرة لمبة'),
   hear:say('GUIDE:',`القاعدة ${+lie.slice(1)} خُرقت أيضًا. ثقوا بي.`,'القاعدة الأولى لا تُخرق.'),
   rec:doc('دفتر الجلسة',ul(r.shuf([...br.slice(1).map(k=>EV[k]),...neu.slice(0,2)]))+`<p>وحدث أخير ${WL}.</p>`),
   know:plq('PROTOCOL','',`<span class="rules">${Object.entries(RULES).slice(1).map(([k,v])=>`<span><b>${k}</b> ${v[1]}</span>`).join('')}</span>`)},
   lock:{type:'pick',multi:1,cols:4,items:['R01',...K],ids:range(1,12),label:'أضيئوا القواعد التي صمدت'},sol:ok.join('-'),fail:'light',
   hints:['قارنوا كل حدث في الدفتر بنص القواعد.','ما يقوله GUIDE لا يظهر في الدفتر. الدفتر هو الحكم هنا.',`عدد القواعد التي خُرقت ${br.length}.`]}}});
puzzle('5.4',{kind:'var',star:5,room:'terminals',lie:1,title:'التصويت المزوَّر',frag:['23:20','أربعة صوّتوا. الشاشة عدّت خمسة أصوات.'],
 intro:'تجربة تصويت أعطت خمسة أصوات. اقطعوا كابل الطرفية التي لا يجلس أمامها أحد.',
 gen(r){const fk=r.i(0,4),R=[];for(let k=0;k<3;k++){const o=r.shuf(range(0,4).filter(i=>i!==fk)),t=Array(5);let x=r.i(3,6);for(const i of o){t[i]=x;x+=r.i(1,4)}t[fk]=Math.max(...o.map(i=>t[i]))+2;R.push(t)}const cb=r.shuf(range(0,4)),C=['#d2503f','#4b86d6','#d9b63f','#5aa865','#b9b1a0'];
  return{wall:['الوهمية تصوّت بعد الجميع','بثانيتين بالضبط'],ev:{see:scr(tb(['الطرفية',...R.map((_,i)=>'جولة '+(i+1))],range(0,4).map(i=>[LET[i],...R.map(t=>L('00:'+pad(t[i])))])),'وقت وصول كل صوت'),
   hear:say('ثلاث جولات.',{k:1},{k:1},{k:1},{k:1},{q:1.4},{k:1},'النقرة الأخيرة أخفت من البقية. كل مرة.'),
   rec:doc('مخطط الكابلات',svg(400,190,range(0,4).map(i=>{const x=40+i*80,X=40+cb[i]*80;return`<path d="M${x} 28C${x} 100 ${X} 80 ${X} 160" stroke="${C[i]}" stroke-width="4" fill="none"/><text x="${x}" y="18" text-anchor="middle" font-size="15">${LET[i]}</text><text x="${X}" y="182" text-anchor="middle" font-size="15">${cb[i]+1}</text>`}).join(''),'direction:ltr')),
   know:doc('ملاحظة',note(`كيف تعرف الطرفية الوهمية؟ توقيتها ${WL}. اقطع الكابل برقمه، لا بحرف الطرفية.`))},
   lock:{type:'pick',items:range(1,5).map(i=>'كابل '+i),ids:range(1,5),label:'أي كابل تقطعون؟'},sol:String(cb[fk]+1),fail:'count',
   hints:['الطرفية الوهمية آخر واحدة في كل جولة.','الفرق ثانيتان في الجولات الثلاث. ثم تتبعوا كابلها.',`الطرفية ${LET[fk]}.`]}}});
puzzle('5.5',{kind:'var',star:4,room:'valves',title:'العدادات التناظرية',frag:['23:30','عدّاد واحد في الغرفة يكذب بالوحدات.'],
 intro:'ثلاثة صمامات وثلاثة عدادات. كل صمام يحرك أكثر من عداد.',
 gen(r){const N=['الضغط','الحرارة','الجهد'];let M,v,det;do{M=range(0,2).map(()=>range(0,2).map(()=>r.i(0,3)));v=range(0,2).map(()=>r.i(1,9));det=M[0][0]*(M[1][1]*M[2][2]-M[1][2]*M[2][1])-M[0][1]*(M[1][0]*M[2][2]-M[1][2]*M[2][0])+M[0][2]*(M[1][0]*M[2][1]-M[1][1]*M[2][0])}while(!det||M.flat().filter(x=>!x).length>3||M.some(q=>q.filter(x=>x).length<2));const t=M.map(q=>q.reduce((a,m,i)=>a+m*v[i],0)),bad=r.i(0,2);
  const hw=r.i(0,2);return{wall:[`${N[hw]} الآمن`,String(t[hw])],ev:{see:{html:scr('<div class="row gz"></div><p>جرّبوا على النموذج. لا يغيّر الصمامات الحقيقية.</p><div class="sv"></div>','العدادات'),mount(el){const g=el.querySelector('.gz'),s=el.querySelector('.sv');s.innerHTML=range(0,2).map(i=>`<label>صمام ${LET[i]} <b>0</b><input type="range" min="0" max="9" value="0" id="gv${i}"></label>`).join('');const d=()=>{const x=[...s.querySelectorAll('input')].map(e=>{e.parentNode.querySelector('b').textContent=e.value;return+e.value});g.innerHTML=M.map((q,i)=>{const y=q.reduce((a,m,k)=>a+m*x[k],0);return`<div><div class="lcd">${i===bad?y*10:y}</div><small>${N[i]}</small></div>`}).join('')};s.oninput=d;d()}},
   hear:say({b:200+t[0]*6},'الإنذار يصمت عند القيم الآمنة.',`عدّاد ${N[bad]} مكتوب عليه وحدة خطأ.`),
   rec:doc('القيم الآمنة',tb(['العدّاد','القيمة'],t.map((x,i)=>[N[i],i===hw?WL:x]))),
   know:plq('UNITS','1 bar = 10 units','العدّاد ذو الوحدة الخطأ يعرض عشرة أضعاف القيمة الحقيقية. بقية العدادات صحيحة.')},
   lock:{type:'sliders',rows:range(0,2).map(i=>['صمام '+LET[i],0,9,1,'']),label:'اضبطوا الصمامات الثلاثة معًا'},sol:v.join('-'),fail:'count',
   hints:['حركوا صمامًا واحدًا على النموذج واكتبوا أثره على كل عدّاد.',`اقسموا قراءة عدّاد ${N[bad]} على 10 قبل المقارنة.`,`صمام ${LET[0]} على ${v[0]}.`]}}});
puzzle('5.6',{kind:'var',star:5,room:'archive',lie:1,title:'إعادة كتابة السجل',frag:['23:40','سطران في السجل كُتبا بيد أخرى.'],
 intro:'ستة أسطر في السجل الرسمي، واثنان منها "مصححان". أعيدوا الحقيقة.',
 gen(r){const f=[['عدد الأطفال',['أربعة','خمسة']],['وقت الانقطاع',['21:42','21:52']],['من أوقف الجلسة',['Elena','Voss']],['عدد من خرج من الأبواب',['أربعة','خمسة']],['من فتح فتحة الصيانة',['Reed','لم تُفتح']],['حالة تسجيل الصوت',['محفوظ','متلف']]],truth=[1,0,0,0,0,0],c=r.sample(range(0,5),2).sort(),off=truth.map((t,i)=>c.includes(i)?1-t:t),MK=['●','■','▲','◆'],AV=[...new Set(f.flatMap(x=>x[1]))],mm=r.shuf(MK),mk=i=>c.includes(i)?mm[0]:r.pick([mm[1],mm[2],mm[3]]);const o=r.shuf([0,1,2,3,4,5]);
  return{wall:[`العلامة ${mm[0]}`,'سطر استُبدل'],ev:{see:scr(tb(['السطر','المكتوب','علامة'],f.map((x,i)=>[x[0],L(x[1][off[i]]),mk(i)])),'السجل الرسمي'),
   hear:say('شريط Elena.','غيّروا سطرين فقط.',`أحدهما عن: ${f[c[0]][0]}`,`الحقيقة: ${f[c[0]][1][truth[c[0]]]}`),
   rec:doc('شظايا غير مختومة',ul(o.filter(i=>i!==c[0]).slice(0,5).map(i=>`${f[i][0]}: ${i===c[1]?'<u>'+f[i][1][truth[i]]+'</u>':f[i][1][truth[i]]}`))),
   know:plq('ADLER CODES','',`${mm[0]} معناها ${WL}. ${mm[1]} سطر رُوجع. ${mm[2]} سطر نُسخ. ${mm[3]} سطر تُرجم.`)},
   lock:{type:'assign',rows:[0,1].flatMap(k=>[[`السطر المستبدل ${k?'الثاني':'الأول'}`,f.map(x=>x[0])],['حقيقته',AV]]),label:'أعيدوا السطرين كما حدثا، بترتيبهما في السجل'},sol:c.map(i=>i+'-'+AV.indexOf(f[i][1][truth[i]])).join('-'),fail:'gap',heal:2,
   hints:['علامات Adler تقول أي سطرين استُبدلا.','الشظايا والشريط يعطيان القيمة الأصلية لكل سطر.',`السطر الأول المستبدل: ${f[c[0]][0]}.`]}}});
puzzle('5.7',{kind:'var',star:4,room:'wheel',title:'عجلة Elena',frag:['23:10','رسالة مشفرة بمفتاح تعرفه أم واحدة.'],
 intro:'رسالة قصيرة مشفرة، وعجلة بحلقتين.',
 gen(r){const [who,k]=r.pick([['ابنتي','NORA'],['من ساعدني','REED'],['من أطفأ النور','VOSS'],['من ختم الأوراق','ADLER']]),s=AZ.indexOf(k[0]),w=r.pick(['FIVE','NORA','HATCH','LIGHT','RABBIT','WITNESS','RETURN','RECORD']),e=[...w].map(c=>AZ[(AZ.indexOf(c)+s)%26]).join('');
  const wheel=q=>svg(300,300,`<circle cx="150" cy="150" r="145" fill="#c9b98f"/><circle cx="150" cy="150" r="108" fill="#e6dab8" stroke="#6b5a34"/>${AZ.map((c,i)=>{const a=i*2*Math.PI/26;return`<text x="${150+126*Math.sin(a)}" y="${155-126*Math.cos(a)}" text-anchor="middle" font-size="15" font-weight="700" fill="#3a2a10">${c}</text><text x="${150+92*Math.sin(a)}" y="${155-92*Math.cos(a)}" text-anchor="middle" font-size="14" fill="#8b1a14">${AZ[(i+q)%26]}</text>`}).join('')}<text x="150" y="146" text-anchor="middle" font-size="12" fill="#3a2a10">خارجي: الأصل</text><text x="150" y="164" text-anchor="middle" font-size="12" fill="#8b1a14">داخلي: المشفر</text>`,'direction:ltr');
  const NM=[['ابنة Elena','Nora'],['فني الصيانة الذي ساعدها','Reed'],['من قطع الكهرباء','Voss'],['من ختمت الأوراق','Adler']],hw=r.sample([0,1,2,3],2);return{wall:hw.map(i=>`${NM[i][0]}: ${NM[i][1]}`),ev:{see:{html:scr('<div class="wh"></div><label>أدر الحلقة الداخلية<input type="range" min="0" max="25" value="0" id="whr"></label>','عجلة التشفير'),mount(el){const d=()=>el.querySelector('.wh').innerHTML=wheel(+el.querySelector('#whr').value);el.querySelector('#whr').oninput=d;d()}},
   hear:say('Elena:','المفتاح أول حرف من اسم '+who,'ضعه تحت الحرف A.'),rec:doc('رسالة مشفرة',`<p class="typed big" dir="ltr">${e}</p>`+tb(['الشخص','الاسم'],NM.map((x,i)=>[x[0],hw.includes(i)?WL:L(x[1])]))),
   know:plq('CIPHER WHEEL','','ضع حرف المفتاح في الحلقة الداخلية تحت A الخارجية. ثم ابحث عن كل حرف مشفر في الداخل، واقرأ الحرف الذي فوقه.')},
   lock:{type:'text',len:w.length,label:'الرسالة الأصلية'},sol:w,fail:'light',
   hints:['السمع يصف شخصًا، والسجل يعطي اسمه.',`الحرف المفتاح هو ${k[0]}.`,`أول حرف في الرسالة ${w[0]}.`]}}});
puzzle('5.8',{kind:'var',star:5,room:'exit',title:'عدّ الخروج',frag:['23:50','خرج أربعة. مُسحت خمس شارات.'],
 intro:'الشاشة تعدّ واحدًا زائدًا. إحدى الشارات مكررة، وتحمل رقمًا ليس لها.',
 gen(r){const w=range(1,4),ser=w.map(()=>r.i(1000,9999)),d=r.i(0,3);let f;do{const s=[...String(ser[d])],i=r.i(0,2);[s[i],s[i+1]]=[s[i+1],s[i]];f=+s.join('')}while(0);if(f===ser[d]||f<1000)f=ser[d]===9999?1998:ser[d]+1;const q=r.shuf([...w.map(i=>[i,ser[i-1]]),[d+1,f]]);
  return{wall:[`W-0${d+1}`,`آخر رقمين ${String(ser[d]).slice(2)}`],ev:{see:scr('<div class="lcd">0005</div><p>المطلوب 0004</p>','بوابة الخروج'),hear:say('مسح الشارات:',...q.flatMap(x=>[{b:1200},`الشاهد ${x[0]}، رقم ${String(x[1]).split('').join(' ')}`])),
   rec:doc('الشارات المسجلة',tb(['الشاهد','الرقم المتسلسل'],w.map(i=>[L('W-0'+i),i===d+1?`${String(ser[d]).slice(0,2)}██`:ser[i-1]]))+`<p>الخانتان المطموستان ${WL}.</p>`),
   know:plq('R12','WHEN THE COUNT IS WRONG, DO NOT CORRECT IT','الشارة المكررة نسخة. النسخة هي التي لا يطابق رقمها السجل.')},
   lock:{type:'digits',len:4,label:'الرقم المتسلسل للشارة المكررة'},sol:String(f),fail:'light',
   after:{key:'dup',q:'الشارة المكررة في أيديكم. القاعدة تقول: لا تصححوا العدد.',opts:['أخرجوها معكم','سلّموها للنظام']},
   hints:['شاهد واحد مُسحت شارته مرتين.','قارنوا الرقمين بالسجل. المختلف هو النسخة.',`الشارة المكررة تحمل ${L('W-0'+(d+1))}.`]}}});
