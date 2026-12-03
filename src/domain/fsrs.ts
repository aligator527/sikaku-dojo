/**
 * Spaced repetition after FSRS (Free Spaced Repetition Scheduler, v4.5 formulas with its
 * published default weights).
 *
 * Each question under review has a stability S (days until the chance of recalling it falls to
 * 90%) and a difficulty D (1 easy … 10 hard). An answer is rated Again / Hard / Good from the
 * outcome (incorrect / partial / correct); S and D are updated from the rating and from how
 * much the learner had probably forgotten (retrievability R) since the last review. The next
 * review is set for when R is expected to drop to the target retention.
 */

export type Rating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy

const W = [
  0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793,
  0.3246, 1.587, 0.2272, 2.8755,
] as const;
const w = (i: number) => W[i]!;

const DECAY = -0.5;
const FACTOR = 19 / 81; // makes R = 0.9 exactly when t = S

export const TARGET_RETENTION = 0.9;

export interface MemoryState {
  stability: number;
  difficulty: number;
}

const clampD = (d: number) => Math.min(10, Math.max(1, d));

/** Chance of recalling an item `elapsed` days after a review, given its stability. */
export function retrievability(elapsed: number, stability: number): number {
  return (1 + (FACTOR * Math.max(0, elapsed)) / stability) ** DECAY;
}

/** Days until retrievability falls to `retention` (equals S at 90%). */
export function intervalFor(stability: number, retention = TARGET_RETENTION): number {
  return (stability / FACTOR) * (retention ** (1 / DECAY) - 1);
}

const initialDifficulty = (g: Rating) => clampD(w(4) - (g - 3) * w(5));

export function initialState(g: Rating): MemoryState {
  return { stability: w(g - 1), difficulty: initialDifficulty(g) };
}

/** The memory state after answering with rating `g`, `elapsed` days after the previous review. */
export function nextState(prev: MemoryState, g: Rating, elapsed: number): MemoryState {
  const { stability: s, difficulty: d } = prev;
  const r = retrievability(elapsed, s);
  // Difficulty moves against the rating and slowly back towards the default.
  const moved = d - w(6) * (g - 3);
  const difficulty = clampD(w(7) * initialDifficulty(3) + (1 - w(7)) * moved);
  let stability: number;
  if (g === 1) {
    const forgot = w(11) * d ** -w(12) * ((s + 1) ** w(13) - 1) * Math.exp(w(14) * (1 - r));
    stability = Math.min(forgot, s);
  } else {
    const hard = g === 2 ? w(15) : 1;
    const easy = g === 4 ? w(16) : 1;
    stability =
      s * (Math.exp(w(8)) * (11 - d) * s ** -w(9) * (Math.exp(w(10) * (1 - r)) - 1) * hard * easy + 1);
  }
  return { stability: Math.max(0.1, stability), difficulty };
}
