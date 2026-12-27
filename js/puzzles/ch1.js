import {puzzle,WL,range,pad,L,ORD,LET,scr,doc,plq,note,tb,ul,svg,sym,say} from '../kit.js';
puzzle('1.1',{kind:'anchor',star:1,room:'wake',title:'غرف الاستيقاظ',frag:['21:00','وصل أربعة مشاركين. البوابة سجّلت خمسة.'],
 intro:'على كل زجاج رقم كُتب من الجهة الأخرى. الزجاج لا يحمل رقم غرفته.',
 gen(r){const rooms=[1,2,3,4],dg=r.shuf([1,2,3,4,5,6,7,8,9]).slice(0,3);dg.push(dg.includes(6)?(dg.includes(9)?dg[0]:9):6);const d=r.shuf(dg);
  let own;do own=r.shuf(rooms);while(own.some((x,i)=>x===i+1));const ord=r.shuf(rooms),flip=rooms.map(()=>r.chance(.5));
  const hw=r.sample(rooms,2);return{wall:hw.map(g=>`زجاج ${g} ← الغرفة ${own[g-1]}`),ev:{see:scr(`<div class="row">${rooms.map((g,i)=>`<div class="glass"><span style="transform:${flip[i]?'rotate(180deg)':'scaleX(-1)'}"><u>${d[i]}</u></span><small>زجاج ${g}</small></div>`).join('')}</div>`,'تنفخ على الزجاج فتظهر الأرقام مقلوبة'),
   hear:say('صباح الخير أيها المشاركون.','ترتيب الاستيقاظ:',...ord.map(x=>'غرفة '+x),'أهلًا بعودتكم. تصحيح: أهلًا بكم.'),
   rec:doc('بطاقات الأسرّة',tb(['الزجاج','كُتب عليه رقم'],rooms.map((g,i)=>['زجاج '+g,hw.includes(g)?WL:'الغرفة '+own[i]]))),
   know:plq('PROTOCOL 0','EVERY DIGIT IS WRITTEN ABOVE A LINE','كل رقم يُكتب وتحته خط. إن رأيت الخط فوق الرقم فالرقم مقلوب.')},
   lock:{type:'digits',len:4,label:'رمز باب الجناح'},sol:ord.map(x=>d[own.indexOf(x)]).join(''),fail:'dark',
   hints:['ابدأ بالسمع: الترتيب هو ترتيب الغرف، لا ترتيب الزجاج.','الخط تحت الرقم يحسم الفرق بين 6 و9.',`أول غرفة هي ${ord[0]}. ابحث في البطاقات عن الزجاج الذي كُتب عليه رقمها.`]}}});
puzzle('1.2',{kind:'anchor',last:1,star:2,room:'door',title:'الباب الذي لم يوجد',frag:['21:09','باب غير موجود في المخطط فُتح من الداخل.'],
 intro:'باب لا يظهر في أي مخطط. حساسه يعدّ من يقف أمامه، وعدده خاطئ منذ 2004.',
 gen(r,{n}){const s=r.i(0,n),w=r.shuf([18,25,31,38,44,52,60,67]).slice(0,4),heavy=w.filter(x=>x>40).length,reg=s+heavy+1,fake=r.i(0,1);
  const door=o=>svg(150,110,`<rect width="150" height="110" fill="#0b1114"/><rect x="50" y="18" width="50" height="86" fill="${o?'#02050a':'#38464e'}" stroke="#7fa8c9"/>${o?'<path d="M50 18l-20 10v84l20-8z" fill="#38464e" stroke="#7fa8c9"/>':'<circle cx="92" cy="62" r="3" fill="#7fa8c9"/>'}`);
  return{wall:['المسجلون الليلة',{tally:reg}],ev:{see:scr(`<div class="row"><div>${door(1)}<small>شاشة أ · ${fake?'21:09:14 ثم 21:09:14':'21:09:14 ثم 21:09:15'}</small></div><div>${door(0)}<small>شاشة ب · ${fake?'21:09:14 ثم 21:09:15':'21:09:14 ثم 21:09:14'}</small></div></div><p>أمام الباب أربعة صناديق: ${w.map(x=>x+' كجم').join('، ')}</p>`,'الشاشتان في اللحظة نفسها'),
   hear:say({own:1,s:'لا تفتحه.'},{q:1},{own:1,s:'العدد خاطئ. لا تفتحه.'},'الصوت صوتك أنت.'),
   rec:doc('مخطط B3 — صيانة',`<p>المخطط لا يذكر أي باب في هذا الموضع.</p>${note('الحساس يعدّ شخصًا زائدًا منذ 2004، حتى والممر فارغ. ويعدّ كل صندوق أثقل من 40 كجم شخصًا.')}`),
   know:plq('DOOR 0','OPENS WHEN THE COUNT MATCHES THE REGISTER',`يُفتح الباب حين يساوي عدد الحساس عدد المسجلين. المسجلون الليلة محفورون حزوزًا ${WL}، حزّ لكل واحد.`)},
   lock:{type:'digits',len:1,label:'كم شخصًا منكم يقف أمام الباب؟'},sol:String(s),fail:'count',
   after:{key:'door',q:'انفتح القفل. الصوت ما زال يقول: لا تفتحه.',opts:['افتحوه','ارفضوا','ابحثوا عن طريق آخر']},
   hints:['ملاحظة الصيانة أهم من الشاشتين.','عدد الحساس = الواقفون + شخص زائد + الصناديق الأثقل من 40 كجم.',`عدد الصناديق التي تُحسب أشخاصًا: ${heavy}.`]}}});
