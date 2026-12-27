// كشاف اليد: مجسم معدني مفصّل، وضوء LED ببقعة حقيقية، وحركة تتأخر قليلًا عن العين.
import {THREE,fx} from './gfx.js';
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d',{willReadFrequently:true})]};
const tex=(c,o={})=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;if(o.srgb)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
// حرّوشة المقبض: ارتفاع معيّنات ⇒ خريطة نتوء، مع خدوش وبصمات في الخشونة
function knurl(){const n=256,[a,x]=cv(n,n),[b,y]=cv(n,n),im=x.createImageData(n,n),H=(i,j)=>{const u=i/n*16,v=j/n*16,d=Math.abs(((u+v)%1+1)%1-.5)+Math.abs(((u-v)%1+1)%1-.5);return Math.min(1,d*1.5)};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const dx=(H(i-1,j)-H(i+1,j))*1.6,dy=(H(i,j-1)-H(i,j+1))*1.6,l=Math.hypot(dx,dy,1),k=(j*n+i)*4;im.data[k]=(dx/l*.5+.5)*255;im.data[k+1]=(dy/l*.5+.5)*255;im.data[k+2]=(1/l*.5+.5)*255;im.data[k+3]=255}x.putImageData(im,0,0);
  y.fillStyle='rgb(0,118,255)';y.fillRect(0,0,n,n);for(let i=0;i<70;i++){y.strokeStyle=`rgba(0,${Math.random()<.5?60:190},255,${Math.random()*.5})`;y.lineWidth=.5+Math.random()*1.6;y.beginPath();const X=Math.random()*n,Y=Math.random()*n,q=Math.random()*6.3,l=8+Math.random()*50;y.moveTo(X,Y);y.lineTo(X+Math.cos(q)*l,Y+Math.sin(q)*l);y.stroke()}for(let i=0;i<9;i++){const X=Math.random()*n,Y=Math.random()*n,g=y.createRadialGradient(X,Y,0,X,Y,38);g.addColorStop(0,'rgba(0,205,255,.55)');g.addColorStop(1,'rgba(0,205,255,0)');y.fillStyle=g;y.fillRect(0,0,n,n)}return[tex(a),tex(b)]}
// بقعة LED: مركز ساطع بارد، هالة، حلقة العاكس، ثم انسكاب خافت دافئ الحافة
export function cookie(){const n=512,[c,x]=cv(n,n),h=n/2,im=x.createImageData(n,n),ph=[...Array(7)].map(()=>Math.random()*6.28);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const dx=(i-h)/h,dy=(j-h)/h,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx),w=1+.02*Math.sin(a*3+ph[0])+.014*Math.sin(a*7+ph[1])+.01*Math.sin(a*13+ph[2]),q=r*w;
    let v=.95*Math.exp(-((q/.17)**2))+.36*Math.exp(-((q/.40)**2))+.17*(1-1/(1+Math.exp(-(q-.90)*46)));v+=.05*Math.exp(-(((q-.60)/.035)**2))-.035*Math.exp(-(((q-.51)/.03)**2))+.035*Math.exp(-(((q-.86)/.02)**2));v*=1+.03*Math.sin(dx*21+ph[3])*Math.sin(dy*17+ph[4]);v=Math.max(0,Math.min(1,v))**.62;if(r>.985)v=0;const m=Math.min(1,q/.55),k=(j*n+i)*4;im.data[k]=255*v*(.955+.045*m);im.data[k+1]=255*v*(.985-.02*m);im.data[k+2]=255*v*(1-.17*m);im.data[k+3]=255}x.putImageData(im,0,0);
  x.globalCompositeOperation='multiply';for(let i=0;i<14;i++){const X=h+(Math.random()-.5)*n*.8,Y=h+(Math.random()-.5)*n*.8,R=6+Math.random()*26,g=x.createRadialGradient(X,Y,0,X,Y,R);g.addColorStop(0,`rgba(120,118,112,${.1+Math.random()*.2})`);g.addColorStop(1,'rgba(120,118,112,0)');x.fillStyle=g;x.fillRect(X-R,Y-R,R*2,R*2)}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
