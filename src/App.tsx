import { useCallback, useEffect, useState } from 'react';
import { ManualModal } from './components/ManualModal';
import { OnboardingView } from './components/OnboardingView';
import { ProtocolGuideView } from './components/ProtocolGuideView';
import { ResearcherConsole } from './components/ResearcherConsole';
import { StudentWorkspace } from './components/StudentWorkspace';
import { TeacherAuthView } from './components/TeacherAuthView';
import { TeacherDistributeView } from './components/TeacherDistributeView';
import { TeacherQuestionnaireView } from './components/TeacherQuestionnaireView';
import { TeacherTaskConfigView } from './components/TeacherTaskConfigView';
import { ActiveTab, TopBar } from './components/TopBar';
import { DEFAULT_MODEL_VERSION, MATH_TASKS, PROMPT_VERSION } from './data/tasks';
import {
  AiApiConfig,
  AiInteractionRecord,
  BehaviorEvent,
  DifficultyType,
  ExperimentSession,
  HintLevel,
  MathTask,
  OfflineSurveyPreset,
  PostTaskQuestionnaire,
  ResponseVersionSnapshot,
  RubricRating,
  StageId,
  StageWorkState,
  StudentProfile,
  StudentResponseAction,
  VerificationType,
} from './types/experiment';
import {
  isOfflineRuntime,
  loadSavedAiConfig,
  requestControlledHint,
  saveAiConfig,
} from './utils/aiClient';
import { exportSessionsToExcel } from './utils/excelExport';
import {
  loadOfflineTasks,
  loadOfflineTeacherSessions,
  mergeSessionsById,
  saveOfflineRubricRating,
  saveOfflineTasks,
  saveOfflineTeacherSessions,
} from './utils/localTeacherStore';
import { createEmptyWorkState } from './utils/researchMetrics';

const GUEST_STORAGE_KEY = 'ai_mathlab_guest_sessions_v1';

function loadGuestSessions(): ExperimentSession[] {
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore localStorage parse errors
  }
  return [];
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function summarizeWorkForSnapshot(work: StageWorkState, stageId: StageId): string {
  if (stageId === 1) {
    return `初始思路：${work.stage1InitialPlan.trim() || work.stage1Understanding.trim()}`;
  }
  if (stageId === 2) {
    const cond =
      work.stage2SelectedConditions.length > 0
        ? work.stage2SelectedConditions.join(', ')
        : '未选条件';
    return `阶段二（${cond}）：${work.stage2StrategyRationale.trim() || work.stage1InitialPlan.trim()}`;
  }
  if (stageId === 3) {
    return `阶段三推理：${work.stage3ReasoningProcess.trim() || work.stage2StrategyRationale.trim()}`;
  }
  if (stageId === 4) {
    return `阶段四验证（已核查 ${work.stage4VerificationChecks.length} 项）：${
      work.stage4ReflectionNotes.trim() || work.stage3ReasoningProcess.trim()
    }`;
  }
  return `最终提交：${work.stage5FinalAnswer.trim()}`;
}

