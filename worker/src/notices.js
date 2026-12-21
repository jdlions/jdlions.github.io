// Notices: admin posts, every member reads, read receipts per member.
// Shared to KakaoTalk group chats from the browser (no server push).

export const NOTICE_KINDS = ['notice', 'deadline', 'photo'];
const fail = (message, status = 400, code = 'invalid_notice') => Object.assign(new Error(message), { status, code });

export function validateNotice(input = {}, { partial = false } = {}) {
  const out = {};
  if (!partial || 'title' in input) {
    const title = String(input.title ?? '').trim();
    if (!title || title.length > 80) throw fail('공지 제목은 1~80자로 입력해 주세요.');
    out.title = title;
  }
  if (!partial || 'body' in input) {
    const body = String(input.body ?? '').replace(/\r\n/g, '\n').trim();
    if (body.length > 4000) throw fail('공지 내용은 4000자 이하로 입력해 주세요.');
    out.body = body;
  }
  if (!partial || 'kind' in input) {
    const kind = String(input.kind || 'notice');
    if (!NOTICE_KINDS.includes(kind)) throw fail('공지 종류를 확인해 주세요.');
    out.kind = kind;
  }
  if (!partial || 'pinned' in input) out.pinned = input.pinned === true || input.pinned === 1 || input.pinned === 'true' ? 1 : 0;
  if (!partial || 'dueAt' in input) {
    const raw = input.dueAt;
    if (raw === null || raw === undefined || raw === '') out.dueAt = null;
    else {
      const date = new Date(String(raw));
      if (Number.isNaN(date.getTime())) throw fail('마감 시간을 확인해 주세요.');
      out.dueAt = date.toISOString();
    }
  }
  return out;
}

export async function readNoticeJson(request) {
  const raw = await request.text();
  try {
    if (raw.length > 16000) throw Error();
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error();
    return value;
  } catch { throw fail('요청 형식을 확인해 주세요.', 400, 'invalid_request'); }
}

const activeStudents = `SELECT COUNT(*) FROM members WHERE role='student' AND active=1`;

function toClient(row, admin) {
  const notice = {
    id: row.id, title: row.title, body: row.body, kind: row.kind, pinned: Boolean(row.pinned),
    dueAt: row.due_at || null, createdAt: row.created_at, updatedAt: row.updated_at,
    authorName: row.author_name || '편집부', read: Boolean(row.read_at), readAt: row.read_at || null,
  };
  if (admin) { notice.readCount = Number(row.read_count || 0); notice.memberCount = Number(row.member_count || 0); }
  return notice;
}

export async function listNotices(db, viewer, { limit = 50 } = {}) {
  const admin = viewer.role === 'admin';
  const size = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const sql = `SELECT n.*, m.name AS author_name,
      (SELECT r.read_at FROM notice_reads r WHERE r.notice_id=n.id AND r.member_id=?) AS read_at
      ${admin ? `, (SELECT COUNT(*) FROM notice_reads r JOIN members rm ON rm.id=r.member_id WHERE r.notice_id=n.id AND rm.role='student' AND rm.active=1) AS read_count, (${activeStudents}) AS member_count` : ''}
    FROM notices n LEFT JOIN members m ON m.id=n.created_by_member_id
    WHERE n.deleted_at IS NULL
    ORDER BY n.pinned DESC, n.created_at DESC, n.id DESC LIMIT ?`;
  const { results } = await db.prepare(sql).bind(viewer.memberId || '', size).all();
  return results.map(row => toClient(row, admin));
}

export async function getNotice(db, id, viewer) {
  const admin = viewer.role === 'admin';
  const row = await db.prepare(`SELECT n.*, m.name AS author_name,
      (SELECT r.read_at FROM notice_reads r WHERE r.notice_id=n.id AND r.member_id=?) AS read_at
      ${admin ? `, (SELECT COUNT(*) FROM notice_reads r JOIN members rm ON rm.id=r.member_id WHERE r.notice_id=n.id AND rm.role='student' AND rm.active=1) AS read_count, (${activeStudents}) AS member_count` : ''}
    FROM notices n LEFT JOIN members m ON m.id=n.created_by_member_id WHERE n.id=? AND n.deleted_at IS NULL`).bind(viewer.memberId || '', id).first();
  if (!row) throw fail('공지를 찾을 수 없습니다.', 404, 'notice_not_found');
  return toClient(row, admin);
}

