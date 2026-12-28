// In-page newspaper reader. Opens from an Archive card, never leaves the site.
// Converted issues live in issues/<number>/ (manifest.json + page images); any
// issue without one keeps its original Drive link.
import { esc } from './archive-view.js';

const root = new URL('../../../', import.meta.url);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const hashOf = n => `#issue-${n}`;
const fromHash = () => Number(location.hash.match(/^#issue-(\d+)$/)?.[1]) || null;
let available = {}, dialog = null, current = null;

const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  close: icon('M6 6l12 12M18 6L6 18'), list: icon('M4 6h16M4 12h16M4 18h10'), prev: icon('M15 5l-7 7 7 7'), next: icon('M9 5l7 7-7 7'),
  zoom: icon('M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5M11 8v6M8 11h6'), share: icon('M12 15V4M8 8l4-4 4 4M5 13v6h14v-6')
};

function build() {
  dialog = document.createElement('dialog');
  dialog.className = 'ir'; dialog.setAttribute('aria-label', '신문 읽기');
  dialog.innerHTML = `<canvas class="ir-canvas" aria-hidden="true"></canvas><div class="ir-flat" hidden></div><button type="button" class="ir-hot" hidden></button>
  <header class="ir-bar"><div class="ir-title"><strong></strong><span></span></div>
    <button type="button" class="ir-btn" data-ir="list">${ICON.list}<span>기사 목록</span></button>
    <button type="button" class="ir-btn" data-ir="zoom" aria-label="확대">${ICON.zoom}</button>
    <button type="button" class="ir-btn" data-ir="share" aria-label="이 호 링크 공유">${ICON.share}</button>
    <button type="button" class="ir-btn" data-ir="close" aria-label="닫기">${ICON.close}</button></header>
  <footer class="ir-foot"><button type="button" class="ir-btn" data-ir="prev" aria-label="이전 쪽">${ICON.prev}</button>
    <input class="ir-range" type="range" min="0" step="1" aria-label="쪽 이동"><output class="ir-count"></output>
    <button type="button" class="ir-btn" data-ir="next" aria-label="다음 쪽">${ICON.next}</button></footer>
  <aside class="ir-panel" aria-label="기사" inert><div class="ir-panel-head"><button type="button" class="ir-btn" data-ir="back" hidden>${ICON.prev}<span>목록</span></button><button type="button" class="ir-btn" data-ir="panel-close" aria-label="기사 닫기">${ICON.close}</button></div><div class="ir-panel-body" tabindex="-1"></div></aside>
  <p class="ir-toast" role="status"></p>`;
  document.body.append(dialog);
}

// Plain image viewer for devices without WebGL and for reduced motion.
class FlatBook {
  constructor(node, { pages, onPage }) { Object.assign(this, { node, pages, onPage, page: 0, zoom: 1, flat: true }); node.hidden = false; this.resize(); }
  get turned() { return Math.ceil(this.page / 2); }
  resize() { this.wide = innerWidth > innerHeight * 1.15; this.draw(); }
  draw() {
    const n = this.turned, set = this.wide ? [n * 2 - 1, n * 2] : [this.page];
    this.node.classList.toggle('is-zoomed', this.zoom > 1);
    this.node.innerHTML = set.filter(p => this.pages[p]).map(p => `<img src="${esc(this.pages[p])}" alt="${p + 1}쪽">`).join('');
  }
  async goTo(p) { this.page = Math.min(this.pages.length - 1, Math.max(0, p)); this.zoom = 1; this.draw(); this.onPage(this.page); }
  next() { return this.goTo(this.wide ? this.turned * 2 + 1 : this.page + 1); }
  prev() { return this.goTo(this.wide ? this.turned * 2 - 3 : this.page - 1); }
  zoomTo(z) { this.zoom = z; this.draw(); }
  hit() { return null; }
  dispose() { this.node.hidden = true; this.node.innerHTML = ''; }
}

const $ = s => dialog.querySelector(s);
const cardOf = n => document.querySelector(`.issue[data-number="${n}"] .cover`);
function toast(text) { const t = $('.ir-toast'); t.textContent = text; t.classList.add('is-on'); clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('is-on'), 2200); }

