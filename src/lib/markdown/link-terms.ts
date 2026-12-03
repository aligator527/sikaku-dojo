/**
 * Links glossary terms inside rendered explanation HTML (build time).
 *
 * The first mention of each wanted term becomes
 *   <a class="term-link" href="…/glossary/x/" data-term-name="…" data-term-summary="…">…</a>
 * which src/scripts/term-popover.ts turns into a small definition card on hover, focus or tap.
 * The summary travels in the attribute, so the card also works in drills, mocks and offline,
 * where explanations come from the question JSON.
 *
 * Text inside links, code, headings and KaTeX output is left alone. Names of other glossary
 * terms found in the question take part in longest-match, so "感度分析" is not cut into "感度".
 */
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';

import { normalizeForMatch } from '../../domain/mentions';

type Root = ReturnType<typeof fromHtml>;
type Node = Root['children'][number];
interface ElementNode {
  type: 'element';
  tagName: string;
  properties: Record<string, unknown>;
  children: Node[];
}
interface TextNode {
  type: 'text';
  value: string;
}

export interface LinkableTerm {
  id: string;
  term: string;
  aliases: string[];
  summary: string;
}

const SKIP_TAGS = new Set([
  'a',
  'code',
  'pre',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'math',
  'script',
  'style',
]);
const MAX_LINKS = 8;
const SUMMARY_MAX = 140;

const LATIN = /[A-Za-z0-9]/;
const CJK = /[々぀-ヿ㐀-鿿]/;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A name as a pattern: whitespace allowed between Latin and Japanese, Latin edges as whole words. */
function namePattern(name: string): string {
  let out = '';
  for (let i = 0; i < name.length; i += 1) {
    const ch = name[i]!;
    const prev = name[i - 1];
    if (prev && ((LATIN.test(prev) && CJK.test(ch)) || (CJK.test(prev) && LATIN.test(ch)))) out += '\\s*';
    out += escape(ch);
  }
  const left = LATIN.test(name[0]!) ? '(?<![A-Za-z0-9])' : '';
  const right = LATIN.test(name.at(-1)!) ? '(?![A-Za-z0-9])' : '';
  return `${left}${out}${right}`;
}

const variants = (raw: string): string[] => {
  const name = normalizeForMatch(raw.trim());
  const m = /^(.+?)\((.+)\)$/.exec(name);
  return (m ? [name, m[1]!.trim(), m[2]!.trim()] : [name]).filter((n) => n.length >= 2);
};

const isElement = (n: Node): n is Node & ElementNode => n.type === 'element';
const classes = (el: ElementNode) => {
  const c = el.properties.className;
  return Array.isArray(c) ? c.map(String) : typeof c === 'string' ? c.split(/\s+/) : [];
};

/**
 * @param wanted   terms to link (those listed under the question), in priority order
 * @param present  every glossary term found in the question, for longest-match
 * @param href     glossary URL of a term
 */
export function linkTerms(
  html: string,
  wanted: readonly LinkableTerm[],
  present: readonly LinkableTerm[],
  href: (id: string) => string,
): string {
  if (wanted.length === 0 || !html) return html;
  const owner = new Map<string, string>(); // normalized name → term id
  for (const t of [...wanted, ...present])
    for (const n of [t.term, ...t.aliases].flatMap(variants)) if (!owner.has(n)) owner.set(n, t.id);
  const names = [...owner.keys()].sort((a, b) => b.length - a.length);
  if (names.length === 0) return html;
  const pattern = new RegExp(names.map(namePattern).join('|'), 'g');
  const wantedById = new Map(wanted.map((t) => [t.id, t]));
  const linked = new Set<string>();

  const root = fromHtml(html, { fragment: true });

  const split = (text: string): Node[] => {
    const out: Node[] = [];
    let last = 0;
    for (const m of text.matchAll(pattern)) {
      if (linked.size >= MAX_LINKS) break;
      const id = owner.get(normalizeForMatch(m[0]));
      const term = id ? wantedById.get(id) : undefined;
      if (!term || linked.has(term.id)) continue;
      linked.add(term.id);
      if (m.index > last) out.push({ type: 'text', value: text.slice(last, m.index) } as TextNode as Node);
      const summary =
        term.summary.length > SUMMARY_MAX ? `${term.summary.slice(0, SUMMARY_MAX - 1)}…` : term.summary;
      out.push({
        type: 'element',
        tagName: 'a',
        properties: {
          className: ['term-link'],
          href: href(term.id),
          dataTermName: term.term,
          dataTermSummary: summary,
        },
        children: [{ type: 'text', value: m[0] }],
      } as ElementNode as Node);
      last = m.index + m[0].length;
    }
    if (last === 0) return [{ type: 'text', value: text } as TextNode as Node];
    if (last < text.length) out.push({ type: 'text', value: text.slice(last) } as TextNode as Node);
    return out;
  };

  const walk = (parent: { children: Node[] }) => {
    const next: Node[] = [];
    for (const child of parent.children) {
      if (child.type === 'text') next.push(...split((child as TextNode).value));
      else {
        if (
          isElement(child) &&
          !SKIP_TAGS.has(child.tagName) &&
          !classes(child).some((c) => c.startsWith('katex'))
        )
          walk(child);
        next.push(child);
      }
    }
    parent.children = next;
  };
  walk(root as unknown as { children: Node[] });
  return linked.size > 0 ? toHtml(root) : html;
}
