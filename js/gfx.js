// المحرك: WebGPU مع رجوع تلقائي إلى WebGL2، وخامات إجرائية، ومعالجة الصورة.
import {STYLE} from './styles.js';
import * as THREE from 'three/webgpu';
import {pass,mrt,output,normalView,metalness,roughness,velocity,vec2,vec4,float,uv,uniform,mix,time,packNormalToRGB,unpackRGBToNormal,sample,rand,smoothstep,renderOutput,positionWorld,normalWorld,materialColor,materialRoughness,texture,abs,max,min,convertToTexture} from 'three/tsl';
import {ao} from './../lib/addons/tsl/display/GTAONode.js';
import {ssr} from './../lib/addons/tsl/display/SSRNode.js';
import {bloom} from './../lib/addons/tsl/display/BloomNode.js';
import {traa} from './../lib/addons/tsl/display/TRAANode.js';
export {THREE};
export const fx={dark:uniform(0),red:uniform(0),glitch:uniform(0),fear:uniform(0)};
export class Gfx{
  async init(canvas,q){
    this.q=q;const o={canvas,antialias:q!=='high',powerPreference:'high-performance'};
    let ng;try{ng=sessionStorage.getItem('tfr-gl')}catch{}if(new URLSearchParams(location.search).has('gl')||!navigator.gpu||ng)o.forceWebGL=true;
    this.r=new THREE.WebGPURenderer(o);
    try{await this.r.init()}catch(e){this.r=new THREE.WebGPURenderer({canvas,antialias:true,forceWebGL:true});await this.r.init()}
    this.gpu=!!this.r.backend.isWebGPUBackend;if(this.gpu)this.r.backend.device.lost.then(()=>{try{if(sessionStorage.getItem('tfr-gl'))return;sessionStorage.setItem('tfr-gl','1')}catch{return}this.onlost?.()});if(q==='auto')this.q=q=this.gpu?'high':matchMedia('(pointer:coarse)').matches?'low':'mid';
    const r=this.r;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.25;r.shadowMap.enabled=q!=='low';r.shadowMap.type=THREE.PCFShadowMap;
    this.scale=Math.min(devicePixelRatio||1,q==='high'?1.5:q==='mid'?1.25:1);
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x05080a);this.scene.fog=new THREE.FogExp2(0x0a1014,.045);
    this.cam=new THREE.PerspectiveCamera(72,1,.04,90);this.scene.add(this.cam);
    this.scene.add(this.hemi=new THREE.HemisphereLight(0x5f7785,0x14110d,.32));
    await Promise.all([loadPBR(q==='low'),q==='low'?0:loadProps()]);if(q!=='low')this.env();this.post();this.size();addEventListener('resize',()=>this.size());return this}
  // بيئة انعكاس خافتة: غرفة مظلمة فيها ألواح ضوء، حتى يلمع المعدن والبلل كما في الواقع
  env(){try{const e=new THREE.Scene(),bx=(c,w,h,d,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide}));m.position.set(x,y,z);e.add(m)};bx(0x0c1114,8,4,30,0,0,0);const L=new THREE.Color(0xdfeefa).multiplyScalar(7);for(let i=-2;i<3;i++)bx(L,1.3,.05,.35,0,1.85,i*5);bx(new THREE.Color(0xff3a26).multiplyScalar(2.2),.05,.4,.4,3.8,.3,-6);bx(0x050607,8,.05,30,0,-1.9,0);const g=new THREE.PMREMGenerator(this.r);this.scene.environment=g.fromScene(e,.03).texture;this.scene.environmentIntensity=.42}catch(x){console.warn('env',x)}}
  // لون الضباب والظل يتغير مع كل فصل
  mood(ch,st=0){const [f,k,s,g,h,e]=[0,[0x0a1417,.048,0x6f8f98,0x15120d,.3,1.3],[0x120d0a,.05,0x8a7560,0x120b08,.27,1.25],[0x12100a,.05,0x8f8260,0x14100a,.29,1.3],[0x0a0c14,.056,0x66749a,0x0c0a12,.27,1.3],[0x0c0709,.052,0x6a6f86,0x1c0806,.24,1.25],,,,,,[0x0b1a1c,.1,0x5fa3a0,0x0a1512,.62,1.45],[0x1a0f07,.105,0xa3763f,0x140a04,.4,1.3],[0x14150a,.11,0x9a9a4e,0x12110a,.38,1.3],[0x070b16,.125,0x5a7cc4,0x05070d,.85,1.6],[0x1f0403,.11,0xb03a2a,0x1a0302,.5,1.25]][ch]||[0x0a1014,.045,0x5f7785,0x14110d,.32,1.25];this.scene.fog.color.set(f);this.scene.fog.density=k;this.scene.background.set(f).multiplyScalar(.5);this.hemi.color.set(s);this.hemi.groundColor.set(g);this.hemi.intensity=h;this.r.toneMappingExposure=e;const q=ch<10&&STYLE[st];if(q){const c=new THREE.Color(),F=this.scene.fog;F.color.lerp(c.set(q.fog),.75);F.density*=q.den;this.scene.background.copy(F.color).multiplyScalar(.5);this.hemi.color.lerp(c.set(q.sky),.75);this.hemi.intensity*=q.hemi;this.r.toneMappingExposure*=q.ex}}
  // جو موقع تصوير خاص
  air(a){const s=this.scene,c=new THREE.Color(a.fog);s.fog.color.copy(c);s.fog.density=a.den;s.background.copy(c).multiplyScalar(.6);this.hemi.color.set(a.sky);this.hemi.intensity=a.hemi;this.r.toneMappingExposure=a.ex}
  size(){const w=innerWidth,h=innerHeight;this.r.setPixelRatio(this.scale);this.r.setSize(w,h,false);this.cam.aspect=w/h;this.cam.fov=w/h<1?84:72;this.cam.updateProjectionMatrix()}
  post(){if(this.q==='low')return;this.pipe=new THREE.RenderPipeline(this.r);const p=pass(this.scene,this.cam);let col;
    if(this.q==='high'){p.setMRT(mrt({output,normal:packNormalToRGB(normalView),mr:vec2(metalness,roughness),velocity}));
      const c=p.getTextureNode('output'),d=p.getTextureNode('depth'),n=p.getTextureNode('normal'),m=p.getTextureNode('mr'),v=p.getTextureNode('velocity');p.getTexture('normal').type=THREE.UnsignedByteType;p.getTexture('mr').type=THREE.UnsignedByteType;
      const N=sample(u=>unpackRGBToNormal(n.sample(u)));
      const a=ao(d,N,this.cam);a.resolutionScale=.5;a.radius.value=.35;const A=a.getTextureNode().r;
      const s=ssr(c,d,N,{metalnessNode:m.r,roughnessNode:m.g,reflectNonMetals:true,camera:this.cam});s.resolutionScale=.5;s.maxDistance.value=9;s.thickness.value=.12;if(s.quality)s.quality.value=.45;
      const wet=smoothstep(.62,.12,m.g).mul(.55);
      const lit=vec4(c.rgb.mul(mix(float(1),A,.85)).add(s.rgb.mul(wet)),1);
      const t=traa(lit,d,v,this.cam);col=t.add(bloom(t,.24,.42,1))}
    else{const c=p.getTextureNode('output');col=c.add(bloom(c,.2,.4,1))}
    const u=uv(),e=u.sub(.5).length();
    if(this.q!=='low'){const ct=convertToTexture(col),dr=u.sub(.5).mul(e.mul(e)).mul(float(.012).add(fx.glitch.mul(.09)).add(fx.fear.mul(.02)));col=vec4(ct.sample(u.add(dr)).r,ct.sample(u).g,ct.sample(u.sub(dr)).b,1)}
    let o=renderOutput(col);{const l=o.r.mul(.3).add(o.g.mul(.59)).add(o.b.mul(.11)),sh=smoothstep(.45,0,l);o=vec4(mix(vec4(l,l,l,1).rgb,o.rgb,float(.9).sub(fx.fear.mul(.45))).mul(mix(vec4(1.02,1,.965,1).rgb,vec4(.9,1.02,1.06,1).rgb,sh)),1)}const g=rand(u.add(time.fract())).sub(.5).mul(.05);
    o=vec4(o.rgb.add(g).mul(float(1).sub(e.mul(e).mul(float(1.25).add(fx.fear.mul(.9))))).mul(float(1).sub(fx.dark)).add(vec4(.25,.01,0,0).rgb.mul(fx.red).mul(e)),1);
    this.pipe.outputColorTransform=false;this.pipe.outputNode=o}
  render(){this.pipe?this.pipe.render():this.r.render(this.scene,this.cam)}
}
/* ---------------- الخامات: لون وتعرجات وخشونة من Tools/bake_textures.py ---------------- */
export const canvasTex=(w,h,draw,srgb=true)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
export const artTex=c=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
const PBR={};
export {STYLE};
export const loadStyles=()=>loadPBR(false,['tiles','wallpaper','burnt','lino']);
export async function loadPBR(low,only){const L=new THREE.TextureLoader();await Promise.all((only||['concrete','floor','paint','steel','wood',...(low?[]:['fabric','leather','enamel'])]).filter(n=>!PBR[n]).flatMap(n=>['d','n','r'].map(async k=>{const t=await L.loadAsync(`assets/tex/pbr/${n}_${k}.jpg`);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=low?2:8;if(k==='d')t.colorSpace=THREE.SRGBColorSpace;(PBR[n]??={})[k]=t})))}
const TINT=[null,[.95,1,1.03],[1.06,.98,.88],[1.1,.98,.8],[.92,.96,1.06],[.86,.92,1.02]],PAINTC=[null,[1,1,1],[1.22,.82,.68],[1.25,.98,.72],[.95,.82,.95],[.72,.66,.72]];
// خامات المجسمات المفصّلة: [طقم الخامة، اللون، الخشونة، المعدنية، التكرار لكل متر]
const PMAT={steel:['steel',[1.05,1.08,1.1],.85,.75,1.1],sheet:['fabric',[1.12,1.12,1.06],1,0,1.5],cloth:['fabric',[.6,.68,.7],1,0,1.5],leather:['leather',[.42,.3,.24],.95,0,2.2],enamel:['enamel',[1.15,1.15,1.1],.9,0,1.1],plastic:['enamel',[1.0,.93,.74],1.6,0,.35],red:['enamel',[.85,.1,.07],1.1,0,.8],wood:['wood',[1.15,1.05,.95],.85,0,1.1],tile:['concrete',[1.5,1.5,1.42],1,0,1],paper:['fabric',[1.35,1.25,1],1,0,.6],folder:['fabric',[1.05,.76,.42],1,0,.6],carton:['fabric',[.85,.6,.38],1,0,.8],rubber:['leather',[.13,.13,.14],1.5,0,2],black:['leather',[.12,.125,.135],.9,0,1.2],bag:['leather',[.06,.065,.07],.55,0,1],brass:['steel',[1.5,1.05,.5],.8,.9,1.2]};
const ASSET={},SKIN=[null,'paint','wood','steel','wood','steel'];
// مجسمات Tools/bake_props.py: ظلال التلامس والاتساخ والدم مخبوزة في ألوان النقاط
export async function loadProps(){try{const d=await(await fetch(base+'props.json')).json(),un=async s=>new Response(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  await Promise.all(Object.entries(d).map(async([k,a])=>{const [p,n,u,c,i,ao]=await Promise.all([a.p,a.nr,a.uv,a.c,a.i,a.ao].map(un)),P=new Int16Array(p),N=new Int8Array(n),U=new Int16Array(u),C=new Uint8Array(c),I=a.i32?new Uint32Array(i):new Uint16Array(i),g=new THREE.BufferGeometry(),uv=new Float32Array(U.length),col=new Float32Array(C.length);
    for(const [m,s,l] of a.g){const r=PMAT[m]?.[4]??1;for(let q=s;q<s+l;q++){const v=I[q];uv[v*2]=U[v*2]/2000*r;uv[v*2+1]=U[v*2+1]/2000*r}}{const e=a.g.find(q=>q[0]==='scrB');if(e){const b=[1e9,1e9,-1e9,-1e9],V=new Set(I.subarray(e[1],e[1]+e[2]));for(const v of V){const x=P[v*3],y=P[v*3+1];b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)}for(const v of V){uv[v*2]=(P[v*3]-b[0])/(b[2]-b[0]);uv[v*2+1]=(P[v*3+1]-b[1])/(b[3]-b[1])}}}for(let q=0;q<C.length;q++)col[q]=Math.pow(C[q]/255,1.25);
    g.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(P,v=>v*a.s),3));g.setAttribute('normal',new THREE.BufferAttribute(Float32Array.from(N,v=>v/127),3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setIndex(new THREE.BufferAttribute(I,1));a.g.forEach(([,s,l],q)=>g.addGroup(s,l,q));g.computeBoundingSphere();
    let blob=null;const [x0,z0,x1,z1]=a.ab;if(x1>x0){const w=Math.sqrt(ao.byteLength),A=new Uint8Array(ao),D=new Uint8Array(w*w*4);for(let q=0;q<w*w;q++)D[q*4+3]=A[q]*.88;const t=new THREE.DataTexture(D,w,w);t.magFilter=t.minFilter=THREE.LinearFilter;t.needsUpdate=true;const pg=new THREE.PlaneGeometry(x1-x0,z1-z0);pg.scale(1,-1,1);pg.index.array.reverse();pg.rotateX(-Math.PI/2);pg.translate((x0+x1)/2,0,(z0+z1)/2);blob={g:pg,m:new THREE.MeshBasicMaterial({map:t,color:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})}}
    ASSET[k]={g,m:a.g.map(q=>q[0]),blob}}))}catch(e){console.warn('props',e)}}
