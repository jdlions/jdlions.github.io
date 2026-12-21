import { STANDALONE_ISSUES, TAGS_COLUMN, insertTagStatements } from './photo-tags.js';
import {assignmentTargetsSql,isMemberRecipient,resolveMemberAssignments} from './member-assignments.js';
import {draftSummary} from '../../assets/js/shared/article-preview.js';
export function summarizeArticle(article){

  const {draftHtml,editorDraftHtml,studentFeedback,internalNote,currentStudentRevisionId,currentEditorRevisionId,...metadata}=article;
  return {...metadata,...draftSummary(draftHtml)};
}
const now = () => new Date().toISOString();
const parseNativeArticle = row => row && ({
  id:row.id, issueId:row.issue_id, studentId:row.student_id, articleType:row.article_type,
  titleKo:row.title_ko, titleEn:row.title_en, status:row.status, draftHtml:row.draft_html,
  editorDraftHtml:row.editor_draft_html, currentStudentRevisionId:row.current_student_revision_id,
  currentEditorRevisionId:row.current_editor_revision_id, createdAt:row.created_at,
  updatedAt:row.updated_at, submittedAt:row.submitted_at,
  studentFeedback:row.student_feedback || '', internalNote:row.internal_note || '',
  assignmentInstanceId:row.assignment_instance_id || null, assignmentSlotId:row.assignment_slot_id || null,
  campaignId:row.campaign_id || null, assignmentName:row.assignment_name || '', slotName:row.slot_name || '',
  assignmentDueAt:row.assignment_due_at || null, slotDueAt:row.slot_due_at || null, minCharacters:row.min_characters??null,maxCharacters:row.max_characters??null
});
const pendingRecipientCount = `(SELECT COUNT(*) FROM member_assignment_targets mt JOIN members m ON m.id=mt.member_id WHERE mt.campaign_id=c.id AND mt.assigned_at IS NOT NULL AND m.google_sub IS NULL) pendingRecipientCount`;
const parseCampaign = row => row && ({pendingRecipientCount:Number(row.pendingRecipientCount||0),id:row.id,name:row.name,year:row.year,issueLabel:row.issue_label,issueId:row.issue_id,instructions:row.instructions,startsAt:row.starts_at,dueAt:row.due_at,status:row.status,audienceMode:row.audience_mode,distributedAt:row.distributed_at,createdAt:row.created_at,updatedAt:row.updated_at,minCharacters:row.min_characters??null,maxCharacters:row.max_characters??null});
const parseSlot = row => row && ({id:row.id,campaignId:row.campaign_id,articleType:row.article_type,displayName:row.display_name,required:Boolean(row.required),quantity:row.quantity,dueAt:row.due_at,instructions:row.instructions,position:row.position});

