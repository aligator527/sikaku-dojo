import { describe, expect, it } from 'vitest';

import { emptyProgress, recordAttempt, type Outcome, type ProgressState } from '../progress';
import { focusTopics, PRIOR, questionScore, readiness, weakQueue } from '../readiness';

const T = '2026-11-01T10:00:00.000Z';
const answer = (s: ProgressState, id: string, ...outcomes: Outcome[]) =>
  outcomes.reduce((acc, o) => recordAttempt(acc, id, o, T), s);

// 20 questions in topic a, 10 in b, 10 in c.
const questions = [
  ...Array.from({ length: 20 }, (_, i) => ({ id: `a${i}`, topics: ['a'] })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `b${i}`, topics: ['b'] })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, topics: ['c'] })),
];

describe('questionScore', () => {
  it('scores the latest result', () => {
    let s = answer(emptyProgress(), 'q', 'correct', 'correct');
    expect(questionScore(s.attempts.q!)).toBe(1);
    s = answer(emptyProgress(), 'q', 'incorrect', 'correct');
    expect(questionScore(s.attempts.q!)).toBe(0.8);
    s = answer(emptyProgress(), 'q', 'correct', 'partial');
    expect(questionScore(s.attempts.q!)).toBe(0.4);
    s = answer(emptyProgress(), 'q', 'correct', 'incorrect');
    expect(questionScore(s.attempts.q!)).toBe(0);
  });
});

describe('readiness', () => {
  it('has no estimate before anything is answered', () => {
    const r = readiness(emptyProgress(), questions, 0.6);
    expect(r.estimate).toBeNull();
    expect(r.status).toBe('insufficient');
    expect(r.topics.find((t) => t.topic === 'a')!.estimate).toBeCloseTo(PRIOR);
    expect(r.topics.find((t) => t.topic === 'a')!.weight).toBeCloseTo(0.5);
  });

  it('pulls a topic tried once towards the prior', () => {
    const s = answer(emptyProgress(), 'a0', 'correct', 'correct');
    const a = readiness(s, questions, 0.6).topics.find((t) => t.topic === 'a')!;
    expect(a.estimate).toBeCloseTo((1 + PRIOR * 2) / 3);
  });

  it('calls a well-practised exam safe and a weak one at risk', () => {
    let good = emptyProgress();
    for (const q of questions) good = answer(good, q.id, 'correct', 'correct');
    expect(readiness(good, questions, 0.6).status).toBe('safe');

    let weak = emptyProgress();
    for (const q of questions) weak = answer(weak, q.id, 'incorrect');
    expect(readiness(weak, questions, 0.6).status).toBe('risk');
  });

  it('needs answers across enough topics', () => {
    let s = emptyProgress();
    for (let i = 0; i < 20; i++) s = answer(s, `a${i}`, 'correct', 'correct');
    expect(readiness(s, questions, 0.6).status).toBe('insufficient');
  });
});

describe('focus and weak queue', () => {
  let s = emptyProgress();
  for (let i = 0; i < 20; i++) s = answer(s, `a${i}`, 'correct', 'correct');
  for (let i = 0; i < 10; i++) s = answer(s, `b${i}`, i < 2 ? 'incorrect' : 'correct');
  const r = readiness(s, questions, 0.6);

  it('focuses on topics with the most to gain and something left to master', () => {
    expect(focusTopics(r, s, questions, 2)).toEqual(['c', 'b']);
  });

  it('orders misses before unanswered and never includes mastered questions', () => {
    const queue = weakQueue(s, questions, ['b', 'c'], '2026-11-01', 1).map((q) => q.id);
    expect(queue.slice(0, 2).sort()).toEqual(['b0', 'b1']);
    expect(queue).not.toContain('a0');
    expect(queue.filter((id) => id.startsWith('c'))).toHaveLength(10);
    // b2…b9 were right once (not yet 定着), so they come last.
    expect(queue.slice(-8).every((id) => id.startsWith('b'))).toBe(true);
  });
});