// صورة شاشة أنبوبية: أسطر نص باهتة، وخطوط مسح، وتشويش، وأطراف داكنة
let CRT;const crtTex=()=>CRT??=canvasTex(320,240,(x,w,h)=>{x.fillStyle='#1c2226';x.fillRect(0,0,w,h);x.fillStyle='#dfe9ee';let s=7;const f=()=>(s=(s*16807)%2147483647)/2147483647;for(let i=0;i<11;i++){let u=26;const e=60+f()*190;while(u<e){const l=6+f()*26;x.globalAlpha=.45+f()*.4;x.fillRect(u,30+i*16,l,7);u+=l+6}}x.globalAlpha=1;for(let i=0;i<2600;i++){x.fillStyle=`rgba(${f()<.5?'0,0,0':'255,255,255'},${f()*.16})`;x.fillRect(f()*w,f()*h,1+f()*3,1)}x.fillStyle='rgba(255,255,255,.09)';x.fillRect(0,h*.6,w,26);x.fillStyle='rgba(0,0,0,.34)';for(let y=0;y<h;y+=3)x.fillRect(0,y,w,1);const g=x.createRadialGradient(w/2,h/2,h*.3,w/2,h/2,h*.72);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.88)');x.fillStyle=g;x.fillRect(0,0,w,h)});
export const hasAsset=k=>!!ASSET[k];
// مادة قطعة: نسخة تقرأ ألوان النقاط المخبوزة
const k0='p:door',dskin=([s,c])=>{const q=PBR[s]||PBR.steel;return new THREE.MeshStandardMaterial({map:q.d,normalMap:q.n,roughnessMap:q.r,color:new THREE.Color(...c),vertexColors:true,metalness:s==='steel'?.5:0})};
const pmat=(M,n)=>{if(n==='doorskin'){if(M.dskin)return M[k0]??=dskin(M.dskin);n='#'+(SKIN[M.ch]||'steel')}const k='p:'+n;if(M[k])return M[k];if(n[0]==='#'){const s=n.slice(1),q=PBR[s],m=new THREE.MeshStandardMaterial({map:q.d,normalMap:q.n,roughnessMap:q.r,color:M[s].color,vertexColors:true,metalness:s==='steel'?.5:0});return M[k]=m}
  const r=PMAT[n];if(!r){if(/^scr/.test(n)&&M[n]){const m=M[k]=M[n].clone();m.emissiveMap=crtTex();m.emissiveIntensity*=1.35;m.roughness=.12;return m}if(n==='amber')return M[k]=new THREE.MeshStandardMaterial({color:0x4a1d05,roughness:.12,vertexColors:true});return M[n]}const q=PBR[r[0]];return M[k]=new THREE.MeshStandardMaterial({map:q.d,normalMap:q.n,roughnessMap:q.r,color:new THREE.Color(...r[1]),roughness:r[2],metalness:r[3],vertexColors:true})};
export function assetMesh(k,M,over={},blob=1){const a=ASSET[k];if(!a)return null;const m=new THREE.Mesh(a.g,a.m.map(n=>{const o=over[n];return o?(o.isMaterial?o:pmat(M,o)):pmat(M,n)}));m.castShadow=m.receiveShadow=true;m.userData.keep=1;if(a.blob&&blob){const s=new THREE.Mesh(a.blob.g,a.blob.m);s.position.y=.0045;s.userData.keep=1;s.userData.blob=1;m.add(s)}return m}
export function materials(ch,low,st=0){
  const col=a=>new THREE.Color(...a),tn=TINT[ch]||[1,1,1];
  // تدرّج اتساخ قرب الأرض والسقف، وتباين كبير يكسر تكرار الخامة
  const pbr=(n,c,o={})=>{const q=PBR[n],m=new THREE.MeshStandardNodeMaterial({map:q.d,normalMap:q.n,roughnessMap:q.r,color:col(c),roughness:o.r??1,metalness:o.m||0});m.normalScale.setScalar(o.k??1);
    if(o.dirt){const P=positionWorld,nw=abs(normalWorld),pu=mix(mix(vec4(P.x,P.y,0,0).xy,vec4(P.z,P.y,0,0).xy,smoothstep(.5,.6,nw.x)),vec4(P.x,P.z,0,0).xy,smoothstep(.5,.6,nw.y)),fine=low?float(1):mix(.72,1.3,smoothstep(.12,.5,texture(q.d,pu.mul(2.7)).g)),wm=texture(PBR.concrete.d,vec2(P.x,P.z).mul(.11).add(.37)).g,wet=low||!o.wet?float(0):smoothstep(.23,.17,wm).mul(smoothstep(.9,1,nw.y)),big=texture(PBR.concrete.d,vec2(P.x.add(P.z),P.y.add(P.x.mul(.3))).mul(.083)).r,ax=abs(P.x),ed=low?float(9):mix(float(1.75).sub(ax),min(ax.sub(1.95),float(9.95).sub(ax)),smoothstep(1.75,1.76,ax)),cor=mix(float(1),mix(.38,1,smoothstep(0,.55,ed)),smoothstep(.9,1,nw.y).mul(smoothstep(12,11,ax))),vert=float(1).sub(abs(normalWorld.y)),lo=smoothstep(.75,0,P.y).mul(.55),top=smoothstep(2.2,3,P.y).mul(.42);m.colorNode=materialColor.mul(mix(.62,1.32,smoothstep(.05,.4,big))).mul(float(1).sub(lo.add(top).mul(vert))).mul(fine).mul(cor).mul(float(1).sub(wet.mul(.45)));if(o.wet&&!low){m.roughnessNode=mix(materialRoughness,.05,wet)}}return m};
  const X=low?{}:{cloth:pbr('fabric',[.62,.7,.72]),white:pbr('enamel',[.95,1,.98]),leather:pbr('leather',[.42,.3,.24]),red:pbr('enamel',[.9,.12,.08])};
  const M=(c,r=.6,m=0,e)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m,...(e?{emissive:e[0],emissiveIntensity:e[1]}:{})});
  const Q=STYLE[st]&&PBR.tiles?STYLE[st]:null;if(Q){X['wall'+st]=pbr(Q.wall[0],Q.wall[1],{dirt:1,k:st===3?.55:1.1});X['floor'+st]=pbr(Q.floor[0],Q.floor[1],{dirt:1,wet:1});X.dskin=Q.door;X.dmat=pbr(Q.door[0]==='enamel'&&low?'paint':Q.door[0],Q.door[1])}
  return{ch,st:Q?st:0,concrete:pbr('concrete',tn,{dirt:1,k:1.2}),floor:pbr('floor',tn,{dirt:1,wet:1}),paint:pbr('paint',PAINTC[ch]||[1,1,1],{dirt:1,k:1.2}),steel:pbr('steel',[.8,.82,.84],{m:.55}),wood:pbr('wood',[.95,.9,.85]),black:M(0x14181b,.45,.2),rubber:M(0x0d0f10,.9),cloth:M(0x4d565a,.95),paper:M(0xb5ab8e,.95),leather:M(0x2a1a12,.5),soil:pbr('concrete',[.42,.36,.27],{k:1.6}),bark:pbr('wood',[.3,.27,.25],{k:1.6}),white:M(0x7d8688,.55),red:M(0x8f1a13,.4,.1),brass:M(0xa8823e,.35,.9),glass:new THREE.MeshStandardMaterial({color:0x9fc4d4,roughness:.06,metalness:.1,transparent:true,opacity:.16}),
    lampW:M(0xffffff,.4,0,[0xdfeefa,5]),lampY:M(0xffffff,.4,0,[0xffc37a,4]),lampR:M(0x300000,.4,0,[0xff2a18,3]),lampG:M(0x002a10,.4,0,[0x48ff9a,2.4]),lampOff:M(0x2c3337,.5),...X}}
