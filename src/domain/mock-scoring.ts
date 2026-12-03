/**
 * Exam-style scoring of a mock beyond the total: 科目ごとの足切り (a minimum rate per part,
 * as in 日商簿記1級 and the 中小企業診断士 1次) and how the time was spent.
 */

export interface MockPart {
  label: string;
  /** Questions of these 大問 (section ids) … */
  sections?: string[];
  /** … or of these topics belong to the part. */
  topics?: string[];
  /** Minimum share of the part's points, e.g. 0.4. */
  minRate: number;
}

export interface PartResult {
  label: string;
  score: number;
  max: number;
  minRate: number;
  passed: boolean;
}

export interface ScoredQuestion {
  id: string;
  section?: string;
  topics: string[];
  points: number;
}

const inPart = (q: ScoredQuestion, part: MockPart) =>
  (part.sections?.includes(q.section ?? '') ?? false) ||
  (part.topics?.some((t) => q.topics.includes(t)) ?? false);

/** Each part's score; a part with no question in this draw is left out. */
export function scoreParts(
  parts: readonly MockPart[],
  questions: readonly ScoredQuestion[],
  earned: Record<string, number>,
): PartResult[] {
  return parts.flatMap((part) => {
    const members = questions.filter((q) => inPart(q, part));
    if (members.length === 0) return [];
    const max = members.reduce((n, q) => n + q.points, 0);
    const score = members.reduce((n, q) => n + (earned[q.id] ?? 0), 0);
    const rounded = Math.round(score * 100) / 100;
    return [
      {
        label: part.label,
        score: rounded,
        max,
        minRate: part.minRate,
        passed: max > 0 && score / max >= part.minRate - 1e-9,
      },
    ];
  });
}

/** Passed: the total reaches the pass line and no part falls under its minimum. */
export function mockPassed(
  score: number,
  max: number,
  passingRate: number,
  parts: readonly PartResult[],
): boolean {
  return max > 0 && score / max >= passingRate - 1e-9 && parts.every((p) => p.passed);
}

export interface TimeReport {
  /** Seconds per question available on average (exam time ÷ questions). */
  budgetPerQuestion: number;
  /** Average seconds spent on the questions that were opened. */
  averageSpent: number;
  /** Questions that took more than twice the budget, longest first. */
  slow: { id: string; seconds: number }[];
  /** Questions never opened. */
  unopened: string[];
}

export function timeReport(
  questionIds: readonly string[],
  spentSec: Record<string, number>,
  durationMin: number,
): TimeReport {
  const budgetPerQuestion = questionIds.length > 0 ? (durationMin * 60) / questionIds.length : 0;
  const opened = questionIds.filter((id) => (spentSec[id] ?? 0) > 0);
  const averageSpent = opened.length
    ? Math.round(opened.reduce((n, id) => n + spentSec[id]!, 0) / opened.length)
    : 0;
  const slow = opened
    .filter((id) => spentSec[id]! > budgetPerQuestion * 2)
    .map((id) => ({ id, seconds: Math.round(spentSec[id]!) }))
    .sort((a, b) => b.seconds - a.seconds);
  return {
    budgetPerQuestion: Math.round(budgetPerQuestion),
    averageSpent,
    slow,
    unopened: questionIds.filter((id) => !((spentSec[id] ?? 0) > 0)),
  };
}
