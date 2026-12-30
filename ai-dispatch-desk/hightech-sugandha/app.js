const OWNER_URL='https://sugandha-owners.dhruva-rajagopal.workers.dev/';   // the owners' site: it asks for an email code
{
setTimeout(()=>{const $=i=>document.getElementById(i), cv=$('c'), gl=cv.getContext('webgl2',{antialias:true,alpha:false});
if(!gl){$('fail').hidden=false}else{

/* ---------- colours and small helpers ---------- */
const hex=h=>[1,3,5].map(i=>Math.pow(parseInt(h.slice(i,i+2),16)/255,2.2));
const SAGE=hex('#8c9c8e'),SAGED=hex('#75867a'),TERRA=hex('#b0644a'),WHITE=hex('#eeefe9'),CREAM=hex('#ece6d8'),DARK=hex('#2b3234'),
 GREY=hex('#a9adab'),SLAB=hex('#c9ccc4'),WOOD=hex('#8a5a38'),INNER=hex('#efe9dd'),LEAF=hex('#4d6b3c'),PLANT=hex('#5b8045');
const MATTE=0,TILE=1,RAIL=2,PANE=3,FOLI=4,ROAD=5,LAMP=7,SIGN=9,PAVE=10,CORR=11,FLOOR=12,GLOW=8,GRASS=13,WOODF=14,FAB=15,RUG=16,SCREEN=17,METAL=18,PIPE=20,WATER=21,PAINT=22,SHADE=23;
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const coarse=matchMedia('(pointer:coarse)').matches;
/* one corner in 24 bytes: place (3 numbers), direction, colour, material and floor */
class Pile{constructor(g,inn){this.g=g;this.inn=inn;this.n=0;this.grow(8192)}
 grow(c){const b=new ArrayBuffer(c*24);if(this.u)new Uint8Array(b).set(this.u);this.c=c;this.f=new Float32Array(b);this.h=new Int8Array(b);this.w=new Uint16Array(b);this.u=new Uint8Array(b)}
 get length(){return this.n*11}
 push(x,y,z,p,q,r,R,G,B,m,g){if(this.n===this.c)this.grow(this.c*1.6|0);const i=this.n++,k=i*24;this.f[i*6]=x;this.f[i*6+1]=y;this.f[i*6+2]=z;const l=Math.hypot(p,q,r)||1;this.h[k+12]=p/l*127;this.h[k+13]=q/l*127;this.h[k+14]=r/l*127;this.w[i*12+8]=R*65535;this.w[i*12+9]=G*65535;this.w[i*12+10]=B*65535;this.u[k+22]=m;this.u[k+23]=g}
 get(j){const i=j/11|0,o=j%11;return o<3?this.f[i*6+o]:o<6?this.h[i*24+9+o]/127:o<9?this.w[i*12+2+o]/65535:this.u[i*24+13+o]}
 paint(j,c){const i=j/11|0;for(let k=0;k<3;k++)this.w[i*12+8+k]=c[k]*65535;this.u[i*24+22]=0}}
/* kept apart by floor, and by what is inside a home, so that hidden parts can be skipped */
let IN=false,piles={};const solid={push(...a){const k=a[10]*2+(IN?1:0);(piles[k]??=new Pile(a[10],IN)).push(...a)},get length(){return Object.values(piles).reduce((s,p)=>s+p.length,0)},lists:()=>Object.values(piles),drop(){piles={}}};
const clear=[];let grp=0;           // vertex lists: x y z  nx ny nz  r g b  material  group
let XF=null,OUT=null;                       // where the next piece goes; where moving things are collected
const vert=(L,p,n,c,m)=>{if(OUT)L=L===clear?OUT.c:OUT.s;const o=XF;
 if(!o||m===GLOW||m===SHADE){if(o)p=[o[0]+p[0]*o[3]+p[2]*o[4],o[1]+p[1],o[2]-p[0]*o[4]+p[2]*o[3]];L.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],m,grp)}
 else L.push(o[0]+p[0]*o[3]+p[2]*o[4],o[1]+p[1],o[2]-p[0]*o[4]+p[2]*o[3],n[0]*o[3]+n[2]*o[4],n[1],-n[0]*o[4]+n[2]*o[3],c[0],c[1],c[2],m,grp)};
const quad=(L,a,b,c,d,n,col,m)=>{for(const p of[a,b,c,a,c,d])vert(L,p,n,col,m)};
function box(x0,y0,z0,x1,y1,z1,c,m=MATTE){
 const L=m===RAIL?clear:solid,A=[x0,y0,z0],B=[x1,y0,z0],C=[x1,y1,z0],D=[x0,y1,z0],E=[x0,y0,z1],F=[x1,y0,z1],G=[x1,y1,z1],H=[x0,y1,z1];
 quad(L,E,F,G,H,[0,0,1],c,m);quad(L,B,A,D,C,[0,0,-1],c,m);quad(L,F,B,C,G,[1,0,0],c,m);
 quad(L,A,E,H,D,[-1,0,0],c,m);quad(L,H,G,C,D,[0,1,0],c,m);quad(L,A,B,F,E,[0,-1,0],c,m);
}
/* a tube between two points, for poles, trunks, wheels */
function tube(a,b,r0,r1,c,k=10,m=MATTE){
 const d=norm(sub(b,a)),u=norm(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0])),v=cross(d,u);
 const at=(o,r,t)=>o.map((q,i)=>q+r*(Math.cos(t)*u[i]+Math.sin(t)*v[i]));
 for(let i=0;i<k;i++){const s=i/k*6.2832,t=(i+1)/k*6.2832,n0=at([0,0,0],1,s),n1=at([0,0,0],1,t);
  const p=[at(a,r0,s),at(a,r0,t),at(b,r1,t),at(b,r1,s)],n=[n0,n1,n1,n0];
  for(const j of[0,1,2,0,2,3])vert(solid,p[j],n[j],c,m);
  for(const[o,r,e]of[[a,r0,d.map(q=>-q)],[b,r1,d]]){vert(solid,o,e,c,m);vert(solid,at(o,r,s),e,c,m);vert(solid,at(o,r,t),e,c,m)}}
}
/* a flat outline pushed sideways, for car bodies */
function extrude(pts,w,place,c,m){
 const P=(q,s)=>place([q[0],q[1],s*w/2]),N=n=>{const a=place([0,0,0]);return norm(sub(place(n),a))};
 for(const s of[1,-1])for(let i=1;i<pts.length-1;i++)for(const q of[pts[0],pts[i],pts[i+1]])vert(solid,P(q,s),N([0,0,s]),c,m);
 pts.forEach((a,i)=>{const b=pts[(i+1)%pts.length],n=N([b[1]-a[1],a[0]-b[0],0]);quad(solid,P(a,-1),P(a,1),P(b,1),P(b,-1),n,c,m)});
}
function sub(a,b){return a.map((q,i)=>q-b[i])}
function cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function norm(a){const l=Math.hypot(...a)||1;return a.map(q=>q/l)}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}

/* walls run along x (ax 'x', at depth d) or along z (ax 'z', at side d); holes are [from,to,bottom,top] */
const wbox=(ax,d,t,a0,a1,y0,y1,c,m)=>ax==='x'?box(a0,y0,d-t/2,a1,y1,d+t/2,c,m):box(d-t/2,y0,a0,d+t/2,y1,a1,c,m);
function wall(ax,d,a0,a1,y0,y1,c,m=MATTE,holes=[],t=.25){
 let a=a0;for(const[h0,h1,b,e]of holes){
  if(h0>a)wbox(ax,d,t,a,h0,y0,y1,c,m);
  if(b>y0)wbox(ax,d,t,h0,h1,y0,b,c,m);if(e<y1)wbox(ax,d,t,h0,h1,e,y1,c,m);a=h1}
 if(a1>a)wbox(ax,d,t,a,a1,y0,y1,c,m);
}
function pane(ax,d,a0,a1,y0,y1,n=2){
 const f=.07,lit=rnd()<.62?.9:.1;
 wbox(ax,d,.05,a0+f,a1-f,y0+f,y1-f,[rnd(),lit,rnd()],PANE);
 wbox(ax,d,.2,a0,a1,y0,y0+f,WHITE);wbox(ax,d,.2,a0,a1,y1-f,y1,WHITE);
 for(let i=0;i<=n;i++){const p=a0+(a1-a0-f)*i/n;wbox(ax,d,.16,p,p+f,y0,y1,WHITE)}
}
function windows(ax,d,a0,a1,y0,y1,c,m,holes,n){wall(ax,d,a0,a1,y0,y1,c,m,holes);for(const h of holes)pane(ax,d,h[0],h[1],h[2],h[3],n)}
function rail(ax,d,a0,a1,y0,y1){
 wbox(ax,d,.03,a0,a1,y0+.04,y1,[.72,.84,.86],RAIL);wbox(ax,d,.045,a0,a1,y1,y1+.03,GREY);
 const n=Math.max(1,Math.round((a1-a0)/.8));for(let i=0;i<=n;i++){const p=a0+(a1-a0)*i/n;wbox(ax,d,.07,p-.025,p+.025,y0,y0+.14,WHITE)}}
function leaves(x,y,z,r,n,s,c=LEAF,flat=.8){
 for(let i=0;i<n;i++){const d=norm([rnd()-.5,rnd()-.5,rnd()-.5]),q=r*(.55+.45*Math.sqrt(rnd())),p=[x+d[0]*q,y+d[1]*q*flat,z+d[2]*q];
  const u=norm([rnd()-.5,rnd()-.5,rnd()-.5]),v=norm(cross(u,d)),k=s*(.6+rnd()*.8),g=.65+rnd()*.6,col=[c[0]*g*(.85+rnd()*.4),c[1]*g,c[2]*g];
  const w=(i,j)=>p.map((o,t)=>o+k*(i*u[t]+j*v[t]*.6)),N=norm([d[0],d[1]+.45,d[2]]);quad(solid,w(-1,0),w(0,-1),w(1,0),w(0,1),N,col,FOLI)}
}
function pot(x,y,z,s=1){tube([x,y,z],[x,y+.28*s,z],.12*s,.17*s,hex('#8c4a30'),8);leaves(x,y+.52*s,z,.34*s,46,.12*s,PLANT,1)}

/* ---------- the building, from the builder's brochure plan ----------
   12 m wide, 22 m deep. x = left to right from the street, z = towards the street (front wall at 8, back wall at -14).
   3 BHK homes are at the front, 2 BHK homes at the back, lift and stairs on the left between them. */
const H=3.1,base=f=>f?3+(f-1)*H:0,SPLIT=-3.2,BK=-14,T1=-3.93,T2=-1.39,PIER=3.7;
const PLANK=hex('#a67c55'),STONE=hex('#b9bcb8'),LAWN=hex('#5f8a3f'),TW=.13;
const BLOOM=hex('#c23a78'),WARM=hex('#ffd9a0');
function glow(x,y,z,R,c=WARM){const n=k=>[k[0],k[1],R];for(const k of[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])vert(clear,[x,y,z],n(k),c,GLOW)}
const OAK=hex('#a87b4f'),WALNUT=hex('#5f3f2a'),STEEL=hex('#c3c8ca'),BLACK=hex('#1b1e20'),GOLD=hex('#d7a544'),LINEN=hex('#efe8da'),RED=hex('#b8382c');
const patch=(x0,z0,x1,z1,y,c,m=MATTE)=>box(x0,y,z0,x1,y+.025,z1,c,m);
/* soft-edged box: looks upholstered or well made, not like a block */
function rb(x0,y0,z0,x1,y1,z1,c,m=MATTE,r=.05){
 if(m===FAB&&r>=.04)return padded(x0,y0,z0,x1,y1,z1,c,r);
 const lo=[x0,y0,z0],hi=[x1,y1,z1];r=Math.min(r,(x1-x0)/2.01,(y1-y0)/2.01,(z1-z0)/2.01);
 const pt=(a,s)=>s.map((k,i)=>i===a?(k>0?hi[i]:lo[i]):(k>0?hi[i]-r:lo[i]+r)),nm=(a,k)=>[0,1,2].map(i=>i===a?k:0),V=(a,s)=>vert(solid,pt(a,s),nm(a,s[a]),c,m);
 for(let a=0;a<3;a++){const u=(a+1)%3,v=(a+2)%3,S=(i,j,k)=>{const s=[0,0,0];s[a]=i;s[u]=j;s[v]=k;return s};
  for(const i of[-1,1]){for(const[j,k]of[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])V(a,S(i,j,k));
   for(const j of[-1,1]){V(a,S(i,j,-1));V(a,S(i,j,1));V(u,S(i,j,1));V(a,S(i,j,-1));V(u,S(i,j,1));V(u,S(i,j,-1))}}}
 for(const i of[-1,1])for(const j of[-1,1])for(const k of[-1,1])for(let a=0;a<3;a++)V(a,[i,j,k]);
}
/* upholstery: properly round edges and a slightly puffed middle, with smooth shading */
function padded(x0,y0,z0,x1,y1,z1,c,r){
 const h=[(x1-x0)/2,(y1-y0)/2,(z1-z0)/2],o=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],lo=Math.min(...h);r=Math.min(r*1.35,lo*.96);const puff=Math.min(.05,lo*.2);
 const T=h.map(k=>coarse?[-k,-k+r*.6,0,k-r*.6,k]:[-k,-k+r*.42,-k+r,0,k-r,k-r*.42,k]),NS=coarse?4:6;
 for(let a=0;a<3;a++){const u=(a+1)%3,v=(a+2)%3;for(const s of[-1,1]){const at=(i,j)=>{const p=[0,0,0];p[a]=s*h[a];p[u]=T[u][i];p[v]=T[v][j];const n=p.map((q,k)=>Math.min(h[k]-r,Math.max(r-h[k],q))),d=norm(p.map((q,k)=>q-n[k])),U=p[u]/h[u],W=p[v]/h[v],f=puff*(1-U*U)*(1-W*W),P=n.map((q,k)=>o[k]+q+d[k]*r);P[a]+=s*f;
   const N=[...d];N[u]+=2*U/h[u]*(1-W*W)*puff;N[v]+=2*W/h[v]*(1-U*U)*puff;return[P,norm(N)]};
  for(let i=0;i<NS;i++)for(let j=0;j<NS;j++)for(const[k,l]of[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){const g=at(i+k,j+l);vert(solid,g[0],g[1],c,FAB)}}}
}
function ball(x,y,z,r,c,m=MATTE,sy=1,k=10){for(let i=0;i<k;i++)for(let j=0;j<k;j++){const f=(a,b)=>{const t=a/k*Math.PI,p=b/k*6.2832;return[Math.sin(t)*Math.cos(p),Math.cos(t),Math.sin(t)*Math.sin(p)]};for(const q of[f(i,j),f(i+1,j),f(i+1,j+1),f(i,j),f(i+1,j+1),f(i,j+1)])vert(solid,[x+q[0]*r,y+q[1]*r*sy,z+q[2]*r],q,c,m)}}
/* place a piece: everything drawn inside faces +z, then is turned and moved */
function put(x,y,z,deg,fn){const was=IN;if(!XF&&z>6.7)IN=false;const o=XF,a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);XF=o?[o[0]+x*o[3]+z*o[4],o[1]+y,o[2]-x*o[4]+z*o[3],o[3]*c-o[4]*s,o[4]*c+o[3]*s]:[x,y,z,c,s];fn();XF=o;IN=was}
const lamp=(x,y,z,R=.5)=>glow(x,y,z,R);
const pendant=(x,y,z,c=GOLD)=>{tube([x,y+1.95,z],[x,y+2.8,z],.008,.008,BLACK,5);tube([x,y+1.72,z],[x,y+1.95,z],.2,.06,c,18,METAL);tube([x,y+1.7,z],[x,y+1.73,z],.17,.17,WARM,16,LAMP);lamp(x,y+1.7,z,.75)};
const books=(x,y,z,n)=>{let p=x;for(let i=0;i<n;i++){const w=.03+rnd()*.03,h=.17+rnd()*.09;box(p,y,z-.09,p+w,y+h,z+.09,hex(['#b8382c','#2f5d86','#e0b04a','#3f6f5a','#e9e3d6','#6a4a7d'][rnd()*6|0]));p+=w+.004}};
const vase=(x,y,z,c=WHITE)=>{tube([x,y,z],[x,y+.12,z],.04,.07,c,12);tube([x,y+.12,z],[x,y+.22,z],.07,.03,c,12);leaves(x,y+.38,z,.15,34,.055,rnd()<.5?PLANT:BLOOM,1)};
const plant=(x,y,z,h=1.2)=>{tube([x,y,z],[x,y+.34,z],.15,.2,LINEN,16);tube([x,y+.3,z],[x,y+h*.6,z],.02,.015,WALNUT,6);leaves(x,y+h*.78,z,h*.32,130,.13,PLANT,1.25)};
const rug=(w,d,c)=>{box(-w/2,.026,-d/2,w/2,.045,d/2,c,RUG);box(-w/2-.05,.026,-d/2-.05,w/2+.05,.038,d/2+.05,LINEN,FAB)};
function bedD(w,c,c2){
 rb(-w/2,.08,-1.02,w/2,.3,1.02,WALNUT,WOODF);rb(-w/2+.03,.28,-1,w/2-.03,.52,1,WHITE,FAB,.08);rb(-w/2-.03,.34,-.38,w/2+.03,.59,1.05,c,FAB,.09);rb(-w/2-.05,.36,.42,w/2+.05,.62,.86,c2,FAB,.08);
 for(let i=0;i<4;i++)rb(-w/2-.08+i*(w+.16)/4+.01,.1,-1.16,-w/2-.08+(i+1)*(w+.16)/4-.01,1.12,-1.02,c2,FAB,.05);
 for(const s of[-1,1]){rb(s*w/4-w*.21,.5,-.96,s*w/4+w*.21,.68,-.54,WHITE,FAB,.08);rb(s*w/5-.2,.54,-.66,s*w/5+.2,.78,-.48,c2,FAB,.07);
  const x=s*(w/2+.3);rb(x-.2,.08,-1.12,x+.2,.48,-.74,OAK,WOODF,.02);box(x-.17,.27,-.745,x+.17,.28,-.73,BLACK);tube([x,.48,-.93],[x,.64,-.93],.05,.02,GOLD,10,METAL);tube([x,.64,-.93],[x,.84,-.93],.13,.09,WARM,14,LAMP);lamp(x,.74,-.9,.42)}
 books(-.1,.62,.6,0);
}
function sofa3(w,c,c2){
 rb(-w/2,.1,-.42,w/2,.3,.42,c,FAB,.05);rb(-w/2,.24,-.46,w/2,.82,-.22,c,FAB,.09);for(const s of[-1,1])rb(s*w/2-.1,.1,-.44,s*w/2+.1,.6,.44,c,FAB,.08);
 const n=Math.round(w/.75);for(let i=0;i<n;i++){const a=-w/2+.11+i*(w-.22)/n,b=a+(w-.22)/n-.015;rb(a,.29,-.24,b,.47,.43,c,FAB,.07);rb(a,.44,-.3,b,.86,-.12,c,FAB,.08)}
 rb(-w/2+.14,.46,-.14,-w/2+.5,.8,.02,c2,FAB,.07);rb(w/2-.5,.46,-.14,w/2-.14,.8,.02,c2,FAB,.07);for(const x of[-w/2+.08,w/2-.08])for(const z of[-.36,.36])tube([x,0,z],[x,.12,z],.02,.03,GOLD,8,METAL);
}
const armchair=(c)=>{rb(-.4,.1,-.4,.4,.42,.4,c,FAB,.07);rb(-.4,.3,-.44,.4,.92,-.2,c,FAB,.1);for(const s of[-1,1])rb(s*.38-.08,.1,-.42,s*.38+.08,.62,.38,c,FAB,.07);rb(-.2,.42,-.2,.2,.72,-.06,LINEN,FAB,.07);for(const x of[-.3,.3])for(const z of[-.3,.3])tube([x,0,z],[x,.12,z],.02,.03,WALNUT,8)};
function tvunit(w){
 for(let i=0;i<w/.09;i++)box(-w/2+i*.09,.5,-.23,-w/2+i*.09+.055,2.25,-.2,OAK,WOODF);
 rb(-w/2,.14,-.22,w/2,.5,.2,WALNUT,WOODF,.02);for(let i=1;i<4;i++)box(-w/2+i*w/4-.004,.16,.2,-w/2+i*w/4+.004,.48,.206,BLACK);for(const x of[-w/2+.1,w/2-.1])tube([x,0,0],[x,.15,0],.025,.03,GOLD,8,METAL);
 rb(-.74,.74,-.18,.74,1.6,-.12,BLACK,METAL,.015);box(-.71,.77,-.121,.71,1.57,-.112,[.5,.5,.5],SCREEN);rb(-.45,.51,-.08,.45,.58,.02,BLACK,FAB,.02);vase(-w/2+.16,.5,.02);books(w/2-.32,.5,0,5);lamp(0,1.2,.1,1);
}
const tvwall=()=>{rb(-.52,1.05,-.05,.52,1.66,0,BLACK,METAL,.012);box(-.5,1.07,0,.5,1.64,.006,[.5,.5,.5],SCREEN);rb(-.6,.35,-.05,.6,.55,.26,OAK,WOODF,.02);vase(.42,.55,.1)};
const coffee=()=>{tube([0,.36,0],[0,.41,0],.46,.46,WALNUT,28,WOODF);tube([0,.02,0],[0,.36,0],.2,.05,GOLD,14,METAL);books(-.25,.41,.08,3);vase(.12,.41,-.08);tube([.2,.41,.2],[.2,.49,.2],.03,.04,WHITE,12)};
const chair=(c=TERRA)=>{rb(-.21,.42,-.21,.21,.5,.21,c,FAB,.04);rb(-.2,.5,-.24,.2,.96,-.18,c,FAB,.04);for(const x of[-.17,.17])for(const z of[-.17,.17])tube([x,0,z],[x*.9,.44,z*.9],.014,.02,WALNUT,7)};
function diningT(w,c){rb(-w/2,.7,-.42,w/2,.76,.42,WALNUT,WOODF,.025);for(const s of[-1,1])rb(s*(w/2-.25)-.05,0,-.28,s*(w/2-.25)+.05,.7,.28,BLACK,METAL,.02);
 const n=w>1.7?3:2;for(let i=0;i<n;i++){const x=(i-(n-1)/2)*.58;put(x,0,-.66,0,()=>chair(c));put(x,0,.66,180,()=>chair(c));for(const s of[-1,1]){tube([x,.762,s*.26],[x,.775,s*.26],.11,.13,WHITE,18,METAL);tube([x,.775,s*.26],[x,.81,s*.26],.03,.07,GOLD,12,METAL);tube([x+.17,.76,s*.2],[x+.17,.87,s*.2],.022,.03,STEEL,10,METAL)}}
 tube([0,.76,0],[0,.83,0],.08,.16,hex('#d9e4e2'),18,METAL);for(let i=0;i<6;i++)ball(Math.cos(i)*.08,.86,Math.sin(i)*.08,.045,hex(['#d9512c','#e9a92f','#6f9a3a'][i%3]),MATTE,1,7);pendant(-.35,0,0);pendant(.35,0,0)}
