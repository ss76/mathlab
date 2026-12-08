import * as XLSX from 'xlsx';
import {
  AiInteractionRecord,
  AiSupportCategory,
  BehaviorEvent,
  BehaviorEventType,
  DifficultyType,
  ExperimentGroup,
  ExperimentSession,
  HintLevel,
  MathLevel,
  MathTask,
  ResponseVersionSnapshot,
  StageId,
  StudentResponseAction,
  VerificationType,
} from '../types/experiment';
import { classifyInteractionPattern, createEmptyWorkState } from './researchMetrics';

const MAX_EXCEL_CELL_CHARS = 32000;

export function clampExcelCell(value: unknown): string | number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const str = value === null || value === undefined ? '' : String(value);
  if (str.length > MAX_EXCEL_CELL_CHARS) {
    return str.slice(0, MAX_EXCEL_CELL_CHARS - 20) + '\n...[内容过长已截断]';
  }
  return str;
}

function sanitizeSheetRows(rows: Record<string, unknown>[]): Record<string, string | number>[] {
  return rows.map((row) => {
    const out: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = clampExcelCell(v);
    }
    return out;
  });
}

function computeColWidths(rows: Record<string, unknown>[], headers: string[]): { wch: number }[] {
  return headers.map((h) => {
    let maxLen = Math.min(28, h.length * 2 + 4);
    for (const r of rows.slice(0, 50)) {
      const val = String(r[h] ?? '');
      const approxLen = Math.min(48, Math.max(10, val.split('\n')[0].length + 2));
      if (approxLen > maxLen) maxLen = approxLen;
    }
    return { wch: maxLen };
  });
}

