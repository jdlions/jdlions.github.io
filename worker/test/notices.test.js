import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { memberDatabase, memberToken } from './member-fixture.js';
import { SESSION_COOKIE } from '../src/security.js';
import { validateNotice } from '../src/notices.js';

async function fixture(t) {
  const f = memberDatabase();
  t.after(() => f.sql.close());
  const env = { DB: f.db, SESSION_SECRET: 'notice-test' };
  const cookies = {};
  for (const role of ['admin', 'student']) cookies[role] = await memberToken(env, { sub: role, accessToken: 't', exp: Date.now() + 60000 }, role);
  const send = (path, method = 'GET', body, role = 'admin', headers = {}) => worker.fetch(new Request('https://local.test' + path, {
    method, headers: { Cookie: SESSION_COOKIE + '=' + cookies[role], Origin: 'https://local.test', 'X-Editorial-CSRF': '1', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }), env);
  return { ...f, send };
}

test('notice validation trims, bounds and normalises fields', () => {
  assert.deepEqual(validateNotice({ title: ' 마감 ', body: 'a\r\nb', kind: 'deadline', pinned: true, dueAt: '2026-12-24T09:00:00+09:00' }),
    { title: '마감', body: 'a\nb', kind: 'deadline', pinned: 1, dueAt: '2026-12-24T00:00:00.000Z' });
  assert.throws(() => validateNotice({ title: '' }), e => e.code === 'invalid_notice');
  assert.throws(() => validateNotice({ title: 'x'.repeat(81) }), e => e.code === 'invalid_notice');
  assert.throws(() => validateNotice({ title: 'x', kind: 'spam' }), e => e.code === 'invalid_notice');
  assert.throws(() => validateNotice({ title: 'x', dueAt: 'not a date' }), e => e.code === 'invalid_notice');
});

test('admin posts, edits and soft-deletes notices; students read and receipts count', async t => {
  const f = await fixture(t);
  const created = await f.send('/api/notices', 'POST', { title: '사진 제출 마감', body: '금요일까지 PrideDesk로 올려 주세요.', kind: 'photo', pinned: true });
  assert.equal(created.status, 201);
  const notice = await created.json();
  assert.equal(notice.pinned, true);
  assert.equal(notice.read, true, 'author has read their own notice');

  assert.equal((await f.send('/api/notices', 'POST', { title: 'x' }, 'student')).status, 403);
  assert.equal((await f.send('/api/notices/' + notice.id, 'PATCH', { title: 'y' }, 'student')).status, 403);
  assert.equal((await f.send('/api/notices/' + notice.id, 'DELETE', null, 'student')).status, 403);
  assert.equal((await f.send('/api/notices/' + notice.id + '/readers', 'GET', null, 'student')).status, 403);

  const studentList = await (await f.send('/api/notices', 'GET', null, 'student')).json();
  assert.equal(studentList.length, 1);
  assert.equal(studentList[0].read, false);
  assert.equal(studentList[0].readCount, undefined, 'students do not see read stats');
  assert.equal((await (await f.send('/api/notices/unread-count', 'GET', null, 'student')).json()).count, 1);
  const sessionUser = (await (await f.send('/api/session', 'GET', null, 'student')).json()).user;
  assert.equal(sessionUser.unreadNotices, 1);
  assert.deepEqual(sessionUser.unreadNoticeList, [{ id: notice.id, title: '사진 제출 마감', kind: 'photo', authorName: sessionUser.unreadNoticeList[0].authorName }]);

  assert.equal((await f.send('/api/notices/' + notice.id + '/read', 'POST', null, 'student')).status, 200);
  assert.equal((await f.send('/api/notices/' + notice.id + '/read', 'POST', null, 'student')).status, 200, 'idempotent');
  assert.equal((await (await f.send('/api/notices/unread-count', 'GET', null, 'student')).json()).count, 0);

  const adminView = (await (await f.send('/api/notices')).json())[0];
  assert.equal(adminView.readCount, 1);
  assert(adminView.memberCount >= 1);
  const readers = await (await f.send('/api/notices/' + notice.id + '/readers')).json();
  assert.equal(readers.read.length, 1);

  const edited = await (await f.send('/api/notices/' + notice.id, 'PATCH', { title: '사진 제출 마감 (연장)', pinned: false })).json();
  assert.equal(edited.title, '사진 제출 마감 (연장)');
  assert.equal(edited.pinned, false);
  assert.equal(edited.body, '금요일까지 PrideDesk로 올려 주세요.');

  assert.equal((await f.send('/api/notices/' + notice.id, 'DELETE')).status, 200);
  assert.equal((await (await f.send('/api/notices', 'GET', null, 'student')).json()).length, 0);
  assert.equal((await f.send('/api/notices/' + notice.id + '/read', 'POST', null, 'student')).status, 404);
  assert.equal((await f.send('/api/notices/' + notice.id, 'DELETE')).status, 404);
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM notices').get().n, 1, 'soft delete keeps the row');
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM notice_reads').get().n, 2, 'receipts are kept');
});

test('notice mutations require CSRF and same origin', async t => {
  const f = await fixture(t);
  for (const headers of [{ Origin: 'https://evil.test' }, { 'X-Editorial-CSRF': '' }, { Cookie: '' }])
    assert([401, 403].includes((await f.send('/api/notices', 'POST', { title: 'x' }, 'admin', headers)).status));
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM notices').get().n, 0);
});
