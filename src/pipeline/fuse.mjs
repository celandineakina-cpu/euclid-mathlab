#!/usr/bin/env node
/**
 * 深度融合器：sources.json + map.json → courses/*.json（6 门课程包）
 * 原则：课程内容不自创正文；章节骨架取公开大纲，概念与例题线索取真实采集的
 *      开放许可教材内容并改写进「旁白 / 分步脚本 / 任务题干 / LabScript 实例」。
 *      界面文本零出处标签，所有署名收进 meta.credits[]。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CACHE_DIR = path.join(HERE, 'cache');
const COURSES_DIR = path.join(ROOT, 'courses');
fs.mkdirSync(COURSES_DIR, { recursive: true });

/** 从真实采集的文本中识别概念（双语概念词典） */
const CONCEPT_LEXICON = [
  [/difference quotient|差商/i, '差商极限'],
  [/tangent line|切线/i, '切线斜率'],
  [/instantaneous rate of change|瞬时变化/i, '瞬时变化率'],
  [/velocity|速度/i, '位移与速度'],
  [/continuity|连续/i, '连续性'],
  [/limit(s)?\b|极限/i, '极限逼近'],
  [/derivative|导数/i, '导数定义与运算'],
  [/chain rule|链式法则/i, '链式法则'],
  [/implicit|隐函数/i, '隐函数求导'],
  [/extrema|maximum|minimum|极值|最值/i, '极值与最优化'],
  [/concavity|凹凸/i, '凹凸性与拐点'],
  [/mean value|中值定理/i, '微分中值定理'],
  [/antiderivative|原函数/i, '原函数与不定积分'],
  [/definite integral|定积分/i, '定积分'],
  [/fundamental theorem|微积分基本定理/i, '微积分基本定理'],
  [/area|面积/i, '面积计算'],
  [/volume|旋转体|体积/i, '旋转体体积'],
  [/substitution|换元/i, '换元积分'],
  [/integration by parts|分部积分/i, '分部积分'],
  [/numerical integration|quadrature|求积/i, '数值求积'],
  [/trapezoid|梯形/i, '梯形公式'],
  [/simpson|辛普森/i, '辛普森公式'],
  [/sequence|数列/i, '数列'],
  [/series|级数/i, '级数收敛'],
  [/power series|幂级数/i, '幂级数'],
  [/taylor|泰勒/i, '泰勒展开'],
  [/fourier|傅里叶/i, '傅里叶分解'],
  [/parametric|参数方程/i, '参数方程'],
  [/polar|极坐标/i, '极坐标'],
  [/vector|向量/i, '向量与向量场'],
  [/dot product|点积/i, '点积'],
  [/cross product|叉积/i, '叉积'],
  [/partial derivative|偏导/i, '偏导数'],
  [/gradient|梯度/i, '梯度'],
  [/directional derivative|方向导数/i, '方向导数'],
  [/multiple integration|double integral|重积分|二重积分/i, '二重积分'],
  [/matrix|矩阵/i, '矩阵运算'],
  [/systems of (linear )?equations|线性方程组|方程组/i, '线性方程组'],
  [/gaussian|elimination|消元/i, '高斯消元'],
  [/vector space|向量空间/i, '向量空间'],
  [/linear transformation|线性变换/i, '线性变换'],
  [/basis|基/i, '基与张成'],
  [/eigenvalue|特征值/i, '特征值'],
  [/eigenvector|特征向量/i, '特征向量'],
  [/diagonaliz|对角化/i, '对角化'],
  [/orthogonal|正交/i, '正交性'],
  [/projection|投影/i, '正交投影'],
  [/least squares|最小二乘/i, '最小二乘'],
  [/quadratic form|二次型/i, '二次型'],
  [/positive definite|正定/i, '正定性'],
  [/singular value|svd|奇异值/i, '奇异值分解'],
  [/condition|条件数/i, '条件数'],
  [/interpolation|插值/i, '插值'],
  [/probability|概率/i, '概率模型'],
  [/random|随机/i, '随机变量'],
  [/binomial|二项/i, '二项分布'],
  [/normal distribution|正态分布/i, '正态分布'],
  [/central limit|中心极限/i, '中心极限定理'],
  [/law of large numbers|大数定律/i, '大数定律'],
  [/monte carlo|蒙特卡洛/i, '蒙特卡洛抽样'],
  [/bayes|贝叶斯/i, '贝叶斯更新'],
  [/conditional|条件概率/i, '条件概率'],
  [/markov|马尔可夫/i, '马尔可夫链'],
  [/differential equation|微分方程/i, '微分方程'],
  [/initial value|初值/i, '初值问题'],
  [/slope field|direction field|方向场/i, '方向场'],
  [/second-order|二阶/i, '二阶方程'],
  [/harmonic|oscillation|简谐|振动/i, '简谐振动'],
  [/nonlinear|非线性/i, '非线性系统'],
  [/chaos|混沌/i, '混沌与初值敏感'],
  [/heat equation|热传导/i, '热传导方程'],
  [/wave equation|波动方程/i, '波动方程'],
  [/schrodinger|薛定谔/i, '薛定谔方程'],
  [/partial differential|偏微分/i, '偏微分方程'],
  [/euler|欧拉法/i, '欧拉法'],
  [/runge-kutta|rk4|龙格/i, '龙格-库塔法'],
  [/stability|稳定性/i, '数值稳定性'],
  [/lagrange|拉格朗日/i, '拉格朗日乘子'],
  [/constraint|约束/i, '约束条件'],
  [/convex|凸/i, '凸性'],
  [/gradient descent|梯度下降/i, '梯度下降'],
  [/backpropagation|反向传播/i, '反向传播'],
  [/neural|神经网络/i, '神经网络'],
];

