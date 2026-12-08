import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  RotateCcw,
  Save,
} from 'lucide-react';
import { STAGES } from '../data/tasks';
import {
  AiApiConfig,
  DifficultyType,
  ExperimentSession,
  HintLevel,
  MathTask,
  PostTaskQuestionnaire,
  StageId,
  StageWorkState,
  StudentResponseAction,
  VerificationType,
} from '../types/experiment';
import { exportSessionsToExcel } from '../utils/excelExport';
import { computeVersionDiff, validateStage1Completion } from '../utils/researchMetrics';
import { AiScaffoldingPanel } from './AiScaffoldingPanel';
import { MathText } from './MathText';

interface StudentWorkspaceProps {
  session: ExperimentSession;
  tasks: MathTask[];
  aiConfig: AiApiConfig;
  needsAiConfig?: boolean;
  isTeacherAuthenticated: boolean;
  isLoadingHint: boolean;
  hintError: string;
  onUpdateAiConfig: (cfg: AiApiConfig) => void;
  onUpdateWork: (updater: (prev: StageWorkState) => StageWorkState, logEvent?: { type: 'select_condition' | 'toggle_verification_check'; value: string }) => void;
  onCompleteStage1: () => void;
  onChangeStage: (targetStage: StageId) => void;
  onManualSnapshot: () => void;
  onTickSecond: () => void;
  onRequestHint: (params: {
    difficultyType: DifficultyType;
    difficultyLabel: string;
    hintLevel: HintLevel;
    studentQuestion: string;
  }) => Promise<void>;
  onRecordJudgement: (
    interactionId: string,
    judgement: {
      action: StudentResponseAction;
      actionLabel: string;
      verificationType: VerificationType;
      reason: string;
    }
  ) => void;
  onSubmitFinal: (questionnaire: Omit<PostTaskQuestionnaire, 'submittedAt'>) => void;
  onSwitchTaskOrNew: () => void;
  onOpenTeacherPortal: () => void;
}

