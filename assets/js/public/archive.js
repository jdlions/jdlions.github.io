import { mergeArchive } from '../shared/issue-publication.js';
import { archiveHtml, coverHtml, summarize } from './archive-view.js';

// New issues published in PrideDesk arrive through this public endpoint and
// are merged on top of the committed baseline (data/issues.json). Everything
// on the page that mentions "the latest issue" or a count is derived here.
const endpoint = 'https://lions-pride-editorial-api.editor-936.workers.dev/api/public/issues';
const list = document.querySelector('#archive-list');

function setText(selector, value) {
  document.querySelectorAll(selector).forEach(node => {
    if (node.dataset.count !== undefined) node.dataset.count = String(value);
    node.textContent = value;
  });
}

function render(issues) {
  list.innerHTML = archiveHtml(issues);
  const s = summarize(issues);
  const seasonKo = s.latest.season === 'Winter' ? '겨울호' : '여름호';
  setText('[data-issue-count]', s.count);
  setText('[data-history]', s.history);
  setText('.archive-count', `No.${s.min} — No.${s.max}`);
  setText('[data-latest-label]', s.latest.label);
  setText('[data-latest-date]', s.latest.date);
  setText('[data-latest-title]', s.latest.title);
  setText('[data-latest-headline]', `${s.latest.year} ${seasonKo}를`);
  document.querySelectorAll('[data-latest-link]').forEach(a => { a.href = s.latest.url; });
  const slot = document.querySelector('#latest-cover');
  if (slot) slot.innerHTML = coverHtml(s.latest, { latest: true, size: 'lg' });
  document.dispatchEvent(new CustomEvent('archive:rendered'));
}

async function read(url) {
  const response = await fetch(url, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Archive data unavailable');
  return response.json();
}

// A failed API never removes the committed baseline; failed JSON keeps the
// static HTML that ships inside index.html.
try {
  const legacy = await read('./data/issues.json');
  render(mergeArchive(legacy, []));
  try { render(mergeArchive(legacy, await read(endpoint))); }
  catch (error) { console.warn('Using committed Archive fallback:', error.message); }
} catch (error) { console.warn('Using embedded Archive fallback:', error.message); }
// Optional: without the popup module every card still opens its Drive link.
import('./issue-popup.js').then(m => m.initPopup()).catch(error => console.warn('Issue popup unavailable:', error.message));