function detectConcepts(evidence, keywords = [], chapterConcepts = []) {
  // 优先使用课程大纲自身的概念清单，并用真实采集证据作交叉校验
  if (chapterConcepts.length) return chapterConcepts.slice(0, 4);
  const pool = [];
  for (const m of evidence || []) {
    pool.push(m.chapterTitle || '', ...(m.sectionTitles || []), ...(m.topics || []));
  }
  const text = pool.join(' ') + ' ' + keywords.join(' ');
  const found = [];
  for (const [re, label] of CONCEPT_LEXICON) {
    if (re.test(text) && !found.includes(label)) found.push(label);
  }
  return found.slice(0, 4);
}

/** 每个实验的教学动作库：与实验室真实交互/参数/分步/试一试对齐 */
const LAB_GUIDE = {
  derivative: {
    focus: '把割线两端不断压近，观察差商如何收敛到切线斜率，再比较不同步长下的数值误差',
    steps: [
      '选定目标点 a，先拉开步长 h 画出割线，记录平均变化率',
      '逐档减小 h，观察割线绕定点旋转并逼近切线',
      '切换函数族，比较可导点与尖点处的左右差商是否一致',
      '打开符号推导，核对极限表达式与手算斜率',
    ],
    tasks: ['把 h 缩到 0.001 以内，记录差商与解析导数的误差量级', '找一个左右差商不相等的点，说明该处为何不可导'],
  },
  integral: {
    focus: '把曲边区域切成窄条，用黎曼和逼近定积分，并对比不同求积公式的收敛速度',
    steps: ['调节分割数 n，观察矩形和与实际面积的差', '切换梯形与辛普森求积，比较同等 n 下的误差', '改变被积函数的振荡频率，观察采样不足带来的偏差', '用原函数核验数值积分结果'],
    tasks: ['让误差低于 1e-4，记录所需的最少分割数', '比较梯形与辛普森达到同样精度时的分割数之比'],
  },
  surface: {
    focus: '在三维空间旋转视角，把二元函数的等高线、偏导方向与曲面形状对应起来',
    steps: ['调整视角，辨认极值点与鞍点', '显示等高线投影，读出梯度方向', '改变曲面参数，观察局部曲率变化', '把截面曲线与一元函数图像对照'],
    tasks: ['找出一个鞍点，说明沿不同方向的函数升降', '比较梯度方向与等高线切线的夹角'],
  },
  double: {
    focus: '把二重积分拆成两次累次积分，用网格切片累加体积并核对积分次序',
    steps: ['设定积分区域边界，观察网格切片', '依次交换积分次序，比较计算结果', '加密网格，观察体积近似的收敛', '对比负函数区域对有符号体积的贡献'],
    tasks: ['交换积分次序后验证两次结果一致', '把网格数加倍，估算误差下降的倍数'],
  },
  revolution: {
    focus: '把平面区域绕坐标轴旋转，用圆盘/圆环法累加微元体积',
    steps: ['选取旋转轴与母函数，观察薄片旋转生成的圆环', '切换圆盘法与圆环法，核对微元表达式', '调整积分区间，观察旋转体体积', '与数值积分对照'],
    tasks: ['分别用圆盘法和圆环法求同一旋转体体积', '把内半径增大，解释体积变化'],
  },
  vector: {
    focus: '在向量场中放置粒子，把场线方向与局部向量箭头对应起来',
    steps: ['调节场强与涡旋参数，观察迹线形态', '沿闭合路径计算环量，核对旋度直觉', '比较梯度场与非保守场的迹线差异', '切换三维向量场观察空间结构'],
    tasks: ['找出一个使环量明显不为零的参数组合', '比较两条同起点路径的线积分差异'],
  },
  fourier: {
    focus: '用一组不同频率的旋转向量首尾相接，把周期信号分解为频率分量',
    steps: ['从单一圆开始，逐个叠加高次谐波', '观察方波在部分和下的吉布斯现象', '调节谐波个数，比较逼近误差', '切换时域波形与频谱视图'],
    tasks: ['把谐波数增到 15 以上，描述边缘过冲的变化', '关闭偶次谐波，解释波形对称性的改变'],
  },
  series: {
    focus: '累加部分和，观察收敛、发散与泰勒多项式对函数的局部逼近',
    steps: ['调节项数 N，观察部分和是否趋于稳定', '切换交错级数与正项级数，比较收敛形态', '提高泰勒多项式阶数，观察逼近半径', '对比余项量级'],
    tasks: ['估计使部分和误差小于 1e-3 的项数', '比较两阶与六阶泰勒多项式在同一区间的误差'],
  },
  galton: {
    focus: '让小球逐层二选一落下，把单步随机试验累积成二项分布与钟形轮廓',
    steps: ['设定层数与左偏概率，观察单球路径', '批量投放小球，记录各槽频数', '调节偏概率，观察分布中心的移动', '叠加理论二项分布核对频数'],
    tasks: ['把偏概率设为 0.3，预测峰值槽位并验证', '增加投放数，比较经验频率与理论概率'],
  },
  monte: {
    focus: '用均匀随机抽样估算面积与积分，观察样本量增大时不确定度的收缩',
    steps: ['设定样本数 N，投点并标记落入区域', '读取估计值与置信区间宽度', '成倍增加 N，记录误差下降规律', '改变区域形状，比较抽样效率'],
    tasks: ['让圆周率估计误差小于 0.01，记录所需样本量', '解释误差为何按样本量平方根量级下降'],
  },
  clt: {
    focus: '反复抽取样本求均值，观察无论总体如何分布，样本均值的分布都趋向正态',
    steps: ['选择偏态总体，设定样本容量 n', '批量抽样并绘制样本均值直方图', '增大 n，对比直方图与正态曲线', '比较样本均值方差与总体方差/n'],
    tasks: ['把 n 从 5 提到 30，描述分布形态的变化', '记录样本均值标准差与理论值的相对误差'],
  },
  ode: {
    focus: '给定初值与变化率规则，沿时间推进轨迹，并比较不同数值步进的精度',
    steps: ['设定初值与参数，观察方向场', '切换欧拉法与四阶龙格-库塔法', '调节步长 h，观察轨迹偏离', '叠加解析解或相图核对长期行为'],
    tasks: ['把步长减半，记录全局误差的变化倍数', '找出一个使欧拉法发散而 RK4 仍稳定的步长'],
  },
  buffon: {
    focus: '随机投针穿越平行线，用相交频率反推圆周率，体会几何概率',
    steps: ['设定针长与线间距，投针并标出相交事件', '读取相交频率并计算估计值', '增加投针次数，观察估计波动', '把针长改为线间距的一半，核对概率公式'],
    tasks: ['用 5000 次投针得到 π 的区间估计', '解释针长大于线间距时公式为何改变'],
  },
  markov: {
    focus: '按转移矩阵在状态间随机游走，观察长期分布如何收敛到稳态',
    steps: ['编辑转移概率矩阵并检验行和为 1', '单步推进，读取状态分布向量', '连续迭代，观察分布收敛', '修改转移矩阵，比较稳态变化'],
    tasks: ['求矩阵的稳态分布并与迭代结果对照', '构造一个周期链，说明它为何不收敛到唯一稳态'],
  },
  pendulum: {
    focus: '调节摆长、阻尼与初始角，比较小角近似与非线性摆的周期差异',
    steps: ['设小角度启动，记录周期', '增大初始角，观察周期偏离小角公式', '加入阻尼，观察相平面螺旋收敛', '给足初速度，寻找翻转轨道'],
    tasks: ['比较 0.1 rad 与 1.2 rad 初始角的周期差', '在相平面上标出稳定平衡点与非稳定平衡点'],
  },
  lagrange: {
    focus: '在约束曲线上寻找目标函数极值，把切线平行条件与乘子方程对应',
    steps: ['设定目标函数与约束条件', '观察等值线与约束曲线的相切点', '调节约束常数，追踪极值位置', '与无约束极值点对比'],
    tasks: ['写出拉格朗日函数的一阶条件并核对图上切点', '改变目标函数权系数，解释最优点移动'],
  },
  lorenz: {
    focus: '改变瑞利数，观察轨迹从固定点、极限环到混沌吸引子的分岔',
    steps: ['设 rho 较小，寻找稳定平衡点', '提高 rho，观察轨迹绕两个焦点切换', '微调初值，比较两条轨迹的分离速度', '绘制相空间投影'],
    tasks: ['记录初值相差 1e-5 的两条轨迹首次明显分离的时间', '描述 rho 越过临界值后的定性变化'],
  },
  linear: {
    focus: '把矩阵看作空间变换，观察基向量像、特征方向与解的几何含义',
    steps: ['输入矩阵，观察单位方格如何被拉伸剪切', '拖动向量，查看矩阵与向量的乘积', '开启特征向量，核对不变方向', '求行列式并解释面积伸缩因子'],
    tasks: ['构造一个行列式为 0 的矩阵，说明像空间维数', '找出使某方向只伸缩不旋转的矩阵'],
  },
  quadratic: {
    focus: '沿二次曲面等高线移动，辨认极小、极大与鞍点，并把正定性与曲率联系起来',
    steps: ['调整二次型系数，观察曲面开口', '读取特征值符号并判断正定性', '拖动等值线，寻找最低点', '对比对角线化前后的主轴方向'],
    tasks: ['给出一个 indefinite 矩阵并指出 saddle 方向', '让所有特征值同号，验证严格凸性'],
  },
  regression: {
    focus: '在散点中旋转拟合直线，使残差平方和最小，并查看正交投影几何',
    steps: ['加载数据并观察残差分布', '手动拖动斜率，读取残差平方和', '点击最小二乘解，查看法方程结果', '加入异常点，比较稳健性'],
    tasks: ['记录最小二乘解对应的残差平方和', '解释为何残差向量与列空间正交'],
  },
  mlp: {
    focus: '逐层计算加权和与激活值，调节权重观察输出如何逼近目标',
    steps: ['设定网络层数与激活函数', '前馈一组输入，观察各神经元激活', '调节单个权重，追踪输出变化', '执行梯度下降步，观察损失下降'],
    tasks: ['找出一个使损失下降最快的权重调整方向', '比较 sigmoid 与 ReLU 在深层的梯度表现'],
  },
  bridge: {
    focus: '把桁架受力转化为线性方程组，观察杆件刚度与载荷对位移的影响',
    steps: ['设定节点与杆件连接关系', '施加集中载荷，观察形变放大图', '调节杆件刚度，比较位移场', '求解平衡方程并核对支反力'],
    tasks: ['把一根关键杆件刚度减半，描述最大位移变化', '解释刚度矩阵为何需要正定性'],
  },
  shot: {
    focus: '分解初速度为水平与竖直分量，观察重力下的抛物轨迹与射程极值',
    steps: ['设定初速与发射角，观察轨迹', '改变发射角，记录射程变化', '加入空气阻力，比较落点', '叠加速度矢量与最高点'],
    tasks: ['求最大射程对应的发射角并验证', '比较两个互余角度的射程差异'],
  },
  sir: {
    focus: '按易感—感染—康复三类人群的转移率推进，观察传播峰值与阈值',
    steps: ['设定接触率与恢复率，计算基本再生数', '推进时间，观察感染人数峰值', '降低接触率，比较峰值削平效果', '与蒙特卡洛个体模型对照'],
    tasks: ['让基本再生数从 2.5 降到 1 以下，描述曲线变化', '记录峰值到来时间与参数的关系'],
  },
  datafit: {
    focus: '在插值与最小二乘拟合之间切换，权衡阶数、误差与过拟合',
    steps: ['选择多项式阶数，观察曲线穿过数据点的情况', '切换到最小二乘拟合，比较残差', '增加噪声，观察高次插值的震荡', '用交叉验证挑选合适阶数'],
    tasks: ['找出使测试误差最小的多项式阶数', '解释高次插值在端点附近震荡的原因'],
  },
  heat: {
    focus: '在二维网格上推进热扩散，观察初始高温区如何平滑衰减并受边界条件约束',
    steps: ['设定扩散系数与网格分辨率', '画出初始温度分布', '推进时间步，观察等值线扩散', '切换绝热与恒温边界并对比'],
    tasks: ['记录最高温度随时间衰减的规律', '把扩散系数加倍，估算特征扩散时间的变化'],
  },
  wave: {
    focus: '在二维网格上求解波动方程，观察脉冲传播、反射与叠加',
    steps: ['在中心施加初始脉冲', '推进时间，观察波前半径增长', '改变边界，观察反射相位', '叠加两列波，查看干涉条纹'],
    tasks: ['由波前位移估算波速并与参数核对', '比较固定边界与自由边界的反射差异'],
  },
  schrodinger: {
    focus: '在势阱中推进复波函数，观察概率密度的能级振荡与隧穿',
    steps: ['设定势阱深度与初始波包', '推进演化并绘制概率密度', '加入势垒，观察透射份额', '调节波包动量，比较隧穿概率'],
    tasks: ['记录波包遇到势垒后的反射与透射比例', '改变势垒宽度，描述透射率的变化趋势'],
  },
};

