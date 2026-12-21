import {test,expect} from '@playwright/test';
async function setup(page){
  await page.route('**/api/**',route=>{const p=new URL(route.request().url()).pathname;
    if(p==='/api/session')return route.fulfill({json:{authenticated:true,user:{role:'admin',name:'편집장'}}});
    if(p==='/api/admin/photo-library')return route.fulfill({json:{photos:[],hasMore:false}});
    return route.fulfill({json:[]});});
}
test('settings group holds the new-year wizard as a persistent checklist',async({page})=>{
  await setup(page);await page.setViewportSize({width:1280,height:900});
  await page.goto('/admin/#view=new-year');
  await expect(page.locator('[data-admin-subnav] .is-active')).toHaveText('새 학년 마법사');
  await expect(page.locator('.side-nav .is-active')).toContainText('설정');
  await expect(page.locator('.ny-step')).toHaveCount(6);
  await page.locator('[data-ny-done=graduates]').check();
  await expect(page.locator('.ny-progress')).toContainText('1 / 6');
  await page.reload();
  await expect(page.locator('[data-ny-done=graduates]')).toBeChecked();
  await page.locator('[data-ny-go=assign]').click();
  await expect(page).toHaveURL(/view=assignments/);
  await expect(page.locator('[data-admin-subnav] .is-active')).toHaveText('과제');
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
