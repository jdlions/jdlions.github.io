import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../build.mjs';

test('release metadata contains only commit and asset prefix, covered by no-store',async()=>{
  const metadata=JSON.parse(await readFile(new URL('../dist/deployment.json',import.meta.url),'utf8'));
  assert.deepEqual(Object.keys(metadata).sort(),['assets','commit']);
  assert.match(metadata.assets,/^assets\/build-[a-f0-9]{16}\/$/);
  assert(metadata.commit===null||/^[a-f0-9]{40}$/.test(metadata.commit));
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert.equal(config.headers[0].headers.find(h=>h.key==='Cache-Control').value,'private, no-store');
});

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'dist');
test('output contains only PrideDesk and all HTML/module dependencies resolve', async () => {
  const files = await readdir(output, { recursive: true });
  assert(!files.some(file => /mock|migrations|^data|^index.html|\.env/.test(file)||(file.includes('worker')&&!file.endsWith('editorial-download-worker.js'))));
  for (const file of files.filter(file => /\.(html|js|css)$/.test(file))) {
    const path = resolve(output, file);
    const source = await readFile(path, 'utf8');
    assert.doesNotMatch(source, /workers\.dev|\/editorial\//);
    const references = file.endsWith('.html')
      ? [...source.matchAll(/(?:href|src)="([^"]+)"/g)].map(match => match[1])
      : file.endsWith('.js') ? [...source.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g)].map(match => match[1]) : [...source.matchAll(/url\(['"]?([^)'"]+)['"]?\)/g)].map(match=>match[1]);
    for (const reference of references.filter(value => value.startsWith('.'))) await access(resolve(dirname(path), reference));
  }
  for (const page of ['login', 'admin', 'student', 'signup']) {
    assert.match(await readFile(resolve(output, page, 'index.html'), 'utf8'), /https:\/\/jdlions.github.io\//);
  }
});

test('routes proxy API/auth only, preserve path and avoid global slash redirects on POST', async () => {
  const config = JSON.parse(await readFile(resolve(root, 'vercel.json'), 'utf8'));
  assert.equal(config.trailingSlash, undefined);
  assert.deepEqual(config.rewrites.map(rule => rule.source), ['/api/:path*', '/auth/:path*','/api/:path*', '/auth/:path*']);
  assert(config.rewrites.every(rule=>rule.has?.[0]?.type==='host'));
  assert(config.rewrites.slice(0,2).every(rule=>rule.has[0].value==='pridesk.vercel.app'));
  assert(config.rewrites.slice(2).every(rule=>rule.destination.includes('lions-pride-editorial-api-preview.')&&rule.has[0].value==='pridedesk-git-feature-member-academic-year-the-lion-s-pride.vercel.app'));
  for (const rule of config.rewrites) assert.equal(new URL(rule.destination).pathname, `/pridedesk${rule.source}`);
  assert(config.headers[0].headers.some(header => header.key === 'Vercel-CDN-Cache-Control' && header.value === 'no-store'));
});


test('cache policy grants freshness only to the public static asset namespace',async()=>{
  const config=JSON.parse(await readFile(resolve(root,'vercel.json'),'utf8'));
  const cacheFor=path=>Object.fromEntries(config.headers.filter(rule=>rule.source==='/(.*)'||(rule.source==='/assets/:path*'&&path.startsWith('/assets/'))).flatMap(rule=>rule.headers.map(h=>[h.key,h.value])));
  for(const path of ['/api/session','/api/native/articles','/api/photos/photo/content','/api/publications','/api/public/issues','/auth/login','/auth/callback','/auth/logout','/login/','/admin/','/student/']){
    assert.equal(cacheFor(path)['Cache-Control'],'private, no-store');
    assert.equal(cacheFor(path)['Vercel-CDN-Cache-Control'],'no-store');
  }
  for(const path of ['/assets/js/config.js','/assets/css/editorial.css','/assets/images/pridedesk-logo-dark-gold.webp'])assert.equal(cacheFor(path)['Cache-Control'],'public, max-age=3600, must-revalidate');
});

test('HTML, imported modules and dynamic theme use one content-versioned asset graph', async () => {
  const admin = await readFile(resolve(output,'admin/index.html'),'utf8');
  const prefix = admin.match(/\.\.\/(assets\/build-[a-f0-9]{16}\/)js\/admin\/admin-app.js/)[1];
  for(const page of ['login','admin','student','signup']){
    const html=await readFile(resolve(output,page,'index.html'),'utf8');
    const refs=[...html.matchAll(/(?:src|href)="(\.\.\/assets\/[^\"]+)"/g)].map(m=>m[1]);
    assert(refs.length>0);
    assert(refs.every(ref=>ref.startsWith('../'+prefix)));
  }
  const files=await readdir(resolve(output,'assets'),{recursive:true});
  assert(files.filter(f=>/\.(js|css|png|webp)$/.test(f)).every(f=>f.replaceAll('\\','/').startsWith(prefix.slice(7))));
  const shell=await readFile(resolve(output,prefix,'js/shared/shell.js'),'utf8');
  assert(shell.includes(`../${prefix}css/editorial-liquid-glass.css`));
  assert.doesNotMatch(shell,/\.\.\/assets\/css\//);
});

test('official branding and social assets resolve within the versioned build; originals stay out',async()=>{
 const files=await readdir(output,{recursive:true});assert(!files.some(x=>x.includes('branding/source')));
 for(const page of ['login','admin','student','signup']){
  const html=await readFile(resolve(output,page,'index.html'),'utf8');
  assert.match(html,/pridedesk-logo-dark-gold\.webp/);assert.match(html,/pridedesk-icon-16\.png/);assert.match(html,/pridedesk-icon-32\.png/);assert.match(html,/pridedesk-icon-180\.png/);assert.match(html,page==='login'?/index, follow/:/noindex, nofollow/);
  for(const item of html.matchAll(/srcset="([^"]+)"/g))for(const candidate of item[1].split(','))await access(resolve(output,page,candidate.trim().split(/\s+/)[0]));
 }
 const login=await readFile(resolve(output,'login/index.html'),'utf8');const image=login.match(/property="og:image" content="([^"]+)"/)[1];const url=new URL(image);assert.equal(url.origin,'https://pridesk.vercel.app');assert.match(url.pathname,/assets\/build-[a-f0-9]+\/images\/pridedesk-social\.webp/);await access(resolve(output,'.'+url.pathname));assert(login.includes('name="twitter:image" content="'+image+'"'));
});


test('only the login page is indexable; workspaces stay noindex and share previews keep the social image',async()=>{
 const html=await readFile(resolve(output,'login/index.html'),'utf8');
 const meta=key=>html.match(new RegExp('(?:name|property)="'+key+'" content="([^"\\n]+)"'))?.[1];
 for(const key of ['og:title','twitter:title'])assert.equal(meta(key),"PrideDesk · The Lion's Pride");
 for(const key of ['description','og:description','twitter:description'])assert.equal(meta(key),'중동고등학교 영자신문부 공식 기사 작성·편집 워크스페이스');
 assert.equal(meta('og:url'),'https://pridesk.vercel.app/');assert.equal(meta('og:image'),meta('twitter:image'));assert.equal(meta('og:image:type'),'image/webp');assert.equal(meta('og:image:width'),'1200');assert.equal(meta('og:image:height'),'630');assert.equal(meta('twitter:card'),'summary_large_image');assert.equal(meta('robots'),'index, follow');assert.match(html,/rel="canonical" href="https:\/\/pridesk\.vercel\.app\/login\/"/);
 const bytes=await readFile(resolve(output,'.'+new URL(meta('og:image')).pathname));assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');
 const config=JSON.parse(await readFile(resolve(root,'vercel.json'),'utf8'));
 assert(config.redirects.some(r=>r.source==='/'&&r.destination==='/login/'&&r.permanent===false));
 const robotsRule=config.headers.find(h=>h.headers.some(x=>x.key==='X-Robots-Tag'&&x.value==='noindex, nofollow'));assert(robotsRule);
 const rx=new RegExp('^'+robotsRule.source+'$');for(const path of ['/admin/','/student/','/signup/','/api/session','/'])assert(rx.test(path),path);for(const path of ['/login/','/robots.txt','/sitemap.xml'])assert(!rx.test(path),path);
 const robots=await readFile(resolve(output,'robots.txt'),'utf8');assert.match(robots,/Allow: \/login\//);assert.match(robots,/Disallow: \/\n/);assert.match(await readFile(resolve(output,'sitemap.xml'),'utf8'),/https:\/\/pridesk\.vercel\.app\/login\//);
 for(const page of ['admin','student','signup'])assert.match(await readFile(resolve(output,page,'index.html'),'utf8'),/noindex, nofollow/);
});


test('download-only worker ships without credentials, offline cache or application scope',async()=>{
 const source=await readFile(resolve(root,'../assets/js/shared/editorial-download-worker.js'),'utf8');
 assert.equal(await readFile(resolve(output,'editorial-download-worker.js'),'utf8'),source);
 assert.doesNotMatch(source,/Authorization|upload_url|caches\.|accessToken|drive_file_id/);
 const files=await readdir(output,{recursive:true});const helper=await readFile(resolve(output,files.find(f=>f.replaceAll('\\','/').endsWith('/js/shared/editorial-download.js'))),'utf8');
 assert.match(helper,/scope:'\/editorial-download\/'/);assert.doesNotMatch(helper,/scope:'\/'/);
 assert.match(source,/'Cache-Control':'private, no-store'/);assert.match(source,/Range:/);assert.match(source,/credentials:'include'/);
});
