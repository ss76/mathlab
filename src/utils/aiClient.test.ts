import test from 'node:test';
import assert from 'node:assert/strict';
import { MATH_TASKS } from '../data/tasks';
import {
  buildControlledHintPrompts,
  buildGeminiGenerateUrl,
  buildOpenAiChatUrl,
  requestControlledHint,
} from './aiClient';
import { injectPresetIntoHtml } from './offlinePackager';

test('buildOpenAiChatUrl normalizes base URLs cleanly', () => {
  assert.equal(
    buildOpenAiChatUrl('https://api.deepseek.com/v1/'),
    'https://api.deepseek.com/v1/chat/completions'
  );
  assert.equal(
    buildOpenAiChatUrl('https://api.deepseek.com/v1/chat/completions'),
    'https://api.deepseek.com/v1/chat/completions'
  );
  assert.equal(buildOpenAiChatUrl(''), 'https://api.openai.com/v1/chat/completions');
});

test('buildGeminiGenerateUrl formats model endpoints cleanly', () => {
  assert.equal(
    buildGeminiGenerateUrl('https://generativelanguage.googleapis.com/', 'gemini-2.5-flash'),
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'
  );
});

test('buildControlledHintPrompts applies stage 4 verification rules and task conditions', () => {
  const task = MATH_TASKS[0];
  const promptStage4 = buildControlledHintPrompts({
    task,
    stageId: 4,
    hintLevel: 2,
    difficultyType: 'verify_conclusion',
    difficultyLabel: '验证三边是否满足条件',
    studentQuestion: '我怎么检查条件③矛盾？',
    currentWorkSummary: '已知 a = sqrt(3) b，用余弦定理得到 c = b。',
    selectedConditions: ['cond_3'],
  });

  assert.ok(promptStage4.systemInstruction.includes(task.title));
  assert.ok(promptStage4.systemInstruction.includes('阶段四特殊约束'));
  assert.equal(promptStage4.supportCategory, '结果验证');
  assert.ok(promptStage4.userPrompt.includes('cond_3'));
});

test('requestControlledHint enforces stage 1 and stage 5 locks locally', async () => {
  const task = MATH_TASKS[0];
  const res1 = await requestControlledHint(
    {
      task,
      stageId: 1,
      hintLevel: 1,
      difficultyType: 'understand_conditions',
      difficultyLabel: '理解题意',
      studentQuestion: '怎么做？',
      currentWorkSummary: '',
      selectedConditions: [],
    },
    { provider: 'openai_compatible', baseUrl: 'http://localhost:11434/v1', apiKey: '', model: 'qwen2.5:7b' }
  );
  assert.equal(res1.ok, false);
  assert.ok(res1.errorMessage?.includes('阶段一'));

  const res5 = await requestControlledHint(
    {
      task,
      stageId: 5,
      hintLevel: 1,
      difficultyType: 'verify_conclusion',
      difficultyLabel: '提交',
      studentQuestion: '对吗？',
      currentWorkSummary: '',
      selectedConditions: [],
    },
    { provider: 'server_proxy', baseUrl: '', apiKey: '', model: 'gemini-2.5-flash' }
  );
  assert.equal(res5.ok, false);
  assert.ok(res5.errorMessage?.includes('阶段五'));
});

test('injectPresetIntoHtml escapes script tags and replaces old presets cleanly', () => {
  const baseHtml =
    '<!doctype html><html><head><title>Test</title><script id="ai-mathlab-preset">window.__AIMATHLAB_PRESET__={"old":true};</script></head><body></body></html>';
  const result = injectPresetIntoHtml(baseHtml, {
    surveyTitle: '高二数学实验 </script><script>alert(1)',
    forcedGroupId: 'ai_assisted',
    hideTeacherEntry: true,
    exportedAt: '2026-12-07T00:00:00.000Z',
  });

  assert.equal(result.includes('"old":true'), false);
  assert.equal(result.includes('</script><script>alert(1)'), false);
  assert.ok(result.includes('\\u003c/script\\u003e'));
  assert.ok(result.includes('window.__AIMATHLAB_PRESET__'));

  // Regression check: Vite singlefile places <script type="module"> inside <head> containing
  // SheetJS string literal "<html><head></head><body>" and module code mentioning ai-mathlab-preset.
  // Preset injection must NEVER modify anything inside or after <script type="module">.
  const singleFileSample =
    '<!doctype html><html><head><title>App</title><script type="module">const CT=`<html><head></head><body>`;const id="ai-mathlab-preset";</script></head><body><div id="root"></div></body></html>';
  const injectedSingle = injectPresetIntoHtml(singleFileSample, { surveyTitle: '离线问卷' });
  assert.ok(
    injectedSingle.includes('const CT=`<html><head></head><body>`;const id="ai-mathlab-preset";</script>'),
    'Inlined JS module bundle must remain byte-for-byte intact'
  );
  assert.ok(
    injectedSingle.indexOf('id="ai-mathlab-preset"') <
      injectedSingle.indexOf('type="module"'),
    'Preset script must be injected before the module script'
  );

  // Re-exporting from an already exported singlefile replaces only the head preset tag
  const reExported = injectPresetIntoHtml(injectedSingle, { surveyTitle: '第二次导出' });
  assert.equal(reExported.includes('离线问卷'), false);
  assert.ok(reExported.includes('第二次导出'));
  assert.ok(
    reExported.includes('const CT=`<html><head></head><body>`;const id="ai-mathlab-preset";</script>')
  );
});
