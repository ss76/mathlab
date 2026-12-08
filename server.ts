import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { MATH_TASKS } from './src/data/tasks';
import { SEED_SESSIONS } from './src/data/seedSessions';
import { ExperimentSession, MathTask, RubricRating } from './src/types/experiment';
import { injectPresetIntoHtml } from './src/utils/offlinePackager';

const PORT = Number(process.env.PORT) || 3000;
const PROMPT_VERSION = 'AI-MathLab-Prompt-v1.0.0';
const MODEL_VERSION = 'gemini-4-hydrogen';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const SESSIONS_FILE = path.join(DATA_DIR, 'experiment_sessions.json');
const TASKS_FILE = path.join(DATA_DIR, 'tasks_config.json');
const TEACHER_AUTH_FILE = path.join(DATA_DIR, 'teacher_auth.json');

const SESSION_SIGNING_KEY = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

interface StoredTeacherAuth {
  salt: string;
  hash: string;
  claimedAt: string;
}

type StoredSessionRecord = ExperimentSession & {
  writeTokenHash?: string;
};

interface TeacherTokenPayload {
  role: 'teacher';
  teacherName: string;
  exp: number;
}

const LEVEL_INSTRUCTIONS: Record<number, { name: string; rule: string }> = {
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

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sha256Hex(val: string): string {
  return crypto.createHash('sha256').update(val, 'utf-8').digest('hex');
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(sha256Hex(a), 'hex');
  const bufB = Buffer.from(sha256Hex(b), 'hex');
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPasscodeScrypt(passcode: string, saltHex: string): string {
  return crypto.scryptSync(passcode, saltHex, 64).toString('hex');
}

function readTeacherAuth(): StoredTeacherAuth | null {
  try {
    if (!fs.existsSync(TEACHER_AUTH_FILE)) return null;
    const raw = fs.readFileSync(TEACHER_AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoredTeacherAuth;
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function getTeacherAuthMode(): 'env' | 'claimed' | 'unclaimed' {
  const envPass = process.env.TEACHER_PASSCODE?.trim();
  if (envPass) return 'env';
  if (readTeacherAuth()) return 'claimed';
  return 'unclaimed';
}

function verifyTeacherPasscode(passcode: string): boolean {
  const envPass = process.env.TEACHER_PASSCODE?.trim();
  if (envPass) {
    return timingSafeStringEqual(passcode, envPass);
  }
  const stored = readTeacherAuth();
  if (!stored) return false;
  const derived = hashPasscodeScrypt(passcode, stored.salt);
  return crypto.timingSafeEqual(Buffer.from(derived, 'hex'), Buffer.from(stored.hash, 'hex'));
}

function issueTeacherToken(teacherName: string): string {
  const payload: TeacherTokenPayload = {
    role: 'teacher',
    teacherName,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyTeacherToken(token: string): TeacherTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig, 'utf-8'), Buffer.from(expectedSig, 'utf-8'))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as TeacherTokenPayload;
    if (parsed.role !== 'teacher' || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

function requireTeacherAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: '需要教师身份验证后才能访问该数据。' });
    return;
  }
  const verified = verifyTeacherToken(token);
  if (!verified) {
    res.status(401).json({ error: '教师登录凭证已过期或无效，请重新登录。' });
    return;
  }
  next();
}

function readStoredTasks(): MathTask[] {
  try {
    if (!fs.existsSync(TASKS_FILE)) {
      ensureDataDir();
      fs.writeFileSync(TASKS_FILE, JSON.stringify(MATH_TASKS, null, 2), 'utf-8');
      return MATH_TASKS;
    }
    const raw = fs.readFileSync(TASKS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as MathTask[];
    }
    return MATH_TASKS;
  } catch {
    return MATH_TASKS;
  }
}

function writeStoredTasks(tasks: MathTask[]): void {
  ensureDataDir();
  fs.writeFileSync(TASKS_FILE, JSON.stringify(tasks, null, 2), 'utf-8');
}

function readStoredSessions(): StoredSessionRecord[] {
  try {
    if (!fs.existsSync(SESSIONS_FILE)) {
      ensureDataDir();
      fs.writeFileSync(SESSIONS_FILE, JSON.stringify(SEED_SESSIONS, null, 2), 'utf-8');
      return SEED_SESSIONS;
    }
    const raw = fs.readFileSync(SESSIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredSessionRecord[]) : [];
  } catch {
    return [];
  }
}

function writeStoredSessions(sessions: StoredSessionRecord[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist sessions:', err);
  }
}

function sanitizeSessionForOutput(record: StoredSessionRecord): ExperimentSession {
  const { writeTokenHash: _removed, ...rest } = record;
  return rest;
}

function inferSupportCategory(stageId: number, difficultyType: string, hintLevel: number): string {
  if (stageId === 4 || difficultyType === 'verify_conclusion') return '结果验证';
  if (difficultyType === 'understand_conditions') return '问题理解';
  if (hintLevel === 1) return '策略启发';
  if (hintLevel === 2) return '知识提醒';
  return '数学推理';
}

function friendlyUpstreamErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('401')) {
    return {
      status: 503,
      message: 'AI 辅导功能当前尚未完成服务配置或密钥未生效，请通知指导教师检查设置；你可以先独立完成推导并保存快照。',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: '当前申请提示的同学较多，AI 辅导老师需要稍作休息，请约 30 秒后再试一次。',
    };
  }
  return {
    status: 502,
    message: 'AI 辅导老师遇到了一点网络波动，暂时无法返回提示。你的当前作答已安全保存，请稍后再试一次。',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Initialize data stores on startup
  readStoredTasks();
  readStoredSessions();

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      modelVersion: MODEL_VERSION,
      promptVersion: PROMPT_VERSION,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      teacherAuthMode: getTeacherAuthMode(),
    });
  });

  // Public read-only configured tasks (reflects Teacher edits immediately for Students)
  app.get('/api/tasks', (_req, res) => {
    res.json({ tasks: readStoredTasks() });
  });

  // Teacher Auth Status & First-Run Claim / Login
  app.get('/api/teacher/auth-status', (req, res) => {
    const token = extractBearerToken(req);
    const verified = token ? verifyTeacherToken(token) : null;
    res.json({
      mode: getTeacherAuthMode(),
      authenticated: Boolean(verified),
      teacherName: verified?.teacherName ?? null,
    });
  });

  app.post('/api/teacher/claim', (req, res) => {
    if (getTeacherAuthMode() !== 'unclaimed') {
      res.status(409).json({ error: '教师端密码已完成初始化，请直接登录。' });
      return;
    }
    const { passcode, teacherName } = req.body ?? {};
    const cleanPass = typeof passcode === 'string' ? passcode.trim() : '';
    if (cleanPass.length < 6) {
      res.status(400).json({ error: '请设置至少 6 位字符的教师端管理密码。' });
      return;
    }

    ensureDataDir();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscodeScrypt(cleanPass, salt);
    const authData: StoredTeacherAuth = {
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    fs.writeFileSync(TEACHER_AUTH_FILE, JSON.stringify(authData, null, 2), 'utf-8');

    const name = typeof teacherName === 'string' && teacherName.trim() ? teacherName.trim() : '指导教师';
    const token = issueTeacherToken(name);
    res.json({ ok: true, token, teacherName: name, mode: 'claimed' });
  });

  app.post('/api/teacher/login', (req, res) => {
    const mode = getTeacherAuthMode();
    if (mode === 'unclaimed') {
      res.status(400).json({ error: '教师端尚未设置管理密码，请先完成首次初始化设置。' });
      return;
    }
    const { passcode, teacherName } = req.body ?? {};
    const cleanPass = typeof passcode === 'string' ? passcode.trim() : '';
    if (!cleanPass || !verifyTeacherPasscode(cleanPass)) {
      res.status(401).json({ error: '教师密码不正确，请核对后重试。' });
      return;
    }
    const name = typeof teacherName === 'string' && teacherName.trim() ? teacherName.trim() : '指导教师';
    const token = issueTeacherToken(name);
    res.json({ ok: true, token, teacherName: name, mode });
  });

  // Student Guest Session Creation (returns per-session writeToken so guests cannot overwrite other students)
  app.post('/api/sessions', (req, res) => {
    const payload = req.body as ExperimentSession | undefined;
    if (!payload || typeof payload !== 'object' || !payload.sessionId || !payload.student?.studentId) {
      res.status(400).json({ error: '会话信息不完整，请刷新页面后重新开始。' });
      return;
    }
    const writeToken = crypto.randomBytes(24).toString('hex');
    const storedRecord: StoredSessionRecord = {
      ...payload,
      writeTokenHash: sha256Hex(writeToken),
    };
    const existing = readStoredSessions();
    const idx = existing.findIndex((s) => s.sessionId === payload.sessionId);
    if (idx >= 0) {
      res.status(409).json({ error: '该会话编号已存在，请重新生成会话。' });
      return;
    }
    existing.unshift(storedRecord);
    writeStoredSessions(existing);
    res.json({ ok: true, sessionId: payload.sessionId, writeToken });
  });

  // Student Guest Session Update (requires matching writeToken OR Teacher Bearer token)
  app.put('/api/sessions/:sessionId', (req, res) => {
    const { sessionId } = req.params;
    const payload = req.body as ExperimentSession | undefined;
    if (!payload || typeof payload !== 'object' || payload.sessionId !== sessionId) {
      res.status(400).json({ error: '无效的会话数据格式。' });
      return;
    }

    const existing = readStoredSessions();
    const idx = existing.findIndex((s) => s.sessionId === sessionId);

    const teacherToken = extractBearerToken(req);
    const isTeacher = Boolean(teacherToken && verifyTeacherToken(teacherToken));
    const writeTokenHeader = String(req.headers['x-session-write-token'] || '');

    if (idx >= 0) {
      const stored = existing[idx];
      const matchesWriteToken =
        Boolean(stored.writeTokenHash && writeTokenHeader) &&
        sha256Hex(writeTokenHeader) === stored.writeTokenHash;

      if (!isTeacher && !matchesWriteToken) {
        res.status(403).json({ error: '无权修改其他同学的实验作答记录。' });
        return;
      }

      // Preserve existing rubric rating & writeTokenHash against guest overwrite
      existing[idx] = {
        ...payload,
        rubricRating: isTeacher ? payload.rubricRating : stored.rubricRating,
        writeTokenHash: stored.writeTokenHash,
      };
      writeStoredSessions(existing);
      res.json({ ok: true, sessionId });
      return;
    }

    // If session wasn't created via POST yet, register it and return a writeToken
    const newWriteToken = crypto.randomBytes(24).toString('hex');
    existing.unshift({
      ...payload,
      rubricRating: isTeacher ? payload.rubricRating : undefined,
      writeTokenHash: sha256Hex(newWriteToken),
    });
    writeStoredSessions(existing);
    res.json({ ok: true, sessionId, writeToken: newWriteToken });
  });

  // Protected Teacher Endpoints (Questionnaire results, process logs, blind grading, task config)
  app.get('/api/teacher/sessions', requireTeacherAuth, (_req, res) => {
    const sessions = readStoredSessions().map(sanitizeSessionForOutput);
    res.json({ sessions });
  });

  app.put('/api/teacher/sessions/:sessionId/rating', requireTeacherAuth, (req, res) => {
    const { sessionId } = req.params;
    const rating = req.body as RubricRating | undefined;
    if (!rating || typeof rating.totalScore !== 'number' || !rating.dimensions) {
      res.status(400).json({ error: '评分数据格式不正确。' });
      return;
    }
    const existing = readStoredSessions();
    const idx = existing.findIndex((s) => s.sessionId === sessionId);
    if (idx < 0) {
      res.status(404).json({ error: '未找到对应的学生实验会话。' });
      return;
    }
    existing[idx] = {
      ...existing[idx],
      rubricRating: rating,
      events: [
        ...(existing[idx].events || []),
        {
          eventId: `EV-${Date.now().toString(36)}`,
          timestamp: rating.ratedAt || new Date().toISOString(),
          stageId: 5,
          eventType: 'save_rubric_rating',
          eventValue: `教师 ${rating.raterId} 完成人工评分（${rating.totalScore}/20，盲评=${rating.blindModeUsed}）`,
        },
      ],
    };
    writeStoredSessions(existing);
    res.json({ ok: true, session: sanitizeSessionForOutput(existing[idx]) });
  });

  app.put('/api/teacher/tasks', requireTeacherAuth, (req, res) => {
    const { tasks } = req.body ?? {};
    if (!Array.isArray(tasks) || tasks.length === 0) {
      res.status(400).json({ error: '题目配置列表不能为空。' });
      return;
    }
    for (const t of tasks) {
      if (!t || typeof t.id !== 'string' || typeof t.title !== 'string' || !Array.isArray(t.conditions)) {
        res.status(400).json({ error: '存在无效的题目配置项，请检查标题与选项字段。' });
        return;
      }
    }
    writeStoredTasks(tasks as MathTask[]);
    res.json({ ok: true, tasks });
  });

  app.post('/api/teacher/tasks/reset', requireTeacherAuth, (_req, res) => {
    writeStoredTasks(MATH_TASKS);
    res.json({ ok: true, tasks: MATH_TASKS });
  });

  // Import student-submitted sessions (from offline Excel/JSON) into server store
  app.post('/api/teacher/sessions/import', requireTeacherAuth, (req, res) => {
    const incoming = req.body?.sessions as ExperimentSession[] | undefined;
    if (!Array.isArray(incoming) || incoming.length === 0) {
      res.status(400).json({ error: '未检测到有效的学生作答记录。' });
      return;
    }

    const existing = readStoredSessions();
    const map = new Map<string, StoredSessionRecord>();
    for (const s of existing) {
      map.set(s.sessionId, s);
    }

    let importedCount = 0;
    for (const item of incoming) {
      if (!item || typeof item !== 'object' || !item.sessionId || !item.student?.studentId) continue;
      const prev = map.get(item.sessionId);
      map.set(item.sessionId, {
        ...item,
        rubricRating: item.rubricRating ?? prev?.rubricRating,
        writeTokenHash: prev?.writeTokenHash,
      });
      importedCount += 1;
    }

    const merged = Array.from(map.values());
    writeStoredSessions(merged);
    res.json({
      ok: true,
      importedCount,
      sessions: merged.map(sanitizeSessionForOutput),
    });
  });

  // Generate standalone self-contained Student Survey HTML with embedded preset tasks & AI config
  app.post('/api/export-offline-html', requireTeacherAuth, async (req, res) => {
    try {
      const distIndexPath = path.resolve(process.cwd(), 'dist', 'index.html');
      if (!fs.existsSync(distIndexPath)) {
        const { build } = await import('vite');
        await build({ logLevel: 'silent' });
      }
      if (!fs.existsSync(distIndexPath)) {
        res.status(500).json({ error: '未能生成单文件构建产物，请先运行 npm run build。' });
        return;
      }

      const rawHtml = fs.readFileSync(distIndexPath, 'utf-8');
      const preset = req.body?.preset ?? {};
      const safePreset = {
        ...preset,
        tasks: Array.isArray(preset.tasks) && preset.tasks.length > 0 ? preset.tasks : readStoredTasks(),
        exportedAt: new Date().toISOString(),
      };
      const finalHtml = injectPresetIntoHtml(rawHtml, safePreset);

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="AI-MathLab-Student-Survey.html"');
      res.send(finalHtml);
    } catch (err) {
      console.error('Failed to export offline HTML:', err);
      res.status(500).json({ error: '生成离线 HTML 问卷时发生内部错误。' });
    }
  });

  // Controlled 4-level progressive AI hint endpoint (uses latest teacher-configured tasks!)
  app.post('/api/hint', async (req, res) => {
    const {
      taskId,
      stageId,
      hintLevel,
      difficultyType,
      difficultyLabel,
      studentQuestion,
      currentWorkSummary,
      selectedConditions,
    } = req.body ?? {};

    const tasks = readStoredTasks();
    const taskSpec = tasks.find((t) => t.id === String(taskId));
    const levelSpec = LEVEL_INSTRUCTIONS[Number(hintLevel)];

    if (!taskSpec || !levelSpec) {
      res.status(400).json({ error: '缺少有效的题目或提示等级，请重新选择后再试。' });
      return;
    }

    if (Number(stageId) === 1 || Number(stageId) === 5) {
      res.status(403).json({
        error: '按照实验规范，阶段一（独立理解）和阶段五（独立提交）阶段需独立完成，暂不开放AI辅助。',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'AI 辅导功能当前尚未完成服务配置，请通知指导教师在环境密钥中配置 GEMINI_API_KEY；你可以先独立推导并保存快照。',
      });
      return;
    }

    const isVerificationStage = Number(stageId) === 4;
    const conditionText = taskSpec.conditions
      .map((c) => `${c.label}: ${c.latex}`)
      .join('；');

    const systemInstruction = [
      '你是数学教育实证研究平台 AI-MathLab 的受控渐进式数学脚手架导师。',
      '【核心原则】绝不替学生完成数学问题，而是帮助学生继续进行独立数学思考。',
      `【当前题目】${taskSpec.title}（${taskSpec.domain}）`,
      `【题干内容】${taskSpec.stemLatex}`,
      `【当前配置的选项】${conditionText}`,
      '【允许提供的支持】',
      ...(taskSpec.aiAllowed ?? []).map((a, i) => `${i + 1}. ${a}`),
      '【严格禁止的行为】',
      ...(taskSpec.aiProhibited ?? []).map((p, i) => `${i + 1}. ${p}`),
      `【当前提示等级】${levelSpec.name}：${levelSpec.rule}`,
      isVerificationStage
        ? '【阶段四特殊约束】当前处于验证与反思阶段，你只能提出2–3个针对性的数学自查问题，引导学生亲自核验条件、推理与边界情况，绝对不能直接替学生评判整体对错。'
        : '【输出要求】使用简洁清晰的中文与标准 LaTeX 行内公式（用 $...$ 包裹），结构紧凑，结尾留出一个明确需要学生自己动手思考的问题。',
    ].join('\n');

    // Note: Intentionally excludes studentId, grade, or any personal identifier for research ethics.
    const userPrompt = [
      `当前阶段：阶段 ${Number(stageId)}`,
      `学生报告的困难类型：${String(difficultyLabel || difficultyType || '未指定')}`,
      `学生当前选择的条件标记：${Array.isArray(selectedConditions) && selectedConditions.length > 0 ? selectedConditions.join(', ') : '尚未选择'}`,
      `学生当前的书面思考与作答摘要：\n${String(currentWorkSummary || '（暂未填写）').slice(0, 1500)}`,
      `学生本次提出的问题：\n${String(studentQuestion || '请根据我当前的进展提供对应等级的启发提示。').slice(0, 600)}`,
    ].join('\n\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: MODEL_VERSION,
        contents: userPrompt,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI 辅导老师这次没有生成有效内容，请再试一次。' });
        return;
      }

      res.json({
        hintText: rawText,
        supportCategory: inferSupportCategory(Number(stageId), String(difficultyType), Number(hintLevel)),
        modelVersion: MODEL_VERSION,
        promptVersion: PROMPT_VERSION,
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : '未知上游错误';
      console.error('Gemini API hint error:', rawMessage);
      const mapped = friendlyUpstreamErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Catch-all JSON 404 for unmatched /api/* routes so frontend never receives HTML <!doctype>
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: '请求的接口路径不存在或服务版本已更新，请刷新页面后重试。' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI-MathLab server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AI-MathLab server:', err);
  process.exit(1);
});
