// The film, the overview, the projects and the timeline of the video CV.
// Everything is drawn on one canvas. The times in `film` follow story.mp3.
const $=s=>document.querySelector(s), N=140, TAU=Math.PI*2;
const still=matchMedia('(prefers-reduced-motion: reduce)');
const cl=(x,a=0,b=1)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t, ease=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2, sm=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)};
let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;

// ---- content
const jobs=[
 {y:'2010',d:'2010 to 2013',t:'Senior Engineer',c:'Cambridge Technology',at:'B',n:0,x:'I was one Engineer in a 60-person operations centre, and I solved the most urgent incidents.'},
 {y:'2013',d:'2013 to 2014',t:'Senior System Analyst',c:'ArisGlobal',at:'B',n:0,x:'I kept a platform of 32 products for the pharmaceutical industry running day and night.'},
 {y:'2014',d:'2014',t:'Senior WebLogic Administrator',c:'StrApp',at:'L',n:0,x:'I worked on site with the customer in Los Angeles and looked after the public websites of a global carmaker.'},
 {y:'2014',d:'2014 to 2016',t:'Consultant',c:'Bristlecone',at:'B',n:0,x:'I supported and upgraded learning software for customers in Europe, Asia, Australia and the US.'},
 {y:'2016',d:'2016 to 2021',t:'Integrated Service Manager',c:'IBM and Kyndryl',at:'B',n:25,x:'I led my first big team here. I ran a printing platform with more than 8,000 printers in warehouses around the world, and we cut escalations by 60%.'},
 {y:'2021',d:'2021 to 2022',t:'Senior Project Manager',c:'InnoWave',at:'B',n:22,x:'I took over a struggling telecom project. Customer satisfaction rose from almost nothing to 90%.'},
 {y:'2022',d:'2022 to 2025',t:'Service Delivery Manager',c:'Tata Consultancy Services',at:'B',n:50,x:'I managed services for six European clients at the same time, and we met 97.96% of our service targets.'},
 {y:'2025',d:'2025 to Present',t:'Global Service Delivery Manager',c:'Tata Consultancy Services',at:'S',n:140,x:'I lead 140 people in 20 teams from the Brazil office of a global consumer goods company.'}];
const S='https://dhruva-rajagopal.github.io/';
// g: small label, me: personal project, soon: planned
const projs=[
 {t:'AI Dispatch Desk',g:'Private Code',x:'Two AI agents answer and sort support requests day and night. No test request went to the wrong team.',u:S+'ai-dispatch-desk/demo/'},
 {t:'Certificate Agent',g:'Private Code',x:'It renews website security certificates before they expire, and a person approves each step. It caught all 13 planted faults.',u:S+'cert-lifecycle-agent/demo/'},
 {t:'Scope Ledger',g:'Private Code',x:'It records work done beyond the contract, with proof of who asked for it. It chose the right label and clause in 58 of 60 cases.',u:S+'scope-ledger/'},
 {t:'Year in Proof',g:'Public Code',x:'It helps people write fair appraisals based on evidence. It passed 437 of 441 checks.',u:S+'appraisal-prep-kit/'},
 {t:'Finance Planner',g:'Personal',me:1,x:'It shows what a family earns, what it spends and what is left. I use it at home, and the demo uses made-up numbers.',u:S+'finance-planner/'},
 {t:'Apartment Dashboard',g:'Personal',me:1,x:'This is a 3D walk through my seven-home building. Owners can sign in to see the accounts. The accounts are private, and the building’s design belongs to its builder.',u:S+'hightech-sugandha/',l:'Open the 3D Walk'},
 {t:'KPI and SLA Dashboard',g:'Coming in 2027',soon:1,x:'It will show how well an IT service contract is performing, with a view for each management level. The code will be private, but the demo will be open to everyone.'},
 {t:'Postmortem Writer',g:'Coming in 2027',soon:1,x:'It will turn the timeline of an incident into a fair report and point out any missing proof.'}];
const road=u=>[-3.75+6.55*u,-2.35+3.1*u**1.5+Math.sin(u*9)*.16*(1-u),0];let jk=7;
const hop=[0,2.6],PN=projs.length,spot=k=>{const a=Math.PI/2-k/PN*TAU;return[Math.cos(a)*3.1,Math.sin(a)*2.6]};