export class D1EditorialRepository {
  constructor(db) { this.db = db; }
  async createPhoto(input) { const id=crypto.randomUUID(), timestamp=now(); const insert=this.db.prepare('INSERT INTO photos(id,issue_id,article_submission_id,article_id,student_google_id,drive_file_id,filename,mime_type,byte_size,caption,photographer,source_type,rights_confirmed,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,input.issueId,input.articleSubmissionId,input.articleId||null,input.studentGoogleId,input.driveFileId,input.filename,input.mimeType,input.byteSize,input.caption,input.photographer,input.sourceType,input.rightsConfirmed?1:0,'unreviewed',timestamp,timestamp); if(input.tags?.length){await this.db.batch([insert,...insertTagStatements(this.db,id,input.tags,timestamp)]);}else{await insert.run();} return this.getPhoto(id); }
  async listPhotos(studentId) { let q=`SELECT p.*, ${TAGS_COLUMN} FROM photos p WHERE p.is_deleted=0 AND (p.article_id IS NOT NULL OR p.issue_id IN ('${STANDALONE_ISSUES.join("','")}'))`,args=[];if(studentId){q+=' AND p.student_google_id=?';args.push(studentId);}q+=' ORDER BY p.created_at DESC';return (await this.db.prepare(q).bind(...args).all()).results; }
  async getPhoto(id,includeDeleted=false) { return this.db.prepare(`SELECT p.*, ${TAGS_COLUMN} FROM photos p WHERE p.id=?`+(includeDeleted?'':' AND p.is_deleted=0')).bind(id).first(); }
  async listPhotoTrash(){return (await this.db.prepare(`SELECT p.*,m.name deletedByName,r.name restoredByName,COALESCE(s.student_number||' ','')||s.name studentName FROM photos p LEFT JOIN members m ON m.id=p.deleted_by_member_id LEFT JOIN members r ON r.id=p.restored_by_member_id LEFT JOIN members s ON s.google_sub=p.student_google_id WHERE p.is_deleted=1 ORDER BY p.deleted_at DESC,p.id DESC`).all()).results;}
  async changePhotoDeletion(id,actor,deleted){
    const timestamp=now();
    const fields=deleted?'is_deleted=1,deleted_at=?,deleted_by_member_id=?':'is_deleted=0,restored_at=?,restored_by_member_id=?';
    await this.db.prepare(`UPDATE photos SET ${fields} WHERE id=? AND is_deleted=?`).bind(timestamp,actor,id,deleted?0:1).run();
    const row=await this.getPhoto(id,true);if(!row)throw Object.assign(new Error('Photo not found.'),{status:404,code:'photo_not_found'});return row;
  }
  async trashPhoto(id,actor){return this.changePhotoDeletion(id,actor,true);}
  async restorePhoto(id,actor){return this.changePhotoDeletion(id,actor,false);}
  async updatePhotoStatus(id,status){await this.db.prepare('UPDATE photos SET status=?,updated_at=? WHERE id=? AND is_deleted=0').bind(status,now(),id).run();const row=await this.getPhoto(id);if(!row)throw Object.assign(new Error('Photo not found.'),{status:404,code:'photo_not_found'});return row;}
  articleSelect(){return `SELECT a.*,f.student_feedback,f.internal_note,asi.id assignment_instance_id,asi.slot_id assignment_slot_id,asi.campaign_id,c.name assignment_name,s.display_name slot_name,c.due_at assignment_due_at,s.due_at slot_due_at,c.min_characters,c.max_characters FROM articles a LEFT JOIN article_feedback f ON f.article_id=a.id LEFT JOIN assignment_slot_instances asi ON asi.article_id=a.id LEFT JOIN assignment_campaigns c ON c.id=asi.campaign_id LEFT JOIN assignment_slots s ON s.id=asi.slot_id`;}
  async listNativeArticles(studentId,summary=false) { let q=this.articleSelect(); if(summary)q=q.replace('a.*,f.student_feedback,f.internal_note','a.id,a.issue_id,a.student_id,a.article_type,a.title_ko,a.title_en,a.status,a.draft_html,a.created_at,a.updated_at,a.submitted_at').replace(' LEFT JOIN article_feedback f ON f.article_id=a.id',''); const args=[]; if(studentId){q+=' WHERE a.student_id=?';args.push(studentId);} q+=' ORDER BY a.updated_at DESC'; return (await this.db.prepare(q).bind(...args).all()).results.map(row=>summary?summarizeArticle(parseNativeArticle(row)):parseNativeArticle(row)); }
  async getNativeArticle(id) { return parseNativeArticle(await this.db.prepare(`${this.articleSelect()} WHERE a.id=?`).bind(id).first()); }
  async deleteNativeArticle(id) {
    if(!await this.getNativeArticle(id))throw Object.assign(new Error('Article not found.'),{status:404,code:'article_not_found'});
    // Atomic deletion; preserve assignment rows and all external Drive files.
    // Legacy article_edits belong to Classroom submissions, not native articles.
    await this.db.batch([
      this.db.prepare('UPDATE assignment_slot_instances SET article_id=NULL WHERE article_id=?').bind(id),
      this.db.prepare('DELETE FROM photos WHERE article_id=?').bind(id),
      this.db.prepare('DELETE FROM article_feedback WHERE article_id=?').bind(id),
      this.db.prepare('DELETE FROM article_revisions WHERE article_id=?').bind(id),
      this.db.prepare('DELETE FROM articles WHERE id=?').bind(id)
    ]);
    return {id,deleted:true};
  }
  async createNativeArticle(input, studentId) { const id=crypto.randomUUID(),timestamp=now(); await this.db.prepare(`INSERT INTO articles(id,issue_id,student_id,article_type,title_ko,title_en,status,draft_html,created_at,updated_at) VALUES(?,?,?,?,?,?,'draft',?,?,?)`).bind(id,input.issueId||null,studentId,input.articleType,input.titleKo,input.titleEn,input.contentHtml||'',timestamp,timestamp).run(); return this.getNativeArticle(id); }
  async saveStudentDraft(id,input) { await this.db.prepare(`UPDATE articles SET article_type=?,title_ko=?,title_en=?,draft_html=?,updated_at=? WHERE id=? AND status IN ('draft','revision_requested')`).bind(input.articleType,input.titleKo,input.titleEn,input.contentHtml,now(),id).run(); return this.getNativeArticle(id); }
  async importStudentDraft(article,contentHtml,actorId) { const revisionId=await this.addRevision(article,actorId,'student','import',contentHtml);await this.db.prepare(`UPDATE articles SET draft_html=?,current_student_revision_id=?,updated_at=? WHERE id=?`).bind(contentHtml,revisionId,now(),article.id).run();return this.getNativeArticle(article.id); }
  async addRevision(article,actorId,role,kind,contentHtml) { const id=crypto.randomUUID(),timestamp=now(); const count=await this.db.prepare('SELECT COALESCE(MAX(revision_number),0)+1 n FROM article_revisions WHERE article_id=?').bind(article.id).first(); await this.db.prepare(`INSERT INTO article_revisions(id,article_id,author_user_id,author_role,revision_kind,title_ko,title_en,content_html,revision_number,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(id,article.id,actorId,role,kind,article.titleKo,article.titleEn,contentHtml,Number(count.n),timestamp).run(); return id; }
  async submitNativeArticle(article,actorId) {
    const revisionId=crypto.randomUUID(),timestamp=now();
    await this.db.batch([
      this.db.prepare(`INSERT INTO article_revisions(id,article_id,author_user_id,author_role,revision_kind,title_ko,title_en,content_html,revision_number,created_at) SELECT ?,a.id,?,'student',?,a.title_ko,a.title_en,a.draft_html,COALESCE((SELECT MAX(revision_number) FROM article_revisions WHERE article_id=a.id),0)+1,? FROM articles a LEFT JOIN assignment_slot_instances i ON i.article_id=a.id LEFT JOIN assignment_campaigns c ON c.id=i.campaign_id WHERE a.id=? AND a.draft_html=? AND a.status=? AND c.min_characters IS ? AND c.max_characters IS ? AND (c.status IS NULL OR c.status<>'closed')`).bind(revisionId,actorId,article.status==='revision_requested'?'resubmission':'submission',timestamp,article.id,article.draftHtml,article.status,article.minCharacters??null,article.maxCharacters??null),
      this.db.prepare(`UPDATE articles SET status='submitted',current_student_revision_id=?,submitted_at=?,updated_at=? WHERE id=? AND EXISTS(SELECT 1 FROM article_revisions WHERE id=?)`).bind(revisionId,timestamp,timestamp,article.id,revisionId)
    ]);
    const result=await this.getNativeArticle(article.id);
    if(result?.currentStudentRevisionId!==revisionId)throw Object.assign(new Error('본문이나 과제 기준이 변경되었습니다. 새로고침 후 다시 제출해 주세요.'),{status:409,code:'stale_submission'});
    return result;
  }
  async saveEditorDraft(article,input,actorId) { const content=input.contentHtml; const revisionId=input.checkpoint ? await this.addRevision({...article,titleKo:input.titleKo||article.titleKo,titleEn:input.titleEn||article.titleEn},actorId,'admin','editor_save',content) : null; await this.db.batch([this.db.prepare(`UPDATE articles SET title_ko=?,title_en=?,editor_draft_html=?,current_editor_revision_id=COALESCE(?,current_editor_revision_id),updated_at=? WHERE id=?`).bind(input.titleKo||article.titleKo,input.titleEn||article.titleEn,content,revisionId,now(),article.id),this.db.prepare(`INSERT INTO article_feedback(article_id,student_feedback,internal_note,updated_by_user_id,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(article_id) DO UPDATE SET student_feedback=excluded.student_feedback,internal_note=excluded.internal_note,updated_by_user_id=excluded.updated_by_user_id,updated_at=excluded.updated_at`).bind(article.id,input.studentFeedback||'',input.internalNote||'',actorId,now())]); return this.getNativeArticle(article.id); }
  async setNativeStatus(article,status,actorId) { let revisionId=null; if(['approved','scheduled','revision_requested'].includes(status)) revisionId=await this.addRevision(article,actorId,'admin','status_change',article.editorDraftHtml||article.draftHtml); await this.db.prepare(`UPDATE articles SET status=?,current_editor_revision_id=COALESCE(?,current_editor_revision_id),updated_at=? WHERE id=?`).bind(status,revisionId,now(),article.id).run(); return this.getNativeArticle(article.id); }
  async listRevisions(articleId) { return (await this.db.prepare(`SELECT id,article_id articleId,author_role authorRole,revision_kind revisionKind,title_ko titleKo,title_en titleEn,content_html contentHtml,revision_number revisionNumber,created_at createdAt FROM article_revisions WHERE article_id=? ORDER BY revision_number DESC`).bind(articleId).all()).results; }
  async createCampaign(input,actorId){const id=crypto.randomUUID(),timestamp=now();const slots=input.slots.map((slot,index)=>({id:crypto.randomUUID(),...slot,position:index}));await this.db.batch([this.db.prepare(`INSERT INTO assignment_campaigns(id,name,year,issue_label,issue_id,instructions,starts_at,due_at,status,audience_mode,created_by_user_id,created_at,updated_at,min_characters,max_characters) VALUES(?,?,?,?,?,?,?,?,'draft',?,?,?,?,?,?)`).bind(id,input.name,input.year,input.issueLabel,input.issueId,input.instructions,input.startsAt,input.dueAt,input.audienceMode,actorId,timestamp,timestamp,input.minCharacters??null,input.maxCharacters??null),...slots.map(slot=>this.db.prepare(`INSERT INTO assignment_slots(id,campaign_id,article_type,display_name,required,quantity,due_at,instructions,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(slot.id,id,slot.articleType,slot.displayName,slot.required?1:0,slot.quantity,slot.dueAt,slot.instructions,slot.position,timestamp,timestamp)),...input.recipientStudentIds.map(studentId=>isMemberRecipient(studentId)?this.db.prepare('INSERT INTO member_assignment_targets(campaign_id,member_id) VALUES(?,?)').bind(id,studentId.slice(7)):this.db.prepare('INSERT INTO assignment_targets(campaign_id,student_id) VALUES(?,?)').bind(id,studentId))]);return this.getCampaign(id);}
  async getCampaign(id){const campaign=parseCampaign(await this.db.prepare(`SELECT c.*,${pendingRecipientCount} FROM assignment_campaigns c WHERE c.id=?`).bind(id).first());if(!campaign)return null;campaign.slots=(await this.db.prepare('SELECT * FROM assignment_slots WHERE campaign_id=? ORDER BY position,id').bind(id).all()).results.map(parseSlot);campaign.recipientStudentIds=(await this.db.prepare(`SELECT student_id FROM (${assignmentTargetsSql}) WHERE campaign_id=?`).bind(id).all()).results.map(x=>x.student_id);return campaign;}
  async listCampaigns(studentId){
    const where=studentId?' WHERE EXISTS (SELECT 1 FROM assignment_recipients r WHERE r.campaign_id=c.id AND r.student_id=?)':'',args=studentId?[studentId]:[];
    const campaigns=(await this.db.prepare(`SELECT c.*,${studentId?'0 pendingRecipientCount':pendingRecipientCount} FROM assignment_campaigns c`+where+' ORDER BY c.created_at DESC').bind(...args).all()).results.map(parseCampaign);
    if(!campaigns.length)return [];
    const [slots,targets]=await Promise.all([
      this.db.prepare('SELECT s.* FROM assignment_slots s JOIN assignment_campaigns c ON c.id=s.campaign_id'+where+' ORDER BY s.position,s.id').bind(...args).all(),
      studentId ? Promise.resolve({results:[]}) : this.db.prepare(`SELECT t.campaign_id,t.student_id FROM (${assignmentTargetsSql}) t JOIN assignment_campaigns c ON c.id=t.campaign_id`+where+' ORDER BY t.campaign_id,t.student_id').bind(...args).all()
    ]);
    const byId=new Map(campaigns.map(c=>[c.id,Object.assign(c,{slots:[],recipientStudentIds:[]})]));
    for(const slot of slots.results)byId.get(slot.campaign_id)?.slots.push(parseSlot(slot));
    for(const target of targets.results)byId.get(target.campaign_id)?.recipientStudentIds.push(target.student_id);
    return campaigns;
  }
  async updateCampaign(id,input){const timestamp=now();await this.db.prepare(`UPDATE assignment_campaigns SET name=?,year=?,issue_label=?,issue_id=?,instructions=?,starts_at=?,due_at=?,status=?,updated_at=?,min_characters=?,max_characters=? WHERE id=?`).bind(input.name,input.year,input.issueLabel,input.issueId,input.instructions,input.startsAt,input.dueAt,input.status,timestamp,input.minCharacters??null,input.maxCharacters??null,id).run();return this.getCampaign(id);}
  async assignmentDeletionSummary(id){
    const campaign=await this.getCampaign(id);
    if(!campaign)throw Object.assign(new Error('Assignment not found.'),{status:404,code:'assignment_not_found'});
    const counts=await this.db.prepare('SELECT COUNT(*) instanceCount,COUNT(a.id) articleCount,COALESCE(SUM(CASE WHEN a.submitted_at IS NOT NULL THEN 1 ELSE 0 END),0) submissionCount FROM assignment_slot_instances asi LEFT JOIN articles a ON a.id=asi.article_id WHERE asi.campaign_id=?').bind(id).first();
    return {id,name:campaign.name,instanceCount:Number(counts.instanceCount),articleCount:Number(counts.articleCount),submissionCount:Number(counts.submissionCount),mode:'preserve_articles'};
  }
  async deleteCampaign(id){
    await this.assignmentDeletionSummary(id);
    // Atomic batch removes only outward links to independent articles.
    await this.db.batch([
      this.db.prepare('DELETE FROM assignment_slot_instances WHERE campaign_id=?').bind(id),
      this.db.prepare('DELETE FROM assignment_recipients WHERE campaign_id=?').bind(id),
      this.db.prepare('DELETE FROM assignment_targets WHERE campaign_id=?').bind(id),
      this.db.prepare('DELETE FROM assignment_slots WHERE campaign_id=?').bind(id),
      this.db.prepare('DELETE FROM assignment_campaigns WHERE id=?').bind(id)
    ]);
    return {id,deleted:true,mode:'preserve_articles'};
  }
  async distributeCampaign(campaign,students){const timestamp=now(),statements=[];for(const student of students){if(student.memberId){statements.push(this.db.prepare(`INSERT INTO member_assignment_targets(campaign_id,member_id,assigned_at) SELECT ?,id,? FROM members WHERE id=? AND active=1 AND role='student' ON CONFLICT(campaign_id,member_id) DO UPDATE SET assigned_at=COALESCE(member_assignment_targets.assigned_at,excluded.assigned_at)`).bind(campaign.id,timestamp,student.memberId),...resolveMemberAssignments(this.db,student.memberId));continue;}statements.push(this.db.prepare(`INSERT INTO assignment_recipients(campaign_id,student_id,student_name,assigned_at) VALUES(?,?,?,?) ON CONFLICT(campaign_id,student_id) DO UPDATE SET student_name=excluded.student_name`).bind(campaign.id,student.id,student.name||'',timestamp));for(const slot of campaign.slots)for(let ordinal=1;ordinal<=slot.quantity;ordinal++)statements.push(this.db.prepare(`INSERT OR IGNORE INTO assignment_slot_instances(id,campaign_id,slot_id,student_id,ordinal,created_at,updated_at) VALUES(?,?,?,?,?,?,?)`).bind(crypto.randomUUID(),campaign.id,slot.id,student.id,ordinal,timestamp,timestamp));}statements.push(this.db.prepare(`UPDATE assignment_campaigns SET status='active',distributed_at=COALESCE(distributed_at,?),updated_at=? WHERE id=?`).bind(timestamp,timestamp,campaign.id));if(statements.length)await this.db.batch(statements);return this.getCampaign(campaign.id);}
  async listAssignments(studentId){let q=`SELECT asi.id,asi.campaign_id campaignId,asi.slot_id slotId,asi.student_id studentId,r.student_name studentName,asi.ordinal,asi.article_id articleId,c.name campaignName,c.year,c.issue_label issueLabel,c.instructions campaignInstructions,c.starts_at startsAt,c.due_at campaignDueAt,c.status campaignStatus,s.article_type articleType,s.display_name slotName,s.required,s.due_at slotDueAt,s.instructions slotInstructions,a.status articleStatus,a.updated_at articleUpdatedAt FROM assignment_slot_instances asi JOIN assignment_campaigns c ON c.id=asi.campaign_id JOIN assignment_slots s ON s.id=asi.slot_id JOIN assignment_recipients r ON r.campaign_id=asi.campaign_id AND r.student_id=asi.student_id LEFT JOIN articles a ON a.id=asi.article_id`;const args=[];if(studentId){q+=' WHERE asi.student_id=?';args.push(studentId);}q+=' ORDER BY c.due_at IS NULL,c.due_at,s.position,asi.ordinal';return (await this.db.prepare(q).bind(...args).all()).results;}
  async getAssignmentInstance(id){return this.db.prepare(`SELECT asi.*,c.status campaign_status,c.issue_id,s.article_type,s.display_name,s.instructions,s.due_at,c.due_at campaign_due_at FROM assignment_slot_instances asi JOIN assignment_campaigns c ON c.id=asi.campaign_id JOIN assignment_slots s ON s.id=asi.slot_id WHERE asi.id=?`).bind(id).first();}
  async createArticleForAssignment(instance,studentId){if(instance.article_id)return this.getNativeArticle(instance.article_id);const id=`assignment-${instance.id}`,timestamp=now(),title=instance.display_name+(instance.ordinal>1?` ${instance.ordinal}`:'');await this.db.batch([this.db.prepare(`INSERT OR IGNORE INTO articles(id,issue_id,student_id,article_type,title_ko,title_en,status,draft_html,created_at,updated_at) SELECT ?,?,?,?,?,?,'draft','',?,? WHERE EXISTS (SELECT 1 FROM assignment_slot_instances WHERE id=?)`).bind(id,instance.issue_id||null,studentId,instance.article_type,title,'',timestamp,timestamp,instance.id),this.db.prepare(`UPDATE assignment_slot_instances SET article_id=?,updated_at=? WHERE id=? AND article_id IS NULL`).bind(id,timestamp,instance.id)]);const refreshed=await this.getAssignmentInstance(instance.id);if(!refreshed)throw Object.assign(new Error('Assignment not found.'),{status:404,code:'assignment_not_found'});return this.getNativeArticle(refreshed.article_id);}
}

export function repository(env) {
  if (!env.DB) throw Object.assign(new Error('D1 binding DB is required for production persistence.'), { status: 503, code: 'database_unconfigured' });
  return new D1EditorialRepository(env.DB);
}
