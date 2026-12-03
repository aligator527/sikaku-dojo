/** URLs the content points to, with where each comes from (shared by the link and page monitors). */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const content = path.join(root, 'src/content');
const yamlFiles = (dir) =>
  readdirSync(path.join(content, dir))
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => [f, YAML.parse(readFileSync(path.join(content, dir, f), 'utf8'))]);

/** 公式情報 links of each exam: the pages worth watching for changes. */
export function officialLinks() {
  return yamlFiles('exams').flatMap(([f, d]) => [
    ...(d.organizer?.url
      ? [{ url: d.organizer.url, label: `${d.name}（主催者）`, where: `exams/${f}` }]
      : []),
    ...(d.officialLinks ?? []).map((l) => ({
      url: l.url,
      label: `${d.name}：${l.label ?? l.title ?? ''}`,
      where: `exams/${f}`,
    })),
  ]);
}

/** Markdown files under a directory, recursively. */
const markdownFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? markdownFiles(path.join(dir, e.name))
      : e.name.endsWith('.md')
        ? [path.join(dir, e.name)]
        : [],
  );

// Only real links ([text](url) and <url>), not URLs mentioned in running text.
const BODY_LINK = /\]\((https?:\/\/[^)\s]+)\)|<(https?:\/\/[^>\s]+)>/g;

/** Every external link: official pages, 参考リンク, question sources and links in the text. */
export function allLinks() {
  const out = [...officialLinks()];
  for (const [f, d] of yamlFiles('resources'))
    for (const item of d.items ?? []) out.push({ url: item.url, label: item.title, where: `resources/${f}` });
  const qdir = path.join(content, 'questions');
  for (const exam of readdirSync(qdir))
    for (const f of readdirSync(path.join(qdir, exam))) {
      const m = /^---\n([\s\S]*?)\n---/.exec(readFileSync(path.join(qdir, exam, f), 'utf8'));
      const url = m && YAML.parse(m[1])?.source?.url;
      if (url) out.push({ url, label: `${exam}/${f}`, where: `questions/${exam}` });
    }
  for (const file of markdownFiles(content)) {
    const rel = path.relative(content, file);
    for (const m of readFileSync(file, 'utf8').matchAll(BODY_LINK))
      out.push({ url: m[1] ?? m[2], label: rel, where: path.dirname(rel) });
  }
  // One check per URL; keep every place it is used.
  const byUrl = new Map();
  for (const l of out) {
    const prev = byUrl.get(l.url);
    if (prev) prev.used.push(l.where);
    else byUrl.set(l.url, { url: l.url, label: l.label, used: [l.where] });
  }
  return [...byUrl.values()];
}

/** fetch with a timeout, following redirects; GET because some servers refuse HEAD. */
export async function fetchPage(url, timeoutMs = 20_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; link-check; +https://github.com/)',
        Accept: 'text/html,application/pdf;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ja,en;q=0.5',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Runs `task` over `items` with at most `limit` in flight. */
export async function pool(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await task(items[i], i);
      }
    }),
  );
  return results;
}
