import { DifficultyType, HintLevel, MathTask, StageId } from '../types/experiment';

export const PROMPT_VERSION = 'AI-MathLab-Prompt-v1.0.0';
export const DEFAULT_MODEL_VERSION = 'gemini-4-hydrogen';

export const STAGES: {
  id: StageId;
  title: string;
  shortTitle: string;
  researchPurpose: string;
  aiStatusNote: string;
}[] = [
  {
    id: 1,
    title: '阶段一：独立理解与初步作答',
    shortTitle: '1. 独立理解',
    researchPurpose: '记录AI介入之前学生的原始思考状态与初始理解。',
    aiStatusNote: '独立思考阶段（AI辅助锁定）',
  },
  {
    id: 2,
    title: '阶段二：问题分析与策略选择',
    shortTitle: '2. 策略选择',
    researchPurpose: '记录学生如何分析条件、形成策略，以及AI如何参与策略形成。',
    aiStatusNote: '可申请受控AI渐进式提示',
  },
  {
    id: 3,
    title: '阶段三：数学推理与过程求解',
    shortTitle: '3. 数学推理',
    researchPurpose: '记录学生推导证明过程，以及是否采纳、修改或拒绝AI建议。',
    aiStatusNote: '可申请受控AI渐进式提示',
  },
  {
    id: 4,
    title: '阶段四：验证与反思',
    shortTitle: '4. 验证反思',
    researchPurpose: '记录学生是否对自身与AI的数学结论进行系统检查与反例验证。',
    aiStatusNote: 'AI仅提供检查提问，不直接判对错',
  },
  {
    id: 5,
    title: '阶段五：独立提交与总结',
    shortTitle: '5. 独立提交',
    researchPurpose: '关闭AI辅助后独立提交最终解答，对比AI介入前后的思路变化。',
    aiStatusNote: '独立提交阶段（AI辅助关闭）',
  },
];

export const DIFFICULTY_OPTIONS: {
  id: DifficultyType;
  label: string;
  description: string;
}[] = [
  {
    id: 'understand_conditions',
    label: '我还没有理解题目条件',
    description: '对已知符号、隐含约束或题目目标仍不明确',
  },
  {
    id: 'analyze_relations',
    label: '我不知道如何分析条件之间的关系',
    description: '难以把已知信息转化为公式、命题或性质关联',
  },
  {
    id: 'choose_condition',
    label: '我不知道应该选择哪个条件或路径',
    description: '面对多个开放选项，难以判断相容性或可行性',
  },
  {
    id: 'stuck_derivation',
    label: '我知道思路，但不会继续推导或证明',
    description: '局部代数变形、放缩、求导或构造环节卡壳',
  },
  {
    id: 'verify_conclusion',
    label: '我想检查自己的结论是否成立',
    description: '需要核验存在性、边界条件、逻辑完整性或反例',
  },
];

export const HINT_LEVELS: {
  level: HintLevel;
  name: string;
  strengthLabel: string;
  summary: string;
  example: string;
}[] = [
  {
    level: 1,
    name: '一级：思维启发',
    strengthLabel: '最弱提示',
    summary: '不提供具体数学结论，帮助明确当前的思考切入点与核心问题。',
    example: '“你现在需要先判断三个条件之间的相容性，还是先找出已知角与边的关系？”',
  },
  {
    level: 2,
    name: '二级：知识与关系提示',
    strengthLabel: '轻度提示',
    summary: '提醒可能使用的数学定义、定理、公式或结构转化方法。',
    example: '“可以尝试利用正弦定理与余弦定理，将角的关系转化为三边之间的比例关系。”',
  },
  {
    level: 3,
    name: '三级：解题路径提示',
    strengthLabel: '中度提示',
    summary: '结合学生当前已有作答，给出尚未完成的推理方向框架。',
    example: '“把已知边角比例代入余弦定理后，分析第三边与前两边的定量关系，再检验所选条件。”',
  },
  {
    level: 4,
    name: '四级：局部推理辅助',
    strengthLabel: '最强提示',
    summary: '协助推进当前卡住的一个局部步骤，但仍要求学生自主完成剩余证明与验证。',
    example: '“若已推得边 $a$ 与 $b$ 的关系，结合 $C=\\frac{\\pi}{6}$ 可得 $c$ 与 $b$ 的关系；请你据此检验所选条件是否矛盾。”',
  },
];

