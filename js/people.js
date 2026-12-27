// أشخاص بهيكل عظمي وحركات ممثلين حقيقية. المصدر: Microsoft Rocketbox (رخصة MIT)، عبر Tools/export_rig.py
import {THREE,personMats} from './gfx.js';
const B='assets/models/',un=async s=>new Response(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
export const CAST=['Male_Adult_04','Female_Adult_12','Male_Adult_20','Female_Adult_04'];
const RIG={};let CLIP=null,ready=null;
const f=(a,k)=>Float32Array.from(a,v=>v*k);
export const loadPeople=()=>ready??=(async()=>{const [c,...r]=await Promise.all(['clips.json',...CAST.map(n=>n+'.rig.json')].map(async u=>(await fetch(B+u)).json()));
  const K={};await Promise.all(Object.entries(c).map(async([k,d])=>{const [t,q]=await Promise.all([d.t,d.q].map(un));K[k]={...d,t:f(new Int16Array(t),1e-4),q:new Int16Array(q)}}));
  await Promise.all(r.map(async(d,i)=>{const [p,n,u,j,w,x]=await Promise.all([d.p,d.nr,d.uv,d.j,d.w,d.i].map(un)),g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(f(new Int16Array(p),1e-4),3));g.setAttribute('normal',new THREE.BufferAttribute(f(new Int8Array(n),1/127),3));g.setAttribute('uv',new THREE.BufferAttribute(f(new Int16Array(u),1e-4),2));g.setAttribute('skinIndex',new THREE.BufferAttribute(Uint16Array.from(new Uint8Array(j)),4));g.setAttribute('skinWeight',new THREE.BufferAttribute(f(new Uint8Array(w),1/255),4));g.setIndex(new THREE.BufferAttribute(new Uint16Array(x),1));d.g.forEach(([,s,l],q)=>g.addGroup(s,l,q));
    RIG[i]={g,d,mats:personMats(CAST[i],d.g.map(q=>q[0]))}}));CLIP=K;return true})().catch(e=>{console.warn('people',e);return false});
export const hasPeople=()=>!!CLIP;
const qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),va=new THREE.Vector3();
export class Person{
  constructor(i,o={}){i%=4;this.i=i;const r=RIG[i],d=r.d;this.sex=i%2?'f':'m';this.g=new THREE.Group();this.bones=d.rest.map((q,k)=>{const b=new THREE.Bone();b.name=d.bones[k];b.position.set(q[0],q[1],q[2]);b.quaternion.set(q[3],q[4],q[5],q[6]);return b});d.par.forEach((p,k)=>p>=0&&this.bones[p].add(this.bones[k]));
    const m=this.m=new THREE.SkinnedMesh(r.g,o.mats||r.mats);m.add(this.bones[0]);m.updateMatrixWorld(true);m.bind(new THREE.Skeleton(this.bones));m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;m.userData.keep=1;m.userData.person=this;this.g.add(m);this.y0=d.rest[0][1];this.head=this.bones[d.bones.indexOf('Head')];this.neck=this.bones[d.bones.indexOf('Neck')];this.k={};this.ph=Math.random()*3;this.t=this.ph;this.sp=1;this.play(o.clip||'breathe',0)}
  name(k){const a=this.sex+'_'+k;return CLIP[a]?a:CLIP['m_'+k]?'m_'+k:'f_'+k}
  play(k,fade=.35,o={}){const n=this.name(k);if(n===this.cn&&!o.force)return this;this.pn=fade?this.cn:null;this.pt=this.t;this.cn=n;this.ck=k;this.fd=0;this.fade=fade||.001;this.t=o.at??(CLIP[n].loop?this.ph%(CLIP[n].n/CLIP[n].fps):0);this.sp=o.sp??1;return this}
  get speed(){return CLIP[this.cn].v}
  get dur(){const c=CLIP[this.cn];return(c.n-1)/c.fps}
  put(x,z,yaw,y=0){this.g.position.set(x,y,z);this.g.rotation.y=yaw;return this}
  // يقرأ وضع العظام من الحركة عند الزمن t ويمزجه بنسبة k
  pose(n,t,k){const c=CLIP[n],N=this.bones.length,D=(c.n-1)/c.fps;t=c.loop?((t%D)+D)%D:Math.max(0,Math.min(D,t));const u=t*c.fps,a=Math.min(c.n-1,Math.floor(u)),b=Math.min(c.n-1,a+1),w=u-a,q=c.q;
    for(let i=0;i<N;i++){const x=(a*N+i)*4,y=(b*N+i)*4;qa.set(q[x],q[x+1],q[x+2],q[x+3]).normalize();qb.set(q[y],q[y+1],q[y+2],q[y+3]).normalize();qa.slerp(qb,w);k<1?this.bones[i].quaternion.slerp(qa,k):this.bones[i].quaternion.copy(qa)}
    const T=c.t;va.set(T[a*3]+(T[b*3]-T[a*3])*w,T[a*3+1]+(T[b*3+1]-T[a*3+1])*w,T[a*3+2]+(T[b*3+2]-T[a*3+2])*w);const h=this.bones[0].position;k<1?h.lerp(va,k):h.copy(va)}
  // look: [yaw,pitch] إضافية للرأس
  update(dt,look){this.t+=dt*this.sp;const e=Math.min(1,(this.fd+=dt)/this.fade);if(this.pn&&e<1){this.pt+=dt;this.pose(this.pn,this.pt,1);this.pose(this.cn,this.t,e*e*(3-2*e))}else this.pose(this.cn,this.t,1);
    if(look&&(look[0]||look[1])){for(const b of[this.neck,this.head]){b.updateWorldMatrix(true,false);b.parent.getWorldQuaternion(qa);qb.setFromEuler(new THREE.Euler(look[1]*.5,look[0]*.5,look[2]||0,'YXZ'));const R=this.g.getWorldQuaternion(new THREE.Quaternion());qb.premultiply(R).multiply(R.invert());b.quaternion.premultiply(qa.clone().invert().multiply(qb).multiply(qa))}}return this}
  dispose(){this.g.parent?.remove(this.g);this.m.skeleton.dispose?.()}
}
