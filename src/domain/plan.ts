/**
 * 学習計画: a daily target for one exam from its 受験予定日, the questions still unanswered,
 * today's reviews and the weak topics.
 *
 * Until the last week, unanswered questions are spread evenly over the days left; the last
 * week is kept for mocks, reviews and weak topics. Pace compares the questions practised in
 * the last seven days with the daily target.
 */
import { daysBetween, dueReviews, toDateKey, type ProgressState } from './progress';

/** The last days before the exam are for mocks and review, not new questions. */
export const FINAL_DAYS = 7;
/** Beyond this, a daily target stops being realistic; the plan then puts weak topics first. */
export const MAX_NEW_PER_DAY = 60;
export const WEAK_PER_DAY = 10;

export type Phase = 'none' | 'build' | 'final' | 'over';
export type Pace = 'unknown' | 'ahead' | 'on-track' | 'behind';

export interface StudyPlan {
  daysLeft: number | null;
  phase: Phase;
  /** Unanswered questions to start today (0 in the final week). */
  newToday: number;
  /** Reviews due today or earlier. */
  reviewsToday: number;
  /** Suggested 弱点ドリル size today (0 when there is nothing to target yet). */
  weakToday: number;
  /** Questions of this exam answered today. */
  answeredToday: number;
  /** Average questions practised per day over the last seven days. */
  recentPerDay: number;
  pace: Pace;
  /** True when even MAX_NEW_PER_DAY would not cover every question in time. */
  overloaded: boolean;
  unanswered: number;
}

const localDay = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : toDateKey(d);
};

export function studyPlan(
  state: ProgressState,
  questionIds: readonly string[],
  examDate: string | undefined,
  today: string,
  hasWeakTopics: boolean,
): StudyPlan {
  const daysLeft = examDate ? daysBetween(today, examDate) : null;
  const unanswered = questionIds.filter((id) => !state.attempts[id]).length;
  const reviewsToday = dueReviews(state, questionIds, today).length;
  const weekAgo = toDateKey(new Date(new Date(`${today}T12:00:00`).getTime() - 6 * 86_400_000));
  let answeredToday = 0;
  let recent = 0;
  for (const id of questionIds) {
    const at = state.attempts[id]?.lastAt;
    if (!at) continue;
    const day = localDay(at);
    if (day === today) answeredToday += 1;
    if (day >= weekAgo && day <= today) recent += 1;
  }
  const recentPerDay = Math.round((recent / 7) * 10) / 10;
  const weakToday = hasWeakTopics ? WEAK_PER_DAY : 0;

  let phase: Phase = 'none';
  let newToday = 0;
  let overloaded = false;
  if (daysLeft !== null) {
    if (daysLeft < 0) phase = 'over';
    else if (daysLeft <= FINAL_DAYS) phase = 'final';
    else {
      phase = 'build';
      const needed = Math.ceil(unanswered / (daysLeft - FINAL_DAYS));
      overloaded = needed > MAX_NEW_PER_DAY;
      newToday = Math.min(needed, MAX_NEW_PER_DAY);
    }
  }

  let pace: Pace = 'unknown';
  if (phase === 'build') {
    const target = newToday + reviewsToday / 2;
    if (target === 0) pace = 'ahead';
    else if (recentPerDay >= target * 1.3) pace = 'ahead';
    else if (recentPerDay >= target * 0.8) pace = 'on-track';
    else pace = 'behind';
  }

  return {
    daysLeft,
    phase,
    newToday,
    reviewsToday,
    weakToday,
    answeredToday,
    recentPerDay,
    pace,
    overloaded,
    unanswered,
  };
}
