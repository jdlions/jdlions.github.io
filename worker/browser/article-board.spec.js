import {test,expect} from '@playwright/test';

async function setup(page){
  const statusOf={a1:'submitted',a2:'submitted',a3:'draft'},calls=[];
  const campaign={id:'c',name:'120th Special Edition',status:'active',year:2026};
  const row=(id,student,status,article)=>({id,campaignId:'c',slotId:'s',studentId:student,studentName:student+' 학생',ordinal:1,articleId:article,articleType:'school',slotName:'학교기사',articleStatus:article?statusOf[article]:null,articleUpdatedAt:'2026-12-20T00:00:00Z'});
  await page.route('**/api/**',async route=>{
    const req=route.request(),p=new URL(req.url()).pathname;calls.push(req.method()+' '+p);
    if(p==='/api/session')return route.fulfill({json:{authenticated:true,user:{role:'admin',name:'편집장'}}});
    if(p==='/api/assignments')return route.fulfill({json:{campaigns:[campaign],assignments:[row('i1','20601','submitted','a1'),row('i2','20602','submitted','a2'),row('i3','20603','draft','a3'),row('i4','20604',null,null)]}});
    const m=p.match(/^\/api\/native\/articles\/(a\d)(\/editor|\/status)?$/);
    if(m){const id=m[1];if(m[2]==='/status'){statusOf[id]=req.postDataJSON().status;return route.fulfill({json:{ok:true}});}
      const body=m[2]==='/editor'?req.postDataJSON():{};
      return route.fulfill({json:{id,studentId:'s',authorName:'학생',titleKo:'기사 '+id,titleEn:'Article '+id,articleType:'school',draftHtml:'<p>원고</p>',editorDraftHtml:'',studentFeedback:body.studentFeedback||'',status:statusOf[id],revisions:[],submissions:[]}});}
    return route.fulfill({json:[]});
  });
  return {calls,statusOf};
}

test('board groups slots by status and review mode walks the review queue',async({page})=>{
  const {calls,statusOf}=await setup(page);
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/admin/#view=board');
  await expect(page.locator('.board-col--review [data-board-open]')).toHaveCount(2);
  await expect(page.locator('.board-col--draft [data-board-open]')).toHaveCount(1);
  await expect(page.locator('.board-col--unwritten .board-card.is-empty')).toHaveCount(1);
  await expect(page.locator('[data-admin-subnav] .is-active')).toHaveText('보드');
  await page.locator('.board-col--review [data-board-open=a1]').click();
  await expect(page.locator('.review-mode-bar')).toContainText('1 / 2');
  // Revision request needs feedback first.
  await page.locator('[data-quick-decision=revision_requested]').click();
  await expect(page.locator('[data-feedback]')).toBeFocused();
  expect(statusOf.a1).toBe('reviewing');
  await page.locator('[data-feedback-chip]').first().click();
  await expect(page.locator('[data-feedback]')).toHaveValue(/인터뷰/);
  await page.locator('[data-quick-decision=revision_requested]').click();
  await expect.poll(()=>statusOf.a1).toBe('revision_requested');
  await expect(page.locator('.review-panes h2')).toHaveText('기사 a2');
  await expect(page.locator('.review-mode-bar')).toContainText('1 / 1');
  await page.locator('[data-quick-decision=approved]').click();
  await expect.poll(()=>statusOf.a2).toBe('approved');
  await expect(page.locator('.board')).toBeVisible();
  await expect(page.locator('.board-col--done [data-board-open=a2]')).toBeVisible();
  await expect(page.locator('.board-col--revision [data-board-open=a1]')).toBeVisible();
  expect(calls.filter(c=>c.startsWith('PATCH')&&c.endsWith('/editor')).length).toBeGreaterThanOrEqual(2);
});

test('board fits a phone with horizontal columns',async({page})=>{
  await setup(page);await page.setViewportSize({width:390,height:844});
  await page.goto('/admin/#view=board');await expect(page.locator('.board')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