puzzle('1.3',{kind:'var',star:1,room:'panel',title:'اللوحات الأربع',frag:['21:02','لوحة المفاتيح طلبت رمزًا لم يُعطَ لأحد.'],
 intro:'ستة عشر مفتاحًا، وبعضها تالف. لكل تالف بديل.',
 gen(r){const S=r.shuf(range(0,15)),pos=k=>S.indexOf(k);let keys,br;do{keys=r.sample(range(0,15),4);br=r.sample(keys,2)}while(br.some(b=>br.includes(15-b)||keys.includes(15-b)));
  const other=r.sample(range(0,15).filter(k=>!keys.includes(k)&&!br.some(b=>15-b===k)),2),rev=r.chance(.5),h=rev?[...keys].reverse():[keys[1],keys[0],keys[3],keys[2]];
  return{wall:['تالف أيضًا',{sym:S[br[1]],x:1}],ev:{see:scr(`<div class="row big">${keys.map(k=>sym(S[k])).join('<b>←</b>')}</div>`,'شاشة خلف الزجاج · من اليمين إلى اليسار'),
   hear:say('الترتيب هو:',...h.map(k=>'المفتاح رقم '+k),{x:1},'أكرر، هذا هو الترتيب.'),
   rec:doc('بلاغ أعطال',`<p>المفاتيح التالفة:</p><p class="big">${r.shuf([br[0],...other]).join(' · ')}</p><p>ومفتاح رابع شُطب رمزه ${WL}.</p>`),
   know:doc('مخطط الصيانة',`<p>المفتاح التالف رقم <b>n</b> يُستبدل بالمفتاح ${L('15 − n')}.</p>${note('لا تثق بالترتيب الذي تسمعه.')}`)},
   lock:{type:'seq',len:4,cols:4,items:range(0,15).map(k=>`${sym(S[k])}<small>${k}</small>`),label:'أدخل الرموز الأربعة'},sol:keys.map(k=>br.includes(k)?15-k:k).join('-'),fail:'light',
   hints:['الرؤية والسمع يختلفان في الترتيب. أحدهما كاذب.','ترتيب الشاشة هو الصحيح. استبدل كل مفتاح تالف بالمفتاح 15 − n.',`أول مفتاح يُضغط رقمه ${br.includes(keys[0])?15-keys[0]:keys[0]}.`]}}});
