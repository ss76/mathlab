import React, { useMemo, useRef, useState } from 'react';
import { BookOpen, Download, ExternalLink, FileSpreadsheet, FileUp } from 'lucide-react';
import { ExperimentSession, MathTask } from '../types/experiment';
import { exportSessionsToExcel, parseImportedSessionsFile } from '../utils/excelExport';
import {
  computeQuestionnaireStats,
  serializeQuestionnairesToCsv,
} from '../utils/researchMetrics';

interface TeacherQuestionnaireViewProps {
  sessions: ExperimentSession[];
  tasks: MathTask[];
  teacherName: string;
  onInspectStudentLog: (sessionId: string) => void;
  onImportSessions: (imported: ExperimentSession[]) => Promise<number>;
  onOpenManuals: () => void;
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const TeacherQuestionnaireView: React.FC<TeacherQuestionnaireViewProps> = ({
  sessions,
  tasks,
  teacherName,
  onInspectStudentLog,
  onImportSessions,
  onOpenManuals,
}) => {
  const [taskFilter, setTaskFilter] = useState<string>('all');
  const [groupFilter, setGroupFilter] = useState<'all' | 'ai_assisted' | 'control_no_ai'>('all');
  const [importFeedback, setImportFeedback] = useState<string>('');
  const importInputRef = useRef<HTMLInputElement>(null);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (!s.questionnaire) return false;
      if (taskFilter !== 'all' && s.taskId !== taskFilter) return false;
      if (groupFilter !== 'all' && s.student.groupId !== groupFilter) return false;
      return true;
    });
  }, [sessions, taskFilter, groupFilter]);

  const qStats = useMemo(() => computeQuestionnaireStats(filteredSessions), [filteredSessions]);

  const handleExportCsv = () => {
    downloadCsv(
      `ai-mathlab-questionnaires-${new Date().toISOString().slice(0, 10)}.csv`,
      serializeQuestionnairesToCsv(filteredSessions)
    );
  };

  const handleExportExcel = () => {
    exportSessionsToExcel(
      filteredSessions.length > 0 ? filteredSessions : sessions,
      tasks,
      `AI-MathLab_问卷与过程汇总_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const collected: ExperimentSession[] = [];
      for (const f of Array.from(files)) {
        const parsed = await parseImportedSessionsFile(f);
        collected.push(...parsed);
      }
      if (collected.length === 0) {
        setImportFeedback('未从所选文件中解析到有效的学生作答记录。');
        return;
      }
      const count = await onImportSessions(collected);
      setImportFeedback(`已成功导入并合并 ${count} 份学生作答记录。`);
      window.setTimeout(() => setImportFeedback(''), 4000);
    } catch {
      setImportFeedback('导入文件解析失败，请确认文件格式为本平台导出的 .xlsx 或 .json。');
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-700">
            教师专属菜单 · 当前登录：{teacherName}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">学生实验问卷结果与主观反馈</h1>
          <p className="mt-1 text-xs text-slate-500">
            汇总学生在阶段五提交的 5 级量表评分与开放式访谈备注，支持批量导入离线答卷、按题目与分组筛选及导出 Excel / CSV。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            multiple
            accept=".xlsx,.xls,.json"
            onChange={(e) => void handleImportFiles(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 flex items-center gap-1.5 cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>导入学生答卷 (.xlsx/.json)</span>
          </button>
          <button
            type="button"
            onClick={onOpenManuals}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>教师与运维手册</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>导出 CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>导出 Excel (.xlsx)</span>
          </button>
        </div>
      </section>

      {importFeedback && (
        <div
          role="status"
          className="p-3 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg"
        >
          {importFeedback}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setTaskFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              taskFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            全部题目
          </button>
          {tasks.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTaskFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                taskFilter === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.code} · {t.shortTitle}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: '全部组别' },
              { id: 'ai_assisted', label: 'AI辅助组' },
              { id: 'control_no_ai', label: '无AI对照组' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroupFilter(g.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                groupFilter === g.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Column Likert Aggregates */}
      <section aria-label="问卷维度统计均值" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {qStats.dimensions.map((dim) => (
          <div key={dim.key} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div>
              <div className="text-xs text-slate-500">{dim.label}</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {dim.mean !== null ? dim.mean.toFixed(2) : '—'}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  有效样本 {dim.count} 份（满分 5）
                </span>
              </div>
            </div>

            <div className="space-y-1">
              {([5, 4, 3, 2, 1] as const).map((score) => {
                const count = dim.distribution[score];
                const pct = dim.count > 0 ? Math.round((count / dim.count) * 100) : 0;
                return (
                  <div key={score} className="flex items-center gap-2 text-[11px] tabular-nums">
                    <span className="w-6 text-slate-500 font-mono">{score}分</span>
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-700 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-slate-600">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {/* Detailed Questionnaire Responses Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            已提交问卷明细（共 {qStats.totalSubmitted} 份：AI组 {qStats.aiGroupSubmitted} · 对照组{' '}
            {qStats.controlGroupSubmitted}）
          </h2>
          <span className="text-xs text-slate-500">量表分值：1=非常不同意，5=非常同意</span>
        </div>

        {filteredSessions.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">当前筛选条件下暂无已提交的问卷记录。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">匿名编号</th>
                  <th className="py-3 px-3 font-medium">分组</th>
                  <th className="py-3 px-3 font-medium">题目</th>
                  <th className="py-3 px-3 font-medium text-center">AI有帮助</th>
                  <th className="py-3 px-3 font-medium text-center">能判断AI</th>
                  <th className="py-3 px-3 font-medium text-center">思路改变</th>
                  <th className="py-3 px-3 font-medium text-center">独立信心</th>
                  <th className="py-3 px-4 font-medium">学生主观反馈与修改说明</th>
                  <th className="py-3 px-4 font-medium text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSessions.map((s) => {
                  const task = tasks.find((t) => t.id === s.taskId);
                  const q = s.questionnaire!;
                  const isAi = s.student.groupId === 'ai_assisted';
                  return (
                    <tr key={s.sessionId} className="hover:bg-slate-50/60 align-top">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900">
                          {s.student.studentId}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {s.student.grade} · {s.student.mathLevel}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        {isAi ? 'AI辅助组' : '无AI对照组'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                        {task ? `${task.code} · ${task.shortTitle}` : s.taskId}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-800">
                        {isAi ? q.aiHelpfulness : '—'}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-800">
                        {isAi ? q.canJudgeAi : '—'}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-800">
                        {q.changedStrategy}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-800">
                        {q.independentConfidence}
                      </td>
                      <td className="py-3 px-4 max-w-md space-y-1 text-slate-700">
                        {q.openComment && (
                          <p className="text-slate-900">“{q.openComment}”</p>
                        )}
                        {s.work.stage5RevisionSummary && (
                          <p className="text-[11px] text-slate-500">
                            思路说明：{s.work.stage5RevisionSummary}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onInspectStudentLog(s.sessionId)}
                          className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline cursor-pointer"
                        >
                          <span>过程日志</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
};
