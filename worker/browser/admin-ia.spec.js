import {test,expect} from '@playwright/test';
async function setup(page,{status={}}={}){
  const checks={};
  await page.route('**/api/**',route=>{const q=route.request(),p=new URL(q.url()).pathname;
    if(p==='/api/session')return route.fulfill({json:{authenticated:true,user:{role:'admin',name:'편집장'}}});
    if(p==='/api/admin/photo-library')return route.fulfill({json:{photos:[],hasMore:false}});
    if(p==='/api/admin/operations'){if(q.method()==='PUT'){const {id,done}=q.postDataJSON();if(done)checks[id]='2027-03-02T00:00:00.000Z';else delete checks[id];return route.fulfill({json:{id,done}});}
      return route.fulfill({json:{now:'2027-03-02T00:00:00.000Z',checks,photoFolderUrl:'https://drive.google.com/drive/folders/x',status:{admins:1,students:20,ended:0,neverLoggedIn:2,signupEnabled:true,signupUpdatedAt:'2026-08-01T00:00:00.000Z',editors:2,lockStartedAt:null,activeCampaigns:1,waitingReview:3,lastPhotoAt:null,serverErrors:0,...status}}});}
    return route.fulfill({json:[]});});
}
test('settings group holds the new-year wizard as a shared checklist',async({page})=>{
  await setup(page);await page.setViewportSize({width:1280,height:900});
  await page.goto('/admin/#view=new-year');
  await expect(page.locator('[data-admin-subnav] .is-active')).toHaveText('새 학년 마법사');
  await expect(page.locator('.side-nav .is-active')).toContainText('설정');
  await expect(page.locator('.ny-step')).toHaveCount(7);
  await page.locator('[data-op-done=graduates]').check();
  await expect(page.locator('.ny-progress')).toContainText('1 / 7');
  await page.reload();
  await expect(page.locator('[data-op-done=graduates]')).toBeChecked();
  await page.locator('[data-op-go=assign]').click();
  await expect(page).toHaveURL(/view=assignments/);
  await expect(page.locator('[data-admin-subnav] .is-active')).toHaveText('과제');
});
test('handover screen lists what needs attention first and keeps ticks',async({page},info)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await setup(page);await page.setViewportSize({width:390,height:844});
  await page.goto('/admin/#view=handover');
  await expect(page.locator('.health li').first()).toContainText('관리자 계정이 하나뿐이에요');
  await expect(page.locator('.handover-group')).toHaveCount(3);
  await page.locator('[data-op-done=cloudflare]').check();await expect(page.locator('.ny-progress')).toContainText('1 / ');
  await page.reload();await expect(page.locator('[data-op-done=cloudflare]')).toBeChecked();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
  await page.screenshot({path:info.outputPath('handover.png'),fullPage:true});
});
test('publish flow strip shows only in the 편집·발행 group and marks the current step',async({page})=>{
  await setup(page);await page.setViewportSize({width:1280,height:900});
  await page.goto('/admin/#view=publications');
  await expect(page.locator('[data-publish-flow]')).toBeVisible();
  await expect(page.locator('[data-publish-flow] .is-current')).toContainText('호수 등록');
  await page.locator('.side-nav [data-admin-view=photos]').click();
  await expect(page.locator('[data-publish-flow]')).toBeHidden();
  await expect(page.locator('.photo-tabs .is-active')).toHaveText('태그 라이브러리');
});
test('Ctrl+K palette jumps to screens and searches articles',async({page})=>{
  await setup(page);await page.setViewportSize({width:1280,height:900});
  await page.goto('/admin/');await expect(page.locator('[data-dashboard-refresh]')).toBeVisible().catch(()=>{});
  await page.keyboard.press('Control+k');
  const box=page.getByRole('dialog',{name:'빠른 검색'});await expect(box).toBeVisible();
  await box.locator('input').fill('마법사');await expect(box.locator('.cmd-item').first()).toContainText('새 학년 마법사');
  await box.locator('input').press('Enter');await expect(page).toHaveURL(/view=new-year/);await expect(box).toHaveCount(0);
  await page.locator('[data-open-palette]').click();await page.getByRole('dialog',{name:'빠른 검색'}).locator('input').fill('체육대회');
  await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/view=articles&q=/);
});
test('usage guide opens without login and both sidebars link to it',async({page})=>{
  let apiCalls=0;await page.route('**/api/**',r=>{apiCalls++;return r.fulfill({status:401,json:{}});});
  await page.goto('/guide/');
  await expect(page.locator('h1')).toContainText('PrideDesk에서');
  await expect(page.locator('.rules .rule')).toHaveCount(5);
  expect(apiCalls).toBe(0);
  for(const role of ['admin','student']){const html=await (await page.request.get(`/${role}/`)).text();expect(html).toContain('href="../guide/"');}
});
