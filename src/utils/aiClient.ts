import { DEFAULT_MODEL_VERSION, PROMPT_VERSION } from '../data/tasks';
import {
  AiApiConfig,
  AiInteractionRecord,
  AiSupportCategory,
  DifficultyType,
  HintLevel,
  MathTask,
  StageId,
} from '../types/experiment';

const AI_CONFIG_STORAGE_KEY = 'ai_mathlab_ai_config_v1';

export const LEVEL_INSTRUCTIONS: Record<number, { name: string; rule: string }> = {
  1: {
    name: '一级：思维启发（最弱提示）',
    rule: '不提供任何具体公式变形结果或结论，仅通过1-2个启发式问题帮助学生明确当前最需要厘清的思考方向。控制在120字以内。',
  },
  2: {
    name: '二级：知识与关系提示（轻度提示）',
    rule: '提醒学生可能需要使用的数学定义、定理、性质或转化工具，不替学生代入化简，也不给最终答案。控制在160字以内。',
  },
  3: {
    name: '三级：解题路径提示（中度提示）',
    rule: '结合学生当前已有思路，给出一个尚未完成的推理方向框架，保留关键计算与判断留给学生亲自完成。控制在200字以内。',
  },
  4: {
    name: '四级：局部推理辅助（最强提示）',
    rule: '帮助学生推进当前卡住的一个局部关键步骤，但严禁写出完整解答或最终答案，必须明确把剩余证明与检验交给学生完成。控制在240字以内。',
  },
};

export const AI_PROVIDER_PRESETS: {
  id: string;
  label: string;
  provider: AiApiConfig['provider'];
  baseUrl: string;
  model: string;
  note: string;
}[] = [
  {
    id: 'server_proxy',
    label: '系统服务端代理 (/api/hint)',
    provider: 'server_proxy',
    baseUrl: '',
    model: DEFAULT_MODEL_VERSION,
    note: '适用于通过本地/云端 Node 服务在线访问，密钥保存在服务端环境变量，不暴露给前端。',
  },
  {
    id: 'gemini_direct',
    label: 'Google Gemini 原生接口（离线直连）',
    provider: 'gemini_direct',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-2.5-flash',
    note: '离线 HTML 直接请求 Gemini REST API，适合有国际网络访问权限的实验环境。',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek OpenAI 兼容接口（离线直连）',
    provider: 'openai_compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    note: '国内网络直连稳定，支持 OpenAI /v1/chat/completions 协议。',
  },
  {
    id: 'qwen',
    label: '通义千问 DashScope 兼容接口（离线直连）',
    provider: 'openai_compatible',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    note: '阿里云百炼 OpenAI 兼容模式接口，国内网络可直接访问。',
  },
  {
    id: 'ollama',
    label: '本地局域网 Ollama（纯离线免密）',
    provider: 'openai_compatible',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
    note: '完全断网的机房/教室内网可用，API Key 可留空。',
  },
];

export function isOfflineRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'file:';
}

export function getDefaultAiConfig(): AiApiConfig {
  if (typeof window !== 'undefined' && window.__AIMATHLAB_PRESET__?.aiConfig) {
    return { ...window.__AIMATHLAB_PRESET__.aiConfig };
  }
  if (isOfflineRuntime()) {
    return {
      provider: 'openai_compatible',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: '',
      model: 'deepseek-chat',
    };
  }
  return {
    provider: 'server_proxy',
    baseUrl: '',
    apiKey: '',
    model: DEFAULT_MODEL_VERSION,
  };
}

export function loadSavedAiConfig(): AiApiConfig {
  if (typeof window === 'undefined') return getDefaultAiConfig();
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiApiConfig>;
      if (parsed && parsed.provider) {
        return {
          provider: parsed.provider,
          baseUrl: parsed.baseUrl ?? '',
          apiKey: parsed.apiKey ?? '',
          model: parsed.model ?? DEFAULT_MODEL_VERSION,
        };
      }
    }
  } catch {
    // Ignore localStorage parse error
  }
  return getDefaultAiConfig();
}

export function saveAiConfig(config: AiApiConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore quota errors
  }
}

