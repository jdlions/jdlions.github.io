// Opens an issue in a small window on the page instead of a new tab. A "roar"
// (issue-roar.js) bends the page and throws the window out; it then shows the
// Google Drive viewer.
import { normalizeDriveFileUrl } from '../shared/issue-publication.js';
import { Roar } from './issue-roar.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const cardOf = n => document.querySelector(`.issue[data-number="${n}"]`);
const fromHash = () => Number(location.hash.match(/^#issue-(\d+)$/)?.[1]) || null;
let dialog, roar = null, current = null;
const $ = s => dialog.querySelector(s);

function previewUrl(link) {
  const { fileId, url } = normalizeDriveFileUrl(link), key = new URL(url).searchParams.get('resourcekey');
  return `https://drive.google.com/file/d/${fileId}/preview${key ? `?resourcekey=${encodeURIComponent(key)}` : ''}`;
}

function build() {
  dialog = document.createElement('dialog'); dialog.className = 'pw';
  dialog.innerHTML = `<div class="pw-dim"></div><section class="pw-win"><canvas class="pw-face" aria-hidden="true"></canvas>
    <header class="pw-bar"><strong class="pw-title"></strong><a class="pw-btn" target="_blank" rel="noopener noreferrer">새 탭에서 열기</a><button type="button" class="pw-btn pw-close" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
    <div class="pw-body"><p class="pw-wait" role="status">신문을 불러오는 중…</p></div></section><canvas class="pw-roar" aria-hidden="true"></canvas>`;
  document.body.append(dialog);
  try { roar = new Roar($('.pw-roar')); } catch (error) { console.warn('Roar effect unavailable:', error.message); }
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

// Front page shown while Drive loads; the same picture wobbles in the roar.
const logo = new Image(); logo.src = './assets/images/public-logo.webp';
function drawFace(card, w, h) {
  const c = $('.pw-face'), k = Math.min(devicePixelRatio || 1, 2), g = c.getContext('2d'), read = s => card.querySelector(s)?.textContent.trim() || '';
  c.width = Math.round(w * k); c.height = Math.round(h * k); g.scale(k, k);
  g.fillStyle = '#171924'; g.fillRect(0, 0, w, h);
  const pw = Math.min(w - 28, (h - 84) * .72), ph = Math.min(pw * 1.38, h - 84), x = (w - pw) / 2, y = 56 + (h - 56 - ph) / 2, serif = s => `900 ${s}px "Playfair Display", Georgia, serif`;
  g.fillStyle = '#f7f4ec'; g.fillRect(x, y, pw, ph); g.fillStyle = '#17150f'; g.textAlign = 'center';
  g.font = serif(pw * .115); g.fillText(read('.cv-mast') || 'The Lion’s Pride', w / 2, y + ph * .13, pw * .88); g.fillRect(x + pw * .06, y + ph * .16, pw * .88, 2); g.fillRect(x + pw * .06, y + ph * .166, pw * .88, 1);
  g.font = serif(pw * .44); g.fillText(card.dataset.number, w / 2, y + ph * .53, pw * .8);
  g.font = `600 ${Math.max(13, pw * .042)}px Pretendard Variable, Pretendard, sans-serif`; g.fillText(read('.issue-info > span'), w / 2, y + ph * .62);
  if (logo.complete && logo.naturalWidth) { const lw = pw * .2, lh = lw * logo.naturalHeight / logo.naturalWidth; g.filter = 'brightness(0)'; g.drawImage(logo, w / 2 - lw / 2, y + ph * .72, lw, lh); g.filter = 'none'; }
  return c;
}

const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width && r.bottom > 40 && r.top < innerHeight - 40; };

// Hand over from the canvas to the real window underneath it.
const settle = () => { const c = $('.pw-roar'); c.style.opacity = 0; c.animate([{ opacity: 1 }, { opacity: 0 }], 160); };

export async function open(card, { source, point, push = true } = {}) {
  if (current) return; if (!dialog) build();
  const number = Number(card.dataset.number), link = card.href, label = `${card.querySelector('.issue-info strong')?.textContent || 'No.' + number} · ${card.querySelector('.issue-info span')?.textContent || ''}`;
  const state = current = { number, card, x: 0, y: 0, cover: source || card.querySelector('.cover'), busy: true };
  const win = $('.pw-win'), body = $('.pw-body'); win.style.translate = ''; win.classList.remove('is-ready');
  $('.pw-title').textContent = label; $('a.pw-btn').href = link; dialog.setAttribute('aria-label', label);
  const frame = document.createElement('iframe'); frame.title = `${label} 신문`; frame.allow = 'fullscreen'; frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.onload = () => frame.classList.add('is-loaded'); frame.src = previewUrl(link);
  body.querySelector('iframe')?.remove(); body.append(frame);
  const width = document.documentElement.clientWidth;
  if (roar && !reduce.matches) try {
    const r = state.cover.getBoundingClientRect(), on = visible(state.cover);
    state.origin = point || (on ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 });
    roar.capture(); state.roar = true;
  } catch (error) { console.warn('Page picture failed:', error.message); }
  dialog.classList.toggle('is-plain', !state.roar);
  dialog.showModal(); document.documentElement.classList.add('pw-lock'); document.documentElement.style.setProperty('--pw-gap', innerWidth - width + 'px');
  if (push) history.pushState({ issue: number }, '', `#issue-${number}`);
  requestAnimationFrame(() => dialog.classList.add('is-open'));
  const area = win.getBoundingClientRect(), face = drawFace(card, area.width, area.height);
  if (state.roar) await roar.play(face, area, state.origin, true);
  win.classList.add('is-ready'); if (state.roar) settle(); state.busy = false; $('.pw-close').focus({ preventScroll: true });
  if (state.closeSoon) close(state.closeSoon);
}

export async function close(options = { back: true }) {
  const state = current; if (!state) return;
  if (state.busy) { state.closeSoon = options; return; }
  state.busy = state.closing = true; const win = $('.pw-win');
  // The picture is reusable only while the page behind has the same size.
  if (state.roar && roar.view.w === innerWidth && roar.view.h === innerHeight && !reduce.matches) {
    const run = roar.play($('.pw-face'), win.getBoundingClientRect(), state.origin, false);
    requestAnimationFrame(() => requestAnimationFrame(() => { win.classList.remove('is-ready'); dialog.classList.remove('is-open'); })); await run;
  } else { win.classList.remove('is-ready'); dialog.classList.remove('is-open'); await new Promise(r => setTimeout(r, reduce.matches ? 0 : 250)); }
  $('.pw-body iframe')?.remove(); $('.pw-roar').style.opacity = 0;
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
    open(card, { source: visible(hero) ? hero : undefined, point: e.detail ? { x: e.clientX, y: e.clientY } : null });
  });
  addEventListener('popstate', () => { const n = fromHash(); if (!n) close({ back: false }); else if (!current && cardOf(n)) open(cardOf(n), { push: false }); });
  const card = cardOf(fromHash()); if (card) { card.scrollIntoView({ block: 'center', behavior: 'instant' }); open(card, { push: false }); }
}