// ---- world map dots
const land=["15 20 40 15 85 13 100 20 120 30 115 40 100 53 99 60 83 59 85 68 97 76 88 71 75 65 65 54 56 43 50 30 30 25","125 8 160 3 158 15 137 25","102 77 120 77 130 85 145 92 140 107 125 119 115 130 110 139 106 130 109 105 99 90","171 48 171 42 180 36 188 28 185 23 205 14 240 16 280 9 320 13 358 17 340 25 320 33 310 43 301 55 288 65 285 75 278 69 270 63 260 71 257 77 252 65 237 59 230 71 223 71 215 53 207 48 195 45 180 45","163 70 174 50 190 48 212 54 223 74 231 74 220 90 220 101 212 113 198 119 192 102 189 81 172 80","294 107 311 97 322 96 333 112 326 123 310 117 295 119","174 35 181 34 178 26 174 28","311 52 321 45 324 38 318 42","276 80 290 86 302 82 302 92 286 91"].map(s=>{const a=s.split(' ').map(Number),p=[];for(let i=0;i<a.length;i+=2)p.push([a[i],a[i+1]]);return p});
const inside=(x,y,p)=>{let r=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)r=!r}return r};
const geo=(u,v)=>[(u-178)/30,(70-v)/30,0];
const dustMap=[];for(let v=4;v<140;v+=2.9)for(let u=10+(Math.round(v/2.9)%2)*1.45;u<360;u+=2.9)if(land.some(p=>inside(u,v,p)))dustMap.push(geo(u,v));
const city={B:geo(257.6,72),L:geo(61.8,51),S:geo(134,108)}, cityName={B:'Bengaluru',L:'Los Angeles',S:'Brazil'};
const D=dustMap.length, haze=Array.from({length:D},()=>{const a=rnd()*TAU,r=3+rnd()*9;return[Math.cos(a)*r,(rnd()-.5)*9,Math.sin(a)*r]});

// ---- words made of light
function word(txt,w){
 const k=document.createElement('canvas');k.width=900;k.height=240;const g=k.getContext('2d',{willReadFrequently:true});
 g.font='800 200px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';const m=g.measureText(txt).width;g.translate(450,125);g.scale(Math.min(1,860/m),Math.min(1,860/m));g.fillText(txt,0,0);
 const d=g.getImageData(0,0,900,240).data,px=[];let lo=900,hi=0;for(let y=0;y<240;y+=3)for(let x=0;x<900;x+=3)if(d[(y*900+x)*4+3]>128){px.push([x,y]);lo=Math.min(lo,x);hi=Math.max(hi,x)}
 const q=w/(hi-lo),to=p=>[(p[0]-(lo+hi)/2)*q,(120-p[1])*q,0],big=[];
 for(let i=0;i<N;i++){let best,bd=-1;for(let c=0;c<14;c++){const p=px[rnd()*px.length|0];let m=1e9;for(const o of big)m=Math.min(m,(o[0]-p[0])**2+(o[1]-p[1])**2);if(m>bd){bd=m;best=p}}big.push(best)}
 return{big:big.map(to).sort((a,b)=>a[0]-b[0]),dust:Array.from({length:D},()=>to(px[rnd()*px.length|0]))};
}
const wName=word('DHRUVA',9.4), wCode=word('</>',6);

