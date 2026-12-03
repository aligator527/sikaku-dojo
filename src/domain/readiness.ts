/**
 * 合格可能性の目安: how ready the learner looks for an exam, and which topics to work on.
 *
 * Each answered question counts by its latest result (定着 1, 正解 0.8, 部分正解 0.4, 不正解 0).
 * A topic's estimate is that average pulled towards a pessimistic prior, so a topic tried once
 * or never does not look strong. The exam estimate weights topics by how many questions the bank
 * has for them, which follows the 出題範囲. It is a study guide, not a prediction of the score.
 */
import { isMastered, type AttemptRecord, type ProgressState } from './progress';
import { createRng, shuffle } from './sampling';

/** What an unknown topic is assumed to be worth, and how many answers it takes to outweigh that. */
export const PRIOR = 0.3;
export const PRIOR_WEIGHT = 2;
/** Below this many answered questions, or this share of topics tried, the estimate is too thin. */
export const MIN_ANSWERED = 15;
export const MIN_TOPIC_COVERAGE = 0.5;

export type ReadinessStatus = 'insufficient' | 'safe' | 'borderline' | 'risk';

export interface TopicReadiness {
  topic: string;
  total: number;
  answered: number;
  /** 0 … 1. */
  estimate: number;
  /** Share of the exam this topic stands for (by question count). */
  weight: number;
  /** weight × (1 − estimate): where practice gains the most. */
  priority: number;
}

export interface Readiness {
  /** 0 … 1, null when nothing has been answered. */
  estimate: number | null;
  passRate: number;
  status: ReadinessStatus;
  answered: number;
  total: number;
  topics: TopicReadiness[];
}

export function questionScore(record: AttemptRecord): number {
  if (record.last === 'correct') return isMastered(record) ? 1 : 0.8;
  return record.last === 'partial' ? 0.4 : 0;
}

export function readiness(
  state: ProgressState,
  questions: readonly { id: string; topics: string[] }[],
  passRate: number,
): Readiness {
  const byTopic = new Map<string, { total: number; answered: number; sum: number }>();
  let answered = 0;
  for (const q of questions) {
    const record = state.attempts[q.id];
    if (record) answered += 1;
    for (const t of q.topics) {
      const row = byTopic.get(t) ?? { total: 0, answered: 0, sum: 0 };
      row.total += 1;
      if (record) {
        row.answered += 1;
        row.sum += questionScore(record);
      }
      byTopic.set(t, row);
    }
  }

  const memberships = [...byTopic.values()].reduce((n, r) => n + r.total, 0);
  const topics: TopicReadiness[] = [...byTopic].map(([topic, r]) => {
    const estimate = (r.sum + PRIOR * PRIOR_WEIGHT) / (r.answered + PRIOR_WEIGHT);
    const weight = memberships > 0 ? r.total / memberships : 0;
    return {
      topic,
      total: r.total,
      answered: r.answered,
      estimate,
      weight,
      priority: weight * (1 - estimate),
    };
  });

  const estimate = answered > 0 ? topics.reduce((n, t) => n + t.weight * t.estimate, 0) : null;
  const tried = topics.filter((t) => t.answered > 0).length;
  let status: ReadinessStatus;
  if (estimate === null || answered < MIN_ANSWERED || tried < topics.length * MIN_TOPIC_COVERAGE)
    status = 'insufficient';
  else if (estimate >= passRate + 0.08) status = 'safe';
  else if (estimate >= passRate - 0.05) status = 'borderline';
  else status = 'risk';

  return { estimate, passRate, status, answered, total: questions.length, topics };
}

/** The topics to work on first: highest priority among those with something left to master. */
export function focusTopics(
  ready: Readiness,
  state: ProgressState,
  questions: readonly { id: string; topics: string[] }[],
  limit = 3,
): string[] {
  const open = new Set(questions.filter((q) => !isMastered(state.attempts[q.id])).flatMap((q) => q.topics));
  return [...ready.topics]
    .filter((t) => open.has(t.topic))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, limit)
    .map((t) => t.topic);
}

/**
 * 弱点ドリル: questions from the focus topics that are not yet mastered — due reviews first,
 * then misses, partial answers, unanswered ones and answers right only once.
 */
export function weakQueue<T extends { id: string; topics: string[] }>(
  state: ProgressState,
  questions: readonly T[],
  focus: readonly string[],
  today: string,
  seed = Date.now(),
): T[] {
  const rank = (q: T): number => {
    const r = state.attempts[q.id];
    if (r?.review && r.review.due <= today) return 0;
    if (!r) return 3;
    if (r.last === 'incorrect') return 1;
    if (r.last === 'partial') return 2;
    return 4;
  };
  const topicRank = (q: T) => Math.min(...q.topics.map((t) => focus.indexOf(t)).filter((i) => i >= 0));
  const pool = questions.filter(
    (q) => q.topics.some((t) => focus.includes(t)) && !isMastered(state.attempts[q.id]),
  );
  // Shuffle first so equal ranks come in a random order; the sort is stable.
  return shuffle(pool, createRng(seed)).sort((a, b) => rank(a) - rank(b) || topicRank(a) - topicRank(b));
}
