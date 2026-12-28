// Pure rendering helpers for the public Archive. No DOM access, so the same
// markup is used by the browser and by the static-fallback generator.

// Escapes for text nodes and double-quoted attributes. Apostrophes are kept
// readable ("The Lion's Pride") because every attribute uses double quotes.
export const esc = value => String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const masthead = issue => /Joongdong Times/i.test(issue.title) ? 'The Joongdong Times' : 'The Lion’s Pride';

export function coverHtml(issue, { latest = false, size = '' } = {}) {
  const season = issue.season === 'Winter' ? 'winter' : 'summer';
  const cls = ['cover', `cover--${season}`, latest ? 'cover--latest' : '', size ? `cover--${size}` : ''].filter(Boolean).join(' ');
  return `<div class="${cls}" aria-hidden="true">
      <span class="cv-mast">${esc(masthead(issue))}</span>
      <span class="cv-rule"></span>
      <span class="cv-no">${esc(issue.number)}</span>
      <span class="cv-meta">${esc(issue.year)} · ${esc(String(issue.season).toUpperCase())}</span>
      <span class="cv-shine"></span>
    </div>`;
}

export function issueCardHtml(issue, latestNumber) {
  return `<a class="issue" data-number="${esc(issue.number)}" data-season="${esc(issue.season)}" data-year="${esc(issue.year)}" href="${esc(issue.url)}" target="_blank" rel="noopener noreferrer">
    ${coverHtml(issue, { latest: issue.number === latestNumber })}
    <span class="issue-info"><strong>${esc(issue.label)}</strong><span>${esc(issue.date)}</span></span>
    <span class="sr-only"><span class="issue-title">${esc(issue.title)}</span> (PDF, 이 화면에서 창으로 열기)</span>
  </a>`;
}

export const archiveHtml = issues => {
  const latest = Math.max(...issues.map(x => x.number));
  return issues.map(issue => issueCardHtml(issue, latest)).join('\n');
};

export function summarize(issues, now = new Date()) {
  const numbers = issues.map(x => x.number);
  return {
    latest: issues.reduce((a, b) => (b.number > a.number ? b : a), issues[0]),
    count: issues.length,
    min: Math.min(...numbers),
    max: Math.max(...numbers),
    history: now.getFullYear() - 1990
  };
}
