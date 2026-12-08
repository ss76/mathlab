import {
  AiInteractionRecord,
  ExperimentGroup,
  ExperimentSession,
  InteractionPattern,
  ResponseVersionSnapshot,
  RubricRating,
  StageId,
  StageWorkState,
} from '../types/experiment';

export function createEmptyWorkState(): StageWorkState {
  return {
    stage1Understanding: '',
    stage1KnownConditions: '',
    stage1Goal: '',
    stage1InitialPlan: '',
    stage2SelectedConditions: [],
    stage2StrategyRationale: '',
    stage3ReasoningProcess: '',
    stage4VerificationChecks: [],
    stage4ReflectionNotes: '',
    stage5FinalAnswer: '',
    stage5RevisionSummary: '',
    stage5DidModifyThinking: '',
  };
}

export function validateStage1Completion(work: StageWorkState): {
  valid: boolean;
  missingFields: string[];
} {
  const missingFields: string[] = [];
  if (work.stage1Understanding.trim().length < 6) {
    missingFields.push('题目初步理解（至少6个字）');
  }
  if (work.stage1KnownConditions.trim().length < 4) {
    missingFields.push('已知条件梳理');
  }
  if (work.stage1Goal.trim().length < 4) {
    missingFields.push('解题目标');
  }
  if (work.stage1InitialPlan.trim().length < 6) {
    missingFields.push('初步解题思路（至少6个字）');
  }
  return {
    valid: missingFields.length === 0,
    missingFields,
  };
}

export function canUseAiInStage(
  groupId: ExperimentGroup,
  stageId: StageId,
  stage1Completed: boolean
): { allowed: boolean; reason: string } {
  if (groupId === 'control_no_ai') {
    return {
      allowed: false,
      reason: '当前被试属于“无AI对照组”，保持相同五阶段结构，不提供动态AI提示。',
    };
  }
  if (stageId === 1) {
    return {
      allowed: false,
      reason: '阶段一须先完成独立理解与初步作答，保存初始思路后开放AI辅助。',
    };
  }
  if (!stage1Completed) {
    return {
      allowed: false,
      reason: '请先在阶段一保存你的原始思路，再使用AI辅助功能。',
    };
  }
  if (stageId === 5) {
    return {
      allowed: false,
      reason: '阶段五为独立提交与总结阶段，AI辅助已自动关闭以检验独立作答表现。',
    };
  }
  if (stageId === 4) {
    return {
      allowed: true,
      reason: '验证阶段：AI将提出检查性问题引导自查，但不会直接替你判断全部对错。',
    };
  }
  return {
    allowed: true,
    reason: '当前可按需申请 1–4 级受控提示；每次求助前系统会自动保存你的当前作答快照。',
  };
}

export function computeRubricTotal(dimensions: RubricRating['dimensions']): number {
  const vals = [
    dimensions.understanding,
    dimensions.strategy,
    dimensions.reasoning,
    dimensions.verification,
    dimensions.expression,
  ];
  return vals.reduce((sum, v) => sum + Math.max(0, Math.min(4, Number(v) || 0)), 0);
}

export function classifyInteractionPattern(
  interactions: AiInteractionRecord[],
  groupId: ExperimentGroup
): InteractionPattern {
  if (groupId === 'control_no_ai' || interactions.length === 0) {
    return '低互动型';
  }

  let directCount = 0;
  let modifiedCount = 0;
  let rejectCount = 0;
  let verifiedCount = 0;
  let judgedCount = 0;

  for (const item of interactions) {
    if (!item.studentJudgement) continue;
    judgedCount += 1;
    const { action, verificationType } = item.studentJudgement;
    if (action === 'adopt_direct' || action === 'understood') {
      directCount += 1;
    } else if (action === 'adopt_modified') {
      modifiedCount += 1;
    } else if (action === 'reject_reasoned') {
      rejectCount += 1;
    }
    if (verificationType && verificationType !== '暂未验证') {
      verifiedCount += 1;
    }
  }

  if (judgedCount === 0) {
    return interactions.length <= 1 ? '低互动型' : '依赖型';
  }

  if (rejectCount >= 1 || (verifiedCount >= 2 && modifiedCount >= 1 && verifiedCount >= judgedCount)) {
    return '审查型';
  }
  if (modifiedCount >= 1) {
    return '合作型';
  }
  if (directCount >= judgedCount) {
    return '依赖型';
  }
  return '低互动型';
}

export interface VersionComparison {
  initialVersion: ResponseVersionSnapshot | null;
  latestPreAiVersion: ResponseVersionSnapshot | null;
  finalVersion: ResponseVersionSnapshot | null;
  conditionsChanged: boolean;
  initialTextLength: number;
  finalTextLength: number;
  versionCount: number;
}