puzzle('1.4',{kind:'var',star:2,room:'clocks',title:'التسجيل',frag:['21:04','ساعة الاستقبال توقفت عند 10:14.'],
 intro:'أربعة أكشاك، وفي كل كشك ساعة. ساعات هذا المكان لا تعرض الوقت.',
 gen(r){const mo=r.i(1,12),d=r.i(1,28),bad=[r.i(13,23),r.i(1,59)],late=[mo===1?2:mo-1,(d%28)+1],o=r.shuf([0,1,2,3]);
  const t=([a,b])=>`<div class="lcd">${pad(a)}:${pad(b)}</div>`;
  return{wall:['الشهر',{tally:mo}],ev:{see:v=>{const c=[[mo,d],[mo,d],bad,v.c?late:[mo,d]];return scr(`<div class="row">${o.map((x,i)=>`<div>${t(c[x])}<small>كشك ${i+1}</small></div>`).join('')}</div>`,'ساعات الأكشاك')},
   hear:say('تسجيل الجلسة.',{x:1},`اليوم ${d} من الشهر`,{x:1},'الرجاء ختم النموذج.'),
   rec:doc('نموذج تسجيل ممزق',`<p class="big">${L(`██ / ██ / 2004`)}</p><p>خانة اليوم مقطوعة، وأحدهم عدّ أشهر السنة ${WL}.</p>`),
   know:plq('R10','CLOCKS IN MERIDIAN SHOW THE DATE, NOT THE TIME','الساعات شهر، والدقائق يوم. وما رآه الشاهد أولًا هو شهادته.')},
   lock:{type:'digits',len:4,label:'ختم التسجيل: اليوم ثم الشهر'},sol:pad(d)+pad(mo),fail:'count',
   hints:['اقرأ الساعات تاريخًا لا وقتًا.','الساعة التي تعطي شهرًا أكبر من 12 كاذبة، وكذلك الساعة التي تغيّرت بعد أول نظرة.',`الشهر هو ${mo}.`]}}});
puzzle('1.5',{kind:'var',star:2,room:'thermal',title:'العدّ',frag:['21:05','عدّاد الممر قرأ جسدًا دافئًا بلا صاحب.'],
 intro:'البوابة لا تُفتح إلا لعدد يزيد واحدًا عنكم. Reed ترك لكم جسمًا دافئًا مصنوعًا.',
 gen(r,{n}){let occ,free;do{occ=r.sample(range(1,10),r.i(3,4));free=range(1,10).filter(x=>!occ.some(o=>Math.abs(o-x)<=1))}while(free.length!==1);
  const cold=r.i(2,9)*2,comp=[[4,9],[8,7],[12,5],[18,3]],c=comp.find(x=>cold<=x[0])[1];
  const ci=comp.findIndex(x=>x[1]===c);return{wall:[`الممر من ${ci?comp[ci-1][0]+1:0} إلى ${comp[ci][0]} درجة`,`أضف ${c} إلى المؤشر`],ev:{see:scr(svg(420,90,`<rect width="420" height="90" fill="#0a1016"/>${range(1,10).map(i=>`<text x="${i*40-10}" y="84" fill="#7fa8c9" font-size="12" text-anchor="middle">${i}</text>${occ.includes(i)?`<ellipse cx="${i*40-10}" cy="38" rx="11" ry="27" fill="#e0533c" opacity=".8"/><ellipse cx="${i*40-10}" cy="30" rx="6" ry="12" fill="#ffe08a"/>`:''}`).join('')}`),'الشاشة الحرارية: أجسام في مواضع الممر من 1 إلى 10'),
   hear:say({b:880},{b:880},{q:1},'جسمان متلاصقان. عُدّا جسمًا واحدًا.',`حرارة الممر الآن ${cold} درجة.`),
   rec:doc('محاكي الجسم الدافئ',tb(['حرارة الممر','أضف إلى المؤشر'],comp.map(([a,b],i)=>[i?`${comp[i-1][0]+1} إلى ${a}`:'حتى '+a,i===ci?WL:'+'+b]))+note('الجسم الحي 37 درجة. الممر يسرق الباقي.')),
   know:plq('GATE',`OPENS FOR ${n+1}`,'لا يُحسب جسمان إذا كان بينهما أقل من موضعين كاملين. اترك موضعًا فارغًا على كل جانب.')},
   lock:{type:'sliders',rows:[['مؤشر الحرارة',30,50,1,'°'],['الموضع',1,10,1,'']],label:'شغّل المحاكي'},sol:`${37+c}-${free[0]}`,fail:'count',
   hints:['الجدول في السجل يحتاج رقمًا لا يُعرف إلا بالسمع.','حرارة المؤشر = 37 + التعويض. والموضع يحتاج فراغًا على الجانبين.',`التعويض المطلوب ${c} درجات.`]}}});