const pot2=(x,y,z,r,c,lid)=>{tube([x,y,z],[x,y+r*.75,z],r*.86,r,c,18,METAL);if(lid){tube([x,y+r*.75,z],[x,y+r*.95,z],r,r*.25,c,18,METAL);ball(x,y+r*1.02,z,.018,BLACK,MATTE,1,6)}for(const s of[-1,1])box(x+s*r-.03,y+r*.5,z-.015,x+s*r+.03+.02*s,y+r*.62,z+.015,BLACK)};
function kitchen(w,c){
 rb(-w/2,.08,-.3,w/2,.84,.27,c,PAINT,.015);box(-w/2,0,-.3,w/2,.08,.2,BLACK);for(let i=1;i<w/.5;i++)box(-w/2+i*.5-.004,.1,.27,-w/2+i*.5+.004,.82,.276,BLACK);for(let i=0;i<w/.5-.5;i++)box(-w/2+i*.5+.15,.74,.275,-w/2+i*.5+.35,.76,.295,GOLD,METAL);
 rb(-w/2-.02,.84,-.31,w/2+.02,.9,.31,BLACK,METAL,.012);box(-w/2,.9,-.31,w/2,1.46,-.29,hex('#e7ece9'),TILE);rb(-w/2,1.46,-.31,-.38,2.12,.02,LINEN,PAINT,.012);rb(.38,1.46,-.31,w/2,2.12,.02,LINEN,PAINT,.012);for(let x=-w/2+.5;x<w/2-.1;x+=.5)if(Math.abs(x)>.4)box(x-.003,1.48,.02,x+.003,2.1,.025,STONE);
 rb(-.34,1.5,-.31,.34,1.62,.1,STEEL,METAL,.02);rb(-.13,1.62,-.31,.13,2.4,-.1,STEEL,METAL,.02);rb(-.36,.9,-.22,.36,.925,.22,BLACK,METAL,.01);for(const[x,z]of[[-.2,-.1],[.2,-.1],[-.2,.12],[.2,.12]])tube([x,.925,z],[x,.945,z],.07,.07,hex('#5a5f62'),14,METAL);
 pot2(-.2,.945,-.1,.13,STEEL,1);pot2(.2,.945,.1,.14,BLACK,0);
 const s=-w/2+.38;rb(s-.24,.895,-.18,s+.24,.91,.18,STEEL,METAL,.01);box(s-.2,.908,-.14,s+.2,.913,.14,hex('#737a7d'),METAL);tube([s,.9,-.23],[s,1.16,-.23],.014,.014,STEEL,8,METAL);tube([s,1.16,-.23],[s,1.13,-.08],.014,.012,STEEL,8,METAL);
 for(let i=0;i<5;i++){const x=.5+i*.13;if(x<w/2-.06){tube([x,.9,-.2],[x,1.04+.02*(i%2),-.2],.05,.05,STEEL,12,METAL);ball(x,1.06+.02*(i%2),-.2,.03,GOLD,METAL,.7,7)}}
 for(let i=0;i<4;i++){const x=-.42-i*.075;tube([x,1.38,-.27],[x,1.14,-.27],.006,.006,STEEL,5,METAL);tube([x,1.14,-.275],[x,1.13,-.24],.035,.03,STEEL,9,METAL)}tube([-.72,1.38,-.27],[-.38,1.38,-.27],.008,.008,GOLD,6,METAL);
 if(w>2.2){const m=w/2-.22;rb(m-.09,.9,-.05,m+.09,1.03,.13,RED,PAINT,.03);tube([m,1.03,.04],[m,1.24,.04],.05,.065,hex('#cfe2e6'),12,METAL)}lamp(0,1.45,.05,.8);
}
const counter=(w,c)=>{rb(-w/2,.08,-.3,w/2,.84,.27,c,PAINT,.015);rb(-w/2-.02,.84,-.31,w/2+.02,.9,.31,BLACK,METAL,.012);rb(-.24,.9,-.2,.24,1.16,.14,BLACK,METAL,.02);box(-.2,.94,.14,.1,1.12,.145,hex('#3a4448'),METAL);for(let i=0;i<4;i++)tube([w/2-.26+i*.045,1,-.12],[w/2-.25+i*.045,1,-.12],.1,.1,WHITE,16,METAL)};
const fridge=()=>{rb(-.42,.03,-.34,.42,1.84,.3,hex('#aeb5b8'),METAL,.03);box(-.42,.68,.3,.42,.69,.304,BLACK);for(const y of[[.35,.62],[.8,1.4]])tube([-.33,y[0],.33],[-.33,y[1],.33],.012,.012,STEEL,7,METAL);box(.05,1.2,.3,.27,1.42,.306,[.4,.5,.6],SCREEN)};
const wardrobe=(w,c=LINEN)=>{rb(-w/2,.02,-.29,w/2,2.2,.27,c,PAINT,.015);const n=Math.round(w/.52);for(let i=1;i<n;i++)box(-w/2+i*w/n-.004,.06,.27,-w/2+i*w/n+.004,2.16,.276,WALNUT);box(-w/2+w/n+.03,.12,.272,-w/2+2*w/n-.03,2.1,.28,hex('#9fb0b5'),METAL);for(let i=0;i<n;i++)box(-w/2+(i+.5)*w/n+(i%2?-1:1)*(w/n/2-.05)-.008,1,.275,-w/2+(i+.5)*w/n+(i%2?-1:1)*(w/n/2-.05)+.008,1.25,.3,GOLD,METAL)};
const desk=()=>{rb(-.65,.7,-.27,.65,.75,.27,OAK,WOODF,.015);for(const x of[-.58,.58])rb(x-.03,0,-.24,x+.03,.7,.24,BLACK,METAL,.01);rb(-.2,.75,-.06,.16,.77,.18,STEEL,METAL,.008);box(-.2,.77,-.08,.16,1,-.065,BLACK);box(-.185,.785,-.064,.145,.985,-.06,[.5,.5,.5],SCREEN);books(.28,.75,-.14,6);tube([-.48,.75,-.12],[-.48,1.05,-.12],.015,.012,GOLD,7,METAL);ball(-.42,1.07,-.08,.06,WARM,LAMP,1,8);lamp(-.42,1.05,-.05,.4);put(-.02,0,.3,180,()=>chair(hex('#3f6f7a')))};
const shelf=(w=1)=>{for(const x of[-w/2,w/2-.03])box(x,0,-.15,x+.03,2,.15,WALNUT,WOODF);for(let i=0;i<5;i++){box(-w/2,.1+i*.45,-.15,w/2,.13+i*.45,.15,WALNUT,WOODF);if(i<4){books(-w/2+.08+(i%2)*.1,.13+i*.45,0,7+i);if(i%2)vase(w/2-.15,.13+i*.45,0)}}};
function bathset(w,d,flip,bare){ // toilet, basin, mirror, glass shower
 const s=flip?-1:1;box(-w/2,.026,-d/2,w/2,.03,d/2,STONE,FLOOR);rb(s*w*.08-.19,.0,-d/2+.06,s*w*.08+.19,.42,-d/2+.62,WHITE,PAINT,.09);rb(s*w*.08-.2,.4,-d/2+.02,s*w*.08+.2,.82,-d/2+.18,WHITE,PAINT,.05);
 const x=s*(w/2-.5);rb(x-.38,.35,-d/2+.02,x+.38,.8,-d/2+.46,WALNUT,WOODF,.015);tube([x,.8,-d/2+.24],[x,.92,-d/2+.24],.13,.2,WHITE,18,PAINT);tube([x,.8,-d/2+.06],[x,1.05,-d/2+.06],.013,.013,GOLD,7,METAL);tube([x,1.05,-d/2+.06],[x,1.02,-d/2+.18],.013,.011,GOLD,7,METAL);tube([x,1.5,-d/2+.02],[x,1.5,-d/2+.045],.32,.32,hex('#b9cdd2'),26,METAL);lamp(x,1.6,-d/2+.2,.5);
 const e=-s*(w/2-.85);box(Math.min(e,-s*w/2),.03,-d/2,Math.max(e,-s*w/2),.05,d/2,hex('#6f8f8f'),TILE);box(e-.012,.05,-d/2,e+.012,1.95,d/2-.55,[.62,.78,.82],RAIL);const h=-s*(w/2-.4);tube([h,.9,-d/2+.05],[h,2.05,-d/2+.05],.013,.013,GOLD,7,METAL);tube([h,2.03,-d/2+.3],[h,2.06,-d/2+.3],.13,.13,GOLD,16,METAL);tube([h,2.05,-d/2+.05],[h,2.05,-d/2+.3],.012,.012,GOLD,6,METAL);
 if(!bare)for(let i=0;i<2;i++)rb(x-.3+i*.32,1.1,d/2-.1,x-.05+i*.32,1.55,d/2-.05,i?WHITE:hex('#7fa7a4'),FAB,.02)}
const washer=()=>{rb(-.31,.02,-.3,.31,.86,.3,WHITE,PAINT,.04);tube([0,.42,.29],[0,.42,.33],.2,.2,STEEL,22,METAL);tube([0,.42,.33],[0,.42,.34],.15,.15,hex('#2b3a42'),22,METAL);box(-.26,.74,.3,.05,.82,.304,BLACK);tube([.17,.78,.3],[.17,.78,.33],.035,.035,STEEL,12,METAL);rb(-.2,.86,-.15,.2,1.08,.1,hex('#6b8fb0'),FAB,.05)};
const buckets=()=>{for(const[x,z,c]of[[0,0,'#2f6fa8'],[.34,.08,'#d0452f']]){tube([x,0,z],[x,.28,z],.1,.14,hex(c),16,PAINT);tube([x,.26,z],[x,.285,z],.145,.145,hex(c),16,PAINT)}};
const dryer=()=>{for(const x of[-.4,.4]){tube([x,0,-.25],[x,.95,.1],.01,.01,STEEL,5,METAL);tube([x,0,.25],[x,.95,-.1],.01,.01,STEEL,5,METAL)}for(let i=0;i<4;i++){const z=-.12+i*.08;tube([-.4,.94,z],[.4,.94,z],.005,.005,STEEL,4,METAL)}for(const[x,c]of[[-.25,'#e4d6b8'],[.02,'#b8506a'],[.26,'#5e86a8']])rb(x-.11,.42,-.13,x+.11,.95,-.1,hex(c),FAB,.01)};
const mandir=()=>{rb(-.34,0,-.18,.34,.7,.18,WALNUT,WOODF,.02);for(const x of[-.28,.28])tube([x,.7,.12],[x,1.25,.12],.025,.025,GOLD,10,METAL);box(-.32,.7,-.17,.32,1.25,-.14,GOLD,METAL);tube([0,1.25,0],[0,1.5,0],.36,.1,GOLD,4,METAL);ball(0,1.56,0,.07,GOLD,METAL,1.3);rb(-.1,.7,-.1,.1,1.02,.02,hex('#e98a2b'),PAINT,.05);ball(0,1.08,-.04,.07,GOLD,METAL);for(const x of[-.2,.2]){tube([x,.7,.1],[x,.76,.1],.03,.05,GOLD,10,METAL);ball(x,.79,.1,.02,WARM,LAMP,1.6,6);lamp(x,.8,.12,.3)}for(let i=0;i<9;i++)ball(-.26+i*.065,1.2-Math.sin(i/8*3.14)*.1,.15,.028,i%2?hex('#f0a51e'):hex('#e8641e'),MATTE,1,6)};
const drape=(w,c)=>{tube([-w/2-.35,2.52,0],[w/2+.35,2.52,0],.015,.015,GOLD,7,METAL);for(const s of[-1,1])for(let i=0;i<5;i++)tube([s*(w/2+.02+i*.07),.06,.03*(i%2)],[s*(w/2+.02+i*.07),2.5,.03*(i%2)],.045,.03,c,8,FAB)};
const art=(w,h,a,b)=>{rb(-w/2,1.25,0,w/2,1.25+h,.03,BLACK,MATTE,.008);box(-w/2+.04,1.29,.03,w/2-.04,1.21+h,.034,LINEN);tube([-w*.1,1.25+h*.55,.034],[-w*.1,1.25+h*.55,.038],h*.22,h*.22,a,20);box(-w*.3,1.25+h*.2,.036,w*.32,1.25+h*.38,.04,b)};
const shoes=()=>{rb(-.45,.05,-.16,.45,.5,.16,OAK,WOODF,.02);vase(.28,.5,0);for(let i=0;i<3;i++)rb(-.36+i*.24,.0,.2,-.26+i*.24,.08,.42,[BLACK,TERRA,WHITE][i],PAINT,.03)};
const jhoola=()=>{for(const x of[-.85,.85]){tube([x,0,-.4],[x,2.1,0],.035,.03,WALNUT,9,WOODF);tube([x,0,.4],[x,2.1,0],.035,.03,WALNUT,9,WOODF);for(const z of[-.2,.2])tube([x*.75,.5,z],[x*.75,2.06,0],.01,.01,GOLD,6,METAL)}tube([-.9,2.1,0],[.9,2.1,0],.04,.04,WALNUT,10,WOODF);rb(-.72,.44,-.28,.72,.52,.28,WALNUT,WOODF,.02);rb(-.66,.5,-.25,.66,.6,.25,hex('#d98a2b'),FAB,.05);rb(-.6,.58,-.26,-.25,.86,-.14,BLOOM,FAB,.06);rb(.25,.58,-.26,.6,.86,-.14,BLOOM,FAB,.06)};
const seat2=(c)=>{for(const s of[-1,1])put(s*.55,0,0,-s*28,()=>{rb(-.27,.3,-.27,.27,.42,.27,c,FAB,.05);rb(-.27,.4,-.3,.27,.82,-.22,OAK,WOODF,.03);for(const x of[-.23,.23])for(const z of[-.23,.23])tube([x,0,z],[x,.32,z],.018,.02,OAK,7)});tube([0,.4,.05],[0,.44,.05],.2,.2,OAK,18,WOODF);tube([0,0,.05],[0,.4,.05],.1,.02,BLACK,9,METAL);tube([.05,.44,.02],[.05,.52,.02],.03,.04,WHITE,10,PAINT)};

