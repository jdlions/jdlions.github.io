// Shared checklists (new school year, handover) and a plain readiness summary.
// Nothing here changes members, articles or files.
import {currentCohorts} from '../../assets/js/shared/student-identity.js';
const fail=message=>Object.assign(new Error(message),{status:400,code:'invalid_check'});

export async function operationsOverview(db,env,now=new Date()){
  const ended=Math.min(...currentCohorts(now));
  const [checks,row]=await Promise.all([
    db.prepare('SELECT id,checked_at FROM operation_checks').all(),
    db.prepare(`SELECT
      (SELECT count(*) FROM members WHERE role='teacher' AND active=1) admins,
      (SELECT count(*) FROM members WHERE role='student' AND active=1 AND cohort>=?) students,
      (SELECT count(*) FROM members WHERE role='student' AND active=1 AND cohort<?) ended,
      (SELECT count(*) FROM members WHERE role='student' AND active=1 AND google_sub IS NULL) neverLoggedIn,
      (SELECT enabled FROM member_signup_code WHERE id=1) signupEnabled,
      (SELECT updated_at FROM member_signup_code WHERE id=1) signupUpdatedAt,
      (SELECT count(*) FROM editorial_editors WHERE trim(name)<>'') editors,
      (SELECT started_at FROM editorial_locks WHERE ended_at IS NULL ORDER BY started_at LIMIT 1) lockStartedAt,
      (SELECT owner_name FROM editorial_locks WHERE ended_at IS NULL ORDER BY started_at LIMIT 1) lockOwner,
      (SELECT count(*) FROM assignment_campaigns WHERE status='active') activeCampaigns,
      (SELECT count(*) FROM articles WHERE status IN ('submitted','reviewing')) waitingReview,
      (SELECT max(created_at) FROM photos WHERE is_deleted=0) lastPhotoAt,
      (SELECT count(*) FROM student_activity_events WHERE outcome='server_error' AND occurred_at>=?) serverErrors`)
      .bind(ended,ended,new Date(now.getTime()-30*86400000).toISOString()).first()
  ]);
  return {
    now:now.toISOString(),
    checks:Object.fromEntries((checks.results||[]).map(c=>[c.id,c.checked_at])),
    status:{...row,signupEnabled:Boolean(row?.signupEnabled)},
    photoFolderUrl:env.DRIVE_UPLOAD_FOLDER_ID?`https://drive.google.com/drive/folders/${encodeURIComponent(env.DRIVE_UPLOAD_FOLDER_ID)}`:''
  };
}

export async function setOperationCheck(db,input,now=new Date()){
  const id=String(input?.id||'');
  if(!/^(year|handover)-20\d{2}:[a-z0-9-]{1,40}$/.test(id)||typeof input.done!=='boolean')throw fail('체크 항목을 확인해 주세요.');
  if(input.done)await db.prepare('INSERT INTO operation_checks(id,checked_at) VALUES(?,?) ON CONFLICT(id) DO NOTHING').bind(id,now.toISOString()).run();
  else await db.prepare('DELETE FROM operation_checks WHERE id=?').bind(id).run();
  return {id,done:input.done};
}