// ---- shapes: light i at scene time t gives [x,y,z,size,red 0..1,dim 0..1]; i=-1 is you
const gold=Math.PI*(3-Math.sqrt(5));
const swarm=(p,i,n)=>{if(i<0)return[p[0],p[1],-.1,2.1,0,0];if(i>=n)return[p[0],p[1],0,0,0,0];const r=.3+.115*Math.sqrt(i),a=i*gold+T*.12;return[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r,-.25-.5*Math.exp(-r),.62,0,0]};
const fib=(j,n)=>{const y=1-2*(j+.5)/n,r=Math.sqrt(1-y*y),a=j*gold;return[Math.cos(a)*r,y,Math.sin(a)*r]};
const centers=Array.from({length:20},(_,j)=>fib(j,20));
const teams=i=>{if(i<0)return[0,0,0,2.6,0,0];const c=centers[i/7|0],k=i%7,R=2.75;let u=[c[2],0,-c[0]],l=Math.hypot(...u)||1;u=u.map(v=>v/l);const w=[c[1]*u[2]-c[2]*u[1],c[2]*u[0]-c[0]*u[2],c[0]*u[1]-c[1]*u[0]],a=k*TAU/6+T*.5,r=k?.4:0;return[0,1,2].map(q=>c[q]*R+(u[q]*Math.cos(a)+w[q]*Math.sin(a))*r).concat(k?.72:1,0,0)};
const gx=i=>(i%14-6.5)*.68, gz=i=>((i/14|0)-4.5)*.68, bad=[gx(10),gz(38)];
const grid=(i,heat,wob)=>{const x=gx(i),z=gz(i),d=Math.hypot(x-bad[0],z-bad[1]),h=heat(d);return[x+h*wob*Math.sin(T*31+i*7)*.05,Math.sin(x*.9+T*1.3)*.13+Math.cos(z*1.1+T)*.13+h*wob*(.35+Math.sin(T*9+i)*.25),z,.85+h*.35,h,0]};
const shape={
 one:()=>({e:[5,3],p:.0,f:i=>i<0?[0,0,0,3+Math.sin(T*2)*.3,0,0]:[0,0,0,0,0,0]}),
 trip:t=>{const L=[['B',0],['L',0],['B',25],['B',50],['S',140]],Q5=[1.7,3.1,4.6,5.4,8.6],a=t<Q5[1]?0:t<Q5[2]?1:t<Q5[3]?2:3,k=a+cl((t-Q5[a])/(Q5[a+1]-Q5[a])),f=ease(cl((k-a-.35)/.65)),A=L[a],B=L[Math.min(4,a+1)],u=city[A[0]],v=city[B[0]],far=u!==v,p=[mix(u[0],v[0],f),mix(u[1],v[1],f)+(far?Math.sin(f*Math.PI)*1.1:0)],n=Math.round(mix(A[1],B[1],f));return{e:[6,2.9],p:-.28,map:1,at:f>.5?B[0]:A[0],moving:far&&f>.02&&f<.98,f:i=>swarm(p,i,n)}},
 teams:()=>({e:[3.5,3.4],p:.25,yaw:T*.22,links:1,f:teams}),
 alarm:t=>({e:[6,2.9],p:.62,yaw:-.35+t*.03,net:1,mood:sm(8.6,10.6,t),f:i=>i<0?[-5.2,1.6,-1,2,0,0]:grid(i,d=>sm(0,1.2,(t-8.6)*3.4-d),1)}),
 calm:t=>({e:[6,2.9],p:.62,yaw:-.14+t*.03,net:1,mood:1-sm(1.6,4.4,t),pulse:(t-1.5)*2.4,f:i=>{if(i<0){const k=ease(cl(t/1.5));return[mix(-5.2,bad[0],k),mix(1.6,.55,k),mix(-1,bad[1],k),2.6,0,0]}return grid(i,d=>1-sm(0,1.2,(t-1.5)*2.4-d),1)}}),
 ring:t=>({e:[3.5,3.3],p:0,num:t>=12.1?'13 of 13':t<3.5?'':(97.96*ease(cl((t-3.5)/2.2))).toFixed(2)+'%',sub:t<3.5?'':t>=12.1?'Planted Faults Caught':'Service Targets Met',eng:t>=12.1,f:i=>{if(i<0)return[0,-1.55,0,1.2,0,0];const a=Math.PI/2-(i+.5)/N*TAU,on=t>=12.1||i<137&&i/137<=ease(cl((t-3.30)/2.4))+.01,r=2.75+(i%2)*.22;return[Math.cos(a)*r,Math.sin(a)*r,0,on?.95:.6,0,on?0:.75,sm(12.00,12.50,t-i/N*.9)]}}),
 bars:()=>({e:[4.4,3],p:0,bars:1,f:i=>{if(i<0)return[2.1,.95,0,2,0,0];if(i<100)return[-3.7+(i%10)*.36,-1.6+(i/10|0)*.36,0,.78,0,.62];const j=i-100;return[.5+(j%10)*.36,-1.6+(j/10|0)*.36,0,1.05,0,0,1]}}),
 code:()=>({e:[4.2,2.6],p:0,yaw:Math.sin(T*.5)*.22,word:wCode,f:i=>i<0?[0,-1.7,0,1.7,0,0]:[...wCode.big[i],.62,0,0,1]}),
 name:()=>({e:[5.4,2.6],p:0,yaw:Math.sin(T*.4)*.14,word:wName,f:i=>i<0?[0,-1.5,0,2.3+Math.sin(T*2)*.25,0,0]:[...wName.big[i],.62,0,0]}),
 over:()=>({e:[4.1,3.45],p:0,face:[1.78,1.16],facts:1,f:i=>{if(i<0)return[0,1.78,0,0,0,0];const a=i/N*TAU+T*.1,r=1.34+(i%3)*.13+Math.sin(T*1.5+i)*.03;return[Math.cos(a)*r,1.78+Math.sin(a)*r,0,.5,0,0,i%3===2?1:0]}}),
 face:()=>({e:[3.6,3.35],p:0,face:[0,2.28],f:i=>{if(i<0)return[0,0,0,0,0,0];const a=i/N*TAU+T*.1,r=2.55+(i%3)*.2+Math.sin(T*1.5+i)*.04;return[Math.cos(a)*r,Math.sin(a)*r,0,.72,0,0,i%3===2?1:0]}}),
 groups:()=>({e:[4.3,3.7],p:0,tags:1,f:i=>{if(i<0){const q=spot(pj);hop[0]=mix(hop[0],q[0],.16);hop[1]=mix(hop[1],q[1],.16);return[...hop,0,2,0,0]};const k=Math.floor(i*PN/N),a0=Math.ceil(k*N/PN),n=Math.ceil((k+1)*N/PN)-a0,c=fib(i-a0,n),a=T*.35,on=k===pj,r=on?.78:.58,q=spot(k);return[q[0]+(c[0]*Math.cos(a)+c[2]*Math.sin(a))*r,q[1]+c[1]*r,(c[2]*Math.cos(a)-c[0]*Math.sin(a))*r,on?.9:.6,0,on?0:projs[k].soon?.85:.45,on?1:0]}}),
 proj:()=>({...shape.groups(),title:1}),
 jour:()=>{const n=jobs[jk].n,p=road(jk/7);return{e:[4.7,W>800?4:3.5],p:0,jour:1,f:i=>{if(i<n||i<0){const q=swarm(p,i,n);return i<0?q:(q[0]=p[0]+(q[0]-p[0])*.86,q[1]=p[1]+(q[1]-p[1])*.86,q)}const u=(i-n+.5)/(N-n),c=road(u);return[c[0],c[1]+Math.sin(T*2+u*14)*.03,0,.42,0,.25]}}},
 stop:()=>{const j=jobs[jb];return{e:[6,2.9],p:-.2,map:1,at:j.at,f:i=>swarm(city[j.at],i,j.n)}}};

