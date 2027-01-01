import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {operationsOverview,setOperationCheck} from '../src/operations.js';
const wrap=sql=>({prepare(q){const s=sql.prepare(q);let args=[];const o={bind(...a){args=a;return o;},first:async()=>s.get(...args)||null,all:async()=>({results:s.all(...args)}),run:async()=>s.run(...args)};return o;}});
function setup(){const sql=new DatabaseSync(':memory:');for(const f of readdirSync(new URL('../migrations/',import.meta.url)).filter(x=>x.endsWith('.sql')).sort())sql.exec(readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));return {sql,db:wrap(sql)};}
const member=(sql,id,role,cohort)=>{if(cohort)sql.prepare("INSERT OR IGNORE INTO member_cohorts VALUES(?,'2026')").run(cohort);sql.prepare("INSERT INTO members(id,email,name,role,student_number,cohort,created_at,updated_at,changed_by) VALUES(?,?,?,?,?,?,'2026','2026','t')").run(id,`${id}@joongdong.hs.kr`,id,role,cohort?'1'+String(1000+Number(id.slice(1))):null,cohort);};

test('overview counts admins, current members and ended cohorts by school year',async()=>{
  const {sql,db}=setup(),base=await operationsOverview(db,{},new Date('2027-03-02T00:00:00Z'));
  member(sql,'s1','student',37);member(sql,'s2','student',36);member(sql,'s3','student',35);member(sql,'t4','teacher',null);
  const march=await operationsOverview(db,{DRIVE_UPLOAD_FOLDER_ID:'abc'},new Date('2027-03-02T00:00:00Z'));
  assert.equal(march.status.students-base.status.students,2);assert.equal(march.status.ended-base.status.ended,1);assert.equal(march.status.admins-base.status.admins,1);
  assert.equal(march.photoFolderUrl,'https://drive.google.com/drive/folders/abc');
  const feb=await operationsOverview(db,{},new Date('2027-02-20T00:00:00Z'));assert.equal(feb.status.ended-base.status.ended,0);
});
test('checks are shared, idempotent and reject unknown ids',async()=>{
  const {db}=setup();await setOperationCheck(db,{id:'year-2027:code',done:true});await setOperationCheck(db,{id:'year-2027:code',done:true});
  assert.ok((await operationsOverview(db,{})).checks['year-2027:code']);
  await setOperationCheck(db,{id:'year-2027:code',done:false});assert.deepEqual((await operationsOverview(db,{})).checks,{});
  for(const bad of [{id:'x',done:true},{id:'year-2027:code'},{id:"year-2027:'--",done:true},null])await assert.rejects(setOperationCheck(db,bad),e=>e.status===400);
});
