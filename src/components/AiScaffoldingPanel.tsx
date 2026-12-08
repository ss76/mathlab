import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  Send,
  Settings2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { DIFFICULTY_OPTIONS, HINT_LEVELS } from '../data/tasks';
import {
  AiApiConfig,
  AiInteractionRecord,
  DifficultyType,
  ExperimentSession,
  HintLevel,
  StudentResponseAction,
  VerificationType,
} from '../types/experiment';
import { AI_PROVIDER_PRESETS, testAiConnection } from '../utils/aiClient';
import { canUseAiInStage } from '../utils/researchMetrics';
import { MathText } from './MathText';

interface AiScaffoldingPanelProps {
  session: ExperimentSession;
  aiConfig: AiApiConfig;
  needsAiConfig?: boolean;
  isLoadingHint: boolean;
  hintError: string;
  onUpdateAiConfig: (cfg: AiApiConfig) => void;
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
}

const RESPONSE_ACTIONS: { id: StudentResponseAction; label: string }[] = [
  { id: 'understood', label: '我理解了AI的建议' },
  { id: 'adopt_direct', label: '我准备采用AI的建议' },
  { id: 'adopt_modified', label: '我准备修改AI的建议' },
  { id: 'reject_reasoned', label: '我认为AI的建议不合理' },
  { id: 'uncertain', label: '我还不能判断AI的建议是否正确' },
];

const VERIFICATION_TYPES: VerificationType[] = [
  '数学验证',
  '条件验证',
  '逻辑验证',
  '反例验证',
  '暂未验证',
];

