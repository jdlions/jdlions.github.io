import {test,expect} from '@playwright/test';
// Every PrideDesk page must run under the production Content-Security-Policy
// (served by browser/server.js from pridedesk/vercel.json) without violations.
for(const [path,role] of [['/login/',null],['/guide/',null],['/admin/','admin'],['/student/','student']])test('no CSP violations on '+path,async({page})=>{
 const violations=[];page.on('console',m=>{if(/Content Security Policy/i.test(m.text()))violations.push(m.text());});
 await page.route('**/api/**',route=>{const p=new URL(route.request().url()).pathname;
  if(p==='/api/session')return route.fulfill({json:role?{authenticated:true,user:{role,name:'테스트',unreadNotices:0,unreadNoticeList:[]}}:{authenticated:false,user:null}});
  if(p==='/api/assignments')return route.fulfill({json:{campaigns:[],assignments:[]}});
  if(p.startsWith('/api/admin/dashboard'))return route.fulfill({json:{assignment:{campaign:null,progress:[]},editorial:null,errors:{}}});
  return route.fulfill({json:[]});});
 const response=await page.goto(path);
 expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
 expect(response.headers()['x-frame-options']).toBe('DENY');
 await page.waitForLoadState('networkidle');
 await page.evaluate(()=>document.querySelector('main, body')?.scrollIntoView());
 expect(violations).toEqual([]);violations.length=0;
 // An injected inline script (the usual XSS payload shape) must not run.
 const ran=await page.evaluate(async()=>{const s=document.createElement('script');s.textContent='window.__xss=1';document.body.append(s);await new Promise(r=>setTimeout(r,50));return window.__xss===1;});
 expect(ran).toBe(false);
 expect(violations.length).toBeGreaterThan(0);
});
test('guide copy buttons still work from the external script',async({page})=>{
 await page.goto('/guide/');await expect(page.locator('[data-copy] button').first()).toHaveText('복사');
});
