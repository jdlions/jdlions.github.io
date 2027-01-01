// Opens an issue in a small window on the page instead of a new tab. The cover
// that was pressed moves to the middle and grows into the window, then stays as
// the front page until the Google Drive viewer has loaded.
import { normalizeDriveFileUrl } from '../shared/issue-publication.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const cardOf = n => document.querySelector(`.issue[data-number="${n}"]`);
const fromHash = () => Number(location.hash.match(/^#issue-(\d+)$/)?.[1]) || null;
let dialog, current = null;
const $ = s => dialog.querySelector(s);

function previewUrl(link) {
  const { fileId, url } = normalizeDriveFileUrl(link), key = new URL(url).searchParams.get('resourcekey');
  return `https://drive.google.com/file/d/${fileId}/preview${key ? `?resourcekey=${encodeURIComponent(key)}` : ''}`;
}

function build() {
  dialog = document.createElement('dialog'); dialog.className = 'pw';
  dialog.innerHTML = `<div class="pw-dim"></div><section class="pw-win">
    <header class="pw-bar"><strong class="pw-title"></strong><a class="pw-btn" target="_blank" rel="noopener noreferrer">새 탭에서 열기</a><button type="button" class="pw-btn pw-close" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
    <div class="pw-body"><p class="pw-wait" role="status">신문을 불러오는 중…</p></div></section>`;
  document.body.append(dialog);
  $('.pw-close').onclick = () => close(); $('.pw-dim').onclick = () => close();
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  // Drag the window by its title bar (mouse only; phones fill the width).
  const bar = $('.pw-bar'), win = $('.pw-win'); let from;
  bar.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.target.closest('a,button')) return; bar.setPointerCapture(e.pointerId); from = { x: e.clientX - current.x, y: e.clientY - current.y }; win.classList.add('is-dragging'); });
  bar.addEventListener('pointermove', e => {
    if (!from) return; const w = win.offsetWidth, h = win.offsetHeight, l = win.offsetLeft, t = win.offsetTop;
    current.x = Math.max(-l - w + 160, Math.min(innerWidth - l - 160, e.clientX - from.x)); current.y = Math.max(-t, Math.min(innerHeight - t - 56, e.clientY - from.y));
    win.style.translate = `${current.x}px ${current.y}px`;
  });
  const drop = () => { from = null; win.classList.remove('is-dragging'); };
  bar.addEventListener('pointerup', drop); bar.addEventListener('pointercancel', drop);
}

const EASE = 'cubic-bezier(.22,1,.36,1)';
const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width && r.bottom > 40 && r.top < innerHeight - 40; };

// A copy of the cover, fixed in size and moved with transforms only.
function copyCover(cover, r) {
  const c = cover.cloneNode(true); c.classList.add('pw-cover'); c.style.cssText = `width:${r.width}px;height:${r.height}px`;
  c.querySelectorAll('.cv-mast,.cv-no,.cv-meta').forEach((el, i) => { c.style.padding = getComputedStyle(cover).padding; el.style.fontSize = getComputedStyle(cover.querySelectorAll('.cv-mast,.cv-no,.cv-meta')[i]).fontSize; });
  return c;
}
const at = (x, y, k = 1) => `translate(${x}px, ${y}px) scale(${k})`;
function target(r) {
  const b = $('.pw-body'), w = $('.pw-win'), k = Math.min((b.clientHeight - 110) / r.height, (b.clientWidth - 48) / r.width);
  return { k, x: w.offsetLeft + (b.clientWidth - r.width * k) / 2, y: w.offsetTop + b.offsetTop + (b.clientHeight - r.height * k - 40) / 2 };
}
// Flies the cover between the page and the window.
async function fly(state, opening) {
  const r = state.cover.getBoundingClientRect(), t = target(r), c = copyCover(state.cover, r), x = state.x, y = state.y;
  dialog.append(c); state.cover.style.visibility = 'hidden';
  const frames = [{ transform: at(r.left, r.top) }, { transform: at(t.x + x, t.y + y, t.k) }];
  await c.animate(opening ? frames : frames.reverse(), { duration: opening ? 460 : 340, easing: EASE, fill: 'both' }).finished.catch(() => {});
  state.cover.style.visibility = ''; return { c, r, t };
}