export async function createNotice(db, input, viewer, now = new Date().toISOString()) {
  const notice = validateNotice(input);
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO notices(id,title,body,kind,pinned,due_at,created_by_member_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)`)
    .bind(id, notice.title, notice.body, notice.kind, notice.pinned, notice.dueAt, viewer.memberId || '', now, now).run();
  // The author has obviously read their own notice.
  if (viewer.memberId) await db.prepare('INSERT OR IGNORE INTO notice_reads(notice_id,member_id,read_at) VALUES(?,?,?)').bind(id, viewer.memberId, now).run();
  return getNotice(db, id, viewer);
}

export async function updateNotice(db, id, input, viewer, now = new Date().toISOString()) {
  const patch = validateNotice(input, { partial: true });
  const columns = { title: 'title', body: 'body', kind: 'kind', pinned: 'pinned', dueAt: 'due_at' };
  const keys = Object.keys(patch);
  if (!keys.length) return getNotice(db, id, viewer);
  const result = await db.prepare(`UPDATE notices SET ${keys.map(k => columns[k] + '=?').join(',')}, updated_at=? WHERE id=? AND deleted_at IS NULL`)
    .bind(...keys.map(k => patch[k]), now, id).run();
  if (!(result.meta?.changes ?? result.changes)) throw fail('공지를 찾을 수 없습니다.', 404, 'notice_not_found');
  return getNotice(db, id, viewer);
}

export async function deleteNotice(db, id, viewer, now = new Date().toISOString()) {
  // Soft delete keeps the record and its read receipts.
  const result = await db.prepare('UPDATE notices SET deleted_at=?, deleted_by_member_id=? WHERE id=? AND deleted_at IS NULL').bind(now, viewer.memberId || '', id).run();
  if (!(result.meta?.changes ?? result.changes)) throw fail('공지를 찾을 수 없습니다.', 404, 'notice_not_found');
  return { id, deleted: true };
}

export async function markNoticeRead(db, id, viewer, now = new Date().toISOString()) {
  if (!viewer.memberId) throw fail('회원 정보를 확인할 수 없습니다.', 403, 'member_required');
  const exists = await db.prepare('SELECT 1 FROM notices WHERE id=? AND deleted_at IS NULL').bind(id).first();
  if (!exists) throw fail('공지를 찾을 수 없습니다.', 404, 'notice_not_found');
  await db.prepare('INSERT OR IGNORE INTO notice_reads(notice_id,member_id,read_at) VALUES(?,?,?)').bind(id, viewer.memberId, now).run();
  return { id, read: true };
}

export async function noticeReaders(db, id) {
  const exists = await db.prepare('SELECT 1 FROM notices WHERE id=? AND deleted_at IS NULL').bind(id).first();
  if (!exists) throw fail('공지를 찾을 수 없습니다.', 404, 'notice_not_found');
  const { results } = await db.prepare(`SELECT m.id, m.name, m.student_number, r.read_at FROM members m
    LEFT JOIN notice_reads r ON r.member_id=m.id AND r.notice_id=?
    WHERE m.role='student' AND m.active=1 ORDER BY r.read_at IS NULL DESC, m.student_number, m.name`).bind(id).all();
  const rows = results.map(r => ({ memberId: r.id, name: r.name, studentNumber: r.student_number || '', readAt: r.read_at || null }));
  return { read: rows.filter(r => r.readAt), unread: rows.filter(r => !r.readAt) };
}

export async function unreadNoticeCount(db, viewer) {
  const row = await db.prepare(`SELECT COUNT(*) n FROM notices n WHERE n.deleted_at IS NULL
    AND NOT EXISTS(SELECT 1 FROM notice_reads r WHERE r.notice_id=n.id AND r.member_id=?)`).bind(viewer.memberId || '').first();
  return Number(row?.n || 0);
}

export async function unreadNoticeSummary(db, viewer, limit = 3) {
  const { results } = await db.prepare(`SELECT n.id, n.title, n.kind, m.name AS author_name FROM notices n LEFT JOIN members m ON m.id=n.created_by_member_id
    WHERE n.deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM notice_reads r WHERE r.notice_id=n.id AND r.member_id=?)
    ORDER BY n.pinned DESC, n.created_at DESC LIMIT ?`).bind(viewer.memberId || '', limit).all();
  return results.map(r => ({ id: r.id, title: r.title, kind: r.kind, authorName: r.author_name || '편집부' }));
}