export const MATH_TASKS: MathTask[] = [
  {
    id: 'gaokao-2020-new1-q17',
    code: 'T1',
    title: '2020年新高考 I 卷 第17题',
    shortTitle: '2020新高考 I 卷17题',
    domain: '三角函数与解三角形',
    problemFeature: '条件选择与问题补充',
    coreActivity: '分析不同补充条件，推导边角关系并检验三角形是否存在',
    aiSupportFocus: '条件分析、边角关系推导、三角形存在性检验',
    taskVersion: '2020-N1-17-v1',
    stemLatex:
      '在下面三个条件中任选一个，补充在问题横线处。若问题中的三角形存在，求 $c$ 的值；若问题中的三角形不存在，说明理由。\n\n**问题**：是否存在 $\\triangle ABC$，它的内角 $A, B, C$ 的对边分别为 $a, b, c$，且满足\n$$\\sin A = \\sqrt{3}\\sin B, \\quad C = \\frac{\\pi}{6}, \\quad \\underline{\\qquad\\qquad} \\text{？}$$',
    conditionPrompt: '请从下列三个条件中选择 1 个进行补充与分析：',
    selectionMode: 'single',
    conditions: [
      { id: 'cond_1', label: '条件①', latex: 'ac = \\sqrt{3}' },
      { id: 'cond_2', label: '条件②', latex: 'c\\sin A = 3' },
      { id: 'cond_3', label: '条件③', latex: 'c = \\sqrt{3}b' },
    ],
    aiAllowed: [
      '帮助学生识别题目中已知的正弦比例关系与角 $C$ 的信息',
      '引导学生利用正弦定理和余弦定理建立三边之间的数量关系',
      '引导学生逐一分析不同补充条件的数学意义',
      '提醒学生检查三角形的内角和、边长为正以及条件相容性',
    ],
    aiProhibited: [
      '一开始就直接告诉学生应该选择哪一个条件',
      '直接宣告条件③对应的三角形不存在或直接给出 $c$ 的最终数值',
      '生成完整的标准解答过程替学生完成推导',
    ],
    verificationChecklist: [
      '已检查由 $\\sin A=\\sqrt{3}\\sin B$ 与 $C=\\frac{\\pi}{6}$ 导出的三边比例或内角值',
      '已验证所选补充条件是否与已知边角关系相容（无矛盾）',
      '若三角形存在，已验证 $a,b,c>0$、满足两边之和大于第三边且 $A+B+C=\\pi$',
      '若三角形不存在，已给出明确的矛盾依据',
    ],
    rubricAnchors: {
      understanding: {
        score0: '未识别 $\\sin A=\\sqrt{3}\\sin B$ 与 $C=\\frac{\\pi}{6}$ 的约束，或忽略“判断存在性”要求。',
        score2: '理解部分已知条件与需任选一条件，但未意识到已知条件已隐含固定边角比例。',
        score4: '完整准确理解已知边角条件、开放选择任务及“存在求值 / 不存在说明理由”的双重目标。',
      },
      strategy: {
        score0: '随机选择条件，无任何数学分析依据。',
        score2: '能选择某个条件并尝试套用公式，但未说明为何选择该条件或未预判相容性。',
        score4: '先基于正/余弦定理确立边角结构，再有理有据地选择条件并规划存在性检验路径。',
      },
      reasoning: {
        score0: '推导中断或定理使用错误（如误用角直接代替边）。',
        score2: '能用正弦定理得到 $a=\\sqrt{3}b$，但在求 $c$ 或确定角 $A,B$ 过程中存在计算或逻辑缺漏。',
        score4: '严密推得 $c=b$ 及 $A=\\frac{2\\pi}{3}, B=\\frac{\\pi}{6}$，并准确完成所选条件下的求解或矛盾证明。',
      },
      verification: {
        score0: '得出数值或结论后完全未做存在性与相容性检验。',
        score2: '简单核对了边长为正，但未验证内角和或未检查与已知条件是否冲突。',
        score4: '系统检验了三角形存在条件（边角关系、内角和、正数性及条件相容性）。',
      },
      expression: {
        score0: '步骤混乱、符号混用，无法辨认所选条件与结论。',
        score2: '主要步骤可见，但缺少文字说明、所选条件标注或关键衔接。',
        score4: '明确标注所选条件，公式推导规范，逻辑连贯清晰。',
      },
    },
  },
  {
    id: 'gaokao-2021-jia-sci-q18',
    code: 'T2',
    title: '2021年全国甲卷理科 第18题',
    shortTitle: '2021全国甲卷理18题',
    domain: '数列与逻辑证明',
    problemFeature: '条件选择与命题证明',
    coreActivity: '在三个命题中选取两个作为已知条件，严密证明剩余命题成立',
    aiSupportFocus: '命题逻辑关系分析、等差数列定义辨析、证明完整性审查',
    taskVersion: '2021-JIA-18-v1',
    stemLatex:
      '已知数列 $\\{a_n\\}$ 的各项均为正数，记 $S_n$ 为 $\\{a_n\\}$ 的前 $n$ 项和。从下面 ①②③ 中选取**两个**作为条件，证明另外一个成立。\n\n$$\\text{① 数列 } \\{a_n\\} \\text{ 是等差数列；} \\qquad \\text{② 数列 } \\{\\sqrt{S_n}\\} \\text{ 是等差数列；} \\qquad \\text{③ } a_2 = 3a_1\\text{。}$$',
    conditionPrompt: '请从下列三个命题中选择 2 个作为已知条件（剩余 1 个为待证结论）：',
    selectionMode: 'pair',
    conditions: [
      { id: 'prop_1', label: '命题①', latex: '\\text{数列 } \\{a_n\\} \\text{ 是等差数列}' },
      { id: 'prop_2', label: '命题②', latex: '\\text{数列 } \\{\\sqrt{S_n}\\} \\text{ 是等差数列}' },
      { id: 'prop_3', label: '命题③', latex: 'a_2 = 3a_1' },
    ],
    aiAllowed: [
      '帮助学生明确三个命题各自的代数表达式及“各项均为正数”的作用',
      '引导学生分析所选两个已知命题与目标命题之间的推理桥梁（如 $a_n = S_n - S_{n-1}$）',
      '提醒学生回顾等差数列的定义（含公差为常数、对所有正整数 $n$ 成立）',
      '在学生完成初步证明后，提出关于 $n=1$ 检验或开方符号的逻辑审查问题',
    ],
    aiProhibited: [
      '直接替学生决定选哪两个命题最简单',
      '直接生成完整证明过程',
      '忽略 $n=1$ 或忽略正数条件而把不充分推理包装成完整证明',
    ],
    verificationChecklist: [
      '已明确写出哪两个命题为已知、哪一个为待证结论',
      '已利用“数列各项均为正数”（$a_n>0, S_n>0$）保证开方和约分合法',
      '若用到 $a_n = S_n - S_{n-1} (n \\ge 2)$，已单独验证 $n=1$ 是否满足通项公式',
      '证明等差数列时，已验证相邻项之差为与 $n$ 无关的常数（而非仅验前几项）',
    ],
    rubricAnchors: {
      understanding: {
        score0: '未能区分已知条件与待证结论，或误解 $\\{\\sqrt{S_n}\\}$ 是等差数列的含义。',
        score2: '明确了选二证一任务，但忽略“各项均为正数”这一关键前提。',
        score4: '准确翻译三个命题的代数含义与正数前提，清晰界定已知与求证。',
      },
      strategy: {
        score0: '未形成有效证明思路，或出现循环论证。',
        score2: '选定了命题组合并提出大致方向，但未理清 $S_n$ 与 $a_n$ 之间的转化策略。',
        score4: '依据命题逻辑结构合理选择组合，清晰设计了通项与前 $n$ 项和的互化路径。',
      },
      reasoning: {
        score0: '推理存在根本逻辑错误（如仅用 $n=1,2,3$ 代替一般证明）。',
        score2: '核心代数推演方向正确，但遗漏 $n=1$ 检验、开方正负讨论或公差常数论证。',
        score4: '代数推导严密无缺漏，完整处理 $n=1$ 与 $n\\ge 2$ 及正数条件。',
      },
      verification: {
        score0: '未对证明步骤的充分性与边界情况做任何复核。',
        score2: '对特例（如 $a_1=1$）做了简单验算，但未检查逻辑闭环。',
        score4: '系统复核了定义满足条件、正数假设使用与 $n=1$ 边界一致性。',
      },
      expression: {
        score0: '书写零散，因果倒置，无法判断所证方向。',
        score2: '证明过程基本可读，但缺少“由①②证③”等结构标注或量词不严谨。',
        score4: '因果层次分明，符号规范，明确交代每个推理依据。',
      },
    },
  },
  {
    id: 'gaokao-2021-new2-q22',
    code: 'T3',
    title: '2021年新高考 II 卷 第22题（2）',
    shortTitle: '2021新高考 II 卷22(2)',
    domain: '函数导数与零点证明',
    problemFeature: '参数条件选择与零点证明',
    coreActivity: '选择参数条件，结合导数单调性、极值符号与取点放缩证明函数零点存在且唯一',
    aiSupportFocus: '参数范围分析、单调区间划分、极值符号判断与零点存在性论证',
    taskVersion: '2021-N2-22-v1',
    stemLatex:
      '已知函数\n$$f(x) = (x - 1)e^x - ax^2 + b.$$\n（已由第(1)问知 $f\'(x) = x(e^x - 2a)$。）\n\n请从下面两个条件中任选一个作为已知，证明：函数 $f(x)$ 在 $\\mathbb{R}$ 上**有且仅有一个零点**。',
    conditionPrompt: '请从下列两组参数条件中选择 1 组作为已知并完成零点证明：',
    selectionMode: 'single',
    conditions: [
      { id: 'param_1', label: '条件①', latex: '\\frac{1}{2} < a \\le \\frac{e^2}{2}, \\quad b > 2a' },
      { id: 'param_2', label: '条件②', latex: '0 < a < \\frac{1}{2}, \\quad b \\le 2a' },
    ],
    aiAllowed: [
      '帮助学生明确证明“恰有一个零点”需要同时说明存在性与唯一性（或分区间排除其他零点）',
      '提醒学生结合 $f\'(x)=x(e^x-2a)$ 确定极值点 $0$ 与 $\\ln(2a)$ 的大小顺序及单调区间',
      '引导学生利用参数条件分析极值 $f(\\ln(2a))$ 与 $f(0)$ 的正负号',
      '引导学生在单调区间内合理构造显式取点（结合常见不等式如 $e^x > 1+x$）以应用零点存在定理',
    ],
    aiProhibited: [
      '直接告诉学生应该选择条件①还是条件②',
      '未经严格放缩或取点论证就草率断言“显然趋于无穷故存在零点”',
      '直接写出完整证明过程与全部放缩细节',
    ],
    verificationChecklist: [
      '已根据所选参数范围正确比较 $0$ 与 $\\ln(2a)$ 的大小并划分三个单调区间',
      '已严格证明其余单调区间上函数值恒正（或恒负），从而排除多余零点',
      '已说明 $f(x)$ 的连续性，并找到了异号的两个具体端点（含严密不等式验证）',
      '已结合单调性与零点存在定理得出“有且仅有一个零点”的完整结论',
    ],
    rubricAnchors: {
      understanding: {
        score0: '未理解参数范围对导数零点位置的影响，或混淆“至少一个零点”与“唯一零点”。',
        score2: '能写出 $f\'(x)=x(e^x-2a)$ 并识别两个临界点，但未看清参数 $b$ 与 $2a$ 的作用。',
        score4: '准确理解参数约束对极值点次序与极值符号的决定作用，明确唯一零点的证明结构。',
      },
      strategy: {
        score0: '未采用导数单调性与零点存在定理的结合策略。',
        score2: '想到分析单调性与极值，但对“排除其余区间零点”或“如何取异号点”缺少规划。',
        score4: '策略清晰完整：先判极值点序与单调性，再证非零点区间恒定号，最后显式取点证唯一零点。',
      },
      reasoning: {
        score0: '单调性判断错误或极值符号推导错误。',
        score2: '能判断单调区间与大致趋势，但在证明 $f(\\ln(2a))$ 符号或取点验证时缺乏严格放缩。',
        score4: '严密配方得出 $f(\\ln(2a)) = -a(\\ln(2a)-1)^2 - a + b$ 的符号，并严格构造异号点完成证明。',
      },
      verification: {
        score0: '未检查区间端点取值是否落入对应单调区间，或忽略连续性前提。',
        score2: '检查了极值点处符号，但未复核所取测试点在给定参数下是否恒成立。',
        score4: '系统核查了所有单调区间、边界参数（如 $a=\\frac{e^2}{2}$ 或 $b=2a$）以及取点有效性。',
      },
      expression: {
        score0: '逻辑跳跃严重，仅凭直觉画草图替代证明。',
        score2: '能呈现主要推演，但区间衔接、不等式放缩依据表述不够严谨。',
        score4: '论证条理清晰，不等式放缩与定理引用规范严谨。',
      },
    },
  },
  {
    id: 'gaokao-2021-new2-q14',
    code: 'T4',
    title: '2021年新高考 II 卷 第14题',
    shortTitle: '2021新高考 II 卷14题',
    domain: '开放式函数构造',
    problemFeature: '多性质约束的函数构造',
    coreActivity: '将乘积性、单调性与导函数奇偶性转化为函数特征，提出候选函数并逐项验证',
    aiSupportFocus: '条件性质转化、候选函数猜想引导、逐项验证与反例修正',
    taskVersion: '2021-N2-14-v1',
    stemLatex:
      '写出一个同时具有下列性质 ①②③ 的函数 $f(x) = \\underline{\\qquad\\qquad}$，并说明你的构造思路与完整验证过程。\n\n$$\\text{① } f(x_1 x_2) = f(x_1) f(x_2)；\\qquad \\text{② 当 } x \\in (0, +\\infty) \\text{ 时，} f\'(x) > 0；\\qquad \\text{③ } f\'(x) \\text{ 是奇函数。}$$',
    conditionPrompt: '本题无固定单一选项，请记录你重点转化和攻克的性质维度（可多选，用于分析你的构造路径）：',
    selectionMode: 'construct',
    conditions: [
      { id: 'feat_1', label: '性质①转化', latex: 'f(x_1 x_2) = f(x_1)f(x_2) \\text{（乘积保持性 / 幂函数原型）}' },
      { id: 'feat_2', label: '性质②转化', latex: 'x \\in (0,+\\infty) \\text{ 时 } f\'(x) > 0 \\text{（正半轴严格递增）}' },
      { id: 'feat_3', label: '性质③转化', latex: 'f\'(x) \\text{ 为奇函数（隐含定义域对称及 } f(x) \\text{ 偶性关联）}' },
    ],
    aiAllowed: [
      '引导学生逐条解读三条性质分别对应的常见函数模型或几何特征',
      '提醒学生思考“导函数为奇函数”与“原函数奇偶性”之间的联系',
      '鼓励学生先提出一个候选函数，再逐项代入检验三条性质是否全部成立',
      '当学生的候选函数失败时（如 $x^3$ 或 $x^2+1$），引导学生定位具体违背了哪一条性质并修正',
    ],
    aiProhibited: [
      '一开始就直接说出 $f(x)=x^2$ 等具体答案函数',
      '只验证了其中一两条性质就宣布构造成功',
      '把某一个具体函数（如 $x^2$）说成是唯一正确答案',
    ],
    verificationChecklist: [
      '已明确给出所构造函数的解析式与定义域（需在 $\\mathbb{R}$ 上关于原点对称）',
      '已代入任意 $x_1, x_2$ 严格验证性质①：$f(x_1 x_2) = f(x_1)f(x_2)$',
      '已求导并验证性质②：当 $x \\in (0, +\\infty)$ 时恒有 $f\'(x) > 0$',
      '已验证性质③：$f\'(-x) = -f\'(x)$ 且导函数定义域关于原点对称',
    ],
    rubricAnchors: {
      understanding: {
        score0: '未能理解函数方程①或混淆原函数与导函数的奇偶性。',
        score2: '能分别看懂三条性质的表面含义，但未意识到三条性质需在对称定义域上同时满足。',
        score4: '准确理解三条性质的数学内涵及其对函数类、定义域和导数的联合约束。',
      },
      strategy: {
        score0: '盲目猜测，未能将性质与已知基本初等函数模型建立联系。',
        score2: '能由性质①联想到幂函数或指数函数，但在协调性质②③时缺少系统筛选思路。',
        score4: '清晰地将性质①对应幂函数族、性质③转化为偶函数约束、性质②限定正指数，形成系统构造策略。',
      },
      reasoning: {
        score0: '构造的函数不满足全部三条性质且未修正。',
        score2: '给出了正确候选函数（如 $x^2$），但缺少推导或解释为什么排除其他候选。',
        score4: '构造正确（如 $f(x)=x^{2k}, k\\in\\mathbb{N}^*$），并清楚说明从候选提出到修正定型的推理过程。',
      },
      verification: {
        score0: '仅写出函数解析式，没有任何验证步骤。',
        score2: '只验证了其中1–2条性质，遗漏乘积性验证或定义域对称性检查。',
        score4: '对三条性质均完成了严格代数验证，必要时借助反例排除了不满足条件的候选。',
      },
      expression: {
        score0: '解析式书写有误或说明含糊不清。',
        score2: '解析式正确，验证文字较简略。',
        score4: '构造思路、候选调整与逐项验证表达规范、条理清楚。',
      },
    },
  },
];

export function getTaskById(taskId: string): MathTask {
  return MATH_TASKS.find((t) => t.id === taskId) ?? MATH_TASKS[0];
}