/* inside walls, with doors standing open */
const door=(ax,d,p,y)=>{const c=hex('#8a6243');ax==='x'?rb(p,y+.03,d,p+.045,y+2.06,d+.78,c,WOODF,.008):rb(d,y+.03,p,d+.78,y+2.06,p+.045,c,WOODF,.008)};
const inX=(y,d,a,b,...h)=>{wall('x',d,a,b,y,y+H-.25,INNER,0,h.map(([p,q])=>[p,q,y,y+2.1]),TW);wbox('x',d,TW+.03,a,b,y+.02,y+.1,WHITE)},inZ=(y,d,a,b,...h)=>{wall('z',d,a,b,y,y+H-.25,INNER,0,h.map(([p,q])=>[p,q,y,y+2.1]),TW)};
const accent=(ax,d,a,b,y,c)=>wbox(ax,d,.02,a,b,y+.05,y+H-.3,c,MATTE);
function core(y){
 inZ(y,-3.3,-8.4,-1.6,[-6.1,-5.1]);inX(y,-1.6,-5.8,-3.3);inX(y,-8.4,-5.8,-3.3);inX(y,-6.4,-5.8,-3.3,[-5.15,-4.05]);
 /* lift shaft: steel door frame, call button, floor display, guide rails, a light on the landing */
 for(const x of[-5.21,-4.05])box(x,y+.02,-6.49,x+.06,y+2.16,-6.3,STEEL,METAL);box(-5.21,y+2.1,-6.49,-3.99,y+2.16,-6.3,STEEL,METAL);box(-5.15,y-.02,-6.5,-4.05,y+.012,-6.3,GOLD,METAL);
 rb(-3.86,y+.95,-6.34,-3.7,y+1.3,-6.31,STEEL,METAL,.01);for(const k of[1.06,1.19])tube([-3.78,y+k,-6.31],[-3.78,y+k,-6.29],.03,.03,k>1.1?WARM:GOLD,12,LAMP);
 rb(-4.8,y+2.2,-6.34,-4.4,y+2.46,-6.3,BLACK,METAL,.01);put(-4.6,y+2.33,-6.297,0,()=>write(['G','1','2','3','4','T'][y?Math.round((y-3)/H)+1:0],.16,hex('#ffa04a'),LAMP));
 const e=y+(y>15?2.95:H);for(const x of[-5.62,-3.58]){box(x-.02,y-.2,-7.36,x+.02,e,-7.24,STEEL,METAL);box(x-.05,y+1.4,-7.4,x+.05,y+1.46,-7.2,BLACK,METAL)}
 tube([-4.6,y+2.5,-5.75],[-4.6,y+2.62,-5.75],.16,.1,WARM,16,LAMP);glow(-4.6,y+2.48,-5.7,.6);patch(-5.72,-6.32,-3.38,-5.02,y,STONE,FLOOR);
 /* stairs start at the landing, turn at the far wall and come back one floor higher; the top landing has a railing */
 if(y>15){for(const h of[.5,1])tube([-4.6,y+h,-4.93],[-4.6,y+h,-1.72],.02,.02,STEEL,8,METAL),tube([-5.75,y+h,-4.93],[-4.6,y+h,-4.93],.02,.02,STEEL,8,METAL);for(const z of[-4.93,-3.9,-2.8,-1.75])tube([-4.6,y,z],[-4.6,y+1,z],.02,.02,STEEL,8,METAL);return}
 for(let i=0;i<9;i++){box(-5.75,y+i*.17,-5+i*.36,-4.65,y+i*.17+.14,-4.65+i*.36,SLAB);box(-4.55,y+1.55+i*.17,-2-i*.36,-3.45,y+1.7+i*.17,-1.65-i*.36,SLAB)}
 box(-5.75,y+1.42,-2,-3.45,y+1.54,-1.66,SLAB);tube([-4.66,y+1,-4.9],[-4.66,y+2.45,-1.9],.02,.02,STEEL,8,METAL);tube([-4.54,y+2.5,-1.9],[-4.54,y+3.95,-4.9],.02,.02,STEEL,8,METAL);for(let i=0;i<4;i++)tube([-4.66,y+.1+i*.46,-4.8+i*.94],[-4.66,y+1.05+i*.455,-4.8+i*.94],.014,.014,STEEL,6,METAL);
}
/* letters and numbers drawn with small round strokes, for name plates and floor displays: put them on a wall, reading along +x */
const GLYPH={A:[[0,0,.5,1,1,0],[.2,.38,.8,.38]],B:[[0,0,0,1,.6,1,.8,.85,.8,.65,.6,.52,0,.52],[.6,.52,.9,.4,.9,.14,.65,0,0,0]],1:[[.2,.78,.55,1,.55,0]],2:[[.05,.8,.25,1,.7,1,.9,.8,.85,.58,.05,0,.95,0]],3:[[.05,.9,.3,1,.7,1,.88,.8,.75,.56,.4,.53,.75,.5,.92,.25,.7,0,.3,0,.05,.12]],4:[[.7,0,.7,1,.05,.3,.95,.3]],S:[[.9,.85,.7,1,.25,1,.08,.85,.08,.65,.3,.53,.7,.47,.92,.33,.92,.14,.72,0,.25,0,.05,.15]],E:[[.9,1,.05,1,.05,0,.9,0],[.05,.52,.7,.52]],C:[[.92,.82,.68,1,.3,1,.05,.72,.05,.28,.3,0,.68,0,.92,.18]],U:[[.05,1,.05,.2,.28,0,.7,0,.95,.2,.95,1]],R:[[.05,0,.05,1,.65,1,.9,.86,.9,.64,.65,.5,.05,.5],[.5,.5,.92,0]],I:[[.5,0,.5,1]],Y:[[.02,1,.5,.5,.98,1],[.5,.5,.5,0]],O:[[.3,0,.05,.28,.05,.72,.3,1,.7,1,.95,.72,.95,.28,.7,0,.3,0]],W:[[0,1,.22,0,.5,.75,.78,0,1,1]],N:[[.05,0,.05,1,.93,0,.93,1]],L:[[.1,1,.1,0,.9,0]],F:[[.1,0,.1,1,.92,1],[.1,.52,.7,.52]],G:[[.9,.82,.65,1,.3,1,.05,.72,.05,.28,.3,0,.7,0,.9,.18,.9,.46,.55,.46]],T:[[0,1,1,1],[.5,1,.5,0]]};
const write=(t,h,c,m=MATTE)=>{const w=h*.62,g=h*.28,W=t.length*w+(t.length-1)*g;[...t].forEach((k,i)=>{const X=i*(w+g)-W/2;for(const l of GLYPH[k])for(let j=0;j+3<l.length;j+=2)tube([X+l[j]*w,(l[j+1]-.5)*h,0],[X+l[j+2]*w,(l[j+3]-.5)*h,0],h*.075,h*.075,c,6,m)})};
/* the lobby that both homes of a floor share: lift and stairs on one side, B home at the back, A home in front */
function lobby(y,f){
 inZ(y,-1.7,-8.4,-7);inX(y,-8.4,-3.3,-1.7,[-3.1,-2.1]);const frame=(z,s)=>{for(const x of[-3.17,-2.1])rb(x,y,z-.1,x+.07,y+2.17,z+.1,WALNUT,WOODF,.01);rb(-3.17,y+2.1,z-.1,-2.03,y+2.17,z+.1,WALNUT,WOODF,.01);
  /* a string of mango leaves and marigolds over the door, and a mat before it */
  for(let i=0;i<9;i++){const x=-3.08+i*.12,h=y+2.25-Math.sin(i/8*3.14)*.05;if(i%2)ball(x,h-.02,z+s*.12,.035,i%4===1?hex('#f0a51e'):hex('#e8641e'),MATTE,1,7);else{const c=hex('#4f8a35');box(x-.022,h-.16,z+s*.118,x+.022,h,z+s*.124,c)}}
  box(-3.02,y+.026,z+s*.18,-2.18,y+.045,z+s*.68,hex('#8a4a32'),RUG)};
 frame(-8.4,1);if(f<4)frame(SPLIT,-1);
 patch(-3.22,-8.3,-1.78,-3.3,y,STONE,FLOOR);tube([-2.5,y+2.56,-5.8],[-2.5,y+2.66,-5.8],.24,.2,WARM,24,LAMP);glow(-2.5,y+2.52,-5.8,.8);
 rb(-3.235,y+2.2,-5.92,-3.21,y+2.46,-5.28,BLACK,METAL,.008);put(-3.2,y+2.33,-5.6,90,()=>write('LIFT',.13,hex('#ffa04a'),LAMP));
 plant(-1.98,y,-7.95,.95);put(-1.93,y,-4.45,-90,shoes);accent('z',-1.78,-7,-5.2,y,PAL[f-1][8]);put(-1.765,y,-6.1,-90,()=>art(.95,.65,PAL[f-1][7],PAL[f-1][4]));
}
const PAL=[['#6c8fa8','#2f5670','#c08a6a','#8a4f35','#8796b4','#4d5b86','#b5694a','#e2b04a','#33524f'],['#a9b7a0','#4f6b52','#d0a08a','#8f4a4a','#9fb6bd','#3f6f7a','#5f7f86','#d98a4b','#7a3b34'],['#c9a7b0','#7c4258','#9db4a6','#3f6656','#d8c39a','#9a6b34','#76805f','#d6b25a','#274a5c'],['#8fa9bd','#31506e','#cfb497','#7d5638','#a7b89a','#54704a','#a36a55','#eadfc8','#4a3f63']].map(p=>p.map(hex));
function home3(f,y){const p=PAL[f-1];
 patch(-5.85,3.95,-1.95,7.75,y,OAK,WOODF);patch(-5.85,-1.5,-1.95,1.95,y,OAK,WOODF);patch(2.15,3.95,5.85,7.4,y,OAK,WOODF);
 inZ(y,-1.9,-1.6,7.8,[.9,1.8],[4.1,5]);door('z',-2.72,.84,y);door('z',-2.72,4.12,y);inX(y,3.9,-5.9,-1.9);inX(y,2,-5.9,-1.9,[-2.9,-2.1]);inZ(y,-3,2,3.9,[2.75,3.6]);inZ(y,2.1,3.9,6.6,[4.1,5]);door('z',2.14,4.12,y);inX(y,3.9,2.1,5.9);inX(y,2,3.1,5.9);inZ(y,3.1,2,3.9,[2.75,3.6]);
 accent('z',-5.74,3.98,7.7,y,p[1]);accent('z',5.74,3.98,7.4,y,p[5]);accent('z',-1.82,1.9,4,y,p[8]);
 put(-4.62,y+.025,6.25,90,()=>{bedD(1.7,p[0],p[1]);put(0,0,.5,0,()=>rug(2.6,1.7,p[1]))});put(-4.35,y,4.3,0,()=>wardrobe(2.3));put(-2.02,y,6.7,-90,tvwall);put(-4.6,y,7.6,180,()=>drape(1.25,LINEN));plant(-2.4,y,7.3,1.1);
 put(-4.62,y+.025,-.35,90,()=>{bedD(1.5,p[2],p[3]);put(0,0,.5,0,()=>rug(2.2,1.6,p[3]))});put(-2.3,y,-.5,-90,()=>wardrobe(1.7));put(-4.7,y,1.62,180,desk);
 put(4.62,y+.025,5.85,-90,()=>{bedD(1.6,p[4],p[5]);put(0,0,.5,0,()=>rug(2.3,1.6,p[5]))});put(2.5,y,6.1,90,()=>wardrobe(1.5));put(4.4,y,3.98,0,()=>art(.9,.6,p[7],p[4]));
 put(-1.62,y,2.95,90,()=>tvunit(1.9));put(.05,y,3,0,()=>{rug(1.7,2.6,p[6]);coffee()});put(1.55,y,3,-90,()=>sofa3(2.2,p[6],p[7]));put(.1,y,5.35,180,()=>armchair(p[7]));plant(-1.45,y,6.1,1.5);plant(1.72,y,6.15,1.2);
 put(2.75,y,.3,0,()=>diningT(1.6,p[7]));put(4.1,y,-2.82,0,()=>kitchen(2.7,p[8]));put(2.2,y,-2.78,0,fridge);put(5.55,y,-1.75,-90,()=>counter(.9,p[8]));
 inZ(y,4.3,-1,2,[-.3,.6]);patch(4.35,-1,5.85,2,y,TERRA,FLOOR);inX(y,-.95,4.3,5.9);put(5.5,y,1.55,-90,washer);put(4.65,y,-.6,0,buckets);put(5.2,y,.2,90,dryer);
 put(-4.45,y,2.95,0,()=>bathset(2.8,1.8));put(4.5,y,2.95,0,()=>bathset(2.7,1.8,1));put(.5,y,-2.95,0,mandir);put(-1.1,y,-3,0,shoes);put(-.3,y,-1.62,0,()=>0);put(-1.8,y,-.6,90,()=>art(.7,.8,p[0],p[7]));
 put(.35,y,8.35,180,()=>seat2(p[7]));
}
function home2(y,f){const p=PAL[f%4];
 patch(-5.85,-13.75,-1.95,-10.15,y,OAK,WOODF);patch(-1.55,-6.9,4.2,-3.3,y,OAK,WOODF);
 inZ(y,-1.9,-13.9,-9.4,[-11.2,-10.3]);door('z',-2.72,-11.18,y);inX(y,-10.1,-5.9,-1.9,[-3,-2.2]);inZ(y,-3.3,-10.1,-8.4,[-9.4,-8.55]);
 inX(y,-7,-1.7,4.3,[-1.4,-.5]);door('x',-7.82,-1.38,y);inZ(y,-1.7,-7,-3.2);inZ(y,4.3,-13,-3.2,[-10,-9.1],[-6.4,-5.6],[-4.4,-3.6]);inX(y,-11.2,1.3,4.3);inX(y,-7.7,4.3,5.9);inX(y,-5,4.3,5.9);
 patch(4.35,-12.9,5.85,-7.8,y,TERRA,FLOOR);patch(4.35,-4.9,5.85,-3.3,y,TERRA,FLOOR);accent('z',-5.74,-13.8,-10.2,y,p[1]);accent('x',-3.28,-1.6,4.2,y,p[5]);accent('x',-7.08,.7,3,y,p[8]);
 put(-4.62,y+.025,-12.35,90,()=>{bedD(1.7,p[0],p[1]);put(0,0,.5,0,()=>rug(2.6,1.7,p[1]))});put(-4.6,y,-10.42,180,()=>wardrobe(2.2));put(-2.02,y,-12.6,-90,tvwall);put(-3,y,-13.62,0,()=>drape(1.8,LINEN));plant(-2.35,y,-13.4,1.1);
 put(-4.6,y,-9.25,0,()=>bathset(2.4,1.6));put(-.45,y,-12.2,90,()=>diningT(1.5,p[7]));put(2.75,y,-13.55,0,()=>kitchen(2.7,p[8]));put(3.86,y,-11.9,-90,fridge);
 put(1.85,y,-7.32,180,()=>tvunit(2.1));put(1.85,y,-8.75,90,()=>{rug(1.6,2.5,p[6]);coffee()});put(1.85,y,-10.2,0,()=>sofa3(2.1,p[6],p[7]));put(3.75,y,-8.1,-90,()=>armchair(p[7]));plant(.25,y,-7.45,1.4);
 put(1.6,y+.025,-4.5,180,()=>{bedD(1.8,p[2],p[3]);put(0,0,.5,0,()=>rug(2.7,1.7,p[3]))});put(-1.32,y,-4.6,90,()=>wardrobe(2.2));put(2.3,y,-6.66,0,desk);
 put(5.5,y,-12.3,-90,washer);put(4.8,y,-12.5,0,buckets);put(5.2,y,-10.2,0,dryer);put(5.5,y,-8.4,-90,()=>counter(.9,p[8]));put(5.12,y,-6.35,-90,()=>bathset(2.5,1.5,0,1));plant(5.62,y,-3.45,.75);put(5.5,y,-4.55,-60,()=>chair(OAK));
}
function duplexLow(y){const p=PAL[2];
 patch(1.1,2.6,5.85,6.8,y,OAK,WOODF);patch(-5.85,3.5,-3.7,6.75,y,hex('#8d9d78'),FAB);
 inZ(y,1,2.5,6.9,[2.8,3.7]);door('z',1.05,2.82,y);inX(y,2.5,1,5.9);inZ(y,3.1,1,2.5,[1.3,2.1]);inX(y,1,3.1,5.9);inZ(y,-3.6,3.4,6.9,[4.4,6]);inX(y,3.4,-5.9,-3.6);
 accent('z',5.74,2.6,6.8,y,p[1]);accent('z',-5.74,-1.5,3.3,y,p[8]);
 put(-5.45,y,.9,90,()=>tvunit(2.4));put(-3.95,y,.9,-90,()=>sofa3(2.2,p[6],p[7]));put(-4.75,y,.9,0,()=>rug(1,2.4,p[1]));
 put(-1.3,y,4.7,0,()=>{rug(3,3.2,p[3]);coffee()});put(-2.4,y,4.7,90,()=>sofa3(2.5,p[8],p[7]));put(.4,y,4.9,-90,()=>sofa3(2.2,p[8],p[7]));put(-1.3,y,2.75,0,()=>armchair(p[7]));plant(-2.3,y,6.45,1.5);for(const a of[0,1,2,3,4])pendant(-1.3+Math.cos(a*1.257)*.35,y+.1,4.7+Math.sin(a*1.257)*.35);
 put(-4.75,y,5.2,90,jhoola);plant(-5.5,y,6.4,1.3);plant(-5.5,y,3.8,1);
 put(3,y,-.75,0,()=>diningT(2,p[7]));put(4.1,y,-2.82,0,()=>kitchen(2.9,p[8]));put(2.05,y,-2.78,0,fridge);put(5.55,y,-1,-90,()=>counter(.9,p[8]));
 for(let i=0;i<14;i++)rb(-1.9+i*.2,y+i*.2,-3.1,-1.62+i*.2,y+i*.2+.06,-2.1,WALNUT,WOODF,.01);for(let i=0;i<14;i+=2)tube([-1.8+i*.2,y+i*.2,-2.08],[-1.8+i*.2,y+i*.2+.9,-2.08],.012,.012,GOLD,6,METAL);tube([-1.8,y+.9,-2.08],[.8,y+3.5,-2.08],.02,.02,WALNUT,8,WOODF);
 put(4.62,y+.025,4.9,-90,()=>{bedD(1.8,p[0],p[1]);put(0,0,.5,0,()=>rug(2.6,1.7,p[1]))});put(1.4,y,5.7,90,()=>wardrobe(2));put(3.9,y,6.66,180,()=>drape(1.9,LINEN));put(4.5,y,1.75,0,()=>bathset(2.7,1.4,1));
 put(-1.6,y+.2,8.6,160,()=>seat2(p[7]));put(1.6,y+.2,8.6,200,()=>seat2(p[7]));
}
function duplexUp(y){const p=PAL[3];
 patch(1.1,-3,5.85,2.3,y,OAK,WOODF);patch(1.1,3.8,5.85,6.6,y,OAK,WOODF);patch(-5.85,-1.5,-3,3.4,y,hex('#4a2f3a'),FAB);
 inZ(y,1,-3.2,6.7,[-.4,.5],[4.2,5]);door('z',1.05,-.38,y);door('z',1.05,4.22,y);inX(y,2.4,2.7,5.9);inX(y,3.7,1,5.9);inZ(y,2.7,2.4,3.7,[2.6,3.4]);inZ(y,-2.9,-1.6,3.5,[-1.35,-.35]);
 accent('z',5.74,-3.1,2.3,y,p[1]);accent('z',-5.74,-1.5,3.4,y,BLACK);rail('x',-2.05,-1.95,.32,y,y+1);rail('z',-1.95,-3.15,-2.05,y,y+1);
 put(4.62,y+.025,-.6,-90,()=>{bedD(1.9,p[0],p[1]);put(0,0,.5,0,()=>rug(2.8,1.8,p[1]))});put(4.3,y,2.05,180,()=>wardrobe(2.6));put(1.14,y,-1.9,90,tvwall);put(1.75,y,1.6,-140,()=>armchair(p[7]));
 put(4.62,y+.025,5.2,-90,()=>{bedD(1.4,p[2],p[3]);put(0,0,.5,0,()=>rug(2,1.5,p[3]))});put(1.4,y,6,90,()=>wardrobe(1.2));put(2.7,y,6.46,180,()=>drape(1.9,LINEN));put(4.3,y,3.05,0,()=>bathset(2.9,1.2));
 rb(-5.72,y+.6,.25,-5.68,y+2.1,2.65,BLACK,MATTE,.01);box(-5.68,y+.64,.31,-5.67,y+2.06,2.59,[.5,.5,.5],SCREEN);for(const z of[.55,1.45,2.35])for(const x of[-4.4,-3.35])put(x,y+(x>-4?.12:0),z,-90,()=>armchair(RED));
 put(.45,y,1.6,-90,()=>sofa3(2.1,p[6],p[7]));put(-.8,y,1.6,0,()=>{rug(1.6,2.4,p[5]);coffee()});put(-2.65,y,2.5,90,()=>shelf(1.4));plant(-2.45,y,.7,1.4);plant(.6,y,3,1.2);
}
const bed=(x,y,z,c)=>put(x,y,z,0,()=>bedD(1.4,c,TERRA));
/* each floor plate has a real opening for the lift */
/* balcony doors stand open: two glass leaves pushed to one side */
const slider=(d,a,b,y,h)=>{pane('x',d-.05,a,b,y+.02,y+h,1);pane('x',d+.06,a+.08,b+.07,y+.02,y+h,1)};
const slab=(y,z,well)=>{box(-6,y-.22,BK,6,y,-8.33,SLAB,FLOOR);box(-6,y-.22,-8.33,-5.72,y,-6.47,SLAB,FLOOR);box(-3.4,y-.22,-8.33,6,y,-6.47,SLAB,FLOOR);box(-6,y-.22,-6.47,-3.38,y,-4.97,SLAB,FLOOR);box(-6,y-.22,-4.97,-5.8,y,-1.66,SLAB,FLOOR);box(-6,y-.22,-1.66,-3.38,y,z,SLAB,FLOOR);if(well){box(-3.38,y-.22,-6.47,6,y,-3.12,SLAB,FLOOR);box(-3.38,y-.22,-3.12,-1.9,y,-2.08,SLAB,FLOOR);box(.93,y-.22,-3.12,6,y,-2.08,SLAB,FLOOR);box(-3.38,y-.22,-2.08,6,y,z,SLAB,FLOOR)}else box(-3.38,y-.22,-6.47,6,y,z,SLAB,FLOOR)};
for(let f=1;f<=4;f++){
 grp=f;const y=base(f),t=y+H,fr=f<3?8:f===3?7:3.6;
 slab(y,8,f===4);
 core(y);IN=true;home2(y,f);f<3?home3(f,y):f===3?duplexLow(y):duplexUp(y);IN=false;
 inX(y,SPLIT,-3.3,5.9,...(f<4?[[-3.1,-2.1]]:[]));lobby(y,f);
 // sides: bedrooms, small bathroom windows, stair light, utility
 const big=(a,b)=>[a,b,y+.9,y+2.4],small=(a,b)=>[a,b,y+1.5,y+2.3];
 const L=[big(-12.9,-11.2),small(-9.6,-9),[-4.6,-3.4,y+.4,y+2.6],big(-.7,.9),small(2.7,3.3),big(5,6.4)].filter(h=>h[1]<fr-.2);
 const R=[big(-12.2,-11),big(-9.6,-8.2),small(-6.7,-6),big(-4.7,-3.5),small(-2.6,-1.6),big(-.6,1.5),small(2.7,3.3),big(4.6,6.2)].filter(h=>f===4||h[1]<fr-.2);
 windows('z',-5.88,BK,fr,y,t,SAGE,0,L);windows('z',5.88,BK,f===4?6.7:fr,y,t,SAGE,0,R);
 for(const h of L)box(-6.42,h[3]+.05,h[0]-.15,-5.9,h[3]+.15,h[1]+.15,SAGED);for(const h of R)box(5.9,h[3]+.05,h[0]-.15,6.42,h[3]+.15,h[1]+.15,SAGED);
 // back wall: tall terracotta panel, sage strip with one window a floor
 wall('x',BK+.12,.9,5.9,y,t,TERRA,TILE,[],.42);
 windows('x',BK+.12,-6,.9,y,t,SAGE,0,[[-3.9,-2.1,y+.9,y+2.4]],3);
 box(-4.2,y+2.45,BK-.6,-1.8,y+2.57,BK+.1,SAGED);box(-4.2,y+.72,BK-.35,-1.8,y+.84,BK+.1,SAGED);
}
for(const f of[1,2]){            // street side, measured from the builder's photo
 grp=f;const y=base(f),t=y+H;
 wall('x',7.88,-6,-5.27,y,t,TERRA,TILE);wall('x',7.88,T1,T2,y,t,TERRA,TILE);
 windows('x',7.86,-5.27,T1,y,t,SAGE,0,[[-5.2,-4,y+.95,y+2.6]],2);
 wall('x',7.88,PIER+.3,6,y,t,TERRA,TILE,[],.34);
 wall('z',T2,6.6,8,y,t,CREAM,0,[],.16);wall('z',PIER+.15,6.6,8,y,t,SAGE,0,[],.3);
 wall('x',6.6,T2,2.1,y,t,CREAM,0,[[-.7,1.2,y+.02,y+2.2]]);slider(6.6,-.7,.27,y,2.2);
 wall('x',7.6,2.1,PIER,y,t,SAGE,0,[[2.2,PIER-.05,y+.75,y+2.55]]);pane('x',7.6,2.2,PIER-.05,y+.75,y+2.55,3);windows('z',2.1,6.6,7.6,y,t,SAGE,0,[[6.7,7.5,y+.75,y+2.55]],1);
 tube([.3,y+H-.55,8],[.3,y+H-.22,8],.1,.05,hex('#fff2d8'),8,LAMP);
 if(f===1){
  box(-6,y-.42,7.9,PIER,y-.02,9.5,SAGE);box(PIER,y-.42,8,PIER+.32,t-.4,9.42,SAGE);
  box(T2,y-.02,9.1,PIER,y+.36,9.3,SAGE);rail('x',9.2,T2+.05,2.6,y+.36,y+1.25);rail('z',T2+.05,8,9.2,y,y+1.25);box(2.6,y,9.1,PIER,y+1,9.3,SAGE);
  for(let x=-1;x<3.4;x+=.36)leaves(x,y+.14,9.42,.2,14,.11,PLANT,1);
  box(-2.98,y+1.0,8.02,-1.62,y+1.62,8.1,hex('#5d6266'));
  quad(solid,[-2.95,y+1.03,8.11],[-1.65,y+1.03,8.11],[-1.65,y+1.59,8.11],[-2.95,y+1.59,8.11],[0,0,1],[1,1,1],SIGN);
 }else{
  box(-1.82,y-.55,7.95,PIER+.15,y-.2,9.3,SAGED);box(-1.82,y-.2,7.95,PIER+.15,y,9.3,SLAB);box(-1.82,y-.55,9.2,PIER+.32,y+.32,9.42,SAGE);box(-1.82,y-.55,8,-1.66,y+.32,9.3,SAGE);box(PIER+.16,y-.55,8,PIER+.32,y+.32,9.3,SAGE);
  rail('x',9.32,-1.7,PIER+.24,y+.32,y+1.25);rail('z',-1.7,8,9.32,y+.32,y+1.25);rail('z',PIER+.24,8,9.32,y+.32,y+1.25);
  grp=f+1;box(T2,t-.3,6.7,2.1,t-.24,9,WOOD);grp=f;pot(-1.2,y,8.9,.9);pot(3.3,y,8.9);
 }
}
{ // third floor: the white frame balcony
 grp=3;const y=base(3),t=y+H;
 windows('x',6.9,-6,T2,y,t,SAGE,0,[[-5.25,-4.2,y+.95,y+2.5]],2);
 wall('x',6.9,T2,3.9,y,t,CREAM,0,[[-.7,1.1,y+.02,y+2.3],[1.9,3.7,y+.05,y+2.5]]);slider(6.9,-.7,.2,y,2.3);pane('x',6.9,1.9,3.7,y+.05,y+2.5,2);
 wall('x',7.88,PIER+.3,6,y,t,TERRA,TILE,[],.34);wall('z',PIER+.3,7,8,y,t,SAGE,0,[],.16);wall('z',5.88,7,8,y,t,TERRA,TILE);
 box(-6,y-.22,7,-4.1,y+.12,8,SAGE);
 box(-4.1,y-.25,7.9,3.9,y+.2,9.6,WHITE);box(-4.1,y-.25,6.95,-3.75,t-.02,9.6,WHITE);box(PIER,y+.2,8,3.95,t-.02,9.6,WHITE);grp=4;box(-4.1,t-.42,7,3.95,t-.02,9.6,WHITE);box(-3.75,t-.85,8.8,PIER,t-.4,9,SAGED);grp=3;
 rail('x',9.5,-3.75,PIER,y+.2,y+1.2);pot(-3.2,y+.2,8.9);
 tube([-.6,y+H-.6,8.3],[-.6,y+H-.42,8.3],.13,.05,hex('#fff2d8'),8,LAMP);
}
{ // fourth floor: set back behind the duplex's garden terrace
 grp=4;const y=base(4),t=y+H;
 wall('x',3.6,-6,1,y,t,SAGE,0,[[-5.2,-3.8,y+.9,y+2.4],[-2.6,.4,y+.02,y+2.4]]);pane('x',3.6,-5.2,-3.8,y+.9,y+2.4,3);slider(3.6,-2.6,-1.1,y,2.4);
 windows('x',6.7,1,5.9,y,t,SAGE,0,[[1.7,3.7,y+.6,y+2.4]],3);
 wall('x',7.88,PIER+.3,6,y,t-.6,TERRA,TILE,[],.34);wall('z',PIER+.3,6.8,8,y,t-.6,SAGE,0,[],.16);wall('z',5.88,6.7,8,y,t-.6,TERRA,TILE);
 patch(-3.6,3.8,.9,7.9,y,LAWN,FOLI);patch(-5.9,3.8,-3.6,7.9,y,CREAM,FLOOR);
 rail('x',7.9,-5.9,3.9,y,y+1);rail('z',-5.88,3.8,7.9,y,y+1);
 for(let x=-3.2;x<.8;x+=.55)leaves(x,y+.32,7.5,.32,34,.12,PLANT,1);pot(-5.2,y,7.3,1.5);
}
{ // terrace: party hall, small room, lift and stair head
 grp=5;const y=base(5),t=y+3;
 slab(y,3.6);box(1,y-.22,3.6,6,y,6.9,SLAB,FLOOR);
 for(const[ax,d,a,b]of[['x',3.5,-6,1],['x',6.8,1,6],['z',1,3.5,6.8],['z',-5.88,-1.6,3.6],['z',5.88,-1.4,6.9]]){wall(ax,d,a,b,y,y+.95,SAGE);wbox(ax,d,.34,a,b,y+.95,y+1.03,WHITE)}
 windows('x',-1.4,-.9,6,y,t,SAGE,0,[[-.4,1.4,y+.7,y+2.4],[1.8,3.5,y+.5,y+2.4],[3.9,5.6,y+.05,y+2.4]],3);
 windows('z',5.88,BK,-1.4,y,t,SAGE,0,[[-12.6,-10.4,y+.6,y+2.4],[-8.8,-6.6,y+.6,y+2.4],[-5,-2.8,y+.6,y+2.4]],3);
 wall('z',-.9,BK,-1.4,y,t,CREAM,0,[[-6.9,-5.6,y,y+2.2]]);
 windows('x',BK+.12,-.9,6,y,t,SAGE,0,[[.6,2.4,y+.8,y+2.3],[3.4,5.2,y+.8,y+2.3]],3);
 core(y);wall('z',-5.88,-8.4,-1.6,y,t,SAGE);wall('x',-1.6,-6,-3.2,y,t,SAGE);wall('z',-3.25,-8.4,-1.6,y,t,SAGE,0,[[-6.1,-5.1,y,y+2.1]]);
 windows('x',-8.5,-6,-1.1,y,t-.3,CREAM,0,[[-2.6,-1.7,y+.03,y+2.1]],1);
 windows('z',-5.88,BK,-8.4,y,t-.3,SAGE,0,[[-12,-10.6,y+.9,y+2.2]],2);wall('x',BK+.12,-6,-.9,y,t-.3,SAGE);
 pot(-5.3,y,2.9,1.6);pot(-4.4,y,3,1.3);pot(5.2,y,6.1,1.6);pot(-2.6,y,-1,1.4);
 grp=6;box(-1.2,t,BK-.2,6.3,t+.22,-.9,WHITE);box(-6.25,t-.3,BK-.2,-.9,t-.1,-8.3,WHITE);box(-6.2,t,-8.5,-3,t+.2,-1.4,WHITE);
 grp=9;for(const x of[1,2.9]){tube([x,t+.5,-11.5],[x,t+2,-11.5],.75,.72,DARK,18);tube([x,t+2,-11.5],[x,t+2.2,-11.5],.72,.25,DARK,18)}
 grp=6;box(.1,t+.2,-12.3,3.8,t+.5,-10.7,GREY);
}
/* ground: stilt parking as on the plan */
grp=0;
box(-6,-.1,BK,6,.02,8.2,hex('#b9b5aa'),PAVE);
for(const z of[-13.6,-7.2,-1.3,4.9])for(const x of[-5.75,1.45,5.75])if(!(x<-5&&z<-1.2&&z>-8))box(x-.18,0,z-.3,x+.18,2.8,z+.3,SAGE);
core(0);
wall('x',7.88,-6,-5.33,0,2.6,SAGE);wall('x',7.88,-5.33,-3.96,0,2.6,TERRA,TILE);wall('x',7.88,-3.96,-1.83,0,2.6,SAGE);
box(-7.1,0,7.7,-5.85,1.35,8.1,SAGE);box(-7.1,1.35,7.7,-5.85,2.95,8.1,TERRA,TILE);
{const X=-3.15,Z=5.15,C=hex('#d8d2c2'),NAVY=hex('#1f3b4d'),SAFE=hex('#f2c230');
/* security room, on the left just inside the gate */
wall('z',X,Z,7.8,0,2.6,C,0,[[5.35,6.35,.95,2.05],[6.75,7.6,0,2.1]],.14);wall('x',Z,-5.9,X,0,2.6,C,0,[[-4.7,-3.6,.95,2.05]],.14);
box(X-.09,.9,5.28,X+.12,.95,6.42,WHITE);box(-4.77,.9,Z-.12,-3.53,.95,Z+.09,WHITE);for(const z of[5.35,5.83,6.3])box(X-.03,.95,z,X+.03,2.05,z+.05,WHITE);for(const x of[-4.7,-4.17,-3.65])box(x,.95,Z-.03,x+.05,2.05,Z+.03,WHITE);
box(X-.04,.02,6.72,X+.04,2.14,6.76,NAVY,PAINT);box(X-.04,.02,7.59,X+.04,2.14,7.63,NAVY,PAINT);box(X-.04,2.1,6.72,X+.04,2.14,7.63,NAVY,PAINT);put(X-.04,0,7.59,174,()=>rb(.01,.03,-.02,.82,2.08,.02,NAVY,PAINT,.01));
rb(X+.07,2.2,5.5,X+.1,2.52,7.2,NAVY,PAINT,.01);put(X+.115,2.36,6.35,90,()=>write('SECURITY',.17,WHITE));
rb(-4.5,.72,5.3,-3.35,.77,5.85,WALNUT,WOODF,.01);for(const x of[-4.45,-3.4])box(x-.02,0,5.35,x+.02,.72,5.8,BLACK,METAL);rb(-4.35,.79,5.38,-3.85,1.12,5.41,BLACK,PAINT,.01);box(-4.32,.82,5.412,-3.88,1.09,5.415,[.5,.5,.5],SCREEN);box(-3.75,.77,5.5,-3.5,.79,5.75,hex('#8f3a2c'));
put(-3.95,0,6.2,180,()=>{rb(-.24,.42,-.24,.24,.5,.24,NAVY,FAB,.03);rb(-.24,.5,-.26,.24,1,-.2,NAVY,FAB,.03);tube([0,0,0],[0,.42,0],.04,.04,STEEL,8,METAL);tube([0,0,0],[0,.04,0],.24,.2,BLACK,12,METAL)});
rb(-5.75,.3,5.6,-5.0,.48,7.5,hex('#8a5a38'),WOODF,.02);rb(-5.73,.48,5.62,-5.02,.6,7.48,hex('#5f7f9c'),FAB,.04);rb(-5.7,.6,7.05,-5.05,.72,7.42,WHITE,FAB,.05);
tube([-4.4,2.4,6.4],[-4.4,2.55,6.4],.2,.14,WARM,18,LAMP);glow(-4.4,2.36,6.4,.8);
/* the building's electrical panel: transformer, main panel and one meter for each home, with the common ones */
box(-5.76,.02,1.7,-4.35,.05,5.0,hex('#33383b'),FAB);for(let i=0;i<11;i++)box(-4.42,.05,1.7+i*.3,-4.35,.056,1.85+i*.3,SAFE);
rb(-5.74,.08,4.05,-4.95,1.45,4.95,hex('#8b979a'),PAINT,.03);for(let i=0;i<8;i++)box(-4.95,.22,4.12+i*.1,-4.8,1.25,4.16+i*.1,hex('#7a8689'),PAINT);for(const z of[4.25,4.5,4.75]){tube([-5.35,1.45,z],[-5.35,1.68,z],.05,.035,hex('#7a3b22'),10,METAL);tube([-5.35,1.68,z],[-5.35,2.55,z],.016,.016,BLACK,6)}
rb(-5.74,.08,3.05,-5.2,2.05,3.95,hex('#b9c1c2'),PAINT,.02);box(-5.2,.12,3.49,-5.19,2,3.51,DARK);for(const z of[3.42,3.58])rb(-5.19,1,z-.02,-5.15,1.2,z+.02,BLACK,METAL,.005);[['#d8342a',3.2],['#f0c22e',3.32],['#2f6fd0',3.68]].forEach(([c,z])=>tube([-5.2,1.75,z],[-5.17,1.75,z],.03,.03,hex(c),12,LAMP));
for(const[z,x]of[[3.75,-5.19],[4.5,-4.79]]){put(x,1.42-(z>4?.6:0),z,90,()=>{for(let i=0;i<6;i++){const w=.15*(1-i/6);box(-w,i*.043,-.004,w,i*.043+.044,.004,SAFE)}for(const l of[[.03,.2,-.02,.11],[-.02,.11,.03,.11],[.03,.11,-.02,.03]])tube([l[0],l[1],.008],[l[2],l[3],.008],.009,.009,BLACK,5)})}
rb(-5.74,.75,1.75,-5.45,2.1,2.95,hex('#cfd5d3'),PAINT,.02);for(let r=0;r<2;r++)for(let c=0;c<4;c++){const y=.9+r*.6,z=1.83+c*.28;rb(-5.45,y,z,-5.39,y+.42,z+.22,WHITE,PAINT,.01);box(-5.39,y+.24,z+.03,-5.385,y+.35,z+.19,hex('#9fc48a'),LAMP);tube([-5.39,y+.1,z+.11],[-5.384,y+.1,z+.11],.018,.018,hex('#d8342a'),8,LAMP)}
box(-5.76,2.5,1.75,-5.3,2.56,5.1,STEEL,METAL);for(const z of[2.1,2.5,3.3,3.7])tube([-5.55,z<3?2.1:2.05,z],[-5.55,2.5,z],.03,.03,BLACK,8);tube([-3.9,2.62,3.4],[-3.9,2.7,3.4],.2,.16,WARM,18,LAMP);glow(-3.9,2.58,3.4,.8);
/* the owners' door in the staircase wall: frame, sign, card reader and camera */
for(const z of[-6.14,-5.1])box(-3.4,.02,z,-3.2,2.16,z+.04,STEEL,METAL);box(-3.4,2.1,-6.14,-3.2,2.16,-5.06,STEEL,METAL);
rb(-3.235,2.24,-6.35,-3.2,2.52,-4.85,NAVY,PAINT,.01);put(-3.185,2.38,-5.6,90,()=>write('OWNERS',.16,WHITE));
rb(-3.235,1.05,-4.9,-3.19,1.36,-4.72,BLACK,PAINT,.01);tube([-3.19,1.28,-4.81],[-3.185,1.28,-4.81],.02,.02,hex('#58d06a'),10,LAMP);for(let i=0;i<9;i++)box(-3.19,1.09+(i/3|0)*.045,-4.875+i%3*.05,-3.185,1.12+(i/3|0)*.045,-4.845+i%3*.05,hex('#9aa4a8'));
tube([-3.2,2.66,-4.75],[-3.02,2.6,-4.75],.045,.04,WHITE,10);
/* bays for two-wheelers and visitors in the far corner */
for(const[a,b,z]of[[-5.7,-3.9,-11.1],[-5.7,-3.9,-13.7],[-5.7,-1.4,-8.95]])box(a,.021,z-.04,b,.026,z+.04,WHITE);box(-3.94,.021,-13.7,-3.86,.026,-11.1,WHITE);box(-5.7,.021,-10.98,-1.4,.026,-10.9,WHITE);}
wall('x',7.88,2.42,PIER,0,2.6,SAGE,0,[],.4);wall('x',7.88,PIER,6,0,2.6,TERRA,TILE,[],.4);
wall('z',-5.88,BK,8,0,1.1,SAGE);wall('z',5.88,BK,8,0,1.1,SAGE);wall('x',BK+.12,-6,-4.6,0,2.6,SAGE);wall('x',BK+.12,.9,5.9,0,2.6,TERRA,TILE);wall('x',BK+.12,-4.6,.9,0,1,SAGE);
box(-2.9,.02,2.6,-1.1,.09,4.4,hex('#6e7675'));box(-2.6,.09,2.9,-1.9,.12,3.6,DARK);
for(const p of[[-.5,2.7,5.2],[-.5,2.7,-.5],[-.5,2.7,-5.5],[-.5,2.7,-11],[3.6,2.7,2]])box(p[0]-.5,p[1]-.05,p[2]-.06,p[0]+.5,p[1],p[2]+.06,hex('#fff6e2'),LAMP);
const car=(x,z,turn,c)=>put(x,0,z,turn*180/Math.PI,()=>carBody(c));
[['#e9e9e6',6.4],['#cfd3d4',3.5],['#3c5a78',.6],['#f0efe9',-2.2],['#a42a26',-5.2],['#5a5f63',-9.1],['#274034',-11.7]].forEach(([c,z])=>car(3.7,z,Math.PI,hex(c)));
function scooter(x,z,c){for(const d of[-.55,.55])tube([x+d,.25,z-.05],[x+d,.25,z+.05],.25,.25,[.02,.02,.02],12);box(x-.75,.3,z-.14,x+.05,.68,z+.14,c);box(x-.7,.68,z-.13,x,.78,z+.13,DARK);box(x+.32,.3,z-.17,x+.42,.95,z+.17,c);box(x,.25,z-.12,x+.4,.33,z+.12,c);tube([x+.4,1.02,z-.3],[x+.4,1.02,z+.3],.025,.025,DARK,6)}
[['#b23a2c',-13.3],['#2f5d86',-12.7],['#d8d8d4',-12.1],['#33383b',-11.5]].forEach(([c,z])=>scooter(-4.95,z,hex(c)));

