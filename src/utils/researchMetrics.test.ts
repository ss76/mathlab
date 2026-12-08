import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUseAiInStage,
  classifyInteractionPattern,
  computeAggregateStats,
  computeRubricTotal,
  computeVersionDiff,
  createEmptyWorkState,
  escapeCsvField,
  serializeEventsToCsv,
  serializeInteractionsToCsv,
  serializeQuestionnairesToCsv,
  serializeSessionsToCsv,
  validateStage1Completion,
  formatFriendlyAiError,
  computeQuestionnaireStats,
} from './researchMetrics';
import { AiInteractionRecord, ExperimentSession, ResponseVersionSnapshot } from '../types/experiment';
import { SEED_SESSIONS } from '../data/seedSessions';

test('validateStage1Completion requires all four initial reflection fields', () => {
  const empty = createEmptyWorkState();
  const resEmpty = validateStage1Completion(empty);
  assert.equal(resEmpty.valid, false);
  assert.equal(resEmpty.missingFields.length, 4);

  const filled = {
    ...empty,
    stage1Understanding: '需要在三个补充条件中任选一个，再判断三角形是否存在',
    stage1KnownConditions: 'sinA = sqrt(3) sinB, C = pi/6',
    stage1Goal: '判断三角形是否存在，存在则求边c',
    stage1InitialPlan: '先利用正弦定理把角的关系转化为边的比例，再代入条件验证',
  };
  const resValid = validateStage1Completion(filled);
  assert.equal(resValid.valid, true);
  assert.equal(resValid.missingFields.length, 0);
});

test('canUseAiInStage enforces Stage 1 lock, Stage 5 close, and Control Group isolation', () => {
  assert.equal(canUseAiInStage('control_no_ai', 2, true).allowed, false);
  assert.equal(canUseAiInStage('ai_assisted', 1, false).allowed, false);
  assert.equal(canUseAiInStage('ai_assisted', 2, false).allowed, false);
  assert.equal(canUseAiInStage('ai_assisted', 2, true).allowed, true);
  assert.equal(canUseAiInStage('ai_assisted', 3, true).allowed, true);
  assert.equal(canUseAiInStage('ai_assisted', 4, true).allowed, true);
  assert.equal(canUseAiInStage('ai_assisted', 5, true).allowed, false);
});

test('computeRubricTotal sums 5 dimensions capped to [0, 4] each (max 20)', () => {
  assert.equal(
    computeRubricTotal({
      understanding: 4,
      strategy: 3,
      reasoning: 4,
      verification: 2,
      expression: 3,
    }),
    16
  );
  assert.equal(
    computeRubricTotal({
      understanding: 6,
      strategy: -1,
      reasoning: 4,
      verification: 4,
      expression: 4,
    }),
    16
  );
});

test('classifyInteractionPattern distinguishes 依赖型, 合作型, 审查型, and 低互动型', () => {
  const baseInteraction: AiInteractionRecord = {
    interactionId: 'int-1',
    timestamp: '2026-11-19T08:00:00Z',
    stageId: 2,
    hintLevel: 1,
    difficultyType: 'choose_condition',
    difficultyLabel: '不知道选择哪个条件',
    studentQuestion: '怎么判断条件①和条件③？',
    preSnapshotVersion: 1,
    aiRawResponse: '先用正弦定理和余弦定理推导三边比例。',
    supportCategory: '策略启发',
    modelVersion: 'gemini-4-hydrogen',
    promptVersion: 'AI-MathLab-Prompt-v1.0.0',
  };

  assert.equal(classifyInteractionPattern([], 'ai_assisted'), '低互动型');
  assert.equal(classifyInteractionPattern([baseInteraction], 'control_no_ai'), '低互动型');

  const dependent: AiInteractionRecord[] = [
    {
      ...baseInteraction,
      studentJudgement: {
        action: 'adopt_direct',
        actionLabel: '我准备采用AI的建议',
        verificationType: '暂未验证',
        reason: '听起来有道理',
        recordedAt: '2026-11-19T08:01:00Z',
      },
    },
  ];
  assert.equal(classifyInteractionPattern(dependent, 'ai_assisted'), '依赖型');

  const collaborative: AiInteractionRecord[] = [
    {
      ...baseInteraction,
      studentJudgement: {
        action: 'adopt_modified',
        actionLabel: '我准备修改AI的建议',
        verificationType: '条件验证',
        reason: '结合自己的余弦定理推导做了调整',
        recordedAt: '2026-11-19T08:01:00Z',
      },
    },
  ];
  assert.equal(classifyInteractionPattern(collaborative, 'ai_assisted'), '合作型');

  const critical: AiInteractionRecord[] = [
    {
      ...baseInteraction,
      studentJudgement: {
        action: 'reject_reasoned',
        actionLabel: '我认为AI的建议不合理',
        verificationType: '反例验证',
        reason: '这里不能直接忽略 n=1 的边界情形',
        recordedAt: '2026-11-19T08:01:00Z',
      },
    },
  ];
  assert.equal(classifyInteractionPattern(critical, 'ai_assisted'), '审查型');
});