export default function App() {
  const initialPreset: OfflineSurveyPreset | null =
    typeof window !== 'undefined' && window.__AIMATHLAB_PRESET__
      ? window.__AIMATHLAB_PRESET__
      : null;

  const forceShowTeacherParam =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('teacher') === '1';

  // Tasks configured by teacher (preset -> local -> synced from server)
  const [tasks, setTasks] = useState<MathTask[]>(() => loadOfflineTasks());

  // AI API config (server proxy online, or direct Gemini / OpenAI-compatible offline)
  const [aiConfig, setAiConfig] = useState<AiApiConfig>(() => loadSavedAiConfig());
  const [needsAiConfig, setNeedsAiConfig] = useState<boolean>(false);

  // Student guest sessions (only this guest's own active/recent sessions)
  const [guestSessions, setGuestSessions] = useState<ExperimentSession[]>(loadGuestSessions);
  const [sessionWriteTokens, setSessionWriteTokens] = useState<Record<string, string>>({});
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [lastProfile, setLastProfile] = useState<StudentProfile | null>(null);

  // Teacher auth & portal state (Bearer token kept strictly in React memory)
  const [teacherToken, setTeacherToken] = useState<string | null>(null);
  const [teacherName, setTeacherName] = useState<string>('指导教师');
  const [isOfflineTeacherMode, setIsOfflineTeacherMode] = useState<boolean>(() =>
    isOfflineRuntime()
  );
  const [teacherSessions, setTeacherSessions] = useState<ExperimentSession[]>([]);
  const [focusedLogSessionId, setFocusedLogSessionId] = useState<string | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('onboarding');
  const [isLoadingHint, setIsLoadingHint] = useState<boolean>(false);
  const [hintError, setHintError] = useState<string>('');

  const handleUpdateAiConfig = useCallback((cfg: AiApiConfig) => {
    setAiConfig(cfg);
    saveAiConfig(cfg);
    setNeedsAiConfig(false);
    setHintError('');
  }, []);

  // Load configured tasks from server on mount (skipped in pure file:// offline mode or locked preset)
  useEffect(() => {
    if (isOfflineRuntime() || initialPreset?.tasks) return;
    fetch('/api/tasks')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.tasks) && data.tasks.length > 0) {
          setTasks(data.tasks as MathTask[]);
          saveOfflineTasks(data.tasks as MathTask[]);
        }
      })
      .catch(() => {
        // Fallback to local/bundled MATH_TASKS
      });
  }, [initialPreset]);

  // Persist guest sessions locally for page refresh resilience
  useEffect(() => {
    try {
      window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(guestSessions));
    } catch {
      // Ignore quota errors
    }
  }, [guestSessions]);

  // Fetch all experiment sessions when Teacher is authenticated
  const fetchTeacherSessions = useCallback(
    async (token: string, offlineOverride?: boolean) => {
      const useOffline = offlineOverride ?? isOfflineTeacherMode;
      if (useOffline || isOfflineRuntime()) {
        setTeacherSessions(loadOfflineTeacherSessions());
        return;
      }
      try {
        const res = await fetch('/api/teacher/sessions', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          setTeacherToken(null);
          setActiveTab('teacher_login');
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (data && Array.isArray(data.sessions)) {
          setTeacherSessions(data.sessions as ExperimentSession[]);
        }
      } catch {
        setTeacherSessions(loadOfflineTeacherSessions());
      }
    },
    [isOfflineTeacherMode]
  );

  const persistGuestSessionToServer = useCallback(
    async (updated: ExperimentSession, tokenOverride?: string) => {
      if (isOfflineRuntime()) return;
      const writeToken = tokenOverride ?? sessionWriteTokens[updated.sessionId];
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (writeToken) headers['X-Session-Write-Token'] = writeToken;
        if (teacherToken) headers.Authorization = `Bearer ${teacherToken}`;

        const res = await fetch(`/api/sessions/${encodeURIComponent(updated.sessionId)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(updated),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.writeToken) {
            setSessionWriteTokens((prev) => ({ ...prev, [updated.sessionId]: data.writeToken }));
          }
        }
      } catch {
        // Client local state remains intact
      }
    },
    [sessionWriteTokens, teacherToken]
  );

  const handleStartSession = async (profile: StudentProfile, taskId: string) => {
    const task = tasks.find((t) => t.id === taskId) ?? tasks[0];
    const now = new Date().toISOString();
    const newSession: ExperimentSession = {
      sessionId: makeId('SES'),
      student: profile,
      taskId: task.id,
      taskVersion: task.taskVersion,
      status: 'in_progress',
      currentStage: 1,
      stage1Completed: false,
      startedAt: now,
      phaseDurationsSec: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      backtrackCount: 0,
      editCount: 0,
      work: createEmptyWorkState(),
      versions: [],
      interactions: [],
      events: [
        {
          eventId: makeId('EV'),
          timestamp: now,
          stageId: 1,
          eventType: 'enter_task',
          eventValue: `进入题目 ${task.shortTitle}（${
            profile.groupId === 'ai_assisted' ? 'AI辅助组' : '无AI对照组'
          }）`,
        },
      ],
    };

    setLastProfile(profile);
    setGuestSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newSession.sessionId);
    setHintError('');
    setActiveTab('workspace');

    if (isOfflineRuntime()) return;

    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSession),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.writeToken) {
          setSessionWriteTokens((prev) => ({
            ...prev,
            [newSession.sessionId]: data.writeToken,
          }));
        }
      }
    } catch {
      // Fallback handled by PUT if network recovers
    }
  };

  // Support ?autostart=1 for direct workspace verification
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !activeSessionId) {
      const demoProfile: StudentProfile = {
        studentId: 'S2026-DEMO',
        grade: '高二',
        mathLevel: '中等',
        groupId: 'ai_assisted',
        preTestScore: 80,
        consentAccepted: true,
        consentTimestamp: new Date().toISOString(),
      };
      void handleStartSession(demoProfile, tasks[0]?.id ?? MATH_TASKS[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateActiveSession = useCallback(
    (mutator: (session: ExperimentSession) => ExperimentSession) => {
      if (!activeSessionId) return;
      setGuestSessions((prev) =>
        prev.map((s) => {
          if (s.sessionId !== activeSessionId) return s;
          const next = mutator(s);
          void persistGuestSessionToServer(next);
          return next;
        })
      );
    },
    [activeSessionId, persistGuestSessionToServer]
  );

  const handleUpdateWork = (
    updater: (prev: StageWorkState) => StageWorkState,
    logEvent?: { type: 'select_condition' | 'toggle_verification_check'; value: string }
  ) => {
    updateActiveSession((s) => {
      const nextWork = updater(s.work);
      const nextEvents = logEvent
        ? [
            ...s.events,
            {
              eventId: makeId('EV'),
              timestamp: new Date().toISOString(),
              stageId: s.currentStage,
              eventType: logEvent.type,
              eventValue: logEvent.value,
            } satisfies BehaviorEvent,
          ]
        : s.events;
      return {
        ...s,
        editCount: s.editCount + 1,
        work: nextWork,
        events: nextEvents,
      };
    });
  };

  const handleCompleteStage1 = () => {
    updateActiveSession((s) => {
      const now = new Date().toISOString();
      const nextVersionNum = s.versions.length + 1;
      const snapshot: ResponseVersionSnapshot = {
        version: nextVersionNum,
        snapshotId: makeId('VER'),
        stageId: 1,
        trigger: 'stage1_initial_submit',
        timestamp: now,
        selectedConditions: [...s.work.stage2SelectedConditions],
        summaryText: summarizeWorkForSnapshot(s.work, 1),
        fullState: { ...s.work },
      };

      return {
        ...s,
        stage1Completed: true,
        currentStage: 2,
        versions: [...s.versions, snapshot],
        events: [
          ...s.events,
          {
            eventId: makeId('EV'),
            timestamp: now,
            stageId: 1,
            eventType: 'save_snapshot',
            eventValue: `保存阶段一独立初始思路 (v${nextVersionNum})`,
          },
          {
            eventId: makeId('EV'),
            timestamp: now,
            stageId: 2,
            eventType: 'stage_enter',
            eventValue: '进入阶段二：问题分析与策略选择',
          },
        ],
      };
    });
  };

  const handleChangeStage = (targetStage: StageId) => {
    updateActiveSession((s) => {
      if (targetStage === s.currentStage) return s;
      const now = new Date().toISOString();
      const isBacktrack = targetStage < s.currentStage;
      return {
        ...s,
        currentStage: targetStage,
        backtrackCount: isBacktrack ? s.backtrackCount + 1 : s.backtrackCount,
        events: [
          ...s.events,
          {
            eventId: makeId('EV'),
            timestamp: now,
            stageId: targetStage,
            eventType: isBacktrack ? 'stage_backtrack' : 'stage_enter',
            eventValue: isBacktrack
              ? `从阶段 ${s.currentStage} 回溯至阶段 ${targetStage} 修改思路`
              : `从阶段 ${s.currentStage} 进入阶段 ${targetStage}`,
          },
        ],
      };
    });
  };

  const handleManualSnapshot = () => {
    updateActiveSession((s) => {
      const now = new Date().toISOString();
      const nextVersionNum = s.versions.length + 1;
      const snapshot: ResponseVersionSnapshot = {
        version: nextVersionNum,
        snapshotId: makeId('VER'),
        stageId: s.currentStage,
        trigger: 'manual_save',
        timestamp: now,
        selectedConditions: [...s.work.stage2SelectedConditions],
        summaryText: summarizeWorkForSnapshot(s.work, s.currentStage),
        fullState: { ...s.work },
      };
      return {
        ...s,
        versions: [...s.versions, snapshot],
        events: [
          ...s.events,
          {
            eventId: makeId('EV'),
            timestamp: now,
            stageId: s.currentStage,
            eventType: 'save_snapshot',
            eventValue: `手动保存阶段 ${s.currentStage} 快照 (v${nextVersionNum})`,
          },
        ],
      };
    });
  };

  const handleTickSecond = useCallback(() => {
    if (!activeSessionId) return;
    setGuestSessions((prev) =>
      prev.map((s) => {
        if (s.sessionId !== activeSessionId || s.status === 'completed') return s;
        return {
          ...s,
          phaseDurationsSec: {
            ...s.phaseDurationsSec,
            [s.currentStage]: (s.phaseDurationsSec[s.currentStage] ?? 0) + 1,
          },
        };
      })
    );
  }, [activeSessionId]);

  const handleRequestHint = async (params: {
    difficultyType: DifficultyType;
    difficultyLabel: string;
    hintLevel: HintLevel;
    studentQuestion: string;
  }) => {
    const active = guestSessions.find((s) => s.sessionId === activeSessionId);
    if (!active) return;

    setHintError('');
    setNeedsAiConfig(false);
    setIsLoadingHint(true);

    // Crucial research requirement: ALWAYS save student's pre-AI answer snapshot before calling AI!
    const preSnapshotVersion = active.versions.length + 1;
    const nowPre = new Date().toISOString();
    const preSnapshot: ResponseVersionSnapshot = {
      version: preSnapshotVersion,
      snapshotId: makeId('VER'),
      stageId: active.currentStage,
      trigger: 'pre_ai_request',
      timestamp: nowPre,
      selectedConditions: [...active.work.stage2SelectedConditions],
      summaryText: summarizeWorkForSnapshot(active.work, active.currentStage),
      fullState: { ...active.work },
    };

    updateActiveSession((s) => ({
      ...s,
      versions: [...s.versions, preSnapshot],
      events: [
        ...s.events,
        {
          eventId: makeId('EV'),
          timestamp: nowPre,
          stageId: s.currentStage,
          eventType: 'request_ai_hint',
          eventValue: `申请 Level ${params.hintLevel} 提示（已自动保存求助前快照 v${preSnapshotVersion}）`,
        },
      ],
    }));

    const workContext = [
      `阶段一理解：${active.work.stage1Understanding}`,
      `阶段一初始思路：${active.work.stage1InitialPlan}`,
      `阶段二策略说明：${active.work.stage2StrategyRationale}`,
      `阶段三推导过程：${active.work.stage3ReasoningProcess}`,
      `阶段四验证反思：${active.work.stage4ReflectionNotes}`,
    ]
      .filter((line) => !line.endsWith('：'))
      .join('\n');

    const taskSpec = tasks.find((t) => t.id === active.taskId) ?? tasks[0];

    try {
      const result = await requestControlledHint(
        {
          task: taskSpec,
          stageId: active.currentStage,
          hintLevel: params.hintLevel,
          difficultyType: params.difficultyType,
          difficultyLabel: params.difficultyLabel,
          studentQuestion: params.studentQuestion,
          currentWorkSummary: workContext,
          selectedConditions: active.work.stage2SelectedConditions,
        },
        aiConfig
      );

      if (!result.ok || !result.hintText) {
        setHintError(
          result.errorMessage || 'AI 辅导老师暂时无法返回提示，你的当前作答快照已安全保存。'
        );
        if (result.needsConfig) {
          setNeedsAiConfig(true);
        }
        return;
      }

      const interaction: AiInteractionRecord = {
        interactionId: makeId('INT'),
        timestamp: result.timestamp || new Date().toISOString(),
        stageId: active.currentStage,
        hintLevel: params.hintLevel,
        difficultyType: params.difficultyType,
        difficultyLabel: params.difficultyLabel,
        studentQuestion: params.studentQuestion,
        preSnapshotVersion,
        aiRawResponse: result.hintText,
        supportCategory: result.supportCategory ?? '策略启发',
        modelVersion: result.modelVersion ?? DEFAULT_MODEL_VERSION,
        promptVersion: result.promptVersion ?? PROMPT_VERSION,
      };

      updateActiveSession((s) => ({
        ...s,
        interactions: [...s.interactions, interaction],
        events: [
          ...s.events,
          {
            eventId: makeId('EV'),
            timestamp: interaction.timestamp,
            stageId: s.currentStage,
            eventType: 'receive_ai_hint',
            eventValue: `收到 Level ${params.hintLevel} 提示（${interaction.supportCategory}）`,
          },
        ],
      }));
    } catch {
      setHintError(
        'AI 辅导老师暂时没有回应（网络连接可能出现了短暂波动）。你的作答快照已安全保存，请稍后再试一次。'
      );
    } finally {
      setIsLoadingHint(false);
    }
  };

  const handleRecordJudgement = (
    interactionId: string,
    judgement: {
      action: StudentResponseAction;
      actionLabel: string;
      verificationType: VerificationType;
      reason: string;
    }
  ) => {
    updateActiveSession((s) => {
      const now = new Date().toISOString();
      return {
        ...s,
        interactions: s.interactions.map((inter) =>
          inter.interactionId === interactionId
            ? {
                ...inter,
                studentJudgement: {
                  ...judgement,
                  recordedAt: now,
                },
              }
            : inter
        ),
        events: [
          ...s.events,
          {
            eventId: makeId('EV'),
            timestamp: now,
            stageId: s.currentStage,
            eventType: 'record_ai_judgement',
            eventValue: `对提示做出判断：${judgement.actionLabel}（${judgement.verificationType}）`,
          },
        ],
      };
    });
  };

  const handleSubmitFinal = (questionnaireInput: Omit<PostTaskQuestionnaire, 'submittedAt'>) => {
    updateActiveSession((s) => {
      const now = new Date().toISOString();
      const nextVersionNum = s.versions.length + 1;
      const finalSnapshot: ResponseVersionSnapshot = {
        version: nextVersionNum,
        snapshotId: makeId('VER'),
        stageId: 5,
        trigger: 'final_submission',
        timestamp: now,
        selectedConditions: [...s.work.stage2SelectedConditions],
        summaryText: summarizeWorkForSnapshot(s.work, 5),
        fullState: { ...s.work },
      };

      return {
        ...s,
        status: 'completed',
        completedAt: now,
        versions: [...s.versions, finalSnapshot],
        questionnaire: {
          ...questionnaireInput,
          submittedAt: now,
        },
        events: [
          ...s.events,
          {
            eventId: makeId('EV'),
            timestamp: now,
            stageId: 5,
            eventType: 'submit_final',
            eventValue: `关闭AI并提交最终解答 (v${nextVersionNum})`,
          },
          {
            eventId: makeId('EV'),
            timestamp: now,
            stageId: 5,
            eventType: 'submit_questionnaire',
            eventValue: '提交题后5级量表问卷',
          },
        ],
      };
    });
  };

  // Teacher Auth & Privileged Operations
  const handleTeacherAuthenticated = (
    token: string,
    name: string,
    isOfflineAuth: boolean
  ) => {
    setTeacherToken(token);
    setTeacherName(name);
    setIsOfflineTeacherMode(isOfflineAuth);
    setActiveTab('teacher_questionnaires');
    void fetchTeacherSessions(token, isOfflineAuth);
  };

  const handleTeacherLogout = () => {
    setTeacherToken(null);
    setTeacherSessions([]);
    setFocusedLogSessionId(null);
    setActiveTab('onboarding');
  };

  const handleSaveRubricRating = async (sessionId: string, rating: RubricRating) => {
    if (!teacherToken) return;
    setTeacherSessions((prev) =>
      prev.map((s) => (s.sessionId === sessionId ? { ...s, rubricRating: rating } : s))
    );
    if (isOfflineTeacherMode || isOfflineRuntime()) {
      const updated = saveOfflineRubricRating(sessionId, rating);
      setTeacherSessions(updated);
      return;
    }
    try {
      const res = await fetch(`/api/teacher/sessions/${encodeURIComponent(sessionId)}/rating`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify(rating),
      });
      if (res.status === 401) {
        handleTeacherLogout();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (data?.session) {
          setTeacherSessions((prev) =>
            prev.map((s) => (s.sessionId === sessionId ? data.session : s))
          );
        }
      }
    } catch {
      // Keep optimistic state
    }
  };

  const handleImportSessions = async (imported: ExperimentSession[]): Promise<number> => {
    const mergedLocal = mergeSessionsById(teacherSessions, imported);
    setTeacherSessions(mergedLocal);
    saveOfflineTeacherSessions(mergedLocal);

    if (isOfflineTeacherMode || isOfflineRuntime() || !teacherToken) {
      return imported.length;
    }

    try {
      const res = await fetch('/api/teacher/sessions/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({ sessions: imported }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.sessions)) {
          setTeacherSessions(data.sessions as ExperimentSession[]);
        }
        return data?.importedCount ?? imported.length;
      }
    } catch {
      // Local merge already applied
    }
    return imported.length;
  };

  const handleSaveTasksConfig = async (updatedTasks: MathTask[]): Promise<boolean> => {
    if (!teacherToken) return false;
    saveOfflineTasks(updatedTasks);
    if (isOfflineTeacherMode || isOfflineRuntime()) {
      setTasks(updatedTasks);
      return true;
    }
    try {
      const res = await fetch('/api/teacher/tasks', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherToken}`,
        },
        body: JSON.stringify({ tasks: updatedTasks }),
      });
      if (res.status === 401) {
        handleTeacherLogout();
        return false;
      }
      if (!res.ok) return false;
      const data = await res.json();
      if (Array.isArray(data?.tasks)) {
        setTasks(data.tasks as MathTask[]);
        saveOfflineTasks(data.tasks as MathTask[]);
      } else {
        setTasks(updatedTasks);
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleResetTasksConfig = async (): Promise<boolean> => {
    if (!teacherToken) return false;
    saveOfflineTasks(MATH_TASKS);
    if (isOfflineTeacherMode || isOfflineRuntime()) {
      setTasks(MATH_TASKS);
      return true;
    }
    try {
      const res = await fetch('/api/teacher/tasks/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${teacherToken}` },
      });
      if (res.status === 401) {
        handleTeacherLogout();
        return false;
      }
      if (!res.ok) return false;
      const data = await res.json();
      if (Array.isArray(data?.tasks)) {
        setTasks(data.tasks as MathTask[]);
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleNavigate = (tab: ActiveTab) => {
    const isTeacherRoute =
      tab === 'teacher_questionnaires' ||
      tab === 'teacher_logs' ||
      tab === 'teacher_tasks' ||
      tab === 'teacher_distribute';
    if (isTeacherRoute && !teacherToken) {
      setActiveTab('teacher_login');
      return;
    }
    if ((tab === 'teacher_questionnaires' || tab === 'teacher_logs') && teacherToken) {
      void fetchTeacherSessions(teacherToken);
    }
    setActiveTab(tab);
  };

  const isTeacherAuthenticated = Boolean(teacherToken);
  const hideTeacherEntry = Boolean(initialPreset?.hideTeacherEntry && !forceShowTeacherParam);
  const activeSession = guestSessions.find((s) => s.sessionId === activeSessionId) ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      <TopBar
        activeTab={activeTab}
        onNavigate={handleNavigate}
        hasActiveSession={Boolean(activeSession)}
        isTeacherAuthenticated={isTeacherAuthenticated}
        hideTeacherEntry={hideTeacherEntry}
        onPrimaryAction={() => {
          if (isTeacherAuthenticated) {
            handleTeacherLogout();
          } else {
            setActiveTab('onboarding');
          }
        }}
      />

      <div className="flex-1">
        {activeTab === 'onboarding' && (
          <OnboardingView
            tasks={tasks}
            initialProfile={lastProfile}
            preset={initialPreset}
            savedSessions={guestSessions}
            isTeacherAuthenticated={isTeacherAuthenticated}
            onStartSession={handleStartSession}
            onResumeSession={(sessionId) => {
              setActiveSessionId(sessionId);
              setActiveTab('workspace');
            }}
            onExportSessionExcel={(s) => exportSessionsToExcel([s], tasks)}
            onOpenTeacherPortal={() =>
              handleNavigate(isTeacherAuthenticated ? 'teacher_questionnaires' : 'teacher_login')
            }
          />
        )}

        {activeTab === 'workspace' &&
          (activeSession ? (
            <StudentWorkspace
              session={activeSession}
              tasks={tasks}
              aiConfig={aiConfig}
              needsAiConfig={needsAiConfig}
              isTeacherAuthenticated={isTeacherAuthenticated}
              isLoadingHint={isLoadingHint}
              hintError={hintError}
              onUpdateAiConfig={handleUpdateAiConfig}
              onUpdateWork={handleUpdateWork}
              onCompleteStage1={handleCompleteStage1}
              onChangeStage={handleChangeStage}
              onManualSnapshot={handleManualSnapshot}
              onTickSecond={handleTickSecond}
              onRequestHint={handleRequestHint}
              onRecordJudgement={handleRecordJudgement}
              onSubmitFinal={handleSubmitFinal}
              onSwitchTaskOrNew={() => setActiveTab('onboarding')}
              onOpenTeacherPortal={() => handleNavigate('teacher_logs')}
            />
          ) : (
            <main className="max-w-2xl mx-auto px-6 py-16 text-center space-y-4">
              <h1 className="text-xl font-bold text-slate-900">尚未启动实验会话</h1>
              <p className="text-sm text-slate-600">
                请先以游客身份完成匿名被试编号登记、实验分组分配并选择题目，再进入五阶段实验工作台。
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('onboarding')}
                className="px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                前往被试登记与选题
              </button>
            </main>
          ))}

        {activeTab === 'protocol' && <ProtocolGuideView tasks={tasks} />}

        {activeTab === 'teacher_login' && (
          <TeacherAuthView
            onAuthenticated={handleTeacherAuthenticated}
            onBackToStudent={() => setActiveTab('onboarding')}
          />
        )}

        {activeTab === 'teacher_questionnaires' && isTeacherAuthenticated && (
          <TeacherQuestionnaireView
            sessions={teacherSessions}
            tasks={tasks}
            teacherName={teacherName}
            onInspectStudentLog={(sessionId) => {
              setFocusedLogSessionId(sessionId);
              setActiveTab('teacher_logs');
            }}
            onImportSessions={handleImportSessions}
            onOpenManuals={() => setManualModalOpen(true)}
          />
        )}

        {activeTab === 'teacher_logs' && isTeacherAuthenticated && (
          <ResearcherConsole
            sessions={teacherSessions}
            tasks={tasks}
            initialSelectedSessionId={focusedLogSessionId}
            onSaveRubricRating={handleSaveRubricRating}
            onImportSessions={handleImportSessions}
            onOpenManuals={() => setManualModalOpen(true)}
          />
        )}

        {activeTab === 'teacher_tasks' && isTeacherAuthenticated && (
          <TeacherTaskConfigView
            tasks={tasks}
            onSaveTasks={handleSaveTasksConfig}
            onResetTasks={handleResetTasksConfig}
          />
        )}

        {activeTab === 'teacher_distribute' && isTeacherAuthenticated && (
          <TeacherDistributeView
            tasks={tasks}
            sessions={teacherSessions}
            aiConfig={aiConfig}
            teacherToken={teacherToken}
            onSaveAiConfig={handleUpdateAiConfig}
            onImportSessions={handleImportSessions}
            onGoToLogs={() => setActiveTab('teacher_logs')}
          />
        )}
      </div>

      <ManualModal open={manualModalOpen} onClose={() => setManualModalOpen(false)} />

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>AI-MathLab · 结构不良与开放性数学问题实证研究平台</span>
          <span>支持单文件离线 HTML 问卷分发 · 直连 AI 接口 · 多工作表 Excel (.xlsx) 过程日志导出</span>
        </div>
      </footer>
    </div>
  );
}
