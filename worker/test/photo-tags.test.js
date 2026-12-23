import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { memberDatabase, memberToken } from './member-fixture.js';
import { SESSION_COOKIE } from '../src/security.js';
import { normalizeTags, photoTags, tagCounts, photoLibrary } from '../src/photo-tags.js';

const pixel = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);

async function fixture(t) {
  const f = memberDatabase();
  t.after(() => f.sql.close());
  const env = { DB: f.db, SESSION_SECRET: 'photo-tags-test', GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret', DRIVE_UPLOAD_FOLDER_ID: 'private-folder' };
  const cookies = {};
  for (const role of ['admin', 'student']) cookies[role] = await memberToken(env, { sub: role, accessToken: role + '-token', exp: Date.now() + 60000 }, role);
  const send = (path, method = 'GET', body, role = 'student', headers = {}) => worker.fetch(new Request('https://local.test' + path, {
    method,
    headers: { Cookie: SESSION_COOKIE + '=' + cookies[role], Origin: 'https://local.test', 'X-Editorial-CSRF': '1', ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
  }), env);
  let serial = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    if (String(url).includes('/upload/')) return Response.json({ id: 'drive-' + (++serial), name: 'photo.png', size: '4', mimeType: 'image/png' });
    return Response.json({ id: 'private-folder', mimeType: 'application/vnd.google-apps.folder', capabilities: { canAddChildren: true } });
  });
  return { ...f, env, send };
}

function upload(fields) {
  const form = new FormData();
  form.set('file', new File([pixel], 'photo.png', { type: 'image/png' }));
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

test('normalizeTags trims #, de-duplicates, and rejects unsafe or excessive tags', () => {
  assert.deepEqual(normalizeTags('#박람회, 120주년 #박람회'), ['박람회', '120주년']);
  assert.deepEqual(normalizeTags('["#체육 대회", "표지후보"]'), ['체육대회', '표지후보']);
  assert.deepEqual(normalizeTags(null), []);
  assert.throws(() => normalizeTags(['<script>']), e => e.code === 'invalid_tag');
  assert.throws(() => normalizeTags(['a'.repeat(21)]), e => e.code === 'invalid_tag');
  assert.throws(() => normalizeTags(Array.from({ length: 11 }, (_, i) => 'tag' + i)), e => e.code === 'too_many_tags');
});

test('legacy school/feature photos read as tags without changing stored rows', () => {
  assert.deepEqual(photoTags({ issue_id: 'student-photo:school', tags_joined: null }), ['학교']);
  assert.deepEqual(photoTags({ issue_id: 'student-photo:feature', tags_joined: '120주년' }), ['피처', '120주년']);
  assert.deepEqual(photoTags({ issue_id: 'student-photo:tagged', tags_joined: null }), []);
});

test('students upload with tags only: no type, no rights checkbox; tags are stored with the photo', async t => {
  const f = await fixture(t);
  const res = await f.send('/api/photos/upload', 'POST', upload({ tags: '["박람회","120주년"]', caption: '부스 현장' }));
  assert.equal(res.status, 201);
  const photo = await res.json();
  assert.equal(photo.issue_id, 'student-photo:tagged');
  assert.deepEqual(photo.tags, ['120주년', '박람회']);
  assert.equal(photo.tags_joined, undefined);
  const mine = await (await f.send('/api/photos')).json();
  assert.equal(mine.length, 1);
  assert.deepEqual(mine[0].tags, ['120주년', '박람회']);
  // A photo with no tags at all is still accepted.
  assert.equal((await f.send('/api/photos/upload', 'POST', upload({}))).status, 201);
  // Old clients that still send a type keep working.
  const legacy = await (await f.send('/api/photos/upload', 'POST', upload({ photoType: 'school', copyright: 'true' }))).json();
  assert.equal(legacy.issue_id, 'student-photo:school');
  assert.deepEqual(legacy.tags, ['학교']);
  assert.equal((await f.send('/api/photos/upload', 'POST', upload({ tags: '<bad>' }))).status, 400);
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM photos').get().n, 3);
});

test('admin library filters by tag, legacy tag, untagged and text; bulk tag edits respect trash', async t => {
  const f = await fixture(t);
  const a = await (await f.send('/api/photos/upload', 'POST', upload({ tags: '박람회', caption: 'AI 부스' }))).json();
  const b = await (await f.send('/api/photos/upload', 'POST', upload({ photoType: 'feature' }))).json();
  const c = await (await f.send('/api/photos/upload', 'POST', upload({}))).json();

  const all = await (await f.send('/api/admin/photo-library', 'GET', null, 'admin')).json();
  assert.equal(all.photos.length, 3);
  const byTag = await (await f.send('/api/admin/photo-library?tag=' + encodeURIComponent('#박람회'), 'GET', null, 'admin')).json();
  assert.deepEqual(byTag.photos.map(p => p.id), [a.id]);
  const legacy = await (await f.send('/api/admin/photo-library?tag=' + encodeURIComponent('피처'), 'GET', null, 'admin')).json();
  assert.deepEqual(legacy.photos.map(p => p.id), [b.id]);
  const untagged = await (await f.send('/api/admin/photo-library?untagged=1', 'GET', null, 'admin')).json();
  assert.deepEqual(untagged.photos.map(p => p.id), [c.id]);
  const text = await (await f.send('/api/admin/photo-library?q=' + encodeURIComponent('AI'), 'GET', null, 'admin')).json();
  assert.deepEqual(text.photos.map(p => p.id), [a.id]);
  assert.equal((await f.send('/api/admin/photo-library', 'GET', null, 'student')).status, 403);

  assert.equal((await f.send('/api/admin/photo-tags', 'POST', { photoIds: [b.id, c.id], add: ['표지후보'] }, 'admin')).status, 200);
  assert.equal((await f.send('/api/admin/photo-tags', 'POST', { photoIds: [a.id], remove: ['박람회'] }, 'admin')).status, 200);
  const counts = Object.fromEntries((await tagCounts(f.db)).map(r => [r.tag, r.count]));
  assert.deepEqual(counts, { 표지후보: 2, 피처: 1 });
  assert.equal((await f.send('/api/admin/photo-tags', 'POST', { photoIds: [a.id], add: ['x'] }, 'student')).status, 403);
  assert.equal((await f.send('/api/admin/photo-tags', 'POST', { photoIds: ['missing'], add: ['x'] }, 'admin')).status, 404);

  // Trashed photos drop out of the library and cannot be re-tagged.
  f.sql.prepare('UPDATE photos SET is_deleted=1 WHERE id=?').run(b.id);
  assert.equal((await photoLibrary(f.db, { tag: '표지후보' })).photos.length, 1);
  assert.equal((await f.send('/api/admin/photo-tags', 'POST', { photoIds: [b.id], add: ['x'] }, 'admin')).status, 404);
  const suggestions = await (await f.send('/api/photo-tags')).json();
  assert.deepEqual(suggestions, [{ tag: '표지후보', count: 1 }]);
});
