/* ============================================================
   LABX · 实景演示：数学在生活（4 个新实验）
   注入位置：主闭包内、var une=[...] 之前。
   可用：Ai, Le, Je, Ke, nt, pi, Ml, MM, bl, Is, en, ci, qf, Ui,
        wl, _a, dr, fi, vr, No, St, Dn, on, An, ou, Xi, br, me, At,
        Tr, sn, _c, su, gt, ic, Dm, Tn
   ============================================================ */
Object.assign(Ai,{

/* ---------- ① 悬链拱桥 ---------- */
bridge:{
title:"\u60ac\u94fe\u62f1\u6865",en:"CATENARY IN LIFE",
desc:"\u6865\u4e0a\u7684\u62f1\u4e0d\u662f\u968f\u4fbf\u753b\u7684\uff1a\u53ea\u53d7\u81ea\u91cd\u7684\u7d22\u81ea\u7136\u4e0b\u5782\u6210\u60ac\u94fe\u7ebf\uff0c\u5747\u5e03\u8377\u8f7d\u4e0b\u538b\u62f1\u53d6\u629b\u7269\u7ebf\u3002",
formulas:[["\u60ac\u94fe\u7ebf","y=h\\left(1-\\frac{\\cosh(x/a)}{\\cosh(L/2a)}\\right)"],["\u629b\u7269\u7ebf\u62f1","y=h\\left(1-\\frac{x^2}{L^2}\\right)"],["\u6c34\u5e73\u63a8\u529b","H=\\frac{wL^2}{8h}"],["\u77e2\u8de8\u6bd4","\\lambda=\\frac{h}{L}"],["\u5c55\u5f00","\\cosh u=1+\\frac{u^2}{2}+\\frac{u^4}{24}+\\cdots"],["\u5f2f\u77e9\u5e73\u8861","M(x)=\\frac{w}{2}x(L-x)-H\\,y(x)"]],
insight:'<strong>\u4e3a\u4ec0\u4e48\u62f1\u662f\u8fd9\u6761\u66f2\u7ebf\uff1f</strong>\u53cc\u62f1\u5bf9\u6bd4\u6a21\u5f0f\u91cc\uff0c\u4e24\u6761\u66f2\u7ebf\u5728\u62f1\u9876\u51e0\u4e4e\u91cd\u5408\uff0c\u5dee\u522b\u5728\u6865\u811a\u3002<span class="k">\u77e2\u8de8\u6bd4\u8d8a\u5c0f\u62f1\u8d8a\u6241\uff0c\u63a8\u529b\u7cfb\u6570 L\xB2/8h \u8d8a\u5927\uff0c\u6865\u811a\u8d8a\u53d7\u7f6a\u3002</span>',
params:{
kind:{label:"\u62f1\u578b",type:"select",options:["\u53cc\u62f1\u5bf9\u6bd4","\u60ac\u94fe\u7ebf\uff08\u81ea\u91cd\uff09","\u629b\u7269\u7ebf\uff08\u5747\u5e03\uff09"]},
span:{label:"\u8de8\u957f L",type:"range",min:4,max:8,step:.1,value:6},
sag:{label:"\u77e2\u9ad8 h",type:"range",min:.6,max:2.6,step:.05,value:1.5},
truck:{label:"\u6865\u4e0a\u884c\u8f66",type:"select",options:["\u662f","\u5426"]}
},
run(){
rn();
let kind=Le.kind,S=Le.span,h=Le.sag;
Je.add(bl(4.2));
Je.add(qf([[-S,0,0],[S,0,0]],7055615,2.5,.95));
for(let s of[-S,S]){let p=new St(new An(.24,2.4,.24),dr(5195522,.9));p.position.set(s,-1.2,0);Je.add(p);}
const A=1.1;
const cat=x=>h*(1-Math.cosh(x/A)/Math.cosh(S/(2*A)));
const par=x=>h*(1-(x*x)/(S*S));
let showC=kind!=="\u629b\u7269\u7ebf\uff08\u5747\u5e03\uff09",showP=kind!=="\u60ac\u94fe\u7ebf\uff08\u81ea\u91cd\uff09";
let cC=[],cP=[];
for(let i=0;i<=120;i++){let x=-S+i/120*2*S;cC.push([x,cat(x),.16]);cP.push([x,par(x),-.16]);}
if(showC)Je.add(qf(cC,Ke.cyan,1.6));
if(showP)Je.add(qf(cP,Ke.gold,1.6));
for(let i=1;i<24;i++){
let x=-S+i/24*2*S;
if(kind==="\u53cc\u62f1\u5bf9\u6bd4"){Je.add(wl([x,cat(x),.16],[x,0,.16],Ke.cyan));Je.add(wl([x,par(x),-.16],[x,0,-.16],Ke.gold));}
else Je.add(wl([x,showC?cat(x):par(x),0],[x,0,0],showC?Ke.cyan:Ke.gold));
}
if(showC)Je.add(_a("\u60ac\u94fe\u7ebf","#63e6e2",[S*.6,cat(S*.6)+.4,.16],.3));
if(showP)Je.add(_a("\u629b\u7269\u7ebf","#f5c97b",[S*.6,par(S*.6)+.4,-.16],.3));
Je.add(_a("\u6865\u9762\uff08\u8377\u8f7d\u5c42\uff09","#6ba8ff",[0,.35,S*.5],.26));
let car=null;
if(Le.truck==="\u662f"){car=new St(new on(.16),dr(Ke.red));car.position.set(-S,.16,0);Je.add(car);}
en([0,3.4,11.5],[0,.4,0]);
nt("#panelStats").innerHTML=vr([["\u62f1\u578b",kind],["\u77e2\u8de8\u6bd4 h/L",(h/S).toFixed(3)],["\u63a8\u529b\u7cfb\u6570 L\xB2/8h",(S*S/(8*h)).toFixed(3)],["\u540a\u6746\u6570",24]]);
return{
car,S,
update(dt,t){
if(car){let u=(t*4)%2,x=u<1?-S+2*S*u:3*S-2*S*u;car.position.set(x,.16,0)}
}
}
}
},

/* ---------- ② 抛体投篮 ---------- */
shot:{
title:"\u629b\u4f53\u6295\u7bee",en:"PROJECTILE MOTION",
desc:"\u8c03\u51fa\u901f\u5ea6\u4e0e\u89d2\u5ea6\uff0c\u8ba9\u7403\u7a7f\u8fc7\u7bee\u6846\uff1a\u629b\u4f53\u8fd0\u52a8\u662f\u629b\u7269\u7ebf\u6700\u76f4\u63a5\u7684\u5b9e\u666f\u3002",
formulas:[["\u8f68\u8ff9","y=h_0+x\\tan\\theta-\\frac{g x^2}{2v_0^2\\cos^2\\theta}"],["\u5c04\u7a0b","R=\\frac{v_0^2\\sin 2\\theta}{g}"],["\u6700\u5927\u9ad8\u5ea6","H=h_0+\\frac{v_0^2\\sin^2\\theta}{2g}"],["\u5165\u7bee\u6761\u4ef6","y(D)=3.05,\\ \\dot y<0"],["\u98de\u884c\u65f6\u95f4","T=\\frac{2v_0\\sin\\theta}{g}"],["45\xB0 \u6700\u8fdc","\\theta=45^\\circ\\Rightarrow R_{max}=v_0^2/g"]],
insight:'<strong>\u4e24\u4e2a\u63a7\u5236\u65cb\u94ae\uff1a</strong>\u89d2\u5ea6\u51b3\u5b9a\u629b\u7269\u7ebf\u7684\u5f62\u72b6\uff0c\u521d\u901f\u51b3\u5b9a\u5c3a\u5ea6\u3002<span class="k">\u547d\u4e2d\u7bee\u6846 = \u629b\u7269\u7ebf\u6070\u597d\u7a7f\u8fc7 (D, 3.05) \u8fd9\u4e00\u70b9\uff0c\u4e14\u5230\u8fbe\u65f6\u6b63\u5728\u4e0b\u843d\u3002</span>',
params:{
v0:{label:"\u521d\u901f\u5ea6 v\u2080 (m/s)",type:"range",min:4,max:14,step:.1,value:7.5},
angle:{label:"\u51fa\u624b\u89d2\u5ea6 \u03b8 /\xB0",type:"range",min:25,max:80,step:1,value:52},
h0:{label:"\u51fa\u624b\u9ad8\u5ea6 h\u2080",type:"range",min:1.4,max:2.6,step:.05,value:1.9},
dist:{label:"\u7bee\u6846\u8ddd\u79bb D",type:"range",min:3,max:8,step:.1,value:4.6},
g:{label:"\u91cd\u529b\u573a",type:"select",options:["\u5730\u7403 9.8","\u6708\u7403 1.6","\u6728\u661f 24.8"]}
},
run(){
rn();
Je.add(bl(5));
let D=Le.dist,gh=3.05;
let g=Le.g.includes("\u6708\u7403")?1.6:Le.g.includes("\u6728\u661f")?24.8:9.8;
const th=Le.angle*Math.PI/180,v0=Le.v0,h0=Le.h0;
let ring=[];
for(let i=0;i<=60;i++)ring.push([D+.45*Math.cos(i/60*2*Math.PI),gh,.45*Math.sin(i/60*2*Math.PI)]);
let ringL=qf(ring,Ke.gold,1.4,.85);Je.add(ringL);
let bb=new St(new An(.06,1.05,1.8),dr(13816516,.85));bb.position.set(D+.5,gh+.35,0);Je.add(bb);
let pole=new St(new An(.08,.9,.08),dr(5195522));pole.position.set(D+.5,gh-.62,0);Je.add(pole);
let ball=new St(new on(.22),dr(Ke.gold));Je.add(ball);
let full=[];
for(let i=0;i<=100;i++){
let s=i/100*(2*v0*Math.sin(th)/g)*1.15;
let x=v0*Math.cos(th)*s,y=h0+v0*Math.sin(th)*s-.5*g*s*s;
full.push([x,Math.max(y,.22),0])}
Je.add(ci(full,Ke.cyan,.4));
let tr=Ui(90,Ke.gold,.95);Je.add(tr);
let apexX=v0*Math.cos(th)*(v0*Math.sin(th)/g),apexY=h0+v0*Math.sin(th)**2/(2*g);
Je.add(_a("\u6700\u9ad8\u70b9","#63e6e2",[apexX,apexY+.3,0],.26));
Je.add(_a("\u7bee\u6846","#f5c97b",[D,gh+.3,0],.26));
let cos2=Math.cos(th)**2;
let yAtD=h0+D*Math.tan(th)-g*D*D/(2*v0*v0*cos2);
let vyAtD=v0*Math.sin(th)-g*D/(v0*Math.cos(th));
let ok=Math.abs(yAtD-gh)<.25&&vyAtD<0;
let flight=(v0*Math.sin(th)+Math.sqrt(Math.max(0,(v0*Math.sin(th))**2+2*g*(h0-gh))))/g;
en([6.5,4.5,10.5],[D*.5,1.4,0]);
nt("#panelStats").innerHTML=vr([["x=D \u5904\u9ad8\u5ea6\u5dee",(yAtD-gh).toFixed(3)],["\u5c04\u7a0b R",(v0*v0*Math.sin(2*th)/g).toFixed(2)],["\u6700\u9ad8\u70b9 H",apexY.toFixed(2)],["\u5224\u5b9a",ok?"\u547d\u4e2d \u2713":"\u672a\u547d\u4e2d \u2717"]]);
let pts=[];
return{
ball,tr,ok,flight,
update(dt,t){
let cyc=(t*2)%1;
if(cyc<pts.length/90*.015)pts.length=0;
let s=Math.min(cyc*1.25*flight,flight);
let x=v0*Math.cos(th)*s,y=h0+v0*Math.sin(th)*s-.5*g*s*s;
ball.position.set(x,Math.max(y,.22),0);
pts.push([x,Math.max(y,.22),0]);
if(pts.length>90)pts.shift();
fi(tr,pts);
ringL.material.opacity=Math.abs(s-flight)<.06&&ok?1:.85;
}
}
}
},

/* ---------- ③ 传染病 SIR ---------- */
sir:{
title:"\u4f20\u67d3\u75c5 SIR",en:"EPIDEMIC MODEL",
desc:"S\u2192I\u2192R \u7684\u4f20\u64ad\u94fe\uff1a\u4e3a\u4ec0\u4e48\u201c\u538b\u5e73\u66f2\u7ebf\u201d\u6709\u6548\uff1f\u628a\u5fae\u5206\u65b9\u7a0b\u7528\u5230\u771f\u5b9e\u7684\u75ab\u60c5\u51b3\u7b56\u91cc\u3002",
formulas:[["\u6613\u611f","\\frac{dS}{dt}=-\\beta SI/N"],["\u611f\u67d3","\\frac{dI}{dt}=\\beta SI/N-\\gamma I"],["\u514d\u75ab","\\frac{dR}{dt}=\\gamma I"],["\u57fa\u672c\u518d\u751f\u6570","R_0=\\beta/\\gamma"],["\u9608\u503c","R_0<1\\Rightarrow\\text{\u75ab\u60c5\u6d88\u9000}"],["\u5cf0\u503c\u6761\u4ef6","I'>0\\iff S>\\gamma N/\\beta"]],
insight:'<strong>\u538b\u5e73\u66f2\u7ebf\u7684\u6570\u5b66\uff1a</strong>\u5cf0\u503c\u611f\u67d3\u6570\u5bf9 \u03b2 \u6781\u5176\u654f\u611f\u3002<span class="k">\u628a R\u2080 \u538b\u5230 1 \u9644\u8fd1\uff0c\u5cf0\u503c\u4f1a\u65ad\u5d16\u5f0f\u4e0b\u964d</span>\u2014\u2014\u8fd9\u5c31\u662f\u9694\u79bb\u3001\u53e3\u7f69\u4e0e\u75ab\u82d7\u7684\u610f\u4e49\u3002',
params:{
beta:{label:"\u4f20\u64ad\u7387 \u03b2",type:"range",min:.05,max:1.5,step:.01,value:.5},
gamma:{label:"\u6062\u590d\u7387 \u03b3",type:"range",min:.05,max:1.5,step:.01,value:.2},
N:{label:"\u4eba\u53e3 N",type:"range",min:500,max:20000,step:100,value:5000},
i0:{label:"\u521d\u59cb\u611f\u67d3 I\u2080",type:"range",min:1,max:100,step:1,value:10},
cum:{label:"\u663e\u793a\u7d2f\u8ba1\u611f\u67d3",type:"select",options:["\u5426","\u662f"]}
},
run(){
rn();
Je.add(Is(5));
let N=Le.N,be=Le.beta,ga=Le.gamma;
let lS=Ui(240,7055615),lI=Ui(240,Ke.red),lR=Ui(240,Ke.green);
Je.add(lS,lI,lR);
let lC=null;
if(Le.cum==="\u662f"){lC=Ui(240,Ke.purple,.7);Je.add(lC)}
let bars=new Xi(new An(.5,1,.5),dr(Ke.cyan,.85),3);Je.add(bars);
Je.add(_a("S \u6613\u611f","#6ba8ff",[-3.6,1.6,0],.28));
Je.add(_a("I \u611f\u67d3","#ff8d8d",[0,1.6,0],.28));
Je.add(_a("R \u514d\u75ab","#"+Ke.green.toString(16).padStart(6,"0"),[3.6,1.6,0],.28));
let s=N-Le.i0,i=Le.i0,r2=0,cumI=Le.i0,peak=Le.i0,simT=0;
const DAYS=120,SPD=DAYS/12;
let hS=[],hI=[],hR=[],hC=[];
let _lt=0;
en([0,2.8,12]);
nt("#panelStats").innerHTML=vr([["R\u2080 = \u03b2/\u03b3",(be/ga).toFixed(3)],["\u9608\u503c\u5224\u65ad",be/ga>1?"\u5c06\u7206\u53d1":"\u5c06\u6d88\u9000"],["\u6a21\u62df\u5929\u6570",0],["\u5cf0\u503c\u611f\u67d3",(100*peak/N).toFixed(1)+"%"]]);
let dmy=new br;
return{
lS,lI,lR,bars,
update(dt,t){
if(t<_lt){
s=N-Le.i0;i=Le.i0;r2=0;cumI=Le.i0;peak=Le.i0;simT=0;hS=[];hI=[];hR=[];hC=[]}
_lt=t;
let dDays=dt*SPD;
let steps=Math.max(1,Math.ceil(dDays/.25));
for(let k=0;k<steps;k++){
let dd=dDays/steps;
let inf=dd*be*s*i/N;
let rec=dd*ga*i;
s=Math.max(0,s-inf);i=Math.max(0,i+inf-rec);r2=Math.max(0,r2+rec);cumI+=inf;simT+=dd;
peak=Math.max(peak,i);
let X=simT/DAYS*8-4;
hS.push([X,s/N*4,0]);hI.push([X,i/N*4,.02]);hR.push([X,r2/N*4,.04]);
if(lC)hC.push([X,Math.min(4.5,cumI/N*4),.06]);
}
fi(lS,hS);fi(lI,hI);fi(lR,hR);
if(lC)fi(lC,hC);
let arr=[s,i,r2];
arr.forEach((v,k)=>{
let hh=Math.max(.001,v/N*4);
dmy.position.set(-3.4+k*3.4,hh/2,-.9);
dmy.scale.set(1,hh,1);
dmy.updateMatrix();
bars.setMatrixAt(k,dmy.matrix);
bars.setColorAt(k,new At(k===0?Ke.cyan:k===1?Ke.red:Ke.green));
});
bars.instanceMatrix.needsUpdate=!0;
if(bars.instanceColor)bars.instanceColor.needsUpdate=!0;
nt("#panelStats").innerHTML=vr([["R\u2080 = \u03b2/\u03b3",(be/ga).toFixed(3)],["\u6a21\u62df\u5929\u6570",Math.round(simT)],["\u5f53\u524d\u611f\u67d3",(100*i/N).toFixed(1)+"%"],["\u5cf0\u503c\u611f\u67d3",(100*peak/N).toFixed(1)+"%"]]);
}
}
}
},

/* ---------- ④ 我的数据拟合 ---------- */
datafit:{
title:"\u6211\u7684\u6570\u636e\u62df\u5408",en:"FIT YOUR DATA",
desc:"\u628a\u4f60\u7684\u771f\u5b9e\u6570\u636e\uff08\u5b66\u4e60\u65f6\u957f\u3001\u6c14\u6e29\u3001\u6210\u7ee9\u2026\uff09\u8d34\u8fdb\u6765\uff0c\u7528\u6700\u5c0f\u4e8c\u4e58\u627e\u89c4\u5f8b\u3002",
formulas:[["\u6a21\u578b","y=\\sum_{k=0}^{m} a_k x^k"],["\u6b63\u89c4\u65b9\u7a0b","(X^{\\mathsf T}X)\\mathbf a=X^{\\mathsf T}\\mathbf y"],["\u51b3\u5b9a\u7cfb\u6570","R^2=1-\\frac{SS_{res}}{SS_{tot}}"],["\u5747\u65b9\u8bef\u5dee","MSE=\\frac1n\\sum(\\hat y_i-y_i)^2"],["\u6570\u636e\u683c\u5f0f","\\text{\u6bcf\u884c } x,y\\text{\uff0c\u5206\u53f7\u6216\u6362\u884c\u5206\u9694}"],["\u5916\u63a8\u8b66\u544a","\\text{\u62df\u5408\u53ea\u5728\u6570\u636e\u8303\u56f4\u5185\u53ef\u9760}"]],
insight:'<strong>\u89c4\u5f8b\u4ece\u6570\u636e\u91cc\u957f\u51fa\u6765\uff1a</strong>\u9636\u6570\u8d8a\u9ad8\u8d8a\u8d34\u5408\uff0c\u4f46\u53ef\u80fd\u201c\u8fc7\u62df\u5408\u201d\u3002<span class="k">\u5148\u770b R\xB2 \u4e0e\u6b8b\u5dee\uff0c\u518d\u51b3\u5b9a\u8981\u4e0d\u8981\u5347\u9636\u3002</span>',
params:{
data:{label:"\u6570\u636e (x,y \u6bcf\u884c\u4e00\u70b9)",type:"text",value:"0.5,42;1,45;1.5,49;2,55;2.5,53;3,61;3.5,64;4,68;4.5,73;5,75",hint:"\u7528\u5206\u53f7 ; \u6216\u6362\u884c\u5206\u9694\uff0c\u6bcf\u884c\u4e24\u4e2a\u6570 x,y"},
deg:{label:"\u62df\u5408\u9636\u6570",type:"select",options:["1","2","3"]},
res:{label:"\u663e\u793a\u6b8b\u5dee\u7ebf",type:"select",options:["\u662f","\u5426"]}
},
run(){
rn();
Je.add(Is(5));
let rows=Le.data.split(/[;\n\uff1b]+/).map(z=>z.split(/[,\s\uff0c]+/).filter(Boolean).map(Number)).filter(a=>a.length>=2&&a.every(Number.isFinite));
if(rows.length<3)throw Error("\u81f3\u5c11\u9700\u8981 3 \u4e2a\u6570\u636e\u70b9\uff08\u683c\u5f0f\uff1ax,y \u6bcf\u884c\u4e00\u70b9\uff09");
let m=+Le.deg,n=rows.length;
let A=Array.from({length:m+1},()=>Array(m+1).fill(0)),b=Array(m+1).fill(0);
for(let k=0;k<=2*m;k++){
let sk=rows.reduce((u,rw)=>u+rw[0]**k,0);
for(let j=Math.max(0,k-m);j<=Math.min(m,k);j++)A[j][k-j]=sk}
for(let j=0;j<=m;j++)b[j]=rows.reduce((u,rw)=>u+rw[1]*rw[0]**j,0);
let M=A.map((rw,k)=>[...rw,b[k]]);
for(let c=0;c<=m;c++){
let p=c;
for(let r2=c+1;r2<=m;r2++)if(Math.abs(M[r2][c])>Math.abs(M[p][c]))p=r2;
[M[c],M[p]]=[M[p],M[c]];
if(Math.abs(M[c][c])<1e-12)throw Error("\u77e9\u9635\u5947\u5f02\uff1a\u6570\u636e\u65e0\u6cd5\u62df\u5408\u8be5\u9636\u6570");
for(let r2=0;r2<=m;r2++){
if(r2===c)continue;
let f=M[r2][c]/M[c][c];
for(let cc=c;cc<=m+1;cc++)M[r2][cc]-=f*M[c][cc]}
}
let coef=M.map((rw,c)=>rw[m+1]/rw[c]);
let f=x=>coef.reduce((u,c,k)=>u+c*x**k,0);
let xs=rows.map(rw=>rw[0]),mn=Math.min(...xs),mx=Math.max(...xs);
let span=mx-mn||1,X0=mn-span*.12,X1=mx+span*.12,YM=Math.max(...rows.map(rw=>Math.abs(rw[1])),1);
let pts=new Xi(new on(.09),dr(Ke.gold),n),dmy=new br;
rows.forEach((rw,k)=>{
dmy.position.set((rw[0]-mn)/span*8-4,rw[1]/YM*2.8,(Math.random()-.5)*.001);
dmy.updateMatrix();pts.setMatrixAt(k,dmy.matrix)});
Je.add(pts);
let curve=[];
for(let i=0;i<=140;i++){
let X=X0+i/140*(X1-X0);
curve.push([(X-mn)/span*8-4,f(X)/YM*2.8,.02])}
Je.add(qf(curve,Ke.cyan,1.4,.9));
if(Le.res==="\u662f")rows.forEach(rw=>{
Je.add(wl([(rw[0]-mn)/span*8-4,rw[1]/YM*2.8,.02],[(rw[0]-mn)/span*8-4,f(rw[0])/YM*2.8,.02],Ke.red))});
let ssr=rows.reduce((u,rw)=>u+(f(rw[0])-rw[1])**2,0);
let yb=rows.reduce((u,rw)=>u+rw[1],0)/n;
let sst=rows.reduce((u,rw)=>u+(rw[1]-yb)**2,0);
let R2=1-ssr/Math.max(1e-12,sst);
let eq="y = "+coef.map((c,k)=>k===0?c.toFixed(3):k===1?c.toFixed(3)+"x":c.toFixed(3)+"x^"+k).join(" + ");
Je.add(_a(eq.slice(0,42),"#f5c97b",[(0-mn)/span*8-4,2.5,0],.3));
en([0,1.6,10.5]);
nt("#panelStats").innerHTML=vr([["MSE",ssr.toFixed(4)],["R\xB2",R2.toFixed(5)],["\u6837\u672c\u6570",n],["\u9636\u6570",m]]);
return{coef,f,R2,n}
}
}
});