export const AiScaffoldingPanel: React.FC<AiScaffoldingPanelProps> = ({
  session,
  aiConfig,
  needsAiConfig = false,
  isLoadingHint,
  hintError,
  onUpdateAiConfig,
  onRequestHint,
  onRecordJudgement,
}) => {
  const [difficultyType, setDifficultyType] = useState<DifficultyType>('choose_condition');
  const [hintLevel, setHintLevel] = useState<HintLevel>(1);
  const [studentQuestion, setStudentQuestion] = useState('');

  const [showConfig, setShowConfig] = useState<boolean>(false);
  const [draftAi, setDraftAi] = useState<AiApiConfig>(aiConfig);
  const [testingConn, setTestingConn] = useState<boolean>(false);
  const [connMsg, setConnMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDraftAi(aiConfig);
  }, [aiConfig]);

  useEffect(() => {
    if (needsAiConfig) setShowConfig(true);
  }, [needsAiConfig]);

  // Per-interaction judgement draft state
  const [draftActions, setDraftActions] = useState<Record<string, StudentResponseAction>>({});
  const [draftVerif, setDraftVerif] = useState<Record<string, VerificationType>>({});
  const [draftReason, setDraftReason] = useState<Record<string, string>>({});

  const gate = canUseAiInStage(
    session.student.groupId,
    session.currentStage,
    session.stage1Completed
  );

  const selectedDifficulty =
    DIFFICULTY_OPTIONS.find((d) => d.id === difficultyType) ?? DIFFICULTY_OPTIONS[0];

  const handleSubmitHint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gate.allowed || isLoadingHint) return;
    await onRequestHint({
      difficultyType,
      difficultyLabel: selectedDifficulty.label,
      hintLevel: session.currentStage === 4 ? 1 : hintLevel,
      studentQuestion: studentQuestion.trim(),
    });
    setStudentQuestion('');
  };

  const handleSaveJudgement = (record: AiInteractionRecord) => {
    const action = draftActions[record.interactionId] ?? 'understood';
    const actionObj = RESPONSE_ACTIONS.find((a) => a.id === action) ?? RESPONSE_ACTIONS[0];
    const verificationType = draftVerif[record.interactionId] ?? '暂未验证';
    const reason = (draftReason[record.interactionId] ?? '').trim();

    onRecordJudgement(record.interactionId, {
      action,
      actionLabel: actionObj.label,
      verificationType,
      reason,
    });
  };

  return (
    <aside
      aria-label="受控AI渐进式提示面板"
      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-5"
    >
      {/* Header */}
      <div className="pb-3.5 border-b border-slate-100">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">受控AI渐进式辅助</h2>
          <div className="flex items-center gap-2.5">
            {session.student.groupId === 'ai_assisted' && (
              <button
                type="button"
                onClick={() => setShowConfig((v) => !v)}
                className="text-xs text-slate-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                aria-expanded={showConfig}
              >
                <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>AI 接口</span>
              </button>
            )}
            <span className="text-xs text-slate-500 tabular-nums">
              已交互 {session.interactions.length} 次
            </span>
          </div>
        </div>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          原则：不替你完成解答，仅按提示等级提供思考方向；每次求助前系统自动保存你的当前思路快照。
        </p>
      </div>

      {/* Collapsible Offline / Custom AI API Config */}
      {showConfig && session.student.groupId === 'ai_assisted' && (
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800">离线 / 自定义 AI 接口设置</span>
            <button
              type="button"
              onClick={() => setShowConfig(false)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              收起
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {AI_PROVIDER_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setDraftAi((prev) => ({
                    provider: p.provider,
                    baseUrl: p.baseUrl,
                    model: p.model,
                    apiKey: p.provider === 'server_proxy' ? '' : prev.apiKey,
                  }));
                  setConnMsg(null);
                }}
                className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded hover:border-blue-400 cursor-pointer"
              >
                {p.label.split('（')[0]}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="panel-ai-provider" className="block text-[11px] text-slate-600 mb-1">
              协议模式
            </label>
            <select
              id="panel-ai-provider"
              value={draftAi.provider}
              onChange={(e) =>
                setDraftAi((p) => ({ ...p, provider: e.target.value as AiApiConfig['provider'] }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
            >
              <option value="server_proxy">系统服务端代理 (/api/hint)</option>
              <option value="openai_compatible">OpenAI 兼容接口 (DeepSeek / 通义千问 / Ollama)</option>
              <option value="gemini_direct">Google Gemini 原生接口</option>
            </select>
          </div>

          {draftAi.provider !== 'server_proxy' && (
            <>
              <div>
                <label htmlFor="panel-ai-url" className="block text-[11px] text-slate-600 mb-1">
                  接口地址 Base URL
                </label>
                <input
                  id="panel-ai-url"
                  type="text"
                  value={draftAi.baseUrl}
                  onChange={(e) => setDraftAi((p) => ({ ...p, baseUrl: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="panel-ai-model" className="block text-[11px] text-slate-600 mb-1">
                    模型名称
                  </label>
                  <input
                    id="panel-ai-model"
                    type="text"
                    value={draftAi.model}
                    onChange={(e) => setDraftAi((p) => ({ ...p, model: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="panel-ai-key" className="block text-[11px] text-slate-600 mb-1">
                    API Key（本地 Ollama 可空）
                  </label>
                  <input
                    id="panel-ai-key"
                    type="password"
                    value={draftAi.apiKey}
                    onChange={(e) => setDraftAi((p) => ({ ...p, apiKey: e.target.value }))}
                    placeholder="sk-..."
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900"
                  />
                </div>
              </div>
            </>
          )}

          {connMsg && (
            <div
              className={`p-2 rounded border text-[11px] ${
                connMsg.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {connMsg.text}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={testingConn}
              onClick={async () => {
                setTestingConn(true);
                onUpdateAiConfig(draftAi);
                const r = await testAiConnection(draftAi);
                setTestingConn(false);
                setConnMsg({ ok: r.ok, text: r.message });
              }}
              className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
            >
              {testingConn ? '测试中…' : '测试连接'}
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateAiConfig(draftAi);
                setConnMsg({ ok: true, text: '已保存接口配置，现在可直接申请提示。' });
              }}
              className="px-3 py-1.5 text-[11px] font-medium text-white bg-blue-700 rounded hover:bg-blue-800 cursor-pointer"
            >
              保存设置
            </button>
          </div>
        </div>
      )}

      {/* Gated / Locked / Control Group State */}
      {!gate.allowed ? (
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Lock className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span>
              {session.student.groupId === 'control_no_ai'
                ? '对照组：无动态AI辅助'
                : session.currentStage === 1
                ? '阶段一：AI辅助锁定'
                : '阶段五：AI辅助已关闭'}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{gate.reason}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmitHint} className="space-y-4">
          {session.currentStage === 4 && (
            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg flex items-start gap-2 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                验证与反思阶段：AI仅会提出检查性提问（如条件相容性、边界检验、反例验证），不会直接替你判对错。
              </span>
            </div>
          )}

          {/* Difficulty Diagnosis */}
          <fieldset>
            <legend className="text-xs font-semibold text-slate-800">
              你现在遇到了什么困难？
            </legend>
            <div className="mt-2 space-y-1.5">
              {DIFFICULTY_OPTIONS.map((opt) => {
                const checked = difficultyType === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-blue-700 bg-blue-50/40 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="difficulty-type"
                      value={opt.id}
                      checked={checked}
                      onChange={() => setDifficultyType(opt.id)}
                      className="mt-0.5 text-blue-700 focus:ring-blue-600"
                    />
                    <span>
                      <span className="font-medium block">{opt.label}</span>
                      <span className="text-slate-500 block mt-0.5">{opt.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* 4-Level Progressive Hint Control */}
          {session.currentStage !== 4 && (
            <fieldset>
              <div className="flex items-baseline justify-between">
                <legend className="text-xs font-semibold text-slate-800">选择渐进提示等级</legend>
                <span className="text-xs text-slate-500">建议从一级逐级提升</span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-lg">
                {HINT_LEVELS.map((h) => {
                  const active = hintLevel === h.level;
                  return (
                    <button
                      key={h.level}
                      type="button"
                      onClick={() => setHintLevel(h.level)}
                      aria-pressed={active}
                      className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {h.level}级
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-800">
                  {HINT_LEVELS[hintLevel - 1].name}（{HINT_LEVELS[hintLevel - 1].strengthLabel}）：
                </span>
                {HINT_LEVELS[hintLevel - 1].summary}
              </p>
            </fieldset>
          )}

          {/* Optional Specific Question */}
          <div>
            <label htmlFor="ai-student-question" className="block text-xs font-semibold text-slate-800">
              补充说明你卡住的具体步骤（选填）
            </label>
            <textarea
              id="ai-student-question"
              rows={2}
              value={studentQuestion}
              onChange={(e) => setStudentQuestion(e.target.value)}
              placeholder="例如：我推出了 a = √3 b，但不确定怎么判断条件③是否矛盾…"
              className="mt-1.5 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {hintError && (
            <div
              role="alert"
              className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{hintError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoadingHint}
            className="w-full py-2.5 px-4 flex items-center justify-center gap-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isLoadingHint
                ? '正在保存当前快照并生成受控提示…'
                : session.currentStage === 4
                ? '保存当前快照并获取验证自查提问'
                : `保存当前快照并申请 ${hintLevel} 级AI提示`}
            </span>
          </button>
        </form>
      )}

      {/* Interaction History & Post-Hint Student Judgement Tagging */}
      {session.interactions.length > 0 && (
        <div className="pt-4 border-t border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900">AI提示记录与你的处理判断</h3>
            <span className="text-xs text-slate-500">保留AI原始文本</span>
          </div>

          <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
            {[...session.interactions].reverse().map((record) => {
              const judged = Boolean(record.studentJudgement);
              const selectedAction =
                draftActions[record.interactionId] ??
                record.studentJudgement?.action ??
                'understood';
              const selectedVerif =
                draftVerif[record.interactionId] ??
                record.studentJudgement?.verificationType ??
                '暂未验证';
              const reasonVal =
                draftReason[record.interactionId] ?? record.studentJudgement?.reason ?? '';

              return (
                <div
                  key={record.interactionId}
                  className="p-3.5 bg-slate-50/80 border border-slate-200 rounded-lg space-y-3"
                >
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono font-semibold text-blue-700">
                      Level {record.hintLevel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>阶段 {record.stageId}</span>
                    <span aria-hidden="true">·</span>
                    <span>{record.supportCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">求助前快照 v{record.preSnapshotVersion}</span>
                  </div>

                  {record.studentQuestion && (
                    <div className="text-xs text-slate-600">
                      <span className="font-medium text-slate-800">我的提问：</span>
                      {record.studentQuestion}
                    </div>
                  )}

                  <div className="p-3 bg-white border border-slate-200 rounded-md text-xs">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                      <span>AI 受控提示（原始回复）</span>
                    </div>
                    <MathText text={record.aiRawResponse} className="text-xs text-slate-800" />
                  </div>

                  {/* Student Response Tagging (RQ2 qualitative coding entry) */}
                  <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">
                        你准备如何处理这条建议？
                      </span>
                      {judged && (
                        <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>已记录</span>
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      {RESPONSE_ACTIONS.map((act) => (
                        <label
                          key={act.id}
                          className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5"
                        >
                          <input
                            type="radio"
                            name={`judgement-${record.interactionId}`}
                            checked={selectedAction === act.id}
                            onChange={() =>
                              setDraftActions((prev) => ({
                                ...prev,
                                [record.interactionId]: act.id,
                              }))
                            }
                            className="text-blue-700 focus:ring-blue-600"
                          />
                          <span>{act.label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <div>
                        <label
                          htmlFor={`verif-${record.interactionId}`}
                          className="block text-[11px] text-slate-600 mb-1"
                        >
                          你采取了哪种验证方式？
                        </label>
                        <select
                          id={`verif-${record.interactionId}`}
                          value={selectedVerif}
                          onChange={(e) =>
                            setDraftVerif((prev) => ({
                              ...prev,
                              [record.interactionId]: e.target.value as VerificationType,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
                        >
                          {VERIFICATION_TYPES.map((vt) => (
                            <option key={vt} value={vt}>
                              {vt}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`reason-${record.interactionId}`}
                          className="block text-[11px] text-slate-600 mb-1"
                        >
                          简要说明理由（为何采纳、修改或拒绝）：
                        </label>
                        <input
                          id={`reason-${record.interactionId}`}
                          type="text"
                          value={reasonVal}
                          onChange={(e) =>
                            setDraftReason((prev) => ({
                              ...prev,
                              [record.interactionId]: e.target.value,
                            }))
                          }
                          placeholder="例如：用余弦定理验证后发现条件③矛盾，决定改选条件①"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSaveJudgement(record)}
                      className="w-full py-1.5 px-3 text-xs font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      {judged ? '更新处理判断' : '保存处理判断'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
};
