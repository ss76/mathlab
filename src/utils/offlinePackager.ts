import { OfflineSurveyPreset } from '../types/experiment';

const PRESET_SCRIPT_ID = 'ai-mathlab-preset';

export function injectPresetIntoHtml(templateHtml: string, preset: OfflineSurveyPreset): string {
  const safeJson = JSON.stringify(preset).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  const openTag = ['<', 'script id="', PRESET_SCRIPT_ID, '">'].join('');
  const closeTag = ['</', 'script>'].join('');
  const presetTag = `${openTag}window.__AIMATHLAB_PRESET__ = ${safeJson};${closeTag}`;

  // Split strictly before the main Vite module script so we NEVER touch inlined JS/CSS bundles
  const moduleIdx = templateHtml.search(/<script\b[^>]*\btype=["']module["']/i);
  const headSection = moduleIdx > -1 ? templateHtml.slice(0, moduleIdx) : templateHtml;
  const restSection = moduleIdx > -1 ? templateHtml.slice(moduleIdx) : '';

  // Remove any previously injected preset script only from the head section
  const removeRegex = new RegExp(
    `<script\\b[^>]*\\bid=["']${PRESET_SCRIPT_ID}["'][^>]*>[\\s\\S]*?<\\/script>\\s*`,
    'gi'
  );
  const cleanedHead = headSection.replace(removeRegex, '');

  const updatedHead = /<head\b[^>]*>/i.test(cleanedHead)
    ? cleanedHead.replace(/<head\b[^>]*>/i, (match) => `${match}\n    ${presetTag}`)
    : `${presetTag}\n${cleanedHead}`;

  return `${updatedHead}${restSection}`;
}

export function triggerHtmlDownload(filename: string, htmlContent: string): void {
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function canExportDirectlyFromDom(): boolean {
  if (typeof window === 'undefined' || !window.__PRISTINE_DOCUMENT_HTML__) return false;
  // In Vite dev mode, index.html references /src/main.tsx externally, so it is NOT self-contained.
  return !window.__PRISTINE_DOCUMENT_HTML__.includes('src="/src/main.tsx"');
}

export async function exportOfflineStudentHtml(
  preset: OfflineSurveyPreset,
  teacherToken: string | null,
  filename = `AI-MathLab_学生问卷_${new Date().toISOString().slice(0, 10)}.html`
): Promise<{ ok: boolean; error?: string }> {
  // 1. If running inside the standalone single-file HTML bundle itself, export locally with zero server
  if (canExportDirectlyFromDom() && window.__PRISTINE_DOCUMENT_HTML__) {
    const html = injectPresetIntoHtml(window.__PRISTINE_DOCUMENT_HTML__, preset);
    triggerHtmlDownload(filename, html);
    return { ok: true };
  }

  // 2. Otherwise request the built single-file bundle from server
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (teacherToken) headers.Authorization = `Bearer ${teacherToken}`;

    const res = await fetch('/api/export-offline-html', {
      method: 'POST',
      headers,
      body: JSON.stringify({ preset }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      return {
        ok: false,
        error: errData?.error || `生成离线 HTML 失败（HTTP ${res.status}）`,
      };
    }

    const html = await res.text();
    triggerHtmlDownload(filename, html);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: '无法连接服务端生成离线 HTML，请确认服务已启动或直接使用构建后的 dist/index.html。',
    };
  }
}
