/**
 * 類題: questions like a given one, by shared topics and shared glossary terms.
 * Terms weigh more than topics (a topic is broad; a shared term is a shared concept).
 */

export interface SimilarInput {
  id: string;
  topics: readonly string[];
  terms: readonly string[];
}

const jaccard = (a: readonly string[], b: readonly string[]) => {
  if (a.length === 0 && b.length === 0) return 0;
  const sb = new Set(b);
  const inter = a.filter((x) => sb.has(x)).length;
  return inter / (a.length + b.length - inter);
};

/** For each question, up to `limit` others with the highest similarity (ties keep input order). */
export function similarQuestions(
  items: readonly SimilarInput[],
  limit = 4,
  minScore = 0.2,
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const q of items) {
    const scored: { id: string; score: number; i: number }[] = [];
    items.forEach((o, i) => {
      if (o.id === q.id) return;
      const score = jaccard(q.topics, o.topics) + 2 * jaccard(q.terms, o.terms);
      if (score >= minScore) scored.push({ id: o.id, score, i });
    });
    scored.sort((a, b) => b.score - a.score || a.i - b.i);
    out.set(
      q.id,
      scored.slice(0, limit).map((x) => x.id),
    );
  }
  return out;
}