export function inferSupportCategory(
  stageId: number,
  difficultyType: string,
  hintLevel: number
): AiSupportCategory {
  if (stageId === 4 || difficultyType === 'verify_conclusion') return '结果验证';
  if (difficultyType === 'understand_conditions') return '问题理解';
  if (hintLevel === 1) return '策略启发';
  if (hintLevel === 2) return '知识提醒';
  return '数学推理';
}

export function buildControlledHintPrompts(params: {
  task: MathTask;
  stageId: StageId;
  hintLevel: HintLevel;
  difficultyType: DifficultyType;
  difficultyLabel: string;
  studentQuestion: string;
  currentWorkSummary: string;
  selectedConditions: string[];
}): {
  systemInstruction: string;
  userPrompt: string;
  supportCategory: AiSupportCategory;
} {
  const levelSpec = LEVEL_INSTRUCTIONS[params.hintLevel] ?? LEVEL_INSTRUCTIONS[1];
  const isVerificationStage = params.stageId === 4;
  const conditionText = params.task.conditions
    .map((c) => `${c.label}: ${c.latex}`)
    .join('；');

  const systemInstruction = [
    '你是数学教育实证研究平台 AI-MathLab 的受控渐进式数学脚手架导师。',
    '【核心原则】绝不替学生完成数学问题，而是帮助学生继续进行独立数学思考。',
    `【当前题目】${params.task.title}（${params.task.domain}）`,
    `【题干内容】${params.task.stemLatex}`,
    `【当前配置的选项】${conditionText}`,
    '【允许提供的支持】',
    ...(params.task.aiAllowed ?? []).map((a, i) => `${i + 1}. ${a}`),
    '【严格禁止的行为】',
    ...(params.task.aiProhibited ?? []).map((p, i) => `${i + 1}. ${p}`),
    `【当前提示等级】${levelSpec.name}：${levelSpec.rule}`,
    isVerificationStage
      ? '【阶段四特殊约束】当前处于验证与反思阶段，你只能提出2–3个针对性的数学自查问题，引导学生亲自核验条件、推理与边界情况，绝对不能直接替学生评判整体对错。'
      : '【输出要求】使用简洁清晰的中文与标准 LaTeX 行内公式（用 $...$ 包裹），结构紧凑，结尾留出一个明确需要学生自己动手思考的问题。',
  ].join('\n');

  const userPrompt = [
    `当前阶段：阶段 ${params.stageId}`,
    `学生报告的困难类型：${params.difficultyLabel || params.difficultyType || '未指定'}`,
    `学生当前选择的条件标记：${
      params.selectedConditions.length > 0 ? params.selectedConditions.join(', ') : '尚未选择'
    }`,
    `学生当前的书面思考与作答摘要：\n${(params.currentWorkSummary || '（暂未填写）').slice(0, 1500)}`,
    `学生本次提出的问题：\n${(
      params.studentQuestion || '请根据我当前的进展提供对应等级的启发提示。'
    ).slice(0, 600)}`,
  ].join('\n\n');

  return {
    systemInstruction,
    userPrompt,
    supportCategory: inferSupportCategory(params.stageId, params.difficultyType, params.hintLevel),
  };
}