export function computeVersionDiff(versions: ResponseVersionSnapshot[]): VersionComparison {
  if (versions.length === 0) {
    return {
      initialVersion: null,
      latestPreAiVersion: null,
      finalVersion: null,
      conditionsChanged: false,
      initialTextLength: 0,
      finalTextLength: 0,
      versionCount: 0,
    };
  }

  const initialVersion =
    versions.find((v) => v.trigger === 'stage1_initial_submit') ?? versions[0];
  const preAiVersions = versions.filter((v) => v.trigger === 'pre_ai_request');
  const latestPreAiVersion =
    preAiVersions.length > 0 ? preAiVersions[preAiVersions.length - 1] : null;
  const finalVersion =
    [...versions].reverse().find((v) => v.trigger === 'final_submission') ??
    versions[versions.length - 1];

  const firstConditionSnapshot =
    versions.find((v) => v.selectedConditions.length > 0) ?? initialVersion;
  const initCond = [...firstConditionSnapshot.selectedConditions].sort().join(',');
  const finalCond = [...finalVersion.selectedConditions].sort().join(',');

  return {
    initialVersion,
    latestPreAiVersion,
    finalVersion,
    conditionsChanged: initCond !== finalCond && (initCond !== '' || finalCond !== ''),
    initialTextLength: initialVersion.summaryText.trim().length,
    finalTextLength: finalVersion.summaryText.trim().length,
    versionCount: versions.length,
  };
}

export interface AggregateResearchStats {
  totalSessions: number;
  completedSessions: number;
  aiGroupCount: number;
  controlGroupCount: number;
  aiMeanScore: number | null;
  controlMeanScore: number | null;
  totalInteractions: number;
  hintLevelCounts: Record<1 | 2 | 3 | 4, number>;
  patternCounts: Record<InteractionPattern, number>;
  responseActionCounts: Record<string, number>;
}

export function computeAggregateStats(sessions: ExperimentSession[]): AggregateResearchStats {
  let completedSessions = 0;
  let aiGroupCount = 0;
  let controlGroupCount = 0;
  const aiScores: number[] = [];
  const controlScores: number[] = [];
  let totalInteractions = 0;

  const hintLevelCounts: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const patternCounts: Record<InteractionPattern, number> = {
    依赖型: 0,
    合作型: 0,
    审查型: 0,
    低互动型: 0,
  };
  const responseActionCounts: Record<string, number> = {
    understood: 0,
    adopt_direct: 0,
    adopt_modified: 0,
    reject_reasoned: 0,
    uncertain: 0,
  };

  for (const s of sessions) {
    if (s.status === 'completed') completedSessions += 1;
    if (s.student.groupId === 'ai_assisted') {
      aiGroupCount += 1;
      if (s.rubricRating) aiScores.push(s.rubricRating.totalScore);
    } else {
      controlGroupCount += 1;
      if (s.rubricRating) controlScores.push(s.rubricRating.totalScore);
    }

    const pattern = classifyInteractionPattern(s.interactions, s.student.groupId);
    patternCounts[pattern] += 1;

    for (const inter of s.interactions) {
      totalInteractions += 1;
      hintLevelCounts[inter.hintLevel] += 1;
      if (inter.studentJudgement) {
        const a = inter.studentJudgement.action;
        responseActionCounts[a] = (responseActionCounts[a] ?? 0) + 1;
      }
    }
  }

  const avg = (arr: number[]) =>
    arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null;

  return {
    totalSessions: sessions.length,
    completedSessions,
    aiGroupCount,
    controlGroupCount,
    aiMeanScore: avg(aiScores),
    controlMeanScore: avg(controlScores),
    totalInteractions,
    hintLevelCounts,
    patternCounts,
    responseActionCounts,
  };
}

