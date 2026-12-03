import { describe, expect, it } from 'vitest';

import {
  addDays,
  currentStreak,
  daysBetween,
  dueCards,
  dueReviews,
  longestStreak,
  upcomingReviews,
  emptyProgress,
  mergeProgress,
  parseProgress,
  recordAttempt,
  reviewCard,
  summarize,
  summarizeByTopic,
  toggleBookmark,
  weakestTopics,
} from '../progress';

const T1 = '2026-11-01T10:00:00.000Z';
const T2 = '2026-11-02T10:00:00.000Z';

describe('attempts', () => {
  it('accumulates attempts and streaks', () => {
    let s = emptyProgress();
    s = recordAttempt(s, 'q1', 'correct', T1);
    s = recordAttempt(s, 'q1', 'correct', T2);
    expect(s.attempts.q1).toMatchObject({ attempts: 2, correct: 2, streak: 2, last: 'correct' });
    s = recordAttempt(s, 'q1', 'incorrect', T2);
    expect(s.attempts.q1).toMatchObject({ attempts: 3, correct: 2, streak: 0, last: 'incorrect' });
  });

  it('summarises a set of questions', () => {
    let s = emptyProgress();
    s = recordAttempt(s, 'q1', 'correct', T1);
    s = recordAttempt(s, 'q2', 'incorrect', T1);
    const sum = summarize(s, ['q1', 'q2', 'q3']);
    expect(sum).toMatchObject({ total: 3, answered: 2, lastCorrect: 1, accuracy: 0.5 });
    expect(summarize(s, ['q9']).accuracy).toBeNull();
  });

  it('finds weak topics', () => {
    let s = emptyProgress();
    for (const id of ['a1', 'a2']) s = recordAttempt(s, id, 'incorrect', T1);
    for (const id of ['b1', 'b2']) s = recordAttempt(s, id, 'correct', T1);
    const byTopic = summarizeByTopic(s, [
      { id: 'a1', topics: ['a'] },
      { id: 'a2', topics: ['a'] },
      { id: 'b1', topics: ['b'] },
      { id: 'b2', topics: ['b'] },
    ]);
    expect(weakestTopics(byTopic)).toEqual(['a']);
  });
});

describe('bookmarks', () => {
  it('toggles', () => {
    let s = toggleBookmark(emptyProgress(), 'q1', T1);
    expect(s.bookmarks.q1).toBe(T1);
    s = toggleBookmark(s, 'q1', T2);
    expect(s.bookmarks.q1).toBeUndefined();
  });
});

describe('flashcards', () => {
  it('moves cards through Leitner boxes', () => {
    let s = reviewCard(emptyProgress(), 't', true, '2026-11-01');
    expect(s.cards.t).toMatchObject({ box: 1, due: '2026-11-02' });
    s = reviewCard(s, 't', true, '2026-11-02');
    expect(s.cards.t).toMatchObject({ box: 2, due: '2026-11-04' });
    s = reviewCard(s, 't', false, '2026-11-04');
    expect(s.cards.t).toMatchObject({ box: 1, due: '2026-11-04' });
    expect(dueCards(s, ['t', 'new'], '2026-11-04')).toEqual(['t', 'new']);
  });
});

describe('parse & merge', () => {
  it('drops malformed records instead of failing', () => {
    const s = parseProgress({
      attempts: { ok: { attempts: 1, correct: 1, lastAt: T1 }, bad: 3 },
      mocks: 'x',
    });
    expect(Object.keys(s.attempts)).toEqual(['ok']);
    expect(s.mocks).toEqual([]);
    expect(parseProgress(null)).toEqual(emptyProgress());
  });

  it('keeps the most recent record when merging', () => {
    const a = recordAttempt(emptyProgress(), 'q', 'incorrect', T1);
    const b = recordAttempt(emptyProgress(), 'q', 'correct', T2);
    expect(mergeProgress(a, b).attempts.q?.last).toBe('correct');
    expect(mergeProgress(b, a).attempts.q?.last).toBe('correct');
  });
});

describe('dates', () => {
  it('adds days across month boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(daysBetween('2026-11-26', '2027-01-01')).toBe(36);
  });
});