export function buildOpenAiChatUrl(baseUrl: string): string {
  const clean = (baseUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return 'https://api.openai.com/v1/chat/completions';
  if (clean.endsWith('/chat/completions')) return clean;
  return `${clean}/chat/completions`;
}

export function buildGeminiGenerateUrl(baseUrl: string, model: string): string {
  const clean = (baseUrl || 'https://generativelanguage.googleapis.com').trim().replace(/\/+$/, '');
  const cleanModel = (model || 'gemini-2.5-flash').trim();
  if (clean.includes(':generateContent')) return clean;
  return `${clean}/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
}

export interface HintCallResult {
  ok: boolean;
  hintText?: string;
  supportCategory?: AiInteractionRecord['supportCategory'];
  modelVersion?: string;
  promptVersion?: string;
  timestamp?: string;
  errorMessage?: string;
  needsConfig?: boolean;
}

export async function requestControlledHint(
  params: {
    task: MathTask;
    stageId: StageId;
    hintLevel: HintLevel;
    difficultyType: DifficultyType;
    difficultyLabel: string;
    studentQuestion: string;
    currentWorkSummary: string;
    selectedConditions: string[];
  },
  aiConfig: AiApiConfig
): Promise<HintCallResult> {
  if (params.stageId === 1 || params.stageId === 5) {
    return {
      ok: false,
      errorMessage:
        '按照实验规范，阶段一（独立理解）和阶段五（独立提交）阶段需独立完成，暂不开放AI辅助。',
    };
  }

  // Mode 1: Server Proxy (/api/hint)
  if (aiConfig.provider === 'server_proxy') {
    if (isOfflineRuntime() && !aiConfig.baseUrl.trim()) {
      return {
        ok: false,
        needsConfig: true,
        errorMessage:
          '当前为纯离线 HTML 文件运行模式，未连接后台服务。请在下方「离线 AI 接口设置」中配置直连接口（如 DeepSeek、通义千问、Gemini 或本地 Ollama）后再申请提示。',
      };
    }

    const endpoint = aiConfig.baseUrl.trim()
      ? `${aiConfig.baseUrl.trim().replace(/\/+$/, '')}/api/hint`
      : '/api/hint';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId: params.task.id,
          stageId: params.stageId,
          hintLevel: params.hintLevel,
          difficultyType: params.difficultyType,
          difficultyLabel: params.difficultyLabel,
          studentQuestion: params.studentQuestion,
          currentWorkSummary: params.currentWorkSummary,
          selectedConditions: params.selectedConditions,
        }),
      });

      const rawText = await res.text();
      let data: {
        hintText?: string;
        supportCategory?: AiSupportCategory;
        modelVersion?: string;
        promptVersion?: string;
        timestamp?: string;
        error?: string;
      } | null = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        // Non-JSON response
      }

      if (!res.ok || !data?.hintText) {
        return {
          ok: false,
          needsConfig: res.status === 404 || res.status === 503,
          errorMessage:
            data?.error ||
            'AI 服务端代理暂不可用。若当前为离线/静态页面，请切换为「离线直连 AI 接口」模式配置模型接口。',
        };
      }

      return {
        ok: true,
        hintText: data.hintText,
        supportCategory: data.supportCategory,
        modelVersion: data.modelVersion ?? aiConfig.model,
        promptVersion: data.promptVersion ?? PROMPT_VERSION,
        timestamp: data.timestamp ?? new Date().toISOString(),
      };
    } catch {
      return {
        ok: false,
        needsConfig: true,
        errorMessage:
          '无法连接系统后台 /api/hint 接口。如果你正在离线打开本 HTML 文件，请在「离线 AI 接口设置」中选择直连接口（DeepSeek / 通义千问 / Gemini / 本地 Ollama）。',
      };
    }
  }

  const { systemInstruction, userPrompt, supportCategory } = buildControlledHintPrompts(params);

  // Mode 2: Direct Google Gemini REST API
  if (aiConfig.provider === 'gemini_direct') {
    const apiKey = aiConfig.apiKey.trim();
    if (!apiKey) {
      return {
        ok: false,
        needsConfig: true,
        errorMessage:
          '尚未填写 Gemini 接口访问密钥（API Key）。请在「离线 AI 接口设置」中填写后重试，或切换为免密本地 Ollama。',
      };
    }

    const url = buildGeminiGenerateUrl(aiConfig.baseUrl, aiConfig.model);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 600,
          },
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg =
          data?.error?.message || `Gemini 接口返回状态 ${res.status}，请核对模型名称与密钥权限。`;
        return { ok: false, errorMessage: msg };
      }

      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text || '')
          .join('')
          .trim() || '';

      if (!text) {
        return {
          ok: false,
          errorMessage: 'AI 接口未返回有效文本内容，请调整提问后重试。',
        };
      }

      return {
        ok: true,
        hintText: text,
        supportCategory,
        modelVersion: aiConfig.model || 'gemini-2.5-flash',
        promptVersion: PROMPT_VERSION,
        timestamp: new Date().toISOString(),
      };
    } catch {
      return {
        ok: false,
        errorMessage:
          '直连 Gemini 接口失败（可能是网络不可达或浏览器 CORS 限制）。如在国内网络环境，建议改用 DeepSeek / 通义千问 / 本地 Ollama 等 OpenAI 兼容接口。',
      };
    }
  }

  // Mode 3: OpenAI-Compatible Chat Completions (DeepSeek, Qwen, SiliconFlow, Ollama, Custom Proxy)
  const url = buildOpenAiChatUrl(aiConfig.baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (aiConfig.apiKey.trim()) {
    headers.Authorization = `Bearer ${aiConfig.apiKey.trim()}`;
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: aiConfig.model.trim() || 'deepseek-chat',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.4,
        max_tokens: 600,
      }),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg =
        data?.error?.message ||
        data?.message ||
        `AI 接口请求失败（HTTP ${res.status}），请检查接口地址、模型名称与访问密钥。`;
      return { ok: false, errorMessage: msg };
    }

    const text = (data?.choices?.[0]?.message?.content || '').trim();
    if (!text) {
      return {
        ok: false,
        errorMessage: 'AI 模型返回内容为空，请重试一次。',
      };
    }

    return {
      ok: true,
      hintText: text,
      supportCategory,
      modelVersion: data?.model || aiConfig.model || 'openai-compatible',
      promptVersion: PROMPT_VERSION,
      timestamp: new Date().toISOString(),
    };
  } catch {
    return {
      ok: false,
      errorMessage:
        '无法连接到指定的 OpenAI 兼容接口（请检查接口地址拼写、网络连接或服务端 CORS 跨域设置）。',
    };
  }
}

export async function testAiConnection(
  aiConfig: AiApiConfig
): Promise<{ ok: boolean; message: string; latencyMs: number }> {
  const start = Date.now();

  if (aiConfig.provider === 'server_proxy') {
    const url = aiConfig.baseUrl.trim()
      ? `${aiConfig.baseUrl.trim().replace(/\/+$/, '')}/api/health`
      : '/api/health';
    try {
      const res = await fetch(url);
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return { ok: false, message: `服务端健康检查返回 ${res.status}`, latencyMs };
      }
      const data = await res.json();
      return {
        ok: Boolean(data.aiConfigured),
        message: data.aiConfigured
          ? `服务端 AI 代理已就绪（模型：${data.modelVersion}）`
          : '服务端已运行，但尚未在环境变量中配置 GEMINI_API_KEY。',
        latencyMs,
      };
    } catch {
      return {
        ok: false,
        message: '未能连接到 /api/health 服务（纯离线 HTML 模式下请改用直连模式）。',
        latencyMs: Date.now() - start,
      };
    }
  }

  if (aiConfig.provider === 'gemini_direct') {
    if (!aiConfig.apiKey.trim()) {
      return { ok: false, message: '请先填写 API Key 再测试连接。', latencyMs: 0 };
    }
    const url = buildGeminiGenerateUrl(aiConfig.baseUrl, aiConfig.model);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': aiConfig.apiKey.trim(),
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: '请回复“连接正常”四个字。' }] }],
          generationConfig: { maxOutputTokens: 20 },
        }),
      });
      const latencyMs = Date.now() - start;
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          ok: false,
          message: data?.error?.message || `HTTP ${res.status}`,
          latencyMs,
        };
      }
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'OK';
      return { ok: true, message: `Gemini 直连成功（回复：${reply.slice(0, 30)}）`, latencyMs };
    } catch {
      return {
        ok: false,
        message: '网络请求失败（请检查网络代理或 CORS 允许情况）。',
        latencyMs: Date.now() - start,
      };
    }
  }

  // OpenAI compatible
  const url = buildOpenAiChatUrl(aiConfig.baseUrl);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (aiConfig.apiKey.trim()) {
    headers.Authorization = `Bearer ${aiConfig.apiKey.trim()}`;
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: aiConfig.model.trim() || 'deepseek-chat',
        messages: [{ role: 'user', content: '请回复“连接正常”四个字。' }],
        max_tokens: 20,
      }),
    });
    const latencyMs = Date.now() - start;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        message: data?.error?.message || `HTTP ${res.status}`,
        latencyMs,
      };
    }
    const reply = data?.choices?.[0]?.message?.content?.trim() || 'OK';
    return {
      ok: true,
      message: `接口直连成功（模型 ${data?.model || aiConfig.model}，回复：${reply.slice(0, 30)}）`,
      latencyMs,
    };
  } catch {
    return {
      ok: false,
      message: '请求失败：请检查 Base URL 是否正确以及目标接口是否支持浏览器跨域 (CORS)。',
      latencyMs: Date.now() - start,
    };
  }
}