// صندوق بحواف مشطوفة: الحافة تلتقط الضوء كما في الواقع، بالعدد نفسه من النقاط
function bevelBox(w,h,d){const b=Math.min(.014,Math.min(w,h,d)*.22),H=[w/2,h/2,d/2],p=[],n=[],idx=[],id={};for(let a=0;a<3;a++)for(const sx of[-1,1])for(const sy of[-1,1])for(const sz of[-1,1]){const s=[sx,sy,sz],v=s.map((q,i)=>q*(H[i]-(i===a?0:b))),m=[0,0,0];m[a]=s[a];id[a+''+s]=p.length/3;p.push(...v);n.push(...m)}
  const tri=(a,b2,c)=>{const g=i=>[p[i*3],p[i*3+1],p[i*3+2]],A=g(a),B=g(b2),C=g(c),u=B.map((q,i)=>q-A[i]),v=C.map((q,i)=>q-A[i]),x=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],o=x[0]*(A[0]+B[0]+C[0])+x[1]*(A[1]+B[1]+C[1])+x[2]*(A[2]+B[2]+C[2]);o>0?idx.push(a,b2,c):idx.push(a,c,b2)},quad=(a,b2,c,e)=>{tri(a,b2,c);tri(a,c,e)};
  for(let a=0;a<3;a++){const u=(a+1)%3,v=(a+2)%3;for(const s of[-1,1]){const q=(i,j)=>{const t=[0,0,0];t[a]=s;t[u]=i;t[v]=j;return id[a+''+t]};quad(q(-1,-1),q(1,-1),q(1,1),q(-1,1));for(const e of[-1,1]){const k=(f,z)=>{const t=[0,0,0];t[a]=s;t[u]=e;t[v]=z;return id[f+''+t]};quad(k(a,-1),k(u,-1),k(u,1),k(a,1))}}}
  for(const x of[-1,1])for(const y of[-1,1])for(const z of[-1,1])tri(id['0'+[x,y,z]],id['1'+[x,y,z]],id['2'+[x,y,z]]);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setIndex(idx);return g}
