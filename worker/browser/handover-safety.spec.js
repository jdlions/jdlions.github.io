import {test,expect} from '@playwright/test';
const base={id:'a1',titleKo:'급식',titleEn:'Lunch',draftHtml:'<p>Hello <b>world</b> &amp; all</p>',editorDraftHtml:'',studentFeedback:'',internalNote:'',studentName:'학생A',studentId:'s1',revisions:[],photos:[],updatedAt:'2027-01-01T00:00:00.000Z'};
async function setup(page,role,article,on={}){
  await page.route('**/api/**',route=>{const q=route.request(),p=new URL(q.url()).pathname,key=q.method()+' '+p;
    if(p==='/api/session')return route.fulfill({json:{authenticated:true,user:{role,name:role==='admin'?'편집장':'학생A',studentId:'s1',cohort:36}}});
    for(const [k,fn] of Object.entries(on))if(key.startsWith(k))return fn(route,q);
    if(p==='/api/native/articles/a1')return route.fulfill({json:article});
    if(p==='/api/native/articles')return route.fulfill({json:[article]});
    return route.fulfill({json:[]});});
}
test('student writing survives an expired session and can be restored',async({page})=>{
  const article={...base,status:'draft'};let expired=true,saved=null;
  await setup(page,'student',article,{'PATCH /api/native/articles/a1':(route,q)=>{if(expired)return route.fulfill({status:401,json:{error:{code:'unauthorized',message:'로그인이 필요해요.'}}});saved=q.postDataJSON();return route.fulfill({json:{...article,draftHtml:saved.contentHtml,updatedAt:'2027-01-01T01:00:00.000Z'}});}});
  await page.goto('/student/#view=articles&article=a1');
  await page.locator('[data-editor]').click();await page.keyboard.press('End');await page.keyboard.type(' unsaved ending');
  await expect(page.locator('[data-session-ended]')).toBeVisible({timeout:10000});
  expired=false;page.on('dialog',d=>d.accept());await page.reload();
  await expect(page.locator('.draft-restore')).toBeVisible();
  await page.locator('[data-draft-restore]').click();
  await expect(page.locator('[data-editor]')).toContainText('unsaved ending');
  await expect.poll(()=>saved?.contentHtml||'').toContain('unsaved ending');
  await page.reload();await expect(page.locator('[data-editor]')).toBeVisible();await expect(page.locator('.draft-restore')).toHaveCount(0);
});
test('two editors on the shared account never overwrite each other silently',async({page})=>{
  const article={...base,status:'reviewing'};const sent=[];
  await setup(page,'admin',article,{'PATCH /api/native/articles/a1/editor':(route,q)=>{const b=q.postDataJSON();sent.push(b);return b.baseUpdatedAt?route.fulfill({status:409,json:{error:{code:'editor_conflict',message:'다른 사람이 이 기사를 먼저 고쳤어요.'}}}):route.fulfill({json:{...article,editorDraftHtml:b.contentHtml,updatedAt:'2027-01-01T02:00:00.000Z'}});}});
  await page.goto('/admin/#view=articles&article=a1');
  await page.locator('[data-editor]').click();await page.keyboard.press('End');await page.keyboard.type(' mine');
  await expect(page.locator('[data-edit-conflict]')).toBeVisible({timeout:10000});
  await page.locator('[data-conflict-keep]').click();await expect(page.locator('[data-save-state]')).toContainText('저장됨');
  expect(sent.at(-1).baseUpdatedAt).toBeUndefined();expect(sent.at(-1).contentHtml).toContain('mine');
  await expect(page.locator('[data-edit-conflict]')).toHaveCount(0);
});
test('leaving an unchanged article saves nothing',async({page})=>{
  let writes=0;await setup(page,'admin',{...base,status:'reviewing'},{'PATCH ':route=>{writes++;return route.fulfill({json:base});}});
  await page.goto('/admin/#view=articles&article=a1');await expect(page.locator('[data-editor]')).toBeVisible();
  await page.locator('[data-back]').click();await expect(page.locator('[data-editor]')).toHaveCount(0);expect(writes).toBe(0);
});
test('articles export as a readable zip of Word files',async({page},info)=>{
  const article={...base,status:'approved',editorDraftHtml:'<h2>Head</h2><p>Hello <b>world</b> &amp; all</p>'};
  await setup(page,'admin',article);await page.goto('/admin/');
  const bytes=await page.evaluate(async()=>{const css=document.querySelector('link[href*="editorial.css"]').href,m=await import(css.replace('css/editorial.css','js/admin/article-export.js'));return [...m.zip([['기사 목록.csv',m.csv([['제목','=1+1']])],['급식_학생.docx',m.docx({titleKo:'급식',titleEn:'Lunch & more',byline:'학생A',html:'<h2>Head</h2><p>Hello <b>world</b> &amp; all<br>next</p>'})]])];});
  const buf=Buffer.from(bytes),path=info.outputPath('export.zip');(await import('node:fs')).writeFileSync(path,buf);
  const {execFileSync}=await import('node:child_process');
  const out=execFileSync('python3',['-I','-c',`import zipfile,io,sys,xml.dom.minidom as x
z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None
d=zipfile.ZipFile(io.BytesIO(z.read('급식_학생.docx')));assert d.testzip() is None
[x.parseString(d.read(n)) for n in d.namelist()]
sys.stdout.buffer.write((z.read('기사 목록.csv').decode('utf-8-sig')+d.read('word/document.xml').decode()).encode())`,path]).toString();
  expect(out).toContain('"\'=1+1"');expect(out).toContain('Lunch &amp; more');expect(out).toMatch(/<w:b\/><\/w:rPr><w:t xml:space="preserve">world/);expect((out.match(/ArticleBody/g)||[]).length).toBe(3);
});
