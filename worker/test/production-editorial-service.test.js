import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

globalThis.location = { search: '' };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const { normalizePhoto, ProductionEditorialService } = await import('../../assets/js/services/production-editorial-service.js');

test('D1 photo rows normalize to the frontend camelCase model', () => {
  const normalized = normalizePhoto({
    id: 'photo-1', issue_id: 'issue-1', article_submission_id: 'article-1',
    student_google_id: 'student-1', drive_file_id: 'drive-1', mime_type: 'image/png',
    byte_size: 1048576, source_type: 'self', created_at: 'created', updated_at: 'updated'
  });
  assert.equal(normalized.issueId, 'issue-1');
  assert.equal(normalized.articleSubmissionId, 'article-1');
  assert.equal(normalized.studentId, 'student-1');
  assert.equal(normalized.driveFileId, 'drive-1');
  assert.equal(normalized.fileId, 'drive-1');
  assert.equal(normalized.mimeType, 'image/png');
  assert.equal(normalized.byteSize, 1048576);
  assert.equal(normalized.fileSize, '1.0 MB');
  assert.equal(normalized.sourceType, 'self');
  assert.equal(normalized.contentUrl, '/api/photos/photo-1/content');
  assert.equal(normalized.originalUrl, '/api/photos/photo-1/original');
  assert.equal(normalized.createdAt, 'created');
  assert.equal(normalized.updatedAt, 'updated');
});

test('successful upload adds the new photo to the in-memory list immediately',async()=>{
  const calls=[];const service=ProductionEditorialService.empty({role:'student'},async(path,init)=>{calls.push({path,body:init.body});return{id:'new-photo',issue_id:'issue-1',article_submission_id:'article-1',student_google_id:'student-1',caption:'새 사진'};});
  await service.submitPhotos({issueId:'issue-1',articleSubmissionId:'article-1',caption:'새 사진'},[new File(['x'],'photo.jpg',{type:'image/jpeg'})]);
  assert.equal(service.listPhotos()[0].id,'new-photo');assert.equal(calls.length,1);assert.equal(calls[0].body.get('copyright'),null);
});

test('photo upload sends tags as JSON and no category or rights checkbox',async()=>{
  const calls=[];const service=ProductionEditorialService.empty({role:'student'},async(path,init)=>{calls.push(init.body);return{id:'p',tags:['박람회']};});
  const [photo]=await service.submitPhotos({tags:['박람회','120주년'],caption:''},[new File(['x'],'a.jpg',{type:'image/jpeg'})]);
  assert.equal(calls[0].get('tags'),'["박람회","120주년"]');assert.equal(calls[0].get('photoType'),null);assert.equal(calls[0].get('copyright'),null);assert.deepEqual(photo.tags,['박람회']);
});

