// Photo tags
// ----------
// Students tag photos freely ("#박람회", "#120주년") instead of choosing a
// school/feature type. Tags live in the photo_tags table. Photos uploaded
// before tags existed keep their old type in photos.issue_id, and that type is
// shown as a tag ("학교" / "피처") when reading, so old data never changes.

export const TAGGED_ISSUE = 'student-photo:tagged';
export const STANDALONE_ISSUES = ['student-photo:school', 'student-photo:feature', TAGGED_ISSUE];
export const LEGACY_TAG = { 'student-photo:school': '학교', 'student-photo:feature': '피처' };

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 20;
const SEPARATOR = String.fromCharCode(31);

const badRequest = (message, code) => Object.assign(new Error(message), { status: 400, code });

// Accepts a JSON array or a comma/space separated string. Leading '#' is
// optional. Returns a de-duplicated list in the order the student typed it.
export function normalizeTags(input) {
  let raw = input;
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (text.startsWith('[')) {
      try { raw = JSON.parse(text); } catch { throw badRequest('태그 형식을 확인해 주세요.', 'invalid_tags'); }
    } else {
      raw = text.split(/[,\s]+/);
    }
  }
  if (raw == null) raw = [];
  if (!Array.isArray(raw)) throw badRequest('태그 형식을 확인해 주세요.', 'invalid_tags');
  const tags = [];
  for (const value of raw) {
    const tag = String(value ?? '').trim().replace(/^#+/, '').replace(/\s+/g, '');
    if (!tag) continue;
    if (tag.length > MAX_TAG_LENGTH || /[\x00-\x1f\x7f<>"'`]/.test(tag)) throw badRequest(`태그는 ${MAX_TAG_LENGTH}자 이하로, 기호 없이 입력해 주세요.`, 'invalid_tag');
    if (!tags.includes(tag)) tags.push(tag);
  }
  if (tags.length > MAX_TAGS) throw badRequest(`태그는 ${MAX_TAGS}개까지 달 수 있어요.`, 'too_many_tags');
  return tags;
}

// SQL expression returning every tag of photo alias `p`, joined by SEPARATOR.
export const TAGS_COLUMN = `(SELECT group_concat(t.tag, char(31)) FROM photo_tags t WHERE t.photo_id = p.id) AS tags_joined`;

// Combines stored tags with the legacy school/feature type.
export function photoTags(row) {
  const stored = (row.tags_joined ? String(row.tags_joined).split(SEPARATOR) : (Array.isArray(row.tags) ? [...row.tags] : []))
    .sort((a, b) => a.localeCompare(b, 'ko'));
  const legacy = LEGACY_TAG[row.issue_id ?? row.issueId];
  return legacy && !stored.includes(legacy) ? [legacy, ...stored] : stored;
}

export function insertTagStatements(db, photoId, tags, timestamp) {
  return tags.map(tag => db.prepare('INSERT OR IGNORE INTO photo_tags(photo_id, tag, created_at) VALUES(?,?,?)').bind(photoId, tag, timestamp));
}

// Admin: add and/or remove tags on several photos at once.
export async function editPhotoTags(db, { photoIds, add = [], remove = [] }) {
  if (!Array.isArray(photoIds) || !photoIds.length || photoIds.length > 200 || photoIds.some(id => typeof id !== 'string' || !id || id.length > 100)) throw badRequest('사진을 선택해 주세요.', 'invalid_photos');
  const toAdd = normalizeTags(add), toRemove = normalizeTags(remove);
  if (!toAdd.length && !toRemove.length) throw badRequest('추가하거나 뺄 태그를 입력해 주세요.', 'invalid_tags');
  const timestamp = new Date().toISOString();
  const statements = [];
  for (const id of photoIds) {
    statements.push(...insertTagStatements(db, id, toAdd, timestamp));
    for (const tag of toRemove) statements.push(db.prepare('DELETE FROM photo_tags WHERE photo_id=? AND tag=?').bind(id, tag));
  }
  // Only tag rows for photos that exist and are not in the trash are kept.
  const placeholders = photoIds.map(() => '?').join(',');
  const live = (await db.prepare(`SELECT id FROM photos WHERE is_deleted=0 AND id IN (${placeholders})`).bind(...photoIds).all()).results.map(r => r.id);
  if (live.length !== new Set(photoIds).size) throw Object.assign(new Error('일부 사진을 찾을 수 없어요. 새로고침해 주세요.'), { status: 404, code: 'photo_not_found' });
  await db.batch(statements);
  return { updated: live.length };
}

const LIBRARY_SCOPE = `p.is_deleted=0 AND (p.article_id IS NOT NULL OR p.issue_id IN ('${STANDALONE_ISSUES.join("','")}'))`;

// Every tag in use, most used first, including the legacy school/feature tags.
export async function tagCounts(db) {
  const { results } = await db.prepare(`
    SELECT tag, count(*) AS count FROM (
      SELECT t.tag AS tag, p.id FROM photo_tags t JOIN photos p ON p.id = t.photo_id WHERE ${LIBRARY_SCOPE}
      UNION
      SELECT CASE p.issue_id WHEN 'student-photo:school' THEN '학교' ELSE '피처' END, p.id
        FROM photos p WHERE ${LIBRARY_SCOPE} AND p.issue_id IN ('student-photo:school','student-photo:feature')
    ) GROUP BY tag ORDER BY count DESC, tag LIMIT 60`).all();
  return results.map(r => ({ tag: r.tag, count: Number(r.count) }));
}

// Admin photo library: every photo, newest first, optionally narrowed by tag,
// by "no tag", or by a text query on caption, filename or uploader name.
export async function photoLibrary(db, { tag = '', untagged = false, q = '', limit = 60, offset = 0 } = {}) {
  const where = [LIBRARY_SCOPE], args = [];
  if (tag) {
    const [clean] = normalizeTags([tag]);
    const legacy = Object.entries(LEGACY_TAG).find(([, name]) => name === clean)?.[0];
    where.push(`(EXISTS(SELECT 1 FROM photo_tags t WHERE t.photo_id=p.id AND t.tag=?)${legacy ? ' OR p.issue_id=?' : ''})`);
    args.push(clean, ...(legacy ? [legacy] : []));
  }
  if (untagged) where.push(`p.issue_id='${TAGGED_ISSUE}' AND NOT EXISTS(SELECT 1 FROM photo_tags t WHERE t.photo_id=p.id)`);
  const text = String(q || '').trim().slice(0, 60);
  if (text) {
    where.push(`(p.caption LIKE ? OR p.filename LIKE ? OR m.name LIKE ?)`);
    const like = `%${text.replace(/[%_\\]/g, c => '\\' + c)}%`;
    args.push(like, like, like);
  }
  const size = Math.min(Math.max(Number(limit) || 60, 1), 120), skip = Math.max(Number(offset) || 0, 0);
  const sql = `SELECT p.*, ${TAGS_COLUMN}, m.name AS student_name, m.student_number AS student_number
    FROM photos p LEFT JOIN members m ON m.google_sub = p.student_google_id
    WHERE ${where.join(' AND ')} ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`;
  const { results } = await db.prepare(sql.replace(/LIKE \?/g, "LIKE ? ESCAPE '\\'")).bind(...args, size + 1, skip).all();
  return { photos: results.slice(0, size), hasMore: results.length > size, offset: skip };
}
