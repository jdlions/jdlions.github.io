// Notices: admins post, everyone reads, and posts are shared into KakaoTalk group chats.
import {api} from '../services/api-client.js';
import {escapeHtml as e,emptyState,loadingState,toast} from './ui.js';
import {kakaoShareNotice} from './kakao-share.js';

export const KIND_LABEL={notice:'공지',deadline:'마감',photo:'사진 요청'};
const when=value=>{if(!value)return '';const d=new Date(value),diff=(Date.now()-d.getTime())/60000;if(diff<1)return '방금';if(diff<60)return Math.floor(diff)+'분 전';if(diff<1440)return Math.floor(diff/60)+'시간 전';if(diff<10080)return Math.floor(diff/1440)+'일 전';return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric'}).format(d);};
const due=value=>value?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'numeric',minute:'2-digit'}).format(new Date(value)):'';
const localInput=value=>{if(!value)return '';const d=new Date(value),k=new Date(d.getTime()+9*3600000);return k.toISOString().slice(0,16);};
const fromLocal=value=>value?value+':00+09:00':null;
export const noticeUrl=(id,role='student')=>`${location.origin}/${role}/#view=notices&notice=${encodeURIComponent(id)}`;

export function setNoticeBadge(count){
  const n=Math.max(0,Number(count)||0);
  document.querySelectorAll('[data-notice-count]').forEach(el=>{el.textContent=n>9?'9+':String(n);el.hidden=!n;el.dataset.unread=String(n);});
  return n;
}
const badgeCount=()=>Number(document.querySelector('[data-notice-count]')?.dataset.unread||0);

function body(text){return e(text||'').replace(/\n/g,'<br>');}