// ---- film
// [scene, start second, [[second, words]]], timed to story.mp3
const film=[
 ["one", 0, [[0.3, "Sixteen years ago,"], [4.15, "I started as one Engineer."]]],
 ["trip", 7.9, [[8.1, "From Bengaluru"], [10.3, "to Los Angeles"], [12.05, "and Brazil,"], [15.95, "one light became many."]]],
 ["teams", 18.5, [[18.7, "Today, I lead 140 people"], [22.3, "in 20 teams."]]],
 ["alarm", 28, [[32.55, "When technology works,"], [34.65, "nobody notices."], [36.55, "When it fails,"], [38.15, "everybody calls."]]],
 ["calm", 39.9, [[40.15, "I find the problem"], [42.15, "and calm the room."], [43.95, "Then I fix it"], [45.8, "so that it stays fixed."]]],
 ["ring", 48.3, [[48.5, "For six European clients,"], [51.65, "we met 97.96% of our service targets."], [56.5, "I am still an Engineer, too."], [60.4, "My Certificate Agent caught all 13 planted faults."]]],
 ["bars", 67.4, [[67.6, "With AI,"], [69.15, "my team sorts support tickets in 60% less time."]]],
 ["code", 72.9, [[73.05, "I still build things myself."], [77.9, "This page is one of them."]]],
 ["over", 81.9, [[82.15, "I’m Dhruva Rajagopal."]]],
 ["proj", 87.9, [[88.05, "AI Dispatch Desk\nSorts support requests, day and night"], [89.45, "Certificate Agent\nRenews certificates before they expire"], [90.85, "Scope Ledger\nRecords work beyond the contract"], [92.25, "Year in Proof\nWrites fair appraisals from evidence"], [93.65, "Finance Planner\nShows where the family’s money goes"], [95.05, "Apartment Dashboard\nA 3D building with private accounts"], [96.45, "KPI and SLA Dashboard\nShows service performance. Coming in 2027"], [97.85, "Postmortem Writer\nTurns incidents into reports. Coming in 2027"]]],
 ["jour", 99.1, [[99.2, "Global Service Delivery Manager\nTata Consultancy Services"], [100.95, "Service Delivery Manager\nTata Consultancy Services"], [102.7, "Senior Project Manager\nInnoWave"], [104.45, "Integrated Service Manager\nIBM and Kyndryl"], [106.2, "Consultant\nBristlecone"], [107.95, "Senior WebLogic Administrator\nStrApp"], [109.7, "Senior System Analyst\nArisGlobal"], [111.45, "Senior Engineer\nCambridge Technology"]]],
 ["face", 113.1, [[113.4, "Let’s talk.\ndhruva-rajagopal.github.io"]]]];
const LEN=118.4;
let part='film',view='film',play=false,begun=false,sound=true,ft=0,T=0,pj=0,jb=7,cur='one',ct=0,since=9,drag=[0,0],want=[0,0];
const now=Array.from({length:N+1},()=>[0,0,0,0,0,0,0]),from=now.map(a=>[...a]),lag=now.map(()=>rnd()*.5);
let dust=haze.map(p=>[...p,.15]),dfrom=dust.map(p=>[...p]),cam={x:5,y:3,p:0,w:0,mood:0,cx:.5,cy:.45};
function go(s){cur=s;since=0;now.forEach((a,i)=>from[i]=[...a]);dust.forEach((a,i)=>dfrom[i]=[...a])}

