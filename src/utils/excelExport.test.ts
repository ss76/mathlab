import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { SEED_SESSIONS } from '../data/seedSessions';
import { MATH_TASKS } from '../data/tasks';
import {
  buildWorkbookFromSessions,
  clampExcelCell,
  parseSessionsFromWorkbook,
} from './excelExport';

test('clampExcelCell keeps finite numbers intact and truncates oversized strings to <= 32000 chars', () => {
  assert.equal(clampExcelCell(42), 42);
  assert.equal(clampExcelCell(null), '');
  const huge = 'x'.repeat(35000);
  const clamped = clampExcelCell(huge);
  assert.equal(typeof clamped, 'string');
  assert.ok((clamped as string).length <= 32000);
  assert.ok((clamped as string).includes('内容过长已截断'));
});

test('buildWorkbookFromSessions creates 4 sheets and round-trips SEED_SESSIONS via XLSX buffer', () => {
  const wb = buildWorkbookFromSessions(SEED_SESSIONS, MATH_TASKS);
  assert.deepEqual(wb.SheetNames, [
    '作答汇总与问卷',
    '答题过程版本快照',
    'AI交互与判断记录',
    '操作行为日志',
  ]);

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const reloadedWb = XLSX.read(buffer, { type: 'buffer' });
  const parsed = parseSessionsFromWorkbook(reloadedWb);

  assert.equal(parsed.length, SEED_SESSIONS.length);

  const firstOrig = SEED_SESSIONS[0];
  const firstParsed = parsed.find((s) => s.sessionId === firstOrig.sessionId);
  assert.ok(firstParsed);
  assert.equal(firstParsed.student.studentId, firstOrig.student.studentId);
  assert.equal(firstParsed.student.groupId, firstOrig.student.groupId);
  assert.equal(firstParsed.taskId, firstOrig.taskId);
  assert.equal(firstParsed.status, 'completed');
  assert.equal(firstParsed.phaseDurationsSec[1], firstOrig.phaseDurationsSec[1]);
  assert.equal(firstParsed.work.stage5FinalAnswer, firstOrig.work.stage5FinalAnswer);
  assert.deepEqual(firstParsed.work.stage2SelectedConditions, firstOrig.work.stage2SelectedConditions);
  assert.equal(firstParsed.versions.length, firstOrig.versions.length);
  assert.equal(firstParsed.interactions.length, firstOrig.interactions.length);
  assert.equal(firstParsed.events.length, firstOrig.events.length);
  assert.equal(firstParsed.questionnaire?.changedStrategy, firstOrig.questionnaire?.changedStrategy);
  assert.equal(firstParsed.rubricRating?.totalScore, firstOrig.rubricRating?.totalScore);

  const controlOrig = SEED_SESSIONS.find((s) => s.student.groupId === 'control_no_ai');
  assert.ok(controlOrig);
  const controlParsed = parsed.find((s) => s.sessionId === controlOrig.sessionId);
  assert.ok(controlParsed);
  assert.equal(controlParsed.student.groupId, 'control_no_ai');
  assert.equal(controlParsed.interactions.length, 0);
  assert.equal(controlParsed.questionnaire?.aiHelpfulness, 0);
});
