// Regenerates the static Archive fallback inside index.html from
// data/issues.json. Run after editing the committed baseline:
//   node scripts/build-public-archive.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { archiveHtml, coverHtml, summarize } from '../assets/js/public/archive-view.js';

const root = new URL('../', import.meta.url);
const issues = JSON.parse(await readFile(new URL('data/issues.json', root), 'utf8'));
const s = summarize(issues);
let html = await readFile(new URL('index.html', root), 'utf8');
const fill = (name, body) => {
  const re = new RegExp(`(<!--${name}:start-->)[\\s\\S]*?(<!--${name}:end-->)`);
  if (!re.test(html)) throw new Error(`marker ${name} missing`);
  html = html.replace(re, `$1\n${body}\n$2`);
};
fill('ARCHIVE', archiveHtml(issues));
fill('COVER', coverHtml(s.latest, { latest: true, size: 'lg' }));
html = html.replace(/(class="archive-count">)[^<]*/, `$1No.${s.min} — No.${s.max}`);
await writeFile(new URL('index.html', root), html);
console.log(`Archive fallback: ${s.count} issues, No.${s.min}–No.${s.max}, latest ${s.latest.label}`);
