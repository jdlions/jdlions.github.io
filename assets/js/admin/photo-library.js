// Admin photo library: browse every submitted photo by tag, search, and bulk-edit tags.
import {api} from '../services/api-client.js';
import {escapeHtml as e,emptyState,loadingState,toast} from '../shared/ui.js';
import {normalizePhoto} from '../services/production-editorial-service.js';
import {bindPhotoPreviews} from '../shared/photo-preview.js';

const PAGE=60;
const day=value=>value?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'short',day:'numeric'}).format(new Date(value)):'';
const clean=raw=>String(raw||'').replace(/^#+/,'').replace(/\s+/g,'').slice(0,20);

export function createPhotoLibrary({navigate,onTrash}){
  let generation=0;
  const cancel=()=>{generation++;};

  async function render(root,route={}){
    const stamp=++generation,filter={tag:route.tag||'',untagged:route.untagged==='1',q:route.q||''};
    const selected=new Set();let rows=[],hasMore=false,tags=[];
    root.innerHTML=loadingState('사진 불러오는 중…');
    const query=offset=>'/api/admin/photo-library?'+new URLSearchParams({...(filter.tag?{tag:filter.tag}:{}),...(filter.untagged?{untagged:'1'}:{}),...(filter.q?{q:filter.q}:{}),limit:String(PAGE),offset:String(offset)});
    const live=()=>stamp===generation&&root.isConnected;
    try{
      const page=await api(query(0));const counts=await api('/api/photo-tags').catch(()=>[]);
      if(!live())return;tags=Array.isArray(counts)?counts:[];rows=(page.photos||[]).map(normalizePhoto);hasMore=page.hasMore;
    }catch(error){if(!live())return;root.innerHTML=`<p role="status">${e(error.message)}</p><button data-overview-retry>다시 시도</button>`;root.querySelector('[data-overview-retry]').onclick=()=>render(root,route);return;}
    const go=next=>navigate({view:'photos',...Object.fromEntries(Object.entries(next).filter(([,v])=>v))});

    function paint(){
      if(!live())return;
      const total=tags.reduce((n,t)=>Math.max(n,t.count),0);
      root.innerHTML=`<header class="page-head"><div><p class="eyebrow">PrideDesk · 사진 라이브러리</p><h1>사진</h1><p>학생들이 올린 사진을 태그로 찾고 정리합니다. 톡방에 온 사진도 여기로 올리도록 안내해 주세요.</p></div></header><nav class="subnav photo-tabs" aria-label="사진 보기"><button type="button" class="is-active" aria-current="page">태그 라이브러리</button><button type="button" data-library-students>학생별</button><button type="button" data-library-trash>휴지통</button></nav>
      <div class="library-layout"><nav class="library-tags panel" aria-label="태그"><button class="library-tag ${!filter.tag&&!filter.untagged?'is-active':''}" data-library-tag="">전체</button>${tags.map(t=>`<button class="library-tag ${filter.tag===t.tag?'is-active':''}" data-library-tag="${e(t.tag)}"><span>#${e(t.tag)}</span><small>${t.count}</small></button>`).join('')}<button class="library-tag ${filter.untagged?'is-active':''}" data-library-untagged><span>태그 없음</span></button></nav>
      <section class="library-main"><form class="library-search" data-library-search role="search"><input type="search" name="q" value="${e(filter.q)}" placeholder="설명, 파일명, 학생 이름으로 찾기" aria-label="사진 검색"><button>검색</button></form>
      <div class="library-bulk" data-library-bulk ${selected.size?'':'hidden'}><b>${selected.size}장 선택</b><form data-library-tag-form class="library-tag-form"><input name="tag" placeholder="#태그" aria-label="선택한 사진에 붙일 태그" maxlength="40"><button name="op" value="add" class="btn-primary">태그 달기</button><button name="op" value="remove">태그 빼기</button></form><button type="button" data-library-clear>선택 해제</button></div>
      ${rows.length?`<div class="library-grid">${rows.map(p=>`<article class="library-card ${selected.has(p.id)?'is-selected':''}" data-library-card="${e(p.id)}"><label class="library-check"><input type="checkbox" data-library-select="${e(p.id)}" ${selected.has(p.id)?'checked':''} aria-label="${e(p.caption||p.filename||'사진')} 선택"></label><div class="photo-preview-shell"><p data-preview-status role="status">미리보기 불러오는 중…</p><img loading="lazy" decoding="async" data-photo-thumbnail data-photo-preview-url="${e(p.previewUrl)}" src="${e(p.thumbnailUrl)}" alt="${e(p.caption||p.filename||'사진')}"></div><div class="library-info"><strong>${e(p.caption||p.filename||'사진')}</strong><span>${e(p.studentName||'이름 확인 불가')} · ${e(day(p.createdAt))}</span><p class="photo-tags">${(p.tags||[]).map(t=>`<button type="button" class="tag-chip is-static" data-library-tag="${e(t)}">#${e(t)}</button>`).join('')||'<span class="muted">태그 없음</span>'}</p><div class="library-links"><a href="${e(p.originalUrl)}" target="_blank" rel="noopener noreferrer">원본</a><a href="${e(p.downloadUrl)}" target="_blank" rel="noopener noreferrer">다운로드</a>${p.studentId?`<button type="button" data-library-student="${e(p.studentId)}">이 학생 사진</button>`:''}</div></div></article>`).join('')}</div>${hasMore?'<button class="library-more" data-library-more>더 보기</button>':''}`:emptyState(filter.tag||filter.q||filter.untagged?'조건에 맞는 사진이 없어요':'아직 올라온 사진이 없어요','학생들이 PrideDesk에서 사진을 올리면 여기에 모입니다.')}</section></div>`;
      bindPhotoPreviews(root);bind();
    }
    function bind(){
      root.querySelector('[data-library-students]').onclick=()=>navigate({view:'photos',by:'student'});
      root.querySelector('[data-library-trash]').onclick=()=>onTrash(root);
      root.querySelectorAll('[data-library-tag]').forEach(b=>b.onclick=()=>go({tag:b.dataset.libraryTag,q:filter.q}));
      root.querySelector('[data-library-untagged]').onclick=()=>go({untagged:'1'});
      root.querySelector('[data-library-search]').onsubmit=ev=>{ev.preventDefault();go({tag:filter.tag,untagged:filter.untagged?'1':'',q:ev.target.q.value.trim()});};
      root.querySelectorAll('[data-library-student]').forEach(b=>b.onclick=()=>navigate({view:'photos',student:b.dataset.libraryStudent}));
      root.querySelectorAll('[data-library-select]').forEach(box=>box.onchange=()=>{box.checked?selected.add(box.dataset.librarySelect):selected.delete(box.dataset.librarySelect);paint();root.querySelector(`[data-library-select="${CSS.escape(box.dataset.librarySelect)}"]`)?.focus();});
      root.querySelector('[data-library-clear]').onclick=()=>{selected.clear();paint();};
      const more=root.querySelector('[data-library-more]');if(more)more.onclick=async()=>{more.disabled=true;try{const page=await api(query(rows.length));if(!live())return;rows=rows.concat(page.photos.map(normalizePhoto));hasMore=page.hasMore;paint();}catch(error){toast(error.message,'error');more.disabled=false;}};
      const form=root.querySelector('[data-library-tag-form]');
      form.onsubmit=async ev=>{
        ev.preventDefault();const tag=clean(form.tag.value),op=ev.submitter?.value||'add';
        if(!tag){toast('태그를 입력해 주세요.','error');return;}
        form.querySelectorAll('button').forEach(b=>b.disabled=true);
        try{
          await api('/api/admin/photo-tags',{method:'POST',body:JSON.stringify({photoIds:[...selected],[op]:[tag]})});
          for(const p of rows)if(selected.has(p.id))p.tags=op==='add'?[...new Set([...(p.tags||[]),tag])].sort((a,b)=>a.localeCompare(b,'ko')):(p.tags||[]).filter(t=>t!==tag);
          tags=await api('/api/photo-tags');
          toast(`${selected.size}장에 #${tag} ${op==='add'?'태그를 달았어요':'태그를 뺐어요'}.`);selected.clear();paint();
        }catch(error){toast(error.message,'error');form.querySelectorAll('button').forEach(b=>b.disabled=false);}
      };
    }
    paint();
  }
  return {render,cancel};
}
