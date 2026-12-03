import { describe, expect, it } from 'vitest';

import { similarQuestions } from '../similar';

describe('similarQuestions', () => {
  const items = [
    { id: 'a', topics: ['testing'], terms: ['t-test', 'p-value'] },
    { id: 'b', topics: ['testing'], terms: ['t-test', 'p-value'] },
    { id: 'c', topics: ['testing'], terms: ['chi-square'] },
    { id: 'd', topics: ['regression'], terms: ['p-value'] },
    { id: 'e', topics: ['probability'], terms: [] },
  ];
  const sim = similarQuestions(items, 3);

  it('ranks shared terms above a shared topic alone', () => {
    expect(sim.get('a')).toEqual(['b', 'c', 'd']);
  });

  it('never lists the question itself and drops unrelated ones', () => {
    expect(sim.get('e')).toEqual([]);
    expect(sim.get('b')).not.toContain('b');
  });
});