// ---- drawing
const cv=$('#c'),g=cv.getContext('2d');let W,H,Q;
const size=()=>{Q=Math.min(devicePixelRatio||1,innerWidth<700?2:1.6);W=innerWidth;H=innerHeight;cv.width=W*Q;cv.height=H*Q};size();addEventListener('resize',size);
const glow=(a,b,c)=>{const k=document.createElement('canvas');k.width=k.height=96;const x=k.getContext('2d'),r=x.createRadialGradient(48,48,0,48,48,48);r.addColorStop(0,'#fff');r.addColorStop(.1,a);r.addColorStop(.24,b);r.addColorStop(.5,c);r.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=r;x.fillRect(0,0,96,96);return k};
const gRed=glow('#ffd0c0','rgba(255,52,40,.75)','rgba(255,20,30,.22)');
// 60% ground (top, middle, bottom), 30% lights and panels, 10% you and everything engineered
const pals=[
 {k:'E',n:'Black, sky blue and orange',g:['#02070a','#051722','#0b3b55'],p:'#0a2c40',l:'#35b6f5',s:'#c9e0ea',a:'#fc734d'}];
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),ra=(h,o)=>`rgba(${rgb(h)},${o})`,pale=(h,t)=>`rgb(${rgb(h).map(v=>mix(v,255,t)|0)})`;
let C,gGold,gYou,gEng,sky3;
function paint(i){C=pals[i];C.hi=pale(C.l,.3);gGold=glow(pale(C.l,.7),ra(C.l,.58),ra(C.l,.14));gYou=glow('#ffffff',ra(C.a,.9),ra(C.a,.28));gEng=glow(pale(C.a,.6),ra(C.a,.66),ra(C.a,.17));sky3=C.g.map(rgb);
 const b=document.body.style;b.setProperty('--gold',C.hi);b.setProperty('--hot',C.a);b.setProperty('--soft',C.s);b.setProperty('--pane',ra(C.p,.74));b.background=C.g[0];}