puzzle('1.6',{kind:'var',star:2,room:'booths',title:'النداء',frag:['21:07','نودي على الشاهد الخامس. لم يجب أحد.'],
 intro:'ثمانية نداءات. أجب عن الصحيح منها فقط، ومرة واحدة لكل شاهد.',
 gen(r){const booth=r.shuf([1,2,3,4]);let calls,ok;do{calls=range(0,7).map(()=>{const w=r.i(1,5);return{w,b:w<5&&r.chance(.68)?booth[w-1]:r.i(1,4),lit:r.chance(.8)}});const seen={};ok=[];calls.forEach((c,i)=>{if(c.w<5&&c.b===booth[c.w-1]&&c.lit&&!seen[c.w]){seen[c.w]=1;ok.push(i+1)}})}while(ok.length<3||!calls.some(c=>c.w===5)||calls.filter((c,i)=>c.w<5&&c.b===booth[c.w-1]&&c.lit).length===ok.length);
  const hw=r.sample([0,1,2,3],2).sort();return{wall:hw.map(i=>`الشاهد ${i+1} ← كشك ${booth[i]}`),all:['hear'],ev:{see:scr(tb(['النداء','لمبة الكشك المنادى'],calls.map((c,i)=>[i+1,c.lit?'<span class="ok">مضاءة</span>':'مطفأة'])),'لوحة الأكشاك'),
   hear:v=>say(...calls.flatMap((c,i)=>[`نداء ${i+1}:`,v.n>1&&i%v.n!==v.p?{x:1}:`الشاهد ${c.w} إلى الكشك ${c.b}.`])),
   rec:doc('جدول المناوبة',tb(['الشاهد','كشكه'],booth.map((b,i)=>[L('W-0'+(i+1)),hw.includes(i)?WL:b]))),
   know:plq('R02','ANSWER WHEN YOUR NAME IS CALLED. ONLY ONCE.','النداء إلى كشك خاطئ أو مطفأ لا يُحسب نداءً. ولا يوجد مشارك خامس.')},
   lock:{type:'pick',multi:1,items:range(1,8).map(i=>'نداء '+i),ids:range(1,8),label:'أي النداءات تستحق إجابة؟'},sol:ok.join('-'),fail:'light',
   hints:['كل واحد منكم يسمع جزءًا مختلفًا من النداءات. اجمعوها أولًا.','النداء صحيح إذا طابق الجدول، وكانت اللمبة مضاءة، ولم يُنادَ الشاهد قبلها نداءً صحيحًا.',`عدد النداءات الصحيحة ${ok.length}.`]}}});
