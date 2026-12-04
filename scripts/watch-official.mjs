#!/usr/bin/env node
/**
 * Watches the official pages of each exam (公式情報 in src/content/exams) for changes:
 * 出題範囲, 試験日程, 合格基準 … so the site's content can be updated in time.
 *   node scripts/watch-official.mjs --state .monitor/official.json [--out report.md]
 * The state file keeps a fingerprint of each page's text. The first run only records them.
 * Exits 1 when a page changed or disappeared (the report lists them).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { fetchPage, officialLinks, pool } from './lib/urls.mjs';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const statePath = opt('--state') ?? '.monitor/official.json';
const out = opt('--out');

/** Bump when textOf changes: entries of an older version are recorded again, not compared. */
const VERSION = 2;

// Counters that change on every visit (e.g. 'ダウンロード 42797' on JDLA's download pages).
// A number followed by 年, 月, 日, 版, '.' or '/' is a date or version and is kept.
const COUNTER =
  /(ダウンロード(?:数|回数)?|閲覧数|アクセス数|表示回数|views?|PV)\s*[:：]?\s*[\d,]+(?![\d年月日版./-])\s*(?:回|件)?/gi;

/** The page's readable text, without markup, scripts, counters and whitespace noise. */
const textOf = (html) =>
  html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(COUNTER, '$1')
    .trim();

async function fingerprint(link) {
  try {
    const res = await fetchPage(link.url);
    if (!res.ok) return { ...link, status: res.status };
    const type = res.headers.get('content-type') ?? '';
    const body = type.includes('html') ? textOf(await res.text()) : Buffer.from(await res.arrayBuffer());
    return {
      ...link,
      status: res.status,
      hash: createHash('sha256').update(body).digest('hex').slice(0, 16),
    };
  } catch (e) {
    return { ...link, status: String(e.cause?.code ?? e.name) };
  }
}

const unique = [...new Map(officialLinks().map((l) => [l.url, l])).values()];
const previous = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {};
const results = await pool(unique, 4, fingerprint);

const next = { ...previous };
const changed = [];
const gone = [];
for (const r of results) {
  const before = previous[r.url];
  if (r.hash) {
    if (before?.hash && before.v === VERSION && before.hash !== r.hash) changed.push(r);
    next[r.url] = { hash: r.hash, v: VERSION, label: r.label, checked: new Date().toISOString() };
  } else if (before?.hash && [404, 410].includes(r.status)) gone.push(r);
  // A temporary error keeps the old fingerprint, so a flaky site does not report a change.
}
mkdirSync(path.dirname(statePath), { recursive: true });
writeFileSync(statePath, JSON.stringify(next, null, 2));

const first = Object.keys(previous).length === 0;
const lines = [
  `# 公式ページの更新（${new Date().toISOString().slice(0, 10)}）`,
  '',
  first
    ? `初回のため ${results.filter((r) => r.hash).length} ページの内容を記録しました。`
    : `${unique.length} ページを確認：更新 ${changed.length} 件、消えたページ ${gone.length} 件。`,
  ...(changed.length
    ? [
        '',
        '## 内容が変わったページ',
        '',
        '出題範囲・日程・合格基準の変更がないか確認し、必要なら試験情報や問題を更新してください。',
        '',
        ...changed.map((r) => `- [${r.label}](${r.url})（${r.where}）`),
      ]
    : []),
  ...(gone.length
    ? [
        '',
        '## 見つからなくなったページ',
        '',
        ...gone.map((r) => `- [${r.label}](${r.url}) → ${r.status}（${r.where}）`),
      ]
    : []),
  '',
];
const report = lines.join('\n');
if (out && (changed.length || gone.length)) writeFileSync(out, report);
console.log(report);
process.exit(!first && (changed.length || gone.length) ? 1 : 0);
