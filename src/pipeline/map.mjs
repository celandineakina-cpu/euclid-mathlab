#!/usr/bin/env node
/**
 * 知识点映射器
 * 读取 pipeline/cache/sources.json，产出 pipeline/cache/map.json：
 * 资料章节 ↔ 28 个实验 ID（25 旧实验 + 3 GPU 实验）↔ 3B1B 官方链接映射。
 * 所有匹配证据保存在 map.json 的 evidence 字段（不进入界面文本）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(HERE, 'cache');
const SOURCES = path.join(CACHE_DIR, 'sources.json');
const OUT = path.join(CACHE_DIR, 'map.json');

export const LAB_IDS = [
  'surface', 'double', 'derivative', 'integral', 'revolution', 'vector', 'fourier', 'series',
  'galton', 'monte', 'clt', 'ode', 'buffon', 'markov', 'pendulum', 'lagrange', 'lorenz',
  'linear', 'quadratic', 'regression', 'mlp', 'bridge', 'shot', 'sir', 'datafit',
];
export const GPU_LAB_IDS = ['heat', 'wave', 'schrodinger'];
export const ALL_LAB_IDS = [...LAB_IDS, ...GPU_LAB_IDS];

/** 3B1B 官方 B 站链接映射：仅 link，不搬运视频本体 */
export const VIDEO_MAP = [
  { key: 'calc_essence', title: '微积分的本质 · 系列合集', type: 'link',
    url: 'https://www.bilibili.com/video/BV1qW411N7FU', labs: ['derivative', 'integral', 'series'],
    channel: '3B1B 官方 B 站' },
  { key: 'la_essence', title: '线性代数的本质 · 系列合集', type: 'link',
    url: 'https://www.bilibili.com/video/BV1ys411472E', labs: ['linear', 'vector', 'regression', 'quadratic'],
    channel: '3B1B 官方 B 站' },
  { key: 'bayes', title: '贝叶斯定理，使概率论直觉化', type: 'link',
    url: 'https://www.bilibili.com/video/BV1R7411a76r', labs: ['sir', 'markov', 'monte'],
    channel: '3B1B 官方 B 站' },
  { key: 'gradient', title: '深度学习之梯度下降法', type: 'link',
    url: 'https://www.bilibili.com/video/BV1Ux411j7ri', labs: ['mlp', 'regression', 'quadratic', 'lagrange'],
    channel: '3B1B 官方 B 站' },
  { key: 'fourier_series', title: '傅里叶级数与画圈圈', type: 'link',
    url: 'https://www.bilibili.com/video/BV1pW411J7s8', labs: ['fourier', 'series', 'wave'],
    channel: '3B1B 官方 B 站' },
  { key: 'fourier_transform', title: '傅里叶变换的直观理解', type: 'link',
    url: 'https://www.bilibili.com/video/BV1vt411N7Ti', labs: ['fourier', 'heat', 'schrodinger'],
    channel: '3B1B 官方 B 站' },
  { key: 'fourier_intro', title: '看懂傅里叶级数', type: 'link',
    url: 'https://www.bilibili.com/video/BV1Gz411z7Sx', labs: ['fourier', 'wave'],
    channel: '3B1B 官方 B 站' },
  { key: 'playlists', title: '微分方程与中心极限定理 · 官方合集入口', type: 'link',
    url: 'https://space.bilibili.com/88461692/lists', labs: ['ode', 'pendulum', 'lorenz', 'clt', 'heat', 'wave', 'schrodinger', 'sir'],
    channel: '3B1B 官方 B 站' },
];