/* ---------- finishing touches: planting, lamps, small fittings ---------- */


function bougain(x,y,z,l,drop){for(let i=0;i<l*3;i++){const X=x+i/3+rnd()*.2,D=drop*(.35+.65*rnd());for(let d=0;d<D;d+=.16)leaves(X+rnd()*.12,y-d,z+.05*rnd(),.16,7,.085,rnd()<.62?BLOOM:PLANT,1)}}
function shrub(x,z,r,bl){leaves(x,r*.75,z,r,150*r/.4|0,.09,PLANT,.9);if(bl)leaves(x,r*.85,z,r*1.02,46,.055,bl,.9)}
for(let i=0;i<9;i++)shrub(-5.7+i*.43,8.75+.1*(i%2),.3+.1*(i%3),i%3===1?BLOOM:i%3===2?hex('#f0c24a'):0);
for(let i=0;i<8;i++)shrub(2.85+i*.43,8.75+.1*(i%2),.3+.09*((i+1)%3),i%3===0?hex('#f3efe4'):i%3===1?BLOOM:0);
box(-5.95,0,8.35,-2,.14,8.42,STONE);box(-5.95,0,9.2,-2,.14,9.27,STONE);box(2.6,0,9.2,6.1,.14,9.27,STONE);
// lamps beside the gate, cameras under the ledge
for(const x of[-2.15,2.75]){box(x-.09,1.75,8.1,x+.09,2.15,8.22,DARK);box(x-.06,1.8,8.2,x+.06,2.1,8.26,WARM,LAMP);glow(x,1.95,8.32,.75)}
for(const x of[-4.6,3])tube([x,2.5,8.7],[x+.05,2.42,8.95],.06,.05,WHITE,8);
for(const z of[5.2,-.5,-5.5,-11])glow(-.5,2.6,z,.7);
// kolam at the entrance
{const K=['#f4f1ea','#d8452f','#f2b632','#f4f1ea','#2f8f83'];for(let g=0;g<5;g++){const n=8+g*4,R=.16+g*.17;for(let i=0;i<n;i++){const a=i/n*6.2832,w=.42/n*(3+g*.9),P=(q,b)=>[.35+Math.cos(b)*q,.035+g*.001,10.6+Math.sin(b)*q];quad(solid,P(R-.09,a),P(R,a+w),P(R+.1,a),P(R,a-w),[0,1,0],hex(K[g]),MATTE)}}}
for(let f=1;f<=4;f++){grp=f;const y=base(f);
 for(const[x,z]of[[-6.1,-8.1],[-6.1,1.6],[6.1,-7.3],[6.1,2.3]])tube([x,y-.2,z],[x,y+H-.2,z],.055,.055,STONE,8);
 for(const[x,z]of[[-6.35,-10.6],[6.35,-1.2]]){box(x-.17,y+.25,z-.42,x+.17,y+.85,z+.42,WHITE);tube([x+Math.sign(x)*.171,y+.55,z-.08],[x+Math.sign(x)*.18,y+.55,z-.08],.23,.23,GREY,14)}
 if(f<3){glow(.3,y+2.72,8,.8);leaves(-1.05,y+.75,8.6,.3,40,.1,PLANT,1);}
 if(f===3){glow(-.6,y+2.5,8.3,1);for(const x of[1.2,2.6])glow(x,y+2.45,8.6,.5)}}
grp=4;bougain(-5.6,base(4)+.95,7.98,1.6,1.1);bougain(2,base(4)+.5,7.98,1.6,.5);
grp=1;for(let x=-5.6;x<-1.6;x+=.5)leaves(x,base(1)+.08,9.35,.2,16,.1,PLANT,1);
grp=5;{const y=base(5);bougain(1.2,y+1.1,6.95,1.4,.9);bougain(4.3,y+1.1,6.95,1.2,1.1);bougain(-5.7,y+1.05,3.65,1.4,.8);
 // festoon lights over the open terrace
 const P=[[-5.6,3.2],[.7,3.2],[-.7,-1.2],[5.6,-1.2],[5.6,6.5],[1.3,6.5]].map(([x,z])=>[x,y+2.75,z]);for(const a of P)tube([a[0],y,a[2]],a,.035,.03,DARK,6);
 for(const[a,b]of[[0,1],[0,2],[1,2],[1,3],[4,3],[5,4],[5,3]]){const A=P[a],B=P[b],n=9;let q=A;for(let i=1;i<=n;i++){const t=i/n,k=A.map((v,j)=>v+(B[j]-v)*t);k[1]-=Math.sin(t*3.1416)*.45;tube(q,k,.012,.012,DARK,4);if(i<n){tube([k[0],k[1]-.12,k[2]],k,.05,.03,WARM,6,LAMP);glow(k[0],k[1]-.08,k[2],.32)}q=k}}
}
grp=0;
/* ---------- terrace: party hall with a gym in the corner, small home, garden ---------- */
grp=5;{const y=base(5);
 rb(-.3,y,-13.7,5.4,y+.3,-12.3,WALNUT,WOODF,.03);box(.2,y+.3,-13.72,5,y+2.5,-13.68,hex('#7a2440'),FAB);
 for(let k=0;k<11;k++)for(let i=0;i<9;i++)ball(.35+k*.45,y+2.42-i*.13-(k%2)*.1,-13.62,.05,i%3?hex('#f0a51e'):hex('#e8641e'),MATTE,1,5);
 for(const x of[1.9,3.3])put(x,y+.3,-13,0,()=>armchair(hex('#c9973a')));
 for(let r=0;r<5;r++)for(let c=0;c<10;c++)put(-.45+c*.6+(c>4?.35:0),y,-11.2+r*1.02,180,()=>{rb(-.2,.4,-.2,.2,.47,.2,WHITE,FAB,.03);rb(-.2,.46,-.23,.2,.95,-.18,WHITE,FAB,.03);rb(-.205,.62,-.24,.205,.72,-.17,RED,FAB,.01);for(const x of[-.16,.16])for(const z of[-.16,.16])tube([x,0,z],[x,.41,z],.012,.012,STEEL,5,METAL)});
 box(2.42,y,-11.7,2.98,y+.02,-6.4,RED,FAB);for(const z of[-11,-8.5,-6])pendant(1.2,y+.05,z),pendant(4.2,y+.05,z);
 // gym corner behind glass
 box(2.25,y,-5.3,2.28,y+2.1,-1.6,[.62,.78,.82],RAIL);box(.5,y,-5.35,2.3,y+2.1,-5.32,[.62,.78,.82],RAIL);box(-.77,y+.003,-5.3,2.25,y+.03,-1.55,hex('#3a4247'),FAB);
 for(const z of[-4.6,-3.5])put(.05,y+.03,z,90,()=>{rb(-.4,.05,-.85,.4,.2,.75,BLACK,PAINT,.04);box(-.3,.2,-.75,.3,.21,.6,hex('#3f474b'));for(const s of[-1,1])tube([s*.36,.15,.55],[s*.36,1.2,.72],.03,.03,STEEL,8,METAL);rb(-.38,1.12,.62,.38,1.36,.72,BLACK,PAINT,.02);box(-.2,1.17,.6,.2,1.32,.618,[.5,.5,.5],SCREEN);tube([-.36,.95,.6],[-.36,.95,.1],.02,.02,STEEL,7,METAL);tube([.36,.95,.6],[.36,.95,.1],.02,.02,STEEL,7,METAL)});
 put(1.72,y+.03,-4.2,-90,()=>{tube([-.04,.36,.35],[.04,.36,.35],.26,.26,RED,20,PAINT);tube([0,.36,.35],[0,.95,.42],.025,.025,STEEL,7,METAL);tube([0,.36,.3],[0,.82,-.25],.025,.025,STEEL,7,METAL);rb(-.1,.8,-.38,.1,.87,-.12,BLACK,PAINT,.03);tube([-.2,.98,.42],[.2,.98,.42],.018,.018,BLACK,7);rb(-.22,.03,.45,.22,.07,.52,BLACK,PAINT,.01);rb(-.22,.03,-.42,.22,.07,-.34,BLACK,PAINT,.01);tube([0,.05,-.38],[0,.36,.3],.02,.02,STEEL,6,METAL)});
 put(.65,y+.03,-1.95,180,()=>{rb(-.7,.2,-.16,.7,.24,.16,BLACK,METAL,.01);rb(-.7,.6,-.2,.7,.64,.12,BLACK,METAL,.01);for(let j=0;j<2;j++)for(let i=0;i<5;i++){const x=-.55+i*.27,Y=.31+j*.4;tube([x,Y,-.1],[x,Y,.1],.016,.016,STEEL,6,METAL);for(const z of[-.1,.08])tube([x,Y,z],[x,Y,z+.045],.05+.004*i,.05+.004*i,BLACK,10,PAINT)}for(const x of[-.66,.66])rb(x-.03,0,-.18,x+.03,.66,.14,STEEL,METAL,.01)});
 for(const[x,c]of[[1.75,'#7b5ea7'],[1,'#2f8f83']])rb(x-.28,y+.03,-3.05,x+.28,y+.05,-1.9+(x<1.5?-.3:.0),hex(c),FAB,.01);ball(-.2,y+.36,-2.5,.32,hex('#d98a4b'),PAINT,1,16);box(-.765,y+.4,-5.1,-.745,y+2.1,-1.8,hex('#a9bcc2'),METAL);
 // the gap beside the studio: a toilet against the staircase wall, a wash basin, and open space for a party
 {const W=(...a)=>wall(...a),c=hex('#dfe6e4'),h=y+2.3;W('x',-3.3,-3.12,-1.84,y,h,c,0,[[-2.85,-2.1,y,y+2]],.1);W('z',-1.89,-3.25,-1.55,y,h,c,0,[],.1);W('x',-1.55,-3.12,-1.84,y,h,c,0,[[-2.7,-2.3,y+1.6,y+2]],.1);
  put(-2.85,y,-3.31,14,()=>{rb(.01,.03,-.02,.74,1.98,.02,hex('#4f7f8c'),PAINT,.008);tube([.66,1,-.05],[.66,1,.05],.025,.025,STEEL,8,METAL)});rb(-2.72,y+2.05,-3.38,-2.23,y+2.25,-3.355,hex('#24424c'),PAINT,.01);put(-2.475,y+2.15,-3.385,180,()=>write('WC',.12,WHITE));
  rb(-2.75,y,-2,-2.4,y+.4,-1.65,WHITE,METAL,.04);tube([-2.57,y,-2.2],[-2.57,y+.4,-2.2],.12,.19,WHITE,16,METAL);rb(-2.78,y+.4,-1.85,-2.36,y+.8,-1.65,WHITE,METAL,.03);
  rb(-1.84,y+.72,-2.75,-1.46,y+.86,-2.25,WHITE,METAL,.03);tube([-1.65,y,-2.5],[-1.65,y+.72,-2.5],.05,.07,WHITE,12,METAL);tube([-1.8,y+.86,-2.5],[-1.8,y+1.05,-2.5],.015,.015,STEEL,8,METAL);box(-1.835,y+1.15,-2.75,-1.825,y+1.75,-2.25,hex('#b9cdd2'),METAL);
  grp=6;box(-3.12,y+2.3,-3.4,-1.76,y+2.4,-1.45,WHITE);grp=5;tube([-1.5,y+2.5,-8.42],[-1.5,y+2.5,-8.3],.08,.1,WARM,12,LAMP);glow(-1.5,y+2.45,-8.2,.6)}
 // small home on the terrace
 put(-4.5,y,-12.1,90,()=>bedD(1.3,PAL[1][0],PAL[1][1]));put(-2.2,y,-13.3,0,()=>counter(1.5,PAL[1][8]));put(-1.35,y,-11,-90,tvwall);put(-4.6,y,-8.85,180,()=>wardrobe(1.5));put(-2.6,y,-10.6,20,()=>armchair(PAL[1][6]));
 // open terrace
 put(-3.6,y,1.3,0,()=>{rug(2.4,2,hex('#8d9d78'));coffee()});put(-3.6,y,2.55,180,()=>sofa3(1.9,hex('#c9bfa8'),TERRA));put(-5.1,y,1.2,90,()=>armchair(hex('#c9bfa8')));put(-2.1,y,1.2,-90,()=>armchair(hex('#c9bfa8')));
 for(const[x,z]of[[3.6,2.2],[4.6,4.8],[2,5.4],[2.2,.4]])put(x,y,z,x*40,()=>seat2(OAK));
 for(const x of[-5.4,-4.6,-3.8,-3])plant(x,y,-1.1,1.1);
}
grp=4;{const y=base(4);put(-1.4,y+.03,5.9,0,()=>coffee());put(-2.7,y+.03,5.9,90,()=>sofa3(1.7,hex('#d8cfbd'),TERRA));put(-.1,y+.03,5.9,-90,()=>armchair(hex('#d8cfbd')));put(-1.4,y+.03,4.6,0,()=>armchair(hex('#d8cfbd')))}
grp=0;
/* ---------- water: borewell, tank under the parking, rooftop tank and pipes (an illustration) ---------- */
grp=10;{const y=base(5)+3,X=6.62,IN=[.8,.6,0],DN=[.2,.6,0],p=(a,b,r,c)=>tube(a,b,r,r,c,12,PIPE);
 p([X,-.05,-9],[X,y+2.5,-9],.13,IN);p([X,y+2.5,-9],[4,y+2.5,-10.6],.13,IN);ball(X,.35,-9,.42,hex('#2f6fa8'),PAINT);rb(X-.35,-.02,-9.4,X+.35,.1,-8.6,STONE);
 p([4.2,y+.4,-11.9],[X,y+.4,-11.9],.1,DN);p([X,1.2,-11.9],[X,y+.4,-11.9],.1,DN);
 for(let f=1;f<=4;f++){const h=base(f)+2.75;p([X,h,-11.9],[X,h,4.6],.075,DN);for(const z of[-10.4,-5.6,2.9])p([X,h,z],[5.9,h,z],.06,DN);for(const z of[-10.4,-5.6,2.9])ball(X,h,z,.12,hex('#2f6fa8'),PAINT,1,8)}
 for(const x of[1,3.2]){for(let i=0;i<20;i++){const a=i/20*6.2832;put(x+Math.sin(a)*1.02,y+.4,-11.3+Math.cos(a)*1.02,i*18,()=>box(-.17,0,-.012,.17,2.3,.012,[.62,.80,.86],RAIL))}tube([x,y+.3,-11.3],[x,y+.4,-11.3],1.08,1.08,STEEL,30,METAL);tube([x,y+2.7,-11.3],[x,y+2.76,-11.3],1.06,1.06,STEEL,30,METAL)}
}
grp=0;
/* ---------- things that move ---------- */
function carBody(c,cab){
 const P=q=>[q[0],q[1]+.02,q[2]];
 if(cab){ // auto rickshaw
  extrude([[-1.25,.3],[.75,.3],[1.2,.55],[1.15,.95],[.7,1.05],[-1.25,.95]],1.1,P,hex('#1f7a45'),PAINT);extrude([[-1.25,.95],[.72,1.02],[.45,1.75],[-1.2,1.78]],1.04,P,hex('#26323a'),PAINT);extrude([[-1.3,1.7],[.5,1.66],[.3,1.9],[-1.2,1.92]],1.16,P,hex('#f0b81f'),PAINT);
  for(const b of[-.5,.5])tube([-.8,.28,b-.06],[-.8,.28,b+.06],.27,.27,BLACK,14);tube([.95,.26,-.05],[.95,.26,.05],.25,.25,BLACK,14);ball(1.2,.75,0,.1,WARM,LAMP,1,8);
 }else{
  extrude([[-1.95,.3],[1.95,.3],[2.02,.6],[1.86,.8],[1,.94],[-1.75,.97],[-2,.78]],1.72,P,c,PAINT);extrude([[-1.72,.9],[1.02,.9],[.3,1.42],[-1.25,1.45]],1.46,P,[.3,.1,.4],PANE);extrude([[-1.32,1.4],[.37,1.38],[.24,1.5],[-1.18,1.52]],1.5,P,c,PAINT);
  for(const a of[-1.22,1.24])for(const b of[-.8,.8]){tube([a,.32,b-.1],[a,.32,b+.1],.32,.32,[.02,.02,.022],18);tube([a,.32,b-.105],[a,.32,b+.105],.19,.19,STEEL,12,METAL)}
  for(const b of[-.58,.58]){rb(1.9,.56,b-.18,2.02,.72,b+.18,hex('#fff4dc'),LAMP,.02);rb(-2.03,.62,b-.18,-1.93,.78,b+.18,hex('#c4231c'),PAINT,.02)}
 }
 for(const k of[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])vert(clear,[k[0]*2.5,.03,k[1]*1.35],[k[0],1,k[1]],[0,0,0],SHADE);
}
function person(shirt,legs,cap,skirt){const skin=hex('#9a6644');
 if(skirt){tube([0,.04,0],[0,.92,0],.2,.13,shirt,14,FAB);tube([-.12,1,.02],[.1,1.42,.06],.06,.07,skirt,8,FAB)}else for(const s of[-.09,.09]){tube([s,.06,0],[s,.86,0],.065,.085,legs,10,FAB);rb(s-.05,0,-.07,s+.05,.08,.15,BLACK,PAINT,.03)}
 tube([0,.84,0],[0,1.3,0],.16,.19,shirt,14,FAB);ball(0,1.33,0,.17,shirt,FAB,.6,10);for(const s of[-1,1]){tube([s*.2,1.36,0],[s*.26,1.06,.03],.055,.05,shirt,8,FAB);tube([s*.26,1.06,.03],[s*.2,.86,.1],.042,.035,skin,8)}
 tube([0,1.38,0],[0,1.48,0],.055,.05,skin,8);ball(0,1.6,0,.125,skin,MATTE,1.15,12);if(cap){tube([0,1.65,0],[0,1.74,0],.135,.12,cap,14,FAB);box(-.1,1.65,.05,.1,1.67,.23,cap)}else ball(0,1.64,-.03,.135,BLACK,MATTE,1.05,10);
 for(const k of[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])vert(clear,[k[0]*.42,.03,k[1]*.42],[k[0],1,k[1]],[0,0,0],SHADE);
}
function bake(fn){OUT={s:[],c:[]};fn();const m={s:mesh(OUT.s),c:mesh(OUT.c),at:[0,-50,0,0]};OUT=null;return m}
/* smooth path through points; u goes from 0 to 1 */
const way=(P,u)=>{const n=P.length-1,k=Math.min(n-1e-4,Math.max(0,u*n)),i=k|0,t=k-i,g=j=>P[Math.max(0,Math.min(n,j))],q=d=>{const[a,b,c,e]=[g(i-1)[d],g(i)[d],g(i+1)[d],g(i+2)[d]];return[.5*(2*b+(c-a)*t+(2*a-5*b+4*c-e)*t*t+(3*b-a-3*c+e)*t*t*t),.5*(c-a+2*(2*a-5*b+4*c-e)*t+3*(3*b-a-3*c+e)*t*t)]},x=q(0),z=q(1);return[x[0],z[0],Math.atan2(-z[1],x[1])]};
const ease=t=>t*t*(3-2*t),ARRIVE=[[-52,15.1],[-38,15.1],[-24,15.1],[-12,15.1],[-5,14.9],[-1,13.2],[.2,10],[.3,6],[.2,1],[.1,-3.6],[-.1,-6.8],[-1.3,-9.3],[-3.6,-10]],BACK=[[-3.6,-10],[-1.3,-9.3],[-.1,-6.8],[.1,-3.6],[.2,1],[.3,6],[.2,10],[-1,13.4],[-5.4,15],[-9,15.1]],LEAVE=[[-9,15.1],[-2,15.1],[8,15.1],[20,15.1],[34,15.1],[54,15.1]];
let gateA=0;
function move(s){ // s = seconds
 const c=trip?45:s%52,V=MOV.visit.at,set=(p,rev)=>{V[0]=p[0];V[1]=0;V[2]=p[1];V[3]=p[2]+(rev?Math.PI:0)};
 if(c<13)set(way(ARRIVE,1-Math.pow(1-c/13,1.45)));else if(c<21)set(way(ARRIVE,1));else if(c<33)set(way(BACK,ease((c-21)/12)),1);else if(c<43)set(way(LEAVE,Math.pow((c-33)/10,1.6)));else V[1]=-50;
 const open=(c>5.5&&c<11.5)||(c>22&&c<32.5)||!!trip?.gate;gateA+=((open?1.5:0)-gateA)*.06;MOV.gl.at=[-1.76,0,8.05,gateA];MOV.gr.at=[2.36,0,8.05,-gateA];
 const a=(s*7.5)%130;MOV.auto.at=[65-a,0,18.3,Math.PI];const b=((s+18)%52)*11-60;MOV.pass.at=c>43||c<0?[b,-50,15.1,0]:[-120+((s*6)%230),0,18.3-3.2*0,Math.PI];MOV.pass.at=[62-((s*9+60)%150),0,18.4,Math.PI];
 if(Math.abs(MOV.pass.at[0]-MOV.auto.at[0])<5)MOV.pass.at[1]=-50;
 MOV.guard.at=[-2.7,0,10+Math.sin(s*.22)*.35,open?.9:.1+Math.sin(s*.4)*.5];
 const w=(s*.9)%60;MOV.man.at=[-30+w,Math.abs(Math.sin(s*5))*.025,12.4,Math.PI/2];const l=(s*.75+20)%60;MOV.lady.at=[30-l,Math.abs(Math.sin(s*4.4))*.02,11.9,-Math.PI/2];
 if(roaming())for(const q of[MOV.man.at,MOV.lady.at])if(Math.hypot(q[0]-look3.x,q[2]-look3.z)<1.4)q[1]=-50;
}
/* the rest of the neighbourhood, kept plain so the building stays the star */
{const CITY=24,walls=['#d9cbb2','#c9b7a4','#b9c2bd','#d8c4b4','#cfd3cd','#c4a994','#e0d6c4','#aebac0'].map(hex),roof=hex('#c3bfb6'),glass=hex('#5d6f78');
 const house=(x,z,w,d,n)=>{const c=walls[rnd()*8|0],h=n*3.1+.6;box(x-w/2,0,z-d/2,x+w/2,h,z+d/2,c,CITY);box(x-w/2-.25,h,z-d/2-.25,x+w/2+.25,h+.7,z+d/2+.25,roof,CITY);box(x-w/2+.2,h+.71,z-d/2+.2,x+w/2-.2,h+.74,z+d/2-.2,GREY,CITY);
  for(let f=0;f<n;f++){const y=1.1+f*3.1;box(x-w/2-.35,y+2.2,z+d/2,x+w/2+.35,y+2.4,z+d/2+.7,roof,CITY);for(let i=0;i<w/3-.5;i++){const a=x-w/2+1+i*3;for(const s of[-1,1])box(a,y,z+s*(d/2+.03)-.03,a+1.5,y+1.5,z+s*(d/2+.03)+.03,glass,CITY)}for(let i=0;i<d/3-.5;i++){const a=z-d/2+1+i*3;for(const s of[-1,1])box(x+s*(w/2+.03)-.03,y,a,x+s*(w/2+.03)+.03,y+1.5,a+1.4,glass,CITY)}}
  tube([x-w/4,h+.7,z-d/4],[x-w/4,h+2.2,z-d/4],.8,.8,BLACK,12,CITY)};
 for(const s of[-1,1])for(let i=0;i<4;i++)house(s*(27+i*15.5)+(rnd()-.5)*2,-3+(rnd()-.5)*3,10+rnd()*3,14+rnd()*3,2+(rnd()*3|0));
 for(let k=0;k<2;k++)for(let i=-4;i<=4;i++)house(i*15+(rnd()-.5)*3,-37-k*24+(rnd()-.5)*3,10+rnd()*3,12+rnd()*4,2+(rnd()*4|0));
 box(-90,.005,-27,90,.03,-21,hex('#74777a'),ROAD);
 for(let i=-5;i<=5;i++)if(i)leaves(i*13+5,3.4+rnd(),-28,2.1,170,.55,LEAF,.85),tube([i*13+5,0,-28],[i*13+5,2.6,-28],.2,.13,WOOD,7,CITY);
}
/* street, neighbours, trees */
box(-70,-.3,-60,70,-.12,60,hex('#7d9358'),GRASS);
box(-70,-.14,13.2,70,-.08,20,hex('#6b6d6e'),ROAD);box(-70,-.12,8,70,0,13.2,hex('#aca79c'),PAVE);box(-70,-.12,20,70,.02,22,hex('#b7b3a8'),PAVE);
box(-6.5,-.12,-26,7,-.04,-14,hex('#bdb9ae'),PAVE);box(-6.6,0,-15.7,7,1.25,-15.5,SAGE);
grp=7;box(7.3,0,-12,17,13,7,hex('#b9bab8'));for(let f=0;f<4;f++){box(7.2,3+f*3.1,7,16.6,3.35+f*3.1,8.6,hex('#cfd0cd'));if(f<3)box(8,3.6+f*3.1,6.95,15.6,5.6+f*3.1,7.05,[.4,.1,.4],PANE)}
box(-34,0,-34,-20,9,-20,hex('#dcc9ad'));box(20,0,-34,34,10.5,-20,hex('#cf9b89'));
grp=8;box(-19,0,-12,-7.5,5.6,6.5,hex('#b4b9b7'),CORR);box(-19.2,5.6,-12.2,-7.4,5.85,6.7,hex('#8f9594'));
grp=0;
function tree(x,z,h,r){tube([x,0,z],[x+.3,h*.6,z+.1],.24,.15,hex('#6d5a48'),9);for(let i=0;i<5;i++){const a=i*1.257+x,p=[x+.3+Math.cos(a)*r*.6,h*(.78+.1*(i%3)),z+Math.sin(a)*r*.6];tube([x+.2,h*.5,z+.05],p,.11,.05,hex('#6d5a48'),6);leaves(...p,r*.74,1300,.17)}leaves(x+.3,h+.6,z,r*.82,1500,.17)}
tree(-12.6,11.4,7,2.5);tree(11.6,11.2,7.4,2.5);tree(-20,12,7,2.6);tree(21,12,7.4,2.8);tree(-21,24.5,7,2.6);tree(15,25,7.5,2.8);tree(-15,-22,6,2.2);
for(let x=-60;x<60;x+=4)box(x,-.08,16.5,x+1.9,-.074,16.64,hex('#e8e4d6'));for(const z of[13.1,19.95])for(let x=-60;x<60;x+=1.2)box(x,-.1,z,x+1.17,.07,z+.16,Math.round(x/1.2)%2?hex('#d9d6cc'):hex('#8f8d86'));
for(const x of[-8.6,13.4]){tube([x,0,12.9],[x,5.3,12.9],.07,.045,DARK,8);tube([x,5.3,12.9],[x,5.45,12.2],.04,.035,DARK,6);box(x-.12,5.36,11.9,x+.12,5.44,12.4,WARM,LAMP);glow(x,5.35,12.15,1.7)}
leaves(-12.3,7.9,11.4,2.3,420,.13,hex('#d8492a'));
tube([7.4,0,12.4],[7.4,8.2,12.4],.13,.09,GREY,10);box(6.7,7.4,12.35,8.1,7.5,12.45,GREY);