const face=new Image();face.src='dhruva.jpg';
const stars=Array.from({length:130},()=>[rnd(),rnd()*.8,rnd()*1.3+.3,rnd()*TAU]);
function text(s,x,y,px,w=700,c='#f1f8fc',al='center'){g.font=`${w} ${px}px "Red Hat Display",system-ui,sans-serif`;g.textAlign=al;g.fillStyle=c;g.fillText(s,x,y)}
let last=0;
function frame(ms){
 const dt=Math.min(.05,(ms-last)/1000||0);last=ms;T+=still.matches?0:dt;ct+=dt;since+=dt;
 if(view==='film'){
  if(play){ft+=dt;if(sound&&au.src&&!au.paused){const d=au.currentTime-ft;ft+=Math.abs(d)>.3?d:d*.12}
   if(ft>=LEN-.05){ft=LEN-.01;play=false;au.pause();ui()}}
  let i=0;while(i<film.length-1&&ft>=film[i+1][1])i++;
  const F=film[i],c=$('#cap');c.classList.toggle('j',F[0]==='jour'||F[0]==='proj'||F[0]==='face');const sec={over:'overview',proj:'projects',jour:'timeline'}[F[0]]||'film';if(sec!==part){part=sec;document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('now',b.dataset.v===sec&&sec!=='film'))};ct=ft-F[1];if(F[0]==='proj'){const k=cl((ct-.15)/1.4|0,0,PN-1);if(k!==pj&&cur==='proj')pj=k;else if(cur!=='proj')pj=0}if(F[0]==='jour'){const k=cl(7-((ct-.1)/1.75|0),0,7);if(k!==jk||cur!=='jour'){jk=k;go('jour')}}
  if(cur!==F[0])go(F[0]);
  let tx='';for(const w of F[2])if(ft>=w[0])tx=w[1];if(!begun)tx='';if(c.textContent!==tx)c.textContent=tx;
  $('#talk').hidden=!(begun&&F[0]==='face');
  if(document.activeElement!==$('#seek')||play)$('#seek').value=ft/LEN*1000;
 }
 const s=shape[cur](ct),open=view!=='film',wide=W>800,low=H<500&&W>=600,k0=still.matches?1:1-Math.exp(-dt*3.2);
 const L=0,tgt={x:s.e[0],y:s.e[1],p:s.p||0,w:s.yaw||0,mood:s.mood||0,cx:open&&wide?(L+W-Math.min(440,W*.42)-24)/2/W:low?.71:.5,cy:low?.42:open?(wide?.46:.405):W>800?.36:.45};
 for(const q in tgt)cam[q]=mix(cam[q],tgt[q],q==='mood'?Math.min(1,dt*6):k0);
 drag=drag.map((v,i)=>mix(v,want[i],.06));
 const bw=open&&wide?W-L-Math.min(440,W*.42)-24:low?W*.56:W,bh=low?H*.76:open?(wide?H*.74:H*.26):H*(W>800?.56:.66),Z=Math.min(bw*.47/cam.x,bh*.5/cam.y),cx=cam.cx*W,cy=cam.cy*H;
 const yw=cam.w+drag[0],pt=cam.p+drag[1],ca=Math.cos(yw),sa=Math.sin(yw),cb=Math.cos(pt),sb=Math.sin(pt);
 const P=p=>{const x=p[0]*ca+p[2]*sa,z=-p[0]*sa+p[2]*ca,y=p[1]*cb+z*sb,zz=z*cb-p[1]*sb,k=14/(14+zz);return[cx+x*Z*k,cy-y*Z*k,k,zz]};
 g.setTransform(Q,0,0,Q,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;
 const m=cam.mood,sky=g.createLinearGradient(0,0,0,H);[[24,4,12],[58,8,20],[150,16,24]].forEach((z,i)=>sky.addColorStop([0,.55,1][i],`rgb(${z.map((v,q)=>mix(sky3[i][q],v,m)|0)})`));g.fillStyle=sky;g.fillRect(0,0,W,H);
 g.globalCompositeOperation='lighter';g.fillStyle=C.s;
 for(const a of stars){g.globalAlpha=.25+.2*Math.sin(T+a[3]);g.fillRect(a[0]*W,a[1]*H,a[2],a[2])}
 // dust: haze, map or word
 for(let i=0;i<D;i++){const d=dust[i],o=dfrom[i],b=s.map?dustMap[i]:s.word?s.word.dust[i]:haze[i],al=s.map?.55:s.word?.6:.13,e=still.matches?1:ease(cl((since-(i%17)/34)/1.5));
  d[0]=mix(o[0],b[0],e);d[1]=mix(o[1],b[1],e);d[2]=mix(o[2],b[2],e);d[3]=mix(o[3],al,e);
  const q=P(d),r=Math.max(1,Z*.03*q[2]);g.globalAlpha=d[3]*cl(q[2]*.9);g.fillStyle=s.eng||s.word===wCode?C.a:s.map?C.s:C.l;g.fillRect(q[0]-r/2,q[1]-r/2,r,r)}
 // route
 const fade=cl((since-.9)/.8);
 if(s.map){g.globalAlpha=.6*fade;g.strokeStyle=C.a;g.lineWidth=1.6;
  for(const[a,b]of[['B','L'],['B','S']]){if(cur==='trip'?(b==='S'&&ct<5.4):(b==='S'&&jb<7)||(b==='L'&&jb<2))continue;g.beginPath();for(let k=0;k<=30;k++){const f=k/30,q=P([mix(city[a][0],city[b][0],f),mix(city[a][1],city[b][1],f)+Math.sin(f*Math.PI)*1.1,0]);k?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])}g.stroke()}}
 // lights
 const you=now[N],scr=[];
 for(let j=0;j<=N;j++){const i=j===N?-1:j,a=now[j],o=from[j],b=s.f(i),e=still.matches?1:ease(cl((since-(i<0?0:lag[j]))/1.25)),sw=Math.sin(e*Math.PI)*(i<0?0:.55);
  for(let q=0;q<7;q++)a[q]=mix(o[q],b[q]||0,e);
  scr[j]=P([a[0]+sw*Math.sin(j*2.1),a[1]+sw*Math.cos(j*1.7),a[2]+sw*Math.sin(j)])}
 if(s.links){g.lineWidth=1;g.strokeStyle=C.l;for(let c=0;c<20;c++){g.globalAlpha=.3*fade;g.beginPath();g.moveTo(scr[N][0],scr[N][1]);g.lineTo(scr[c*7][0],scr[c*7][1]);g.stroke();g.globalAlpha=.4*fade;g.beginPath();for(let k=1;k<8;k++){const q=scr[c*7+(k>6?1:k)];k>1?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])}g.stroke()}}
 if(s.net){g.lineWidth=1;for(let i=0;i<N;i++)for(const k of[i%14<13?i+1:-1,i+14])if(k>0&&k<N){const h=Math.max(now[i][4],now[k][4]);g.globalAlpha=(.2+h*.35)*fade;g.strokeStyle=h>.4?'#ff5a46':C.l;g.beginPath();g.moveTo(scr[i][0],scr[i][1]);g.lineTo(scr[k][0],scr[k][1]);g.stroke()}}
 if(s.pulse>0&&s.pulse<9){g.globalAlpha=.55*(1-s.pulse/9);g.strokeStyle=C.a;g.lineWidth=3;g.beginPath();for(let k=0;k<=48;k++){const a=k/48*TAU,q=P([bad[0]+Math.cos(a)*s.pulse,.1,bad[1]+Math.sin(a)*s.pulse]);k?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])}g.stroke()}
 for(let j=0;j<=N;j++){const a=now[j],q=scr[j];if(a[3]<.03)continue;const r=Math.max(a[3]*6.5,Z*.36*a[3])*q[2]*(j===N?1.25:1),al=cl(1.15-q[3]*.13,.25,1)*(1-a[5]*.8);
  if(a[4]<.98){g.globalAlpha=al*(1-a[4]);if(j===N)g.drawImage(gYou,q[0]-r,q[1]-r,r*2,r*2);else{const A=g.globalAlpha,v=a[6];if(v<.98){g.globalAlpha=A*(1-v);g.drawImage(gGold,q[0]-r,q[1]-r,r*2,r*2)}if(v>.02){g.globalAlpha=A*v;g.drawImage(gEng,q[0]-r,q[1]-r,r*2,r*2)}}}
  if(a[4]>.02){g.globalAlpha=al*a[4];g.drawImage(gRed,q[0]-r*1.2,q[1]-r*1.2,r*2.4,r*2.4)}}
 if(s.face&&face.complete&&face.naturalWidth){const R=Z*s.face[1],q=P([0,s.face[0],0]),f=still.matches?1:ease(cl((since-.35)/1.2));g.globalCompositeOperation='source-over';g.globalAlpha=f;g.save();g.beginPath();g.arc(q[0],q[1],R*(.86+.14*f),0,TAU);g.clip();g.drawImage(face,q[0]-R,q[1]-R,R*2,R*2);g.restore()}
 // labels
 g.globalCompositeOperation='source-over';g.globalAlpha=fade;
 if(s.num){text(s.num,cx,cy+Z*.12,Math.max(38,Z*1.02),800,s.eng?C.a:'#fff');text(s.sub,cx,cy+Z*.62,Math.max(14,Z*.23),500,C.s)}
 if(s.bars){const a=P([-2.08,-2.15,0]),b=P([2.12,-2.15,0]),c=P([2.12,1.35,0]);const f=Math.max(15,Z*.26);text('Before',a[0],a[1],f);text('With AI',b[0],b[1],f);text('60% Less Time',c[0],c[1]-4,Math.max(20,Z*.46),800,C.a)}
 if(s.title){g.globalAlpha=cl((ct-.3)/.6);text('My AI Projects',cx,cy-Z*.05,Math.max(20,Z*.5),800,'#fff');text('6 Live, 2 Coming in 2027',cx,cy+Z*.42,Math.max(13,Z*.24),600,C.s);g.globalAlpha=fade}
 if(s.facts)[['16','Years in Technology'],['140','People in 20 Teams'],['97.96%','Service Targets Met'],['60%','Less Ticket-Sorting Time']].forEach((w,i)=>{g.globalAlpha=cl((ct-.9-i*.55)/.5);const q=P([i%2?1.95:-1.95,i<2?-.95:-2.4,0]);text(w[0],q[0],q[1],Math.max(28,Z*.85),800,i===3?C.a:C.hi);text(w[1],q[0],q[1]+Math.max(18,Z*.42),Math.max(13,Z*.27),600,'#fff')});g.globalAlpha=fade;
 if(s.jour){g.globalAlpha=cl((ct-.2)/.6);const a=P([-4.45,2.75,0]),b=P([-4.45,1.15,0]),c=P([-4.45,.55,0]);
  text('My 16-Year Journey',a[0],a[1],Math.max(19,Z*.44),800,'#fff','left');text(jobs[jk].y,b[0],b[1],Math.max(44,Z*1.35),800,C.a,'left');
  const n=jobs[jk].n;text(n?n+' People in My Team':'One Engineer',c[0],c[1]-Z*.02,Math.max(16,Z*.36),700,C.hi,'left');
  for(let k=0;k<8;k++){const q=P(road(k/7)),on=k===jk;g.fillStyle=on?'#fff':C.s;g.beginPath();g.arc(q[0],q[1],on?0:Math.max(2.5,Z*.05),0,TAU);g.fill();if(!on&&Math.abs(k-jk)*.95>.5+.1*Math.sqrt(n))text(jobs[k].y,q[0],q[1]+Math.max(20,Z*.42),Math.max(11,Z*.2),600,C.s)}g.globalAlpha=fade}
 if(s.tags)projs.forEach((p,i)=>{if(Z<52)return;const c=spot(i),q=P([c[0],c[1]-(i===pj?1.08:.9),0]);text(p.t,q[0],q[1],14,i===pj?800:600,i===pj?C.a:C.s)});
 if(s.map&&!s.moving){const q=P(city[s.at]),n=cur==='stop'?jobs[jb].n:now.filter(a=>a[3]>.3).length-1;text(cityName[s.at],q[0],q[1]-Z*(.3+.115*Math.sqrt(Math.max(n,1)))-16,wide?19:15,800)}
 g.globalAlpha=1;requestAnimationFrame(frame);
}

