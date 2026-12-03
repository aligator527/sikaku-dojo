import { describe, expect, it } from 'vitest';

import { studyPlan } from '../plan';
import { emptyProgress, recordAttempt } from '../progress';

const ids = Array.from({ length: 100 }, (_, i) => `x/q${i}`);
const TODAY = '2026-12-03';

describe('studyPlan', () => {
  it('has no daily target without an exam date', () => {
    const p = studyPlan(emptyProgress(), ids, undefined, TODAY, false);
    expect(p).toMatchObject({ daysLeft: null, phase: 'none', newToday: 0, pace: 'unknown', unanswered: 100 });
  });

  it('spreads unanswered questions over the days before the final week', () => {
    // 27 days left → 20 days of new questions → 5 a day.
    const p = studyPlan(emptyProgress(), ids, '2026-12-30', TODAY, true);
    expect(p).toMatchObject({ daysLeft: 27, phase: 'build', newToday: 5, weakToday: 10, overloaded: false });
    expect(p.pace).toBe('behind');
  });

  it('keeps the final week for review and mocks', () => {
    const p = studyPlan(emptyProgress(), ids, '2026-12-08', TODAY, false);
    expect(p).toMatchObject({ phase: 'final', newToday: 0, weakToday: 0 });
    expect(studyPlan(emptyProgress(), ids, '2026-12-01', TODAY, false).phase).toBe('over');
  });

  it('caps an unrealistic target and says so', () => {
    const many = Array.from({ length: 2000 }, (_, i) => `x/q${i}`);
    const p = studyPlan(emptyProgress(), many, '2026-12-20', TODAY, false);
    expect(p.newToday).toBe(60);
    expect(p.overloaded).toBe(true);
  });

  it('counts today and the last week, and judges the pace', () => {
    let s = emptyProgress();
    for (let i = 0; i < 40; i++) s = recordAttempt(s, `x/q${i}`, 'correct', `${TODAY}T03:00:00.000Z`, TODAY);
    const p = studyPlan(s, ids, '2026-12-30', TODAY, false);
    expect(p.answeredToday).toBe(40);
    expect(p.recentPerDay).toBeCloseTo(5.7, 1);
    // 60 unanswered over 20 days → 3 a day; 5.7 a day is ahead.
    expect(p.newToday).toBe(3);
    expect(p.pace).toBe('ahead');
  });
});
