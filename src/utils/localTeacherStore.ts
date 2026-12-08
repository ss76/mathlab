import { SEED_SESSIONS } from '../data/seedSessions';
import { MATH_TASKS } from '../data/tasks';
import { ExperimentSession, MathTask, RubricRating } from '../types/experiment';

const OFFLINE_AUTH_KEY = 'ai_mathlab_offline_teacher_auth_v1';
const OFFLINE_SESSIONS_KEY = 'ai_mathlab_offline_teacher_sessions_v1';
const OFFLINE_TASKS_KEY = 'ai_mathlab_offline_tasks_v1';
const GUEST_STORAGE_KEY = 'ai_mathlab_guest_sessions_v1';

interface OfflineAuthRecord {
  salt: string;
  hash: string;
  teacherName: string;
}

// Deterministic lightweight hash fallback so passcode verification works even on restricted file:// origins
function simpleSaltHash(passcode: string, salt: string): string {
  const input = `${salt}::${passcode}::AI-MathLab`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function getOfflineTeacherAuthStatus(): {
  mode: 'claimed' | 'unclaimed';
  teacherName: string | null;
} {
  try {
    const raw = window.localStorage.getItem(OFFLINE_AUTH_KEY);
    if (!raw) return { mode: 'unclaimed', teacherName: null };
    const parsed = JSON.parse(raw) as OfflineAuthRecord;
    if (parsed && parsed.hash && parsed.salt) {
      return { mode: 'claimed', teacherName: parsed.teacherName || '指导教师' };
    }
  } catch {
    // Ignore parse error
  }
  return { mode: 'unclaimed', teacherName: null };
}

export function claimOfflineTeacherPasscode(passcode: string, teacherName: string): string {
  const salt = Math.random().toString(36).slice(2, 12);
  const hash = simpleSaltHash(passcode, salt);
  const record: OfflineAuthRecord = {
    salt,
    hash,
    teacherName: teacherName.trim() || '指导教师',
  };
  window.localStorage.setItem(OFFLINE_AUTH_KEY, JSON.stringify(record));
  return `offline-teacher-${Date.now().toString(36)}`;
}

export function verifyOfflineTeacherPasscode(passcode: string): {
  ok: boolean;
  token?: string;
} {
  try {
    const raw = window.localStorage.getItem(OFFLINE_AUTH_KEY);
    if (!raw) return { ok: false };
    const parsed = JSON.parse(raw) as OfflineAuthRecord;
    if (simpleSaltHash(passcode, parsed.salt) === parsed.hash) {
      return { ok: true, token: `offline-teacher-${Date.now().toString(36)}` };
    }
  } catch {
    // Ignore parse error
  }
  return { ok: false };
}

export function mergeSessionsById(
  existing: ExperimentSession[],
  incoming: ExperimentSession[]
): ExperimentSession[] {
  const map = new Map<string, ExperimentSession>();
  for (const s of existing) {
    map.set(s.sessionId, s);
  }
  for (const s of incoming) {
    const prev = map.get(s.sessionId);
    if (!prev) {
      map.set(s.sessionId, s);
    } else {
      // Prefer the version with more progress/events or existing rubric rating
      const prevScore =
        (prev.status === 'completed' ? 1000 : 0) + prev.events.length + prev.versions.length;
      const nextScore =
        (s.status === 'completed' ? 1000 : 0) + s.events.length + s.versions.length;
      const chosen = nextScore >= prevScore ? s : prev;
      map.set(s.sessionId, {
        ...chosen,
        rubricRating: chosen.rubricRating ?? prev.rubricRating ?? s.rubricRating,
      });
    }
  }
  return Array.from(map.values());
}

export function loadOfflineTeacherSessions(): ExperimentSession[] {
  let stored: ExperimentSession[] = [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_SESSIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) stored = parsed;
    } else {
      stored = [...SEED_SESSIONS];
      window.localStorage.setItem(OFFLINE_SESSIONS_KEY, JSON.stringify(stored));
    }
  } catch {
    stored = [...SEED_SESSIONS];
  }

  // Also merge any guest sessions created on this same offline HTML browser
  try {
    const guestRaw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (guestRaw) {
      const guestParsed = JSON.parse(guestRaw);
      if (Array.isArray(guestParsed) && guestParsed.length > 0) {
        stored = mergeSessionsById(stored, guestParsed);
      }
    }
  } catch {
    // Ignore
  }

  return stored;
}

export function saveOfflineTeacherSessions(sessions: ExperimentSession[]): void {
  try {
    window.localStorage.setItem(OFFLINE_SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    // Ignore quota errors
  }
}

export function saveOfflineRubricRating(
  sessionId: string,
  rating: RubricRating
): ExperimentSession[] {
  const current = loadOfflineTeacherSessions();
  const next = current.map((s) => (s.sessionId === sessionId ? { ...s, rubricRating: rating } : s));
  saveOfflineTeacherSessions(next);
  return next;
}

export function loadOfflineTasks(): MathTask[] {
  if (typeof window !== 'undefined' && Array.isArray(window.__AIMATHLAB_PRESET__?.tasks)) {
    return window.__AIMATHLAB_PRESET__!.tasks!;
  }
  try {
    const raw = window.localStorage.getItem(OFFLINE_TASKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore
  }
  return MATH_TASKS;
}

export function saveOfflineTasks(tasks: MathTask[]): void {
  try {
    window.localStorage.setItem(OFFLINE_TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore
  }
}