export function createNotices({role,navigate,onUnread}){
  const admin=role==='admin';let generation=0;
  const cancel=()=>{generation++;};
  async function render(root,route={}){
    const stamp=++generation;const live=()=>stamp===generation&&root.isConnected;
    root.innerHTML=loadingState('공지 불러오는 중…');
    let list;
    try{list=await api('/api/notices');}catch(error){if(!live())return;root.innerHTML=`<p role="status">${e(error.message)}</p><button data-notice-retry>다시 시도</button>`;root.querySelector('[data-notice-retry]').onclick=()=>render(root,route);return;}
    if(!live())return;
    const open=route.notice?list.find(n=>n.id===route.notice):null;
    const unread=list.filter(n=>!n.read).length;setNoticeBadge(unread);onUnread?.(list.filter(n=>!n.read));
    root.innerHTML=`<header class="page-head"><div><p class="eyebrow">PrideDesk · 공지</p><h1>공지</h1><p>${admin?'공지를 쓰고 단톡방에 바로 공유하세요. 누가 읽었는지도 여기서 확인합니다.':unread?`안 읽은 공지가 ${unread}개 있어요.`:'모든 공지를 읽었어요.'}</p></div>${admin?'<button class="btn-primary" data-notice-new>＋ 공지 쓰기</button>':''}</header>
    <div class="notice-layout ${open?'has-detail':''}"><section class="notice-list" aria-label="공지 목록">${list.length?list.map(n=>`<button type="button" class="notice-row ${n.read?'':'is-unread'} ${open?.id===n.id?'is-active':''}" data-notice-open="${e(n.id)}"><span class="notice-dot" aria-hidden="true"></span><span class="notice-main"><span class="notice-meta">${n.pinned?'<span class="notice-chip is-pin">고정</span>':''}<span class="notice-chip kind-${e(n.kind)}">${e(KIND_LABEL[n.kind]||'공지')}</span>${n.dueAt?`<span class="notice-due">마감 ${e(due(n.dueAt))}</span>`:''}</span><b>${e(n.title)}</b><span class="notice-sub">${e(n.authorName)} · ${e(when(n.createdAt))}${admin?` · 읽음 ${n.readCount}/${n.memberCount}`:''}</span></span>${admin?`<span class="notice-read-bar" aria-hidden="true"><i style="width:${n.memberCount?Math.round(n.readCount/n.memberCount*100):0}%"></i></span>`:''}</button>`).join(''):emptyState('아직 공지가 없어요',admin?'첫 공지를 쓰고 단톡방에 공유해 보세요.':'새 공지가 올라오면 여기에 표시돼요.')}</section>
    <section class="notice-detail" data-notice-detail>${open?'':`<div class="notice-empty">${admin?'왼쪽에서 공지를 고르거나 새 공지를 쓰세요.':'왼쪽에서 공지를 골라 읽어 주세요.'}</div>`}</section></div>`;
    root.querySelectorAll('[data-notice-open]').forEach(b=>b.onclick=()=>navigate({view:'notices',notice:b.dataset.noticeOpen}));
    root.querySelector('[data-notice-new]')?.addEventListener('click',()=>compose(root,null,route));
    if(open)await detail(root,open,stamp,list);
    if(route.compose==='1'&&admin)compose(root,null,route);
  }

  async function detail(root,notice,stamp,list=[]){
    const host=root.querySelector('[data-notice-detail]');
    host.innerHTML=`<article class="notice-article panel"><button type="button" class="notice-back" data-notice-back>← 목록</button><div class="notice-meta">${notice.pinned?'<span class="notice-chip is-pin">고정</span>':''}<span class="notice-chip kind-${e(notice.kind)}">${e(KIND_LABEL[notice.kind]||'공지')}</span></div><h2>${e(notice.title)}</h2><p class="notice-by">${e(notice.authorName)} · ${e(when(notice.createdAt))}${notice.updatedAt&&notice.updatedAt!==notice.createdAt?' · 수정됨':''}</p>${notice.dueAt?`<p class="notice-deadline">⏰ 마감 ${e(due(notice.dueAt))}</p>`:''}<div class="notice-body">${body(notice.body)||'<span class="muted">내용 없음</span>'}</div>
    <div class="notice-actions"><button type="button" class="btn-kakao" data-notice-share><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4C6.5 4 2.5 7.4 2.5 11.5c0 2.6 1.7 4.9 4.3 6.2l-.9 3.3 3.8-2.5c.7.1 1.5.2 2.3.2 5.5 0 9.5-3.4 9.5-7.5S17.5 4 12 4z"/></svg>카톡 단톡방에 공유</button><button type="button" data-notice-copy>링크 복사</button>${admin?'<button type="button" data-notice-edit>수정</button><button type="button" class="btn-danger" data-notice-delete>삭제</button>':''}</div>
    ${admin?'<section class="notice-readers" data-notice-readers><p class="muted">읽은 사람 불러오는 중…</p></section>':''}</article>`;
    host.querySelector('[data-notice-back]').onclick=()=>navigate({view:'notices'});
    host.querySelector('[data-notice-share]').onclick=()=>share(notice);
    host.querySelector('[data-notice-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(shareText(notice));toast('공지 내용과 링크를 복사했어요. 단톡방에 붙여 넣으세요.');}catch{toast('복사하지 못했어요.','error');}};
    if(admin){
      host.querySelector('[data-notice-edit]').onclick=()=>compose(root,notice,{});
      host.querySelector('[data-notice-delete]').onclick=async ev=>{if(!confirm('이 공지를 삭제할까요? 학생 화면에서 사라집니다.'))return;ev.currentTarget.disabled=true;try{await api('/api/notices/'+encodeURIComponent(notice.id),{method:'DELETE'});toast('공지를 삭제했어요.');navigate({view:'notices'});}catch(error){toast(error.message,'error');ev.currentTarget.disabled=false;}};
      try{const r=await api('/api/notices/'+encodeURIComponent(notice.id)+'/readers');if(stamp!==generation)return;const box=host.querySelector('[data-notice-readers]');const people=list=>list.map(p=>`<span class="reader">${e(p.studentNumber?p.studentNumber+' ':'')}${e(p.name)}</span>`).join('')||'<span class="muted">없음</span>';box.innerHTML=`<div class="readers-head"><b>읽음 ${r.read.length}</b><span class="muted">/ ${r.read.length+r.unread.length}명</span></div><details ${r.unread.length?'open':''}><summary>아직 안 읽은 사람 ${r.unread.length}명</summary><div class="reader-list">${people(r.unread)}</div></details><details><summary>읽은 사람 ${r.read.length}명</summary><div class="reader-list">${people(r.read)}</div></details>`;}catch(error){const box=host.querySelector('[data-notice-readers]');if(box)box.innerHTML=`<p class="muted">${e(error.message)}</p>`;}
    }
    if(!notice.read){notice.read=true;try{await api('/api/notices/'+encodeURIComponent(notice.id)+'/read',{method:'POST'});root.querySelector(`[data-notice-open="${CSS.escape(notice.id)}"]`)?.classList.remove('is-unread');setNoticeBadge(badgeCount()-1);onUnread?.(list.filter(n=>!n.read));}catch{notice.read=false;}}
  }

  function shareText(n){return `[The Lion's Pride 공지] ${n.title}${n.dueAt?`\n마감: ${due(n.dueAt)}`:''}\n\n${(n.body||'').slice(0,400)}\n\nPrideDesk에서 보기: ${noticeUrl(n.id)}`;}
  async function share(n){
    try{await kakaoShareNotice(n,noticeUrl(n.id));}
    catch(error){
      if(navigator.share){try{await navigator.share({text:`[The Lion's Pride ${KIND_LABEL[n.kind]||'공지'}] ${n.title}${n.dueAt?`\n마감: ${due(n.dueAt)}`:''}\n\n${(n.body||'').slice(0,300)}`,url:noticeUrl(n.id)});return;}catch(shareError){if(shareError?.name==='AbortError')return;}}
      try{await navigator.clipboard.writeText(shareText(n));toast('카카오톡을 열 수 없어 내용을 복사했어요. 단톡방에 붙여 넣으세요.');}catch{toast(error.message||'공유하지 못했어요.','error');}
    }
  }

  function compose(root,notice,route){
    const d=document.createElement('dialog');d.className='modal notice-compose';d.setAttribute('aria-label',notice?'공지 수정':'공지 쓰기');
    d.innerHTML=`<form class="modal-card"><div class="modal-head"><h2>${notice?'공지 수정':'새 공지'}</h2><button type="button" data-cancel aria-label="닫기">×</button></div>
    <div class="kind-picker" role="radiogroup" aria-label="종류">${Object.entries(KIND_LABEL).map(([k,l])=>`<label><input type="radio" name="kind" value="${k}" ${(notice?.kind||'notice')===k?'checked':''}><span>${l}</span></label>`).join('')}</div>
    <label class="field"><span>제목</span><input name="title" maxlength="80" required value="${e(notice?.title||'')}" placeholder="예: 120주년호 사진은 금요일까지 PrideDesk로"></label>
    <label class="field"><span>내용</span><textarea name="body" maxlength="4000" rows="7" placeholder="단톡방에 그대로 공유돼요. 핵심만 짧게 써 주세요.">${e(notice?.body||'')}</textarea></label>
    <div class="compose-row"><label class="field"><span>마감 (선택)</span><input type="datetime-local" name="dueAt" value="${e(localInput(notice?.dueAt))}"></label><label class="checkbox"><input type="checkbox" name="pinned" ${notice?.pinned?'checked':''}><span>맨 위에 고정</span></label></div>
    <p role="status" data-compose-status></p><div class="form-actions"><button type="button" data-cancel>취소</button>${notice?'':'<button type="submit" name="then" value="share">올리고 카톡 공유</button>'}<button class="btn-primary" type="submit" name="then" value="save">${notice?'저장':'올리기'}</button></div></form>`;
    document.body.append(d);d.showModal();d.classList.add('is-open');d.querySelector('[name=title]').focus();
    d.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=()=>d.close());d.addEventListener('close',()=>d.remove(),{once:true});
    const form=d.querySelector('form');
    form.onsubmit=async ev=>{
      ev.preventDefault();const then=ev.submitter?.value||'save',fd=new FormData(form);
      const payload={title:fd.get('title'),body:fd.get('body'),kind:fd.get('kind'),pinned:fd.get('pinned')==='on',dueAt:fromLocal(fd.get('dueAt'))};
      form.querySelectorAll('button,input,textarea').forEach(x=>x.disabled=true);form.querySelector('[data-compose-status]').textContent='저장하는 중…';
      try{
        const saved=await api(notice?'/api/notices/'+encodeURIComponent(notice.id):'/api/notices',{method:notice?'PATCH':'POST',body:JSON.stringify(payload)});
        d.close();toast(notice?'공지를 수정했어요.':'공지를 올렸어요.');
        if(then==='share')await share(saved);
        navigate({view:'notices',notice:saved.id});
      }catch(error){form.querySelectorAll('button,input,textarea').forEach(x=>x.disabled=false);form.querySelector('[data-compose-status]').textContent=error.message;}
    };
  }
  return {render,cancel};
}