export async function open(card, { source, push = true } = {}) {
  if (current) return; if (!dialog) build();
  const number = Number(card.dataset.number), link = card.href, label = `${card.querySelector('.issue-info strong')?.textContent || 'No.' + number} · ${card.querySelector('.issue-info span')?.textContent || ''}`;
  const state = current = { number, card, x: 0, y: 0, cover: source || card.querySelector('.cover'), busy: true };
  const win = $('.pw-win'), body = $('.pw-body'); win.style.translate = ''; win.classList.remove('is-ready');
  $('.pw-title').textContent = label; $('a.pw-btn').href = link; dialog.setAttribute('aria-label', label);
  const frame = document.createElement('iframe'); frame.title = `${label} 신문`; frame.allow = 'fullscreen'; frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.onload = () => frame.classList.add('is-loaded'); frame.src = previewUrl(link);
  body.querySelector('iframe')?.remove(); body.append(frame);
  const width = document.documentElement.clientWidth;
  dialog.showModal(); document.documentElement.classList.add('pw-lock'); document.documentElement.style.setProperty('--pw-gap', innerWidth - width + 'px');
  if (push) history.pushState({ issue: number }, '', `#issue-${number}`);
  requestAnimationFrame(() => dialog.classList.add('is-open'));
  if (!reduce.matches && visible(state.cover)) {
    setTimeout(() => win.classList.add('is-ready'), 160);
    const { c, t } = await fly(state, true);
    // Hand the cover over to the window, so it moves with it from now on.
    c.getAnimations().forEach(a => a.cancel()); c.style.transform = at(t.x - win.offsetLeft, t.y - win.offsetTop - body.offsetTop, t.k); body.insertBefore(c, frame);
  }
  win.classList.add('is-ready'); state.busy = false; $('.pw-close').focus({ preventScroll: true });
  if (state.closeSoon) close(state.closeSoon);
}

export async function close(options = { back: true }) {
  const state = current; if (!state) return;
  if (state.busy) { state.closeSoon = options; return; }
  state.busy = true; $('.pw-win').classList.remove('is-ready'); dialog.classList.remove('is-open'); $('.pw-body .pw-cover')?.remove();
  let flown; if (!reduce.matches && visible(state.cover)) flown = await fly(state, false); else await new Promise(r => setTimeout(r, reduce.matches ? 0 : 220));
  flown?.c.remove(); $('.pw-body iframe')?.remove();
  dialog.close(); document.documentElement.classList.remove('pw-lock'); current = null;
  if (options.back && fromHash()) { if (history.state?.issue) history.back(); else history.replaceState(null, '', location.pathname + location.search); }
  state.card.focus({ preventScroll: true });
}

export function initPopup() {
  (window.requestIdleCallback || setTimeout)(() => { if (!dialog) build(); });
  document.addEventListener('click', e => {
    const a = e.target.closest('.issue, [data-latest-link]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const latest = a.matches('[data-latest-link]'), card = latest ? document.querySelector(`.issue[href="${CSS.escape(a.getAttribute('href'))}"]`) || document.querySelector('.issue') : a;
    if (!card?.dataset.number) return; e.preventDefault();
    const hero = latest ? document.querySelector('#latest-cover .cover') : null;
    open(card, { source: visible(hero) ? hero : undefined });
  });
  addEventListener('popstate', () => { const n = fromHash(); if (!n) close({ back: false }); else if (!current && cardOf(n)) open(cardOf(n), { push: false }); });
  const card = cardOf(fromHash()); if (card) { card.scrollIntoView({ block: 'center', behavior: 'instant' }); open(card, { push: false }); }
}
