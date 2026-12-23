import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { enforceRateLimit, enforceBodySize, requestCost, clientAddress, assertImageSignature, MAX_JSON_BYTES } from '../src/rate-limit.js';
import worker from '../src/index.js';

const limiter = allowed => { const calls = []; return { calls, limit: async input => { calls.push(input); return { success: allowed }; } }; };

test('rate limiter blocks with 429, fails open when missing or broken', async () => {
  await enforceRateLimit(undefined, 'k');
  await enforceRateLimit({ limit: async () => { throw new Error('down'); } }, 'k');
  const ok = limiter(true); await enforceRateLimit(ok, 'member:a', 5); assert.deepEqual(ok.calls, [{ key: 'member:a', delta: 5 }]);
  await assert.rejects(enforceRateLimit(limiter(false), 'member:a'), e => e.status === 429 && e.code === 'rate_limited');
});

test('writes and uploads cost more than reads', () => {
  const r = method => new Request('https://x/api', { method });
  assert.equal(requestCost(r('GET'), '/api/notices'), 1);
  assert.equal(requestCost(r('PATCH'), '/api/native/articles/a'), 5);
  assert.equal(requestCost(r('POST'), '/api/photos/upload'), 20);
  assert.equal(requestCost(r('POST'), '/api/native/articles/a/import'), 20);
});

test('client address trusts Vercel header only behind the PrideDesk proxy', () => {
  const req = new Request('https://x/', { headers: { 'x-real-ip': '1.1.1.1', 'CF-Connecting-IP': '2.2.2.2' } });
  assert.equal(clientAddress(req, { PRIDEDESK_REQUEST: true }), '1.1.1.1');
  assert.equal(clientAddress(req, {}), '2.2.2.2');
});

test('oversized bodies are rejected before parsing', () => {
  const big = type => new Request('https://x/api', { method: 'POST', headers: { 'content-type': type, 'content-length': String(MAX_JSON_BYTES + 1) }, body: 'x' });
  assert.throws(() => enforceBodySize(big('application/json')), e => e.status === 413);
  enforceBodySize(big('multipart/form-data; boundary=a'));
  enforceBodySize(new Request('https://x/api'));
});

test('photo signature must match declared image type', async () => {
  const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])], 'a.png', { type: 'image/png' });
  const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])], 'a.jpg', { type: 'image/jpeg' });
  const webp = new File([new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')], 'a.webp', { type: 'image/webp' });
  for (const f of [png, jpeg, webp]) await assertImageSignature(f);
  const fake = new File(['<html><script>alert(1)</script></html>'], 'x.png', { type: 'image/png' });
  await assert.rejects(assertImageSignature(fake), e => e.status === 400 && e.code === 'invalid_photo');
});

test('worker returns 429 with Retry-After when the auth budget is spent', async () => {
  const response = await worker.fetch(new Request('https://lions-pride-editorial-api.editor-936.workers.dev/api/session'), { AUTH_LIMITER: limiter(false) }, {});
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '60');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
});

test('production config declares the three rate limit bindings', () => {
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  for (const name of ['API_LIMITER', 'AUTH_LIMITER', 'PUBLIC_LIMITER']) assert.match(toml, new RegExp(`name = "${name}"`));
});