test('computeVersionDiff detects condition changes and pre/post AI snapshots', () => {
  const emptyWork = createEmptyWorkState();
  const versions: ResponseVersionSnapshot[] = [
    {
      version: 1,
      snapshotId: 'v1',
      stageId: 1,
      trigger: 'stage1_initial_submit',
      timestamp: '2026-11-19T08:00:00Z',
      selectedConditions: ['cond_3'],
      summaryText: '准备选条件③',
      fullState: { ...emptyWork, stage2SelectedConditions: ['cond_3'] },
    },
    {
      version: 2,
      snapshotId: 'v2',
      stageId: 2,
      trigger: 'pre_ai_request',
      timestamp: '2026-11-19T08:03:00Z',
      selectedConditions: ['cond_3'],
      summaryText: '准备选条件③，但不确定是否存在',
      fullState: { ...emptyWork, stage2SelectedConditions: ['cond_3'] },
    },
    {
      version: 3,
      snapshotId: 'v3',
      stageId: 5,
      trigger: 'final_submission',
      timestamp: '2026-11-19T08:12:00Z',
      selectedConditions: ['cond_1'],
      summaryText: '推导出 c=b，因此条件③矛盾不存在，改选条件①求得 c=1。',
      fullState: { ...emptyWork, stage2SelectedConditions: ['cond_1'] },
    },
  ];

  const diff = computeVersionDiff(versions);
  assert.equal(diff.versionCount, 3);
  assert.equal(diff.initialVersion?.version, 1);
  assert.equal(diff.latestPreAiVersion?.version, 2);
  assert.equal(diff.finalVersion?.version, 3);
  assert.equal(diff.conditionsChanged, true);
  assert.ok(diff.finalTextLength > diff.initialTextLength);
});

test('CSV serializers include UTF-8 BOM and properly escape quotes/commas/newlines', () => {
  assert.equal(escapeCsvField('a,b"c\nd'), '"a,b""c\nd"');

  const work = createEmptyWorkState();
  work.stage1InitialPlan = '选条件①, "尝试求解"';
  work.stage5FinalAnswer = '存在，c = 1';
  const session: ExperimentSession = {
    sessionId: 'SES-TEST-1',
    student: {
      studentId: 'S001',
      grade: '高二',
      mathLevel: '良好',
      groupId: 'ai_assisted',
      preTestScore: 85,
      consentAccepted: true,
      consentTimestamp: '2026-11-19T08:00:00Z',
    },
    taskId: 'gaokao-2020-new1-q17',
    taskVersion: '2020-N1-17-v1',
    status: 'completed',
    currentStage: 5,
    stage1Completed: true,
    startedAt: '2026-11-19T08:00:00Z',
    completedAt: '2026-11-19T08:15:00Z',
    phaseDurationsSec: { 1: 120, 2: 180, 3: 300, 4: 150, 5: 150 },
    backtrackCount: 1,
    editCount: 4,
    work,
    versions: [],
    interactions: [],
    events: [
      {
        eventId: 'ev-1',
        timestamp: '2026-11-19T08:00:00Z',
        stageId: 1,
        eventType: 'enter_task',
        eventValue: '进入题目',
      },
    ],
  };

  const sessionCsv = serializeSessionsToCsv([session]);
  assert.equal(sessionCsv.startsWith('\uFEFFsession_id,student_id'), true);
  assert.ok(sessionCsv.includes('"选条件①, ""尝试求解"""'));

  const eventCsv = serializeEventsToCsv([session]);
  assert.ok(eventCsv.includes('ev-1'));

  const interCsv = serializeInteractionsToCsv([session]);
  assert.equal(interCsv.startsWith('\uFEFFsession_id,student_id'), true);

  const stats = computeAggregateStats([session]);
  assert.equal(stats.totalSessions, 1);
  assert.equal(stats.completedSessions, 1);
  assert.equal(stats.aiGroupCount, 1);
});

test('formatFriendlyAiError hides technical HTML/JSON errors behind friendly Chinese copy', () => {
  const htmlErr = formatFriendlyAiError(200, '<!doctype html><html><body>404</body></html>');
  assert.equal(htmlErr.includes('<!doctype'), false);
  assert.equal(htmlErr.includes('Unexpected token'), false);
  assert.ok(htmlErr.includes('AI 辅导老师'));

  const quotaErr = formatFriendlyAiError(429, JSON.stringify({ error: 'RESOURCE_EXHAUSTED quota' }));
  assert.ok(quotaErr.includes('休息'));

  const keyErr = formatFriendlyAiError(503, JSON.stringify({ error: 'API_KEY_INVALID' }));
  assert.ok(keyErr.includes('配置'));
});

test('computeQuestionnaireStats and serializeQuestionnairesToCsv aggregate seed questionnaires', () => {
  const qStats = computeQuestionnaireStats(SEED_SESSIONS);
  assert.equal(qStats.totalSubmitted, 4);
  assert.equal(qStats.aiGroupSubmitted, 2);
  assert.equal(qStats.controlGroupSubmitted, 2);

  const helpDim = qStats.dimensions.find((d) => d.key === 'aiHelpfulness');
  assert.equal(helpDim?.count, 2);
  assert.equal(helpDim?.mean, 4);

  const qCsv = serializeQuestionnairesToCsv(SEED_SESSIONS);
  assert.equal(qCsv.startsWith('\uFEFFsession_id,student_id'), true);
  assert.ok(qCsv.includes('S2026-001'));
  assert.ok(qCsv.includes('N/A'));
});

