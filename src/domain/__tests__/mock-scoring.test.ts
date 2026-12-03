import { describe, expect, it } from 'vitest';

import { mockPassed, scoreParts, timeReport } from '../mock-scoring';

const questions = [
  { id: 'a', section: 'shogyo', topics: ['t1'], points: 25 },
  { id: 'b', section: 'kaikeigaku', topics: ['t2'], points: 25 },
  { id: 'c', section: 'kogyo', topics: ['t3'], points: 25 },
  { id: 'd', section: 'genka', topics: ['t4'], points: 25 },
];
const parts = [
  { label: '商業簿記', sections: ['shogyo'], minRate: 0.4 },
  { label: '会計学', sections: ['kaikeigaku'], minRate: 0.4 },
  { label: '工業簿記', sections: ['kogyo'], minRate: 0.4 },
  { label: '原価計算', sections: ['genka'], minRate: 0.4 },
];

describe('scoreParts and mockPassed', () => {
  it('fails a high total when one part is under its minimum (足切り)', () => {
    const earned = { a: 25, b: 24, c: 23, d: 8 };
    const rows = scoreParts(parts, questions, earned);
    expect(rows.map((r) => r.passed)).toEqual([true, true, true, false]);
    expect(mockPassed(80, 100, 0.7, rows)).toBe(false);
  });

  it('passes when the total and every part are high enough', () => {
    const rows = scoreParts(parts, questions, { a: 20, b: 18, c: 17, d: 15 });
    expect(mockPassed(70, 100, 0.7, rows)).toBe(true);
  });

  it('counts exactly the minimum as passing and skips parts with no question', () => {
    const rows = scoreParts([...parts, { label: 'X', topics: ['none'], minRate: 0.5 }], questions, {
      a: 10,
      b: 10,
      c: 10,
      d: 10,
    });
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.passed)).toBe(true);
  });

  it('matches parts by topic too', () => {
    const rows = scoreParts([{ label: 'T', topics: ['t1', 't2'], minRate: 0.4 }], questions, { a: 25, b: 0 });
    expect(rows[0]).toMatchObject({ score: 25, max: 50, passed: true });
  });
});

describe('timeReport', () => {
  it('compares time spent with the budget per question', () => {
    const r = timeReport(['a', 'b', 'c', 'd'], { a: 60, b: 400, c: 90 }, 20);
    expect(r.budgetPerQuestion).toBe(300);
    expect(r.averageSpent).toBe(183);
    expect(r.slow).toEqual([]);
    expect(r.unopened).toEqual(['d']);
    expect(timeReport(['a', 'b'], { a: 60, b: 1300 }, 20).slow).toEqual([{ id: 'b', seconds: 1300 }]);
  });
});