/* ---------- drawing ---------- */
const HEAD=`#version 300 es
precision highp float;precision highp sampler2D;precision highp sampler2DShadow;`;
const VS=HEAD+`
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 c;layout(location=3)in vec2 m;
uniform mat4 V;uniform float up[12],asp;uniform vec4 mv;out vec3 w,q,N,C;flat out float M;
void main(){float a=cos(mv.w),b=sin(mv.w);q=vec3(p.x*a+p.z*b,p.y,p.z*a-p.x*b)+mv.xyz;w=q+vec3(0.,up[int(m.y+.5)],0.);N=vec3(n.x*a+n.z*b,n.y,n.z*a-n.x*b);C=c;M=m.x;gl_Position=V*vec4(w,1.);if(int(m.x+.5)==8){gl_Position.x+=n.x*n.z*V[1][1]*asp;gl_Position.y+=n.y*n.z*V[1][1];gl_Position.z-=.016;q=n;}if(int(m.x+.5)==23)q=n;}`;
const SKY=`uniform vec3 sun;uniform float night,dusk;
float hs(vec2 a){return fract(sin(dot(a,vec2(41.3,289.1)))*45758.5);}
float ns(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float cloud(vec2 a){return ns(a)*.5+ns(a*2.1)*.27+ns(a*4.3)*.15+ns(a*8.7)*.08;}
vec3 sky(vec3 d){float h=clamp(d.y,-.1,1.);vec3 a=mix(vec3(1.02,1.12,1.14),vec3(.16,.50,1.0),pow(max(h,0.),.5));vec3 e=mix(vec3(1.75,.98,.60),mix(vec3(1.05,.72,.78),vec3(.26,.42,.82),smoothstep(.15,.75,h)),smoothstep(0.,.32,h));a=mix(a,e,dusk);
float g=max(dot(d,sun),0.);a+=mix(vec3(1.,.8,.5)*.5*pow(g,40.),vec3(1.5,.75,.3)*(.5*pow(g,8.)+pow(g,120.)),dusk);
if(h>.03){float k=smoothstep(.47,.78,cloud(d.xz/(h+.16)*1.5+3.))*smoothstep(.03,.22,h);a=mix(a,mix(vec3(1.6,1.6,1.62),vec3(1.9,1.08,.82),dusk),k*.75);}
vec3 b=mix(vec3(.060,.075,.115),vec3(.006,.014,.036),pow(max(h,0.),.5));return mix(a,b,night);}
vec3 tone(vec3 x){x*=mix(mix(.6,.62,dusk),1.0,night);x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(1./2.2));}`;
const FS=HEAD+SKY+`
in vec3 w,q,N,C;flat in float M;out vec4 o;uniform vec3 eye;uniform mat4 S,T;uniform sampler2DShadow sh,top;uniform sampler2D sign;uniform vec4 tint,bulb;uniform float up[12],tm;uniform float haze,indoor,bulbOn,lift;uniform mat4 V,BL;uniform sampler2DShadow bs;uniform sampler2D dep;uniform vec2 zl;uniform int aoN,tap;uniform vec3 cut0,cut1;
float h2(vec2 a){return fract(sin(dot(a,vec2(12.98,78.23)))*43758.5);}
float line(float u,float t){float f=fwidth(u)*1.2,d=abs(fract(u-.5)-.5);return (1.-smoothstep(t,t+f,d))*clamp(1.-f*2.2,0.,1.);}
float shade(sampler2DShadow s,mat4 m,vec3 p,float r,float b){vec3 a=(m*vec4(p,1.)).xyz*.5+.5;if(any(lessThan(a,vec3(0.)))||any(greaterThan(a,vec3(1.))))return 1.;
float k=0.,g=6.283*h2(gl_FragCoord.xy);for(int i=0;i<tap;i++){float t=float(i)*2.4+g,l=sqrt((float(i)+.5)/float(tap));k+=texture(s,vec3(a.xy+l*r*vec2(cos(t),sin(t)),a.z-b));}return k/float(tap);}
/* soft contact shadows: is anything close by in the way of the light? */
float contact(vec3 p,vec3 n,float D){
 if(aoN==0||D>70.)return 1.;float R=clamp(D*.05,.28,1.1),g=6.2832*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),k=0.;p+=n*(.012+D*.0008);
 for(int i=0;i<aoN;i++){float a=(float(i)+.5)/float(aoN),z=1.-2.*a,t=float(i)*2.4+g,l=sqrt(1.-z*z);vec3 s=normalize(n*1.02+vec3(cos(t)*l,z,sin(t)*l))*R*(.12+.88*fract(a*5.3+g*.16));
  vec4 c=V*vec4(p+s,1.);vec2 u=c.xy/c.w*.5+.5;if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))continue;float e=zl.y/(texture(dep,u).r*2.-1.+zl.x),d=c.w-e;k+=step(.015+D*.0012,d)*smoothstep(0.,1.,R/max(d,.001)*.9);}
 return 1.-k/float(aoN);}
float lampShade(vec3 p){vec4 k=BL*vec4(p,1.);if(k.w<.05)return 1.;vec3 a=k.xyz/k.w*.5+.5;if(any(lessThan(a.xy,vec2(.01)))||any(greaterThan(a.xy,vec2(.99))))return 1.;float s=0.,g=6.283*h2(gl_FragCoord.xy+3.);for(int i=0;i<tap;i++){float t=float(i)*2.4+g,l=sqrt((float(i)+.5)/float(tap));s+=texture(bs,vec3(a.xy+l*.011*vec2(cos(t),sin(t)),a.z-.0012));}return mix(1.,s/float(tap),1.-smoothstep(.30,.47,max(abs(a.x-.5),abs(a.y-.5))));}
vec3 around(vec3 d){return mix(sky(vec3(d.x,abs(d.y),d.z)),mix(vec3(.16,.13,.11),vec3(.85,.76,.62),smoothstep(-.4,.9,d.y))*mix(1.,.6,night),indoor);}
void main(){
 if(int(M+.5)==25&&w.y>18.05)discard;
 /* a near wall that stands between you and the room is left out */
 if(cut0.x<cut1.x){vec3 e=w-eye,a=(cut0-eye)/e,z=(cut1-eye)/e,l=min(a,z),g=max(a,z);float t0=max(max(l.x,l.y),l.z),t1=min(min(g.x,g.y),g.z);if(t0<t1&&t0>1.001)discard;}
 vec3 n=normalize(N),v=normalize(eye-w),b=C;float d=length(eye-w);int m=int(M+.5);float lampK=max(night,dusk*.42);
 if(m==8){float z=length(q.xy);o=vec4(C*1.1,pow(max(1.-z,0.),2.4)*lampK*.75);return;}
 if(m==23){o=vec4(.02,.02,.04,.5*pow(max(1.-max(q.x*q.x,q.z*q.z),0.),.8)*max(1.-dot(q.xz,q.xz)*.4,0.));return;}
 if(m==24){float a=length(w.xz-eye.xz)-length(eye.xz-vec2(0.,-3.))+6.;float k=smoothstep(5.,10.,a);if(k<=.0||h2(gl_FragCoord.xy)>k)discard;}
 if(tint.a>0.){float e=pow(1.-abs(dot(n,v)),2.);o=vec4(tint.rgb,tint.a*(1.+e*.6));return;}
 if(m==4&&dot(n,v)<-.2)n=normalize(n+v*.6);
 vec2 g=abs(n.x)>.5?q.zy:abs(n.y)>.5?q.xz:q.xy;
 if(m==1){vec2 a=g/vec2(.28,.62);b*=.95+.1*h2(floor(a));b*=1.+.28*max(line(a.x,.016),line(a.y,.008));}
 if(m==5)b*=.9+.14*h2(floor(q.xz*22.));
 if(m==10)b*=(.95+.08*h2(floor(q.xz/.8)))*(1.-.13*max(line(q.x/.8,.01),line(q.z/.8,.01)));
 if(m==12&&n.y>.5)b*=1.-.12*max(line(q.x/.6,.01),line(q.z/.6,.01));
 if(m==13)b*=.62+.5*ns(q.xz*.35)+.28*ns(q.xz*2.7)+.2*h2(floor(q.xz*14.));
 if(m==14){vec2 a=vec2(g.x/1.3+.37*floor(g.y/.16),g.y/.16);b*=.84+.26*h2(floor(a));b*=.88+.2*ns(vec2(g.x*2.2,g.y*42.));b*=1.-.35*max(line(a.y,.02),line(a.x,.003));}
 if(m==15)b*=.86+.24*ns(g*62.)*clamp(8./d,0.,1.)+.06;
 if(m==16){float z=fract((abs(q.x)+abs(q.z))*1.7),y=fract((abs(q.x)-abs(q.z))*1.7);b=mix(b,vec3(.80,.74,.62),.55*step(.86,max(z,y)));b*=.9+.16*ns(g*70.);}
 /* cloth and rugs get a real surface: weave close up, soft folds further away */
 if((m==15||m==16)&&d<16.){vec2 E=vec2(.012,0.);float K=m==16?38.:24.,h=ns(g*K)*.35+ns(g*5.)*1.3;vec2 y=vec2(ns((g+E.xy)*K)*.35+ns((g+E.xy)*5.)*1.3-h,ns((g+E.yx)*K)*.35+ns((g+E.yx)*5.)*1.3-h)*1.5*(1.-d/16.);vec3 t=abs(n.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.),u=abs(n.y)>.5&&abs(n.x)<=.5?vec3(0.,0.,1.):vec3(0.,1.,0.);n=normalize(n-t*y.x-u*y.y);}
 if(m==11)b*=.82+.22*(.5+.5*sin(g.x*14.));
 if(m==9)b=pow(texture(sign,vec2((q.x+2.95)/1.3,1.-(q.y-4.03)/.56)).rgb,vec3(2.2));
 vec3 at=w+n*.07;float ndl=max(dot(n,sun),0.),s=ndl>0.?shade(sh,S,at,.0011,.0009):0.;
 float ao=mix(up[5]>4.?.62:.36,1.,shade(top,T,w+n*.9,.02,.004));if(m==4)ao=max(ao,.6);if(lift>0.&&w.x>-5.95&&w.x<-3.2&&w.z>-8.45&&w.z<-1.5)ao=max(ao,.8);
 vec3 amb=mix(mix(mix(vec3(.42,.37,.30),vec3(.62,.72,.80),n.y*.5+.5),mix(vec3(.50,.34,.28),vec3(.56,.54,.72),n.y*.5+.5),dusk),mix(vec3(.05,.05,.07),vec3(.07,.10,.19),n.y*.5+.5),night)*ao;
 float ct=m==4||m==8?1.:contact(w,normalize(N),length(eye-w));ct=mix(1.,ct,.95);amb*=ct*ct*mix(1.,.62,indoor);
 vec3 lit=amb+mix(.72,1.,ct)*mix(mix(vec3(2.4,2.12,1.72),vec3(2.75,1.92,1.34),dusk),vec3(.13,.17,.27),night)*ndl*s;
 for(int i=0;i<8;i++){vec3 L=(i<4?vec3(i%2==0?-3.2:3.2,2.5,i<2?-4.5:4.):i==4?vec3(.3,2.1,10.2):i==5?vec3(1.,6.,9.):vec3(i==6?-8.6:13.4,5.,12.4))-q;float r=dot(L,L);if(q.y>(i<5?2.95:i==5?9.2:5.2)||(i==5&&q.y<2.9))continue;if(i>5)L*=.62;lit+=vec3(1.,.72,.42)*(.25+.75*max(dot(n,L/sqrt(r)),0.))*mix(.7,3.6,lampK)/(1.+r*.55);}
 vec3 gloss=vec3(0.);if(bulb.w>0.){vec3 L=bulb.xyz-q;float ls=bulbOn>.5?lampShade(w+n*.03):1.;vec3 l=normalize(L);float fall=1./(1.+dot(L,L)*.12);lit+=vec3(1.,.80,.56)*bulb.w*fall*(.2*ct*ct+1.15*max(dot(n,l),0.)*ls);gloss=vec3(1.,.82,.6)*bulb.w*fall*ls*pow(max(dot(reflect(-v,n),l),0.),m==15||m==16?6.:m==14||m==12?38.:90.)*(m==18?1.6:m==22?.9:m==14||m==12?.5:m==15?.05:.06);}
 vec3 c=b*lit;float al=1.;
 if(m==3||m==2){vec3 r=reflect(-v,n);float f=.05+.95*pow(1.-abs(dot(n,v)),5.);vec3 k=around(r);if(m==2)f*=mix(1.,.45,indoor);
  if(m==3){float on=step(.5,C.g);c=vec3(.035,.055,.06)*lit*2.+k*(f+.16)*(.55+.45*ao);vec3 cu=vec3(.62,.56,.46)*(.72+.28*sin(g.x*34.))*lit*.42;if(C.b>.45)c=mix(c,cu+k*f*.5,.62);c+=lampK*on*mix(vec3(1.5,.86,.38),vec3(1.2,.95,.62),C.r)*(.75+.35*C.b);}
  else{c=C*lit*.55+k*f;al=.2+f*.7;}}
 float nv=max(dot(n,v),0.),fr=pow(1.-nv,5.);vec3 rf=reflect(-v,n);
 if(m==18||m==22||m==14||(m==12&&n.y>.5)){vec3 k=around(rf)*(.35+.65*ao)*ct;float g0=m==18?.34:m==22?.07:.03,hl=pow(max(dot(rf,sun),0.),m==14||m==12?60.:140.)*s*(1.-night);c=(m==18?c*.75:c)+k*(g0+(m==18?.4:.45)*fr)*(m==18?mix(b*1.6,vec3(1.),.45):vec3(1.))+hl*vec3(1.3,1.05,.8);}
 c+=gloss;
 if(m==15)c+=b*.16*pow(1.-nv,2.5)*(.4+ao);
 if(m==17){vec2 z=g*2.;float a=ns(z+tm*.12),e=ns(z*2.3-tm*.2);vec3 p=mix(vec3(.05,.22,.42),vec3(.95,.50,.22),smoothstep(.25,.75,a));p=mix(p,vec3(.10,.42,.32),smoothstep(.55,.8,e));c=p*mix(1.15,2.2,night)+sky(rf)*fr*.4;}
 if(m==20){float a=q.y+(C.r>.5?1.:-1.)*(-q.x-q.z);a=fract(a*.9-tm*(C.r>.5?1.1:-.9));float w1=smoothstep(0.,.25,a)*smoothstep(1.,.45,a);c=mix(vec3(.05,.30,.52),vec3(.55,.92,1.05),w1)*mix(1.25,2.,night)+sky(rf)*(.06+.5*fr);}
 if(m==21){vec3 z=n;if(n.y>.5)z=normalize(vec3(.12*sin(q.x*7.+tm*2.4)+.08*sin(q.z*11.-tm*3.),1.,.12*cos(q.z*8.+tm*2.)));float f=.04+.8*pow(1.-max(dot(z,v),0.),4.);c=mix(vec3(.02,.24,.42),vec3(.10,.55,.72),.5+.5*sin(q.y*3.+tm*.8+q.x*2.))*(.7+lit*.35)+sky(reflect(-v,z))*f;}
 if(m==7)c=C*mix(1.1,3.4,lampK);
 if(m==9)c+=lampK*b*1.1;
 if(m==24&&C.b>C.r*1.25&&h2(floor(w.xz*.62)+floor(w.y/3.1)*7.)>.5)c+=lampK*vec3(1.1,.72,.36);
 c=mix(c,sky(vec3(-v.x,.02,-v.z)),smoothstep(55.,125.,d-haze)*.95);
 o=vec4(tone(c),al);
}`;
const prog=(a,b)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,a],[gl.FRAGMENT_SHADER,b]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))console.error(gl.getProgramInfoLog(p));const u={};return{p,u:n=>u[n]??=gl.getUniformLocation(p,n)}};
const main=prog(VS,FS),pre=prog(VS,HEAD+`in vec3 w,N;flat in float M;uniform vec3 eye,cut0,cut1;void main(){int m=int(M+.5);if(m==24||m==25)discard;if(cut0.x<cut1.x){vec3 e=w-eye,a=(cut0-eye)/e,z=(cut1-eye)/e,l=min(a,z),g=max(a,z);float t0=max(max(l.x,l.y),l.z),t1=min(min(g.x,g.y),g.z);if(t0<t1&&t0>1.001)discard;}}`),deep=prog(VS,HEAD+'in vec3 w;void main(){}'),back=prog(HEAD+'out vec2 k;void main(){k=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(k,1.,1.);}',HEAD+SKY+'in vec2 k;out vec4 o;uniform vec3 R,U,F;void main(){vec3 d=normalize(F+k.x*R+k.y*U);vec3 c=sky(d);if(night>.5&&d.y>.05){vec3 g=floor(d*420.);float s=fract(sin(dot(g,vec3(12.9,78.2,37.7)))*43758.5);c+=step(.9988,s)*.5;}o=vec4(tone(c),1.);}');
function pack(P){const a=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(a);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,P.u,gl.STATIC_DRAW,0,P.n*24);[[3,gl.FLOAT,false,0],[3,gl.BYTE,true,12],[3,gl.UNSIGNED_SHORT,true,16],[2,gl.UNSIGNED_BYTE,false,22]].forEach(([n,t,k,o],i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,t,k,24,o)});return{a,n:P.n}}
function mesh(L){const a=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(a);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(L),gl.STATIC_DRAW);
 [[3,0],[3,12],[3,24],[2,36]].forEach(([n,o],i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,44,o)});return{a,n:L.length/11}}

/* ---------- homes and rooms. Rectangles are x0,z0,x1,z1 in metres; the last number is the corner to stand in ---------- */
const HOMES=[
 ['A1','3 BHK','First floor','1,530 sq ft',1],['A2','3 BHK','Second floor','1,580 sq ft',2],['A3','Duplex','Third and fourth floors','2,930 sq ft',3,4],
 ['B1','2 BHK','First floor','1,170 sq ft',1],['B2','2 BHK','Second floor','1,170 sq ft',2],['B3','2 BHK','Third floor','1,170 sq ft',3],['B4','2 BHK','Fourth floor','1,170 sq ft',4]
].map(([id,type,floor,size,...fl])=>({id,type,floor,size,fl,front:id[0]==='A'}));
const PLANS={
 three:[['Living',-1.9,1.2,2.1,6.6,0],['Dining',-1.9,-1,4.3,1.2,0],['Kitchen',1.4,-3.2,5.9,-1,3],['Main bedroom',-5.9,3.9,-1.9,7.8,[-2.25,4.95]],['Bedroom 2',-5.9,-1.6,-1.9,2,[-3.05,1.25]],['Bedroom 3',2.1,3.9,5.9,7.5,0],['Entry',-3.3,-3.2,1.4,-1.6,[-2.7,-1.9]],['Utility',4.3,-1,5.9,2,0],['Bath 1',-5.9,2,-3,3.9,3],['Bath 2',3.1,2,5.9,3.9,2],['Balcony',-1.4,7.5,3.7,9.3,0]],
 two:[['Living',-1.9,-10.6,4.3,-7,0],['Dining',-1.9,-13.9,1.3,-10.6,3],['Kitchen',1.3,-13.9,4.3,-11.2,3],['Main bedroom',-5.9,-13.9,-1.9,-10.1,[-3,-10.95],2.55],['Bedroom 2',-1.7,-7,4.3,-3.2,1],['Entry',-3.3,-10.1,-1.9,-8.4,[-2.45,-8.95]],['Utility',4.3,-13,5.9,-7.7,3],['Bath 1',-5.9,-10.1,-3.3,-8.4,3],['Bath 2',4.3,-7.7,5.9,-5,[4.75,-5.6]],['Balcony',4.3,-5,5.9,-3.2,[4.7,-3.85]]],
 low:[['Living',-3.6,1.2,1,6.9,1],['Family room',-5.9,-1.6,-3.6,3.4,2],['Sit-out',-5.9,3.4,-3.6,6.9,1],['Dining',.5,-1.5,5,1,3],['Kitchen',2.2,-3.2,5.9,-1.5,[4.9,-1.8]],['Bedroom',1,2.5,5.9,6.9,0],['Bath',3.1,1,5.9,2.5,2],['Stairs up',-2,-3.2,1,-2,0],['Balcony',-3.7,6.9,3.7,9.5,0],['Entry',-3.3,-3.2,-2,-1.4,[-2.6,-2.4]]],
 up:[['Main bedroom',1,-3.2,5.9,2.4,3],['Home theatre',-5.9,-1.6,-2.9,3.5,2],['Living',-2.9,-3.2,1,3.5,0],['Bedroom',1,3.7,5.9,6.7,[2.4,4.2]],['Bath',2.7,2.4,5.9,3.7,3],['Garden terrace',-5.9,3.6,1,7.9,1]]};
const planOf=(h,f)=>h.type==='2 BHK'?'two':h.type==='3 BHK'?'three':f===3?'low':'up';
const SPOTS=[['Security room',-4.4,2.9,6.7,0,'park'],['Electrical panel',-5.2,2.7,3.5,0,'park'],['Two-wheelers',-5.6,3.6,-13.4,0,'park'],['Visitor parking',-1.2,2.6,-10.2,0,'park'],['Owners’ door and lift',-3.6,1.7,-4.6,0,'park'],
 ['Party hall, 50 seats',1.4,18.9,-9.4,5,'top'],['Gym',.8,18.5,-3.4,5,'top'],['Toilet',-2.5,18.2,-2.4,5,'top'],['Studio room',-3.8,18.7,-11.2,5,'top'],['Terrace lounge',-3.4,17.7,2,5,'top'],
 ['Rooftop tanks',2.1,22.2,-11.3,10,'water'],['Pumped up',7.3,11.6,-9,10,'water'],['Down to every home',7.3,8.9,.8,10,'water'],['Borewell and sump',7.4,1.3,-9,10,'water']];
const edge=.05,rooms=[];
for(const h of HOMES)for(const f of h.fl){const L=[],y=base(f),a=h.front?[-6.1,y+.03,-1.55,6.1,y+H-.03,f===4?8.1:9.65]:[-6.1,y+.03,BK-.12,6.1,y+H-.03,SPLIT-edge];
 grp=f;OUT={s:L,c:[]};box(...a.slice(0,3),...a.slice(3),[1,1,1]);OUT=null;grp=0;rooms.push({h,f,a,mesh:mesh(L)})}