function onPage(page) {
  const { book, manifest } = current, total = manifest.pages.length;
  const n = Math.ceil(page / 2), a = book.wide && n > 0 && n * 2 < total ? `${n * 2}–${n * 2 + 1}` : `${page + 1}`;
  $('.ir-count').textContent = `${a} / ${total}`; $('.ir-range').value = page;
  $('[data-ir=prev]').disabled = page === 0; $('[data-ir=next]').disabled = book.wide ? n >= Math.ceil(total / 2) : page >= total - 1;
  hot(null);
}

function hot(article) {
  const node = $('.ir-hot'), book = current?.book;
  if (!article || !book?.rectOf) { node.hidden = true; current && (current.hot = null); return; }
  const r = book.rectOf(article.page - 1, article.box);
  Object.assign(node.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  node.hidden = false; node.setAttribute('aria-label', article.title + ' 읽기'); current.hot = article;
}
const articleAt = (x, y) => {
  const h = current.book.hit(x, y); if (!h) return null;
  return current.manifest.articles.find(a => a.box && a.page === h.page + 1 && h.u >= a.box[0] && h.u <= a.box[0] + a.box[2] && h.v >= a.box[1] && h.v <= a.box[1] + a.box[3]) || null;
};

function panel(open) {
  const p = $('.ir-panel'); dialog.classList.toggle('has-panel', open); p.inert = !open;
  if (open) $('.ir-panel-body').focus({ preventScroll: true });
}
function showList() {
  const { manifest } = current; $('[data-ir=back]').hidden = true;
  $('.ir-panel-body').innerHTML = `<h2>기사 목록</h2>${manifest.articles.length ? `<ol class="ir-list">${manifest.articles.map((a, i) => `<li><button type="button" data-article="${i}"><small>${esc(a.section || '')} ${a.page}쪽</small><b>${esc(a.title)}</b></button></li>`).join('')}</ol>` : '<p>이 호는 지면으로만 볼 수 있어요.</p>'}<p class="ir-origin"><a href="${esc(current.url)}" target="_blank" rel="noopener noreferrer">원본 PDF 열기</a></p>`;
  $('.ir-panel-body').scrollTop = 0; panel(true);
}
function showArticle(a) {
  const { manifest } = current, i = manifest.articles.indexOf(a), after = manifest.articles[i + 1]; $('[data-ir=back]').hidden = false;
  $('.ir-panel-body').innerHTML = `<article lang="en"><small>${esc(a.section || '')} · ${a.page}쪽</small><h2>${esc(a.title)}</h2>${a.byline ? `<p class="ir-byline">${esc(a.byline)}</p>` : ''}${a.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>${after ? `<button type="button" class="ir-after" data-article="${i + 1}"><small>다음 기사</small><b>${esc(after.title)}</b></button>` : ''}`;
  $('.ir-panel-body').scrollTop = 0; panel(true);
  if (Math.ceil((a.page - 1) / 2) !== current.book.turned || (!current.book.wide && current.book.page !== a.page - 1)) current.book.goTo(a.page - 1);
}

function gestures(canvas) {
  const pts = new Map(); let g = null, lastTap = 0, tapTimer;
  const edge = x => { const b = current.book, r = b.rectOf(b.wide ? (b.turned ? b.turned * 2 - 1 : 0) : b.page, [0, 0, 1, 1]); const right = b.wide ? b.rectOf(b.turned * 2, [0, 0, 1, 1]) : r; const m = r.width * .13; return x < r.left + m ? -1 : x > right.left + right.width - m ? 1 : 0; };
  canvas.addEventListener('pointerdown', e => {
    if (!current?.ready) return; canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { if (g?.drag) current.book.dragEnd(g.drag, false); const [a, b] = [...pts.values()]; g = { pinch: Math.hypot(a.x - b.x, a.y - b.y) }; }
    else g = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY };
  });
  canvas.addEventListener('pointermove', e => {
    const book = current?.book; if (!current?.ready) return;
    if (!pts.has(e.pointerId)) {
      if (e.pointerType === 'mouse') { book.tilt.tx = (e.clientX / innerWidth - .5) * .09; book.tilt.ty = (e.clientY / innerHeight - .5) * .06; book.dirty = true; if (!book.busy) hot(articleAt(e.clientX, e.clientY)); }
      return;
    }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && g?.pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); book.zoomBy(d / g.pinch, book.world((a.x + b.x) / 2, (a.y + b.y) / 2)); g.pinch = d; return; }
    if (!g || g.pinch) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (book.zoom > 1.01) { book.panBy(e.clientX - g.lx, e.clientY - g.ly); g.moved ||= Math.hypot(dx, dy) > 6; g.lx = e.clientX; g.ly = e.clientY; hot(null); return; }
    if (!g.drag && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { g.moved = true; hot(null); g.drag = book.dragStart(dx < 0 ? 1 : -1); }
    if (g.drag) book.dragMove(g.drag, dx, (g.y / innerHeight - .5) * 2);
  });
  const up = e => {
    if (!pts.delete(e.pointerId) || !g || !current?.ready) return; const book = current.book;
    if (g.pinch) { if (!pts.size) g = null; return; }
    const dx = e.clientX - g.x, speed = Math.abs(dx) / Math.max(1, performance.now() - g.t), was = g; g = null;
    if (was.drag) { book.dragEnd(was.drag, e.type === 'pointerup' && speed > .45 && Math.abs(dx) > 24 && Math.sign(-dx) === was.drag.dir); return; }
    if (was.moved || e.type !== 'pointerup') return;
    const x = e.clientX, y = e.clientY, now = performance.now();
    if (now - lastTap < 280) { clearTimeout(tapTimer); lastTap = 0; hot(null); book.zoomTo(book.zoom > 1.01 ? 1 : 2.4, book.world(x, y)); return; }
    lastTap = now;
    tapTimer = setTimeout(() => {
      if (!current?.ready) return; const side = book.zoom > 1.01 ? 0 : edge(x);
      if (side) return void (side > 0 ? book.next() : book.prev());
      const a = articleAt(x, y); if (a) showArticle(a); else panel(false);
    }, 285);
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (!current?.ready) return; hot(null); current.book.zoomBy(Math.exp(-e.deltaY * .0016), current.book.world(e.clientX, e.clientY)); }, { passive: false });
}