paint(0);

// ---- panels
const esc=s=>s.replace(/&/g,'&amp;');
function panel(){
 const p=$('#panel');p.hidden=view==='film';if(p.hidden)return;p.classList.toggle('ov',view==='overview');p.classList.toggle('pr',view==='projects');
 if(view==='overview')p.innerHTML=`<div class="who"><img class="ph" src="dhruva.jpg" width="76" height="76" alt="Dhruva Rajagopal"><div><h2>Hello, I’m Dhruva</h2></div></div><p>I lead the teams that keep large companies running, and I build AI tools that take routine work off people’s desks.</p><div class="f"><div><b>16</b><span>Years in Technology</span></div><div><b>140</b><span>People in 20 Teams Today</span></div><div><b>97.96%</b><span>Service Targets Met for Six European Clients</span></div><div><b>60%</b><span>Less Time Spent Sorting Support Tickets with AI</span></div></div><p><a href="https://www.linkedin.com/in/dhruva900">LinkedIn</a> &nbsp; <a href="https://github.com/dhruva-rajagopal">GitHub</a></p><p class="made">Designed and built with AI pair-programming. The voice and music are AI-generated.</p>`;
 if(view==='projects')p.innerHTML='<h2>What I Build</h2><p>Six projects are live, and two are coming in 2027.</p>'+projs.map((q,i)=>`<button class="pj" id="pj${i}" data-p="${i}" aria-pressed="${i===pj}"><span class="row"><h3>${q.t}</h3><em class="${q.me?'me':q.soon?'soon':''}">${q.g}</em></span>${i===pj?`<span class="d">${q.x}</span>`:''}</button>${i===pj&&q.u?`<a class="go" href="${q.u}">${q.l||'Open the Live Demo'}</a>`:''}`).join('');
 if(view==='timeline'){const j=jobs[jb];p.innerHTML=`<h2>${j.n?j.n+' Lights':'One Light'}</h2><p>${j.n?'Each light is one person in my team.':'I was not leading a team yet. The light is me.'}</p><div class="rail">${jobs.map((q,i)=>`<button id="j${i}" data-j="${i}" aria-pressed="${i===jb}" aria-label="${q.d}, ${esc(q.c)}"><i></i>${q.y}</button>`).join('')}</div><h3>${j.t}</h3><p class="co">${j.c}, ${j.d}</p><p>${j.x}</p><div class="step"><button id="older" data-s="-1" ${jb?'':'disabled'}>Earlier</button><button id="newer" data-s="1" ${jb<7?'':'disabled'}>Later</button></div>`}
}
function ui(){const f=view==='film';$('#cap').hidden=$('#bar').hidden=!f||!begun;$('#start').hidden=!f||begun;$('#snd').textContent=sound?'Sound On':'Sound Off';$('#snd').setAttribute('aria-pressed',sound);$('#play').textContent=play?'Pause':ft>=LEN-.1?'Play Again':'Play';document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===view));panel()}
// ---- sound: loaded whole, so that moving along the film always works
const au=new Audio();au.preload='auto';
const got=fetch('story.mp3').then(r=>{if(!r.ok)throw 0;return r.blob()}).then(b=>{au.src=URL.createObjectURL(b.type.startsWith('audio')?b:new Blob([b],{type:'audio/mpeg'}))}).catch(()=>{au.src='story.mp3'});
function hear(){if(play&&sound&&view==='film'&&au.src){au.currentTime=Math.min(ft,LEN-.05);au.play().catch(()=>{})}else au.pause()}
got.then(()=>hear());
function start(withSound){sound=withSound;begun=true;ft=0;play=true;ui();hear();$('#play').focus({preventScroll:true})}
$('#loud').onclick=()=>start(true);$('#mute').onclick=()=>start(false);
$('#snd').onclick=()=>{sound=!sound;ui();hear()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&play){play=false;hear();ui()}});
function show(v,start){view=v;part='';document.querySelectorAll('nav .now').forEach(b=>b.classList.remove('now'));if(v==='film'){if(start||ft>=LEN-.1)ft=0;play=begun}else{play=false;go({overview:'teams',projects:'groups',timeline:'stop'}[v])}ui();hear()}
document.querySelector('nav').onclick=e=>{const v=e.target.dataset.v;if(!v)return;if(v==='timeline')jb=7;show(v,true);history.replaceState(null,'','#'+v)};
$('#play').onclick=()=>{if(!play&&ft>=LEN-.1)ft=0;play=!play;ui();hear()};
$('#seek').oninput=e=>{ft=Math.min(LEN-.01,e.target.value/1000*LEN);if(play)hear()};
$('#panel').onclick=e=>{const b=e.target.closest('button');if(!b)return;const id=b.id,d=b.dataset;if(d.p){pj=+d.p;go('groups')}else{jb=d.j?+d.j:cl(jb+ +d.s,0,7);go('stop')}panel();(document.getElementById(id)||$('#panel')).focus?.()};
let down=null;
cv.onpointerdown=e=>{down=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId)};
cv.onpointermove=e=>{if(down)want=[cl((e.clientX-down[0])/260,-1,1),cl((e.clientY-down[1])/320,-.6,.6)];else if(e.pointerType==='mouse')want=[(e.clientX/W-.5)*.22,(e.clientY/H-.5)*.12]};
cv.onpointerup=cv.onpointercancel=()=>{down=null;want=[0,0]};
const route=()=>{const h=location.hash.slice(1);show(['overview','projects','timeline'].includes(h)?h:'film')};
addEventListener('hashchange',route);
route();
requestAnimationFrame(frame);

// ---- one visit, counted without cookies and only on the live site
if(location.hostname==='dhruva-rajagopal.github.io'&&!navigator.webdriver){const q=new URLSearchParams({p:'/video-cv/',rnd:Math.random().toString(36).slice(2)});try{const from=new URL(document.referrer);if(from.hostname!==location.hostname)q.set('r',from.origin)}catch{}new Image().src=`https://dhruvarajagopal.goatcounter.com/count?${q}`}
