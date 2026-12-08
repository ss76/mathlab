import React, { useState } from 'react';
import { HINT_LEVELS, DEFAULT_MODEL_VERSION, PROMPT_VERSION } from '../data/tasks';
import { MathTask } from '../types/experiment';
import { MathText } from './MathText';

interface ProtocolGuideViewProps {
  tasks: MathTask[];
}

export const ProtocolGuideView: React.FC<ProtocolGuideViewProps> = ({ tasks }) => {
  const [selectedTaskId, setSelectedTaskId] = useState(tasks[0]?.id ?? '');
  const currentTask = tasks.find((t) => t.id === selectedTaskId) ?? tasks[0];

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      {/* Header */}
      <section className="pb-6 border-b border-slate-200">
        <p className="text-xs font-medium text-blue-700">研究型功能设计与数据采集规范</p>
        <h1 className="mt-1.5 text-2xl font-bold text-slate-900">
          四道高考开放题任务配置与 RQ1–RQ3 实证映射
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>固定模型版本：<span className="font-mono text-slate-700">{DEFAULT_MODEL_VERSION}</span></span>
          <span aria-hidden="true">·</span>
          <span>固定提示词版本：<span className="font-mono text-slate-700">{PROMPT_VERSION}</span></span>
          <span aria-hidden="true">·</span>
          <span>实验设计：前测 → AI辅助组 / 无AI对照组（同五阶段结构）→ 后测</span>
        </div>
      </section>

      {/* Section 1: 4 Tasks & Guardrails */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">一、四道研究任务与差异化AI边界</h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {tasks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTaskId(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedTaskId === t.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.code} · {t.shortTitle}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div>
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold text-slate-800">{currentTask.taskVersion}</span>
              <span aria-hidden="true">·</span>
              <span>{currentTask.domain}</span>
              <span aria-hidden="true">·</span>
              <span>{currentTask.problemFeature}</span>
            </div>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">{currentTask.title}</h3>
            <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm">
              <MathText text={currentTask.stemLatex} />
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {currentTask.conditions.map((c) => (
                  <div
                    key={c.id}
                    className="px-3 py-2 bg-white border border-slate-200 rounded-md text-xs"
                  >
                    <div className="font-semibold text-slate-800">{c.label}</div>
                    <MathText text={`$${c.latex}$`} className="mt-1 text-slate-700" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-slate-900">允许AI提供的受控帮助</h4>
              <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5">
                {currentTask.aiAllowed.map((item, idx) => (
                  <li key={idx}>
                    <MathText text={item} />
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-slate-900">严格禁止AI执行的行为</h4>
              <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5">
                {currentTask.aiProhibited.map((item, idx) => (
                  <li key={idx}>
                    <MathText text={item} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: 4-Level Progressive Hint Policy */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">二、四级渐进式受控AI提示策略</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {HINT_LEVELS.map((h) => (
            <div key={h.level} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="text-xs text-slate-500 flex items-center justify-between">
                  <span className="font-mono font-semibold text-blue-700">Level {h.level}</span>
                  <span>{h.strengthLabel}</span>
                </div>
                <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{h.name}</h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{h.summary}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                <MathText text={h.example} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: RQ1-RQ3 & Coding Scheme */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">三、三大研究问题（RQ1–RQ3）与采集数据映射</h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="text-xs font-mono font-semibold text-blue-700">RQ1 · 解题过程特征</div>
            <h3 className="text-sm font-semibold text-slate-900">
              高中生在解决不同开放性数学问题时呈现出怎样的理解、策略、推理与验证行为？
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              对应数据：阶段一独立初始作答、条件选择及其回溯变更记录、各阶段停留时长与编辑次数、最终解答及五维20分人工盲评得分。
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="text-xs font-mono font-semibold text-blue-700">RQ2 · AI支持与响应机制</div>
            <h3 className="text-sm font-semibold text-slate-900">
              生成式AI在解题中提供了哪些支持？学生如何采纳、修改或拒绝AI建议？
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              对应数据：求助前自动快照、1–4级提示类型与未篡改原始AI文本、学生即时判断标签（直接采纳 / 修改后采纳 / 有依据拒绝 / 暂不确定）与验证方式（数学 / 条件 / 逻辑 / 反例验证）。
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="text-xs font-mono font-semibold text-blue-700">RQ3 · 互动模式与解答质量关联</div>
            <h3 className="text-sm font-semibold text-slate-900">
              不同人机交互模式与学生最终数学解答质量之间存在怎样的关系？
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              对应数据：四类互动模式（依赖型 / 合作型 / 审查型 / 低互动型）、AI介入前后版本差异、五维人工盲评得分、前测基线与后测问卷（仅做关联分析，审慎区分因果）。
            </p>
          </div>
        </div>
      </section>
    </main>
  );
};