puzzle('1.7',{kind:'var',star:2,room:'xray',title:'نقطة الأشعة',frag:['21:03','أرنب قماشي في حقيبة مسجلة باسم W-05.'],
 intro:'ست حقائب على السير. واحدة فقط تحمل ممنوع اليوم.',
 gen(r){const M=[['عضوي','#d98324'],['خليط','#4f9e58'],['معدن','#3f7fc4']],SH=['طويل','مستدير','مربع'];
  const draw=(it,i)=>{const x=14+i*34,c=M[it[1]][1];return it[0]===0?`<rect x="${x+8}" y="14" width="10" height="52" rx="4" fill="${c}"/>`:it[0]===1?`<circle cx="${x+13}" cy="42" r="14" fill="${c}"/>`:`<rect x="${x}" y="28" width="26" height="26" fill="${c}"/>`};
  let bags,a,b,hit;do{bags=range(0,5).map(()=>range(0,2).map(()=>[r.i(0,2),r.i(0,2)]));a=[r.i(0,2),r.i(0,2)];b=[r.i(0,2),r.i(0,2)];const has=(g,t)=>g.some(x=>x[0]===t[0]&&x[1]===t[1]);hit=bags.map((g,i)=>has(g,a)&&has(g,b)?i:-1).filter(i=>i>=0);if(bags.filter(g=>has(g,a)).length<2||bags.filter(g=>has(g,b)).length<2)hit=[]}while(hit.length!==1||String(a)===String(b));
  const w=r.shuf([1,2,3,4,1,3]);
  const hw=[hit[0],...r.sample(range(0,5).filter(i=>i!==hit[0]),2)].sort();return{wall:hw.map(i=>`حقيبة ${i+1} لصاحبها W-0${w[i]}`),ev:{see:scr(`<div class="row">${bags.map((g,i)=>`<div>${svg(120,80,`<rect x="2" y="6" width="116" height="70" rx="10" fill="#dfe8ee" stroke="#7fa8c9"/>${g.map(draw).join('')}`)}<small>حقيبة ${i+1}</small></div>`).join('')}</div>`,'جهاز الأشعة'),
   hear:say('ممنوعات اليوم.',`حقيبة فيها شيء ${SH[a[0]]} ${['من مادة عضوية','من البلاستيك','من المعدن'][a[1]]}`,`ومعه شيء ${SH[b[0]]} ${['من مادة عضوية','من البلاستيك','من المعدن'][b[1]]}`,'الاثنان معًا في الحقيبة نفسها.'),
   rec:doc('إيصالات الحقائب',tb(['الحقيبة','صاحبها'],w.map((x,i)=>[i+1,hw.includes(i)?WL:L('W-0'+x)]))+'<p><s>7 — W-05 — أرنب قماشي</s></p>'),
   know:plq('SECURITY','','البرتقالي مادة عضوية. الأخضر خليط وبلاستيك. الأزرق معدن.')},
   lock:{type:'assign',rows:[['الحقيبة',range(1,6)],['صاحبها',[1,2,3,4,5].map(x=>'W-0'+x)]],label:'حوّل الحقيبة إلى المصادرة'},sol:`${hit[0]}-${w[hit[0]]-1}`,fail:'light',
   hints:['السمع يصف مادتين، والرؤية تعرض ألوانًا. المعرفة تصل بينهما.','لا بد أن يجتمع الشيئان في الحقيبة نفسها. حقائب أخرى تحمل واحدًا منهما.',`ابحث أولًا عن الشكل ال${SH[a[0]]} باللون ${['البرتقالي','الأخضر','الأزرق'][a[1]]}.`]}}});
puzzle('1.8',{kind:'var',star:2,room:'map',title:'خريطة الإخلاء الخاطئة',frag:['21:08','خريطة الإخلاء علّقها أحدهم مقلوبة عمدًا.'],
 intro:'خريطة تدلكم على المخرج، لكن لا أحد يقول إنها معلّقة بشكل صحيح.',
 gen(r){const t=r.i(1,3),R0=r.i(0,1),C=r.i(0,4),nums=r.shuf(range(10,49)).slice(0,10);let mr=R0,mc=C;if(t&1)mc=4-mc;if(t&2)mr=1-mr;
  return{wall:[{north:t},'هكذا وجدتُها معلّقة'],ev:{see:scr(svg(310,160,`<rect width="310" height="160" fill="#dbe3e0"/><rect x="30" y="66" width="250" height="28" fill="#aab8b6"/>${range(0,9).map(i=>`<rect x="${32+(i%5)*50}" y="${i<5?34:96}" width="44" height="30" fill="#eef2ef" stroke="#33424a"/>`).join('')}<rect x="${32+mc*50}" y="${mr?96:34}" width="44" height="30" fill="#3f9a5a"/>`),'الأخضر هو المخرج. سهم الشمال مُسح، وأحدهم أعاد رسمه على الحائط'),
   hear:say({b:620},{b:520},{b:620},`الصفارة أقوى من الطرف ${C<2?'الأيسر':C>2?'الأيمن':'الأوسط'} للممر.`),
   rec:doc('أرقام الأبواب كما هي في الممر',tb(['','1 يسار','2','3','4','5 يمين'],[['الصف الأعلى',...nums.slice(0,5)],['الصف الأسفل',...nums.slice(5)]])),
   know:plq('MAP STANDARD','NORTH ARROW: TOP RIGHT, ALWAYS','سهم الشمال دائمًا في أعلى اليمين. إن وجدته في مكان آخر فالخريطة هي المقلوبة.')},
   lock:{type:'digits',len:2,label:'رقم باب المخرج'},sol:String(nums[R0*5+C]),fail:'count',
   hints:['انظر إلى مكان سهم الشمال قبل المخرج.','إن كان السهم يسارًا فاعكس اليمين واليسار. وإن كان أسفل فاعكس الأعلى والأسفل.',`المخرج في الصف ${R0?'الأسفل':'الأعلى'}.`]}}});
