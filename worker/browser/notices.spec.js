import {test,expect} from '@playwright/test';

async function setup(page,role){
  const state={notices:[{id:'n1',title:'사진은 PrideDesk로',body:'톡방 말고 여기로 올려 주세요.',kind:'photo',pinned:true,dueAt:null,createdAt:'2026-12-21T00:00:00Z',updatedAt:'2026-12-21T00:00:00Z',authorName:'편집장',read:false,readCount:3,memberCount:10}],posted:[],reads:[]};
  await page.route('**/api/**',async route=>{
    const req=route.request(),p=new URL(req.url()).pathname;
    if(p==='/api/session')return route.fulfill({json:{authenticated:true,user:{role,studentId:'s',name:'테스트',unreadNotices:1}}});
    if(p==='/api/notices'&&req.method()==='POST'){const body=req.postDataJSON();state.posted.push(body);const n={...body,id:'n2',pinned:!!body.pinned,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),authorName:'테스트',read:true,readCount:0,memberCount:10};state.notices.unshift(n);return route.fulfill({status:201,json:n});}
    if(p==='/api/notices')return route.fulfill({json:state.notices});
    if(/\/api\/notices\/[^/]+\/read$/.test(p)){state.reads.push(p);return route.fulfill({json:{read:true}});}
    if(/\/api\/notices\/[^/]+\/readers$/.test(p))return route.fulfill({json:{read:[],unread:[{name:'학생',studentNumber:'20601'}]}});
    if(p==='/api/admin/dashboard')return route.fulfill({json:{}});
    return route.fulfill({json:p==='/api/photos'?[]:{items:[],campaigns:[],assignments:[],stats:{total:0,byStatus:{}},nextCursor:null}});
  });
  return state;
}

test('student sees unread badge, opens a notice and marks it read',async({page})=>{
  const state=await setup(page,'student');
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/student/');
  const badge=page.locator('.side-nav [data-notice-count]');
  await expect(badge).toHaveText('1');
  await page.locator('[data-student-view=notices]').click();
  await page.locator('[data-notice-open=n1]').click();
  await expect(page.locator('.notice-article h2')).toHaveText('사진은 PrideDesk로');
  await expect(page.locator('[data-notice-share]')).toBeVisible();
  await expect(page.locator('[data-notice-edit],[data-notice-delete],[data-notice-readers]')).toHaveCount(0);
  await expect.poll(()=>state.reads.length).toBe(1);
  await expect(badge).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('admin writes a notice and sees read receipts',async({page})=>{
  const state=await setup(page,'admin');
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/admin/#view=notices');
  await page.locator('[data-notice-new]').click();
  const dialog=page.getByRole('dialog',{name:'공지 쓰기'});
  await expect(dialog).toBeVisible();
  await dialog.locator('.kind-picker label').filter({hasText:/^마감$/}).click();
  await dialog.locator('[name=title]').fill('학교기사 마감');
  await dialog.locator('[name=body]').fill('24일까지 제출해 주세요.');
  await dialog.locator('button[value=save]').click();
  await expect(dialog).toHaveCount(0);
  expect(state.posted[0]).toMatchObject({title:'학교기사 마감',kind:'deadline',pinned:false,dueAt:null});
  await expect(page.locator('.notice-article h2')).toHaveText('학교기사 마감');
  await expect(page.locator('[data-notice-readers]')).toContainText('20601 학생');
});

test('mobile notice detail fits and returns to the list',async({page})=>{
  await setup(page,'student');
  await page.setViewportSize({width:390,height:844});
  await page.goto('/student/#view=notices&notice=n1');
  await expect(page.locator('.notice-article h2')).toBeVisible();
  await expect(page.locator('.notice-list')).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('[data-notice-back]').click();
  await expect(page.locator('[data-notice-open=n1]')).toBeVisible();
});
