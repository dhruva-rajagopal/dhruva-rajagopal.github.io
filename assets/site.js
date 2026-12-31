// The welcome page: liquid glass behind it, and a turntable with one glass object per project.
// Without WebGL or without this file, the projects show as plain cards and the films are normal links.
const GLASS=`#version 300 es
precision highp float;uniform vec2 R,M;uniform float T,Y;out vec4 o;
vec3 bg(vec2 p){p.y+=Y*.25;vec2 q=p+.55*vec2(sin(p.y*1.7+T*.21),cos(p.x*1.5-T*.17));q+=.35*vec2(sin(q.y*2.6-T*.23),cos(q.x*2.9+T*.19));float a=.5+.5*sin(q.x*1.35+q.y*.7),b=.5+.5*sin(q.y*1.8-q.x*.9+1.4),c=.5+.5*sin((q.x-q.y)*1.2+3.);
vec3 k=mix(vec3(.26,.04,.19),vec3(.72,.1,.29),a);k=mix(k,vec3(.93,.33,.16),b*b*.78);k=mix(k,vec3(.42,.07,.38),c*c*.6);return k+vec3(.98,.6,.2)*pow(max(b*a,0.),4.)*.45;}
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float map(vec3 p){float s=R.x>R.y*1.1?1.:.62,x=R.x>R.y*1.1?1.06:.1;p.y-=Y*2.;p.xy-=vec2(x,s<.9?-.62:.02);p/=s;float d=length(p-vec3(sin(T*.31)*.75,cos(T*.27)*.55,0.))-.46;d=sm(d,length(p-vec3(cos(T*.23)*.95,sin(T*.35)*.7,.15))-.36,.55);d=sm(d,length(p-vec3(-sin(T*.29)*.8,sin(T*.21+2.)*.8,-.1))-.4,.55);d=sm(d,length(p-vec3(cos(T*.19+3.)*1.1,-cos(T*.33)*.72,.1))-.25,.5);d=sm(d,length(p-vec3((vec2(max(M.x,R.x>R.y*1.1?.42:-9.),R.x>R.y*1.1?M.y:-.62)-vec2(x,s<.9?-.62:0.))/s,.25))-.2,.5);return d*s;}
void main(){vec2 u=(gl_FragCoord.xy*2.-R)/R.y;vec3 c=bg(u);vec3 ro=vec3(u,3.),p;float t=0.,d=1.;bool h=false;if(Y<1.25)for(int i=0;i<44;i++){p=ro-vec3(0,0,t);d=map(p);if(d<.002){h=true;break;}t+=d;if(t>5.)break;}
if(h){vec2 e=vec2(.004,0);vec3 n=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));float f=pow(1.-n.z,2.6);vec2 w=n.xy*(.55+.5*f);vec3 g=vec3(bg(u-w*.94).r,bg(u-w).g,bg(u-w*1.07).b);
float s=pow(max(dot(n,normalize(vec3(-.45,.72,.55))),0.),38.),s2=smoothstep(.55,.62,dot(n,normalize(vec3(.75,-.45,.35))))*.18;c=g*1.18+vec3(1.,.95,.92)*(f*.62+s*.95+s2)+.03;}
o=vec4(pow(c,vec3(.95)),1);}`;
const GALLERY=`#version 300 es
precision highp float;uniform vec2 R,Q,V;uniform float T,A,Y;out vec4 o;vec4 K;
vec3 bg(vec2 p){p.y+=Y*.25;vec2 q=p+.55*vec2(sin(p.y*1.7+T*.21),cos(p.x*1.5-T*.17));q+=.35*vec2(sin(q.y*2.6-T*.23),cos(q.x*2.9+T*.19));float a=.5+.5*sin(q.x*1.35+q.y*.7),b=.5+.5*sin(q.y*1.8-q.x*.9+1.4),c=.5+.5*sin((q.x-q.y)*1.2+3.);
vec3 k=mix(vec3(.26,.04,.19),vec3(.72,.1,.29),a);k=mix(k,vec3(.93,.33,.16),b*b*.78);k=mix(k,vec3(.42,.07,.38),c*c*.6);return k+vec3(.98,.6,.2)*pow(max(b*a,0.),4.)*.45;}

float cy(vec3 p,float r,float h,float k){vec2 d=vec2(length(p.xz)-r+k,abs(p.y)-h+k);return min(max(d.x,d.y),0.)+length(max(d,0.))-k;}
float bx(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float to(vec3 p,float a,float b){return length(vec2(length(p.xy)-a,p.z))-b;}float ca(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.))-r;}
mat2 r2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void ad(inout float d,float n,vec4 k){if(n<d){d=n;K=k;}}
const vec4 W=vec4(1.,.93,.9,0.),P=vec4(1.,.36,.42,0.),O=vec4(1.,.6,.2,0.),Y0=vec4(1.,.72,.26,1.),V0=vec4(.86,.42,.86,0.),G=vec4(1.,.8,.42,0.),B=vec4(.2,.03,.13,2.);
float obj(int i,vec3 p){float d=9.;p.xz*=r2(sin(T*.6+float(i))*.28);
if(i==0){ad(d,cy(p.xzy,.62,.13,.06),W);ad(d,to(p,.62,.12),P);ad(d,ca(p,vec3(0,0,.17),vec3(-.3,-.27,.17),.035),B);vec3 q=p;float s=T*.5;ad(d,ca(p,vec3(0,0,.17),vec3(sin(s)*.43,cos(s)*.43,.17),.028),B);ad(d,length(p-vec3(0,0,.17))-.07,O);ad(d,length(vec3(abs(p.x)-.46,p.y-.66,p.z))-.18,Y0);ad(d,ca(vec3(abs(p.x),p.yz),vec3(.36,-.52,0),vec3(.5,-.78,0),.075),P);}
if(i==1){for(int j=0;j<4;j++){float f=float(j),w=.52-.1*mod(f*1.7,2.),x=mod(f,2.)*.26;ad(d,bx(p-vec3(-.12,-.6+f*.37,0),vec3(w,.15,.3),.07),j%2==0?W:V0);if(j%2==1)ad(d,bx(p-vec3(.62,-.6+f*.37,0),vec3(.24,.15,.3),.07),O);}ad(d,bx(p-vec3(.37,-.05,0),vec3(.035,.88,.36),.02),B);}
if(i==2){ad(d,bx(p-vec3(0,-.25,0),vec3(.58,.48,.27),.15),Y0);vec3 q=p-vec3(0,.28,0);float s=q.y>0.?to(q,.36,.095):length(vec2(abs(q.x)-.36,q.z))-.095;s=max(s,-.2-q.y);ad(d,s,B);ad(d,cy((p-vec3(0,-.18,.27)).xzy,.12,.05,.02),B);ad(d,bx(p-vec3(0,-.36,.27),vec3(.045,.16,.05),.02),B);}
if(i==3){float h[4]=float[4](.3,.52,.42,.86);for(int j=0;j<4;j++){float f=float(j),g=h[j]*(.94+.06*sin(T*1.6+f));ad(d,bx(p-vec3(-.63+f*.42,-.78+g,0),vec3(.165,g,.2),.08),j==3?G:j==1?P:W);}}
if(i==4){float a=sin(T*.9)*.16;ad(d,cy(p-vec3(0,-.72,0),.42,.07,.05),V0);ad(d,cy(p-vec3(0,-.02,0),.06,.72,.03),V0);vec3 q=p-vec3(0,.62,0);ad(d,length(q)-.14,Y0);vec2 e=vec2(cos(a),sin(a))*.72;ad(d,ca(q,vec3(-e,0),vec3(e,0),.055),V0);for(int j=0;j<2;j++){float s=j==0?-1.:1.;vec3 c=vec3(e*s,0);ad(d,ca(q,c,c+vec3(-.2,-.55,0),.014),B);ad(d,ca(q,c,c+vec3(.2,-.55,0),.014),B);vec3 z=q-c-vec3(0,-.55,0);float m=max(length(z*vec3(1.,1.5,1.))-.3,z.y);ad(d,m*.7,O);ad(d,cy(z-vec3(0,.075,0),.17,.075,.03),j==0?P:G);if(j==0)ad(d,cy(z-vec3(0,.225,0),.17,.075,.03),W);}}
if(i==5){vec3 q=p-vec3(0,-.06,0);ad(d,bx(q-vec3(-.12,0,0),vec3(.42,.78,.34),.05),W);ad(d,bx(q-vec3(.42,-.1,0),vec3(.15,.68,.36),.04),P);ad(d,bx(q-vec3(-.12,.82,0),vec3(.47,.05,.39),.03),G);for(int j=0;j<4;j++){float y=-.42+float(j)*.33;ad(d,bx(vec3(abs(q.x+.12)-.18,q.y-y,q.z-.34),vec3(.1,.095,.03),.02),j==2?Y0:B);if(j>0)ad(d,bx(q-vec3(-.12,y-.15,.4),vec3(.4,.025,.1),.015),O);}ad(d,bx(q-vec3(.42,-.6,.36),vec3(.08,.16,.03),.02),B);}
return d;}
vec3 pos(int i,out float a){a=A+float(i)*1.047198;return vec3(sin(a)*2.55,0.,cos(a)*2.55-2.55);}
float map(vec3 p){float d=9.;K=B;{vec3 q=p+vec3(0,1.2,2.55);ad(d,length(vec2(length(q.xz)-2.55,q.y))-.028,Y0);}for(int i=0;i<6;i++){float a;vec3 q=p-pos(i,a);float z=1.+.22*smoothstep(.6,.0,abs(1.-cos(a)));float b=length(q)-1.75;if(b>.5){if(b<d)d=b;continue;}ad(d,cy(q-vec3(0,-1.17,0),.86,.17,.09),vec4(1.,.9,.88,3.));float w=smoothstep(.5,0.,1.-cos(a));q.y-=w*(.1+.05*sin(T*1.7));vec4 k=K;float v=obj(i,q);if(v<d)d=v;else K=k;}return d;}
void main(){vec2 u=(gl_FragCoord.xy*2.-R)/(R.x<R.y?R.x*1.5:min(R.x*1.05,R.y*1.3));u.y-=.05;vec3 ro=vec3(0,1.15,6.1),f=normalize(vec3(0,-.3,-.6)-ro),x=normalize(cross(f,vec3(0,1,0))),y=cross(x,f),rd=normalize(f*2.45+u.x*x+u.y*y);float t=2.5,d;vec3 p;bool h=false;for(int i=0;i<90;i++){p=ro+rd*t;d=map(p);if(d<.0016*t){h=true;break;}t+=d*.92;if(t>16.)break;}
if(!h){o=vec4(0);return;}map(p);vec4 k=K;vec2 e=vec2(.0025,0);vec3 n=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));
vec3 l=normalize(vec3(-.5,.95,.65)),r=reflect(rd,n),c;float s=1.,q=.05;for(int i=0;i<14;i++){float g=map(p+n*.012+l*q);s=min(s,8.*g/q);q+=clamp(g,.05,.35);if(s<.02||q>3.)break;}s=clamp(s,0.,1.)*.6+.4;
float fr=pow(1.-max(dot(n,-rd),0.),2.6),df=max(dot(n,l),0.),sp=pow(max(dot(r,l),0.),60.),bar=smoothstep(.62,.7,r.x*.7+r.y*.45)*smoothstep(-.5,.1,r.y),bk=smoothstep(.75,.85,-r.x*.9+r.z*.25);
vec2 w=(gl_FragCoord.xy+Q)*2.-V;w/=V.y;vec2 m=vec2(dot(n,x),dot(n,y));vec3 b=vec3(bg(w-m*.6).r,bg(w-m*.66).g,bg(w-m*.74).b);
float a=1.;if(k.a<.5){c=mix(b*1.25+.05,b*k.rgb*1.5,.5)+k.rgb*(.2+.3*df*s);c+=k.rgb*pow(1.-abs(dot(n,l)),2.)*.13;c+=vec3(1.,.95,.92)*(fr*.62+sp*.95+bar*.3+bk*.16);}
else if(k.a<1.5){c=k.rgb*(.25+.6*df*s)+mix(vec3(.5,.2,.08),vec3(1.,.9,.62),smoothstep(-.4,.8,r.y))*.42+vec3(1.,.95,.8)*(sp+bar*.55+fr*.4);}
else if(k.a<2.5){c=k.rgb*(.5+.6*df)+vec3(1.,.8,.8)*(sp*.7+fr*.35+bar*.18);}
else{c=b*1.35+.1+vec3(1.,.93,.9)*(.13*df*s+fr*.6+sp*.8+bar*.2);c*=mix(.62,1.,s);a=.9;}
float z=smoothstep(6.6,12.5,t);c=mix(c,b,z*.5);a*=1.-z*.3;o=vec4(pow(min(c,vec3(1.)),vec3(.95)),a);}`;
const $=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,CARDS=[...$('plain').children];
for(const[i,c]of CARDS.entries()){const b=document.createElement('button');b.type='button';b.dataset.i=i;b.textContent=c.querySelector('h3').textContent;$('tb').append(b)}
if(!calm&&matchMedia('(hover:hover)').matches)document.querySelectorAll('.gc>*,.cd').forEach(e=>{e.onpointermove=v=>{const r=e.getBoundingClientRect(),x=(v.clientX-r.left)/r.width-.5,y=(v.clientY-r.top)/r.height-.5;e.style.transform=`perspective(1100px) rotateY(${x*6}deg) rotateX(${-y*7}deg)`};e.onpointerleave=()=>e.style.transform=''});
/* shaders */
function gpu(c,f,names){const g=c.getContext('webgl2',{antialias:false,premultipliedAlpha:false,powerPreference:'high-performance'});if(!g)return null;const mk=(t,s)=>{const h=g.createShader(t);g.shaderSource(h,s);g.compileShader(h);if(!g.getShaderParameter(h,g.COMPILE_STATUS))console.error(g.getShaderInfoLog(h));return h},p=g.createProgram();g.attachShader(p,mk(g.VERTEX_SHADER,'#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0,1);}'));g.attachShader(p,mk(g.FRAGMENT_SHADER,f));g.bindAttribLocation(p,0,'p');g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))return null;g.useProgram(p);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);const u={};names.forEach(n=>u[n]=g.getUniformLocation(p,n));let q=Math.min(devicePixelRatio||1,1.4),slow=0;return{u,g,frame(dt){const w=Math.round(c.clientWidth*q),h=Math.round(c.clientHeight*q);if(c.width!=w||c.height!=h){c.width=w;c.height=h}g.viewport(0,0,w,h);g.uniform2f(u.R,w,h);if(dt>.032&&dt<.5){if(++slow>12&&q>.5){q=Math.max(.5,q*.82);slow=0}}else slow=Math.max(0,slow-1)},draw(){g.drawArrays(g.TRIANGLES,0,3)}}}
let G1,G2,mx=0,my=0,tx=.4,ty=.2,ang=0,goal=0,cur=-1,raf=0,last=0,drag=null,seen=0;const N=CARDS.length,Z=Math.PI*2/N;
function pick(i,anim=1){if(i==cur)return;cur=i;const c=$('tcard');c.replaceChildren(...[...CARDS[i].children].map(e=>e.cloneNode(true)));if(anim&&!calm)[...c.children].forEach((e,k)=>e.animate([{opacity:0,transform:'translateY(16px)',filter:'blur(9px)'},{opacity:1,transform:'none',filter:'blur(0)'}],{duration:480,delay:k*60,easing:'cubic-bezier(.16,1,.3,1)',fill:'backwards'}));tab()}
function tab(){document.querySelectorAll('[data-i]').forEach(b=>{const on=b.dataset.i==cur;b.setAttribute('aria-pressed',on);if(on){$('tp').style.left=b.offsetLeft+'px';$('tp').style.width=b.offsetWidth+'px';const s=$('tb');s.scrollTo({left:b.offsetLeft-(s.clientWidth-b.offsetWidth)/2,behavior:calm?'auto':'smooth'})}})}
const turn=d=>{goal-=d*Z;pick(((cur+d)%N+N)%N);wake()},to=i=>{let d=((i-cur)%N+N)%N;if(d>N/2)d-=N;if(d)turn(d)};
$('pv').onclick=()=>turn(-1);$('nx').onclick=()=>turn(1);document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>to(+b.dataset.i));
{const c=$('ct');c.addEventListener('pointerdown',e=>{c.setPointerCapture(e.pointerId);drag={x:e.clientX,a:goal,m:0};wake()});c.addEventListener('pointermove',e=>{if(!drag)return;drag.m=e.clientX-drag.x;goal=drag.a+drag.m/330});const end=e=>{if(!drag)return;const tap=e.type=='pointerup'&&Math.abs(drag.m)<6,r=c.getBoundingClientRect(),f=(e.clientX-r.left-r.width/2)/r.height;drag=null;if(tap){goal=Math.round(goal/Z)*Z;if(Math.abs(f)>.2)turn(f>0?1:-1);return}const k=Math.round(goal/Z);goal=k*Z;pick(((-k)%N+N)%N)};c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);c.onkeydown=e=>{if(e.key=='ArrowRight'||e.key=='ArrowLeft'){e.preventDefault();turn(e.key=='ArrowRight'?1:-1)}};new IntersectionObserver(e=>{seen=e[0].isIntersecting;wake()}).observe(c)}
addEventListener('pointermove',e=>{tx=(e.clientX*2-innerWidth)/innerHeight;ty=-(e.clientY*2-innerHeight)/innerHeight});
function frame(t){raf=0;const dt=(t-last)/1000,T=calm?8:t/1000;last=t;if(!G1&&!G2)return;if(G1){mx+=(tx-mx)*.06;my+=(ty-my)*.06;G1.frame(dt);const{g,u}=G1;g.uniform1f(u.T,T);g.uniform2f(u.M,mx,my);g.uniform1f(u.Y,scrollY/innerHeight);G1.draw()}
if(G2&&seen){ang+=(goal-ang)*Math.min(1,calm?1:dt*5||.1);G2.frame(dt);const{g,u}=G2,c=$('ct'),r=c.getBoundingClientRect(),q=c.width/r.width;g.uniform1f(u.T,T);g.uniform1f(u.A,ang);g.uniform1f(u.Y,scrollY/innerHeight);g.uniform2f(u.V,innerWidth*q,innerHeight*q);g.uniform2f(u.Q,r.left*q,(innerHeight-r.bottom)*q);G2.draw()}
if(!document.hidden&&!calm)raf=requestAnimationFrame(frame)}
const wake=()=>{if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}};document.addEventListener('visibilitychange',wake);if(calm)addEventListener('scroll',wake);
if(G2=gpu($('ct'),GALLERY,['R','T','A','Y','Q','V'])){$('plain').hidden=true;$('gallery').hidden=false;pick(0,0)}G1=gpu($('cg'),GLASS,['R','T','M','Y']);document.fonts?.ready.then(tab);addEventListener('resize',()=>{tab();wake()});wake();
/* films play on this page */
const box=$('film'),video=$('film-video');
document.addEventListener('click',e=>{const a=e.target.closest('[data-film]');if(!a||e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();$('film-title').textContent=a.dataset.film;video.src=a.href;box.showModal();video.play().catch(()=>{})});
$('film-close').addEventListener('click',()=>box.close());box.addEventListener('close',()=>{video.pause();video.removeAttribute('src');video.load()});

// Count the visit, without cookies. Only on the real site, not on a copy.
if (location.hostname === 'dhruva-rajagopal.github.io' && !navigator.webdriver) {
  const query = new URLSearchParams({ p: '/', rnd: Math.random().toString(36).slice(2) });
  try { const from = new URL(document.referrer); if (from.hostname !== location.hostname) query.set('r', from.origin); } catch { /* the visitor typed the address */ }
  new Image().src = `https://dhruvarajagopal.goatcounter.com/count?${query}`;
}