async function share() {
  const url = location.origin + location.pathname + hashOf(current.number), data = { title: `The Lion's Pride ${current.manifest.label}`, url };
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share(data); await navigator.clipboard.writeText(url); toast('이 호의 링크를 복사했어요.'); }
  catch (e) { if (e.name !== 'AbortError') toast('링크를 복사하지 못했어요. 주소창의 주소를 복사해 주세요.'); }
}

function bind() {
  dialog.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !current) return;
    if (b.dataset.article) return showArticle(current.manifest.articles[b.dataset.article]);
    const act = b.dataset.ir, book = current.book;
    if (act === 'close') close(); else if (act === 'list') dialog.classList.contains('has-panel') ? panel(false) : showList();
    else if (act === 'back') showList(); else if (act === 'panel-close') panel(false); else if (act === 'share') share();
    else if (!current.ready) return;
    else if (act === 'prev') book.prev(); else if (act === 'next') book.next(); else if (act === 'zoom') book.zoomTo(book.zoom > 1.01 ? 1 : 2.4, { x: 0, y: .25 });
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); if (dialog.classList.contains('has-panel')) panel(false); else close(); });
  dialog.addEventListener('keydown', e => {
    if (!current?.ready || e.target.matches('.ir-range') || e.target.closest('.ir-panel')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); current.book.next(); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); current.book.prev(); }
  });
  $('.ir-range').addEventListener('change', e => current?.ready && current.book.goTo(Number(e.target.value)));
  addEventListener('resize', () => { if (!current?.book) return; current.book.resize(); onPage(current.book.page); });
  gestures($('.ir-canvas'));
}