const MATH_SNIPPETS = [
  { label: '√', insert: '$\\sqrt{}$' },
  { label: '分数', insert: '$\\frac{}{}$' },
  { label: 'π/6', insert: '$\\frac{\\pi}{6}$' },
  { label: 'S_n', insert: '$S_n$' },
  { label: "f'(x)", insert: "$f'(x)$" },
  { label: '⇒', insert: '$\\Rightarrow$' },
  { label: '∈', insert: '$\\in$' },
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StudentWorkspace: React.FC<StudentWorkspaceProps> = ({
  session,
  tasks,
  aiConfig,
  needsAiConfig = false,
  isTeacherAuthenticated,
  isLoadingHint,
  hintError,
  onUpdateAiConfig,
  onUpdateWork,
  onCompleteStage1,
  onChangeStage,
  onManualSnapshot,
  onTickSecond,
  onRequestHint,
  onRecordJudgement,
  onSubmitFinal,
  onSwitchTaskOrNew,
  onOpenTeacherPortal,
}) => {
  const task = tasks.find((t) => t.id === session.taskId) ?? tasks[0];
  const [stage1Error, setStage1Error] = useState<string>('');
  const [stage5Error, setStage5Error] = useState<string>('');
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [showVersions, setShowVersions] = useState<boolean>(false);
  const [saveFeedback, setSaveFeedback] = useState<string>('');

  // Post-task 5-point Likert questionnaire state
  const isAiGroup = session.student.groupId === 'ai_assisted';
  const [aiHelpfulness, setAiHelpfulness] = useState<number>(
    session.questionnaire?.aiHelpfulness ?? (isAiGroup ? 4 : 0)
  );
  const [canJudgeAi, setCanJudgeAi] = useState<number>(
    session.questionnaire?.canJudgeAi ?? (isAiGroup ? 4 : 0)
  );
  const [changedStrategy, setChangedStrategy] = useState<number>(
    session.questionnaire?.changedStrategy ?? 3
  );
  const [independentConfidence, setIndependentConfidence] = useState<number>(
    session.questionnaire?.independentConfidence ?? 4
  );
  const [openComment, setOpenComment] = useState<string>(
    session.questionnaire?.openComment ?? ''
  );

  // Elapsed timer per active stage
  useEffect(() => {
    if (session.status === 'completed') return;
    const id = window.setInterval(() => {
      onTickSecond();
    }, 1000);
    return () => window.clearInterval(id);
  }, [session.status, onTickSecond]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [session.currentStage]);

  const handleStage1Submit = () => {
    const check = validateStage1Completion(session.work);
    if (!check.valid) {
      setStage1Error(`请先完整填写以下内容再保存初始思路：${check.missingFields.join('、')}`);
      return;
    }
    setStage1Error('');
    onCompleteStage1();
  };

  const handleToggleCondition = (condId: string) => {
    const current = session.work.stage2SelectedConditions;
    let next: string[];
    if (task.selectionMode === 'single') {
      next = [condId];
    } else if (task.selectionMode === 'pair') {
      if (current.includes(condId)) {
        next = current.filter((c) => c !== condId);
      } else if (current.length >= 2) {
        next = [current[1], condId];
      } else {
        next = [...current, condId];
      }
    } else {
      next = current.includes(condId)
        ? current.filter((c) => c !== condId)
        : [...current, condId];
    }

    onUpdateWork(
      (prev) => ({ ...prev, stage2SelectedConditions: next }),
      { type: 'select_condition', value: next.join(', ') || '清空选择' }
    );
  };

  const handleToggleCheck = (item: string) => {
    const exists = session.work.stage4VerificationChecks.includes(item);
    const next = exists
      ? session.work.stage4VerificationChecks.filter((c) => c !== item)
      : [...session.work.stage4VerificationChecks, item];

    onUpdateWork(
      (prev) => ({ ...prev, stage4VerificationChecks: next }),
      { type: 'toggle_verification_check', value: `${exists ? '取消' : '勾选'}：${item.slice(0, 24)}` }
    );
  };

  const handleInsertSnippet = (snippet: string) => {
    onUpdateWork((prev) => ({
      ...prev,
      stage3ReasoningProcess: prev.stage3ReasoningProcess
        ? `${prev.stage3ReasoningProcess} ${snippet}`
        : snippet,
    }));
  };

  const handleManualSaveClick = () => {
    onManualSnapshot();
    setSaveFeedback(`已保存快照 v${session.versions.length + 1}`);
    window.setTimeout(() => setSaveFeedback(''), 2500);
  };

  const handleFinalFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (session.work.stage5FinalAnswer.trim().length < 10) {
      setStage5Error('请填写完整的最终数学解答（至少10个字）。');
      return;
    }
    if (!session.work.stage5DidModifyThinking) {
      setStage5Error('请选择你是否修改了最初的解题思路。');
      return;
    }
    if (session.work.stage5RevisionSummary.trim().length < 5) {
      setStage5Error('请简要说明你为什么保持或修改了原来的思路。');
      return;
    }
    setStage5Error('');
    onSubmitFinal({
      aiHelpfulness: isAiGroup ? aiHelpfulness : 0,
      canJudgeAi: isAiGroup ? canJudgeAi : 0,
      changedStrategy,
      independentConfidence,
      openComment: openComment.trim(),
    });
  };

  const totalSec = Object.values(session.phaseDurationsSec).reduce((a, b) => a + b, 0);
  const currentStageMeta = STAGES.find((s) => s.id === session.currentStage) ?? STAGES[0];
  const versionDiff = computeVersionDiff(session.versions);

  const handleDownloadJsonBackup = () => {
    const blob = new Blob([JSON.stringify(session, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${session.student.studentId}_${task.code}_备份_${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Completed State Summary View
  if (session.status === 'completed') {
    return (
      <main className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 text-emerald-700 text-sm font-semibold">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                <span>本次实验作答与过程数据已完整归档</span>
              </div>
              <h1 className="mt-1.5 text-xl font-bold text-slate-900">{task.title}</h1>
              <div className="mt-1 text-xs text-slate-500 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-mono text-slate-700">{session.student.studentId}</span>
                <span aria-hidden="true">·</span>
                <span>{isAiGroup ? 'AI辅助组' : '无AI对照组'}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">总用时 {formatDuration(totalSec)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">保存快照 {session.versions.length} 个版本</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">操作日志 {session.events.length} 条</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">阶段回溯 {session.backtrackCount} 次</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => exportSessionsToExcel([session], tasks)}
                className="px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                <span>导出答题过程与日志 (Excel .xlsx)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJsonBackup}
                className="px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>导出 JSON 备份</span>
              </button>
              <button
                type="button"
                onClick={onSwitchTaskOrNew}
                className="px-4 py-2.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                继续下一道题
              </button>
              {isTeacherAuthenticated && (
                <button
                  type="button"
                  onClick={onOpenTeacherPortal}
                  className="px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  返回教师端查看日志
                </button>
              )}
            </div>
          </div>

          <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-slate-700 leading-relaxed">
            <span className="font-semibold text-blue-900">提交指引：</span>
            请点击上方蓝色按钮下载 <code className="font-mono">.xlsx</code> Excel 文件并发送给指导教师。文件中包含四个完整工作表：<strong>作答汇总与问卷</strong>、<strong>答题过程版本快照</strong>、<strong>AI交互与判断记录</strong> 与 <strong>操作行为日志</strong>。
          </div>

          {/* Initial vs Final Comparison */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h2 className="text-xs font-semibold text-slate-500">
                阶段一 · AI介入前原始思路（v{versionDiff.initialVersion?.version ?? 1}）
              </h2>
              <div className="mt-2 p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700 whitespace-pre-wrap">
                {session.work.stage1InitialPlan}
              </div>
            </div>
            <div>
              <h2 className="text-xs font-semibold text-slate-500">
                阶段五 · 独立提交最终解答（v{versionDiff.finalVersion?.version ?? session.versions.length}）
              </h2>
              <div className="mt-2 p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                <MathText text={session.work.stage5FinalAnswer} />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">思路调整说明：</span>
            {session.work.stage5RevisionSummary}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Compact Session Context Strip (Zero-pill typographic metadata) */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-mono font-semibold text-slate-900">{session.student.studentId}</span>
          <span aria-hidden="true">·</span>
          <span>{session.student.grade}</span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-blue-700">
            {isAiGroup ? '实验组（AI辅助组）' : '对照组（无AI组）'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{task.code} {task.shortTitle}</span>
        </div>

        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span className="flex items-center gap-1 text-slate-600">
            <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>本阶段 {formatDuration(session.phaseDurationsSec[session.currentStage] ?? 0)}</span>
          </span>
          <span aria-hidden="true" className="text-slate-300">|</span>
          <span>回溯 {session.backtrackCount} 次</span>
          <span aria-hidden="true" className="text-slate-300">|</span>
          <button
            type="button"
            onClick={() => setShowVersions((v) => !v)}
            className="flex items-center gap-1 font-medium text-blue-700 hover:underline cursor-pointer"
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>版本快照 ({session.versions.length})</span>
          </button>
        </div>
      </div>

      {/* Collapsible Version Snapshot Drawer */}
      {showVersions && (
        <section
          aria-label="作答版本快照历史"
          className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-slate-900">
              已保存的思考与作答版本（还原AI介入前后变化）
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => exportSessionsToExcel([session], tasks)}
                className="text-xs font-medium text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>导出当前进度 Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setShowVersions(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                收起
              </button>
            </div>
          </div>
          {session.versions.length === 0 ? (
            <p className="text-xs text-slate-500">
              尚未生成版本快照。完成阶段一提交初始思路后将自动生成 v1 快照。
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {session.versions.map((v) => (
                <div key={v.snapshotId} className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-800">v{v.version} · 阶段{v.stageId}</span>
                    <span>{new Date(v.timestamp).toLocaleTimeString('zh-CN', { hour12: false })}</span>
                  </div>
                  <p className="text-slate-700 line-clamp-3">{v.summaryText}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Non-Linear 5-Stage Navigator */}
      <nav aria-label="解题五阶段导航" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {STAGES.map((stage) => {
          const isCurrent = session.currentStage === stage.id;
          const isLocked = stage.id > 1 && !session.stage1Completed;
          const isPast = stage.id < session.currentStage;

          return (
            <button
              key={stage.id}
              type="button"
              disabled={isLocked}
              onClick={() => onChangeStage(stage.id)}
              aria-current={isCurrent ? 'step' : undefined}
              className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                isCurrent
                  ? 'bg-blue-700 border-blue-700 text-white'
                  : isLocked
                  ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 cursor-pointer'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold whitespace-nowrap">{stage.shortTitle}</span>
                {isPast && !isLocked && (
                  <RotateCcw className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </div>
              <div
                className={`mt-0.5 text-[11px] truncate ${
                  isCurrent ? 'text-blue-100' : 'text-slate-500'
                }`}
              >
                {isLocked ? '完成阶段一后解锁' : stage.aiStatusNote}
              </div>
            </button>
          );
        })}
      </nav>

      {/* Two-Zone Main Layout: Left (Problem + Stage Editor, 7 cols) | Right (AI Scaffolding Deck, 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8 space-y-5">
          {/* Problem Card */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <span className="font-mono font-semibold text-slate-800">{task.code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{task.domain}</span>
                  <span aria-hidden="true">·</span>
                  <span>{task.problemFeature}</span>
                </div>
                <h1 className="mt-1 text-lg font-bold text-slate-900">{task.title}</h1>
              </div>
              <span className="text-xs text-slate-500 font-mono">{task.taskVersion}</span>
            </div>

            <div className="mt-4 text-sm sm:text-[15px]">
              <MathText text={task.stemLatex} />
            </div>

            {session.currentStage !== 2 && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {task.conditions.map((c) => {
                  const isChosen = session.work.stage2SelectedConditions.includes(c.id);
                  return (
                    <div
                      key={c.id}
                      className={`px-3 py-2.5 rounded-lg border text-xs ${
                        isChosen
                          ? 'bg-blue-50/60 border-blue-600 text-slate-900'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{c.label}</span>
                        {isChosen && <span className="text-[11px] font-medium text-blue-700">当前选用</span>}
                      </div>
                      <MathText text={`$${c.latex}$`} className="mt-1 text-slate-800" />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Active Stage Workspace Card */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{currentStageMeta.title}</h2>
                <p className="mt-1 text-xs text-slate-500">{currentStageMeta.researchPurpose}</p>
              </div>
              {session.currentStage > 1 && session.currentStage < 5 && (
                <div className="flex items-center gap-2">
                  {saveFeedback && (
                    <span className="text-xs font-medium text-emerald-700">{saveFeedback}</span>
                  )}
                  <button
                    type="button"
                    onClick={handleManualSaveClick}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>保存版本快照</span>
                  </button>
                </div>
              )}
            </div>

            {/* STAGE 1 */}
            {session.currentStage === 1 && (
              <div className="space-y-4">
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  请先独立阅读题目并记录你的原始想法（本阶段暂不开放AI辅助）。保存后即可进入后续阶段，并可随时返回修改。
                </p>

                <div>
                  <label htmlFor="s1-understanding" className="block text-sm font-medium text-slate-800">
                    1. 你对题目的初步理解 <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="s1-understanding"
                    rows={2}
                    value={session.work.stage1Understanding}
                    onChange={(e) =>
                      onUpdateWork((p) => ({ ...p, stage1Understanding: e.target.value }))
                    }
                    placeholder="用自己的话概括这道题要求解决什么核心问题…"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="s1-known" className="block text-sm font-medium text-slate-800">
                      2. 已知条件与隐含约束 <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="s1-known"
                      rows={2}
                      value={session.work.stage1KnownConditions}
                      onChange={(e) =>
                        onUpdateWork((p) => ({ ...p, stage1KnownConditions: e.target.value }))
                      }
                      placeholder="列出关键已知公式、范围限制或待选条件…"
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="s1-goal" className="block text-sm font-medium text-slate-800">
                      3. 明确解题目标 <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="s1-goal"
                      rows={2}
                      value={session.work.stage1Goal}
                      onChange={(e) =>
                        onUpdateWork((p) => ({ ...p, stage1Goal: e.target.value }))
                      }
                      placeholder="最终需要证明什么、求出什么或构造什么…"
                      className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="s1-plan" className="block text-sm font-medium text-slate-800">
                    4. 你的初步解题思路（AI介入前基线） <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="s1-plan"
                    rows={3}
                    value={session.work.stage1InitialPlan}
                    onChange={(e) =>
                      onUpdateWork((p) => ({ ...p, stage1InitialPlan: e.target.value }))
                    }
                    placeholder="写出你现在初步准备选哪个条件、打算尝试什么方法，即使还不确定也请如实记录…"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                {stage1Error && (
                  <div
                    role="alert"
                    className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
                  >
                    {stage1Error}
                  </div>
                )}

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleStage1Submit}
                    className="px-5 py-2.5 flex items-center gap-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                  >
                    <span>
                      {session.stage1Completed
                        ? '保存修改并进入阶段二'
                        : '保存初始思路（v1）并进入阶段二'}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* STAGE 2 */}
            {session.currentStage === 2 && (
              <div className="space-y-5">
                <div>
                  <p className="text-sm font-medium text-slate-800">{task.conditionPrompt}</p>
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {task.conditions.map((c) => {
                      const active = session.work.stage2SelectedConditions.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleToggleCondition(c.id)}
                          aria-pressed={active}
                          className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'border-blue-700 bg-blue-50/50 ring-1 ring-blue-700/20'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-900">{c.label}</span>
                            {active && (
                              <CheckCircle2 className="w-4 h-4 text-blue-700" aria-hidden="true" />
                            )}
                          </div>
                          <MathText text={`$${c.latex}$`} className="mt-1.5 text-xs text-slate-800" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="s2-rationale" className="block text-sm font-medium text-slate-800">
                    选择理由与策略分析
                  </label>
                  <textarea
                    id="s2-rationale"
                    rows={4}
                    value={session.work.stage2StrategyRationale}
                    onChange={(e) =>
                      onUpdateWork((p) => ({ ...p, stage2StrategyRationale: e.target.value }))
                    }
                    placeholder="说明你为什么选择上述条件或分析路径，预期要用到哪些定理、公式或性质转化…"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onChangeStage(1)}
                    className="px-4 py-2 text-sm text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>返回阶段一</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeStage(3)}
                    className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>进入阶段三：数学推理</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* STAGE 3 */}
            {session.currentStage === 3 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-500 mr-1">快捷公式：</span>
                    {MATH_SNIPPETS.map((sn) => (
                      <button
                        key={sn.label}
                        type="button"
                        onClick={() => handleInsertSnippet(sn.insert)}
                        className="px-2 py-1 text-xs font-mono text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                      >
                        {sn.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPreview((p) => !p)}
                    className="flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{showPreview ? '隐藏公式预览' : '预览 LaTeX 公式'}</span>
                  </button>
                </div>

                <div>
                  <label htmlFor="s3-reasoning" className="block text-sm font-medium text-slate-800">
                    公式推导、计算、证明或函数构造过程
                  </label>
                  <textarea
                    id="s3-reasoning"
                    rows={8}
                    value={session.work.stage3ReasoningProcess}
                    onChange={(e) =>
                      onUpdateWork((p) => ({ ...p, stage3ReasoningProcess: e.target.value }))
                    }
                    placeholder="在此完整书写你的数学推导或证明步骤（支持用 $...$ 输入行内 LaTeX 公式）。若发现所选条件不合适，可随时返回阶段二调整。"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                {showPreview && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                    <div className="text-xs font-medium text-slate-500 mb-2">实时渲染预览</div>
                    <MathText
                      text={session.work.stage3ReasoningProcess || '（尚未输入推导内容）'}
                    />
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onChangeStage(2)}
                    className="px-4 py-2 text-sm text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>返回阶段二修改条件</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeStage(4)}
                    className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>进入阶段四：验证与反思</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* STAGE 4 */}
            {session.currentStage === 4 && (
              <div className="space-y-5">
                <div className="space-y-2.5">
                  <h3 className="text-sm font-medium text-slate-800">
                    专项数学验证清单（请逐项自查并勾选）
                  </h3>
                  <div className="space-y-2">
                    {task.verificationChecklist.map((item, idx) => {
                      const checked = session.work.stage4VerificationChecks.includes(item);
                      return (
                        <label
                          key={idx}
                          className={`flex items-start gap-3 p-3 rounded-lg border text-sm cursor-pointer transition-colors ${
                            checked
                              ? 'border-emerald-600/50 bg-emerald-50/40'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleCheck(item)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                          />
                          <MathText text={item} className="text-xs sm:text-sm text-slate-800" />
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="s4-reflection" className="block text-sm font-medium text-slate-800">
                    验证记录与反思（如何检验你的结论或AI建议是否成立？）
                  </label>
                  <textarea
                    id="s4-reflection"
                    rows={4}
                    value={session.work.stage4ReflectionNotes}
                    onChange={(e) =>
                      onUpdateWork((p) => ({ ...p, stage4ReflectionNotes: e.target.value }))
                    }
                    placeholder="记录你进行的反例检验、边界检查、条件相容性核验，或发现的推理漏洞…"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onChangeStage(3)}
                    className="px-4 py-2 text-sm text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>返回阶段三修正推导</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!session.work.stage5FinalAnswer.trim() && session.work.stage3ReasoningProcess.trim()) {
                        onUpdateWork((p) => ({
                          ...p,
                          stage5FinalAnswer: p.stage3ReasoningProcess,
                        }));
                      }
                      onChangeStage(5);
                    }}
                    className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>进入阶段五：独立提交</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* STAGE 5 */}
            {session.currentStage === 5 && (
              <form onSubmit={handleFinalFormSubmit} className="space-y-5">
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  当前已关闭AI辅助。请独立整理并提交最终解答，同时填写思路变化说明与简短实验问卷。
                </p>

                <div>
                  <label htmlFor="s5-final" className="block text-sm font-medium text-slate-800">
                    1. 最终数学解答 <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="s5-final"
                    rows={6}
                    value={session.work.stage5FinalAnswer}
                    onChange={(e) =>
                      onUpdateWork((p) => ({ ...p, stage5FinalAnswer: e.target.value }))
                    }
                    placeholder="请写明所选条件、核心推理/证明步骤、验证过程与最终结论…"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <fieldset>
                  <legend className="text-sm font-medium text-slate-800">
                    2. 与阶段一相比，你是否修改了原来的解题思路？ <span className="text-red-600">*</span>
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {[
                      { id: 'yes', label: '明显修改了原思路或所选条件' },
                      { id: 'partial', label: '部分调整了推导或补充了验证' },
                      { id: 'no', label: '基本保持原有思路未修改' },
                    ].map((opt) => (
                      <label
                        key={opt.id}
                        className={`px-3.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                          session.work.stage5DidModifyThinking === opt.id
                            ? 'border-blue-700 bg-blue-50/50 text-slate-900 font-medium'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="did-modify"
                          value={opt.id}
                          checked={session.work.stage5DidModifyThinking === opt.id}
                          onChange={() =>
                            onUpdateWork((p) => ({
                              ...p,
                              stage5DidModifyThinking: opt.id as 'yes' | 'partial' | 'no',
                            }))
                          }
                          className="sr-only"
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="s5-revision" className="block text-sm font-medium text-slate-800">
                    3. 说明为什么修改（或为什么坚持）原来的思路 <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="s5-revision"
                    rows={3}
                    value={session.work.stage5RevisionSummary}
                    onChange={(e) =>
                      onUpdateWork((p) => ({ ...p, stage5RevisionSummary: e.target.value }))
                    }
                    placeholder="例如：原本想选条件③，但用余弦定理验证后发现矛盾，于是返回改选条件①…"
                    className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                {/* 5-Point Likert Post-Task Questionnaire */}
                <div className="pt-4 border-t border-slate-200 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      4. 题后简短主观问卷（5级量表：1=非常不同意，5=非常同意）
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      用于补充解释主观体验，与行为日志及书面解答联合分析。
                    </p>
                  </div>

                  <div className="space-y-3">
                    {isAiGroup && (
                      <>
                        <LikertRow
                          id="q-help"
                          label="我认为AI的建议对解决这道题有帮助。"
                          value={aiHelpfulness}
                          onChange={setAiHelpfulness}
                        />
                        <LikertRow
                          id="q-judge"
                          label="我能够判断AI提供的数学建议是否合理。"
                          value={canJudgeAi}
                          onChange={setCanJudgeAi}
                        />
                      </>
                    )}
                    <LikertRow
                      id="q-change"
                      label={
                        isAiGroup
                          ? '我在使用AI后改变了原来的解题思路。'
                          : '我在分阶段反思与验证后调整了原来的解题思路。'
                      }
                      value={changedStrategy}
                      onChange={setChangedStrategy}
                    />
                    <LikertRow
                      id="q-conf"
                      label="我认为自己能够在没有AI帮助的情况下解决类似问题。"
                      value={independentConfidence}
                      onChange={setIndependentConfidence}
                    />
                  </div>

                  <div>
                    <label htmlFor="q-comment" className="block text-xs font-medium text-slate-700">
                      补充访谈式反思（选填：有没有哪一步你觉得最关键或怀疑AI说错？）
                    </label>
                    <input
                      id="q-comment"
                      type="text"
                      value={openComment}
                      onChange={(e) => setOpenComment(e.target.value)}
                      placeholder="选填，帮助研究者理解你做出判断的背后原因…"
                      className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                {stage5Error && (
                  <div
                    role="alert"
                    className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
                  >
                    {stage5Error}
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onChangeStage(4)}
                    className="px-4 py-2 text-sm text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>返回阶段四检查</span>
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                  >
                    确认提交最终解答与问卷
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Right Zone: Controlled 4-Level AI Scaffolding Panel */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20">
          <AiScaffoldingPanel
            session={session}
            aiConfig={aiConfig}
            needsAiConfig={needsAiConfig}
            isLoadingHint={isLoadingHint}
            hintError={hintError}
            onUpdateAiConfig={onUpdateAiConfig}
            onRequestHint={onRequestHint}
            onRecordJudgement={onRecordJudgement}
          />
        </div>
      </div>
    </main>
  );
};

interface LikertRowProps {
  id: string;
  label: string;
  value: number;
  onChange: (val: number) => void;
}

const LikertRow: React.FC<LikertRowProps> = ({ id, label, value, onChange }) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-2 border-b border-slate-100 last:border-b-0">
      <label htmlFor={id} className="text-xs text-slate-700">
        {label}
      </label>
      <div id={id} role="radiogroup" aria-label={label} className="flex items-center gap-1.5 shrink-0">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(n)}
            className={`w-8 h-8 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
              value === n
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:border-blue-400'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
};