/* rooms get plain warm walls: the outside colours stay outside */
{const W=hex('#ebe4d6'),like=(S,i,c)=>Math.abs(S.get(i+6)-c[0])+Math.abs(S.get(i+7)-c[1])+Math.abs(S.get(i+8)-c[2])<2e-4;
for(const S of solid.lists())for(let i=0;i<S.length;i+=11){const g=S.get(i+10);if(g<1||g>4||S.get(i+9)>1)continue;const x=S.get(i),z=S.get(i+2),nx=S.get(i+3),nz=S.get(i+5);if(!(nx*x<-1&&Math.abs(x)>5.3&&Math.abs(x)<6&&z<6.9||nz<-.5&&z>5.6&&z<8.2||nz>.5&&z<-13&&like(S,i,SAGE)))continue;if(like(S,i,SAGE)||like(S,i,SAGED)||like(S,i,TERRA))S.paint(i,W)}}
/* ---------- walking inside: a floor map of what is solid, made from the model itself ---------- */
const GX=-6.2,GZ=-14.2,GC=.05,GW=248,GD=480,maps={};
function buildMaps(){const raw={};for(let f=1;f<=4;f++)raw[f]=[new Uint8Array(GW*GD),new Uint8Array(GW*GD)];
 const mark=(g,a,b)=>{const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/GC*1.5));for(let i=0;i<=n;i++){const x=(a[0]+(b[0]-a[0])*i/n-GX)/GC|0,z=(a[1]+(b[1]-a[1])*i/n-GZ)/GC|0;if(x>=0&&z>=0&&x<GW&&z<GD)g[z*GW+x]=1}};
 const near=(L,f)=>{const i=0,y=base(f),ys=[L[i+1]-y,L[i+12]-y,L[i+23]-y],lo=Math.min(...ys),hi=Math.max(...ys);if(hi<.3||lo>1.95)return;
  for(const h of[.32,.6,.88,1.2,1.5,1.95]){if(h<lo||h>hi||lo===hi)continue;const p=[];for(let e=0;e<3;e++){const a=e*11,b=(e+1)%3*11,u=ys[e],v=ys[(e+1)%3];if((u-h)*(v-h)<=0&&u!==v){const t=(h-u)/(v-u);p.push([L[i+a]+(L[i+b]-L[i+a])*t,L[i+a+2]+(L[i+b+2]-L[i+a+2])*t])}}if(p.length>1){mark(raw[f][0],p[0],p[p.length-1]);if(h===1.95)mark(raw[f][1],p[0],p[p.length-1])}}};
 for(const S of[...solid.lists(),clear]){const at=S.get?j=>S.get(j):j=>S[j];for(let i=0;i<S.length;i+=33){const f=at(i+10),m=at(i+9);if(f<1||f>4||m===FOLI||m===GLOW||m===RUG)continue;const V=[];for(const c of[0,11,22])for(let k=0;k<3;k++)V[c+k]=at(i+c+k);near(V,f)}}
 /* nobody walks into the lift shaft */
 for(let f=1;f<=4;f++)for(let z=-6.15;z<-5.05;z+=GC)raw[f][0][((z-GZ)/GC|0)*GW+((-3.33-GX)/GC|0)]=1;
 /* the open stairwell on the duplex's upper floor */
 for(let x=-1.9;x<.95;x+=GC)for(let z=-3.15;z<-2.1;z+=GC)raw[4][0][((z-GZ)/GC|0)*GW+((x-GX)/GC|0)]=1;
 const R=4,disc=[];for(let i=-R;i<=R;i++)for(let j=-R;j<=R;j++)if(i*i+j*j<=R*R+1)disc.push([i,j]);
 for(let f=1;f<=4;f++){const g=new Uint8Array(GW*GD),s=raw[f][0];for(let z=0;z<GD;z++)for(let x=0;x<GW;x++)if(s[z*GW+x])for(const[i,j]of disc){const X=x+i,Z=z+j;if(X>=0&&Z>=0&&X<GW&&Z<GD)g[Z*GW+X]=1}
  for(let z=0;z<GD;z++)for(let x=0;x<GW;x++)if(!x||!z||x===GW-1||z===GD-1)g[z*GW+x]=1;maps[f]={g,tall:raw[f][1]}}}
buildMaps();
const cell=(x,z)=>((z-GZ)/GC|0)*GW+((x-GX)/GC|0),blocked=(x,z)=>{const X=(x-GX)/GC|0,Z=(z-GZ)/GC|0;return X<1||Z<1||X>=GW-1||Z>=GD-1||maps[inside].g[Z*GW+X]};
const clearWay=(a,b)=>{const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.03);for(let i=1;i<=n;i++)if(blocked(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n))return false;return true};
const mid=c=>[GX+(c%GW+.5)*GC,GZ+((c/GW|0)+.5)*GC];
/* the way from here to the closest point one can stand near the goal */
function route(from,to,near=1.6){const g=maps[inside].g,prev=new Int32Array(GW*GD).fill(-1),Q=new Int32Array(GW*GD);let s=cell(...from),h=0,t=0,best=-1,bd=1e9;
 if(g[s]){let k=1e9,b=s;for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){const c=s+j*GW+i;if(g[c]===0&&i*i+j*j<k){k=i*i+j*j;b=c}}s=b}
 prev[s]=s;Q[t++]=s;const T=cell(...to);
 while(h<t){const c=Q[h++],p=mid(c),d=(p[0]-to[0])**2+(p[1]-to[1])**2;if(d<bd){bd=d;best=c}if(c===T)break;for(const o of[1,-1,GW,-GW,GW+1,GW-1,-GW+1,-GW-1]){const n=c+o;if(prev[n]<0&&!g[n]&&(Math.abs(o)===1||Math.abs(o)===GW||!g[c+(o>0?GW:-GW)]&&!g[c+o-(o>0?GW:-GW)])){prev[n]=c;Q[t++]=n}}}
 if(best<0||Math.sqrt(bd)>near)return null;const P=[];for(let c=best;;c=prev[c]){P.push(mid(c));if(c===prev[c])break}P.reverse();
 const out=[from];let i=0;while(i<P.length-1){let j=P.length-1;while(j>i+1&&!clearWay(P[i],P[j]))j=j-i>40?i+((j-i)*.8|0):j-1;out.push(P[j]);i=j}return out}
const spotOf=(key,i)=>{const r=PLANS[key][i],c=r[5],k=.5;return c.length?c:[c===0||c===3?r[1]+k:r[3]-k,c<2?r[2]+k:r[4]-k]};
const keys=new Set(),stick=[0,0];let trail=null,faceAt=null,pace=0,far=0,climb=null,aimAt=null;
const angle=(a,b)=>{let d=(b-a)%6.28319;if(d>Math.PI)d-=6.28319;if(d<-Math.PI)d+=6.28319;return d};
function walkTo(p,face){const L=look3,w=route([L.x,L.z],p);if(!w)return false;trail=w.slice(1);faceAt=face||null;return true}
function placeOf(x,z){const list=HOMES.filter(h=>h.fl.includes(inside)),h=list.find(h=>h.front===(z>SPLIT));if(x<-3.35&&z>-8.4&&z<-1.6||x<-1.75&&z>-8.36&&z<-3.24)return null;const P=PLANS[planOf(h,inside)];let b=0,bd=1e9;P.forEach((r,i)=>{const d=Math.hypot(Math.max(r[1]-x,0,x-r[3]),Math.max(r[2]-z,0,z-r[4]));if(d<bd){bd=d;b=i}});return{h,i:b}}
const stairs=()=>pick?.fl[1]&&mode==='stand'&&!climb&&(inside===3?Math.hypot(look3.x+2.3,look3.z+2.2)<1.9:Math.hypot(look3.x-.5,look3.z+1.4)<1.6);
const FLIGHT=[[-2.3,0,-2.6],[-1.75,.12,-2.6],[.7,2.95,-2.6],[.66,3.1,-2.2],[.62,3.1,-1.45]];
function takeStairs(){const up=inside===3,p=up?FLIGHT:[...FLIGHT].reverse(),b=base(3);climb={t:0,up,p:[[look3.x,look3.y-1.6-b,look3.z],...p]};trail=null;keys.clear();ui()}
function runWalk(dt){const L=look3;if(climb){const C=climb,n=C.p.length-1;C.t+=dt/5;const u=Math.min(1,C.t)*n,i=Math.min(n-1,u|0),k=u-i,a=C.p[i],b=C.p[i+1];L.x=a[0]+(b[0]-a[0])*k;L.z=a[2]+(b[2]-a[2])*k;L.y=base(3)+a[1]+(b[1]-a[1])*k+1.6+Math.sin(C.t*40)*.012;if(Math.hypot(b[0]-a[0],b[2]-a[2])>.05)L.a+=angle(L.a,Math.atan2(b[0]-a[0],b[2]-a[2]))*Math.min(1,dt*3.5);L.e+=((C.up?.12:-.3)-L.e)*Math.min(1,dt*2);if(C.t>=1){climb=null;inside=C.up?4:3;L.y=base(inside)+1.6;track(1);ui()}return}
 let f=(keys.has('f')?1:0)-(keys.has('b')?1:0)-stick[1],s=(keys.has('r')?1:0)-(keys.has('l')?1:0)+stick[0];const t=(keys.has('tl')?1:0)-(keys.has('tr')?1:0);if(t){L.a+=t*dt*1.7;faceAt=null}
 const S=Math.sin(L.a),C=Math.cos(L.a),m=Math.hypot(f,s);let vx=0,vz=0,top=1.75;
 if(m>.08){trail=faceAt=null;const k=Math.min(1,m)/m;vx=(S*f-C*s)*k;vz=(C*f+S*s)*k}
 else if(trail){while(trail.length&&Math.hypot(trail[0][0]-L.x,trail[0][1]-L.z)<.06)trail.shift();if(!trail.length)trail=null;else{const q=trail[0],d=Math.hypot(q[0]-L.x,q[1]-L.z),far=trail[1]&&d<.7?[(q[0]+trail[1][0])/2,(q[1]+trail[1][1])/2]:q,g=angle(L.a,Math.atan2(far[0]-L.x,far[1]-L.z));L.a+=g*Math.min(1,dt*4.2);L.e+=(-.1-L.e)*Math.min(1,dt*2);const k=Math.max(.12,Math.cos(Math.min(1.5,Math.abs(g))));top=2.1*k;vx=(q[0]-L.x)/d;vz=(q[1]-L.z)/d;const lim=d/dt;if(top>lim)top=lim}}
 else if(faceAt){const g=angle(L.a,Math.atan2(faceAt[0]-L.x,faceAt[1]-L.z));L.a+=g*Math.min(1,dt*3);L.e+=(-.2-L.e)*Math.min(1,dt*3);if(Math.abs(g)<.01)faceAt=null}
 const go=vx||vz?1:0;pace+=(go-pace)*Math.min(1,dt*9);if(!go)return void(L.y=base(inside)+1.6);
 const st=top*(trail?1:pace)*dt,nx=L.x+vx*st,nz=L.z+vz*st,out=blocked(L.x,L.z);
 if(trail||out||!blocked(nx,nz)){L.x=nx;L.z=nz}else if(!blocked(nx,L.z))L.x=nx;else if(!blocked(L.x,nz))L.z=nz;else{pace=0;return}
 if(out&&!trail&&blocked(L.x,L.z)){const w=route([L.x,L.z],[L.x,L.z],3);if(w){L.x=w[w.length-1][0];L.z=w[w.length-1][1]}}
 far+=st;L.y=base(inside)+1.6+Math.sin(far*7.5)*.014;track()}
/* know which room, and which home, you have walked into */
function track(quiet){const p=placeOf(look3.x,look3.z);if(p&&(p.h!==pick||p.i!==room)){pick=p.h;room=p.i;if(!quiet)ui()}$('stairs').hidden=!stairs();$('stairs').textContent=inside===3?'Go upstairs':'Go downstairs'}
/* a tap on the floor: walk there, but not through walls */
function tapWalk(x,y){const d=ray(x,y),L=look3;let r=d[1]<-.02?Math.min(12,(base(inside)-L.y)/d[1]):3,k=.2;const tall=maps[inside].tall;for(;k<r;k+=.04){const X=L.x+d[0]*k,Z=L.z+d[2]*k,c=cell(X,Z);if(X<-6||X>6||Z<-14||Z>9.5||tall[c])break}k=Math.max(.2,k-.15);const p=[L.x+d[0]*k,L.z+d[2]*k];if(walkTo(p)&&trail?.length){const e=trail[trail.length-1];aimAt=[e[0],base(inside)+.02,e[1]]}}

const TRIS=(solid.length+clear.length)/33,A=solid.lists().map(l=>({...pack(l),g:l.g,inn:l.inn}));solid.drop();const B=mesh(clear);clear.length=0;
/* the lift: cabin with glass sides, sliding doors, cables, counterweight; and ceiling fans */
const SX=-4.6,SZ=-7.3,CABLE=25;
const LIFT={cab:bake(()=>{const w=.86,d=.72;
  rb(-w,-.1,-d,w,0,d,BLACK,METAL,.02);box(-w+.03,0,-d+.03,w-.03,.012,d-.03,hex('#b98a5a'),WOODF);rb(-w,2.2,-d,w,2.34,d,STEEL,METAL,.02);for(const x of[-.4,.4])box(x-.18,2.185,-.4,x+.18,2.2,.4,hex('#fff3dc'),LAMP);
  for(const x of[-w,w-.05])for(const z of[-d,d-.05])box(x,0,z,x+.05,2.2,z+.05,GOLD,METAL);
  box(-w+.05,.95,-d,w-.05,2.05,-d+.02,hex('#c9d6da'),METAL);box(-w+.05,.02,-d,w-.05,.93,-d+.02,WALNUT,WOODF);
  for(const x of[-w,w-.012])box(x,.04,-d+.05,x+.012,2.18,d-.05,[.62,.78,.82],RAIL);for(const x of[-w+.09,w-.09])tube([x,.92,-d+.1],[x,.92,d-.12],.02,.02,GOLD,10,METAL);tube([-w+.1,.92,-d+.08],[w-.1,.92,-d+.08],.02,.02,GOLD,10,METAL);
  box(-w,0,d-.02,-.55,2.2,d,STEEL,METAL);box(.55,0,d-.02,w,2.2,d,STEEL,METAL);box(-.55,2.08,d-.02,.55,2.2,d,STEEL,METAL);
  rb(.62,.95,d-.05,.8,1.55,d-.02,BLACK,METAL,.01);for(let i=0;i<6;i++)tube([.71,1.02+i*.09,d-.05],[.71,1.02+i*.09,d-.065],.026,.026,WARM,10,LAMP);
  glow(0,2.1,0,.9);for(const x of[-w-.1,w+.1])rb(x-.06,2.2,-.1,x+.06,2.42,.1,BLACK,METAL,.01)}),
 rope:bake(()=>{for(const x of[-.12,-.04,.04,.12])tube([x,2.34,0],[x,22,0],.012,.012,hex('#5a5f63'),6,CABLE)}),
 weight:bake(()=>{for(let i=0;i<6;i++)rb(-.5,i*.2,-.07,.5,i*.2+.18,.07,hex('#4a5054'),METAL,.015);for(const x of[-.3,.3])tube([x,1.18,0],[x,22,0],.012,.012,hex('#5a5f63'),6,CABLE)}),
 door:bake(()=>{box(0,.02,-.015,.04,2.1,.015,STEEL,METAL);box(.52,.02,-.015,.555,2.1,.015,STEEL,METAL);box(.04,.02,-.015,.52,.1,.015,STEEL,METAL);box(.04,2.03,-.015,.52,2.1,.015,STEEL,METAL);box(.04,.1,-.006,.52,2.03,.006,[.6,.78,.84],RAIL)}),
 wheel:bake(()=>{tube([0,0,-.09],[0,0,.09],.3,.3,hex('#5a5f63'),20,METAL);for(let i=0;i<5;i++)put(0,0,.1,0,()=>{const a=i*1.257;tube([0,0,0],[Math.cos(a)*.27,Math.sin(a)*.27,0],.03,.03,GOLD,6,METAL)});rb(-.35,-.55,-.3,.35,-.3,.3,hex('#2f6fa8'),PAINT,.03)}),
 who:['#2f7a6a','#d98a2b','#7a4a8a','#c2503c'].map((c,i)=>bake(()=>person(hex(c),i%2?0:hex('#39424c'),0,i%2?hex('#f0dcae'):0)))};
const FDOOR=bake(()=>{const c=hex('#7a4627'),k=hex('#5e331b');rb(.005,.03,-.025,.995,2.09,.025,c,WOODF,.008);for(const s of[-1,1]){for(const[a,b]of[[.14,.92],[1.02,1.94]])for(const x of[.1,.54])box(x,a,s*.025-.004,x+.36,b,s*.025+.004,k,WOODF);tube([.91,.8,s*.055],[.91,1.25,s*.055],.013,.013,GOLD,8,METAL);for(const h of[.84,1.21])tube([.91,h,s*.02],[.91,h,s*.055],.01,.01,GOLD,6,METAL);box(.31,1.47,s*.031-.003,.69,1.69,s*.031+.003,hex('#2b1a12'),PAINT);tube([.5,1.78,s*.024],[.5,1.78,s*.034],.018,.018,BLACK,10,METAL)}});
const SDOOR=bake(()=>{const c=hex('#2f3d45');rb(0,.03,-.03,1,2.08,.03,c,PAINT,.01);box(.14,1.05,-.034,.86,1.9,.034,[.45,.6,.66],METAL);for(let i=0;i<5;i++)box(.2+i*.145,1.05,-.045,.215+i*.145,1.9,.045,STEEL,METAL);box(.05,.15,-.036,.95,.85,.036,hex('#3d4e57'),PAINT);for(const s of[-1,1])tube([.92,.85,s*.07],[.92,1.2,s*.07],.014,.014,GOLD,8,METAL)}),PLATE={};
const FAN=bake(()=>{for(let i=0;i<3;i++)put(0,0,0,i*120,()=>{rb(.12,-.012,-.07,.66,.006,.07,hex('#8a6243'),WOODF,.005);box(.06,-.005,-.02,.16,.01,.02,GOLD,METAL)});tube([0,-.06,0],[0,.05,0],.09,.12,GOLD,18,METAL);tube([0,.05,0],[0,.34,0],.014,.014,GOLD,8,METAL);tube([0,-.075,0],[0,-.06,0],.06,.08,WARM,16,LAMP)});
const MOV={water:bake(()=>{for(const x of[1,3.2])tube([x,base(5)+3.42,-11.3],[x,base(5)+4.98,-11.3],.98,.98,[.1,.42,.62],36,WATER)}),visit:bake(()=>carBody(hex('#2f5d86'))),pass:bake(()=>carBody(hex('#c9ccca'))),auto:bake(()=>carBody(0,1)),guard:bake(()=>person(hex('#5f7f9c'),hex('#26313c'),hex('#26313c'))),lady:bake(()=>person(hex('#b23a6a'),0,0,hex('#e2b04a'))),man:bake(()=>person(hex('#e4dfd2'),hex('#4a5560'))),
 gl:bake(()=>gate(1)),gr:bake(()=>gate(-1))};
function gate(s){const w=2.05,a=s>0?0:-w,b=s>0?w:0;box(a,1.05,-.045,b,1.65,.045,DARK,PAINT);box(a,.06,-.045,b,.16,.045,DARK,PAINT);box(a,.55,-.03,b,.62,.03,DARK,PAINT);for(let x=a;x<b;x+=.16)box(x,.1,-.02,x+.035,1.1,.02,DARK,PAINT)}

function depthMap(z){const t=gl.createTexture(),f=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,z,z);
 for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,t,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);return{t,f,z}}
const sunMap=depthMap(Math.min(coarse?2048:4096,gl.getParameter(gl.MAX_TEXTURE_SIZE))),topMap=depthMap(coarse?512:1024);
const signTex=gl.createTexture();
function paintSign(){const s=document.createElement('canvas');s.width=520;s.height=224;const x=s.getContext('2d');x.fillStyle='#565c61';x.fillRect(0,0,520,224);
 for(let i=0;i<900;i++){x.fillStyle=`rgba(${i%2?255:0},${i%2?255:0},${i%2?255:0},.05)`;x.fillRect(rnd()*520,rnd()*224,16,3)}
 x.textAlign='center';x.fillStyle='#e4e6f2';x.font='600 34px RedHat,sans-serif';x.fillText('HIGHTECH',290,58);x.font='118px Sign,cursive';x.lineWidth=5;x.strokeStyle='#20264a';x.strokeText('Sugandha',260,160);x.fillStyle='#8f97ff';x.fillText('Sugandha',260,160);
 gl.bindTexture(gl.TEXTURE_2D,signTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,s);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)}

/* matrices, column by column */
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
const look=(e,t,u)=>{const f=norm(sub(e,t)),s=norm(cross(u,f)),v=cross(f,s);return new Float32Array([s[0],v[0],f[0],0,s[1],v[1],f[1],0,s[2],v[2],f[2],0,-dot(s,e),-dot(v,e),-dot(f,e),1])};
const persp=(f,a,n,z)=>new Float32Array([f/a,0,0,0,0,f,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0]);
const ortho=(r,n,z)=>new Float32Array([1/r,0,0,0,0,1/r,0,0,0,0,2/(n-z),0,0,0,(z+n)/(n-z),1]);