export function escapeCsvField(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeSessionsToCsv(sessions: ExperimentSession[]): string {
  const headers = [
    'session_id',
    'student_id',
    'grade',
    'math_level',
    'group_id',
    'pre_test_score',
    'task_id',
    'task_version',
    'status',
    'interaction_pattern',
    'version_count',
    'ai_hint_count',
    'backtrack_count',
    'edit_count',
    'stage1_sec',
    'stage2_sec',
    'stage3_sec',
    'stage4_sec',
    'stage5_sec',
    'selected_conditions',
    'initial_plan',
    'final_answer',
    'did_modify_thinking',
    'revision_summary',
    'q_ai_helpfulness',
    'q_can_judge_ai',
    'q_changed_strategy',
    'q_independent_confidence',
    'rubric_understanding',
    'rubric_strategy',
    'rubric_reasoning',
    'rubric_verification',
    'rubric_expression',
    'rubric_total_20',
    'rater_id',
    'blind_mode',
  ];

  const rows = sessions.map((s) => {
    const pattern = classifyInteractionPattern(s.interactions, s.student.groupId);
    return [
      s.sessionId,
      s.student.studentId,
      s.student.grade,
      s.student.mathLevel,
      s.student.groupId,
      s.student.preTestScore ?? '',
      s.taskId,
      s.taskVersion,
      s.status,
      pattern,
      s.versions.length,
      s.interactions.length,
      s.backtrackCount,
      s.editCount,
      s.phaseDurationsSec[1] ?? 0,
      s.phaseDurationsSec[2] ?? 0,
      s.phaseDurationsSec[3] ?? 0,
      s.phaseDurationsSec[4] ?? 0,
      s.phaseDurationsSec[5] ?? 0,
      s.work.stage2SelectedConditions.join('; '),
      s.work.stage1InitialPlan,
      s.work.stage5FinalAnswer,
      s.work.stage5DidModifyThinking,
      s.work.stage5RevisionSummary,
      s.questionnaire?.aiHelpfulness ?? '',
      s.questionnaire?.canJudgeAi ?? '',
      s.questionnaire?.changedStrategy ?? '',
      s.questionnaire?.independentConfidence ?? '',
      s.rubricRating?.dimensions.understanding ?? '',
      s.rubricRating?.dimensions.strategy ?? '',
      s.rubricRating?.dimensions.reasoning ?? '',
      s.rubricRating?.dimensions.verification ?? '',
      s.rubricRating?.dimensions.expression ?? '',
      s.rubricRating?.totalScore ?? '',
      s.rubricRating?.raterId ?? '',
      s.rubricRating ? String(s.rubricRating.blindModeUsed) : '',
    ]
      .map(escapeCsvField)
      .join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

export function serializeEventsToCsv(sessions: ExperimentSession[]): string {
  const headers = [
    'session_id',
    'student_id',
    'group_id',
    'task_id',
    'event_id',
    'timestamp',
    'stage_id',
    'event_type',
    'event_value',
  ];
  const rows: string[] = [];
  for (const s of sessions) {
    for (const ev of s.events) {
      rows.push(
        [
          s.sessionId,
          s.student.studentId,
          s.student.groupId,
          s.taskId,
          ev.eventId,
          ev.timestamp,
          ev.stageId,
          ev.eventType,
          ev.eventValue,
        ]
          .map(escapeCsvField)
          .join(',')
      );
    }
  }
  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

export function serializeInteractionsToCsv(sessions: ExperimentSession[]): string {
  const headers = [
    'session_id',
    'student_id',
    'task_id',
    'interaction_id',
    'timestamp',
    'stage_id',
    'hint_level',
    'difficulty_type',
    'support_category',
    'pre_snapshot_version',
    'student_question',
    'ai_raw_response',
    'model_version',
    'prompt_version',
    'student_action',
    'student_verification_type',
    'student_reason',
  ];
  const rows: string[] = [];
  for (const s of sessions) {
    for (const inter of s.interactions) {
      rows.push(
        [
          s.sessionId,
          s.student.studentId,
          s.taskId,
          inter.interactionId,
          inter.timestamp,
          inter.stageId,
          inter.hintLevel,
          inter.difficultyLabel,
          inter.supportCategory,
          inter.preSnapshotVersion,
          inter.studentQuestion,
          inter.aiRawResponse,
          inter.modelVersion,
          inter.promptVersion,
          inter.studentJudgement?.actionLabel ?? '',
          inter.studentJudgement?.verificationType ?? '',
          inter.studentJudgement?.reason ?? '',
        ]
          .map(escapeCsvField)
          .join(',')
      );
    }
  }
  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

export function formatFriendlyAiError(status: number, rawBody: string): string {
  const trimmed = (rawBody || '').trim();
  let serverError = '';

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown };
      if (typeof parsed.error === 'string') {
        serverError = parsed.error.trim();
      }
    } catch {
      // Non-JSON payload; fall through to friendly mapping
    }
  }

  const lower = `${serverError} ${trimmed}`.toLowerCase();

  if (trimmed.startsWith('<') || lower.includes('<!doctype') || lower.includes('<html')) {
    return 'AI 辅导老师暂时未响应（服务连接尚未就绪），请稍等几秒后再试一次；你也可以先保存当前思路快照继续推导。';
  }
  if (
    status === 401 ||
    status === 403 && lower.includes('key') ||
    status === 503 ||
    lower.includes('api_key') ||
    lower.includes('api key') ||
    lower.includes('permission_denied')
  ) {
    return 'AI 辅导功能当前尚未完成服务配置或密钥未生效，请通知指导教师检查设置；你可以先独立完成推导并保存快照。';
  }
  if (status === 429 || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return '当前申请提示的同学较多，AI 辅导老师需要稍作休息，请约 30 秒后再点击申请提示。';
  }
  if (status === 403 && serverError) {
    return serverError;
  }
  if (status >= 500 || lower.includes('fetch') || lower.includes('network') || lower.includes('timeout')) {
    return 'AI 辅导老师遇到了一点网络波动，暂时无法返回提示。你的当前作答已安全保存，请稍后再试一次。';
  }
  if (serverError && !/unexpected token|json|syntaxerror|stack|econnrefused/i.test(serverError)) {
    return serverError;
  }
  return 'AI 辅导老师暂时无法生成提示，请稍后再试一次或先继续独立作答。';
}

export interface QuestionnaireDimensionStat {
  key: 'aiHelpfulness' | 'canJudgeAi' | 'changedStrategy' | 'independentConfidence';
  label: string;
  count: number;
  mean: number | null;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface QuestionnaireSummaryStats {
  totalSubmitted: number;
  aiGroupSubmitted: number;
  controlGroupSubmitted: number;
  dimensions: QuestionnaireDimensionStat[];
}

export function computeQuestionnaireStats(sessions: ExperimentSession[]): QuestionnaireSummaryStats {
  const submitted = sessions.filter((s) => Boolean(s.questionnaire));
  const aiGroupSubmitted = submitted.filter((s) => s.student.groupId === 'ai_assisted').length;
  const controlGroupSubmitted = submitted.filter((s) => s.student.groupId === 'control_no_ai').length;

  const dimsMeta: {
    key: QuestionnaireDimensionStat['key'];
    label: string;
    aiOnly: boolean;
  }[] = [
    { key: 'aiHelpfulness', label: 'AI 建议对解题的帮助程度', aiOnly: true },
    { key: 'canJudgeAi', label: '对 AI 建议合理性的判断把握', aiOnly: true },
    { key: 'changedStrategy', label: '交互/反思后改变原思路的程度', aiOnly: false },
    { key: 'independentConfidence', label: '无 AI 辅助下解决同类题的信心', aiOnly: false },
  ];

  const dimensions: QuestionnaireDimensionStat[] = dimsMeta.map((meta) => {
    const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const values: number[] = [];

    for (const s of submitted) {
      if (meta.aiOnly && s.student.groupId !== 'ai_assisted') continue;
      const val = s.questionnaire?.[meta.key] ?? 0;
      if (val >= 1 && val <= 5) {
        values.push(val);
        distribution[val as 1 | 2 | 3 | 4 | 5] += 1;
      }
    }

    const mean =
      values.length > 0
        ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100
        : null;

    return {
      key: meta.key,
      label: meta.label,
      count: values.length,
      mean,
      distribution,
    };
  });

  return {
    totalSubmitted: submitted.length,
    aiGroupSubmitted,
    controlGroupSubmitted,
    dimensions,
  };
}

export function serializeQuestionnairesToCsv(sessions: ExperimentSession[]): string {
  const headers = [
    'session_id',
    'student_id',
    'grade',
    'math_level',
    'group_id',
    'task_id',
    'submitted_at',
    'ai_helpfulness_1_5',
    'can_judge_ai_1_5',
    'changed_strategy_1_5',
    'independent_confidence_1_5',
    'did_modify_thinking',
    'revision_summary',
    'open_comment',
  ];

  const rows = sessions
    .filter((s) => Boolean(s.questionnaire))
    .map((s) =>
      [
        s.sessionId,
        s.student.studentId,
        s.student.grade,
        s.student.mathLevel,
        s.student.groupId,
        s.taskId,
        s.questionnaire?.submittedAt ?? '',
        s.student.groupId === 'ai_assisted' ? s.questionnaire?.aiHelpfulness ?? '' : 'N/A',
        s.student.groupId === 'ai_assisted' ? s.questionnaire?.canJudgeAi ?? '' : 'N/A',
        s.questionnaire?.changedStrategy ?? '',
        s.questionnaire?.independentConfidence ?? '',
        s.work.stage5DidModifyThinking,
        s.work.stage5RevisionSummary,
        s.questionnaire?.openComment ?? '',
      ]
        .map(escapeCsvField)
        .join(',')
    );

  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

