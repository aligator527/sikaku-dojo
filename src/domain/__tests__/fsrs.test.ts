import { describe, expect, it } from 'vitest';

import { initialState, intervalFor, nextState, retrievability } from '../fsrs';

describe('fsrs', () => {
  it('has 90% recall exactly one stability after a review', () => {
    expect(retrievability(10, 10)).toBeCloseTo(0.9, 10);
    expect(intervalFor(10)).toBeCloseTo(10, 10);
    expect(retrievability(0, 3)).toBe(1);
  });

  it('starts harder and less stable after a miss than after a good answer', () => {
    const again = initialState(1);
    const good = initialState(3);
    expect(again.stability).toBeLessThan(good.stability);
    expect(again.difficulty).toBeGreaterThan(good.difficulty);
  });

  it('grows stability after a successful review and shrinks it after a lapse', () => {
    const s0 = { stability: 5, difficulty: 5 };
    expect(nextState(s0, 3, 5).stability).toBeGreaterThan(5);
    expect(nextState(s0, 2, 5).stability).toBeLessThan(nextState(s0, 3, 5).stability);
    expect(nextState(s0, 1, 5).stability).toBeLessThan(5);
  });

  it('rewards recalling something that was probably forgotten', () => {
    const s0 = { stability: 5, difficulty: 5 };
    expect(nextState(s0, 3, 15).stability).toBeGreaterThan(nextState(s0, 3, 2).stability);
  });

  it('keeps difficulty between 1 and 10', () => {
    let s = initialState(1);
    for (let i = 0; i < 20; i++) s = nextState(s, 1, 1);
    expect(s.difficulty).toBeLessThanOrEqual(10);
    for (let i = 0; i < 40; i++) s = nextState(s, 4, 1);
    expect(s.difficulty).toBeGreaterThanOrEqual(1);
  });
});