const lampMap=depthMap(coarse?512:1024),DEP={w:0,h:0,f:gl.createFramebuffer(),t:null};
function depthSize(w,h){if(DEP.w===w&&DEP.h===h)return;gl.deleteTexture(DEP.t);DEP.w=w;DEP.h=h;DEP.t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,DEP.t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,w,h);for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);gl.bindFramebuffer(gl.FRAMEBUFFER,DEP.f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,DEP.t,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
depthSize(2,2);
/* ---------- state ---------- */
const VIEWS={front:['Outside',-.5,.13,36,[0,7.8,-1.5]],homes:['Homes',-.62,.5,50,[0,17.5,-3]],lift:['Lift',-1.0,.1,27,[-4.4,9.3,-4.6]],park:['Parking',-.42,.62,29,[0,1.4,.2]],top:['Terrace',-.6,.74,29,[0,15.4,-4]],water:['Water',1.02,.24,37,[1.5,10.6,-3]]};
const LIGHT={day:'Day',dusk:'Sunset',night:'Night'};
const cam={a:-1.25,e:.36,d:52,t:[0,8,-2]},goal={},look3={x:0,y:0,z:0,a:0,e:0};
let inside=0,room=-1,mode='above',view='front',pick=null,hover=null,light='dusk',tour=false,ride=false,small=false,lifts=new Array(12).fill(0),stale=true,VP,PJ,eye,target,lampAt='',lampRoom=null,lampLevel=1,lampY=0,intro=-1,clock=0,then=0,sharp=1,slow=0,seenAt=0,running=false;
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,FOV=2.15,night=()=>+(light==='night'),dusk=()=>+(light==='dusk');
const side=()=>{const s=Math.sin(cam.a),c=Math.cos(cam.a);return Math.abs(s)<.5&&c>0?0:s};
const wantLift=i=>{
 if(i===10)return view==='water'&&!inside?0:-400;if(i===9)return view==='water'&&!inside?-400:wantLift(6);
 if(inside){if(mode==='stand')return 0;return i<7?(i>inside?120:0):-16}
 if(ride||trip)return 0;if(i===8&&intro>=0&&intro<3.5)return -16;if(i===7)return side()>0||view!=='front'?-16:0;if(i===8)return side()<0||view!=='front'?-16:0;if(!i)return 0;
 if(view==='homes')return(i>5?5:i)*3.3+(i>5?9:0);return view==='park'?120:view==='top'&&i===6?120:0};
const jump=i=>i>8||Math.abs(wantLift(i)-lifts[i])>90;
/* ---------- the lift: goes by itself, or where you send it ---------- */
const STOPS=['G','1','2','3','4','T'],lift={y:0,f:0,to:0,door:1,wait:3,q:[],n:0,rider:0,who:0,dir:0,v:0,auto:0};
const ROUTE=[3,0,1,4,0,2,5,0,3,1,5,0,4,2,0];
const OUT_WAY=[[SX+.1,SZ-.15],[SX,-6.2],[-4.3,-5.7],[-3.4,-5.6],[-2.6,-5.6]];
const call=f=>{if(!lift.q.includes(f)&&!(f===lift.f&&!lift.dir))lift.q.push(f);if(f===lift.f&&!lift.dir)lift.wait=Math.max(lift.wait,2.5);else lift.wait=Math.min(lift.wait,.6)};
const floorAt=y=>{let i=0;while(i<5&&y>=base(i+1)-.05)i++;return i};
function runLift(dt){const L=lift;
 if(L.mine&&!L.dir){L.door=Math.min(1,Math.max(0,L.door+(L.hold?dt:-dt)/1.1));if(!L.hold&&L.door===0&&L.q.length){L.to=L.q.shift();L.dir=Math.sign(base(L.to)-L.y)||1;L.v=0}return}
 if(!L.dir){ // standing at a floor
  L.wait-=dt;const shut=L.wait<=0;L.door=Math.min(1,Math.max(0,L.door+(shut?-dt:dt)/1.1));
  if(L.door>.9&&!L.auto){L.auto=1;L.walk=0}if(L.auto===1){L.walk+=dt/2.6;if(L.walk>=1){L.auto=2;L.rider^=1;if(!L.rider)L.who=(L.who+1)%4}}
  if(shut&&L.auto===1)L.wait=.05;
  if(shut&&L.door===0){let t=L.q.shift();if(t==null){do t=ROUTE[L.n++%ROUTE.length];while(t===L.f)}L.to=t;L.dir=Math.sign(base(t)-L.y)||1;L.v=0}
 }else{const goal=base(L.to),left=Math.abs(goal-L.y),top=2;L.v=Math.min(top,L.v+dt*1.3,Math.sqrt(2*1.1*left)+.04);L.y+=L.dir*Math.min(left,L.v*dt);L.f=floorAt(L.y);if(left<.006){L.y=goal;L.f=L.to;L.dir=0;L.v=0;if(L.mine)L.hold=true;else{L.wait=4.6;L.auto=0}}}
}
/* everything to draw, with its place: follows the floors when they are lifted apart */
function liftParts(){const L=lift,out=[],f=floorAt(L.y),t=f<5?(L.y-base(f))/(base(f+1)-base(f)):0,a=lifts[f],b=f<5?lifts[f+1]:a,apart=Math.abs(b-a)>.5;
 const top=inside&&mode==='above'?inside:view==='park'&&!inside?0:5;if(f>top||t>.2&&f+1>top)return out;
 const y=L.y+(apart?a+(Math.abs(b-a)>50?0:(b-a)*t):a);
 out.push([LIFT.cab,[SX,y,SZ,0]]);if(!lifts[1]&&!lifts[5]){out.push([LIFT.rope,[SX,y,SZ,0]],[LIFT.weight,[SX,Math.max(.1,base(5)-L.y+.3),-8.2,0]],[LIFT.wheel,[SX,18.55,SZ,0]])}
 for(let i=0;i<=top;i++){const o=!L.dir&&i===L.f?ease(L.door)*.53:0,Y=base(i)+lifts[i];if(Math.abs(lifts[i])>50)continue;out.push([LIFT.door,[SX+o+.005,Y,-6.45,0]],[LIFT.door,[SX-o-.005,Y,-6.45,Math.PI]])}
 {const o=!L.dir?ease(L.door)*.53:0;out.push([LIFT.door,[SX+o+.005,y,SZ+.74,0]],[LIFT.door,[SX-o-.005,y,SZ+.74,Math.PI]])}
 const P=LIFT.who[L.who];if(L.auto===1&&!L.dir){const u=ease(Math.min(1,L.walk)),p=way(OUT_WAY,L.rider?u:1-u);out.push([P,[p[0],y+Math.abs(Math.sin(L.walk*18))*.02,p[1],p[2]+(L.rider?1:-1)*Math.PI/2]])}else if(L.rider&&!ride)out.push([P,[SX+.1,y,SZ-.15,.1]]);
 return out}
/* ceiling fans, only when the ceiling is there */
function fans(){if(!inside||mode!=='stand')return[];const P=PLANS[planOf(pick,inside)],y=base(inside)+2.5;return P.filter(p=>/room|Living|theatre/i.test(p[0])).map((p,i)=>[FAN,[(p[1]+p[3])/2,y,(p[2]+p[4])/2,clock*5+i]])}
/* ---------- the visit: from the road, through the gate and the parking, up in the lift, and to a front door ---------- */
let trip=null;
const YE=1.62,LOBBY=[-2.5,-5.75],doorK={},homeAt=(f,front)=>HOMES.find(h=>h.fl[0]===f&&h.front===front);
/* a smooth walk through points; each point says where to look from there on: [x, z, look x, look height, look z] */
function walkPath(P,then){const pts=[],at=[],n=P.length-1;let s=0;for(let i=0;i<=n*40;i++){const u=i/(n*40),q=way(P,u);if(i)s+=Math.hypot(q[0]-pts[i-1][0],q[1]-pts[i-1][1]);pts.push([q[0],q[1],s]);if(i%40===0)at.push(s)}Object.assign(trip,{P,pts,at,s:0,len:s,v:0,then,look:P[0].slice(2)})}
const STREET=[[-13,16.4,0,7.5,0],[-8,16.2,0,7,0],[-3,15.2,1,5.5,3],[0,12.9,.3,2.4,0],[.3,10.6,.3,1.7,-3],[.3,8.6,-4.2,1.35,6.7],[.2,6.4,-5.6,1.2,3.5],[.2,3.6,5.5,.8,1.2],[.2,.6,5.5,.8,-5],[.1,-3.2,-4.4,.8,-12.4],[-.5,-6.6,-4.9,.7,-12.4],[-1.3,-8,-5,.6,-12.4],[-1.7,-6.9,-3.9,1.4,-5.6],[-2.05,-5.6,-3.9,1.4,-5.6]];
const SEEN=[['Welcome','Hightech Sugandha, from the road'],,,,['The gate','Opening for you'],['Security room','On your left as you come in'],['Electrical panel','In front of the security room'],['Car parking','On your right'],,['Two-wheelers and visitors','In the far corner on the left'],,,['Owners’ door','To the lift and stairs']];
function takeLift(f){const L=lift;Object.assign(L,{mine:true,hold:false,q:[],rider:0,auto:2,dir:0,v:0,door:0,y:base(f),f,to:f})}
function startTrip(){go('front');small=true;takeLift(0);trip={ph:'street',f:0,oa:0,oe:0,zone:'',lv:1,a:0,e:0,go:null};const S=STREET[0];Object.assign(look3,{x:S[0],y:YE,z:S[1]});aimTrip(9);walkPath(STREET,()=>{trip.ph='door';trip.t=1.9;ui()});ui()}
function dropTrip(){if(!trip&&!lift.mine)return;trip=null;Object.assign(lift,{mine:false,hold:false,wait:2.5,auto:0,rider:0,walk:0})}
const endTrip=()=>go('front');
const roaming=()=>trip&&trip.ph!=='home',indoors=()=>roaming()&&!['street','leave'].includes(trip.ph);
/* turn the head towards the point of interest; a drag of the finger is added on top */
function aimTrip(dt,rate=2.4){const T=trip,L=look3,q=T.look;if(q){const k=Math.min(1,dt*rate),y=(T.y0||0)+q[1],d=Math.max(.4,Math.hypot(q[0]-L.x,q[2]-L.z));T.a+=angle(T.a,Math.atan2(q[0]-L.x,q[2]-L.z))*k;T.e+=(Math.max(-.6,Math.min(.75,Math.atan2(y-L.y,d)))-T.e)*k}if(T.pts&&!fingers.size){T.oa*=1-Math.min(1,dt*.9);T.oe*=1-Math.min(1,dt*.9)}L.a=T.a+T.oa;L.e=Math.min(1.2,Math.max(-1.2,T.e+T.oe))}
/* through the owners' door on the ground floor, then right, to the lift */
function pastDoor(){const T=trip;T.ph='hallway';walkPath([[look3.x,look3.z,-5,1.4,-5.6],[-3.3,-5.6,-5.2,1.4,-5.7],[-4.5,-5.25,SX,1.45,-6.6]],()=>{T.ph='call';lift.hold=true;ui()});ui()}
function intoLift(){const T=trip,L=look3;T.ph='in';T.go=null;const W=[];if(L.x>-3.3){if(T.f===5)W.push([-.9,-6.2,-4,1.4,-5.7]);W.push([-2.6,-5.75,-5,1.4,-5.6],[-3.4,-5.6,-5,1.4,-5.8])}walkPath([[L.x,L.z,-4.6,1.4,L.x>-3.3?-5.7:-8],...W,[SX,-5.75,SX,1.45,-8.2],[SX,SZ+.12,SX,1.45,-8.4]],()=>{T.ph='turn';T.t=1.5;T.look=[SX,1.5,-2]});ui()}
function toFloor(f){const T=trip,L=lift;if(!T||T.ph!=='cab')return;T.f=f;if(f===L.f){L.hold=true;return outOfLift()}T.ph='ride';L.q=[f];L.hold=false;ui()}
/* out of the lift, then left through the opening */
function outOfLift(){const T=trip,f=T.f,W=[[look3.x,look3.z,SX,1.4,-3],[SX+.05,-6.1,-3,1.4,-5.6],[-4,-5.6,-1.5,1.4,-5.6],[-3.2,-5.6,-1.2,1.4,-5.8]];T.y0=f?base(f):0;
 if(!f){T.ph='leave';return void(walkPath([...W,[-1.6,-5.2,.5,1.3,-2],[-.2,-3.4,.3,1.4,4],[.2,0,.3,1.5,12],[.3,6,.3,1.5,15],[.3,9.6,-3,1.6,14],[.1,11.4,-6,2.6,9],[-1.2,13.6,0,5.5,3],[-2,14.6,0,6.5,0]],()=>{T.t=2.4}),ui())}
 T.ph='out';walkPath(f===5?[...W.slice(0,3),[-3.2,-5.6,-2.2,1.3,-9],[-2.4,-5.8,-2.2,1.3,-9]]:[...W,[LOBBY[0],LOBBY[1],-1.9,1.4,LOBBY[1]-.8]],()=>{if(f===5){T.ph='studio';T.t=2;ui()}else showLeft()});ui()}
/* out of the lift: first the left side, then the right side */
function showLeft(){const T=trip;T.ph='left';T.t=2.6;T.look=T.f===5?[2.3,1.1,-12.4]:[-2.6,1.35,-8.6];ui()}
function showRight(){const T=trip;T.ph=T.f===4?'lobby':'right';T.t=2.6;T.look=T.f===5?[.5,.8,-3]:T.f===4?[-2.6,1.35,-8.6]:[-2.6,1.35,-3];ui()}
function visit(h){const T=trip;if(!T||!['left','right','lobby'].includes(T.ph))return;T.go=h;T.ph='enter';const b=!h.front;walkPath(b?[[look3.x,look3.z,-2.6,1.4,-9],[-2.6,-7.3,-2.6,1.4,-9.6],[-2.6,-8.4,-2.4,1.35,-10],[-2.5,-9.02,1.6,1.25,-8.9]]:[[look3.x,look3.z,-2.6,1.4,-2],[-2.6,-4.4,-2.6,1.4,-1.4],[-2.6,-3.2,-2.4,1.35,0],...(h.id==='A3'?[[-2.5,-2.1,-1.4,1.2,4]]:[[-2.3,-2.45,1,1.2,1],[-1.35,-2.2,1.4,1.1,3.4]])],()=>{
 T.ph='home';inside=T.f;pick=h;room=0;mode='stand';small=true;trail=faceAt=climb=aimAt=null;keys.clear();lift.hold=false;look3.y=base(inside)+1.6;T.go=null;T.pts=null;faceAt=h.front?h.id==='A3'?[-1.2,5]:[1.6,3.6]:[2.2,-9];track(1);ui()});ui()}
/* from any home back to the shared lobby */
function toLift(){if(!inside||mode!=='stand'||climb)return;if(inside===4&&pick.id==='A3'){inside=3;look3.x=-2.6;look3.z=-2.3;look3.y=base(3)+1.6}
 if(!trip){takeLift(inside);trip={ph:'home',oa:0,oe:0,zone:'',lv:1,go:null}}trip.f=inside;if(walkTo(LOBBY)){trip.back=true;ui()}}
function arrive(){const T=trip,L=look3;Object.assign(T,{ph:'lobby',back:false,pts:null,a:L.a,e:L.e,oa:0,oe:0,y0:base(inside),look:null,zone:'lobby',lv:.4});T.f=inside;if(lift.f!==inside||lift.dir)takeLift(inside);inside=0;pick=null;room=-1;mode='above';trail=null;aimAt=null;keys.clear();ui()}
let doorS=0;
const inLobby=()=>look3.x>-3.3&&look3.x<-1.7&&look3.z>-7.7&&look3.z<-3.9;
function trek(dt){const T=trip,L=look3;
 if(inside&&mode==='stand'&&!climb&&inLobby()&&(!trail||!T?.back)){if(!T){takeLift(inside);trip={ph:'home',oa:0,oe:0,zone:'',lv:1,go:null}}if(!trail)return arrive()}
 if(!T||T.ph==='home'){if(T?.back&&!trail)T.back=false;return}
 if(T.pts){T.v=Math.min(T.ph==='street'&&T.i>200?1.35:1.75,T.v+dt*1.6,Math.sqrt(2*1.3*Math.max(0,T.len-T.s))+.08);T.s=Math.min(T.len,T.s+T.v*dt);let i=T.i||1;if(T.s<T.pts[i-1][2])i=1;while(i<T.pts.length-1&&T.pts[i][2]<T.s)i++;T.i=i;const a=T.pts[i-1],b=T.pts[i],k=Math.min(1,(T.s-a[2])/Math.max(1e-6,b[2]-a[2]));L.x=a[0]+(b[0]-a[0])*k;L.z=a[1]+(b[1]-a[1])*k;let n=0;while(n<T.at.length-1&&T.at[n+1]<=T.s+.02)n++;T.look=T.P[n].slice(2);T.n=n;T.gate=T.ph==='street'&&n>=2&&n<8||T.ph==='leave'&&n>=5;
  if(T.s>=T.len-.004){const f=T.then;T.pts=null;T.i=1;f();if(trip!==T)return}}
 if(T.ph==='leave'&&!T.pts&&(T.t-=dt)<=0)return endTrip();
 if(T.ph==='door'&&(T.t-=dt)<=0)return pastDoor();
 if(T.ph==='call'&&lift.door>.96)intoLift();
 if(T.ph==='turn'&&(T.t-=dt)<=0){T.ph='cab';ui()}
 if(T.ph==='ride'){T.y0=lift.y;if(!lift.dir&&lift.f===T.f&&lift.hold&&lift.door>.96)outOfLift()}
 if(T.ph==='left'&&(T.t-=dt)<=0)showRight();else if(T.ph==='right'&&(T.t-=dt)<=0){T.ph='lobby';ui()}
 if(T.ph==='studio'&&(T.t-=dt)<=0){T.ph='wc';T.t=2.6;T.look=[-2.45,1.25,-3.3];ui()}
 else if(T.ph==='wc'&&(T.t-=dt)<=0){T.ph='tohall';walkPath([[L.x,L.z,3,1.3,-6.3],[-1.4,-6.2,3,1.3,-6.4],[-.3,-6.2,3,1.2,-7.4],[.25,-6.05,2.4,1.1,-10]],()=>showLeft());ui()}
 if(T.ph==='board'&&lift.door>.96)intoLift();
 if(['in','turn','cab','ride'].includes(T.ph))T.y0=lift.y;
 L.y=(T.y0||0)+YE+(T.pts?Math.sin(T.s*4.3)*.018:0);aimTrip(dt);
 const zone=!indoors()?'':L.x<-3.3?L.z<-6.4?'cab':'landing':T.f===5?L.x>-.9?'hall':'':T.f?'lobby':'';if(zone!==T.zone){T.lv-=dt*4;if(T.lv<=.35){T.zone=zone;T.lv=.35}}else T.lv=Math.min(1,T.lv+dt*2.5)}
/* front doors open by themselves for whoever stands before them */
function frontDoors(dt){{const T=trip,L=look3,want=T&&!T.f&&(T.ph==='door'&&T.t<1.1||T.ph==='hallway'||T.ph==='leave'&&L.z<-4.4)?1:0;doorS=Math.min(1,Math.max(0,doorS+(want?dt:-dt)/.9))}for(const h of HOMES){const z=h.front?SPLIT:-8.4,want=trip?.go===h||inside===h.fl[0]&&mode==='stand'&&Math.hypot(look3.x+2.6,look3.z-z)<1.25?1:0;doorK[h.id]=Math.min(1,Math.max(0,(doorK[h.id]||0)+(want?dt:-dt)/.9))}}
for(const h of HOMES)PLATE[h.id]=bake(()=>put(.5,1.58,h.front?-.038:.038,h.front?180:0,()=>write(h.id,.13,GOLD,METAL)));
function doorParts(){const S=inside?[]:[[SDOOR,[-3.3,0,-5.1,Math.PI/2+ease(doorS)*1.5]]];return S.concat(homeDoors())}
function homeDoors(){if(!inside&&!roaming()&&view!=='homes'&&view!=='lift')return[];return HOMES.filter(h=>Math.abs(lifts[h.fl[0]])<50).flatMap(h=>{const at=[-3.1,base(h.fl[0])+lifts[h.fl[0]],h.front?SPLIT:-8.4,ease(doorK[h.id]||0)*1.45*(h.front?-1:1)];return[[FDOOR,at],[PLATE[h.id],at]]})}
/* the small panel that goes with you */
let told='';
function tripBox(){const T=trip,on=roaming();$('trip').hidden=!on;if(!on){told='';return}const L=lift,f=T.f,b=f&&f<5?homeAt(f,false):null,a=f&&f<4?homeAt(f,true):null,street=T.ph==='street'?SEEN.findLast((q,i)=>q&&i<=(T.n||0)):null,key=[T.ph,f,T.ph==='ride'?L.f:'',street].join();if(key===told)return;told=key;
 const name=f===5?'the terrace':'floor '+f,word=h=>`${h.id}, ${h.type}`,say={street,door:['Owners’ door','Only owners and our security can open it'],studio:['Studio room','On your left'],wc:['Toilet and open space','On your right, for a party in the hall'],tohall:['Party hall','Straight ahead'],hallway:['Turn right','To the lift. The stairs are on the left'],call:['The lift','Coming down for you'],in:['The lift','Step in'],turn:['The lift','Which floor?'],cab:['Which floor?','Press a button, as in the real lift'],ride:[STOPS[L.f],`Going to ${(f?name:'the ground floor')}`],board:['The lift','Doors opening'],leave:['See you soon','Walking back to the road'],
  out:[f===5?'Terrace':'Floor '+f,'Out of the lift, now left'],left:f===5?['Party hall','On your left, 50 seats and a stage']:[b?b.id:'','On your left, the 2 BHK'],right:f===5?['Gym','On your right, by the staircase wall']:[a?a.id:'',`On your right, the ${a?.type}`],lobby:f===5?['Terrace','Party hall on the left, gym on the right by the staircase wall']:['Floor '+f,a?`${b?.id} on the left, ${a.id} on the right`:`${b?.id} on the left. The upper floor of A3 is reached from floor 3`],enter:[T.go?word(T.go):'','Opening the door']}[T.ph];
 $('tt').textContent=say[0];$('ts').textContent=say[1];const B=$('tb');B.replaceChildren();const add=(t,fn,c)=>{const x=document.createElement('button');x.textContent=t;x.onclick=fn;if(c)x.className=c;B.append(x)};
 $('trip').classList.toggle('pad',T.ph==='cab');
 if(T.ph==='cab')STOPS.forEach((n,i)=>{add(n,()=>toFloor(i));B.lastChild.setAttribute('aria-label',i===0?'Ground floor, and back to the road':i===5?'Terrace':'Floor '+n)});
 else if(['left','right','lobby'].includes(T.ph)){if(b)add('Go inside '+b.id,()=>visit(b),'main');if(a)add('Go inside '+a.id,()=>visit(a),'main');add('Back to lift',()=>{T.ph='board';lift.hold=true;T.look=[-4.6,1.4,-5.6];ui()})}
 else if(T.ph==='street')add('Skip to the lift',()=>{T.s=T.len-.5;T.v=.5;const P=T.P.at(-1);T.a=Math.atan2(P[2]-P[0],P[4]-P[1])})}

function roomView(){const P=PLANS[planOf(pick,inside)],r=P[room],y=base(inside),b=pick.type==='2 BHK';
 if(!r)return{a:near(-.12),e:1.08,d:b?20:22,t:[0,y,b?-8.6:2.9]};
 const w=r[3]-r[1],d=r[4]-r[2],turn=r[6]??(r[0].startsWith('Balcony')||r[0]==='Kitchen'||r[0]==='Garden terrace'?.35:-.5);return{a:near(turn),e:.7,d:Math.max(w,d,2.6)*1.22+1.8,t:[(r[1]+r[3])/2,y+.75,(r[2]+r[4])/2]}}
const near=a=>a+Math.round((cam.a-a)/6.2832)*6.2832;
function enter(h,f=h.fl[0]){endIntro();dropTrip();ride=false;if(!inside)small=false;pick=h;inside=f;room=-1;mode='above';tour=false;Object.assign(goal,roomView());ui()}
function toRoom(i){if(mode==='stand'){if(i<0)i=0;const key=planOf(pick,inside),r=PLANS[key][i];if(climb)return;if(!walkTo(spotOf(key,i),[(r[1]+r[3])/2,(r[2]+r[4])/2])){room=i;stand()}aimAt=null}else{room=i;Object.assign(goal,roomView());ui()}}
/* closest place to stand, on the room's side of any wall */
function nearFree(x,z,m){let b=null,k=1e9;for(let i=-30;i<=30;i++)for(let j=-30;j<=30;j++){const X=x+i*.05,Z=z+j*.05,p=placeOf(X,Z);if(blocked(X,Z)||!p||p.i!==room||p.h!==pick)continue;const d=i*i+j*j;if(d<k){k=d;b=[X,Z]}}return b}
function stand(){if(room<0)room=0;if(mode!=='stand')small=true;mode='stand';trail=faceAt=climb=aimAt=null;keys.clear();const key=planOf(pick,inside),r=PLANS[key][room],L=look3;[L.x,L.z]=spotOf(key,room);if(blocked(L.x,L.z)){const m=[(r[1]+r[3])/2,(r[2]+r[4])/2],w=nearFree(L.x,L.z,m);if(w)[L.x,L.z]=w}L.y=base(inside)+1.6;const X=(r[1]+r[3])/2,Z=(r[2]+r[4])/2;L.a=Math.atan2(X-L.x,Z-L.z);L.e=-.2;for(let i=0;i<12;i++)lifts[i]=wantLift(i);stale=true;ui()}
function above(){mode='above';trail=climb=null;Object.assign(cam,{a:cam.a,e:1.2,d:14});for(let i=0;i<12;i++)lifts[i]=wantLift(i);stale=true;const g=roomView();cam.t=[...g.t];Object.assign(goal,g);ui()}
function rideIn(on){ride=on;if(on){look3.a=0;look3.e=-.04;Object.assign(cam,{a:near(VIEWS.lift[1])});goal.a!=null&&delete goal.a;for(let i=0;i<12;i++)lifts[i]=wantLift(i);stale=true;ui()}else go('lift')}
function go(v){endIntro();dropTrip();ride=false;inside=0;room=-1;mode='above';tour=false;view=v;pick=null;const[,a,e,d,t]=VIEWS[v];Object.assign(goal,{a:near(a),e,d,t:[...t]});ui()}
function aim(){const w=cv.clientWidth,h=cv.clientHeight,as=w/h;
 if(ride){look3.x=SX-.25;look3.z=SZ-.42;look3.y=lift.y+1.6}
 if(ride||roaming()||mode==='stand'&&inside){const L=look3,c=Math.cos(L.e),t=[L.x+c*Math.sin(L.a),L.y+Math.sin(L.e),L.z+c*Math.cos(L.a)],f=as<1?1.05:1.3;eye=[L.x,L.y,L.z];PJ=persp(f,as,roaming()&&!indoors()?.15:.06,200);VP=mul(PJ,look(eye,t,[0,1,0]));target=t;return{t,as,f}}
 const tall=as<.8,fit=Math.max(1,(inside?.8:view==='homes'?.66:.82)/as),d=cam.d*fit,t=[cam.t[0],cam.t[1]-(tall&&!inside?1.4:0),cam.t[2]];
 eye=[t[0]+d*Math.cos(cam.e)*Math.sin(cam.a),Math.max(.6,t[1]+d*Math.sin(cam.e)),t[2]+d*Math.cos(cam.e)*Math.cos(cam.a)];
 /* leave space for the panel: shift the picture instead of shrinking it */
 const m=persp(FOV,as,.3,260);if(inside){if(tall)m[9]-=small?.08:.26;else if(w>900&&!small)m[8]+=.17}PJ=m;VP=mul(m,look(eye,t,[0,1,0]));target=t;return{t,as,f:FOV}}
/* draw only the floors and rooms that can be seen from here */
function world(){const T=roaming(),shut=!inside&&!ride&&!T&&(view==='front'||view==='water')&&intro<0&&!lifts[1]&&!lifts[4];
 for(const m of A){if((shut||ride)&&m.inn||T&&m.inn&&!(trip.go&&m.g===trip.f)||Math.abs(lifts[m.g])>90)continue;if(inside&&mode==='stand'&&m.g>0&&m.g<7&&Math.abs(m.g-inside)>(pick.fl[1]||m.g>inside?1:0))continue;gl.bindVertexArray(m.a);gl.drawArrays(gl.TRIANGLES,0,m.n)}}
function draw(){
 const r=Math.min(devicePixelRatio||1,coarse?1.75:2)*sharp,W=Math.round(cv.clientWidth*r),K=Math.round(cv.clientHeight*r);if(cv.width!==W||cv.height!==K){cv.width=W;cv.height=K}
 const{t,as,f}=aim();const visiting=roaming(),zone=visiting?trip.zone:'',closed=ride||!!zone||mode==='stand'&&inside,N=night(),D=dusk(),sun=norm(N?[.5,.8,.45]:D?[-.62,.4,.78]:[-.62,.78,.62]),hi=view==='homes'&&!inside?Math.min(20,lifts[5]):0,R=26+hi*.6,mid=[0,8+hi*.4,-3];
 const S=mul(ortho(R,1,140),look(mid.map((q,i)=>q+sun[i]*70),mid,[0,1,0])),T=mul(ortho(24,1,120),look([0,80,-3],[0,0,-3],[0,0,-1]));
 const still=u=>gl.uniform4f(u('mv'),0,0,0,0);
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.BLEND);
 const fresh=stale;if(stale){gl.useProgram(deep.p);still(deep.u);gl.uniform1fv(deep.u('up'),lifts);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);
  for(const[m,k]of[[sunMap,S],[topMap,T]]){gl.bindFramebuffer(gl.FRAMEBUFFER,m.f);gl.viewport(0,0,m.z,m.z);gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(deep.u('V'),false,k);world()}
  gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);stale=false}

 const P=inside&&room>=0?PLANS[planOf(pick,inside)][room]:null,PL=!inside?null:mode==='stand'?lampRoom:P,parts=[...Object.entries(MOV).filter(([k,m])=>m.at[1]>-40&&(k==='water'?view==='water'&&!inside:!inside||mode==='stand')).map(q=>[q[1],q[1].at]),...liftParts(),...doorParts(),...fans()];
 /* the lamp of the room you are in, with its own shadows */
 const bulb=zone==='cab'?[SX,lift.y+2.05,SZ,(N?1.2:1)*trip.lv]:zone==='lobby'?[-2.5,base(trip.f)+2.45,-5.8,(N?1.7:1.5)*trip.lv]:zone==='landing'?[-4.6,base(trip.f)+2.4,-5.7,(N?1.5:1.35)*trip.lv]:zone==='hall'?[1.6,base(5)+2.7,-7.6,(N?2.6:2.1)*trip.lv]:ride?[SX,lift.y+2.05,SZ+.1,N?1.1:.85]:PL?[PL[1]+(PL[3]-PL[1])*.56,lampY+2.42,PL[2]+(PL[4]-PL[2])*.44,mode==='stand'?(N?1.75:D?1.55:1.3)*lampLevel:N?1.6:.6]:view==='lift'&&!inside?[SX,lift.y+1.9,SZ+.2,1.5]:[0,inside?base(inside)+6:0,inside&&pick.type==='2 BHK'?-8.6:2,inside&&N?3:0],own=zone==='lobby'||zone==='landing'||zone==='hall'||!zone&&!!PL&&!ride,BL=mul(persp(.42,1,.12,9),look(bulb.slice(0,3),[bulb[0],bulb[1]-1,bulb[2]],[0,0,-1]));
 const lampKey=bulb.slice(0,3).join();if(own&&(lampAt!==lampKey||fresh)){lampAt=lampKey;gl.useProgram(deep.p);still(deep.u);gl.uniform1fv(deep.u('up'),lifts);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);gl.bindFramebuffer(gl.FRAMEBUFFER,lampMap.f);gl.viewport(0,0,lampMap.z,lampMap.z);gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(deep.u('V'),false,BL);world();gl.disable(gl.POLYGON_OFFSET_FILL)}
 const cut=u=>{if(P&&mode==='above'){gl.uniform3f(u('cut0'),P[1]+.16,base(inside)+.12,P[2]+.16);gl.uniform3f(u('cut1'),P[3]-.16,base(inside)+2.5,P[4]-.16)}else if(view==='lift'&&!inside&&!ride){gl.uniform3f(u('cut0'),-5.68,.06,-8.28);gl.uniform3f(u('cut1'),-3.5,17.9,-1.75)}else{gl.uniform3f(u('cut0'),9,0,0);gl.uniform3f(u('cut1'),0,0,0)}};
 /* first a quick pass that only measures distance, for the contact shadows */
 const n=sharp<.6?0:coarse?8:14;if(n){depthSize(Math.max(2,Math.round(W*(coarse?.5:.75))),Math.max(2,Math.round(K*(coarse?.5:.75))));gl.useProgram(pre.p);const u=pre.u;still(u);gl.uniform1fv(u('up'),lifts);gl.uniformMatrix4fv(u('V'),false,VP);gl.uniform3fv(u('eye'),eye);cut(u);gl.bindFramebuffer(gl.FRAMEBUFFER,DEP.f);gl.viewport(0,0,DEP.w,DEP.h);gl.clear(gl.DEPTH_BUFFER_BIT);world();for(const[m,at]of parts){gl.uniform4fv(u('mv'),at);gl.bindVertexArray(m.s.a);gl.drawArrays(gl.TRIANGLES,0,m.s.n)}}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,K);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const F=norm(sub(t,eye)),X=norm(cross(F,[0,1,0])),Y=cross(X,F);
 gl.useProgram(back.p);gl.depthMask(false);gl.uniform3fv(back.u('F'),F);gl.uniform3fv(back.u('R'),X.map(q=>q*as/f));gl.uniform3fv(back.u('U'),Y.map(q=>q/f));gl.uniform3fv(back.u('sun'),sun);gl.uniform1f(back.u('night'),N);gl.uniform1f(back.u('dusk'),D);gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true);
 gl.useProgram(main.p);const u=main.u;still(u);gl.uniformMatrix4fv(u('V'),false,VP);gl.uniformMatrix4fv(u('S'),false,S);gl.uniformMatrix4fv(u('T'),false,T);gl.uniform1fv(u('up'),lifts);gl.uniform3fv(u('eye'),eye);gl.uniform3fv(u('sun'),sun);gl.uniform1f(u('night'),N);gl.uniform1f(u('dusk'),D);gl.uniform1f(u('tm'),clock);gl.uniformMatrix4fv(u('BL'),false,BL);gl.uniform4fv(u('bulb'),bulb);gl.uniform1f(u('bulbOn'),+own);gl.uniform1f(u('indoor'),closed?1:0);gl.uniform1i(u('aoN'),n);gl.uniform1i(u('tap'),coarse?6:12);gl.uniform1f(u('lift'),view==='lift'&&!inside?1:0);gl.uniform2f(u('zl'),-PJ[10],PJ[14]);cut(u);gl.uniform1f(u('haze'),closed?0:Math.max(0,Math.hypot(...sub(eye,t))-46));gl.uniform1f(u('asp'),1/as);gl.uniform4f(u('tint'),0,0,0,0);
 [[sunMap.t,'sh'],[topMap.t,'top'],[signTex,'sign'],[lampMap.t,'bs'],[DEP.t,'dep']].forEach(([x,n],i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,x);gl.uniform1i(u(n),i)});gl.activeTexture(gl.TEXTURE0+2);
 world();
 for(const[m,at]of parts){gl.uniform4fv(u('mv'),at);gl.bindVertexArray(m.s.a);gl.drawArrays(gl.TRIANGLES,0,m.s.n)}
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
 for(const[m,at]of parts)if(m.c.n){gl.uniform4fv(u('mv'),at);gl.bindVertexArray(m.c.a);gl.drawArrays(gl.TRIANGLES,0,m.c.n)}still(u);
 gl.enable(gl.CULL_FACE);gl.bindVertexArray(B.a);gl.drawArrays(gl.TRIANGLES,0,B.n);
 if(!inside)for(const m of rooms)if(hover===m.h){gl.uniform4f(u('tint'),1,.72,.45,.4);gl.bindVertexArray(m.mesh.a);gl.drawArrays(gl.TRIANGLES,0,m.mesh.n)}
 gl.disable(gl.CULL_FACE);gl.depthMask(true);tags()
}
/* ---------- labels on the picture ---------- */
const tagBox=$('labels'),mk=(c,t,fn)=>{const b=document.createElement(fn?'button':'span');b.className='glass '+c;b.textContent=t;if(fn)b.onclick=fn;tagBox.append(b);return b};
const FL=[0,1,2,3,4],tagList=[...HOMES.map(h=>({h,b:mk('home',h.id,()=>roaming()?visit(h):enter(h))})),
 ...Object.entries(PLANS).flatMap(([r,L])=>L.map((p,i)=>({r,i,x:(p[1]+p[3])/2,z:(p[2]+p[4])/2,b:mk('room',p[0],()=>toRoom(i))}))),...SPOTS.map(([n,x,y,z,f,v])=>({p:[x,y,z],f,v,b:mk('spot',n)}))];
