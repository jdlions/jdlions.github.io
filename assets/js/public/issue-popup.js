// Opens an issue in a small window on the page instead of a new tab. The cover
// lifts off, breaks into tiles that flip over in a wave from the pointer, and
// the tiles become the window that holds the Google Drive viewer.
import { normalizeDriveFileUrl } from '../shared/issue-publication.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const SPRING = 'cubic-bezier(.2,1.15,.3,1)', SMOOTH = 'cubic-bezier(.6,0,.2,1)';
const cardOf = n => document.querySelector(`.issue[data-number="${n}"]`);
const fromHash = () => Number(location.hash.match(/^#issue-(\d+)$/)?.[1]) || null;
let dialog, current = null;
const $ = s => dialog.querySelector(s);

function previewUrl(link) {
  const { fileId, url } = normalizeDriveFileUrl(link), key = new URL(url).searchParams.get('resourcekey');
  return `https://drive.google.com/file/d/${fileId}/preview${key ? `?resourcekey=${encodeURIComponent(key)}` : ''}`;
}

const SKIN = '<div class="pw-skin"><img src="./assets/images/public-logo.webp" alt=""></div>';
function build() {
  dialog = document.createElement('dialog'); dialog.className = 'pw';
  dialog.innerHTML = `<div class="pw-dim"></div><section class="pw-win">${SKIN}
    <header class="pw-bar"><strong class="pw-title"></strong><a class="pw-btn" target="_blank" rel="noopener noreferrer">새 탭에서 열기</a><button type="button" class="pw-btn pw-close" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
    <div class="pw-body"><p class="pw-wait" role="status">신문을 불러오는 중…</p></div></section><div class="pw-stage" aria-hidden="true"></div>`;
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

// Tiles cover the window's final rectangle. Front = the cover stretched to that
// size (so at scale 0 it matches the card exactly), back = the empty window.
function tiles(cover, coverRect, win) {
  const stage = $('.pw-stage'), W = win.width, H = win.height;
  Object.assign(stage.style, { left: win.left + 'px', top: win.top + 'px', width: W + 'px', height: H + 'px' });
  const cols = W < 600 ? 4 : 8, rows = W < 600 ? 7 : 6, front = cover.cloneNode(true);
  front.removeAttribute('style'); front.classList.add('pw-cover');
  const cw = cover.offsetWidth, ch = cover.offsetHeight;
  // The clone leaves its card, so pin what depended on it (percent padding, hidden parts).
  front.style.padding = getComputedStyle(cover).padding;
  [...cover.children].forEach((n, i) => { const c = getComputedStyle(n); front.children[i].style.cssText += `;display:${c.display};font-size:${c.fontSize}`; });
  Object.assign(front.style, { width: cw + 'px', height: ch + 'px', transform: `scale(${W / cw},${H / ch})` });
  const skin = document.createElement('div'); skin.innerHTML = SKIN;
  const list = [];
  stage.replaceChildren();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = Math.round(W * c / cols), y = Math.round(H * r / rows), w = Math.round(W * (c + 1) / cols) - x, h = Math.round(H * (r + 1) / rows) - y;
    const tile = document.createElement('div'); tile.className = 'pw-tile';
    tile.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    for (const [cls, node] of [['pw-front', front], ['pw-back', skin.firstElementChild]]) {
      const face = document.createElement('div'); face.className = 'pw-face ' + cls;
      const slice = document.createElement('div'); slice.className = 'pw-slice'; slice.style.cssText = `left:${-x}px;top:${-y}px;width:${W}px;height:${H}px`;
      slice.append(node.cloneNode(true)); face.append(slice); tile.append(face);
    }
    stage.append(tile); list.push({ tile, u: (c + .5) / cols, v: (r + .5) / rows });
  }
  const at = { x: coverRect.left + coverRect.width / 2 - win.left - W / 2, y: coverRect.top + coverRect.height / 2 - win.top - H / 2, sx: coverRect.width / W, sy: coverRect.height / H };
  return { stage, list, at };
}

function flight({ stage, list, at }, origin, opening) {
  const small = `perspective(1600px) translate3d(${at.x}px,${at.y}px,0) rotateX(0deg) rotateY(0deg) scale(${at.sx},${at.sy})`;
  const lift = `perspective(1600px) translate3d(${at.x * .55}px,${at.y * .55}px,240px) rotateX(16deg) rotateY(${at.x > 0 ? 24 : -24}deg) scale(${(at.sx + 1) / 2.3},${(at.sy + 1) / 2.3})`;
  const full = 'perspective(1600px) translate3d(0px,0px,0) rotateX(0deg) rotateY(0deg) scale(1,1)';
  const dir = opening ? 'normal' : 'reverse', T = opening ? 1 : .72;
  const runs = [stage.animate([{ transform: small, easing: SMOOTH }, { transform: lift, offset: .42, easing: 'cubic-bezier(.2,.8,.2,1)' }, { transform: full }], { duration: 1050 * T, direction: dir, fill: 'both' })];
  const far = Math.max(...list.map(t => Math.hypot(t.u - origin.u, t.v - origin.v)));
  for (const { tile, u, v } of list) {
    const dx = u - origin.u, dy = v - origin.v, d = Math.hypot(dx, dy) / far;
    const axis = `${(-dy || .01).toFixed(3)},${(dx || .01).toFixed(3)},0`, z = 90 + 150 * (1 - d);
    // Same half-turn on the back face, so the window side ends up upright.
    tile.lastElementChild.style.transform = `rotate3d(${axis},180deg)`;
    // Closing plays the same keyframes backwards, so the delays mirror too.
    const wait = opening ? 260 + d * 560 : (1 - d) * 330;
    runs.push(tile.animate([
      { transform: `translate3d(0,0,0) rotate3d(${axis},0deg)`, easing: 'cubic-bezier(.5,0,.7,.6)' },
      { transform: `translate3d(${dx * 60}px,${dy * 60}px,${z}px) rotate3d(${axis},95deg)`, offset: .45, easing: opening ? SPRING : 'ease-out' },
      { transform: `translate3d(0,0,0) rotate3d(${axis},180deg)` }
    ], { duration: 700 * T, delay: wait * T, direction: dir, fill: 'both' }));
    // A gold glint runs across the wave as each tile comes round.
    runs.push(tile.lastElementChild.animate([{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0 }], { duration: 760 * T, delay: wait * T, direction: dir, fill: 'both', pseudoElement: '::after' }));
  }
  return Promise.all(runs.map(a => a.finished));
}

// The neighbours are pushed away by the lift-off and settle back.
function shockwave(source, rect) {
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  document.querySelectorAll('.issue:not([hidden])').forEach(card => {
    const r = card.getBoundingClientRect(); if (card.contains(source) || r.bottom < 0 || r.top > innerHeight) return;
    const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy, d = Math.hypot(dx, dy) || 1, push = 5200 / (d + 90);
    card.animate([{ transform: 'none' }, { transform: `perspective(700px) translate3d(${dx / d * push}px,${dy / d * push}px,-${push * 2}px) rotateX(${-dy / d * 16}deg) rotateY(${dx / d * 16}deg)`, offset: .35 }, { transform: 'none' }], { duration: 900, delay: d * .28, easing: 'ease-out' });
  });
}

const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width && r.bottom > 40 && r.top < innerHeight - 40; };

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
  dialog.showModal(); document.documentElement.classList.add('pw-lock'); document.documentElement.style.setProperty('--pw-gap', innerWidth - width + 'px');
  if (push) history.pushState({ issue: number }, '', `#issue-${number}`);
  requestAnimationFrame(() => dialog.classList.add('is-open'));
  if (!reduce.matches && visible(state.cover)) {
    const rect = state.cover.getBoundingClientRect(), w = win.getBoundingClientRect();
    state.origin = point ? { u: Math.min(1, Math.max(0, (point.x - rect.left) / rect.width)), v: Math.min(1, Math.max(0, (point.y - rect.top) / rect.height)) } : { u: .5, v: .5 };
    const set = tiles(state.cover, rect, w); state.cover.style.visibility = 'hidden'; shockwave(state.cover, rect);
    await flight(set, state.origin, true);
  }
  win.classList.add('is-ready'); $('.pw-stage').replaceChildren(); state.busy = false; $('.pw-close').focus({ preventScroll: true });
  if (state.closeSoon) close(state.closeSoon);
}

export async function close(options = { back: true }) {
  const state = current; if (!state) return;
  if (state.busy) { state.closeSoon = options; return; }
  state.busy = true; const win = $('.pw-win');
  dialog.classList.remove('is-open');
  if (!reduce.matches && state.origin && visible(state.cover)) {
    const set = tiles(state.cover, state.cover.getBoundingClientRect(), win.getBoundingClientRect());
    const run = flight(set, state.origin, false); win.classList.remove('is-ready'); await run;
  } else { win.classList.remove('is-ready'); await new Promise(r => setTimeout(r, reduce.matches ? 0 : 250)); }
  state.cover.style.visibility = ''; $('.pw-body iframe')?.remove(); $('.pw-stage').replaceChildren();
  dialog.close(); document.documentElement.classList.remove('pw-lock'); current = null;
  if (options.back && fromHash()) { if (history.state?.issue) history.back(); else history.replaceState(null, '', location.pathname + location.search); }
  state.card.focus({ preventScroll: true });
}

export function initPopup() {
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
