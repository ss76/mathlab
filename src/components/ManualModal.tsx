import React, { useState } from 'react';
import { BookOpen, Server, X } from 'lucide-react';

interface ManualModalProps {
  open: boolean;
  onClose: () => void;
  initialSection?: 'teacher' | 'ops';
}

export const ManualModal: React.FC<ManualModalProps> = ({
  open,
  onClose,
  initialSection = 'teacher',
}) => {
  const [section, setSection] = useState<'teacher' | 'ops'>(initialSection);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-dialog-title"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[86vh] flex flex-col shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h2 id="manual-dialog-title" className="text-base font-bold text-slate-900">
              AI-MathLab 使用与部署手册
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setSection('teacher')}
                className={`px-3 py-1 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer ${
                  section === 'teacher'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>教师操作手册</span>
              </button>
              <button
                type="button"
                onClick={() => setSection('ops')}
                className={`px-3 py-1 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer ${
                  section === 'ops'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Server className="w-3.5 h-3.5" aria-hidden="true" />
                <span>本地部署运维手册</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭手册"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm text-slate-700 leading-relaxed">
          {section === 'teacher' ? (
            <>
              <section className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">1. 离线 HTML 问卷分发与权限分离</h3>
                <p>
                  系统支持以<strong>单个离线 HTML 文件</strong>形式运行和分发。教师在「分发与接口」页面中配置好题目范围、分组与 AI 接口后，点击「生成并下载离线学生端 HTML 问卷」，即可将 <code className="font-mono text-xs">.html</code> 文件发给学生；学生双击即可离线作答，并在完成后导出包含全部答题过程与操作日志的多工作表 Excel（<code className="font-mono text-xs">.xlsx</code>）发回。
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">2. 如何查看问卷与导入学生 Excel（「问卷结果」菜单）</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
                  <li>点击「导入学生答卷 (.xlsx/.json)」可批量多选回收的学生文件，自动合并到系统列表。</li>
                  <li>上方统计卡片汇总了 5 级量表平均分及 1–5 分分布条形图，支持按题目与实验分组筛选。</li>
                  <li>点击右上角「导出 Excel (.xlsx)」可导出多工作表总表，也可导出 CSV。</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">3. 如何审查过程日志与开展盲评（「过程日志」菜单）</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
                  <li><strong>版本对比</strong>：对照阶段一（AI 介入前）初始思路与阶段五最终解答，自动标记条件变更及完整快照轨迹。</li>
                  <li><strong>AI 交互与编码</strong>：逐条检视提示等级（1–4级）、未经改写的 AI 原始回复及学生的采纳/修改/拒绝判断与验证类型。</li>
                  <li><strong>事件日志</strong>：查看 1–5 阶段停留秒数与完整毫秒级时间戳事件流（含阶段回溯 <code className="font-mono text-xs">stage_backtrack</code> 记录）。</li>
                  <li><strong>20 分制盲评</strong>：点击「开启盲评模式」隐藏组别后，依据每题 0/2/4 分锚点独立评定 5 个维度并保存；支持一键导出全量 Excel（含 4 张工作表）、JSON 与三类 CSV。</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">4. 如何配置题目与选项（「题目配置」菜单）</h3>
                <p className="text-xs sm:text-sm">
                  选择对应题目即可直接修改题干（支持 LaTeX）、条件选项标签与公式、验证清单及 AI 提示边界；保存后学生端与离线问卷打包将同步生效。
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">1. 纯离线单文件 HTML 使用方式</h3>
                <p className="text-xs sm:text-sm">
                  执行 <code className="px-1.5 py-0.5 bg-slate-100 rounded font-mono text-xs">npm run build</code> 后生成的 <code className="font-mono text-xs">dist/index.html</code> 即为完整的单文件离线应用（内置 React、KaTeX 数学字体与 Excel 读写引擎），无需任何服务端即可直接通过 <code className="font-mono text-xs">file://</code> 双击打开。在离线模式下，AI 辅助功能可配置直连 Gemini、DeepSeek、通义千问或本机 Ollama 接口。
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">2. 本地服务端模式与 .env 密钥配置</h3>
                <p className="text-xs sm:text-sm">
                  如需集中在线采集，可安装 Node.js 20+ LTS，复制 <code className="font-mono text-xs">.env.example</code> 为 <code className="font-mono text-xs">.env</code>，填入 Gemini API Key 与教师端密码：
                </p>
                <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto">
{`GEMINI_API_KEY="填入你的Gemini_API_Key"
TEACHER_PASSCODE="设置至少6位教师端登录密码"
PORT=3000`}
                </pre>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">3. 启动与单文件构建命令</h3>
                <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto">
{`# 本机开发/局域网模式启动（前端 + /api 后端）
npm run dev

# 构建单文件离线 HTML（产物在 dist/index.html）
npm run build`}
                </pre>
              </section>

              <section className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">4. 数据文件备份与排障</h3>
                <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
                  <li>在线服务模式下，实验记录保存在 <code className="font-mono text-xs">data/experiment_sessions.json</code>，题目配置保存在 <code className="font-mono text-xs">data/tasks_config.json</code>。</li>
                  <li>纯离线 HTML 模式下，作答数据实时保存在浏览器本地存储（<code className="font-mono text-xs">localStorage</code>），建议学生完成作答后及时导出 <code className="font-mono text-xs">.xlsx</code> 文件发回教师汇总。</li>
                </ul>
              </section>
            </>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>完整 Markdown 版本已保存在项目 docs/ 目录中</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
};