/** 课程骨架：章节标题、定位符、关键词、实验映射、LabScript 种子、视频键 */
export const BLUEPRINTS = [
  {
    id: 'calculus', title: '高等数学',
    chapters: [
      { title: '函数、图形与数学模型', concepts: ["函数与图形","定义域与值域","数学建模"], locator: '同济高数 §1.1', keywords: ['functions', 'graphs', 'modeling', '函数', '图形'],
        labs: ['surface', 'datafit', 'quadratic'], labscript: 'x=-3:0.2:3; y=x.^2-2; plot(x,y)', videoKeys: ['calc_essence'] },
      { title: '极限与连续', concepts: ["极限逼近","无穷小比较","连续性"], locator: '同济高数 §1.3–§1.8', keywords: ['limits', 'continuity', 'limit', 'infinite', '极限', '连续'],
        labs: ['derivative', 'series'], labscript: 'h=0.01; ((1+h)^2-1)/h', videoKeys: ['calc_essence'] },
      { title: '导数与切线斜率', concepts: ["差商极限","切线斜率","瞬时变化率"], locator: '同济高数 §2.1–§3.2', keywords: ['derivatives', 'derivative', 'tangent', 'rate of change', 'velocity', '导数', '微分'],
        labs: ['derivative', 'quadratic'], labscript: 'syms x; diff(sin(x)*x^2,x)', videoKeys: ['calc_essence'] },
      { title: '导数应用：单调、极值与最优化', concepts: ["单调性","极值与最优化","凹凸性"], locator: '同济高数 §3.4–§3.7', keywords: ['applications of derivatives', 'optimization', 'extrema', 'concavity', '极值', '最值'],
        labs: ['quadratic', 'shot', 'lagrange'], labscript: 'x=-4:0.1:4; y=x.^3-6*x; [v,i]=min(y)', videoKeys: ['gradient'] },
      { title: '定积分、面积与旋转体', concepts: ["定积分","面积计算","微积分基本定理"], locator: '同济高数 §4.1–§6.2', keywords: ['integration', 'definite integral', 'area', 'volume', 'antiderivative', '积分', '面积', '体积'],
        labs: ['integral', 'revolution', 'monte'], labscript: 'x=0:0.01:2; trapz(x,x.^2)', videoKeys: ['calc_essence'] },
      { title: '积分技巧与数值求积', concepts: ["换元积分","分部积分","梯形公式与辛普森公式"], locator: '同济高数 §4.3、§7.4', keywords: ['techniques of integration', 'substitution', 'quadrature', 'simpson', '换元', '数值积分'],
        labs: ['integral', 'datafit'], labscript: 'x=0:0.02:1; simpson(exp(-x.^2),x)', videoKeys: ['calc_essence'] },
      { title: '数列、级数与幂级数', concepts: ["数列收敛","级数收敛","泰勒展开"], locator: '同济高数 §11.1–§11.5', keywords: ['sequences', 'series', 'power series', 'taylor', 'convergence', '级数', '泰勒'],
        labs: ['series', 'fourier'], labscript: 'n=1:40; partialsum=cumsum(1./n.^2)', videoKeys: ['fourier_series'] },
      { title: '多元函数、重积分与向量微积分', concepts: ["偏导数","二重积分","梯度与方向导数"], locator: '同济高数 §8.1–§10.4', keywords: ['several variables', 'multiple integration', 'vector calculus', 'gradient', 'partial', '偏导', '重积分', '向量'],
        labs: ['surface', 'double', 'vector', 'lagrange'], labscript: 'f=@(x,y) x.^2+y.^2; grad(f,[1,2])', videoKeys: ['la_essence'] },
    ],
  },
  {
    id: 'linear_algebra', title: '线性代数',
    chapters: [
      { title: '矩阵与线性方程组', concepts: ["矩阵运算","高斯消元","线性方程组"], locator: '同济线性代数 §1.2', keywords: ['matrix', 'matrices', 'systems of equations', 'gaussian', 'elimination', '矩阵', '方程组'],
        labs: ['linear', 'bridge'], labscript: 'A=[2,1;1,3]; b=[5;7]; x=A\\b', videoKeys: ['la_essence'] },
      { title: '向量空间、基与线性变换', concepts: ["向量空间","基与张成","线性变换"], locator: '同济线性代数 §3.1', keywords: ['vector space', 'linear transformation', 'basis', 'span', '向量空间', '线性变换'],
        labs: ['linear', 'vector'], labscript: 'A=[1,2;3,4]; T=A*[1;-1]', videoKeys: ['la_essence'] },
      { title: '特征值与特征向量', concepts: ["特征值","特征向量","对角化"], locator: '同济线性代数 §4.2', keywords: ['eigenvalue', 'eigenvector', 'diagonalization', 'characteristic', '特征值', '特征向量'],
        labs: ['linear', 'markov', 'mlp'], labscript: 'A=[1,2;3,4]; eig(A)', videoKeys: ['la_essence'] },
      { title: '正交投影与最小二乘', concepts: ["正交性","正交投影","最小二乘"], locator: '同济线性代数 §5.2', keywords: ['orthogonal', 'projection', 'least squares', 'inner product', '正交', '投影', '最小二乘'],
        labs: ['regression', 'datafit', 'quadratic'], labscript: 'A=[1,1;1,2;1,3]; b=[2;3;5]; p=A\\b', videoKeys: ['la_essence'] },
      { title: '二次型与正定性', concepts: ["二次型","正定性","主轴方向"], locator: '同济线性代数 §6.2', keywords: ['quadratic form', 'positive definite', 'symmetric', '二次型', '正定'],
        labs: ['quadratic', 'lagrange'], labscript: 'Q=[2,1;1,2]; eig(Q)', videoKeys: ['la_essence'] },
      { title: '矩阵分解与几何分解', concepts: ["奇异值分解","对角化","几何变换"], locator: '同济线性代数 §4.4', keywords: ['singular value', 'svd', 'decomposition', 'factorization', '分解'],
        labs: ['linear', 'mlp'], labscript: 'A=[3,1;1,3]; [U,S,V]=svd(A)', videoKeys: ['la_essence'] },
    ],
  },
  {
    id: 'probability', title: '概率论与数理统计',
    chapters: [
      { title: '随机事件与概率模型', concepts: ["随机事件","概率模型","古典概型"], locator: '概率论 §1.1', keywords: ['probability', 'random', 'sample space', 'event', '随机', '概率'],
        labs: ['monte', 'galton'], labscript: 'n=10000; x=rand(n,1); mean(x<0.5)', videoKeys: ['bayes'] },
      { title: '离散分布与二项试验', concepts: ["二项分布","离散分布","期望与方差"], locator: '概率论 §2.1', keywords: ['binomial', 'discrete', 'distribution', 'bernoulli', '二项', '分布'],
        labs: ['galton', 'buffon'], labscript: 'n=12; p=0.5; k=0:n; pdf=binopdf(k,n,p)', videoKeys: ['playlists'] },
      { title: '几何概率与蒙特卡洛实验', concepts: ["几何概率","蒙特卡洛抽样","布丰投针"], locator: '概率论 §1.6', keywords: ['geometric probability', 'monte carlo', 'pi', 'buffon', '几何概率', '投针'],
        labs: ['buffon', 'monte'], labscript: 'N=20000; x=rand(N,1); y=rand(N,1); 4*mean(x.^2+y.^2<1)', videoKeys: ['bayes'] },
      { title: '大数定律与中心极限定理', concepts: ["大数定律","中心极限定理","正态分布"], locator: '概率论 §5.1', keywords: ['central limit', 'law of large numbers', 'normal', 'sampling', '中心极限', '大数定律'],
        labs: ['clt', 'galton', 'monte'], labscript: 'N=5000; s=sum(rand(1000,N),1)/1000; hist(s,40)', videoKeys: ['playlists'] },
      { title: '条件概率与贝叶斯更新', concepts: ["条件概率","贝叶斯更新","先验与后验"], locator: '概率论 §1.4', keywords: ['conditional', 'bayes', 'prior', 'posterior', '条件概率', '贝叶斯'],
        labs: ['sir', 'markov'], labscript: 'prior=0.2; sens=0.95; fp=0.05; prior*sens/(prior*sens+(1-prior)*fp)', videoKeys: ['bayes'] },
      { title: '随机过程与马尔可夫链', concepts: ["马尔可夫链","转移矩阵","稳态分布"], locator: '概率论 §6.1', keywords: ['markov', 'stochastic process', 'transition', '马尔可夫', '转移'],
        labs: ['markov', 'sir'], labscript: 'P=[0.8,0.2;0.3,0.7]; v=[1,0]; v*P^10', videoKeys: ['bayes'] },
    ],
  },
  {
    id: 'ode_pde', title: '常微分与偏微分方程',
    chapters: [
      { title: '微分方程与变化率模型', concepts: ["微分方程","初值问题","变化率"], locator: '同济高数 §12.1', keywords: ['differential equations', 'rate of change', 'initial value', '微分方程', '变化率'],
        labs: ['ode', 'sir'], labscript: 'f=@(t,y) -0.5*y; rk4(f,0,5,1,100)', videoKeys: ['playlists'] },
      { title: '一阶方程与方向场', concepts: ["一阶方程","方向场","可分离变量"], locator: '同济高数 §12.3', keywords: ['first-order', 'slope field', 'separable', 'phase', '方向场', '一阶'],
        labs: ['ode', 'pendulum'], labscript: 'f=@(t,y) y*(1-y); euler(f,0,4,0.1,40)', videoKeys: ['playlists'] },
      { title: '二阶线性方程与简谐振动', concepts: ["二阶线性方程","简谐振动","阻尼"], locator: '同济高数 §12.7', keywords: ['second-order', 'harmonic', 'oscillation', 'spring', '振动', '二阶'],
        labs: ['pendulum', 'wave'], labscript: 'theta0=0.6; omega=1.2; plot(t,theta0*cos(omega*t))', videoKeys: ['playlists'] },
      { title: '非线性动力系统与混沌', concepts: ["非线性系统","相空间","混沌与初值敏感"], locator: '常微分方程 §4.3', keywords: ['nonlinear', 'chaos', 'lorenz', 'phase space', '非线性', '混沌'],
        labs: ['lorenz', 'pendulum'], labscript: 'sigma=10; rho=28; beta=8/3; lorenz(sigma,rho,beta)', videoKeys: ['playlists'] },
      { title: '偏微分方程：扩散、波动与量子盒', concepts: ["热传导方程","波动方程","薛定谔方程"], locator: '数学物理方程 §2.1', keywords: ['heat equation', 'wave equation', 'partial differential', 'schrodinger', '热传导', '波动方程'],
        labs: ['heat', 'wave', 'schrodinger'], labscript: 'u=heat2d(alpha=0.12,grid=256); plot(u)', videoKeys: ['fourier_transform'] },
    ],
  },
  {
    id: 'numerical_analysis', title: '数值分析',
    chapters: [
      { title: '误差、收敛性与条件数', concepts: ["误差传播","收敛阶","条件数"], locator: '数值分析 §1.1', keywords: ['error', 'convergence', 'conditioning', 'approximation', '误差', '收敛', '条件数'],
        labs: ['datafit', 'linear'], labscript: 'A=[1,1;1,1.0001]; cond(A)', videoKeys: ['la_essence'] },
      { title: '插值与曲线拟合', concepts: ["插值","最小二乘拟合","过拟合"], locator: '数值分析 §2.1', keywords: ['interpolation', 'fitting', 'polynomial', 'regression', '插值', '拟合'],
        labs: ['datafit', 'regression'], labscript: 'x=[0,1,2,3]; y=[1,3,2,5]; polyfit(x,y,2)', videoKeys: ['gradient'] },
      { title: '数值积分与求积公式', concepts: ["数值求积","梯形公式","辛普森公式"], locator: '数值分析 §4.1', keywords: ['numerical integration', 'quadrature', 'trapezoid', 'simpson', '求积', '梯形', '辛普森'],
        labs: ['integral', 'monte'], labscript: 'x=0:0.05:1; trapz(x,sin(x))', videoKeys: ['calc_essence'] },
      { title: '线性方程组的直接法与迭代法', concepts: ["高斯消元","矩阵分解","迭代法"], locator: '数值分析 §3.1', keywords: ['gaussian elimination', 'lu', 'iterative', 'matrix', '消去', '迭代'],
        labs: ['linear', 'bridge'], labscript: 'A=[4,1;1,3]; b=[1;2]; jacobi(A,b,50)', videoKeys: ['la_essence'] },
      { title: '微分方程数值解与稳定性', concepts: ["欧拉法","龙格-库塔法","数值稳定性"], locator: '数值分析 §7.1', keywords: ['euler', 'runge-kutta', 'rk4', 'stability', '步长', '稳定性'],
        labs: ['ode', 'pendulum', 'heat'], labscript: 'f=@(t,y) -2*y; euler(f,0,2,0.2,10)', videoKeys: ['playlists'] },
    ],
  },
  {
    id: 'optimization', title: '最优化方法',
    chapters: [
      { title: '极值、梯度与最速下降方向', concepts: ["梯度","极值","最速下降方向"], locator: '同济高数 §3.5', keywords: ['gradient', 'extrema', 'steepest descent', 'optimization', '梯度', '极值'],
        labs: ['quadratic', 'lagrange'], labscript: 'f=@(x) (x(1)-2)^2+(x(2)+1)^2; gradient_descent(f,[0,0])', videoKeys: ['gradient'] },
      { title: '约束优化与拉格朗日乘子', concepts: ["约束条件","拉格朗日乘子","相切条件"], locator: '同济高数 §8.6', keywords: ['lagrange', 'constraint', 'multiplier', 'kkt', '约束', '乘子'],
        labs: ['lagrange', 'quadratic'], labscript: 'syms x y lam; L=x^2+y^2+lam*(x+y-2)', videoKeys: ['gradient'] },
      { title: '最小二乘与凸优化', concepts: ["最小二乘","凸性","损失函数"], locator: '最优化方法 §2.2', keywords: ['least squares', 'convex', 'loss', 'normal equation', '凸', '损失'],
        labs: ['regression', 'datafit'], labscript: 'A=[1,1;1,2;1,3]; b=[1;2;3]; w=A\\b', videoKeys: ['la_essence'] },
      { title: '梯度下降、反向传播与神经网络', concepts: ["梯度下降","反向传播","神经网络"], locator: '最优化方法 §4.1', keywords: ['gradient descent', 'backpropagation', 'neural', 'stochastic', '反向传播', '神经网络'],
        labs: ['mlp', 'regression'], labscript: 'W=[0.2,-0.4]; lr=0.1; W=W-lr*grad(L,W)', videoKeys: ['gradient'] },
      { title: '结构优化与多目标权衡', concepts: ["结构刚度","多目标权衡","约束最优化"], locator: '最优化方法 §5.1', keywords: ['structural', 'trade-off', 'optimum', 'constraint', '结构', '权衡'],
        labs: ['bridge', 'shot', 'lagrange'], labscript: 'x=0.2:0.05:2; cost=x.^2+10./x; [m,i]=min(cost)', videoKeys: ['gradient'] },
    ],
  },
];