/* ---------------- دمج الأشكال: رسمة واحدة لكل خامة ---------------- */
export class Batch{
  constructor(){this.g={};this.ms=[];this.zone=null}
  // قطعة مفصّلة. تعيد false إن لم تتوفر، فيُرسم البديل البسيط
  mesh(k,x,y,z,ry=0,o={}){if(!ASSET[k])return false;this.ms.push({k,x,y,z,ry,o,zone:this.zone});return true}
  add(m,geo,mtx,uvs=.5){const G=this.g[m]??={p:[],n:[],u:[],i:[]},P=geo.attributes.position,Q=geo.attributes.normal,U=geo.attributes.uv,o=G.p.length/3,v=new THREE.Vector3(),w=new THREE.Vector3(),nm=new THREE.Matrix3().getNormalMatrix(mtx);
    for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(mtx);w.fromBufferAttribute(Q,i).applyMatrix3(nm).normalize();G.p.push(v.x,v.y,v.z);G.n.push(w.x,w.y,w.z);if(uvs){const ax=Math.abs(w.x),ay=Math.abs(w.y),az=Math.abs(w.z);ay>ax&&ay>az?G.u.push(v.x*uvs,v.z*uvs):ax>az?G.u.push(v.z*uvs,v.y*uvs):G.u.push(v.x*uvs,v.y*uvs)}else G.u.push(U.getX(i),U.getY(i))}
    const I=geo.index;if(I)for(let i=0;i<I.count;i++)G.i.push(I.getX(i)+o);else for(let i=0;i<P.count;i++)G.i.push(i+o)}
  box(m,x,y,z,w,h,d,ry=0,rx=0,rz=0){this.add(m,Math.max(w,h,d)>2.3||Math.min(w,h,d)<.012?new THREE.BoxGeometry(w,h,d):bevelBox(w,h,d),new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z))}
  cyl(m,x,y,z,r,h,o={}){this.add(m,new THREE.CylinderGeometry(o.r2??r,r,h,o.s??18,1,!!o.open),new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx||0,o.ry||0,o.rz||0,'YXZ')).setPosition(x,y,z))}
  ball(m,x,y,z,r,sx=1,sy=1,sz=1){this.add(m,new THREE.SphereGeometry(r,16,12),new THREE.Matrix4().makeScale(sx,sy,sz).setPosition(x,y,z))}
  tor(m,x,y,z,R,r,ry=0){this.add(m,new THREE.TorusGeometry(R,r,7,26),new THREE.Matrix4().makeRotationY(ry).setPosition(x,y,z))}
  build(M,shadow){const g=new THREE.Group(),pm=g.userData.pm=[];for(const q of this.ms){const o=q.o,m=assetMesh(q.k,M,o.mats,!o.flip&&!o.rx&&q.y<.02);m.position.set(q.x,q.y,q.z);m.rotation.set(o.rx||0,q.ry,o.flip?Math.PI:0,'YXZ');if(o.s)m.scale.set(...o.s);m.userData.zone=q.zone;m.userData.r=m.geometry.boundingSphere.radius;g.add(m);pm.push(m)}
    for(const k in this.g){const q=this.g[k],b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.Float32BufferAttribute(q.p,3));b.setAttribute('normal',new THREE.Float32BufferAttribute(q.n,3));b.setAttribute('uv',new THREE.Float32BufferAttribute(q.u,2));b.setIndex(q.i);const m=new THREE.Mesh(b,M[k]);if(!M[k])console.warn('mat',k);m.receiveShadow=true;m.castShadow=shadow&&!/lamp|glass|floor/.test(k);g.add(m)}return g}
}
/* ---------------- الموديلات المصدّرة ---------------- */
const TL=new THREE.TextureLoader(),T=(u,s)=>{const t=TL.load(u);if(s)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t};
const base='assets/models/';
export async function loadModel(json,texName,nrm=texName){const d=await(await fetch(base+json)).json(),n=d.uv.length/2,g=new THREE.BufferGeometry(),f=a=>Float32Array.from(a,x=>x*d.scale),P=d.poses.map(f);
  g.setAttribute('position',new THREE.BufferAttribute(P[0],3));g.setAttribute('uv',new THREE.BufferAttribute(Float32Array.from(d.uv,x=>x/1e4),2));const idx=[];d.groups.forEach((q,i)=>{g.addGroup(idx.length,q.index.length,i);for(const k of q.index)idx.push(k)});g.setIndex(idx);
  const key=new Map(),nr=new Float32Array(n*3),rep=new Int32Array(n);for(let i=0;i<n;i++){const k=d.poses[0].slice(i*3,i*3+3).join();rep[i]=key.has(k)?key.get(k):(key.set(k,i),i)}const p=P[0],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  for(let t=0;t<idx.length;t+=3){const [i,j,k]=[idx[t],idx[t+1],idx[t+2]];a.fromArray(p,i*3);b.fromArray(p,j*3).sub(a);c.fromArray(p,k*3).sub(a);b.cross(c);for(const q of[i,j,k]){const r=rep[q]*3;nr[r]+=b.x;nr[r+1]+=b.y;nr[r+2]+=b.z}}
  for(let i=0;i<n;i++){const r=rep[i]*3;if(rep[i]!==i){nr[i*3]=nr[r];nr[i*3+1]=nr[r+1];nr[i*3+2]=nr[r+2]}}for(let i=0;i<n;i++){const l=Math.hypot(nr[i*3],nr[i*3+1],nr[i*3+2])||1;nr[i*3]/=l;nr[i*3+1]/=l;nr[i*3+2]/=l}
  g.setAttribute('normal',new THREE.BufferAttribute(nr,3));if(P.length>1){g.morphAttributes.position=P.slice(1).map(x=>new THREE.BufferAttribute(x,3))}
  const ms=d.groups.map(q=>q.mat==='opacity'?new THREE.MeshStandardMaterial({map:T(base+texName+'_opacity.png',1),alphaTest:.45,roughness:.8,side:THREE.DoubleSide}):new THREE.MeshStandardMaterial({map:T(base+`${texName}_${q.mat}.jpg`,1),normalMap:T(base+`${nrm}_${q.mat}_n.jpg`),roughness:.78}));
  return{geo:g,mats:ms,torch:d.torch}}
// خامات الأشخاص: مشتركة بين كل النسخ
const PM={};export const personMats=(n,parts)=>PM[n]??=parts.map(q=>q==='opacity'?new THREE.MeshStandardMaterial({map:T(base+n+'_opacity.png',1),alphaTest:.45,roughness:.8,side:THREE.DoubleSide}):new THREE.MeshStandardMaterial({map:T(base+`${n}_${q}.jpg`,1),normalMap:T(base+`${n}_${q}_n.jpg`),roughness:q==='head'?.62:.82}));
