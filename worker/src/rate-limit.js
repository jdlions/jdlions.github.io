// Request budgets against automated scanners (e.g. AI pentest agents that fire
// thousands of requests a minute). Uses Cloudflare Workers Rate Limiting
// bindings declared in wrangler.toml. Missing bindings (tests, local dev) fail
// open so a misconfiguration can never lock members out.

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export const MAX_JSON_BYTES = 2 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export function clientAddress(request, env) {
  // Behind the Vercel rewrite every request arrives from Vercel's egress, so
  // the visitor's address comes from the header Vercel sets. Direct Worker
  // requests use Cloudflare's own value, which a client cannot forge.
  const forwarded = env.PRIDEDESK_REQUEST ? (request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]) : null;
  return String(forwarded || request.headers.get('CF-Connecting-IP') || 'unknown').trim().slice(0, 64);
}

// Weighted cost: reads are cheap, writes and uploads drain the budget faster.
export function requestCost(request, pathname) {
  if (request.method === 'GET' || request.method === 'HEAD') return 1;
  if (pathname === '/api/photos/upload' || /\/import$/.test(pathname)) return 20;
  return WRITE_METHODS.has(request.method) ? 5 : 1;
}

export function rateLimited(scope) {
  return Object.assign(new Error('요청이 너무 많습니다. 1분 뒤에 다시 시도해 주세요.'), { status: 429, code: 'rate_limited', scope });
}

export async function enforceRateLimit(binding, key, delta = 1, scope = 'api') {
  if (!binding?.limit) return;
  let outcome;
  try { outcome = await binding.limit({ key, delta }); }
  catch { console.warn(JSON.stringify({ code: 'rate_limit_unavailable', scope })); return; }
  if (outcome && outcome.success === false) {
    console.warn(JSON.stringify({ code: 'rate_limited', scope }));
    throw rateLimited(scope);
  }
}

// Reject oversized bodies before any parsing so a single request cannot pin
// CPU or memory. Multipart uploads (photos, .docx) get the larger ceiling.
export function enforceBodySize(request) {
  if (!WRITE_METHODS.has(request.method)) return;
  const length = Number(request.headers.get('content-length') || 0);
  const type = String(request.headers.get('content-type') || '').toLowerCase();
  const limit = type.startsWith('multipart/form-data') ? MAX_UPLOAD_BYTES : MAX_JSON_BYTES;
  if (Number.isFinite(length) && length > limit) throw Object.assign(new Error('요청 크기가 너무 큽니다.'), { status: 413, code: 'payload_too_large' });
}

const signatures = {
  'image/jpeg': bytes => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  'image/png': bytes => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b),
  'image/webp': bytes => String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
};

// The browser-declared MIME type is client controlled; confirm the file really
// starts like the image format it claims before it reaches Drive.
export async function assertImageSignature(file) {
  const check = signatures[file?.type];
  const bytes = check ? new Uint8Array(await file.slice(0, 12).arrayBuffer()) : null;
  if (!check || bytes.length < 12 || !check(bytes)) throw Object.assign(new Error('JPEG, PNG, WebP 사진 파일만 올릴 수 있어요.'), { status: 400, code: 'invalid_photo' });
}