/** 收集源中的可匹配文本单元 */
function collectUnits(sources) {
  const units = [];
  for (const src of sources) {
    if (src.status !== 'ok') continue;
    for (let ci = 0; ci < (src.chapters || []).length; ci++) {
      const ch = src.chapters[ci];
      const sections = ch.sections || [];
      const title = ch.title || '';
      const topics = ch.topics || [];
      const overview = sections.map((s) => s.overview || s.text_snippet || '').filter(Boolean).join(' ');
      const sectionTitles = sections.map((s) => s.title || '').filter(Boolean);
      const searchable = [title, ...topics, ...sectionTitles, overview, src.text_snippet || ''].join(' ').toLowerCase();
      units.push({
        sourceId: src.id,
        sourceTitle: src.title,
        url: src.url,
        license: src.license,
        chapterIndex: ci + 1,
        chapterTitle: title,
        topics,
        sectionTitles,
        snippet: (overview || src.text_snippet || '').slice(0, 420),
        searchable,
      });
    }
    // MIT OCW 等无 chapters 的源，用简介作为单元
    if (!(src.chapters || []).length && src.text_snippet) {
      units.push({
        sourceId: src.id, sourceTitle: src.title, url: src.url, license: src.license,
        chapterIndex: 1, chapterTitle: src.title, topics: [], sectionTitles: [],
        snippet: src.text_snippet.slice(0, 420), searchable: `${src.title} ${src.text_snippet}`.toLowerCase(),
      });
    }
  }
  return units;
}

