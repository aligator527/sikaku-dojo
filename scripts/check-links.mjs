#!/usr/bin/env node
/**
 * Checks every external link in the content (official exam pages, 参考リンク, question sources).
 *   node scripts/check-links.mjs [--out report.md]
 * Exits 1 when a link is gone (404/410) or keeps failing; 401/403/429 count as "blocked"
 * (sites that refuse automated requests) and are listed without failing the run.
 */
import { writeFileSync } from 'node:fs';

import { allLinks, fetchPage, pool } from './lib/urls.mjs';

const args = process.argv.slice(2);
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : undefined;

async function check(link) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchPage(link.url);
      await res.body?.cancel();
      if (res.ok) return { ...link, status: res.status, kind: 'ok' };
      if ([401, 403, 429].includes(res.status)) return { ...link, status: res.status, kind: 'blocked' };
      if ([404, 410].includes(res.status)) return { ...link, status: res.status, kind: 'broken' };
      if (attempt === 1) return { ...link, status: res.status, kind: 'error' };
    } catch (e) {
      if (attempt === 1) return { ...link, status: String(e.cause?.code ?? e.name), kind: 'error' };
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

const links = allLinks();
const results = await pool(links, 6, check);
const bad = results.filter((r) => r.kind === 'broken' || r.kind === 'error');
const blocked = results.filter((r) => r.kind === 'blocked');
const row = (r) => `| ${r.status} | [${r.label}](${r.url}) | ${[...new Set(r.used)].join(', ')} |`;
const report = [
  `# リンクの確認（${new Date().toISOString().slice(0, 10)}）`,
  '',
  `${links.length} 件を確認：問題なし ${results.length - bad.length - blocked.length} 件、要確認 ${bad.length} 件、自動アクセス拒否 ${blocked.length} 件。`,
  ...(bad.length
    ? [
        '',
        '## 要確認（リンク切れ・エラー）',
        '',
        '| 状態 | リンク | 使われている場所 |',
        '| --- | --- | --- |',
        ...bad.map(row),
      ]
    : []),
  ...(blocked.length
    ? [
        '',
        '## 自動アクセスを拒否したサイト（手動で確認）',
        '',
        '| 状態 | リンク | 使われている場所 |',
        '| --- | --- | --- |',
        ...blocked.map(row),
      ]
    : []),
  '',
].join('\n');
if (out) writeFileSync(out, report);
console.log(report);
process.exit(bad.length ? 1 : 0);
