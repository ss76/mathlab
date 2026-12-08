import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FileUp,
} from 'lucide-react';
import { ExperimentSession, MathTask, RubricRating } from '../types/experiment';
import { exportSessionsToExcel, parseImportedSessionsFile } from '../utils/excelExport';
import {
  classifyInteractionPattern,
  computeAggregateStats,
  computeRubricTotal,
  computeVersionDiff,
  serializeEventsToCsv,
  serializeInteractionsToCsv,
  serializeSessionsToCsv,
} from '../utils/researchMetrics';
import { MathText } from './MathText';

interface ResearcherConsoleProps {
  sessions: ExperimentSession[];
  tasks: MathTask[];
  initialSelectedSessionId?: string | null;
  onSaveRubricRating: (sessionId: string, rating: RubricRating) => void;
  onImportSessions: (imported: ExperimentSession[]) => Promise<number>;
  onOpenManuals: () => void;
}

type DetailTab = 'versions' | 'interactions' | 'events' | 'rubric';

const RUBRIC_DIMENSIONS: {
  key: keyof RubricRating['dimensions'];
  label: string;
}[] = [
  { key: 'understanding', label: '问题理解' },
  { key: 'strategy', label: '策略选择' },
  { key: 'reasoning', label: '数学推理' },
  { key: 'verification', label: '结论验证' },
  { key: 'expression', label: '数学表达' },
];

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ResearcherConsole: React.FC<ResearcherConsoleProps> = ({
  sessions,
  tasks,
  initialSelectedSessionId,
  onSaveRubricRating,
  onImportSessions,
  onOpenManuals,
}) => {
  const [blindMode, setBlindMode] = useState<boolean>(false);
  const [taskFilter, setTaskFilter] = useState<string>('all');
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    initialSelectedSessionId ?? sessions[0]?.sessionId ?? ''
  );
  const [detailTab, setDetailTab] = useState<DetailTab>('versions');
  const [importFeedback, setImportFeedback] = useState<string>('');
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialSelectedSessionId) {
      setSelectedSessionId(initialSelectedSessionId);
      setTaskFilter('all');
    }
  }, [initialSelectedSessionId]);

  // Rubric grading form state
  const [raterId, setRaterId] = useState<string>('Rater-B');
  const [scores, setScores] = useState<RubricRating['dimensions']>({
    understanding: 3,
    strategy: 3,
    reasoning: 3,
    verification: 2,
    expression: 3,
  });
  const [rubricNotes, setRubricNotes] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string>('');

  const filteredSessions = useMemo(() => {
    if (taskFilter === 'all') return sessions;
    return sessions.filter((s) => s.taskId === taskFilter);
  }, [sessions, taskFilter]);

  const selectedSession =
    filteredSessions.find((s) => s.sessionId === selectedSessionId) ??
    filteredSessions[0] ??
    null;

  useEffect(() => {
    if (!selectedSession) return;
    if (selectedSession.rubricRating) {
      setRaterId(selectedSession.rubricRating.raterId);
      setScores(selectedSession.rubricRating.dimensions);
      setRubricNotes(selectedSession.rubricRating.notes);
    } else {
      setScores({
        understanding: 2,
        strategy: 2,
        reasoning: 2,
        verification: 2,
        expression: 2,
      });
      setRubricNotes('');
    }
    setSavedNotice('');
  }, [selectedSession?.sessionId]);

  const stats = useMemo(() => computeAggregateStats(sessions), [sessions]);
  const selectedTask = selectedSession
    ? tasks.find((t) => t.id === selectedSession.taskId) ?? tasks[0] ?? null
    : null;
  const versionDiff = selectedSession ? computeVersionDiff(selectedSession.versions) : null;
  const selectedPattern = selectedSession
    ? classifyInteractionPattern(selectedSession.interactions, selectedSession.student.groupId)
    : '低互动型';

  const handleSaveRating = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    const totalScore = computeRubricTotal(scores);
    onSaveRubricRating(selectedSession.sessionId, {
      raterId: raterId.trim() || 'Rater-1',
      blindModeUsed: blindMode,
      ratedAt: new Date().toISOString(),
      dimensions: { ...scores },
      totalScore,
      notes: rubricNotes.trim(),
    });
    setSavedNotice(`已保存人工评分（${totalScore}/20 分）`);
    window.setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleExportJson = () => {
    triggerDownload(
      `ai-mathlab-dataset-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(sessions, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleExportSessionsCsv = () => {
    triggerDownload(
      `ai-mathlab-responses-scores-${new Date().toISOString().slice(0, 10)}.csv`,
      serializeSessionsToCsv(sessions),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportEventsCsv = () => {
    triggerDownload(
      `ai-mathlab-event-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      serializeEventsToCsv(sessions),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportInteractionsCsv = () => {
    triggerDownload(
      `ai-mathlab-ai-interactions-${new Date().toISOString().slice(0, 10)}.csv`,
      serializeInteractionsToCsv(sessions),
      'text/csv;charset=utf-8'
    );
  };

  const handleExportExcel = () => {
    exportSessionsToExcel(
      filteredSessions.length > 0 ? filteredSessions : sessions,
      tasks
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
      setImportFeedback(`已成功导入并合并 ${count} 份学生作答记录（含过程快照与操作日志）。`);
      window.setTimeout(() => setImportFeedback(''), 4000);
    } catch {
      setImportFeedback('解析学生文件失败，请确认上传的是本平台导出的 .xlsx 或 .json 文件。');
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header & Export Toolbar */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-700">教师专属菜单 · 过程日志、版本演变与人工盲评</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            学生解题过程日志与 20 分制人工盲评
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            遵循研究规范：最终数学解答质量由学科专家结合各题评分锚点独立人工评分，AI不作为唯一评价者。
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
            className="px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>导入学生文件</span>
          </button>
          <button
            type="button"
            onClick={onOpenManuals}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>教师与运维手册</span>
          </button>
          <button
            type="button"
            onClick={() => setBlindMode((b) => !b)}
            aria-pressed={blindMode}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              blindMode
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {blindMode ? (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{blindMode ? '盲评模式：已隐藏分组' : '开启盲评模式'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportSessionsCsv}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>作答 CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportInteractionsCsv}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>AI交互 CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportEventsCsv}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>事件日志 CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>全量 JSON</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>导出全量 Excel (.xlsx)</span>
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

      {/* 4-Column Quantitative Summary Strip */}
      <section aria-label="实验样本统计指标" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">采集实验样本</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalSessions}
            <span className="text-xs font-normal text-slate-500 ml-1.5">
              （已完成 {stats.completedSessions}）
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {blindMode
              ? '盲评模式下已隐藏组别分布'
              : `AI辅助组 ${stats.aiGroupCount} · 无AI对照组 ${stats.controlGroupCount}`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">人工评分均值（满分 20）</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {blindMode
              ? '盲评隐藏'
              : stats.aiMeanScore !== null
              ? `${stats.aiMeanScore} / ${stats.controlMeanScore ?? '—'}`
              : '待评分'}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {blindMode ? '关闭盲评后可查看组间对照均分' : 'AI辅助组均分 / 无AI对照组均分'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">受控AI提示触发次数</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalInteractions}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            L1:{stats.hintLevelCounts[1]} · L2:{stats.hintLevelCounts[2]} · L3:{stats.hintLevelCounts[3]} · L4:{stats.hintLevelCounts[4]}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">人机互动模式分布（RQ3）</div>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs tabular-nums text-slate-700">
            <span>合作型：{stats.patternCounts['合作型']}</span>
            <span>审查型：{stats.patternCounts['审查型']}</span>
            <span>依赖型：{stats.patternCounts['依赖型']}</span>
            <span>低互动型：{stats.patternCounts['低互动型']}</span>
          </div>
        </div>
      </section>

      {/* Task Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setTaskFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              taskFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            全部题目 ({sessions.length})
          </button>
          {tasks.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTaskFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                taskFilter === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.code} · {t.shortTitle}
            </button>
          ))}
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Sample List */}
        <section
          aria-label="实验样本列表"
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>被试作答记录（点击检视）</span>
            <span className="tabular-nums text-slate-500">{filteredSessions.length} 条</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {filteredSessions.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">该题目下暂无实验样本。</p>
            ) : (
              filteredSessions.map((s) => {
                const t = tasks.find((tk) => tk.id === s.taskId) ?? tasks[0];
                const isSelected = selectedSession?.sessionId === s.sessionId;
                const pat = classifyInteractionPattern(s.interactions, s.student.groupId);
                return (
                  <button
                    key={s.sessionId}
                    type="button"
                    onClick={() => setSelectedSessionId(s.sessionId)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-mono font-semibold text-slate-900">
                        {s.student.studentId}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-700">
                        {s.rubricRating ? `${s.rubricRating.totalScore}/20 分` : '未评分'}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-600 truncate">
                      {t.code} · {t.shortTitle}
                    </div>
                    <div className="mt-1.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 tabular-nums">
                      <span>{blindMode ? '组别已隐藏（盲评）' : s.student.groupId === 'ai_assisted' ? 'AI辅助组' : '无AI对照组'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{s.versions.length} 版本</span>
                      {!blindMode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{pat}</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Selected Session Detailed Inspector & Blind Rubric Grader */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          {!selectedSession || !selectedTask ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              请从左侧列表选择一条实验记录进行查看或人工盲评。
            </p>
          ) : (
            <>
              {/* Session Header */}
              <div className="pb-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono font-semibold text-slate-900">
                      {selectedSession.student.studentId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedSession.student.grade}</span>
                    <span aria-hidden="true">·</span>
                    <span>基础：{selectedSession.student.mathLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      前测：{selectedSession.student.preTestScore ?? '未填'}
                    </span>
                    {!blindMode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-blue-700">
                          {selectedSession.student.groupId === 'ai_assisted'
                            ? `AI辅助组（${selectedPattern}）`
                            : '无AI对照组'}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{selectedTask.title}</h2>
                </div>

                {/* Sub-navigation Tabs */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'versions', label: '版本对比' },
                      { id: 'interactions', label: 'AI交互与编码' },
                      { id: 'events', label: '事件日志' },
                      { id: 'rubric', label: '20分制盲评' },
                    ] as { id: DetailTab; label: string }[]
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDetailTab(tab.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        detailTab === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB 1: Version Diff & Snapshots */}
              {detailTab === 'versions' && versionDiff && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                      <div className="text-xs font-semibold text-slate-700">
                        阶段一：AI介入前原始思路
                      </div>
                      <p className="text-xs text-slate-500">
                        题目理解：{selectedSession.work.stage1Understanding || '（未填）'}
                      </p>
                      <div className="pt-2 border-t border-slate-200/80 text-sm text-slate-800 whitespace-pre-wrap">
                        {selectedSession.work.stage1InitialPlan || '（未填）'}
                      </div>
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span>阶段五：最终独立解答</span>
                        {versionDiff.conditionsChanged && (
                          <span className="text-blue-700 font-medium">条件选择曾发生调整</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        最终选用条件：{selectedSession.work.stage2SelectedConditions.join(', ') || '未标注'}
                      </div>
                      <div className="pt-2 border-t border-slate-200/80 text-sm">
                        <MathText
                          text={
                            selectedSession.work.stage5FinalAnswer ||
                            selectedSession.work.stage3ReasoningProcess ||
                            '（尚未提交最终解答）'
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {selectedSession.work.stage5RevisionSummary && (
                    <div className="p-3.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">学生自述修改原因：</span>
                      {selectedSession.work.stage5RevisionSummary}
                    </div>
                  )}

                  {/* Full Version History Timeline */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-800">
                      完整版本快照轨迹（共 {selectedSession.versions.length} 个版本）
                    </h3>
                    <div className="space-y-2">
                      {selectedSession.versions.map((v) => (
                        <div
                          key={v.snapshotId}
                          className="p-3 bg-white border border-slate-200 rounded-lg text-xs flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-slate-500">
                              <span className="font-mono font-semibold text-slate-900">
                                v{v.version}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>阶段 {v.stageId}</span>
                              <span aria-hidden="true">·</span>
                              <span>{v.trigger}</span>
                            </div>
                            <p className="text-slate-700">{v.summaryText}</p>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                            {new Date(v.timestamp).toLocaleString('zh-CN', { hour12: false })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: AI Interactions & RQ2 Coding */}
              {detailTab === 'interactions' && (
                <div className="space-y-4">
                  {blindMode ? (
                    <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg text-center space-y-2">
                      <p className="text-sm font-semibold text-slate-800">
                        盲评模式下已屏蔽人机交互记录
                      </p>
                      <p className="text-xs text-slate-600">
                        为避免评分者知晓该被试属于AI辅助组还是对照组，请先在「20分制盲评」标签页完成独立评分，再关闭盲评模式查看交互细节。
                      </p>
                    </div>
                  ) : selectedSession.interactions.length === 0 ? (
                    <p className="text-sm text-slate-500 py-8 text-center">
                      该会话未产生AI交互记录（对照组或全程独立完成）。
                    </p>
                  ) : (
                    selectedSession.interactions.map((inter, idx) => (
                      <div
                        key={inter.interactionId}
                        className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold text-blue-700">
                              #{idx + 1} · Level {inter.hintLevel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>阶段 {inter.stageId}</span>
                            <span aria-hidden="true">·</span>
                            <span>AI支持方式：{inter.supportCategory}</span>
                            <span aria-hidden="true">·</span>
                            <span>求助前快照 v{inter.preSnapshotVersion}</span>
                          </div>
                          <span className="font-mono text-[11px]">
                            {inter.modelVersion} / {inter.promptVersion}
                          </span>
                        </div>

                        <div>
                          <span className="font-semibold text-slate-800">困难自评：</span>
                          <span className="text-slate-700">{inter.difficultyLabel}</span>
                          {inter.studentQuestion && (
                            <p className="mt-1 text-slate-700">
                              <span className="font-semibold text-slate-800">学生提问：</span>
                              {inter.studentQuestion}
                            </p>
                          )}
                        </div>

                        <div className="p-3 bg-white border border-slate-200 rounded-md">
                          <div className="text-[11px] font-medium text-slate-500 mb-1">
                            AI 原始输出（未经改写）
                          </div>
                          <MathText text={inter.aiRawResponse} className="text-xs text-slate-800" />
                        </div>

                        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          {inter.studentJudgement ? (
                            <div className="space-y-1">
                              <div className="text-slate-800 font-medium">
                                学生响应：{inter.studentJudgement.actionLabel}
                                <span className="text-slate-400 mx-2">·</span>
                                验证行为：{inter.studentJudgement.verificationType}
                              </div>
                              {inter.studentJudgement.reason && (
                                <p className="text-slate-600">
                                  理由说明：{inter.studentJudgement.reason}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">学生尚未填写对该条建议的处理判断</span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 3: Behavior Event Logs */}
              {detailTab === 'events' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-5 gap-2 text-center">
                    {([1, 2, 3, 4, 5] as const).map((sid) => (
                      <div key={sid} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="text-[11px] text-slate-500">阶段 {sid}</div>
                        <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                          {selectedSession.phaseDurationsSec[sid] ?? 0}s
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 font-medium">时间</th>
                          <th className="py-2.5 px-3 font-medium">阶段</th>
                          <th className="py-2.5 px-3 font-medium">事件类型</th>
                          <th className="py-2.5 px-3 font-medium">事件内容</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedSession.events.map((ev) => (
                          <tr key={ev.eventId}>
                            <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                              {new Date(ev.timestamp).toLocaleTimeString('zh-CN', { hour12: false })}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                              阶段 {ev.stageId}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                              {ev.eventType}
                            </td>
                            <td className="py-2 px-3 text-slate-800">{ev.eventValue}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 4: 20-Point Blind Manual Rubric Grader */}
              {detailTab === 'rubric' && (
                <form onSubmit={handleSaveRating} className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="flex items-center gap-3">
                      <label htmlFor="rater-id" className="text-xs font-medium text-slate-700">
                        评分者编号：
                      </label>
                      <input
                        id="rater-id"
                        type="text"
                        value={raterId}
                        onChange={(e) => setRaterId(e.target.value)}
                        className="w-32 px-2.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900"
                      />
                    </div>
                    <div className="text-sm font-semibold text-slate-900 tabular-nums">
                      当前总分：
                      <span className="text-blue-700 font-mono text-lg ml-1">
                        {computeRubricTotal(scores)}
                      </span>
                      <span className="text-xs font-normal text-slate-500"> / 20 分</span>
                    </div>
                  </div>

                  {/* Quick View of Final Answer while grading */}
                  <div className="p-3.5 bg-white border border-slate-200 rounded-lg text-xs space-y-1">
                    <div className="font-semibold text-slate-700">待评最终解答：</div>
                    <MathText
                      text={
                        selectedSession.work.stage5FinalAnswer ||
                        selectedSession.work.stage3ReasoningProcess ||
                        '（该生尚未提交最终解答）'
                      }
                      className="text-xs text-slate-800"
                    />
                  </div>

                  {/* 5 Rubric Dimensions with Task-Specific Anchors */}
                  <div className="space-y-3.5">
                    {RUBRIC_DIMENSIONS.map((dim) => {
                      const anchors = selectedTask.rubricAnchors[dim.key];
                      const currentVal = scores[dim.key];
                      return (
                        <div
                          key={dim.key}
                          className="p-4 border border-slate-200 rounded-lg space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {dim.label}（0–4 分）
                            </span>
                            <div
                              role="radiogroup"
                              aria-label={`${dim.label}评分`}
                              className="flex items-center gap-1"
                            >
                              {[0, 1, 2, 3, 4].map((pt) => (
                                <button
                                  key={pt}
                                  type="button"
                                  role="radio"
                                  aria-checked={currentVal === pt}
                                  onClick={() =>
                                    setScores((prev) => ({ ...prev, [dim.key]: pt }))
                                  }
                                  className={`w-8 h-8 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
                                    currentVal === pt
                                      ? 'bg-blue-700 border-blue-700 text-white'
                                      : 'bg-white border-slate-300 text-slate-700 hover:border-blue-400'
                                  }`}
                                >
                                  {pt}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] text-slate-600">
                            <div className="p-2 bg-slate-50 rounded">
                              <span className="font-mono font-semibold text-slate-800">0分：</span>
                              <MathText text={anchors.score0} className="inline text-[11px]" />
                            </div>
                            <div className="p-2 bg-slate-50 rounded">
                              <span className="font-mono font-semibold text-slate-800">2分：</span>
                              <MathText text={anchors.score2} className="inline text-[11px]" />
                            </div>
                            <div className="p-2 bg-slate-50 rounded">
                              <span className="font-mono font-semibold text-slate-800">4分：</span>
                              <MathText text={anchors.score4} className="inline text-[11px]" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <label htmlFor="rubric-notes" className="block text-xs font-medium text-slate-700">
                      评分者质性评语（记录典型错误或亮点，供两位专家复核一致性）
                    </label>
                    <textarea
                      id="rubric-notes"
                      rows={2}
                      value={rubricNotes}
                      onChange={(e) => setRubricNotes(e.target.value)}
                      placeholder="例如：完成了条件相容性判断，但未写出两边之和大于第三边的显式验证。"
                      className="mt-1.5 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      {savedNotice && (
                        <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>{savedNotice}</span>
                        </span>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                    >
                      保存人工评分
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
};