for(const g of tagList)if(g.h){const s=document.createElement('small');s.textContent=g.h.type+', '+g.h.floor.toLowerCase();g.b.append(s)}
function tags(){{const m=$('step');if(aimAt&&!trail)aimAt=null;const q=aimAt&&[...aimAt,1],k=q&&[0,1,3].map(r=>VP[r]*q[0]+VP[4+r]*q[1]+VP[8+r]*q[2]+VP[12+r]);m.hidden=!q||k[2]<.1;if(!m.hidden)m.style.transform=`translate(${((k[0]/k[2]+1)*cv.clientWidth/2).toFixed(1)}px,${((1-k[1]/k[2])*cv.clientHeight/2).toFixed(1)}px)`}const w=cv.clientWidth,h=cv.clientHeight;
 for(const g of tagList){let p,f=g.f,show;
  if(g.h){f=g.h.fl[0];const at=roaming()&&['left','right','lobby'].includes(trip.ph)&&trip.f===f;show=!inside&&(at||!trip&&(view==='homes'||hover===g.h&&view==='front'));const c=Math.cos(cam.a),X=Math.sin(cam.a)<0?-6.6:6.6,Y=base(f)+(g.h.fl[1]?H:H*.5);g.b.style.pointerEvents=at||view==='homes'?'':'none';p=at?[-2.6,base(f)+1.28,g.h.front?SPLIT-.1:-8.3]:g.h.front?(c>-.1?[1,Y,9.9]:[X,Y,3]):(c<-.25?[-3,Y,BK-.7]:[X,Y,-9.5])}
  else if(g.r){f=inside;show=inside&&mode==='above'&&room<0&&planOf(pick,inside)===g.r;p=[g.x,base(f)+1,g.z]}else{p=g.p;show=!inside&&!trip&&view===g.v}
  if(!show){g.b.style.display='none';continue}
  const q=[p[0],p[1]+lifts[f],p[2],1],k=[0,1,3].map(r=>VP[r]*q[0]+VP[4+r]*q[1]+VP[8+r]*q[2]+VP[12+r]);
  g.b.style.display=k[2]>0?'':'none';const half=g.b.offsetWidth/2+6,sx=Math.min(w-half,Math.max(half,(k[0]/k[2]+1)*w/2));g.b.style.transform=`translate(-50%,-50%) translate(${sx.toFixed(1)}px,${((1-k[1]/k[2])*h/2).toFixed(1)}px)`}
}
/* ---------- panels ---------- */
const press=(id,v)=>{for(const b of $(id).children)b.setAttribute('aria-pressed',b.dataset.v===v)};
let planFor='';
function ui(){const R=document.documentElement.classList;R.toggle('night',light==='night');document.querySelector('meta[name=theme-color]').content=light==='night'?'#131d33':light==='dusk'?'#d9cbd6':'#bcd9e8';R.toggle('in',!!inside);R.toggle('stand',mode==='stand');
 R.toggle('small',small);R.toggle('ride',ride||!!roaming());R.toggle('trip',!!roaming());$('lift').hidden=!!inside||view!=='lift'||!!trip;tripBox();$('ml').hidden=mode!=='stand';$('ride').setAttribute('aria-pressed',ride);$('ride').textContent=ride?'Step out':'Ride inside';$('mini').hidden=!inside||!small;press('views',inside?'':view);press('lights',light);$('tour').setAttribute('aria-pressed',!!trip);$('home').hidden=!inside;$('level').hidden=!!inside||view!=='water';
 $('stick').hidden=!(inside&&mode==='stand');$('stairs').hidden=!inside||!stairs();if(mode!=='stand'||!inside)aimAt=null;$('hint').hidden=!!inside||(view!=='front'&&view!=='homes');$('hint').textContent=calm||matchMedia('(pointer:coarse)').matches?'Drag to turn, pinch to zoom, tap a home to walk in.':'Drag to turn, scroll to zoom, click a home to walk in.';
 if(inside){$('mn').textContent=room<0?pick.id:PLANS[planOf(pick,inside)][room][0];const key=planOf(pick,inside),P=PLANS[key];$('ht').textContent=pick.id;$('hs').textContent=pick.type+', '+pick.floor.toLowerCase()+', '+pick.size;
  $('floors').hidden=!pick.fl[1];press('floors',String(inside===pick.fl[0]?0:1));press('modes',mode);
  if(planFor!==key){planFor=key;const x0=Math.min(...P.map(p=>p[1])),x1=Math.max(...P.map(p=>p[3])),z0=Math.min(...P.map(p=>p[2])),z1=Math.max(...P.map(p=>p[4]));
   $('plan').setAttribute('viewBox',`${x0-.15} ${z0-.15} ${x1-x0+.3} ${z1-z0+.3}`);$('plan').innerHTML=P.map((p,i)=>{const w=p[3]-p[1],d=p[4]-p[2],s=Math.min(.62,w/(p[0].length*.6)),up=s<.42&&d>w;return`<g data-i="${i}"><rect x="${p[1]+.06}" y="${p[2]+.06}" width="${w-.12}" height="${d-.12}" rx=".22"/><text x="${(p[1]+p[3])/2}" y="${(p[2]+p[4])/2}" font-size="${up?Math.min(.6,d/(p[0].length*.6)):s}" ${up?`transform="rotate(-90 ${(p[1]+p[3])/2} ${(p[2]+p[4])/2})"`:''}>${p[0]}</text></g>`}).join('');
   $('rooms').innerHTML='<button data-i="-1">Whole home</button>'+P.map((p,i)=>`<button data-i="${i}">${p[0]}</button>`).join('')}
  for(const g of $('plan').children)g.classList.toggle('on',+g.dataset.i===room);for(const b of $('rooms').children){const on=+b.dataset.i===room;b.setAttribute('aria-pressed',on);if(on)b.scrollIntoView({block:'nearest',inline:'center'})}
  $('rooms').children[0].disabled=mode==='stand'}
}
/* ---------- time, movement ---------- */
/* the light of the room you leave goes down, the next one comes up */
function lamps(dt){if(!inside||room<0)return;const r=PLANS[planOf(pick,inside)][room];if(lampRoom!==r||lampY!==base(inside)){lampLevel-=dt*4;if(lampLevel<=.3||!lampRoom||mode!=='stand'){lampRoom=r;lampY=base(inside);lampLevel=mode==='stand'?.3:1}}else lampLevel=Math.min(1,lampLevel+dt*3)}
/* opening: the building goes up floor by floor */
function rise(dt){intro+=dt;for(const i of[1,2,3,4,5,6,9]){const n=i===9?7:i,u=Math.min(1,Math.max(0,(intro-.35-(n-1)*.42)/1.05));lifts[i]=42*Math.pow(1-u,3)}stale=true;const k=ease(Math.min(1,intro/5)),V=VIEWS.front;cam.a=-1.75+(V[1]+1.75)*k;cam.e=.34+(V[2]-.34)*k;cam.d=52+(V[3]-52)*k;cam.t=V[4].map((q,i)=>[0,6,-2][i]+(q-[0,6,-2][i])*k);if(intro>5)endIntro()}
function endIntro(){if(intro<0)return;intro=-1;document.documentElement.classList.remove('intro')}
function startIntro(){go('front');if(calm)return;delete goal.a;intro=0;const c=document.documentElement.classList;c.remove('intro');void $('intro').offsetWidth;c.add('intro')}
function glide(k){if(!('a'in goal))return;let far=0;for(const n of['a','e','d']){const q=goal[n]-cam[n];cam[n]+=q*k;far+=Math.abs(q)*(n==='d'?.05:1)}goal.t.forEach((g,i)=>{const q=g-cam.t[i];cam.t[i]+=q*k;far+=Math.abs(q)*.1});if(far<.002)delete goal.a}
let dialled='';
function dial(){if(inside||view!=='lift')return;const L=lift,k=[L.f,L.dir,L.dir||L.wait>0,...L.q,L.to].join();if(k===dialled)return;dialled=k;$('ln2').textContent=STOPS[L.f];$('la').textContent=L.dir>0?'▲':L.dir<0?'▼':'';$('lt').textContent=L.dir?`Going ${L.dir>0?'up':'down'} to ${L.to===0?'ground':L.to===5?'the terrace':'floor '+L.to}`:L.wait>0?'Doors open':'Doors closing';for(const b of $('stops').children)b.setAttribute('aria-pressed',L.q.includes(+b.dataset.i)||L.dir!==0&&+b.dataset.i===L.to)}
function level(){const l=.68+.17*Math.sin(clock*.25);MOV.water.at=[0,(l-1)*1.56,0,0];if(view==='water'&&!inside){const n=Math.round(l*100);$('lv').style.height=n+'%';$('ln').textContent=n+'%';$('ls').textContent=Math.cos(clock*.25)>0?'Pump on, filling':'Homes using water'}}
function live(dt){if(!calm||view==='lift'||trip)runLift(dt);if(inside&&mode==='stand')runWalk(dt);trek(dt);frontDoors(dt);lamps(dt);if(trip)tripBox()}
let odd=0,touched=0;
function step(now){
 if(!running)return;requestAnimationFrame(step);
 /* on a phone, when nobody is touching it, half the pictures are enough: cooler phone, longer battery */
 if(coarse&&now-touched>3500&&!('a'in goal)&&intro<0&&!trail&&!climb&&!ride&&!trip&&(odd^=1))return;const dt=Math.min(80,now-then||16);then=now;if(!calm)clock+=dt/1000;
 /* on a slow phone, soften the picture a little instead of stuttering */
 slow=slow*.95+dt*.05;if(now-seenAt>1800){if(slow>(coarse&&now-touched>3500?46:30)&&sharp>.5){sharp=Math.max(.5,sharp*.82);seenAt=now}else if(slow<(coarse?22:18)&&sharp<1&&now-seenAt>9000){sharp=Math.min(1,sharp*1.1);seenAt=now}}
 if(intro>=0)rise(dt/1000);live(dt/1000);
 glide(calm?1:1-Math.pow(.9,dt/16));
 for(let i=0;i<12;i++){const g=wantLift(i),q=g-lifts[i];if(!q||intro>=0&&(i<7||i===9))continue;lifts[i]=calm||jump(i)||Math.abs(q)<.01?g:lifts[i]+q*(1-Math.pow(.88,dt/16));stale=true}
 move(calm?15:clock);level();dial();draw()
}
const start=()=>{const on=!document.hidden;if(on&&!running){running=true;then=0;seenAt=performance.now();slow=16;requestAnimationFrame(step)}else if(!on)running=false};document.addEventListener('visibilitychange',start);
/* ---------- hands ---------- */
const fingers=new Map();let moved=0,gap=0;
const free=()=>{endIntro();faceAt=null;if('a'in goal)delete goal.a},lim=(v,a,b)=>Math.min(b,Math.max(a,v));
const turn=(x,y)=>{if(roaming()){trip.oa+=x*.0045;trip.oe=lim(trip.oe+y*.004,-1.1,1.1);if(!trip.pts)told=''}else if(ride||mode==='stand'){look3.a+=x*.0045;look3.e=lim(look3.e+y*.004,-1.2,1.1)}else{cam.a-=x*.006;cam.e=lim(cam.e+y*.005,inside?.35:-.12,1.45)}};
const zoom=f=>{if(mode==='stand'&&inside&&!climb){const L=look3,p=[L.x+Math.sin(L.a)*(f<1?1:-1)*.9,L.z+Math.cos(L.a)*(f<1?1:-1)*.9];if(!trail&&clearWay([L.x,L.z],p)){trail=[p]}return}if(mode!=='stand'&&!ride&&!roaming())cam.d=lim(cam.d*f,inside?4:9,70)};
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY]);moved=fingers.size>1?99:0;gap=0};
cv.onpointermove=e=>{const o=fingers.get(e.pointerId);if(!o){if(e.pointerType==='mouse'&&!inside&&!trip&&(view==='front'||view==='homes')){const h=find(e.clientX,e.clientY);hover=h;cv.style.cursor=h?'pointer':''}return}const x=e.clientX-o[0],y=e.clientY-o[1];fingers.set(e.pointerId,[e.clientX,e.clientY]);moved+=Math.abs(x)+Math.abs(y);if(moved<5)return;free();
 if(fingers.size>1){const[a,b]=[...fingers.values()],g=Math.hypot(a[0]-b[0],a[1]-b[1]);if(gap)zoom(gap/g);gap=g}else turn(x,y)};
cv.onpointerup=cv.onpointercancel=e=>{const tap=e.type==='pointerup'&&moved<5&&fingers.size===1;fingers.delete(e.pointerId);gap=0;if(tap&&inside&&mode==='stand'&&!climb)tapWalk(e.clientX,e.clientY);else if(tap&&inside&&mode==='above'){const d=ray(e.clientX,e.clientY),k=(base(inside)+.3-eye[1])/d[1],X=eye[0]+d[0]*k,Z=eye[2]+d[2]*k,i=PLANS[planOf(pick,inside)].findIndex(r=>X>r[1]&&X<r[3]&&Z>r[2]&&Z<r[4]);if(i>=0)toRoom(i)}else if(tap&&!inside&&!trip&&(view==='front'||view==='homes')){const h=find(e.clientX,e.clientY);hover=null;if(h)enter(h)}};
cv.onpointerleave=()=>hover=null;
cv.addEventListener('wheel',e=>{e.preventDefault();free();zoom(Math.exp(lim(e.deltaY,-60,60)*.0022))},{passive:false});
const KEY={KeyW:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',KeyD:'r',ArrowLeft:'tl',ArrowRight:'tr'};
addEventListener('keydown',e=>{if(inside&&mode==='stand'&&!climb&&KEY[e.code]&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!document.querySelector('dialog[open]')){keys.add(KEY[e.code]);aimAt=null;e.preventDefault()}});addEventListener('keyup',e=>keys.delete(KEY[e.code]));addEventListener('blur',()=>keys.clear());
/* the round pad: push it the way you want to walk */
{const s=$('stick'),k=$('knob');let id=null;const set=e=>{const r=s.getBoundingClientRect(),R=r.width/2;let x=(e.clientX-r.left-R)/(R*.7),y=(e.clientY-r.top-R)/(R*.7);const m=Math.hypot(x,y);if(m>1){x/=m;y/=m}stick[0]=x;stick[1]=y;k.style.transform=`translate(${x*R*.55}px,${y*R*.55}px)`},end=()=>{id=null;stick[0]=stick[1]=0;k.style.transform=''};s.onpointerdown=e=>{id=e.pointerId;s.setPointerCapture(id);aimAt=null;set(e)};s.onpointermove=e=>{if(e.pointerId===id)set(e)};s.onpointerup=s.onpointercancel=s.onlostpointercapture=end}
$('stairs').onclick=takeStairs;
cv.onkeydown=e=>{if(inside&&mode==='stand')return;const m={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,18],ArrowDown:[0,-18]}[e.key];if(m){free();turn(...m)}else if(e.key==='+'||e.key==='=')zoom(.9);else if(e.key==='-')zoom(1.1);else return;e.preventDefault()};
addEventListener('keydown',e=>{if(roaming()&&!document.querySelector('dialog[open]')){const i=STOPS.indexOf(e.key.toUpperCase());if(e.key==='Escape')return endTrip();if(i>=0&&trip.ph==='cab')return toFloor(i)}if(e.key==='Escape'&&ride)rideIn(false);else if(e.key==='Escape'&&inside&&!$('gate').open)mode==='stand'?above():room>=0?toRoom(-1):go(view)});
function ray(x,y){aim();const u=x/cv.clientWidth*2-1,v=1-y/cv.clientHeight*2,f=PJ[5],as=f/PJ[0],t=norm(sub(target,eye)),X=norm(cross(t,[0,1,0])),Y=cross(X,t);return norm(t.map((q,i)=>q+X[i]*(u+PJ[8])*as/f+Y[i]*(v+PJ[9])/f))}
function find(x,y){const d=ray(x,y);let best=1e9,h=null;
 for(const m of rooms){const l=lifts[m.f];let n=-1e9,z=1e9;for(let i=0;i<3;i++){const o=i===1?l:0,a=(m.a[i]+o-eye[i])/d[i],b=(m.a[i+3]+o-eye[i])/d[i];n=Math.max(n,Math.min(a,b));z=Math.min(z,Math.max(a,b))}if(n<z&&z>0&&n<best){best=n;h=m.h}}return h}
const pickOf=(e,s,k)=>{const b=e.target.closest(s);return b&&!b.disabled?b.dataset[k]:null};
$('views').innerHTML=Object.entries(VIEWS).map(([k,v])=>`<button data-v="${k}">${v[0]}</button>`).join('');$('lights').innerHTML=Object.entries(LIGHT).map(([k,v])=>`<button data-v="${k}">${v}</button>`).join('');
$('views').onclick=e=>{const v=pickOf(e,'button','v');if(v)go(v)};$('lights').onclick=e=>{const v=pickOf(e,'button','v');if(v){light=v;stale=true;ui()}};
$('tour').onclick=()=>trip?endTrip():startTrip();$('tx').onclick=endTrip;$('ml').onclick=toLift;
$('fold').onclick=()=>{const f=document.documentElement.classList.toggle('folded');$('fold').setAttribute('aria-expanded',!f);$('fold').setAttribute('aria-label',f?'Show the options':'Hide the options')};
$('leave').onclick=$('mx').onclick=()=>go(view);$('tuck').onclick=()=>{small=true;ui();$('mo').focus({preventScroll:true})};$('mo').onclick=()=>{small=false;ui()};
const hop=d=>{const n=PLANS[planOf(pick,inside)].length;toRoom(((room<0&&d<0?0:room)+d+n)%n)};$('mp').onclick=()=>hop(-1);$('mf').onclick=()=>hop(1);
/* swipe the panel away: to the right on a computer, down on a phone */
{let s=null;$('home').addEventListener('pointerdown',e=>s=[e.clientX,e.clientY]);addEventListener('pointerup',e=>{if(s&&!small&&inside){const x=e.clientX-s[0],y=e.clientY-s[1];if(innerWidth>640?x>70&&x>Math.abs(y)*1.5:y>50&&y>Math.abs(x)*1.5){small=true;ui()}}s=null})}
$('ride').onclick=()=>rideIn(!ride);$('stops').innerHTML=STOPS.map((n,i)=>`<button data-i="${i}" aria-label="Send the lift to ${i===0?'the ground floor':i===5?'the terrace':'floor '+n}">${n}</button>`).reverse().join('');$('stops').onclick=e=>{const v=pickOf(e,'button','i');if(v!=null){call(+v);dial()}};
$('modes').onclick=e=>{const v=pickOf(e,'button','v');if(v&&v!==mode)v==='stand'?stand():above()};$('floors').onclick=e=>{const v=pickOf(e,'button','v');if(v!=null){const m=mode;enter(pick,pick.fl[+v]);if(m==='stand')stand()}};
$('plan').onclick=e=>{const v=pickOf(e,'g','i');if(v!=null)toRoom(+v===room&&mode==='above'?-1:+v)};$('rooms').onclick=e=>{const v=pickOf(e,'button','i');if(v!=null)toRoom(+v)};
$('money').onclick=()=>{if(OWNER_URL){if(top===self)location.href=OWNER_URL;else open(OWNER_URL,'_blank','noopener')}else $('gate').showModal()};$('visit').onclick=()=>$('place').showModal();$('about').onclick=()=>$('note').showModal();$('replay').onclick=startIntro;for(const d of document.querySelectorAll('dialog'))d.onclick=e=>{if(e.target===d)d.close()};addEventListener('pointerdown',()=>$('hint').classList.add('seen'),{once:true});
for(const n of['pointerdown','pointermove','keydown'])addEventListener(n,()=>touched=performance.now(),{passive:true});
/* a phone may take the 3D memory back while the page sleeps: start again by itself */
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();if(document.hidden)document.addEventListener('visibilitychange',()=>location.reload(),{once:true});else $('fail').hidden=false});cv.addEventListener('webglcontextrestored',()=>location.reload());
gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);paintSign();document.fonts?.load('118px Sign').then(paintSign,()=>{});
startIntro();start();$('load').classList.add('gone');setTimeout(()=>$('load').remove(),700);
window.building={trip:{start:startTrip,toFloor,visit:id=>visit(HOMES.find(h=>h.id===id)),toLift,end:endTrip,get now(){return trip},get inside(){return inside},pick:()=>pick?.id},tick(s){for(let i=0;i<s*30;i++){clock+=1/30;live(1/30)}move(clock);},shot(){for(let i=0;i<12;i++)lifts[i]=wantLift(i);for(let i=0;i<60;i++)move(clock);stale=true;draw();gl.finish()},rise(t){startIntro();rise(t);draw();gl.finish()},walk:{route,blocked,runWalk,walkTo,maps,keys,takeStairs,get trail(){return trail},get climb(){return climb},get inside(){return inside},get room(){return room},spotOf,placeOf},PLANS,lift,call,rideIn,runLift,tuck:v=>{small=v;ui()},tris:TRIS,settle(s){if(intro>=0)go('front');lamps(9);lamps(9);if(s!=null)clock=s;for(let i=0;i<150;i++)glide(.2);delete goal.a;for(let i=0;i<12;i++)lifts[i]=wantLift(i);for(let i=0;i<90;i++)move(clock);level();dial();stale=true;draw();gl.finish()},enter:(id,f)=>{const h=HOMES.find(h=>h.id===id);enter(h,h.fl[f||0])},room:toRoom,stand,above,go,light:v=>{light=v;ui()},cam,look3,rooms:k=>PLANS[k].length,
 bench(){const t=performance.now();draw();gl.finish();return performance.now()-t}};
}},40)}
