import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { MathTask } from '../types/experiment';
import { MathText } from './MathText';

interface TeacherTaskConfigViewProps {
  tasks: MathTask[];
  onSaveTasks: (updatedTasks: MathTask[]) => Promise<boolean>;
  onResetTasks: () => Promise<boolean>;
}

export const TeacherTaskConfigView: React.FC<TeacherTaskConfigViewProps> = ({
  tasks,
  onSaveTasks,
  onResetTasks,
}) => {
  const [draftTasks, setDraftTasks] = useState<MathTask[]>(tasks);
  const [selectedTaskId, setSelectedTaskId] = useState<string>(tasks[0]?.id ?? '');
  const [showStemPreview, setShowStemPreview] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    setDraftTasks(tasks);
  }, [tasks]);

  const currentTask =
    draftTasks.find((t) => t.id === selectedTaskId) ?? draftTasks[0] ?? null;

  const updateCurrentTask = (updater: (t: MathTask) => MathTask) => {
    if (!currentTask) return;
    setDraftTasks((prev) => prev.map((t) => (t.id === currentTask.id ? updater(t) : t)));
    setStatusMessage('');
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    setSaving(true);
    try {
      const ok = await onSaveTasks(draftTasks);
      if (ok) {
        setStatusMessage('题目文本、选项及 AI 提示规范已保存，学生端与 AI 辅导老师将立即同步生效。');
      } else {
        setErrorMessage('保存配置未能成功，请检查教师端登录状态后重试。');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setErrorMessage('');
    setStatusMessage('');
    setSaving(true);
    try {
      const ok = await onResetTasks();
      if (ok) {
        setStatusMessage('已恢复为默认的四道高考开放题配置。');
      } else {
        setErrorMessage('恢复默认配置失败，请重试。');
      }
    } finally {
      setSaving(false);
    }
  };

  if (!currentTask) return null;

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-700">教师专属菜单 · 题目与选项动态配置</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            数学问题文本、条件选项与 AI 提示边界配置
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            修改后的题干文字、LaTeX 公式、待选条件选项以及验证清单会实时同步至学生端工作台与受控 AI 辅导提示词。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={handleResetDefaults}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>恢复默认四题</span>
          </button>
        </div>
      </section>

      {/* Task Switch Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto w-fit">
        {draftTasks.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSelectedTaskId(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              selectedTaskId === t.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.code} · {t.shortTitle}
          </button>
        ))}
      </div>

      {/* Config Form */}
      <form onSubmit={handleSaveAll} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Stem & Options Editor */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-100">
            1. 题干文本与基本属性
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cfg-title" className="block text-xs font-medium text-slate-700">
                题目完整标题
              </label>
              <input
                id="cfg-title"
                type="text"
                value={currentTask.title}
                onChange={(e) => updateCurrentTask((t) => ({ ...t, title: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="cfg-short" className="block text-xs font-medium text-slate-700">
                导航简称
              </label>
              <input
                id="cfg-short"
                type="text"
                value={currentTask.shortTitle}
                onChange={(e) => updateCurrentTask((t) => ({ ...t, shortTitle: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="cfg-domain" className="block text-xs font-medium text-slate-700">
                数学知识领域
              </label>
              <input
                id="cfg-domain"
                type="text"
                value={currentTask.domain}
                onChange={(e) => updateCurrentTask((t) => ({ ...t, domain: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="cfg-feature" className="block text-xs font-medium text-slate-700">
                开放性问题特征
              </label>
              <input
                id="cfg-feature"
                type="text"
                value={currentTask.problemFeature}
                onChange={(e) =>
                  updateCurrentTask((t) => ({ ...t, problemFeature: e.target.value }))
                }
                className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="cfg-mode" className="block text-xs font-medium text-slate-700">
                选项交互模式
              </label>
              <select
                id="cfg-mode"
                value={currentTask.selectionMode}
                onChange={(e) =>
                  updateCurrentTask((t) => ({
                    ...t,
                    selectionMode: e.target.value as MathTask['selectionMode'],
                  }))
                }
                className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                <option value="single">单选 1 个条件</option>
                <option value="pair">选 2 个命题证第 3 个</option>
                <option value="construct">多选转化维度（构造题）</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="cfg-stem" className="block text-xs font-medium text-slate-700">
                题干内容（支持 $...$ 行内公式与 $$...$$ 独立公式）
              </label>
              <button
                type="button"
                onClick={() => setShowStemPreview((v) => !v)}
                className="flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showStemPreview ? '收起效果预览' : '预览公式渲染'}</span>
              </button>
            </div>
            <textarea
              id="cfg-stem"
              rows={5}
              value={currentTask.stemLatex}
              onChange={(e) => updateCurrentTask((t) => ({ ...t, stemLatex: e.target.value }))}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
            />
            {showStemPreview && (
              <div className="mt-2.5 p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                <div className="text-[11px] font-medium text-slate-500 mb-1.5">学生端显示预览</div>
                <MathText text={currentTask.stemLatex} />
              </div>
            )}
          </div>

          {/* Condition Options Editor */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">2. 条件 / 选项列表配置</h3>
                <p className="text-xs text-slate-500">阶段二供学生勾选的条件、命题或构造维度。</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateCurrentTask((t) => ({
                    ...t,
                    conditions: [
                      ...t.conditions,
                      {
                        id: `opt_${Date.now().toString(36)}`,
                        label: `条件${t.conditions.length + 1}`,
                        latex: '',
                      },
                    ],
                  }))
                }
                className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>新增选项</span>
              </button>
            </div>

            <div>
              <label htmlFor="cfg-cond-prompt" className="block text-xs font-medium text-slate-700">
                选项上方提示语
              </label>
              <input
                id="cfg-cond-prompt"
                type="text"
                value={currentTask.conditionPrompt}
                onChange={(e) =>
                  updateCurrentTask((t) => ({ ...t, conditionPrompt: e.target.value }))
                }
                className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
              />
            </div>

            <div className="space-y-2.5">
              {currentTask.conditions.map((cond, idx) => (
                <div
                  key={cond.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label={`选项${idx + 1}名称`}
                      value={cond.label}
                      onChange={(e) =>
                        updateCurrentTask((t) => ({
                          ...t,
                          conditions: t.conditions.map((c, i) =>
                            i === idx ? { ...c, label: e.target.value } : c
                          ),
                        }))
                      }
                      placeholder="选项名称（如：条件①）"
                      className="w-28 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-md text-slate-900"
                    />
                    <input
                      type="text"
                      aria-label={`选项${idx + 1}公式或文本`}
                      value={cond.latex}
                      onChange={(e) =>
                        updateCurrentTask((t) => ({
                          ...t,
                          conditions: t.conditions.map((c, i) =>
                            i === idx ? { ...c, latex: e.target.value } : c
                          ),
                        }))
                      }
                      placeholder="LaTeX 内容（无需外层 $）"
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900"
                    />
                    {currentTask.conditions.length > 1 && (
                      <button
                        type="button"
                        aria-label={`删除${cond.label}`}
                        onClick={() =>
                          updateCurrentTask((t) => ({
                            ...t,
                            conditions: t.conditions.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 text-slate-500 hover:text-red-600 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {cond.latex && (
                    <div className="text-xs text-slate-600 pl-1">
                      预览：<MathText text={`$${cond.latex}$`} className="inline" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Verification Checklist & AI Guardrails */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-100">
            3. 验证清单与 AI 边界配置
          </h2>

          <div>
            <label htmlFor="cfg-checklist" className="block text-xs font-medium text-slate-700">
              阶段四验证自查清单（每行一条）
            </label>
            <textarea
              id="cfg-checklist"
              rows={5}
              value={currentTask.verificationChecklist.join('\n')}
              onChange={(e) =>
                updateCurrentTask((t) => ({
                  ...t,
                  verificationChecklist: e.target.value.split('\n').filter((line) => line.trim()),
                }))
              }
              className="mt-1.5 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="cfg-allowed" className="block text-xs font-medium text-slate-700">
              允许 AI 提供的帮助（每行一条）
            </label>
            <textarea
              id="cfg-allowed"
              rows={4}
              value={currentTask.aiAllowed.join('\n')}
              onChange={(e) =>
                updateCurrentTask((t) => ({
                  ...t,
                  aiAllowed: e.target.value.split('\n').filter((line) => line.trim()),
                }))
              }
              className="mt-1.5 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="cfg-prohibited" className="block text-xs font-medium text-slate-700">
              严格禁止 AI 执行的行为（每行一条）
            </label>
            <textarea
              id="cfg-prohibited"
              rows={4}
              value={currentTask.aiProhibited.join('\n')}
              onChange={(e) =>
                updateCurrentTask((t) => ({
                  ...t,
                  aiProhibited: e.target.value.split('\n').filter((line) => line.trim()),
                }))
              }
              className="mt-1.5 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          {errorMessage && (
            <div role="alert" className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {errorMessage}
            </div>
          )}

          {statusMessage && (
            <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 flex items-center justify-center gap-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? '正在保存配置…' : '保存全部题目与选项配置'}</span>
          </button>
        </section>
      </form>
    </main>
  );
};