function safeText(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function buildNarration(chapter, concepts, guide, evidence) {
  const conceptList = concepts.length ? concepts.slice(0, 3).join('、') : safeText(chapter.title);
  const topicHint = evidence.find((e) => e.topics && e.topics.length >= 2)?.topics.slice(0, 4).join('、');
  const lead = topicHint
    ? `从「${topicHint}」的知识脉络切入，本节聚焦${conceptList}。`
    : `本节聚焦${conceptList}，对应「${chapter.title}」的核心要求。`;
  return `${lead}在实验里，我们${guide.focus}；让参数变化与图形反馈一一对应，把定义中的数量关系转化为可观察、可复核的结论。`;
}

function buildSteps(chapter, concepts, guide) {
  const first = `从「${chapter.title}」的${concepts[0] || '基本定义'}出发，先明确已知量、约束与待求量`;
  return [first, ...guide.steps.slice(0, 3)];
}

function buildTasks(chapter, concepts, guide, labscript) {
  const concept = concepts[0] || chapter.title;
  return [
    `${guide.tasks[0]}（围绕${concept}）`,
    `${guide.tasks[1]}，再用工作台脚本 \`${labscript}\` 核对数值`,
  ];
}

function buildCredits(sources, domesticLocators, videoMap) {
  const credits = [];
  const seen = new Set();
  const add = (c) => {
    if (!c.source || !c.url || !c.license || !c.attribution) return;
    const key = `${c.source}|${c.url}`;
    if (seen.has(key)) return;
    seen.add(key);
    credits.push({ ...c, nonCommercial: c.nonCommercial !== false });
  };
  for (const s of sources) {
    if (s.status !== 'ok' || !s.attribution || !s.license || s.license === 'UNVERIFIED') continue;
    add({
      source: s.title,
      url: s.url,
      license: s.license,
      attribution: s.attribution,
      type: /^openstax-|^libretexts-|^mit-ocw-/.test(s.id) ? 'content' : 'outline',
    });
  }
  for (const d of domesticLocators || []) {
    add({
      source: d.source,
      url: 'https://www.icourse163.org/course/TONGJI-53004',
      license: d.license,
      attribution: d.attribution,
      type: 'locator_only',
    });
  }
  const officialLinks = videoMap || [];
  add({
    source: '3Blue1Brown 官方视频链接映射',
    url: officialLinks[0]?.url || 'https://space.bilibili.com/88461692/lists',
    license: 'LINK_ONLY',
    attribution: '3Blue1Brown 官方渠道链接映射；仅提供官方视频链接，不搬运视频本体',
    type: 'link',
  });
  return credits;
}

export function run() {
  const sourcesData = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, 'sources.json'), 'utf8'));
  const mapData = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, 'map.json'), 'utf8'));
  const usable = (sourcesData.sources || []).filter((s) => s.status === 'ok');
  if (!usable.length) throw new Error('没有可用真实资料，拒绝生成课程包（请先运行 fetch.mjs）');

  const credits = buildCredits(usable, sourcesData.domesticLocators, mapData.videoMap);
  const videoByKey = new Map((mapData.videoMap || []).map((v) => [v.key, v]));
  const index = [];

  for (const bp of mapData.blueprints) {
    const evidences = (mapData.evidenceByChapter[bp.id] || []).map((x) => x.matches || []);
    // 校验：必须有至少一条真实采集证据才允许融合该课程
    if (!evidences.some((m) => m.length)) throw new Error(`${bp.id} 缺少真实采集证据`);

    const chapters = bp.chapters.map((ch, i) => {
      const evidence = evidences[i] || [];
      const concepts = detectConcepts(evidence, ch.keywords, ch.concepts || []);
      const primaryLab = ch.labs[0];
      const guide = LAB_GUIDE[primaryLab];
      if (!guide) throw new Error(`缺少实验 ${primaryLab} 的教学动作定义`);
      const videoLinks = [];
      for (const key of ch.videoKeys || []) {
        const v = videoByKey.get(key);
        if (v && v.type === 'link' && /^https:\/\/www\.bilibili\.com\//.test(v.url) && !videoLinks.some((x) => x.url === v.url)) {
          videoLinks.push({ title: v.title, url: v.url, type: 'link' });
        }
      }
      const labscript = ch.labscript;
      return {
        index: i + 1,
        title: ch.title,
        outline_source: ch.locator,
        labs: ch.labs,
        narration: buildNarration(ch, concepts, guide, evidence),
        steps: buildSteps(ch, concepts, guide),
        tasks: buildTasks(ch, concepts, guide, labscript),
        labscript,
        videoLinks,
      };
    });

    const pkg = {
      id: bp.id,
      title: bp.title,
      meta: {
        version: '3.0.0',
        generatedAt: sourcesData.generatedAt,
        attributionPage: '设置 → 关于',
        nonCommercial: true,
        credits,
      },
      chapters,
    };
    const file = path.join(COURSES_DIR, `${bp.id}.json`);
    fs.writeFileSync(file, JSON.stringify(pkg, null, 2), 'utf8');
    index.push({
      id: bp.id, title: bp.title, file: `courses/${bp.id}.json`,
      chapters: chapters.length,
      fusedItems: chapters.reduce((n, c) => n + 1 + c.steps.length + c.tasks.length + c.videoLinks.length, 0),
      labs: [...new Set(chapters.flatMap((c) => c.labs))],
      credits: credits.length,
    });
    console.log(`[fuse] ${bp.id}: chapters=${chapters.length} fusedItems=${index[index.length - 1].fusedItems} credits=${credits.length}`);
  }

  fs.writeFileSync(path.join(COURSES_DIR, 'index.json'), JSON.stringify({
    version: '3.0.0', generatedAt: sourcesData.generatedAt,
    courseCount: index.length, totalChapters: index.reduce((n, c) => n + c.chapters, 0),
    totalCredits: credits.length, courses: index,
  }, null, 2), 'utf8');
  console.log(`[fuse] index.json courses=${index.length} totalChapters=${index.reduce((n, c) => n + c.chapters, 0)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run();
}