export function buildWorkbookFromSessions(
  sessions: ExperimentSession[],
  tasks: MathTask[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  // Sheet 1: 作答汇总与问卷
  const summaryRows = sessions.map((s) => {
    const task = taskMap.get(s.taskId);
    const totalSec =
      (s.phaseDurationsSec[1] ?? 0) +
      (s.phaseDurationsSec[2] ?? 0) +
      (s.phaseDurationsSec[3] ?? 0) +
      (s.phaseDurationsSec[4] ?? 0) +
      (s.phaseDurationsSec[5] ?? 0);
    const pattern = classifyInteractionPattern(s.interactions, s.student.groupId);
    const isAi = s.student.groupId === 'ai_assisted';

    return {
      会话ID: s.sessionId,
      被试编号: s.student.studentId,
      年级: s.student.grade,
      数学基础: s.student.mathLevel,
      实验分组: isAi ? 'AI辅助组' : '无AI对照组',
      分组代码: s.student.groupId,
      前测成绩: s.student.preTestScore ?? '',
      题目编号: s.taskId,
      题目名称: task ? `${task.code} ${task.shortTitle}` : s.taskId,
      题目版本: s.taskVersion,
      完成状态: s.status === 'completed' ? '已完成' : '作答中',
      当前阶段: s.currentStage,
      开始时间: s.startedAt,
      完成时间: s.completedAt ?? '',
      '阶段1用时(秒)': s.phaseDurationsSec[1] ?? 0,
      '阶段2用时(秒)': s.phaseDurationsSec[2] ?? 0,
      '阶段3用时(秒)': s.phaseDurationsSec[3] ?? 0,
      '阶段4用时(秒)': s.phaseDurationsSec[4] ?? 0,
      '阶段5用时(秒)': s.phaseDurationsSec[5] ?? 0,
      '总用时(秒)': totalSec,
      阶段回溯次数: s.backtrackCount,
      文本编辑次数: s.editCount,
      保存快照版本数: s.versions.length,
      AI求助次数: s.interactions.length,
      '人机互动模式(RQ3)': pattern,
      '阶段1_题目理解': s.work.stage1Understanding,
      '阶段1_已知条件': s.work.stage1KnownConditions,
      '阶段1_解题目标': s.work.stage1Goal,
      '阶段1_初始思路': s.work.stage1InitialPlan,
      '阶段2_所选条件': s.work.stage2SelectedConditions.join('; '),
      '阶段2_策略理由': s.work.stage2StrategyRationale,
      '阶段3_推理过程': s.work.stage3ReasoningProcess,
      '阶段4_验证核查项': s.work.stage4VerificationChecks.join('\n'),
      '阶段4_验证反思': s.work.stage4ReflectionNotes,
      '阶段5_最终解答': s.work.stage5FinalAnswer,
      '阶段5_是否修改思路': s.work.stage5DidModifyThinking,
      '阶段5_修改原因说明': s.work.stage5RevisionSummary,
      '问卷_AI帮助程度(1-5)': s.questionnaire ? (isAi ? s.questionnaire.aiHelpfulness : 'N/A') : '',
      '问卷_判断AI把握(1-5)': s.questionnaire ? (isAi ? s.questionnaire.canJudgeAi : 'N/A') : '',
      '问卷_改变思路程度(1-5)': s.questionnaire?.changedStrategy ?? '',
      '问卷_独立解题信心(1-5)': s.questionnaire?.independentConfidence ?? '',
      '问卷_开放访谈备注': s.questionnaire?.openComment ?? '',
      问卷提交时间: s.questionnaire?.submittedAt ?? '',
      '盲评_问题理解(0-4)': s.rubricRating?.dimensions.understanding ?? '',
      '盲评_策略选择(0-4)': s.rubricRating?.dimensions.strategy ?? '',
      '盲评_数学推理(0-4)': s.rubricRating?.dimensions.reasoning ?? '',
      '盲评_结论验证(0-4)': s.rubricRating?.dimensions.verification ?? '',
      '盲评_数学表达(0-4)': s.rubricRating?.dimensions.expression ?? '',
      '盲评_总分(0-20)': s.rubricRating?.totalScore ?? '',
      评分者: s.rubricRating?.raterId ?? '',
      是否盲评: s.rubricRating ? (s.rubricRating.blindModeUsed ? '是' : '否') : '',
      评分评语: s.rubricRating?.notes ?? '',
    };
  });

  const summaryHeaders = [
    '会话ID',
    '被试编号',
    '年级',
    '数学基础',
    '实验分组',
    '分组代码',
    '前测成绩',
    '题目编号',
    '题目名称',
    '题目版本',
    '完成状态',
    '当前阶段',
    '开始时间',
    '完成时间',
    '阶段1用时(秒)',
    '阶段2用时(秒)',
    '阶段3用时(秒)',
    '阶段4用时(秒)',
    '阶段5用时(秒)',
    '总用时(秒)',
    '阶段回溯次数',
    '文本编辑次数',
    '保存快照版本数',
    'AI求助次数',
    '人机互动模式(RQ3)',
    '阶段1_题目理解',
    '阶段1_已知条件',
    '阶段1_解题目标',
    '阶段1_初始思路',
    '阶段2_所选条件',
    '阶段2_策略理由',
    '阶段3_推理过程',
    '阶段4_验证核查项',
    '阶段4_验证反思',
    '阶段5_最终解答',
    '阶段5_是否修改思路',
    '阶段5_修改原因说明',
    '问卷_AI帮助程度(1-5)',
    '问卷_判断AI把握(1-5)',
    '问卷_改变思路程度(1-5)',
    '问卷_独立解题信心(1-5)',
    '问卷_开放访谈备注',
    '问卷提交时间',
    '盲评_问题理解(0-4)',
    '盲评_策略选择(0-4)',
    '盲评_数学推理(0-4)',
    '盲评_结论验证(0-4)',
    '盲评_数学表达(0-4)',
    '盲评_总分(0-20)',
    '评分者',
    '是否盲评',
    '评分评语',
  ];

  const wsSummary = XLSX.utils.json_to_sheet(sanitizeSheetRows(summaryRows), {
    header: summaryHeaders,
  });
  wsSummary['!cols'] = computeColWidths(summaryRows, summaryHeaders);
  XLSX.utils.book_append_sheet(wb, wsSummary, '作答汇总与问卷');

  // Sheet 2: 答题过程版本快照
  const versionRows: Record<string, unknown>[] = [];
  for (const s of sessions) {
    for (const v of s.versions) {
      versionRows.push({
        会话ID: s.sessionId,
        被试编号: s.student.studentId,
        题目编号: s.taskId,
        快照ID: v.snapshotId,
        版本号: v.version,
        所在阶段: v.stageId,
        触发方式: v.trigger,
        时间戳: v.timestamp,
        当时所选条件: v.selectedConditions.join('; '),
        快照摘要: v.summaryText,
        阶段1初始思路: v.fullState.stage1InitialPlan,
        阶段2策略理由: v.fullState.stage2StrategyRationale,
        阶段3推理过程: v.fullState.stage3ReasoningProcess,
        阶段4验证反思: v.fullState.stage4ReflectionNotes,
        阶段5最终解答: v.fullState.stage5FinalAnswer,
      });
    }
  }
  const versionHeaders = [
    '会话ID',
    '被试编号',
    '题目编号',
    '快照ID',
    '版本号',
    '所在阶段',
    '触发方式',
    '时间戳',
    '当时所选条件',
    '快照摘要',
    '阶段1初始思路',
    '阶段2策略理由',
    '阶段3推理过程',
    '阶段4验证反思',
    '阶段5最终解答',
  ];
  const wsVersions = XLSX.utils.json_to_sheet(sanitizeSheetRows(versionRows), {
    header: versionHeaders,
  });
  wsVersions['!cols'] = computeColWidths(versionRows, versionHeaders);
  XLSX.utils.book_append_sheet(wb, wsVersions, '答题过程版本快照');

  // Sheet 3: AI交互与判断记录
  const interactionRows: Record<string, unknown>[] = [];
  for (const s of sessions) {
    for (const inter of s.interactions) {
      interactionRows.push({
        会话ID: s.sessionId,
        被试编号: s.student.studentId,
        题目编号: s.taskId,
        交互ID: inter.interactionId,
        时间戳: inter.timestamp,
        所在阶段: inter.stageId,
        提示等级: inter.hintLevel,
        困难类型代码: inter.difficultyType,
        困难描述: inter.difficultyLabel,
        AI支持类别: inter.supportCategory,
        求助前快照版本: inter.preSnapshotVersion,
        学生提问: inter.studentQuestion,
        AI原始回复: inter.aiRawResponse,
        模型版本: inter.modelVersion,
        提示词版本: inter.promptVersion,
        响应代码: inter.studentJudgement?.action ?? '',
        学生处理判断: inter.studentJudgement?.actionLabel ?? '',
        学生验证方式: inter.studentJudgement?.verificationType ?? '',
        学生判断理由: inter.studentJudgement?.reason ?? '',
        判断记录时间: inter.studentJudgement?.recordedAt ?? '',
      });
    }
  }
  const interactionHeaders = [
    '会话ID',
    '被试编号',
    '题目编号',
    '交互ID',
    '时间戳',
    '所在阶段',
    '提示等级',
    '困难类型代码',
    '困难描述',
    'AI支持类别',
    '求助前快照版本',
    '学生提问',
    'AI原始回复',
    '模型版本',
    '提示词版本',
    '响应代码',
    '学生处理判断',
    '学生验证方式',
    '学生判断理由',
    '判断记录时间',
  ];
  const wsInteractions = XLSX.utils.json_to_sheet(sanitizeSheetRows(interactionRows), {
    header: interactionHeaders,
  });
  wsInteractions['!cols'] = computeColWidths(interactionRows, interactionHeaders);
  XLSX.utils.book_append_sheet(wb, wsInteractions, 'AI交互与判断记录');

  // Sheet 4: 操作行为日志
  const eventRows: Record<string, unknown>[] = [];
  for (const s of sessions) {
    for (const ev of s.events) {
      eventRows.push({
        会话ID: s.sessionId,
        被试编号: s.student.studentId,
        实验分组: s.student.groupId,
        题目编号: s.taskId,
        事件ID: ev.eventId,
        时间戳: ev.timestamp,
        所在阶段: ev.stageId,
        事件类型: ev.eventType,
        事件详情: ev.eventValue,
      });
    }
  }
  const eventHeaders = [
    '会话ID',
    '被试编号',
    '实验分组',
    '题目编号',
    '事件ID',
    '时间戳',
    '所在阶段',
    '事件类型',
    '事件详情',
  ];
  const wsEvents = XLSX.utils.json_to_sheet(sanitizeSheetRows(eventRows), {
    header: eventHeaders,
  });
  wsEvents['!cols'] = computeColWidths(eventRows, eventHeaders);
  XLSX.utils.book_append_sheet(wb, wsEvents, '操作行为日志');

  return wb;
}

export function exportSessionsToExcel(
  sessions: ExperimentSession[],
  tasks: MathTask[],
  filename?: string
): void {
  const wb = buildWorkbookFromSessions(sessions, tasks);
  const dateTag = new Date().toISOString().slice(0, 10);
  const outName =
    filename ||
    (sessions.length === 1
      ? `${sessions[0].student.studentId}_${sessions[0].taskId}_答题过程与日志_${dateTag}.xlsx`
      : `AI-MathLab_实验汇总与操作日志_${dateTag}.xlsx`);
  XLSX.writeFile(wb, outName);
}

function asStr(val: unknown): string {
  return val === null || val === undefined ? '' : String(val);
}

function asNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function parseSessionsFromWorkbook(wb: XLSX.WorkBook): ExperimentSession[] {
  const summarySheet = wb.Sheets['作答汇总与问卷'] ?? wb.Sheets[wb.SheetNames[0]];
  if (!summarySheet) return [];

  const summaryRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(summarySheet);
  if (summaryRows.length === 0) return [];

  const versionSheet = wb.Sheets['答题过程版本快照'];
  const versionRows = versionSheet
    ? XLSX.utils.sheet_to_json<Record<string, unknown>>(versionSheet)
    : [];

  const interSheet = wb.Sheets['AI交互与判断记录'];
  const interRows = interSheet
    ? XLSX.utils.sheet_to_json<Record<string, unknown>>(interSheet)
    : [];

  const eventSheet = wb.Sheets['操作行为日志'];
  const eventRows = eventSheet
    ? XLSX.utils.sheet_to_json<Record<string, unknown>>(eventSheet)
    : [];

  const versionsBySession = new Map<string, ResponseVersionSnapshot[]>();
  for (const r of versionRows) {
    const sid = asStr(r['会话ID']).trim();
    if (!sid) continue;
    const baseWork = createEmptyWorkState();
    baseWork.stage1InitialPlan = asStr(r['阶段1初始思路']);
    baseWork.stage2StrategyRationale = asStr(r['阶段2策略理由']);
    baseWork.stage3ReasoningProcess = asStr(r['阶段3推理过程']);
    baseWork.stage4ReflectionNotes = asStr(r['阶段4验证反思']);
    baseWork.stage5FinalAnswer = asStr(r['阶段5最终解答']);

    const condStr = asStr(r['当时所选条件']);
    const selectedConditions = condStr
      ? condStr
          .split(';')
          .map((c) => c.trim())
          .filter(Boolean)
      : [];
    baseWork.stage2SelectedConditions = selectedConditions;

    const snap: ResponseVersionSnapshot = {
      version: asNum(r['版本号'], 1),
      snapshotId: asStr(r['快照ID']) || `VER-${sid}-${asNum(r['版本号'], 1)}`,
      stageId: (Math.min(5, Math.max(1, asNum(r['所在阶段'], 1))) as StageId) || 1,
      trigger: (asStr(r['触发方式']) as ResponseVersionSnapshot['trigger']) || 'manual_save',
      timestamp: asStr(r['时间戳']) || new Date().toISOString(),
      selectedConditions,
      summaryText: asStr(r['快照摘要']),
      fullState: baseWork,
    };
    const arr = versionsBySession.get(sid) ?? [];
    arr.push(snap);
    versionsBySession.set(sid, arr);
  }

  const interactionsBySession = new Map<string, AiInteractionRecord[]>();
  for (const r of interRows) {
    const sid = asStr(r['会话ID']).trim();
    if (!sid) continue;
    const actionLabel = asStr(r['学生处理判断']).trim();
    const actionCode = asStr(r['响应代码']).trim() as StudentResponseAction;
    const inter: AiInteractionRecord = {
      interactionId: asStr(r['交互ID']) || `INT-${sid}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: asStr(r['时间戳']) || new Date().toISOString(),
      stageId: (Math.min(5, Math.max(1, asNum(r['所在阶段'], 2))) as StageId) || 2,
      hintLevel: (Math.min(4, Math.max(1, asNum(r['提示等级'], 1))) as HintLevel) || 1,
      difficultyType: (asStr(r['困难类型代码']) as DifficultyType) || 'choose_condition',
      difficultyLabel: asStr(r['困难描述']),
      studentQuestion: asStr(r['学生提问']),
      preSnapshotVersion: asNum(r['求助前快照版本'], 1),
      aiRawResponse: asStr(r['AI原始回复']),
      supportCategory: (asStr(r['AI支持类别']) as AiSupportCategory) || '策略启发',
      modelVersion: asStr(r['模型版本']),
      promptVersion: asStr(r['提示词版本']),
      studentJudgement: actionLabel
        ? {
            action: actionCode || 'understood',
            actionLabel,
            verificationType: (asStr(r['学生验证方式']) as VerificationType) || '暂未验证',
            reason: asStr(r['学生判断理由']),
            recordedAt: asStr(r['判断记录时间']) || asStr(r['时间戳']),
          }
        : undefined,
    };
    const arr = interactionsBySession.get(sid) ?? [];
    arr.push(inter);
    interactionsBySession.set(sid, arr);
  }

  const eventsBySession = new Map<string, BehaviorEvent[]>();
  for (const r of eventRows) {
    const sid = asStr(r['会话ID']).trim();
    if (!sid) continue;
    const ev: BehaviorEvent = {
      eventId: asStr(r['事件ID']) || `EV-${sid}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: asStr(r['时间戳']) || new Date().toISOString(),
      stageId: (Math.min(5, Math.max(1, asNum(r['所在阶段'], 1))) as StageId) || 1,
      eventType: (asStr(r['事件类型']) as BehaviorEventType) || 'enter_task',
      eventValue: asStr(r['事件详情']),
    };
    const arr = eventsBySession.get(sid) ?? [];
    arr.push(ev);
    eventsBySession.set(sid, arr);
  }

  const sessions: ExperimentSession[] = [];
  for (const r of summaryRows) {
    const sessionId = asStr(r['会话ID']).trim();
    const studentId = asStr(r['被试编号']).trim();
    if (!sessionId || !studentId) continue;

    const groupCodeRaw = asStr(r['分组代码']).trim();
    const groupLabelRaw = asStr(r['实验分组']).trim();
    const groupId: ExperimentGroup =
      groupCodeRaw === 'control_no_ai' || groupLabelRaw.includes('对照')
        ? 'control_no_ai'
        : 'ai_assisted';

    const preTestRaw = r['前测成绩'];
    const preTestScore =
      preTestRaw === '' || preTestRaw === undefined || preTestRaw === null
        ? null
        : Number.isFinite(Number(preTestRaw))
        ? Number(preTestRaw)
        : null;

    const work = createEmptyWorkState();
    work.stage1Understanding = asStr(r['阶段1_题目理解']);
    work.stage1KnownConditions = asStr(r['阶段1_已知条件']);
    work.stage1Goal = asStr(r['阶段1_解题目标']);
    work.stage1InitialPlan = asStr(r['阶段1_初始思路']);
    work.stage2SelectedConditions = asStr(r['阶段2_所选条件'])
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    work.stage2StrategyRationale = asStr(r['阶段2_策略理由']);
    work.stage3ReasoningProcess = asStr(r['阶段3_推理过程']);
    work.stage4VerificationChecks = asStr(r['阶段4_验证核查项'])
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    work.stage4ReflectionNotes = asStr(r['阶段4_验证反思']);
    work.stage5FinalAnswer = asStr(r['阶段5_最终解答']);
    work.stage5DidModifyThinking = asStr(r['阶段5_是否修改思路']) as
      | 'yes'
      | 'partial'
      | 'no'
      | '';
    work.stage5RevisionSummary = asStr(r['阶段5_修改原因说明']);

    const qChanged = asNum(r['问卷_改变思路程度(1-5)'], 0);
    const qConf = asNum(r['问卷_独立解题信心(1-5)'], 0);
    const hasQuestionnaire = qChanged >= 1 || qConf >= 1 || Boolean(asStr(r['问卷提交时间']).trim());

    const rubricTotalRaw = r['盲评_总分(0-20)'];
    const hasRubric =
      rubricTotalRaw !== '' && rubricTotalRaw !== undefined && rubricTotalRaw !== null;

    const statusStr = asStr(r['完成状态']).trim();
    const isCompleted = statusStr === '已完成' || statusStr === 'completed';

    const session: ExperimentSession = {
      sessionId,
      student: {
        studentId,
        grade: asStr(r['年级']) || '高二',
        mathLevel: (asStr(r['数学基础']) as MathLevel) || '中等',
        groupId,
        preTestScore,
        consentAccepted: true,
        consentTimestamp: asStr(r['开始时间']) || new Date().toISOString(),
      },
      taskId: asStr(r['题目编号']) || 'gaokao-2020-new1-q17',
      taskVersion: asStr(r['题目版本']) || 'v1',
      status: isCompleted ? 'completed' : 'in_progress',
      currentStage: (Math.min(5, Math.max(1, asNum(r['当前阶段'], isCompleted ? 5 : 1))) as StageId) || 1,
      stage1Completed: Boolean(work.stage1InitialPlan || isCompleted),
      startedAt: asStr(r['开始时间']) || new Date().toISOString(),
      completedAt: asStr(r['完成时间']) || undefined,
      phaseDurationsSec: {
        1: asNum(r['阶段1用时(秒)'], 0),
        2: asNum(r['阶段2用时(秒)'], 0),
        3: asNum(r['阶段3用时(秒)'], 0),
        4: asNum(r['阶段4用时(秒)'], 0),
        5: asNum(r['阶段5用时(秒)'], 0),
      },
      backtrackCount: asNum(r['阶段回溯次数'], 0),
      editCount: asNum(r['文本编辑次数'], 0),
      work,
      versions: versionsBySession.get(sessionId) ?? [],
      interactions: interactionsBySession.get(sessionId) ?? [],
      events: eventsBySession.get(sessionId) ?? [],
      questionnaire: hasQuestionnaire
        ? {
            aiHelpfulness: groupId === 'ai_assisted' ? asNum(r['问卷_AI帮助程度(1-5)'], 0) : 0,
            canJudgeAi: groupId === 'ai_assisted' ? asNum(r['问卷_判断AI把握(1-5)'], 0) : 0,
            changedStrategy: qChanged,
            independentConfidence: qConf,
            openComment: asStr(r['问卷_开放访谈备注']),
            submittedAt: asStr(r['问卷提交时间']) || asStr(r['完成时间']) || new Date().toISOString(),
          }
        : undefined,
      rubricRating: hasRubric
        ? {
            raterId: asStr(r['评分者']) || 'Rater-1',
            blindModeUsed: asStr(r['是否盲评']) === '是',
            ratedAt: new Date().toISOString(),
            dimensions: {
              understanding: asNum(r['盲评_问题理解(0-4)'], 0),
              strategy: asNum(r['盲评_策略选择(0-4)'], 0),
              reasoning: asNum(r['盲评_数学推理(0-4)'], 0),
              verification: asNum(r['盲评_结论验证(0-4)'], 0),
              expression: asNum(r['盲评_数学表达(0-4)'], 0),
            },
            totalScore: asNum(rubricTotalRaw, 0),
            notes: asStr(r['评分评语']),
          }
        : undefined,
    };

    sessions.push(session);
  }

  return sessions;
}

export async function parseImportedSessionsFile(file: File): Promise<ExperimentSession[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.filter(
      (item): item is ExperimentSession =>
        Boolean(item && typeof item === 'object' && item.sessionId && item.student?.studentId)
    );
  }

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  return parseSessionsFromWorkbook(wb);
}
