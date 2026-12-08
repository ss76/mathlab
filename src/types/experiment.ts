export type ExperimentGroup = 'ai_assisted' | 'control_no_ai';

export type MathLevel = '基础' | '中等' | '良好' | '优秀';

export type StageId = 1 | 2 | 3 | 4 | 5;

export type HintLevel = 1 | 2 | 3 | 4;

export type DifficultyType =
  | 'understand_conditions'
  | 'analyze_relations'
  | 'choose_condition'
  | 'stuck_derivation'
  | 'verify_conclusion';

export type AiSupportCategory =
  | '问题理解'
  | '策略启发'
  | '知识提醒'
  | '数学推理'
  | '错误诊断'
  | '结果验证';

export type StudentResponseAction =
  | 'understood'
  | 'adopt_direct'
  | 'adopt_modified'
  | 'reject_reasoned'
  | 'uncertain';

export type VerificationType =
  | '数学验证'
  | '条件验证'
  | '逻辑验证'
  | '反例验证'
  | '暂未验证';

export type InteractionPattern = '依赖型' | '合作型' | '审查型' | '低互动型';

export interface StudentProfile {
  studentId: string;
  grade: string;
  mathLevel: MathLevel;
  groupId: ExperimentGroup;
  preTestScore: number | null;
  consentAccepted: boolean;
  consentTimestamp: string;
}

export interface TaskConditionOption {
  id: string;
  label: string;
  latex: string;
}

export interface RubricAnchors {
  understanding: { score0: string; score2: string; score4: string };
  strategy: { score0: string; score2: string; score4: string };
  reasoning: { score0: string; score2: string; score4: string };
  verification: { score0: string; score2: string; score4: string };
  expression: { score0: string; score2: string; score4: string };
}

export interface MathTask {
  id: string;
  code: string;
  title: string;
  shortTitle: string;
  domain: string;
  problemFeature: string;
  coreActivity: string;
  aiSupportFocus: string;
  taskVersion: string;
  stemLatex: string;
  conditionPrompt: string;
  selectionMode: 'single' | 'pair' | 'construct';
  conditions: TaskConditionOption[];
  aiAllowed: string[];
  aiProhibited: string[];
  verificationChecklist: string[];
  rubricAnchors: RubricAnchors;
}

export interface StageWorkState {
  stage1Understanding: string;
  stage1KnownConditions: string;
  stage1Goal: string;
  stage1InitialPlan: string;
  stage2SelectedConditions: string[];
  stage2StrategyRationale: string;
  stage3ReasoningProcess: string;
  stage4VerificationChecks: string[];
  stage4ReflectionNotes: string;
  stage5FinalAnswer: string;
  stage5RevisionSummary: string;
  stage5DidModifyThinking: 'yes' | 'partial' | 'no' | '';
}

export interface ResponseVersionSnapshot {
  version: number;
  snapshotId: string;
  stageId: StageId;
  trigger:
    | 'stage1_initial_submit'
    | 'pre_ai_request'
    | 'manual_save'
    | 'stage_transition'
    | 'final_submission';
  timestamp: string;
  selectedConditions: string[];
  summaryText: string;
  fullState: StageWorkState;
}

export interface AiInteractionRecord {
  interactionId: string;
  timestamp: string;
  stageId: StageId;
  hintLevel: HintLevel;
  difficultyType: DifficultyType;
  difficultyLabel: string;
  studentQuestion: string;
  preSnapshotVersion: number;
  aiRawResponse: string;
  supportCategory: AiSupportCategory;
  modelVersion: string;
  promptVersion: string;
  studentJudgement?: {
    action: StudentResponseAction;
    actionLabel: string;
    verificationType: VerificationType;
    reason: string;
    recordedAt: string;
  };
}

export type BehaviorEventType =
  | 'enter_task'
  | 'stage_enter'
  | 'stage_backtrack'
  | 'save_snapshot'
  | 'select_condition'
  | 'request_ai_hint'
  | 'receive_ai_hint'
  | 'record_ai_judgement'
  | 'toggle_verification_check'
  | 'submit_final'
  | 'submit_questionnaire'
  | 'save_rubric_rating';

export interface BehaviorEvent {
  eventId: string;
  timestamp: string;
  stageId: StageId;
  eventType: BehaviorEventType;
  eventValue: string;
}

export interface PostTaskQuestionnaire {
  aiHelpfulness: number; // 1-5 (or 0 if control group N/A)
  canJudgeAi: number; // 1-5
  changedStrategy: number; // 1-5
  independentConfidence: number; // 1-5
  openComment: string;
  submittedAt: string;
}

export interface RubricRating {
  raterId: string;
  blindModeUsed: boolean;
  ratedAt: string;
  dimensions: {
    understanding: number; // 0-4
    strategy: number; // 0-4
    reasoning: number; // 0-4
    verification: number; // 0-4
    expression: number; // 0-4
  };
  totalScore: number; // 0-20
  notes: string;
}

export interface ExperimentSession {
  sessionId: string;
  student: StudentProfile;
  taskId: string;
  taskVersion: string;
  status: 'in_progress' | 'completed';
  currentStage: StageId;
  stage1Completed: boolean;
  startedAt: string;
  completedAt?: string;
  phaseDurationsSec: Record<StageId, number>;
  backtrackCount: number;
  editCount: number;
  work: StageWorkState;
  versions: ResponseVersionSnapshot[];
  interactions: AiInteractionRecord[];
  events: BehaviorEvent[];
  questionnaire?: PostTaskQuestionnaire;
  rubricRating?: RubricRating;
}

export type AiProviderType = 'server_proxy' | 'gemini_direct' | 'openai_compatible';

export interface AiApiConfig {
  provider: AiProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface OfflineSurveyPreset {
  presetId?: string;
  surveyTitle?: string;
  surveyDescription?: string;
  allowedTaskIds?: string[];
  forcedGroupId?: ExperimentGroup | 'student_choice';
  hideTeacherEntry?: boolean;
  tasks?: MathTask[];
  aiConfig?: AiApiConfig;
  exportedAt?: string;
}

declare global {
  interface Window {
    __AIMATHLAB_PRESET__?: OfflineSurveyPreset;
    __PRISTINE_DOCUMENT_HTML__?: string;
  }
}
