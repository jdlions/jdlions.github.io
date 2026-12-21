import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../../assets/css/editorial-liquid-glass.css', import.meta.url), 'utf8');
const loginCss = await readFile(new URL('../../assets/css/editorial-login.css', import.meta.url), 'utf8');
const login = await readFile(new URL('../../login/index.html', import.meta.url), 'utf8');
const shell = await readFile(new URL('../../assets/js/shared/shell.js', import.meta.url), 'utf8');

test('editorial shell and login use official PrideDesk artwork instead of a placeholder', () => {
  assert.match(css, /brand-lockup::before\{content:none;display:none/);
  assert.match(login, /pridedesk-logo-dark-gold\.webp/);
  assert.doesNotMatch(login, />PD<\/span>/);
  assert.match(login, /editorial-liquid-glass\.css/);
  assert.match(shell, /editorial-liquid-glass\.css/);
});

test('PrideDesk 2026 theme uses flat solid surfaces instead of blurred glass', () => {
  assert.match(css, /--panel:#11121b/);
  assert.match(css, /\.panel,\.modal-card\{[^}]*background:var\(--panel\)[^}]*backdrop-filter:none/);
  assert.match(css, /\.btn-primary\{[^}]*background:var\(--gold\)/);
  assert.match(css, /\.side-nav \.is-active\{[^}]*background:rgba\(255,255,255,\.07\)/);
  assert.doesNotMatch(css, /mix-blend-mode:screen/);
});

test('theme palette stays near-black and warm gold without decorative blue casts', () => {
  assert.match(css, /--bg:#07080f/);
  assert.match(css, /--gold:#c9a84c/);
  assert.match(css, /--gold-bright:#e6c976/);
  assert.doesNotMatch(css, /#06101f|#0a1a2f|#071321|rgba\(40,112,185|rgba\(61,131,199/);
  assert.match(css, /--blue:#9cc6ff/); // Functional status colour remains available.
});

test('responsive, reduced-motion, forced-colour and focus-visible states remain explicit', () => {
  assert.match(css, /@media\s*\(max-width:\s*768px\)/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /@media\s*\(forced-colors:\s*active\)/);
  assert.match(css, /button:focus-visible[^}]*outline:2px solid var\(--gold-bright\)/);
});

test('login keeps PrideDesk auth content in a responsive hero and compact sign-in card', () => {
  assert.match(login, /class="login-header"/);
  assert.match(login, /class="login-layout"/);
  assert.match(login, /class="login-hero"/);
  assert.match(login, /class="login-card"/);
  assert.match(login, /pridedesk-logo-dark-gold\.webp/);
  assert.match(login, /The Lion's Pride Editorial Workspace/);
  assert.match(login, /data-google-login/);
  assert.match(login, /assets\/js\/auth\/login-app\.js/);
  assert.match(loginCss, /grid-template-columns:\s*minmax\(0, 1\.25fr\) minmax\(360px, \.75fr\)/);
  assert.match(loginCss, /@media \(max-width: 900px\)[\s\S]*grid-template-columns:\s*1fr/);
  assert.match(loginCss, /#07080f/);
  assert.match(loginCss, /#0c0d18/);
  assert.doesNotMatch(loginCss, /cyan|purple|#00ffff|#0ff\b/i);
});
