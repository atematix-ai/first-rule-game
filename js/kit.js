// أدوات مشتركة لكل الألغاز: المولد العشوائي، ورسم الشهادات، وتسجيل الألغاز.
export class Rng{
  constructor(seed){let h=2166136261;for(const c of String(seed)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}this.s=h>>>0;for(let i=0;i<4;i++)this.f()}
  f(){this.s=(this.s+0x6D2B79F5)>>>0;let t=this.s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}
  i(a,b){return a+Math.floor(this.f()*(b-a+1))}
  pick(a){return a[Math.floor(this.f()*a.length)]}
  shuf(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=this.i(0,i);[a[i],a[j]]=[a[j],a[i]]}return a}
  sample(a,k){return this.shuf(a).slice(0,k)}
  chance(p){return this.f()<p}
}
export const PUZZLES={},SOLO={};
export const puzzle=(id,d)=>PUZZLES[id]={id,ch:+id[0],...d};
export const solo=(id,d)=>SOLO[id]={id,...d};
export const CHN={see:'رؤية',hear:'سمع',rec:'سجل',know:'معرفة'};
export const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
export const pad=(n,k=2)=>String(n).padStart(k,'0');
export const perms=a=>a.length<2?[a]:a.flatMap((x,i)=>perms([...a.slice(0,i),...a.slice(i+1)]).map(p=>[x,...p]));
export const subsets=a=>range(0,2**a.length-1).map(m=>a.filter((_,i)=>m>>i&1));
export const L=s=>`<bdi dir="ltr">${s}</bdi>`;           // نص لاتيني داخل العربي
export const ORD=['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن'];
export const LET=['أ','ب','ج','د','هـ','و','ز','ح'];
/* ---- أشكال الشهادات ---- */
export const scr=(h,cap='')=>`<div class="scr">${cap?`<div class="cap">${cap}</div>`:''}${h}</div>`;
export const doc=(t,h,stamp='')=>`<div class="doc"><h4>${t}</h4>${h}${stamp?`<span class="stamp">${stamp}</span>`:''}</div>`;
export const plq=(code,en,ar)=>`<div class="plq"><b>${code}</b>${en?`<p class="en" dir="ltr">${en}</p>`:''}<p>${ar}</p></div>`;
export const note=h=>`<div class="hand">${h}<i dir="ltr">— T.R.</i></div>`;
export const tb=(hd,rows)=>`<table><tr>${hd.map(x=>`<th>${x}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</table>`;
export const ul=a=>`<ul>${a.map(x=>`<li>${x}</li>`).join('')}</ul>`;
export const svg=(w,h,b,st='')=>`<svg viewBox="0 0 ${w} ${h}" style="max-width:${w}px;${st}" class="art">${b}</svg>`;
export const clk=(h,m,lab='')=>{const a=(v,l,w)=>`<line x1="50" y1="50" x2="${50+l*Math.sin(v)}" y2="${50-l*Math.cos(v)}" stroke="#1b2024" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<figure class="clk">${svg(100,100,`<circle cx="50" cy="50" r="47" fill="#d9d5c6" stroke="#30383d" stroke-width="5"/>${range(1,12).map(i=>`<text x="${50+36*Math.sin(i*Math.PI/6)}" y="${54-36*Math.cos(i*Math.PI/6)}" text-anchor="middle" font-size="10" fill="#222">${i}</text>`).join('')}${range(0,59).filter(i=>i%5).map(i=>`<circle cx="${50+43*Math.sin(i*Math.PI/30)}" cy="${50-43*Math.cos(i*Math.PI/30)}" r=".7" fill="#555"/>`).join('')}${a((h%12+m/60)*Math.PI/6,22,4)}${a(m*Math.PI/30,33,2.4)}`)}<figcaption>${lab}</figcaption></figure>`};
const SY=['<circle cx="20" cy="20" r="12"/><path d="M20 8v24"/>','<path d="M20 6l14 14-14 14L6 20z"/><circle cx="20" cy="20" r="3" fill="currentColor"/>','<path d="M8 32L20 8l12 24zM13 22h14"/>','<circle cx="20" cy="20" r="13"/><path d="M11 11l18 18"/>','<path d="M8 8h24v24H8zM8 20h24"/>','<path d="M20 6v28M8 13h24M12 27h16"/>','<circle cx="13" cy="20" r="7"/><circle cx="27" cy="20" r="7"/>','<path d="M8 8l24 24M32 8L8 32M20 4v8"/>','<path d="M6 20c7-12 21-12 28 0-7 12-21 12-28 0z"/><circle cx="20" cy="20" r="4"/>','<path d="M10 6v28h20M10 20h14"/>','<path d="M20 34V14M10 18a10 10 0 0 1 20 0"/><circle cx="20" cy="8" r="2" fill="currentColor"/>','<path d="M6 28l7-16 7 16 7-16 7 16"/>','<path d="M8 32V12h12v20M20 20h12v12"/>','<path d="M20 6a14 14 0 1 0 14 14M20 13a7 7 0 1 0 7 7"/>','<path d="M12 6h16L20 20l8 14H12l8-14z"/>','<path d="M7 20h26M20 7v26M11 11l18 18"/><circle cx="20" cy="20" r="13"/>'];
export const sym=i=>`<svg viewBox="0 0 40 40" class="sym" fill="none" stroke="currentColor" stroke-width="2.6">${SY[i%16]}</svg>`;
// مسارات الرمز نفسه للرسم على لوحة (الحائط)
export const symPaths=i=>[...SY[i%16].matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"([^>]*)\/>|<path d="([^"]+)"/g)].map(m=>m[5]?{d:m[5]}:{d:`M${+m[1]-+m[3]} ${m[2]}a${m[3]} ${m[3]} 0 1 0 ${2*m[3]} 0a${m[3]} ${m[3]} 0 1 0 ${-2*m[3]} 0`,fill:/fill/.test(m[4])});
export const WL='<span class="wl">على الحائط</span>';            // خانة نُقلت إلى حائط الغرفة
/* مقاطع السمع: {s:نص} كلام، {b:تردد} نغمة، {k:1} طرقة، {q:ثوان} صمت، {x:1} تشويش */
export const say=(...a)=>a.map(x=>typeof x==='string'?{s:x}:x);
export const PEOPLE=['Voss','Elena','Reed','Adler'];