test('photo gallery uses authenticated lazy-loaded image URLs',async()=>{
  const [admin,student]=await Promise.all([readFile(new URL('../../assets/js/admin/photo-manager.js',import.meta.url),'utf8'),readFile(new URL('../../assets/js/student/student-app.js',import.meta.url),'utf8')]);
  for(const source of [admin,student]){assert.match(source,/loading="lazy"/);assert.match(source,/thumbnailUrl/);assert.doesNotMatch(source,/thumbnailLink/);}
  assert.match(admin,/customSelect\('photo-status'/);assert.match(admin,/data-photo-select/);assert.match(admin,/updatePhotoStatus/);assert.match(admin,/Drive 원본 열기/);assert.match(student,/내 사진 \$\{photos.length\}장/);
});

test('native student submit and admin status changes refresh detail and revision history',async()=>{
  const calls=[];let detail={id:'article-1',studentId:'student-1',native:true,status:'draft',draftHtml:'<p>Body</p>',revisions:[]};
  const request=async(path,init={})=>{calls.push(`${init.method||'GET'} ${path}`);if(path==='/api/native/articles?summary=1&page=1&limit=20')return {items:[detail]};if(path==='/api/assignments')return {campaigns:[],assignments:[]};if(path==='/api/photos')return [];if(path==='/api/native/articles/article-1/submit'){detail={...detail,status:'submitted',revisions:[{revisionNumber:1,revisionKind:'submission'}]};return detail;}if(path==='/api/native/articles/article-1/status'){detail={...detail,status:JSON.parse(init.body).status,revisions:[...detail.revisions,{revisionNumber:2,revisionKind:'status_change'}]};return detail;}if(path==='/api/native/articles/article-1')return detail;throw new Error(path);};
  const service=await ProductionEditorialService.create({role:'student',studentId:'student-1'},request);
  const submitted=await service.submitNativeArticle('article-1');assert.equal(submitted.status,'submitted');assert.equal(submitted.revisions.length,1);
  const reviewed=await service.setNativeStatus('article-1','revision_requested');assert.equal(reviewed.status,'revision_requested');assert.equal(reviewed.revisions.length,2);
  assert.deepEqual(calls.filter(x=>x==='GET /api/native/articles/article-1').length,2);
});

test('assignment slot creates, opens, saves, and submits through native Worker routes',async()=>{
  const calls=[];let detail={id:'assignment-slot-1',studentId:'student-1',articleType:'school',titleKo:'학교기사',status:'draft',draftHtml:'',revisions:[]};
  const service=ProductionEditorialService.empty({role:'student'},async(path,init={})=>{calls.push(`${init.method||'GET'} ${path}`);if(path==='/api/assignments/instances/slot%201/article')return detail;if(path==='/api/native/articles/assignment-slot-1'&&init.method==='PATCH'){detail={...detail,...JSON.parse(init.body)};return detail;}if(path==='/api/native/articles/assignment-slot-1/submit'){detail={...detail,status:'submitted'};return detail;}if(path==='/api/native/articles/assignment-slot-1')return detail;throw new Error(`Unexpected request: ${path}`);});
  const created=await service.openAssignmentArticle('slot 1');
  const opened=await service.getArticleDetail(created.id);
  await service.saveNativeDraft(opened.id,{articleType:'school',titleKo:'학교기사',titleEn:'School News',contentHtml:'<p>기사 본문</p>'});
  const submitted=await service.submitNativeArticle(opened.id);
  assert.equal(created.native,true);assert.equal(submitted.status,'submitted');
  assert.deepEqual(calls,['POST /api/assignments/instances/slot%201/article','GET /api/native/articles/assignment-slot-1','PATCH /api/native/articles/assignment-slot-1','POST /api/native/articles/assignment-slot-1/submit','GET /api/native/articles/assignment-slot-1']);
  assert.deepEqual(calls.filter(call=>/\/api\/articles\//.test(call)),[]);
});

test('assignment deletion uses DELETE and removes the campaign and its slots from local state',async()=>{
  const calls=[];
  const service=ProductionEditorialService.empty({role:'admin'},async(path,init={})=>{calls.push(`${init.method||'GET'} ${path}`);return {id:'campaign-1',deleted:true};});
  service.state.campaigns=[{id:'campaign-1'},{id:'campaign-2'}];
  service.state.assignments=[{id:'instance-1',campaignId:'campaign-1'},{id:'instance-2',campaignId:'campaign-2'}];
  await service.deleteAssignment('campaign-1','삭제');
  assert.deepEqual(calls,['DELETE /api/assignments/campaign-1']);
  assert.deepEqual(service.listCampaigns().map(x=>x.id),['campaign-2']);
  assert.deepEqual(service.listAssignments().map(x=>x.id),['instance-2']);
});

test('startup uses only lightweight lists and never fetches article detail', async () => {
  const calls=[];
  const request=async path=>{calls.push(path);if(path==='/api/native/articles?summary=1&page=1&limit=20')return {items:[{id:'article-1',studentId:'student-1'}]};if(path==='/api/assignments')return {campaigns:[],assignments:[]};if(path==='/api/photos')return [];throw new Error(`Unexpected request: ${path}`);};
  const service=await ProductionEditorialService.create({role:'student'},request);
  assert.equal(service.listArticles().length,1);
  assert.equal(calls.filter(path=>/^\/api\/native\/articles\/.+/.test(path)).length,0);
  assert.deepEqual(calls.filter(path=>/issues|coursework|studentSubmissions|docs/i.test(path)),[]);
});

test('article detail is fetched once on selection and then cached', async () => {
  const calls=[];
  const request=async path=>{calls.push(path);if(path==='/api/native/articles?summary=1&page=1&limit=20')return {items:[{id:'article-1',studentId:'student-1',native:true}]};if(path==='/api/assignments')return {campaigns:[],assignments:[]};if(path==='/api/photos')return [];if(path==='/api/native/articles/article-1')return {id:'article-1',studentId:'student-1',draftHtml:'body'};throw new Error(`Unexpected request: ${path}`);};
  const service=await ProductionEditorialService.create({role:'student'},request);
  await service.getArticleDetail('article-1');await service.getArticleDetail('article-1');
  assert.equal(calls.filter(path=>path==='/api/native/articles/article-1').length,1);
});

test('admin loads roster for targeting but never requests Classroom coursework', async () => {
  const calls=[];
  const request=async path=>{calls.push(path);if(path==='/api/native/articles?summary=1&page=1&limit=20')return {items:[]};if(path==='/api/photos')return [];if(path==='/api/assignments')return {campaigns:[],assignments:[]};if(path==='/api/members/roster')return {students:[{id:'student-1',name:'Kim Mina'}]};throw new Error(`Unexpected request: ${path}`);};
  const service=await ProductionEditorialService.create({role:'admin'},request);
  assert.equal(calls.includes('/api/members/roster'),false);
  await service.ensureResource('students');
  assert.equal(calls.includes('/api/members/roster'),true);
  assert.deepEqual(calls.filter(path=>/issues|coursework|studentSubmissions|docs/i.test(path)),[]);
});

test('student startup uses only the signed-in student name and never requests roster', async () => {
  const calls=[];
  const request=async path=>{calls.push(path);if(path==='/api/native/articles?summary=1&page=1&limit=20')return {items:[]};if(path==='/api/photos')return [];if(path==='/api/assignments')return {campaigns:[],assignments:[]};throw new Error(`Unexpected request: ${path}`);};
  const service=await ProductionEditorialService.create({role:'student',studentId:'student-1',name:'Kim Mina'},request);
  assert.deepEqual(service.getState().students,[{id:'student-1',name:'Kim Mina'}]);
  assert.equal(calls.includes('/api/members/roster'),false);
  assert.deepEqual(calls.filter(path=>/issues|coursework|studentSubmissions|docs/i.test(path)),[]);
});

test('OAuth login scopes exclude coursework, broad Drive read, and Google Docs',async()=>{
  const source=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
  const scopeBlock=source.match(/const scopes = \[([\s\S]*?)\];/)[1];
  assert.doesNotMatch(scopeBlock,/coursework|drive\.readonly|documents\.readonly/);
  assert.doesNotMatch(scopeBlock,/classroom/);
  assert.match(scopeBlock,/drive\.file/);
});

test('login copy consistently identifies the English newspaper club', async () => {
  const html=await readFile(new URL('../../login/index.html',import.meta.url),'utf8');
  assert.match(html,/등록된 활성 회원/);
  assert.doesNotMatch(html,/(^|[^영자])신문부 Classroom 구성원/);
});

test('public and internal surfaces use the PrideDesk brand and shared credit', async () => {
  const [home,login,admin,student]=await Promise.all([
    readFile(new URL('../../index.html',import.meta.url),'utf8'),
    readFile(new URL('../../login/index.html',import.meta.url),'utf8'),
    readFile(new URL('../../admin/index.html',import.meta.url),'utf8'),
    readFile(new URL('../../student/index.html',import.meta.url),'utf8')
  ]);
  assert.match(home,/class="nav-social"/);
  assert.match(home,/class="nav-workspace" href="https:\/\/pridesk\.vercel\.app"/);
  for(const html of [login,admin,student]){
    assert.match(html,/PrideDesk/);
  }
  assert.match(login,/Website &amp; PrideDesk by/);
  assert.match(login,/Hyunseung Yu/);
  for(const html of [admin,student])assert.match(html,/class="sidebar-credit" data-sidebar-credit/);
  const shell=await readFile(new URL('../../assets/js/shared/shell.js',import.meta.url),'utf8');
  assert.match(shell,/Website &amp; PrideDesk by/);
  assert.match(shell,/<strong>Hyunseung Yu<\/strong>/);
  assert.match(shell,/mailto:dylanyu@outlook.kr/);
});

test('admin and student apps render loading and retry states without top-level service await', async () => {
  const [container,admin,student]=await Promise.all([
    readFile(new URL('../../assets/js/services/service-container.js',import.meta.url),'utf8'),
    readFile(new URL('../../assets/js/admin/admin-app.js',import.meta.url),'utf8'),
    readFile(new URL('../../assets/js/student/student-app.js',import.meta.url),'utf8')
  ]);
  assert.doesNotMatch(container,/export const editorialService = await/);
  for(const source of [admin,student]){assert.match(source,/createViewLoader/);assert.match(source,/data-retry-startup/);}
});
test('assignment deletion clears cached links but preserves article and photo content; failure preserves state',async()=>{
 let fail=true;
 const service=ProductionEditorialService.empty({role:'admin'},async(path,init)=>{
  assert.deepEqual(JSON.parse(init.body),{confirmation:'삭제',mode:'preserve_articles'});
  if(fail)throw new Error('failed');return {deleted:true};
 });
 service.state.campaigns=[{id:'c'}];service.state.assignments=[{id:'i',campaignId:'c',articleId:'a'}];
 service.state.articles=[{id:'a',campaignId:'c',assignmentInstanceId:'i',assignmentName:'old',draftHtml:'keep',detailLoaded:true}];
 service.state.photos=[{id:'p',articleId:'a'}];
 const before=service.getState();
 await assert.rejects(service.deleteAssignment('c','삭제'));assert.deepEqual(service.getState(),before);
 fail=false;await service.deleteAssignment('c','삭제');
 assert.equal(service.state.articles[0].campaignId,null);assert.equal(service.state.articles[0].draftHtml,'keep');
 assert.equal(service.state.articles[0].detailLoaded,false);assert.deepEqual(service.state.photos,before.photos);
});

test('native deletion clears only selected article caches after success; failure preserves state',async()=>{
 let fail=true;
 const service=ProductionEditorialService.empty({role:'admin'},async(path,options)=>{
   assert.equal(path,'/api/native/articles/a');assert.equal(options.method,'DELETE');assert.deepEqual(JSON.parse(options.body),{confirmation:'삭제'});
   if(fail)throw new Error('failed');return {id:'a',deleted:true};
 });
 service.state.articles=[{id:'a'},{id:'b'}];service.state.photos=[{id:'pa',article_id:'a'},{id:'pb',article_id:'b'}];
 service.state.assignments=[{id:'i',articleId:'a',articleStatus:'submitted'},{id:'j',articleId:'b'}];
 service.state.campaigns=[{id:'c'}];service.state.students=[{id:'s'}];
 const before=structuredClone(service.state);
 await assert.rejects(service.deleteNativeArticle('a','삭제'));assert.deepEqual(service.state,before);
 fail=false;await service.deleteNativeArticle('a','삭제');
 assert.deepEqual(service.state.articles,[{id:'b'}]);assert.deepEqual(service.state.photos,[{id:'pb',article_id:'b'}]);
 assert.equal(service.state.assignments[0].articleId,null);assert.deepEqual(service.state.assignments[1],before.assignments[1]);
 assert.deepEqual(service.state.campaigns,before.campaigns);assert.deepEqual(service.state.students,before.students);
});

test('native API responses retain article identity through detail, save and refresh flows',async()=>{
 const article={id:'feature-1',studentId:'student-1',articleType:'feature',titleKo:'피처기사',draftHtml:'body',status:'draft'};
 const actions=[
  service=>service.getArticleDetail(article.id),
  service=>service.refreshArticleDetail(article.id),
  service=>service.saveNativeDraft(article.id,{contentHtml:'draft'}),
  service=>service.saveNativeEditor(article.id,{contentHtml:'editor'}),
  service=>service.setNativeStatus(article.id,'approved'),
  service=>service.submitNativeArticle(article.id),
  service=>service.importNativeArticle(article.id,new File(['body'],'article.txt',{type:'text/plain'}))
 ];
 for(const action of actions){
  const calls=[];
  const service=ProductionEditorialService.empty({role:'admin'},async path=>{calls.push(path);assert.match(path,/^\/api\/native\/articles\/feature-1/);return structuredClone(article);});
  service.state.articles=[{...article,native:true}];
  const saved=await action(service);
  assert.equal(saved.native,true,'returned native identity must survive '+action);
  assert.equal(service.listArticles()[0].native,true,'cached identity must survive '+action);
  service.state.articles[0].detailLoaded=false;
  await service.getArticleDetail(article.id);
  assert.equal(calls.at(-1),'/api/native/articles/feature-1');
  assert.equal(service.normalizeArticle({id:'legacy-1'}).native,false,'do not reclassify legacy records');
 }
});

test('dataset loads coalesce, retry failures, and detail is independent of list loading',async()=>{
 let photos=0,details=0,release;
 const service=ProductionEditorialService.empty({role:'admin'},async path=>{
  if(path==='/api/photos'){photos++;if(photos===1)throw new Error('offline');return [];}
  if(path==='/api/native/articles/direct'){details++;await new Promise(r=>release=r);return {id:'direct',draftHtml:'Full text'};}
  if(path==='/api/native/articles/missing')throw new Error('not found');
  throw new Error(path);
 });
 await assert.rejects(service.ensureResource('photos'));await service.ensureResource('photos');await service.ensureResource('photos');assert.equal(photos,2);
 const first=service.getArticleDetail('direct'),second=service.getArticleDetail('direct');release();assert.deepEqual(await first,await second);assert.equal(details,1);
 await assert.rejects(service.getArticleDetail('missing'));assert(!service.listArticles().some(x=>x.id==='missing'));
});
