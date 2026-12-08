import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  FileUp,
  Send,
  ShieldAlert,
  Wifi,
} from 'lucide-react';
import {
  AiApiConfig,
  ExperimentGroup,
  ExperimentSession,
  MathTask,
  OfflineSurveyPreset,
} from '../types/experiment';
import { AI_PROVIDER_PRESETS, testAiConnection } from '../utils/aiClient';
import { exportSessionsToExcel, parseImportedSessionsFile } from '../utils/excelExport';
import { exportOfflineStudentHtml } from '../utils/offlinePackager';

interface TeacherDistributeViewProps {
  tasks: MathTask[];
  sessions: ExperimentSession[];
  aiConfig: AiApiConfig;
  teacherToken: string | null;
  onSaveAiConfig: (cfg: AiApiConfig) => void;
  onImportSessions: (imported: ExperimentSession[]) => Promise<number>;
  onGoToLogs: () => void;
}

export const TeacherDistributeView: React.FC<TeacherDistributeViewProps> = ({
  tasks,
  sessions,
  aiConfig,
  teacherToken,
  onSaveAiConfig,
  onImportSessions,
  onGoToLogs,
}) => {
  const [draftAi, setDraftAi] = useState<AiApiConfig>(aiConfig);
  const [aiSavedMsg, setAiSavedMsg] = useState<string>('');
  const [testingAi, setTestingAi] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // Offline student survey packaging state
  const [surveyTitle, setSurveyTitle] = useState<string>('高中数学开放性问题思维实验问卷');
  const [taskScope, setTaskScope] = useState<'all' | string>('all');
  const [forcedGroup, setForcedGroup] = useState<'student_choice' | ExperimentGroup>(
    'student_choice'
  );
  const [hideTeacherEntry, setHideTeacherEntry] = useState<boolean>(true);
  const [embedAiConfig, setEmbedAiConfig] = useState<boolean>(true);
  const [exportingHtml, setExportingHtml] = useState<boolean>(false);
  const [exportMsg, setExportMsg] = useState<string>('');
  const [exportErr, setExportErr] = useState<string>('');

  // Student submission import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState<boolean>(false);
  const [importNotice, setImportNotice] = useState<string>('');
  const [importError, setImportError] = useState<string>('');

  const handleApplyPreset = (presetId: string) => {
    const found = AI_PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setDraftAi((prev) => ({
      provider: found.provider,
      baseUrl: found.baseUrl,
      model: found.model,
      apiKey: found.provider === 'server_proxy' ? '' : prev.apiKey,
    }));
    setTestResult(null);
    setAiSavedMsg('');
  };

  const handleSaveAi = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveAiConfig(draftAi);
    setAiSavedMsg('AI 接口配置已保存到本机，并同步用于学生端与离线问卷打包。');
    window.setTimeout(() => setAiSavedMsg(''), 3500);
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setTestResult(null);
    onSaveAiConfig(draftAi);
    const res = await testAiConnection(draftAi);
    setTestingAi(false);
    setTestResult({
      ok: res.ok,
      message: `${res.message}${res.latencyMs ? ` (${res.latencyMs}ms)` : ''}`,
    });
  };

  const handleExportStudentHtml = async () => {
    setExportMsg('');
    setExportErr('');
    setExportingHtml(true);
    try {
      const selectedTasks =
        taskScope === 'all' ? tasks : tasks.filter((t) => t.id === taskScope);
      const preset: OfflineSurveyPreset = {
        presetId: `SURVEY-${Date.now().toString(36)}`,
        surveyTitle: surveyTitle.trim() || '数学思维实验问卷',
        allowedTaskIds: selectedTasks.map((t) => t.id),
        forcedGroupId: forcedGroup,
        hideTeacherEntry,
        tasks,
        aiConfig: embedAiConfig
          ? draftAi.provider === 'server_proxy'
            ? {
                provider: 'openai_compatible',
                baseUrl: 'https://api.deepseek.com/v1',
                apiKey: '',
                model: 'deepseek-chat',
              }
            : draftAi
          : undefined,
      };

      const res = await exportOfflineStudentHtml(
        preset,
        teacherToken,
        `AI-MathLab_学生离线问卷_${new Date().toISOString().slice(0, 10)}.html`
      );
      if (res.ok) {
        setExportMsg(
          '已成功生成单文件离线 HTML 问卷！请将该 .html 文件直接通过微信、QQ、U盘或教学平台发给学生，学生双击即可在浏览器离线作答并导出 Excel。'
        );
      } else {
        setExportErr(res.error || '生成离线问卷失败，请重试。');
      }
    } finally {
      setExportingHtml(false);
    }
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    setImportNotice('');
    setImportError('');
    try {
      const allParsed: ExperimentSession[] = [];
      for (const file of Array.from(files)) {
        const parsed = await parseImportedSessionsFile(file);
        allParsed.push(...parsed);
      }
      if (allParsed.length === 0) {
        setImportError('所选文件中未解析到有效的学生作答数据，请确认上传的是本平台导出的 .xlsx 或 .json 文件。');
        return;
      }
      const count = await onImportSessions(allParsed);
      setImportNotice(`成功导入并合并 ${count} 份学生作答记录（含操作日志与过程快照），现在可在「问卷结果」或「过程日志」查看并汇总导出。`);
    } catch {
      setImportError('解析学生文件失败，请确认文件格式未损坏。');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-700">教师专属菜单 · 离线问卷分发与 AI 接口设置</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            离线 HTML 问卷打包分发、AI 接口配置与 Excel 回收汇总
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            支持生成单文件离线 HTML 发给学生作答，同时支持直连大模型 API 与学生答题后导出/回传多工作表 Excel（.xlsx）。
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportSessionsToExcel(sessions, tasks)}
          className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer self-start lg:self-auto"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
          <span>导出当前全量汇总 Excel (.xlsx)</span>
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 6 cols: AI API Configuration */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <span>1. AI 辅导接口配置（支持离线直连）</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                离线 HTML 在学生浏览器本地打开时没有后台服务，可通过以下任意一种兼容接口直接请求受控提示。
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-700">快速选择常见接口模板：</span>
            <div className="flex flex-wrap gap-1.5">
              {AI_PROVIDER_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleApplyPreset(p.id)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer"
                >
                  {p.label.split('（')[0]}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveAi} className="space-y-4">
            <div>
              <label htmlFor="ai-provider" className="block text-xs font-medium text-slate-700">
                接口协议模式
              </label>
              <select
                id="ai-provider"
                value={draftAi.provider}
                onChange={(e) =>
                  setDraftAi((prev) => ({
                    ...prev,
                    provider: e.target.value as AiApiConfig['provider'],
                  }))
                }
                className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                <option value="server_proxy">系统服务端代理 (/api/hint，仅在线部署可用)</option>
                <option value="openai_compatible">OpenAI 兼容接口（DeepSeek / 通义千问 / Ollama 等）</option>
                <option value="gemini_direct">Google Gemini 原生 REST 接口（离线直连）</option>
              </select>
            </div>

            {draftAi.provider !== 'server_proxy' && (
              <>
                <div>
                  <label htmlFor="ai-baseurl" className="block text-xs font-medium text-slate-700">
                    接口地址 Base URL
                  </label>
                  <input
                    id="ai-baseurl"
                    type="text"
                    value={draftAi.baseUrl}
                    onChange={(e) => setDraftAi((p) => ({ ...p, baseUrl: e.target.value }))}
                    placeholder={
                      draftAi.provider === 'gemini_direct'
                        ? 'https://generativelanguage.googleapis.com'
                        : 'https://api.deepseek.com/v1'
                    }
                    className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ai-model" className="block text-xs font-medium text-slate-700">
                      模型名称 Model
                    </label>
                    <input
                      id="ai-model"
                      type="text"
                      value={draftAi.model}
                      onChange={(e) => setDraftAi((p) => ({ ...p, model: e.target.value }))}
                      placeholder={
                        draftAi.provider === 'gemini_direct' ? 'gemini-2.5-flash' : 'deepseek-chat'
                      }
                      className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="ai-key" className="block text-xs font-medium text-slate-700">
                      访问凭证 / API Key（本地 Ollama 可留空）
                    </label>
                    <input
                      id="ai-key"
                      type="password"
                      value={draftAi.apiKey}
                      onChange={(e) => setDraftAi((p) => ({ ...p, apiKey: e.target.value }))}
                      placeholder="sk-..."
                      autoComplete="off"
                      className="mt-1 w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg flex items-start gap-2 text-xs text-amber-900 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                安全提醒：若将密钥随离线 HTML 一同打包发给学生，建议使用<strong>限额临时 Key</strong>、校园内网转发代理，或让学生在各自端输入密钥；免密本地 Ollama 无需填写 Key。
              </span>
            </div>

            {testResult && (
              <div
                role="status"
                className={`p-3 rounded-lg border text-xs ${
                  testResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {testResult.message}
              </div>
            )}

            {aiSavedMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{aiSavedMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={testingAi}
                onClick={handleTestAi}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{testingAi ? '正在测试连通性…' : '测试 AI 接口连通性'}</span>
              </button>

              <button
                type="submit"
                className="px-5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                保存当前 AI 配置
              </button>
            </div>
          </form>
        </section>

        {/* Right 6 cols: Offline HTML Generator + Student File Importer */}
        <div className="lg:col-span-6 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Send className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <span>2. 生成可下发给学生的离线 HTML 问卷</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                将最新题目配置与预设选项打包成一个独立的 <code className="font-mono">.html</code> 文件，学生无需联网部署或登录，浏览器直接双击打开作答。
              </p>
            </div>

            <div className="space-y-3.5">
              <div>
                <label htmlFor="survey-title" className="block text-xs font-medium text-slate-700">
                  问卷标题（显示在学生端首页）
                </label>
                <input
                  id="survey-title"
                  type="text"
                  value={surveyTitle}
                  onChange={(e) => setSurveyTitle(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="survey-task-scope" className="block text-xs font-medium text-slate-700">
                    包含题目范围
                  </label>
                  <select
                    id="survey-task-scope"
                    value={taskScope}
                    onChange={(e) => setTaskScope(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="all">全部 {tasks.length} 道题（由学生自选）</option>
                    {tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        仅指定：{t.code} · {t.shortTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="survey-group" className="block text-xs font-medium text-slate-700">
                    实验分组模式
                  </label>
                  <select
                    id="survey-group"
                    value={forcedGroup}
                    onChange={(e) =>
                      setForcedGroup(e.target.value as 'student_choice' | ExperimentGroup)
                    }
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="student_choice">由学生在首页自行选择分组</option>
                    <option value="ai_assisted">固定为：实验组（AI辅助组）</option>
                    <option value="control_no_ai">固定为：对照组（无AI组）</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideTeacherEntry}
                    onChange={(e) => setHideTeacherEntry(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span>精简学生问卷界面：隐藏顶部「教师入口」（需访问时可在网址后加 ?teacher=1）</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={embedAiConfig}
                    onChange={(e) => setEmbedAiConfig(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span>将上方配置的离线 AI 接口信息随问卷一起打包（方便学生开箱即用）</span>
                </label>
              </div>

              {exportErr && (
                <div role="alert" className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {exportErr}
                </div>
              )}

              {exportMsg && (
                <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{exportMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={exportingHtml}
                onClick={handleExportStudentHtml}
                className="w-full py-2.5 px-4 flex items-center justify-center gap-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>
                  {exportingHtml ? '正在打包单文件离线 HTML…' : '生成并下载离线学生端 HTML 问卷'}
                </span>
              </button>
            </div>
          </section>

          {/* Section 3: Collect & Merge Student Excel/JSON submissions */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <FileUp className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <span>3. 回收与导入学生提交的 Excel / JSON 记录</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                学生完成离线 HTML 答题后，会下载一份 <code className="font-mono">.xlsx</code>（或 <code className="font-mono">.json</code>）文件发回给您。支持一次性批量多选导入合并。
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".xlsx,.xls,.json"
              onChange={(e) => void handleFilesSelected(e.target.files)}
              className="hidden"
              id="import-student-files"
            />

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 flex items-center gap-2 cursor-pointer"
              >
                <FileUp className="w-4 h-4" aria-hidden="true" />
                <span>{importing ? '正在解析学生文件…' : '批量选择学生 .xlsx / .json 文件导入'}</span>
              </button>

              <button
                type="button"
                onClick={onGoToLogs}
                className="px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                前往过程日志与盲评 →
              </button>
            </div>

            {importError && (
              <div role="alert" className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {importError}
              </div>
            )}

            {importNotice && (
              <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{importNotice}</span>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};