export async function open(number, { push = true } = {}) {
  if (current || !available[number]) return false;
  if (!dialog) { build(); bind(); }
  const cover = cardOf(number), base = new URL(`issues/${number}/`, root);
  current = { number, url: cover?.closest('a')?.href || '#', ready: false };
  cover?.classList.add('is-loading');
  try {
    const response = await fetch(new URL('manifest.json', base), { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('manifest ' + response.status);
    const manifest = await response.json(); manifest.articles ||= []; current.manifest = manifest;
    const pages = manifest.pages.map(p => new URL(p, base).href), thumb = new URL(manifest.cover || manifest.pages[0], base).href;
    const phone = innerWidth < 768;
    let Book = null; if (!reduce.matches) try { Book = (await import('./issue-book.js')).IssueBook; } catch { /* flat viewer below */ }
    dialog.classList.remove('is-open', 'has-panel', 'is-closing'); dialog.showModal(); document.documentElement.classList.add('ir-lock');
    $('.ir-title strong').textContent = manifest.label; $('.ir-title span').textContent = manifest.date + (manifest.sample ? ' · 예시 지면' : '');
    $('.ir-range').max = pages.length - 1; $('.ir-panel').inert = true;
    const canvas = $('.ir-canvas'); let book = null;
    if (Book) try { book = new Book(canvas, { pages, cover: thumb, ratio: manifest.ratio, insets: phone ? { x: 10, top: 64, bottom: 76 } : { x: 56, top: 76, bottom: 84 }, onPage }); await book.ready(); } catch (error) { console.warn('3D reader unavailable:', error.message); book = null; }
    canvas.hidden = !book; const flat = !book; if (flat) book = new FlatBook($('.ir-flat'), { pages, onPage });
    current.book = book; onPage(0);
    if (push) try { history.pushState({ issue: number }, '', hashOf(number)); } catch { /* embedded previews may refuse history */ }
    requestAnimationFrame(() => dialog.classList.add('is-open'));
    if (!flat) {
      const rect = cover?.getBoundingClientRect();
      if (rect && rect.bottom > 0 && rect.top < innerHeight) { cover.style.visibility = 'hidden'; await book.fly(rect, true); }
      if (!current) return true;
      book.loadNear(); current.ready = true;
      if (book.wide) await book.next();
    } else current.ready = true;
    return true;
  } catch (error) { console.warn('Reader failed:', error.message); if (dialog.open) dialog.close(); document.documentElement.classList.remove('ir-lock'); const url = current?.url; current = null; if (url && url !== '#') location.href = url; return false; }
  finally { cover?.classList.remove('is-loading'); }
}

export async function close({ back = true } = {}) {
  if (!current?.book || current.closing) return; const { book, number } = current, cover = cardOf(number);
  current.closing = true; current.ready = false; panel(false); hot(null); dialog.classList.remove('is-open'); dialog.classList.add('is-closing');
  if (!book.flat) {
    if (book.page) await book.goTo(0);
    cover?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const rect = cover?.getBoundingClientRect(); if (rect) await book.fly(rect, false);
  }
  if (cover) cover.style.visibility = '';
  dialog.close(); document.documentElement.classList.remove('ir-lock'); book.dispose();
  // A WebGL canvas keeps its lost context, so the next issue gets a new one.
  if (!book.flat) { const fresh = document.createElement('canvas'); fresh.className = 'ir-canvas'; fresh.setAttribute('aria-hidden', 'true'); $('.ir-canvas').replaceWith(fresh); gestures(fresh); }
  current = null; if (back && fromHash()) { if (history.state?.issue) history.back(); else history.replaceState(null, '', location.pathname + location.search); }
  cover?.closest('a')?.focus({ preventScroll: true });
}

function dress() {
  for (const [n, info] of Object.entries(available)) {
    const cover = cardOf(n); if (!cover || cover.querySelector('.cv-photo')) continue;
    const img = new Image(); img.className = 'cv-photo'; img.alt = ''; img.src = new URL(`issues/${n}/${info.cover}`, root).href; img.loading = 'lazy';
    cover.classList.add('has-photo'); cover.append(img);
  }
}

export async function initReader() {
  try { const r = await fetch(new URL('issues/index.json', root), { signal: AbortSignal.timeout(8000) }); if (r.ok) available = await r.json(); } catch { return; }
  dress(); document.addEventListener('archive:rendered', dress);
  document.addEventListener('click', e => {
    const a = e.target.closest('.issue[data-number], [data-latest-link]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const n = Number(a.dataset.number); if (!available[n]) return; e.preventDefault(); open(n);
  });
  addEventListener('popstate', () => { const n = fromHash(); if (!n && current) close({ back: false }); else if (n && !current) open(n, { push: false }); });
  const n = fromHash(); if (n && available[n]) { cardOf(n)?.scrollIntoView({ block: 'center', behavior: 'instant' }); open(n, { push: false }); }
}
