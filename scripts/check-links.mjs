#!/usr/bin/env node
/**
 * Checks every external link in the content (official exam pages, 参考リンク, question sources).
 *   node scripts/check-links.mjs [--out report.md]
 * Exits 1 when a link is gone (404/410) or keeps failing; 401/403/429 count as "blocked"
 * (sites that refuse automated requests) and are listed without failing the run.
 * Timeouts and dropped connections are listed as "unreachable" without failing either: some
 * Japanese sites do not answer the overseas machines GitHub Actions runs on.
 */
import { writeFileSync } from 'node:fs';

import { allLinks, fetchPage, pool } from './lib/urls.mjs';

const NO_ANSWER = new Set([
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_SOCKET',
  'ETIMEDOUT',
  'ECONNRESET',
  'AbortError',
  'TimeoutError',
]);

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
      const code = String(e.cause?.code ?? e.name);
      if (attempt === 1)
        return { ...link, status: code, kind: NO_ANSWER.has(code) ? 'unreachable' : 'error' };
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

const links = allLinks();
const results = await pool(links, 6, check);
const bad = results.filter((r) => r.kind === 'broken' || r.kind === 'error');
const blocked = results.filter((r) => r.kind === 'blocked');
const unreachable = results.filter((r) => r.kind === 'unreachable');
const ok = results.length - bad.length - blocked.length - unreachable.length;
const row = (r) => `| ${r.status} | [${r.label}](${r.url}) | ${[...new Set(r.used)].join(', ')} |`;
const section = (title, rows) =>
  rows.length
    ? ['', `## ${title}`, '', '| 状態 | リンク | 使われている場所 |', '| --- | --- | --- |', ...rows.map(row)]
    : [];
const report = [
  `# リンクの確認（${new Date().toISOString().slice(0, 10)}）`,
  '',
  `${links.length} 件を確認：問題なし ${ok} 件、要確認 ${bad.length} 件、` +
    `自動アクセス拒否 ${blocked.length} 件、応答なし ${unreachable.length} 件。`,
  ...section('要確認（リンク切れ・エラー）', bad),
  ...section('自動アクセスを拒否したサイト（手動で確認）', blocked),
  ...section('応答なし（海外からの接続を受け付けないサイトの可能性。手動で確認）', unreachable),
  '',
].join('\n');
if (out) writeFileSync(out, report);
console.log(report);
process.exit(bad.length ? 1 : 0);