function scoreUnit(unit, keywords) {
  let score = 0;
  for (const kw of keywords) {
    const k = kw.toLowerCase();
    if (unit.chapterTitle.toLowerCase().includes(k)) score += 3;
    for (const st of unit.sectionTitles) if (st.toLowerCase().includes(k)) score += 2;
    for (const t of unit.topics) if (t.includes(kw)) score += 2;
    if (unit.snippet.toLowerCase().includes(k)) score += 1;
  }
  return score;
}

export function run() {
  if (!fs.existsSync(SOURCES)) throw new Error('pipeline/cache/sources.json 不存在，请先运行 fetch.mjs');
  const sourceData = JSON.parse(fs.readFileSync(SOURCES, 'utf8'));
  const units = collectUnits(sourceData.sources || []);
  const videoByKey = new Map(VIDEO_MAP.map((v) => [v.key, v]));

  const chapterToLabs = [];
  const evidenceByChapter = {};
  const labToChapters = Object.fromEntries(ALL_LAB_IDS.map((id) => [id, []]));

  for (const bp of BLUEPRINTS) {
    evidenceByChapter[bp.id] = [];
    for (let i = 0; i < bp.chapters.length; i++) {
      const ch = bp.chapters[i];
      const ranked = units.map((u) => ({ u, score: scoreUnit(u, ch.keywords) }))
        .filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
      const matches = ranked.slice(0, 3).map((x) => ({
        sourceId: x.u.sourceId,
        chapterTitle: x.u.chapterTitle,
        score: x.score,
        sectionTitles: x.u.sectionTitles.slice(0, 4),
        topics: x.u.topics.slice(0, 6),
        snippet: x.u.snippet,
        url: x.u.url,
        license: x.u.license,
      }));
      const chapters = bp.chapters;
      const entry = {
        courseId: bp.id,
        chapterIndex: i + 1,
        title: ch.title,
        concepts: ch.concepts,
        locator: ch.locator,
        labs: ch.labs,
        labscript: ch.labscript,
        videoKeys: ch.videoKeys,
        keywords: ch.keywords,
        evidenceCount: matches.length,
        bestScore: matches[0]?.score || 0,
      };
      chapterToLabs.push(entry);
      evidenceByChapter[bp.id].push({ chapterIndex: i + 1, title: ch.title, matches });
      for (const lab of ch.labs) {
        if (!labToChapters[lab]) labToChapters[lab] = [];
        labToChapters[lab].push({ courseId: bp.id, chapterIndex: i + 1, title: ch.title });
      }
    }
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    labIds: LAB_IDS,
    gpuLabIds: GPU_LAB_IDS,
    allLabIds: ALL_LAB_IDS,
    videoMap: VIDEO_MAP,
    blueprints: BLUEPRINTS,
    chapterToLabs,
    labToChapters,
    evidenceByChapter,
    stats: {
      courses: BLUEPRINTS.length,
      chapters: chapterToLabs.length,
      matchedUnits: units.length,
      chaptersWithEvidence: chapterToLabs.filter((x) => x.evidenceCount > 0).length,
      videoLinks: VIDEO_MAP.length,
    },
  };
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`[map] chapters=${payload.stats.chapters} withEvidence=${payload.stats.chaptersWithEvidence}/${payload.stats.chapters} units=${units.length} videoLinks=${VIDEO_MAP.length}`);
  return payload;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run();
}
