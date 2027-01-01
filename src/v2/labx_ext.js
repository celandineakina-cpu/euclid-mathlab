/* ============================================================
   LABX · 数学实验室增强层 v2
   （倍速播放 · 分步教学 · 试一试任务 · 云端房间协作 ·
     实景演示导航 · 投影模式 · 导出录制 · CSV导入 · 课程路线 ·
     公式增强 · 性能分档）
   ============================================================ */
(()=>{
"use strict";
const $=s=>document.querySelector(s);
const No=msg=>{
const t=$("#toast");if(!t){console.log("[LABX]",msg);return}
t.textContent=msg;t.classList.add("show");
clearTimeout(No.t);No.t=setTimeout(()=>t.classList.remove("show"),2600)};
const CFG={
endpoint:"https://mathlab-70857.app.workbuddy.host",
publishableKey:"wbpk_ZrEa2nZjffU9tFLY78jlpM_ikFvrgm0drHJz82LLGhoLFIoLE1qRFMm",
oauthRelayBaseUrl:"https://www.workbuddy.cn/v2/as/genie-baas/oauth"
};
const KE={cyan:6547170,gold:16107899,purple:11115519,blue:7055615,red:16747917,green:7853219};
const LS_GET=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const LS_SET=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const NEW_GROUPS=[["数学在生活",["bridge","shot","sir","datafit"]]];
const BASE_GROUPS=[["微积分",["surface","double","derivative","integral","revolution"]],["向量与无穷",["vector","fourier","series"]],["概率与动力",["galton","monte","clt","ode","buffon","markov","pendulum"]],["优化与混沌",["lagrange","lorenz"]],["线性代数",["linear","quadratic"]],["数据与智能",["regression","mlp"]]];
const rng=(a,b)=>{const r=[];for(let i=a;i<=b;i++)r.push(i);return r};
const idx=(k,f)=>{const r=[];k.forEach((o,i)=>{let ok=false;try{ok=!!f(o)}catch(e){}if(ok)r.push(i)});return r};

/* ---------- 等待主应用就绪（boot 在文件末尾调用） ---------- */
let tries=0;
function boot(){
const L=window.__lab;
if(L&&L.experiments&&L.switchLab)init();
else if(++tries<400)setTimeout(boot,100);
else console.warn("[LABX] 主应用未就绪，增强层未启动");
}
function lab(){return window.__lab}
function isPlaying(){const b=$("#play");return !!(b&&b.textContent.includes("\u23F8"))}
function readStat(label){
const stats=document.querySelectorAll("#panelStats .stat");
for(const st of stats){
const sp=st.querySelector("span"),bv=st.querySelector("b");
if(sp&&bv&&sp.textContent.trim()===label)return bv.textContent.trim()}
return null}

/* ============================================================
   1. 导航重建（新增「数学在生活」）
   ============================================================ */
function rebuildNav(){
const ai=lab().experiments;
let i2=0,html="";
[...BASE_GROUPS,...NEW_GROUPS].forEach(([g,ids])=>{
html+='<div class="nav-group"><div class="nav-title">'+g+"</div>";
ids.forEach(id=>{
const sc=ai[id];if(!sc)return;
i2++;
const tag=["surface","double","derivative"].includes(id)?"核心":["bridge","shot","sir","datafit"].includes(id)?"生活":"3D";
html+='<button class="nav-item" data-id="'+id+'"><span class="num">'+String(i2).padStart(2,"0")+'</span><span class="name">'+sc.title+'</span><span class="tag">'+tag+"</span></button>"});
html+="</div>"});
$("#nav").innerHTML=html;
$("#nav").querySelectorAll(".nav-item").forEach(n=>n.onclick=()=>{
const id=n.dataset.id;
id===lab().current?lab().switchLab(id):location.hash="#"+id});
$("#sideHead").textContent="EXPERIMENTS · "+Object.keys(ai).length;
const h=location.hash.slice(1);
if(ai[h]&&h!==lab().current)lab().switchLab(h);
}

/* ============================================================
   2. 倍速播放 + 单帧步进
   ============================================================ */
function buildSpeedUI(){
const tl=$(".timeline");
const wrap=document.createElement("div");
wrap.className="lx-speed";
wrap.innerHTML=[.25,.5,1,2,4].map(v=>'<button data-v="'+v+'"'+(v===1?' class="on"':"")+">"+v+"\xD7</button>").join("")+
'<button id="lxStepBtn" title="暂停并前进一帧（1/30 秒）">单帧 \u25B6|</button>';
tl.appendChild(wrap);
wrap.querySelectorAll("button[data-v]").forEach(b=>b.onclick=()=>{
window.__labSpeed=+b.dataset.v;
wrap.querySelectorAll("button[data-v]").forEach(x=>x.classList.toggle("on",x===b));
if(Collab.room&&Collab.role==="presenter")Collab.push()});
$("#lxStepBtn").onclick=()=>{
if(isPlaying())$("#play").click();
setTimeout(()=>lab().tick(1/30),10)};
}

/* ============================================================
   3. 分步教学模式
   ============================================================ */
const STEPS={
surface:(p,k)=>[[0,1],[0,1,2,3,4],[0,1,2,3,4,5,6],[null]],
double:(p,k)=>[[0,1,2],[null]],
derivative:(p,k)=>[[0,1,2],[0,1,2,3,4,5,6],[null]],
integral:(p,k)=>[[0,1,2],[0,1,2,3],[null]],
revolution:(p,k)=>[[0,2],[null]],
vector:(p,k)=>[[0],[0,...idx(k,o=>o.isLine)],[null]],
fourier:(p,k)=>{const N=Math.max(1,p.N|0);return[[0,...rng(1,N)],[0,...rng(1,N),N+2,N+3,N+4,N+5],[null]]},
series:(p,k)=>[[0,1,2],[0,1,2,3],[null]],
galton:(p,k)=>[[0,1,2,3,4,5],[0,1,2,3,4,5,6,7],[null]],
monte:(p,k)=>[[0,1,2],[null]],
clt:(p,k)=>[[0,2],[null]],
ode:(p,k)=>{const arr=idx(k,o=>o.isLine&&o.material&&o.material.color&&o.material.color.getHex()===KE.blue);return[[0,...arr],[null]]},
buffon:(p,k)=>{const gi=idx(k,o=>o.isLine&&o.material&&o.material.color&&o.material.color.getHex()===3949129),bi=idx(k,o=>o.isLine&&o.material&&o.material.color&&o.material.color.getHex()===KE.cyan);return[[0,...gi,...bi],[null]]},
markov:(p,k)=>[[0,1,2,3,4,5,6],[null]],
pendulum:(p,k)=>[[0,1,2,3],[null]],
lagrange:(p,k)=>{const pre=idx(k,o=>o.isGroup||(o.isLine&&o.material&&o.material.color&&o.material.color.getHex()===KE.gold)||(o.isMesh&&o.geometry&&o.geometry.type==="PlaneGeometry"));return[pre,[null]]},
lorenz:(p,k)=>[[0,1,4],[null]],
linear:(p,k)=>[[0,1],[0,1,2],[null]],
quadratic:(p,k)=>[[0,1],[null]],
regression:(p,k)=>[[0,1],[0,1,2,3],[null]],
mlp:(p,k)=>[[0,1],[null]],
bridge:(p,k)=>[[0,1,2,3],[null]],
shot:(p,k)=>[[0,1,2,3],[0,1,2,3,4,5,7,8],[null]],
sir:(p,k)=>[[0,1,2],[null]],
datafit:(p,k)=>[[0,1],[null]]
};
const STEP_META={
surface:[["地形","先把二元函数看成一片可攀登的山坡。"],["观察点与偏导","红/绿箭头 = 沿 x / y 方向的斜率（偏导数）。"],["梯度方向","青色箭头指向上升最快的方向 ∇f。"],["方向截线","沿 x 或 y 切开山坡，截线的斜率就是偏导。"]],
double:[["曲面与体素","柱体高度 = 该点函数值，黎曼和累加成体积。"],["扫描切片","拖动时间轴看「先 x 后 y」的切片累加顺序。"]],
derivative:[["函数曲线","先认识 f(x) 本身。"],["割线与切线","金色割线随 h 缩小逼近红色切线。"],["二阶泰勒","紫色曲线是二阶泰勒近似，看它如何贴合。"]],
integral:[["曲线与区间","先认识被积函数和积分区间。"],["矩形逼近","金色矩形面积和 ≈ 曲线下面积。"],["累积面积","红色轮廓随时间累积，就是积分值 A(x)。"]],
revolution:[["母线","先看这条被旋转的曲线（外半径 R(x)）。"],["旋转成体","拖动时间轴，母线绕轴旋转扫出立体。"]],
vector:[["网格","空间参考系。"],["向量箭头","每一点的 F(x,y,z) 画成一支箭头。"],["示踪粒子","金色粒子按 dx/dt=F 漂移，轨迹即流线。"]],
fourier:[["基圆（谐波）","每一圈是一次匀速旋转，半径 = 谐波幅度。"],["合成曲线","笔尖轨迹（青）逼近目标波形（暗红）。"],["误差对比","红线显示合成与目标的差距。"]],
series:[["目标函数","暗红色是精确函数 f(x)。"],["部分和逼近","青色曲线是泰勒部分和 S_N(x)。"],["观察点与半径","金点处对比 S_N 与 f 的误差。"]],
galton:[["钉板与围墙","小球即将经过的物理世界。"],["理论分布","紫色柱 = 二项分布理论轮廓。"],["发射小球","真实物理碰撞，落点自动堆成钟形。"]],
monte:[["方形与圆","目标：用正方形内均匀撒点估计圆面积。"],["随机撒点","金点在圆内、蓝点在外，比例 ×4 ≈ π。"]],
clt:[["正态参考线","金色曲线是理论正态分布。"],["抽样累积","每组抽 n 个求均值，直方图逐渐变成正态。"]],
ode:[["方向场","蓝色小箭头 = 每点的变化方向。"],["轨道与平衡点","12 条轨道绕金色平衡点形成闭合周期。"]],
buffon:[["平行线与边界","间距 d 的平行线场。"],["投针","针与线相交的概率里藏着 π。"]],
markov:[["三个状态","三根柱 = 三个状态的当前概率。"],["概率演化曲线","无论初始分布，最终都收敛到同一稳态。"]],
pendulum:[["摆装置","cannon-es 刚体铰链驱动的真实单摆。"],["摆动轨迹","青色轨迹展示振幅与周期。"]],
lorenz:[["主轨道","一条轨迹被吸引子牢牢困住。"],["双轨迹对分","初始值只差一点点，轨迹迅速分离。"]],
linear:[["单位立方","先看原始的基与立方体。"],["变换后","A 作用后的立方体。"],["基向量映射","三支箭头 = A 的三列（基的像）。"]],
quadratic:[["单位球","变换前的球面 x\u1D40x = 1。"],["特征椭球","主轴方向 = 特征向量，轴长 = 1/\u221A\u03BB。"]],
regression:[["数据点","金点 = 样本。"],["当前拟合与残差","拖动 a、b：红线是当前拟合，红竖线是残差。"],["最优解","绿线是最小二乘最优解，对比 MSE。"]],
mlp:[["数据与决策面","金点/青点两类样本，平面是当前决策面。"],["网络结构","2→隐层→1 网络训练中，看边界如何弯曲。"]],
bridge:[["桥面与桥墩","荷载层与两端支撑。"],["拱与吊杆","悬链线 vs 抛物线：拱顶几乎重合，差别在桥脚。"]],
shot:[["球场装置","篮筐高 3.05m，半径 0.45m。"],["理论轨迹","青色抛物线由初速度与角度唯一决定。"],["投掷动画","看小球能否穿过篮筐。"]],
sir:[["易感与感染曲线","蓝线 S 下降，红线 I 增长。"],["免疫曲线与状态柱","绿线 R 上升；柱高为当前三类占比。"]],
datafit:[["数据点","金点是你贴入的真实数据。"],["拟合曲线与残差","青线 = 最小二乘拟合，红线 = 残差。"]]
};
const stepState={on:false,idx:0,kids:[],scene:null};
function computeSteps(id){
const def=STEPS[id];
if(!def)return null;
const len=stepState.kids.length,p={...lab().state};
let arr;
try{arr=def(p,stepState.kids)}catch(e){return null}
if(!arr||!arr.length)return null;
return arr.map(a=>a===null?rng(0,Math.max(0,len-1)):a.filter(i=>i>=0&&i<len));
}
function applyStep(){
const id=lab().current,sets=computeSteps(id);
if(!sets||!sets.length){setStepMode(false);return}
stepState.idx=Math.min(stepState.idx,sets.length-1);
const vis=new Set(sets[stepState.idx]);
const last=stepState.idx===sets.length-1;
stepState.kids.forEach((o,i)=>o.visible=vis.has(i));
const G=window.__labGroup;
if(G)for(let i=stepState.kids.length;i<G.children.length;i++)G.children[i].visible=last;
renderStepBar();
}
function renderStepBar(){
const bar=$("#lxStepBar");if(!bar)return;
const id=lab().current,sets=computeSteps(id),meta=STEP_META[id]||[];
if(!sets){bar.classList.remove("show");return}
bar.innerHTML='<button class="lx-nav" id="lxPrev">‹</button><div class="lx-chips">'+
sets.map((s,i)=>'<button class="lx-chip'+(i===stepState.idx?" on":"")+'" data-i="'+i+'">'+(i+1)+"</button>").join("")+
'</div><button class="lx-nav" id="lxNext">›</button><div class="lx-note">'+(meta[stepState.idx]?meta[stepState.idx][0]+"："+meta[stepState.idx][1]:"")+'</div><button class="lx-close" id="lxStepClose">×</button>';
$("#lxPrev").onclick=()=>{stepState.idx=Math.max(0,stepState.idx-1);applyStep()};
$("#lxNext").onclick=()=>{stepState.idx=Math.min(sets.length-1,stepState.idx+1);applyStep()};
$("#lxStepClose").onclick=()=>setStepMode(false);
bar.querySelectorAll(".lx-chip").forEach(c=>c.onclick=()=>{stepState.idx=+c.dataset.i;applyStep()});
bar.classList.add("show");
}
function setStepMode(on){
stepState.on=on;
const btn=$("#lxStepToggle");if(btn)btn.classList.toggle("active",on);
const bar=$("#lxStepBar");
if(!on){
if(bar)bar.classList.remove("show");
const G=window.__labGroup;
if(G)G.children.forEach(o=>o.visible=true);
}else{
stepState.kids=window.__labGroup?[...window.__labGroup.children]:[];
stepState.idx=0;
applyStep();
}
}
function buildStepUI(){
const vt=$(".view-tools");
const b=document.createElement("button");
b.className="icon-btn";b.id="lxStepToggle";b.title="分步教学模式：把实验拆成可点击的教学节点";
b.textContent="分步";
b.onclick=()=>{
if(stepState.on)setStepMode(false);
else{
if(isPlaying())$("#play").click();
setStepMode(true)}};
vt.appendChild(b);
const bar=document.createElement("div");
bar.id="lxStepBar";
$("#stage").appendChild(bar);
}
function onRebuildSteps(){
stepState.kids=window.__labGroup?[...window.__labGroup.children]:[];
if(!computeSteps(lab().current)){setStepMode(false);return}
stepState.idx=0;
applyStep();
}

/* ============================================================
   4. 试一试任务平台
   ============================================================ */
const TASKS={
surface:[
{q:"让观察点的 |∇f| 超过 2.5",hint:"调大函数振幅或移动观察点到陡峭处",check:c=>Math.hypot(c.r.fx,c.r.fy)>2.5},
{q:"把观察点移到山顶附近（|fx|、|fy| 都小于 0.08）",hint:"极值点处梯度为零",check:c=>Math.abs(c.r.fx)<.08&&Math.abs(c.r.fy)<.08&&c.r.z>.8}],
double:[
{q:"把分割数调到 32 以上，观察误差下降",hint:"n 越大黎曼和越接近真值",check:c=>c.p.n>=32},
{q:"换用 exp 类曲面（表达式含 exp）",hint:"试试 exp(-(x^2+y^2)/2)",check:c=>String(c.p.f).includes("exp")}],
derivative:[
{q:"让中心差分 |f′| 超过 1.5",hint:"移到曲线陡峭处",check:c=>Math.abs(c.r.fx)>1.5},
{q:"把割线步长 h 降到 0.05 以下",hint:"看割线如何贴合切线",check:c=>c.p.h<=.05}],
integral:[
{q:"矩形数 n≥80 观察逼近",hint:"n 越大阶梯越贴曲线",check:c=>c.p.n>=80},
{q:"让黎曼和超过 4",hint:"默认函数区间内积分约 4.5，可调宽区间",check:c=>c.r&&c.r.sum>4}],
revolution:[
{q:"把内半径 r 填 0，得到实心旋转体",hint:"文本框里输入 0",check:c=>String(c.p.r).trim()==="0"},
{q:"把区间拉到最长（a=-2, b=3）",hint:"拖两个端点滑块",check:c=>c.p.a<=-2&&c.p.b>=3}],
vector:[
{q:"切到旋转场并打开示踪粒子",hint:"观察绕圈流动",check:c=>String(c.p.kind).includes("旋转")&&c.p.tracers==="是"},
{q:"把向量长度调到 1.4 以上",hint:"放大场强",check:c=>c.p.scale>=1.4}],
fourier:[
{q:"N=1 只留基波",hint:"一条纯正弦",check:c=>c.p.N===1},
{q:"方波 + N≥24，观察 Gibbs 过冲",hint:"边缘有约 9% 的过冲",check:c=>c.p.N>=24&&c.p.signal==="方波"}],
series:[
{q:"让部分和在观察点误差 < 1e-4（N≥10）",hint:"提高阶数 N",check:c=>c.r&&Math.abs(c.r.f(c.p.x0)-c.r.p(c.p.x0))<1e-4&&c.p.N>=10},
{q:"用 sin 在 x₀=0.9 附近观察收敛变慢",hint:"x₀ 越大误差越大",check:c=>c.p.fn==="sin"&&c.p.x0>=.85}],
galton:[
{q:"累计落球 ≥ 200",hint:"耐心等，或开 2× 倍速",check:c=>c.r&&c.r.counts.reduce((u,v)=>u+v,0)>=200},
{q:"把钉位误差 δ 设为 0",hint:"观察左右偏转",check:c=>c.p.jitter===0}],
monte:[
{q:"N=20000 且 |π̂−π|<0.01",hint:"看读数「π 估计」",check:c=>{const v=readStat("π 估计");return c.p.N>=20000&&v&&Math.abs(parseFloat(v)-Math.PI)<.01}},
{q:"撒点速度调到 2",hint:"最快撒点",check:c=>c.p.speed>=2}],
clt:[
{q:"累计 2000 个样本均值",hint:"batch 调大加速",check:c=>c.r&&c.r.vals.length>=2000},
{q:"每组样本 n=50",hint:"均值分布更窄",check:c=>c.p.n===50}],
ode:[
{q:"任一轨道积累 700 个轨迹点（完整圈）",hint:"让动画跑完一圈",check:c=>c.r&&c.r.trails&&c.r.trails.some(t2=>t2.points.length>700)},
{q:"α≥1.4 且 γ≤0.3，看轨道外扩",hint:"打破平衡的参数",check:c=>c.p.alpha>=1.4&&c.p.gamma<=.3}],
buffon:[
{q:"投针 ≥ 1500 且 π̂ 误差 < 0.15",hint:"读「π 估计」",check:c=>{const v=readStat("π 估计");return c.r&&c.r.n>=1500&&v&&Math.abs(parseFloat(v)-Math.PI)<.15}},
{q:"针长 ℓ 大于线距 d",hint:"长针公式不同",check:c=>c.p.len>c.p.gap}],
markov:[
{q:"三个状态概率都 > 0.25（步数 > 300）",hint:"向均匀稳态收敛",check:c=>c.r&&c.r.steps>300&&c.r.cur.every(v=>v>.25)},
{q:"初始分布设为均匀",hint:"看曲线是否还收敛到同一点",check:c=>c.p.init==="均匀"}],
pendulum:[
{q:"摆角拉到 150°",hint:"观察大角度周期变长",check:c=>c.p.angle>=150},
{q:"实测周期超过理论值 4%",hint:"大角度下 T > T₀",check:c=>{const v=readStat("实测周期");return v&&c.r&&parseFloat(v)>c.r.T0*1.04}}],
lorenz:[
{q:"eps=1e-9 且显示双轨迹",hint:"第 6 位小数的差别",check:c=>c.p.eps==="1e-9"&&c.p.ghost==="是"},
{q:"ρ≥55 观察更剧烈的混沌",hint:"调节瑞利数",check:c=>c.p.rho>=55}],
lagrange:[
{q:"探针到达最大值点附近（距离 < 0.35）",hint:"青色探针沿约束线爬坡",check:c=>{if(!c.r||!c.r.probe||!c.r.best)return false;const bx=c.r.a*Math.cos(c.r.best.th),by=c.r.b*Math.sin(c.r.best.th);return Math.hypot(c.r.probe.position.x-bx,c.r.probe.position.z-by)<.35}},
{q:"显示曲面（showSurf=是）",hint:"在 3D 里看 f 的高度",check:c=>c.p.showSurf==="是"}],
linear:[
{q:"让 det(A) < 0（定向翻转）",hint:"试试镜像预设",check:c=>{const M=c.r.M,d=M[0][0]*(M[1][1]*M[2][2]-M[1][2]*M[2][1])-M[0][1]*(M[1][0]*M[2][2]-M[1][2]*M[2][0])+M[0][2]*(M[1][0]*M[2][1]-M[1][1]*M[2][0]);return d<0}},
{q:"让 |det(A)| > 2（体积放大）",hint:"把对角元素调大",check:c=>{const M=c.r.M,d=Math.abs(M[0][0]*(M[1][1]*M[2][2]-M[1][2]*M[2][1])-M[0][1]*(M[1][0]*M[2][2]-M[1][2]*M[2][0])+M[0][2]*(M[1][0]*M[2][1]-M[1][1]*M[2][0]));return d>2}}],
quadratic:[
{q:"三个特征值全为正（正定）",hint:"读 λ₁λ₂λ₃",check:c=>c.r&&c.r.ev.every(v=>v>0)},
{q:"让 λ₃ < 0（双曲型，无界）",hint:"对角放一个负数",check:c=>c.r&&c.r.ev[2]<0}],
regression:[
{q:"把 MSE 压到 0.05 以下",hint:"拖 a、b 逼近最优",check:c=>{const v=readStat("当前 MSE");return v&&parseFloat(v)<.05}},
{q:"斜率调到最优值 ±0.03 内",hint:"对比「最优斜率 â」读数",check:c=>{const v=readStat("最优斜率 â");return v&&Math.abs(parseFloat(v)-c.p.a)<.03}}],
mlp:[
{q:"训练集准确率 > 97%",hint:"让网络多训练一会",check:c=>{const v=readStat("训练集准确率");return v&&parseFloat(v)>97}},
{q:"学习率 η=0.2 观察震荡",hint:"太大步长来回跳",check:c=>c.p.lr>=.2}],
bridge:[
{q:"矢跨比 h/L < 0.22（扁平拱）",hint:"桥脚推力会变大",check:c=>c.p.sag/c.p.span<.22},
{q:"打开桥上行车",hint:"看荷载在桥面移动",check:c=>c.p.truck==="是"},
{q:"切到双拱对比",hint:"两条曲线在拱顶几乎重合",check:c=>c.p.kind==="双拱对比"}],
shot:[
{q:"命中篮筐（判定显示 ✓）",hint:"调 v₀ 与 θ，注意下落段入筐",check:c=>c.r&&c.r.ok===true},
{q:"月球重力下射程 > 8m",hint:"换重力场再拉满 v₀",check:c=>String(c.p.g).includes("月球")&&c.p.v0*c.p.v0*Math.sin(2*c.p.angle*Math.PI/180)/1.6>8}],
sir:[
{q:"把峰值感染率压到 15% 以下",hint:"降 β 或升 γ（R₀≈1）",check:c=>{const v=readStat("峰值感染");return v&&parseFloat(v)<15}},
{q:"让 R₀ < 1 观察疫情消退",hint:"γ 调大、β 调小",check:c=>c.p.beta/c.p.gamma<1},
{q:"人口 N=20000",hint:"看大规模下的同款曲线",check:c=>c.p.N>=20000}],
datafit:[
{q:"R² > 0.99（阶数 ≥ 2）",hint:"升阶拟合",check:c=>{const v=readStat("R²");return v&&parseFloat(v)>.99&&+c.p.deg>=2}},
{q:"贴入自己的数据（修改数据框）",hint:"格式：x,y 每行一点",check:c=>String(c.p.data).trim()!==String(lab().experiments.datafit.params.data.value)}]
};
const taskStore={
get(){try{return JSON.parse(LS_GET("labx_tasks_v1")||"{}")}catch(e){return{}}},
set(v){LS_SET("labx_tasks_v1",JSON.stringify(v))}};
function taskListHTML(id){
const ts=TASKS[id];if(!ts)return"";
const done=taskStore.get()[id]||[];
return'<div class="lx-tasks"><div class="section-label">TRY IT \xB7 试一试</div>'+ts.map((t,i)=>{
const ok=done[i];
return'<div class="lx-task'+(ok?" done":"")+'" data-i="'+i+'"><span class="lx-task-mark">'+(ok?"\u2713":"\u25CB")+'</span><div class="lx-task-body"><b>'+t.q+'</b><small>'+t.hint+"</small></div></div>"}).join("")+"</div>";
}
function refreshTasksUI(){
const L=lab();if(!L||!L.current)return;
const id=L.current,ts=TASKS[id];if(!ts)return;
const done=taskStore.get()[id]||[];
const head=$(".panel-head");
let badge=$(".lx-task-badge");
if(!badge&&head){badge=document.createElement("span");badge.className="lx-task-badge";head.appendChild(badge)}
if(badge)badge.textContent="试一试 "+done.filter(Boolean).length+"/"+ts.length;
const old=$("#panel .lx-tasks");if(old)old.remove();
const ins=$("#panel .insight");
if(ins)ins.insertAdjacentHTML("beforebegin",taskListHTML(id));
}
function judgeTasks(){
const L=lab();if(!L||!L.ready||!L.current)return;
const id=L.current,ts=TASKS[id];if(!ts)return;
const store=taskStore.get();const done=store[id]||(store[id]=[]);
const ctx={p:{...L.state},r:L.runtime,t:L.elapsed};
ts.forEach((t,i)=>{
if(done[i])return;
let ok=false;
try{ok=!!t.check(ctx)}catch(e){ok=false}
if(ok){done[i]=true;taskStore.set(store);
No("\u{1F389} 任务完成："+t.q);refreshTasksUI()}
});
}

/* ============================================================
   5. 云端房间协作
   ============================================================ */
const Collab={
cloud:null,room:null,role:null,name:LS_GET("labx_name")||"",rev:0,
applying:false,pushTimer:null,pollTimer:null,hbTimer:null,
evtSince:new Date(0).toISOString(),members:new Map(),errOnce:false,
async ensure(){
if(this.cloud)return true;
if(location.protocol==="file:")throw Error("协作需要在线版：请用发布的网址打开本页面（本地双击文件无法连接云端）");
await new Promise((res,rej)=>{
const s=document.createElement("script");
s.src="https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-cloud-sdk@dev/lib/index.global.js";
s.onload=res;s.onerror=()=>rej(new Error("协作 SDK 加载失败，请检查网络"));
document.head.appendChild(s)});
this.cloud=WorkBuddyCloud.createWorkBuddyCloud({endpoint:CFG.endpoint,oauthRelayBaseUrl:CFG.oauthRelayBaseUrl,publishableKey:CFG.publishableKey});
return true},
async rpc(fn,args){
const{data,error}=await this.cloud.database.rpc(fn,args);
if(error)throw error;return data},
makeCode(){const A="23456789ABCDEFGHJKMNPQRSTUVWXYZ";let c="";for(let i=0;i<6;i++)c+=A[Math.floor(Math.random()*A.length)];return c},
async create(){
await this.ensure();
this.room=this.makeCode();this.role="presenter";
this.rev=0;this.evtSince=new Date(0).toISOString();
this.members.set(this.name||"演示者",Date.now());
await this.push(true);
await this.rpc("lab_event_post",{p_code:this.room,p_kind:"join",p_info:this.name});
this.startLoops();this.renderChip()},
async join(code){
await this.ensure();
code=code.trim().toUpperCase();
if(!/^[A-Z0-9]{4,10}$/.test(code))throw Error("房间码格式不对");
const row=await this.rpc("lab_room_read",{p_code:code});
if(!row||!row.length||!row[0].payload)throw Error("房间不存在或已过期");
this.room=code;this.role="viewer";
this.evtSince=new Date(0).toISOString();
await this.rpc("lab_event_post",{p_code:code,p_kind:"join",p_info:this.name});
this.startLoops();this.renderChip();
await this.pollOnce()},
startLoops(){
clearInterval(this.pollTimer);clearInterval(this.hbTimer);
this.pollTimer=setInterval(()=>this.pollOnce().catch(e=>{if(!this.errOnce){this.errOnce=true;No("协作连接异常："+e.message)}}),800);
this.hbTimer=setInterval(()=>{
this.rpc("lab_event_post",{p_code:this.room,p_kind:"hb",p_info:this.name}).catch(()=>{})},5000)},
leave(){
clearInterval(this.pollTimer);clearInterval(this.hbTimer);
if(this.room){this.rpc("lab_event_post",{p_code:this.room,p_kind:"bye",p_info:this.name}).catch(()=>{})}
this.room=null;this.role=null;this.members.clear();this.rev=0;this.renderChip()},
snapshot(){
const cam=lab().camera,ct=lab().controls;
return{lab:lab().current,params:{...lab().state},playing:isPlaying(),t:lab().elapsed,speed:window.__labSpeed||1,
cam:{p:[+cam.position.x.toFixed(2),+cam.position.y.toFixed(2),+cam.position.z.toFixed(2)],tg:[+ct.target.x.toFixed(2),+ct.target.y.toFixed(2),+ct.target.z.toFixed(2)]}}},
push(force){
if(!this.room||this.role!=="presenter"||this.applying)return;
clearTimeout(this.pushTimer);
const doPush=()=>{
const s=this.snapshot();s.rev=++this.rev;
this.rpc("lab_room_write",{p_code:this.room,p_payload:JSON.stringify(s)}).catch(e=>{if(!this.errOnce){this.errOnce=true;No("协作推送失败："+e.message)}})};
if(force)doPush();else this.pushTimer=setTimeout(doPush,250)},
async pollOnce(){
if(!this.room)return;
const row=await this.rpc("lab_room_read",{p_code:this.room});
if(row&&row.length&&row[0].payload){
let pl=null;try{pl=JSON.parse(row[0].payload)}catch(e){}
if(pl&&pl.rev>this.rev&&pl.lab){this.rev=pl.rev;this.apply(pl)}}
const evs=await this.rpc("lab_event_read",{p_code:this.room,p_since:this.evtSince});
if(evs&&evs.length){
this.evtSince=evs[evs.length-1].created_at;
const now=Date.now();
evs.forEach(e=>{
if(e.kind==="hand"&&this.role==="presenter")No("\u{1F64B} "+(e.info||"同学")+" 举手");
if(e.kind==="hb"||e.kind==="join")this.members.set(e.info||"匿名",now);
if(e.kind==="bye")this.members.delete(e.info||"匿名")});
for(const[k,ts]of this.members)if(now-ts>20000)this.members.delete(k);
this.renderChip();
const mb=$("#lxMMembers");if(mb)mb.textContent="在线 "+this.members.size+" 人"}},
apply(pl){
this.applying=true;
const finish=()=>setTimeout(()=>{this.applying=false},120);
if(pl.lab!==lab().current){
pendingRemote=pl;
location.hash="#"+pl.lab;
setTimeout(finish,600);
return}
this.applyParams(pl.params||{});
if(typeof pl.speed==="number"&&pl.speed!==window.__labSpeed){
window.__labSpeed=pl.speed;
document.querySelectorAll(".lx-speed button[data-v]").forEach(b=>b.classList.toggle("on",+b.dataset.v===pl.speed))}
if(pl.playing!==isPlaying())$("#play").click();
if(typeof pl.t==="number"){
const pr=$("#progress");
pr.value=Math.round((pl.t%12)/12*1e3);
pr.dispatchEvent(new Event("input"));pr.dispatchEvent(new Event("change"))}
if(pl.cam&&pl.cam.p){
try{
lab().camera.position.set(...pl.cam.p);
lab().controls.target.set(...pl.cam.tg);
lab().controls.update()}catch(e){}}
finish()},
applyParams(params){
Object.entries(params).forEach(([k,v])=>{
const el=$("#ctrl-"+k);if(!el)return;
el.value=v;
el.dispatchEvent(new Event(el.tagName==="SELECT"||el.type==="text"?"change":"input"))});
}
};
let pendingRemote=null;
function wireCollabHooks(){
addEventListener("hashchange",()=>{if(Collab.room&&Collab.role==="presenter")setTimeout(()=>Collab.push(),300)});
$("#play").addEventListener("click",()=>{if(Collab.room&&Collab.role==="presenter")setTimeout(()=>Collab.push(),120)});
$("#progress").addEventListener("change",()=>{if(Collab.room&&Collab.role==="presenter")setTimeout(()=>Collab.push(),120)});
$("#panel").addEventListener("input",()=>{if(Collab.room&&Collab.role==="presenter")Collab.push()});
$("#panel").addEventListener("change",()=>{if(Collab.room&&Collab.role==="presenter")Collab.push()});
const ct=lab().controls;
if(ct.addEventListener)ct.addEventListener("change",()=>{
if(Collab.room&&Collab.role==="presenter"&&!Collab.applying)Collab.push()});
addEventListener("pagehide",()=>{if(Collab.room){try{Collab.rpc("lab_event_post",{p_code:Collab.room,p_kind:"bye",p_info:Collab.name}).catch(()=>{})}catch(e){}}});
}
function renderChip(){
let chip=$("#lxCollabChip");
if(!Collab.room){if(chip)chip.remove();return}
if(!chip){chip=document.createElement("span");chip.id="lxCollabChip";$(".top-actions").appendChild(chip)}
chip.innerHTML='<span class="lx-dot"></span>'+Collab.room+" · "+(Collab.role==="presenter"?"演示中":"跟看")+" · 在线 "+Collab.members.size;
}

/* ============================================================
   6. 模态框复用 / 功能入口
   ============================================================ */
function openModal(html){
$("#modalCard").innerHTML=html+'<button class="secondary" id="lxMClose">关闭</button>';
$("#modal").classList.add("open");
$("#lxMClose").onclick=()=>$("#modal").classList.remove("open");
}
function bindNameInput(){
const inp=$("#lxName");
if(inp){inp.value=Collab.name;
inp.oninput=()=>{Collab.name=inp.value.slice(0,12);LS_SET("labx_name",Collab.name)}}}
function collabModal(){
openModal('<h2>线上小组协作</h2><div id="lxMBody"></div>');
Collab.renderModalBody=renderCollabBody;
renderCollabBody();
}
function renderCollabBody(){
const body=$("#lxMBody");if(!body)return;
if(Collab.room){
body.innerHTML='<p id="lxMStatus" class="lx-status"></p><p id="lxMMembers">在线 '+Collab.members.size+' 人</p>'+
(Collab.role==="viewer"?'<button class="primary" id="lxHand">\u{1F64B} 举手</button>':"")+
'<button class="secondary" id="lxLeave">退出房间</button>';
const st=$("#lxMStatus");
if(st)st.innerHTML=Collab.role==="presenter"?'<span class="lx-ok">房间 <b>'+Collab.room+"</b>：你正在演示，学生的实验 / 参数 / 视角 / 播放会实时跟随。</span>":'<span class="lx-ok">正在跟看房间 <b>'+Collab.room+"</b>（演示者控制一切）</span>";
const hb=$("#lxHand");if(hb)hb.onclick=async()=>{
try{await Collab.rpc("lab_event_post",{p_code:Collab.room,p_kind:"hand",p_info:Collab.name||"同学"});No("已举手，老师会收到提示")}catch(e){No("举手失败："+e.message)}};
$("#lxLeave").onclick=()=>{Collab.leave();renderCollabBody()};
}else{
body.innerHTML='<p class="lx-muted">演示者创建房间后，同一网址打开的同学输入房间码即可实时跟看：实验、参数、视角、播放状态全部同步；学生可以举手。</p>'+
'<div class="field"><label>你的名字</label><input id="lxName" type="text" maxlength="12" placeholder="同学A"></div>'+
'<button class="primary" id="lxCreate">创建房间（我是老师 / 演示者）</button>'+
'<div class="field" style="margin-top:14px"><label>加入房间</label><input id="lxCode" type="text" maxlength="10" placeholder="房间码，如 K7M2XA"></div>'+
'<button class="secondary" id="lxJoin" style="margin-top:0">加入房间</button><p id="lxMStatus" class="lx-status"></p>';
bindNameInput();
$("#lxCreate").onclick=async()=>{
try{$("#lxCreate").disabled=true;await Collab.create();renderCollabBody()}catch(e){$("#lxMStatus").innerHTML='<span class="lx-bad">'+e.message+"</span>";$("#lxCreate").disabled=false}};
$("#lxJoin").onclick=async()=>{
try{$("#lxJoin").disabled=true;await Collab.join($("#lxCode").value);renderCollabBody()}catch(e){$("#lxMStatus").innerHTML='<span class="lx-bad">'+e.message+"</span>";$("#lxJoin").disabled=false}}
}
}
/* ---------- CSV 导入 ---------- */
function csvModal(){
openModal('<h2>导入我的数据 → 最小二乘拟合</h2><p class="lx-muted">粘贴两列数据（x,y），支持逗号 / 空格 / 分号 / 换行分隔，自动写入「我的数据拟合」实验。</p>'+
'<div class="field"><label>数据</label><textarea id="lxCsv" rows="7" spellcheck="false" placeholder="例如&#10;1,60&#10;2,64&#10;3,70"></textarea></div>'+
'<div class="lx-row"><button class="secondary" id="lxCsvSample">示例：学习时长 → 成绩</button><button class="primary" id="lxCsvGo">写入并拟合</button></div>');
$("#lxCsvSample").onclick=()=>{$("#lxCsv").value="1,60\n2,64\n3,70\n4,72\n5,78\n6,83\n7,85\n8,88"};
$("#lxCsvGo").onclick=()=>{
const v=$("#lxCsv").value.trim();
if(!v){No("请先粘贴数据");return}
lab().switchLab("datafit");
setTimeout(()=>{
const inp=$("#ctrl-data");
if(!inp){No("未找到数据输入框");return}
inp.value=v;
inp.dispatchEvent(new Event("input"));
No("已导入 "+v.split(/[\n;；]+/).filter(Boolean).length+" 条数据");
$("#modal").classList.remove("open")},150)};
}
/* ---------- 课程路线 ---------- */
const ROUTE=[{n:"微积分之路",ids:["surface","derivative","integral","double","revolution"]},{n:"向量与无穷",ids:["vector","fourier","series"]},{n:"概率与动力",ids:["galton","monte","clt","ode","buffon","markov","pendulum"]},{n:"优化与混沌",ids:["lagrange","lorenz"]},{n:"代数与几何",ids:["linear","quadratic"]},{n:"数据与智能",ids:["regression","mlp"]},{n:"数学在生活",ids:["bridge","shot","sir","datafit"]}];
function visited(){try{return new Set(JSON.parse(LS_GET("labx_visited_v1")||"[]"))}catch(e){return new Set()}}
function routeModal(){
const vis=visited(),store=taskStore.get();
const total=ROUTE.reduce((u,s)=>u+s.ids.length,0);
const doneCnt=ROUTE.reduce((u,s)=>u+s.ids.filter(id=>vis.has(id)).length,0);
let html='<h2>课程路线 · 学到哪了</h2><div class="lx-progress"><div style="width:'+(doneCnt/total*100).toFixed(0)+'%"></div></div><p class="lx-muted">已探索 '+doneCnt+" / "+total+' 个实验（完成「试一试」任务点亮 ★）</p>';
ROUTE.forEach(st=>{
html+='<div class="lx-stage"><div class="lx-stage-n">'+st.n+"</div>"+st.ids.map(id=>{
const sc=lab().experiments[id];if(!sc)return"";
const td=store[id]?store[id].filter(Boolean).length:0;
const mark=vis.has(id)?(TASKS[id]&&td===TASKS[id].length?"\u2605":"\u25CF"):"\u25CB";
return'<button class="lx-stop'+(vis.has(id)?" seen":"")+'" data-id="'+id+'"><span class="lx-mark">'+mark+"</span>"+sc.title+(TASKS[id]?" <small>"+td+"/"+TASKS[id].length+"</small>":"")+"</button>"}).join("")+"</div>"});
html+='<button class="primary" id="lxContinue">继续学习 ▸</button>';
openModal(html);
$("#modalCard").querySelectorAll(".lx-stop").forEach(b=>b.onclick=()=>{$("#modal").classList.remove("open");location.hash="#"+b.dataset.id});
$("#lxContinue").onclick=()=>{
for(const st of ROUTE)for(const id of st.ids)if(!vis.has(id)){$("#modal").classList.remove("open");location.hash="#"+id;return}
No("全线探索完成，去「试一试」任务里刷星吧")};
}
/* ---------- 新功能指南 ---------- */
function guideModal(){
openModal('<h2>新功能指南</h2><ol>'+
'<li><b>倍速播放：</b>时间轴右侧 0.25×–4×；「单帧」按钮暂停后逐帧慢看（洛伦兹、单摆建议 0.25×）。</li>'+
'<li><b>分步教学：</b>场景右上角「分步」按钮，把实验拆成 2–4 个教学节点，每步带旁白。</li>'+
'<li><b>试一试：</b>右侧面板的任务卡，调参达成目标自动点亮，进度本地保存。</li>'+
'<li><b>线上协作：</b>顶栏「协作」创建房间，同学用同一网址输入房间码跟看，可举手（协作需使用在线版链接）。</li>'+
'<li><b>实景演示：</b>左侧新分类「数学在生活」：悬链拱桥 / 抛体投篮 / 传染病 SIR / 我的数据拟合。</li>'+
'<li><b>导入数据：</b>顶栏「数据」粘贴 CSV，自动进入拟合实验。</li>'+
'<li><b>导出：</b>「截图」存 PNG；「录制」录 WebM 短片（作业素材）。</li>'+
'<li><b>投影模式：</b>教室投影仪上切换浅色高对比主题。</li>'+
'<li><b>画质：</b>老电脑卡顿时降到 0.75×/0.5× 渲染分辨率。</li>'+
'<li><b>快捷键：</b>空格播放/暂停 · ←/→ 切换实验 · R 重置 · H 复位视角 · Esc 关弹窗。</li></ol>');
}
/* ---------- 导出与录制 ---------- */
let recorder=null,chunks=[];
function shotPNG(){
try{
const r=lab().renderer;
r.render(lab().scene,lab().camera);
const url=r.domElement.toDataURL("image/png");
const a=document.createElement("a");
a.href=url;a.download="数学实验室_"+lab().current+"_"+Date.now()+".png";
a.click();No("已保存截图")}catch(e){No("截图失败："+e.message)}}
function toggleRec(btn){
if(recorder){recorder.stop();return}
try{
const cv=lab().renderer.domElement;
const stream=cv.captureStream(30);
recorder=new MediaRecorder(stream,{mimeType:MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported("video/webm;codecs=vp9")?"video/webm;codecs=vp9":"video/webm"});
chunks=[];
recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
recorder.onstop=()=>{
const blob=new Blob(chunks,{type:"video/webm"});
const a=document.createElement("a");
a.href=URL.createObjectURL(blob);
a.download="数学实验室_"+lab().current+"_"+Date.now()+".webm";
a.click();recorder=null;btn.classList.remove("rec");btn.textContent="录制";No("录制已保存")};
recorder.start();btn.classList.add("rec");btn.textContent="停止";
No("录制中……再点一次「停止」保存");
}catch(e){No("录制不可用："+e.message)}}
/* ---------- 投影模式 ---------- */
let projOn=false;
function toggleProjector(){
projOn=!projOn;
document.documentElement.classList.toggle("lx-projector",projOn);
try{
const bg=lab().scene.background;
if(bg&&bg.set)bg.set(projOn?15659252:723725);
}catch(e){}
const b=$("#lxProj");if(b)b.classList.toggle("active",projOn);
No(projOn?"投影模式：浅色高对比":"已切回深色模式")}
/* ---------- 画质分档 ---------- */
let quality=0;const QUALITY=[["自动",0],["1.0×",1],["0.75×",.75],["0.5×",.5]];
let fpsAcc=0,fpsN=0,fpsGoverned=false;
function applyQuality(){
if(quality===0)return;
const v=QUALITY[quality][1];
try{
const r=lab().renderer;
r.setPixelRatio(Math.min(devicePixelRatio||1,2)*v);
r.setSize(innerWidth,innerHeight,false);
}catch(e){}}
function governFPS(dt){
if(quality!==0||fpsGoverned)return;
fpsAcc+=dt;fpsN++;
if(fpsN>240){
const avg=fpsAcc/fpsN;
fpsAcc=0;fpsN=0;
if(avg>.03){
fpsGoverned=true;
quality=2;
applyQuality();
$("#lxQ").textContent="画质 0.75×";
No("检测到帧率偏低，已自动降为 0.75× 渲染（顶栏「画质」可调整）")}
}}
/* ---------- 公式输入增强 ---------- */
const FN_CHIPS=["sin(x)","cos(x)","tan(x)","exp(x)","sqrt(x)","log(x)","abs(x)","atan(x)","pi","^2","*(x-1)"];
let lastText=null,lastErrLen=0;
function wireFormulaHelper(){
$("#panel").addEventListener("focusin",e=>{
const inp=e.target;
if(inp.tagName!=="INPUT"||inp.type!=="text")return;
if(inp.dataset.lxchips)return;
inp.dataset.lxchips="1";
const row=document.createElement("div");
row.className="lx-chips-row";
row.innerHTML=FN_CHIPS.map(c=>'<button data-f="'+c+'">'+c+"</button>").join("");
const field=inp.closest(".field");
if(field)field.appendChild(row);
row.querySelectorAll("button").forEach(b=>b.onmousedown=ev=>{
ev.preventDefault();
const f=b.dataset.f;
const st=inp.selectionStart==null?inp.value.length:inp.selectionStart;
inp.setRangeText(f,st,st,"end");
inp.dispatchEvent(new Event("input",{bubbles:true}))});
});
$("#panel").addEventListener("input",e=>{
if(e.target.tagName==="INPUT"&&e.target.type==="text")lastText=e.target});
addEventListener("lab:rebuild",()=>{
const grew=window.__lab.errors.length>lastErrLen;
lastErrLen=window.__lab.errors.length;
if(grew&&lastText&&document.body.contains(lastText)){
lastText.classList.add("lx-err");
const lt=lastText;
setTimeout(()=>lt.classList.remove("lx-err"),1800)}
});
}

/* ============================================================
   7. 顶栏按钮
   ============================================================ */
function buildTopButtons(){
const ta=$(".top-actions");
const mk=(id,label,title)=>{
const b=document.createElement("button");
b.className="icon-btn";b.id=id;b.textContent=label;if(title)b.title=title;
ta.appendChild(b);return b};
mk("lxCollabBtn","协作","线上小组协作房间");
mk("lxDataBtn","数据","导入 CSV 数据到拟合实验");
mk("lxRouteBtn","路线","课程路线与学习进度");
mk("lxShotBtn","截图","保存当前画面 PNG");
mk("lxRecBtn","录制","录制 WebM 短片");
mk("lxQ","画质","渲染分辨率分档");
mk("lxProj","投影","教室投影浅色模式");
mk("lxGuideBtn","指南","新功能使用指南");
$("#lxCollabBtn").onclick=collabModal;
$("#lxDataBtn").onclick=csvModal;
$("#lxRouteBtn").onclick=routeModal;
$("#lxShotBtn").onclick=shotPNG;
$("#lxRecBtn").onclick=()=>toggleRec($("#lxRecBtn"));
$("#lxGuideBtn").onclick=guideModal;
$("#lxProj").onclick=toggleProjector;
$("#lxQ").onclick=()=>{
quality=(quality+1)%QUALITY.length;
$("#lxQ").textContent="画质"+(quality===0?"":" "+QUALITY[quality][0]);
applyQuality();
if(quality>0)No("渲染分辨率 "+QUALITY[quality][0])};
$("#tour").onclick=()=>openModal("<h2>"+Object.keys(lab().experiments).length+' 个实验，一条数学主线</h2><ol>'+
'<li><b>函数地形 → 二重积分：</b>从几何对象到面积微元。</li>'+
'<li><b>导数 → 定积分 → 旋转体：</b>从瞬时变化到累积。</li>'+
'<li><b>向量场 → 傅里叶 → 级数：</b>从局部结构到整体表达。</li>'+
'<li><b>高尔顿板 → 蒙特卡洛 → 中心极限：</b>从随机实验到统计定律。</li>'+
'<li><b>动力系统 / 洛伦兹：</b>用相平面阅读时间。</li>'+
'<li><b>线性代数：</b>矩阵作用、奇异值、特征值与二次型。</li>'+
'<li><b>数据与智能：</b>最小二乘、反向传播、决策边界与损失下降。</li>'+
'<li><b>数学在生活（新）：</b>悬链拱桥 / 抛体投篮 / 传染病 SIR / 我的数据拟合。</li></ol>'+
'<p>顶栏新功能：<b>协作 · 数据 · 路线 · 截图 · 录制 · 画质 · 投影 · 指南</b>。所有数值结果都在浏览器本地计算，不上传数据。</p>');
}

/* ============================================================
   8. 全局事件挂钩
   ============================================================ */
let lastT=performance.now();
function tickLoop(now){
requestAnimationFrame(tickLoop);
const dt=(now-lastT)/1e3;lastT=now;
if(dt>0&&dt<.5)governFPS(dt);
}
addEventListener("lab:rebuild",()=>{
refreshTasksUI();
if(stepState.on)onRebuildSteps();
applyQuality();
if(pendingRemote){
const pl=pendingRemote;pendingRemote=null;
setTimeout(()=>{
Collab.applying=true;
Collab.applyParams(pl.params||{});
if(pl.playing!==isPlaying())$("#play").click();
if(pl.cam&&pl.cam.p){try{lab().camera.position.set(...pl.cam.p);lab().controls.target.set(...pl.cam.tg);lab().controls.update()}catch(e){}}
setTimeout(()=>{Collab.applying=false},150)},250)}
});
addEventListener("hashchange",()=>{
try{const v=visited();v.add(location.hash.slice(1));LS_SET("labx_visited_v1",JSON.stringify([...v]))}catch(e){}
});
setInterval(judgeTasks,900);

/* ============================================================
   9. init
   ============================================================ */
function init(){
rebuildNav();
buildSpeedUI();
buildStepUI();
buildTopButtons();
wireCollabHooks();
wireFormulaHelper();
lastErrLen=window.__lab.errors.length;
refreshTasksUI();
requestAnimationFrame(tickLoop);
if(location.search.indexOf("proj")>-1)setTimeout(toggleProjector,400);
console.log("[LABX] 增强层已启动：25 实验 · 倍速 · 分步 · 试一试 · 协作 · 投影 · 导出");
}
boot();
})();