describe('question review schedule', () => {
  const at = (day: string) => `${day}T09:00:00.000Z`;

  it('schedules a missed question for tomorrow and widens the interval on time', () => {
    let s = recordAttempt(emptyProgress(), 'q', 'incorrect', at('2026-11-01'), '2026-11-01');
    expect(s.attempts.q!.review!.due).toBe('2026-11-02');
    const gaps: number[] = [];
    let day = '2026-11-02';
    for (let i = 0; i < 3; i++) {
      s = recordAttempt(s, 'q', 'correct', at(day), day);
      const next = s.attempts.q!.review;
      if (!next) break;
      gaps.push(daysBetween(day, next.due));
      day = next.due;
    }
    // Each on-time correct answer pushes the next review further out.
    expect(gaps.length).toBeGreaterThan(1);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]!).toBeGreaterThan(gaps[i - 1]!);
  });

  it('ignores an early correct answer and shortens the interval after another miss', () => {
    let s = recordAttempt(emptyProgress(), 'q', 'incorrect', at('2026-11-01'), '2026-11-01');
    const first = s.attempts.q!.review;
    s = recordAttempt(s, 'q', 'correct', at('2026-11-01'), '2026-11-01'); // immediate retry
    expect(s.attempts.q!.review).toEqual(first);
    s = recordAttempt(s, 'q', 'correct', at('2026-11-02'), '2026-11-02');
    const longer = daysBetween('2026-11-02', s.attempts.q!.review!.due);
    s = recordAttempt(s, 'q', 'incorrect', at('2026-11-03'), '2026-11-03');
    expect(daysBetween('2026-11-03', s.attempts.q!.review!.due)).toBeLessThanOrEqual(longer);
    expect(s.attempts.q!.review!.difficulty!).toBeGreaterThan(first!.difficulty!);
  });

  it('graduates once stable and never queues first-time correct answers', () => {
    let s = recordAttempt(emptyProgress(), 'q', 'incorrect', at('2026-11-01'), '2026-11-01');
    let day = '2026-11-01';
    for (let i = 0; i < 12 && s.attempts.q!.review; i++) {
      day = s.attempts.q!.review!.due;
      s = recordAttempt(s, 'q', 'correct', at(day), day);
    }
    expect(s.attempts.q!.review).toBeUndefined();
    s = recordAttempt(s, 'r', 'correct', at(day), day);
    expect(s.attempts.r!.review).toBeUndefined();
  });

  it('converts a review saved by the old fixed schedule', () => {
    const old = parseProgress({
      attempts: {
        q: {
          attempts: 1,
          correct: 0,
          last: 'incorrect',
          lastAt: at('2026-11-01'),
          streak: 0,
          review: { stage: 1, due: '2026-11-05' },
        },
      },
    });
    expect(old.attempts.q!.review).toEqual({ stage: 1, due: '2026-11-05' });
    const s = recordAttempt(old, 'q', 'correct', at('2026-11-05'), '2026-11-05');
    expect(s.attempts.q!.review!.stability!).toBeGreaterThan(3);
    expect(s.attempts.q!.review!.last).toBe('2026-11-05');
  });

  it('lists due and upcoming reviews', () => {
    let s = recordAttempt(emptyProgress(), 'a', 'incorrect', at('2026-11-01'), '2026-11-01');
    s = recordAttempt(s, 'b', 'incorrect', at('2026-11-03'), '2026-11-03');
    expect(dueReviews(s, ['a', 'b', 'c'], '2026-11-03')).toEqual(['a']);
    expect(upcomingReviews(s, ['a', 'b'], '2026-11-03', 3)).toEqual([1, 0, 0]);
  });
});

describe('activity and streaks', () => {
  it('counts answers and cards per day', () => {
    let s = recordAttempt(emptyProgress(), 'q1', 'correct', 'x', '2026-11-01');
    s = recordAttempt(s, 'q2', 'incorrect', 'x', '2026-11-01');
    s = reviewCard(s, 't', true, '2026-11-02');
    expect(s.activity['2026-11-01']).toEqual({ answered: 2, correct: 1, cards: 0 });
    expect(s.activity['2026-11-02']).toEqual({ answered: 0, correct: 0, cards: 1 });
  });

  it('measures the current and longest streak', () => {
    let s = emptyProgress();
    for (const d of ['2026-10-01', '2026-10-02', '2026-10-03', '2026-11-04', '2026-11-05'])
      s = recordAttempt(s, d, 'correct', 'x', d);
    expect(currentStreak(s, '2026-11-05')).toBe(2);
    expect(currentStreak(s, '2026-11-06')).toBe(2); // today not studied yet
    expect(currentStreak(s, '2026-11-07')).toBe(0);
    expect(longestStreak(s)).toBe(3);
  });

  it('merges activity without double counting and survives parsing', () => {
    const a = recordAttempt(emptyProgress(), 'q', 'correct', 'x', '2026-11-01');
    const merged = mergeProgress(a, parseProgress(JSON.parse(JSON.stringify(a))));
    expect(merged.activity['2026-11-01']!.answered).toBe(1);
    const parsed = parseProgress({
      attempts: { q: { attempts: 1, correct: 0, lastAt: 'x', review: 'bad' } },
    });
    expect(parsed.attempts.q).toBeDefined();
    expect(parsed.attempts.q!.review).toBeUndefined();
    expect(parseProgress({ activity: { d: { answered: 3, correct: 1 } } }).activity.d).toEqual({
      answered: 3,
      correct: 1,
      cards: 0,
    });
  });
});

describe('notes and mistake reasons', () => {
  it('saves, trims and removes notes', async () => {
    const { setNote } = await import('../progress');
    let s = setNote(emptyProgress(), 'q1', '分散の公式を確認', T1);
    expect(s.notes.q1).toEqual({ text: '分散の公式を確認', updatedAt: T1 });
    s = setNote(s, 'q1', '   ', T2);
    expect(s.notes.q1).toBeUndefined();
  });

  it('counts reasons and keeps the latest on merge', async () => {
    const { setReason, reasonCounts } = await import('../progress');
    let a = setReason(emptyProgress(), 'q1', 'calculation', T1);
    a = setReason(a, 'q2', 'calculation', T1);
    a = setReason(a, 'q3', 'misread', T1);
    expect(reasonCounts(a)).toMatchObject({ calculation: 2, misread: 1, knowledge: 0 });
    expect(reasonCounts(a, ['q1', 'q3'])).toMatchObject({ calculation: 1, misread: 1 });

    const b = setReason(emptyProgress(), 'q1', 'knowledge', T2);
    expect(mergeProgress(a, b).reasons.q1!.reason).toBe('knowledge');
    expect(mergeProgress(b, a).reasons.q1!.reason).toBe('knowledge');
  });

  it('drops malformed notes and reasons on import', () => {
    const s = parseProgress({
      notes: { q1: { text: 'ok', updatedAt: T1 }, q2: { text: 1 } },
      reasons: { q1: { reason: 'careless', at: T1 }, q2: { reason: 'nope', at: T1 } },
    });
    expect(Object.keys(s.notes)).toEqual(['q1']);
    expect(Object.keys(s.reasons)).toEqual(['q1']);
  });
});
