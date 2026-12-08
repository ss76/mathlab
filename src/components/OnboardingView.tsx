import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, FileSpreadsheet, PlayCircle, ShieldCheck } from 'lucide-react';
import {
  ExperimentGroup,
  ExperimentSession,
  MathLevel,
  MathTask,
  OfflineSurveyPreset,
  StudentProfile,
} from '../types/experiment';

interface OnboardingViewProps {
  tasks: MathTask[];
  initialProfile?: StudentProfile | null;
  preset?: OfflineSurveyPreset | null;
  savedSessions?: ExperimentSession[];
  isTeacherAuthenticated?: boolean;
  onStartSession: (profile: StudentProfile, taskId: string) => void;
  onResumeSession?: (sessionId: string) => void;
  onExportSessionExcel?: (session: ExperimentSession) => void;
  onOpenTeacherPortal: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  tasks,
  initialProfile,
  preset,
  savedSessions = [],
  isTeacherAuthenticated = false,
  onStartSession,
  onResumeSession,
  onExportSessionExcel,
  onOpenTeacherPortal,
}) => {
  const availableTasks = useMemo(() => {
    if (preset?.allowedTaskIds && preset.allowedTaskIds.length > 0) {
      const filtered = tasks.filter((t) => preset.allowedTaskIds!.includes(t.id));
      if (filtered.length > 0) return filtered;
    }
    return tasks;
  }, [tasks, preset]);

  const fixedGroup =
    preset?.forcedGroupId && preset.forcedGroupId !== 'student_choice'
      ? preset.forcedGroupId
      : null;

  const [studentId, setStudentId] = useState(initialProfile?.studentId ?? '');
  const [grade, setGrade] = useState(initialProfile?.grade ?? '高二');
  const [mathLevel, setMathLevel] = useState<MathLevel>(initialProfile?.mathLevel ?? '中等');
  const [groupId, setGroupId] = useState<ExperimentGroup>(
    fixedGroup ?? initialProfile?.groupId ?? 'ai_assisted'
  );
  const [preTestScore, setPreTestScore] = useState<string>(
    initialProfile?.preTestScore !== null && initialProfile?.preTestScore !== undefined
      ? String(initialProfile.preTestScore)
      : ''
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string>(availableTasks[0]?.id ?? '');
  const [consentAccepted, setConsentAccepted] = useState<boolean>(
    initialProfile?.consentAccepted ?? false
  );
  const [validationError, setValidationError] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedId = studentId.trim();
    if (!cleanedId) {
      setValidationError('请填写匿名被试编号（例如 S2026-018），切勿输入真实姓名。');
      return;
    }
    if (!consentAccepted) {
      setValidationError('请先阅读并勾选研究知情同意与匿名保护声明。');
      return;
    }

    const parsedScore = preTestScore.trim() === '' ? null : Number(preTestScore);
    if (parsedScore !== null && (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 150)) {
      setValidationError('前测成绩请输入 0 至 150 之间的有效数字，或留空。');
      return;
    }

    setValidationError('');
    onStartSession(
      {
        studentId: cleanedId,
        grade,
        mathLevel,
        groupId: fixedGroup ?? groupId,
        preTestScore: parsedScore,
        consentAccepted: true,
        consentTimestamp: new Date().toISOString(),
      },
      selectedTaskId || availableTasks[0]?.id || ''
    );
  };

  const handleQuickFillDemo = () => {
    const randomNum = String(Math.floor(100 + Math.random() * 899));
    setStudentId(`S2026-${randomNum}`);
    setGrade('高二');
    setMathLevel('中等');
    setPreTestScore('82');
    setConsentAccepted(true);
    setValidationError('');
  };

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-7">
      {/* Research Positioning Hero Strip */}
      <section className="pb-6 border-b border-slate-200">
        <p className="text-xs font-medium text-blue-700 tracking-wide">
          结构不良与开放性数学问题 · 教育实证研究实验问卷平台
        </p>
        <div className="mt-2 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-3xl">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              {preset?.surveyTitle || '记录数学思维演变与人机协作过程的受控实验工作台'}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              面向结构不良与开放性高考数学问题，采用「独立理解—策略选择—数学推理—验证反思—独立提交」五阶段非单向结构。系统自动保存AI介入前后的答案版本、交互与行为操作日志，完成后可一键导出多工作表 Excel 文件发给指导教师。
            </p>
          </div>
          <div className="flex items-center gap-4 shrink-0 text-sm">
            <button
              type="button"
              onClick={handleQuickFillDemo}
              className="px-3.5 py-2 text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              填入匿名演示编号
            </button>
            {(!preset?.hideTeacherEntry || isTeacherAuthenticated) && (
              <button
                type="button"
                onClick={onOpenTeacherPortal}
                className="text-blue-700 font-medium hover:underline whitespace-nowrap cursor-pointer"
              >
                {isTeacherAuthenticated ? '返回教师端 →' : '教师端登录 →'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Two-column Experimental Setup Form + Task Selection */}
      <form onSubmit={handleSubmit} className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Participant Anonymous Registration */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">1. 被试匿名登记与实验分组</h2>
            <p className="mt-1 text-xs text-slate-500">
              全程仅使用匿名编号；作答数据先安全保存在本机浏览器，完成后请导出 Excel 文件提交给老师。
            </p>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="student-id" className="block text-sm font-medium text-slate-700">
                匿名被试编号 <span className="text-red-600">*</span>
              </label>
              <input
                id="student-id"
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="例如：S2026-018"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="student-grade" className="block text-sm font-medium text-slate-700">
                  所在年级
                </label>
                <select
                  id="student-grade"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700"
                >
                  <option value="高一">高一</option>
                  <option value="高二">高二</option>
                  <option value="高三">高三</option>
                </select>
              </div>
              <div>
                <label htmlFor="math-level" className="block text-sm font-medium text-slate-700">
                  数学基础水平
                </label>
                <select
                  id="math-level"
                  value={mathLevel}
                  onChange={(e) => setMathLevel(e.target.value as MathLevel)}
                  className="mt-1.5 w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700"
                >
                  <option value="基础">基础</option>
                  <option value="中等">中等</option>
                  <option value="良好">良好</option>
                  <option value="优秀">优秀</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="pretest-score" className="block text-sm font-medium text-slate-700">
                前测成绩（选填，平行题独立测试得分）
              </label>
              <input
                id="pretest-score"
                type="number"
                min={0}
                max={150}
                value={preTestScore}
                onChange={(e) => setPreTestScore(e.target.value)}
                placeholder="例如：82"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <fieldset>
              <legend className="text-sm font-medium text-slate-700">实验分组分配</legend>
              {fixedGroup ? (
                <div className="mt-2 p-3.5 rounded-lg border border-blue-700 bg-blue-50/50 text-slate-900">
                  <div className="text-sm font-semibold">
                    {fixedGroup === 'ai_assisted'
                      ? '本问卷已预设：实验组（AI辅助组）'
                      : '本问卷已预设：对照组（无AI组）'}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {fixedGroup === 'ai_assisted'
                      ? '完整五阶段流程，阶段二至四开放 1–4 级受控渐进提示并记录交互。'
                      : '保持相同的五阶段结构划分，不提供动态AI提示，控制脚手架变量。'}
                  </p>
                </div>
              ) : (
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setGroupId('ai_assisted')}
                    aria-pressed={groupId === 'ai_assisted'}
                    className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      groupId === 'ai_assisted'
                        ? 'border-blue-700 bg-blue-50/50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">实验组：AI辅助组</div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      完整五阶段流程，阶段二至四开放 1–4 级受控渐进提示并记录交互。
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupId('control_no_ai')}
                    aria-pressed={groupId === 'control_no_ai'}
                    className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      groupId === 'control_no_ai'
                        ? 'border-blue-700 bg-blue-50/50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">对照组：无AI组</div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      保持相同的五阶段结构划分，不提供动态AI提示，控制脚手架变量。
                    </p>
                  </button>
                </div>
              )}
            </fieldset>

            {/* Research Ethics & Informed Consent */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium text-slate-800">研究伦理与数据安全提示</p>
                  <p className="mt-1">
                    本平台仅用于数学教育学术研究，记录解题文本、版本修改、操作时间戳及匿名交互日志。您可随时退出实验；若参与者未满14周岁，须事先获得监护人书面知情同意。
                  </p>
                </div>
              </div>
              <label className="mt-3 flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span className="text-xs text-slate-700">
                  我已了解实验目的、匿名数据处理方式与自愿退出权利，同意参与本次数学解题记录。
                </span>
              </label>
            </div>

            {validationError && (
              <div
                role="alert"
                className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
              >
                {validationError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 flex items-center justify-center gap-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              <span>进入实验任务（阶段一独立思考）</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Right: Math Tasks Selection */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                2. 选择本次实验任务
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                每道题配置独立的受控AI提示边界、专项验证清单与评分锚点。
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums shrink-0">
              共 {availableTasks.length} 题
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            {availableTasks.map((task) => {
              const isSelected = selectedTaskId === task.id;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setSelectedTaskId(task.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white border-blue-700 ring-1 ring-blue-700/20'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-700">{task.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.domain}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.problemFeature}</span>
                      </div>
                      <h3 className="mt-1 text-base font-semibold text-slate-900">{task.title}</h3>
                    </div>
                    {isSelected && (
                      <span className="flex items-center gap-1 text-xs font-medium text-blue-700 shrink-0">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>已选择</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400">核心数学活动：</span>
                      <span className="text-slate-700">{task.coreActivity}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">受控AI支持重点：</span>
                      <span className="text-slate-700">{task.aiSupportFocus}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 leading-relaxed">
            <span className="font-semibold text-slate-800">方法学提示：</span>
            这四道题同时改变了知识领域、难度与问题形式，初期作为四类AI辅助研究场景的案例观察；若用于严格跨组因果推断，需结合前测平行题与同知识领域平衡设计，不直接将四题总分简单相加。
          </div>
        </section>
      </form>

      {/* Local Saved Sessions & Quick Excel Export */}
      {savedSessions.length > 0 && (
        <section className="mt-10 pt-6 border-t border-slate-200 space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">本机已保存的作答记录</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                防止误关页面丢失数据，可随时继续作答或直接导出完整 Excel（含操作日志与答题过程）。
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">{savedSessions.length} 条记录</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {savedSessions.slice(0, 6).map((s) => {
              const t = tasks.find((tk) => tk.id === s.taskId) ?? tasks[0];
              return (
                <div
                  key={s.sessionId}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-900">
                        {s.student.studentId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          s.status === 'completed'
                            ? 'text-emerald-700 font-medium'
                            : 'text-blue-700 font-medium'
                        }
                      >
                        {s.status === 'completed' ? '已完成' : `作答中（阶段 ${s.currentStage}）`}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {t ? `${t.code} ${t.shortTitle}` : s.taskId} · 快照 {s.versions.length} 个 · 日志{' '}
                      {s.events.length} 条
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {onResumeSession && (
                      <button
                        type="button"
                        onClick={() => onResumeSession(s.sessionId)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                      >
                        <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{s.status === 'completed' ? '查看结果' : '继续作答'}</span>
                      </button>
                    )}
                    {onExportSessionExcel && (
                      <button
                        type="button"
                        onClick={() => onExportSessionExcel(s)}
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 flex items-center gap-1 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>导出 Excel</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
};