export class Torch{
  // c المركز وf الاتجاه وq الدوران في فضاء اليد
  constructor(par,c,f,q){const g=this.g=new THREE.Group();g.position.copy(c);g.quaternion.copy(q);par.add(g);const [nm,rm]=knurl(),S=(o)=>new THREE.MeshStandardMaterial(o),N=v=>new THREE.Vector2(v,v);
    const grip=S({color:0x1c1e20,metalness:.82,roughness:1,roughnessMap:rm,normalMap:nm,normalScale:N(.9)}),body=S({color:0x202326,metalness:.88,roughness:.62,roughnessMap:rm}),bare=S({color:0x8d9296,metalness:1,roughness:.3}),rub=S({color:0x101010,roughness:.85}),refl=S({color:0xe6ebf0,metalness:1,roughness:.13,emissive:0xcfe2ff,emissiveIntensity:0,side:THREE.DoubleSide});
    grip.normalMap.repeat.set(3,3);const add=(geo,m,y=0,x=0,z=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.frustumCulled=false;g.add(o);return o},la=(p,m,s=40)=>add(new THREE.LatheGeometry(p.map(([r,y])=>new THREE.Vector2(r,y)),s),m);
    // الذيل والزر
    la([[0,-.108],[.0125,-.108],[.0148,-.1055],[.0158,-.101],[.0158,-.086],[.0148,-.084]],body);la([[0,-.1125],[.006,-.112],[.0082,-.1095],[.0085,-.107]],rub,24);
    la([[.0148,-.084],[.0148,-.0815]],bare);la([[.0155,-.0815],[.0163,-.0795],[.0163,.044],[.0155,.046]],grip);for(const y of[-.045,-.005,.03])la([[.0164,y-.0022],[.0157,y-.0012],[.0157,y+.0012],[.0164,y+.0022]],body);
    // الرقبة وزعانف التبريد
    la([[.0155,.046],[.0148,.048],[.0148,.053],[.017,.056]],body);for(let i=0;i<5;i++){const y=.058+i*.0055;la([[.0165,y],[.0212,y+.0006],[.0216,y+.0018],[.0212,y+.003],[.0165,y+.0036]],body)}
    la([[.0165,.086],[.0222,.0885],[.0252,.098],[.0258,.104],[.0258,.136]],body);la([[.0259,.1035],[.0263,.1042],[.0263,.1052],[.0259,.106]],bare);
    // الإطار الأمامي المسنن
    la([[.0258,.136],[.0266,.1372],[.0266,.1465],[.0258,.1478],[.0232,.1478],[.0226,.1455]],bare);for(let i=0;i<8;i++){const a=i*Math.PI/4,o=add(new THREE.BoxGeometry(.0085,.0032,.0038),bare,.1488,Math.sin(a)*.0246,Math.cos(a)*.0246);o.rotation.y=a}
    // العاكس والباعث والزجاج
    la([[.0035,.121],[.0075,.1235],[.013,.129],[.0185,.137],[.0226,.1455]],refl,48);this.led=add(new THREE.CylinderGeometry(.0034,.0034,.0012,20),new THREE.MeshBasicMaterial({color:0xfff6d8}),.1216);
    const [gc,x]=cv(128,128),gr=x.createRadialGradient(64,64,0,64,64,64);for(const [a,v] of[[0,1],[.18,.95],[.4,.55],[.72,.32],[1,.12]])gr.addColorStop(a,`rgba(236,244,255,${v})`);x.fillStyle=gr;x.fillRect(0,0,128,128);this.glow=add(new THREE.CircleGeometry(.0226,40),new THREE.MeshBasicMaterial({map:tex(gc,{srgb:1}),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}),.1452);this.glow.rotation.x=-Math.PI/2;
    const gl=add(new THREE.CircleGeometry(.0228,40),S({color:0x9fb4bd,metalness:0,roughness:.05,transparent:true,opacity:.16}),.1458);gl.rotation.x=-Math.PI/2;
    // مفتاح جانبي ومشبك وحبل معصم
    const sw=add(new THREE.CapsuleGeometry(.0052,.007,4,12),rub,.066,0,.0205);sw.scale.z=.5;const cl=add(new THREE.BoxGeometry(.0065,.075,.0012),bare,-.052,-.0195,0);cl.rotation.y=Math.PI/2;add(new THREE.BoxGeometry(.005,.004,.0065),bare,-.0165,-.0175,0);
    const pts=[[0,-.104,.014],[.004,-.125,.022],[.012,-.155,.024],[.018,-.182,.014],[.010,-.196,.002],[0,-.18,.006],[-.002,-.15,.016],[0,-.12,.017],[0,-.104,.014]].map(p=>new THREE.Vector3(...p));this.cord=add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),48,.0013,6),rub);
    this.refl=refl;this.v=0;this.dip=0;this.kick=0;this.on=0;this.tx=this.ty=0;this.t=0}
  // يعيد معامل شدة الضوء: 0..1، ويحرّك البقعة خلف نظرتك بقليل
  update(dt,on,near,spot,s){this.t+=dt;const t=this.t;if(on!==this.on){this.on=on;this.kick=1}this.kick=Math.max(0,this.kick-dt*6);
    if(near>.3&&this.dip<=0&&Math.random()<dt*(near-.2)*5)this.dip=.05+Math.random()*.16;this.dip-=dt;let k=on?1:0;if(on&&this.dip>0)k*=.12+Math.random()*.4;if(on&&s.dim>0)k*=Math.random()<.2?.35:.06;this.v+=(k-this.v)*Math.min(1,dt*(k>this.v?38:55));const v=this.v*(1-.012*Math.sin(t*47)*Math.sin(t*13));
    const w=.0035+fx.fear.value*.03,hx=(Math.sin(t*1.7)+.6*Math.sin(t*3.1+1))*w+Math.sin(s.bob)*.013*s.a,hy=(Math.sin(t*1.3+2)+.6*Math.sin(t*2.7))*w-Math.abs(Math.sin(s.bob))*.014*s.a;this.tx+=(s.sx*.9-this.tx)*Math.min(1,dt*14);this.ty+=(s.sy*.8-this.ty)*Math.min(1,dt*14);const C=(a)=>Math.max(-.3,Math.min(.3,a));
    spot.target.position.set(-.05+5*(C(this.tx)+hx),-.35+5*(C(-this.ty)+hy)-this.kick*.12,-5);this.g.rotation.order='XYZ';this.cord.rotation.z=Math.sin(s.bob+.6)*.22*s.a-C(this.tx)*1.4+Math.sin(t*1.1)*.03;
    this.glow.material.opacity=v;this.refl.emissiveIntensity=v*1.4;this.led.material.color.setRGB(.25+v*3,.24+v*2.9,.18+v*2.5);this.aim=[C(this.tx)+hx,C(-this.ty)+hy];return v}
}
