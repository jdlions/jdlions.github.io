// Shared checklists: the new school year wizard and the handover screen.
// Ticks are stored on the server, so every device and the next editor see them.
import {api} from '../services/api-client.js';
import {escapeHtml as e,toast,loadingState} from '../shared/ui.js';
import {kakaoShareLink} from '../shared/kakao-share.js';
import {editorialConfig} from '../config.js';

const day=v=>v?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric'}).format(new Date(v)):'';
const daysSince=(v,now)=>v?Math.floor((Date.parse(now)-Date.parse(v))/86400000):null;

export const NEW_YEAR_STEPS=[
  {id:'graduates',title:'졸업·탈퇴 부원 정리',body:'부원 현황 맨 아래 ‘졸업 기수 정리’에서 기수를 고르면 한 번에 비활성으로 바뀌어요. 쓴 기사와 사진은 그대로 남아요. 학번은 부원이 새 학년에 로그인하면 자동으로 바뀌니 손대지 않아도 돼요.',action:'졸업 기수 정리하기',route:{view:'members'}},
  {id:'code',title:'새 가입 코드 만들기',body:'작년 코드는 졸업생도 알고 있어요. 부원 현황 아래 ‘학생 공통 가입 코드 설정’에서 12자 이상 새 코드로 바꿔 주세요.',action:'가입 코드 바꾸기',route:{view:'members'}},
  {id:'invite',title:'신입 부원에게 가입 링크 보내기',body:'단톡방에 가입 링크를 공유하고, 가입 코드는 따로 알려 주세요. 가입하면 부원 현황에 바로 떠요.',action:'카톡으로 가입 링크 공유',share:true},
  {id:'photo',title:'신입 부원 사진 업로드 확인',body:'신입 부원 한 명에게 사진을 한 장 올려 보라고 해 주세요. ‘권한이 없어요’라고 뜨면 사진 폴더를 열어 공유에 신입 부원을 편집자로 추가해야 해요.',action:'사진 폴더 열기',folder:true},
  {id:'handover',title:'운영진 인계',body:'관리자 계정과 서비스 소유권을 다음 운영진에게 넘겨요. 할 일이 ‘인계·점검’에 정리돼 있어요.',action:'인계·점검 열기',route:{view:'handover'}},
  {id:'project',title:'새 호수 편집 파일 준비',body:'편집 파일에서 올해 호수 프로젝트를 만들어 두면 편집 파일 버전이 거기에 쌓여요.',action:'편집 파일 열기',route:{view:'files'}},
  {id:'assign',title:'첫 과제 배부',body:'신입 부원이 다 들어온 뒤에 과제를 만들고 배부해 주세요. 배부하면 부원 홈의 ‘다음 할 일’에 바로 떠요.',action:'과제 만들기',route:{view:'assignments',action:'new'}},
];
export const HANDOVER=[
  {title:'1. 계정과 권한',note:'이 네 개는 꼭 만나서 같이 해 주세요. 비밀번호는 메신저에 남기지 마세요.',items:[
    {id:'editor-account',title:'관리자 공용 계정(editor@joongdong.hs.kr)',body:'비밀번호를 새로 정하고, 2단계 인증 기기를 다음 편집장 휴대폰으로 바꿔요. 이 계정이 PrideDesk 관리자예요.'},
    {id:'teacher',title:'지도교사를 두 번째 관리자로 등록',body:'부원 → 회원 등록 → 역할 ‘관리자’. 공용 계정이 잠겨도 들어갈 수 있는 비상 열쇠예요.',route:{view:'members'},action:'부원 열기'},
    {id:'editors',title:'편집 작업자 이름 바꾸기',body:'편집 파일 기록에 남는 편집장·부편집장 이름이에요.',route:{view:'editor-settings'},action:'편집자·알림 열기'},
    {id:'drive',title:'구글 드라이브 폴더 소유자 확인',body:'사진 폴더와 편집 파일 폴더가 졸업할 사람 개인 계정에 있으면, 학교 계정이 삭제될 때 같이 사라져요. 공용 계정이 소유하게 바꿔 주세요.',folder:true,action:'사진 폴더 열기'},
  ]},
  {title:'2. 서비스 소유권',note:'PrideDesk와 홈페이지가 돌아가는 곳이에요. 다음 담당자를 초대한 뒤에 나가야 해요. 먼저 나가면 아무도 못 들어가요.',items:[
    {id:'github',title:'GitHub (jdlions)',body:'홈페이지와 PrideDesk의 코드가 있어요. 다음 담당자를 Owner로 초대해요.',href:'https://github.com/jdlions'},
    {id:'cloudflare',title:'Cloudflare',body:'PrideDesk 서버와 데이터베이스예요. 기사와 부원 정보가 전부 여기 있어서 제일 중요해요.',href:'https://dash.cloudflare.com'},
    {id:'vercel',title:'Vercel',body:'PrideDesk 화면을 보여 주는 곳이에요.',href:'https://vercel.com/dashboard'},
    {id:'deploy-token',title:'자동 배포 토큰 교체',body:'GitHub에 저장된 Cloudflare·Vercel 토큰은 만든 사람 계정에 묶여 있어요. 새 담당자가 새로 만들어 바꿔야 코드 수정이 계속 반영돼요.',href:'https://github.com/jdlions/jdlions.github.io#자동-배포-토큰-바꾸기'},
    {id:'google-cloud',title:'Google Cloud 콘솔',body:'학교 구글 로그인 설정이에요. 없어지면 아무도 로그인하지 못해요.',href:'https://console.cloud.google.com'},
    {id:'kakao',title:'Kakao Developers',body:'카톡 공유 버튼에 쓰여요. 제품 링크 관리에 PrideDesk 주소가 등록돼 있어야 해요.',href:'https://developers.kakao.com'},
    {id:'search',title:'Google Search Console',body:'홈페이지가 검색에 나오게 관리하는 곳이에요. 사용자 및 권한에서 소유자를 추가해요.',href:'https://search.google.com/search-console'},
  ]},
  {title:'3. 같이 한 번씩 해 보기',note:'옆에서 보면서 다음 편집장이 직접 눌러 보는 게 제일 빨라요. 한 시간이면 충분해요.',items:[
    {id:'try-notice',title:'공지 쓰고 단톡방에 공유',body:'읽은 사람이 집계되는 것까지 확인해요.',route:{view:'notices',compose:'1'},action:'공지 쓰기'},
    {id:'try-assign',title:'연습 과제 만들고 배부, 그다음 삭제',body:'대상을 한 명만 골라서 연습해요.',route:{view:'assignments',action:'new'},action:'과제 만들기'},
    {id:'try-review',title:'기사 한 편 검토',body:'보드에서 검토 모드를 열고 피드백을 써서 수정 요청까지 보내 봐요.',route:{view:'board'},action:'보드 열기'},
    {id:'try-export',title:'원고 내려받기',body:'보드의 ‘원고 내려받기’로 워드 파일을 받아 편집 프로그램에 넣어 봐요.',route:{view:'board'},action:'보드 열기'},
    {id:'try-files',title:'편집 시작하고 새 버전 올리기',body:'잠금이 걸리고 풀리는 것을 확인해요.',route:{view:'files'},action:'편집 파일 열기'},
    {id:'guide',title:'사용법 가이드 같이 읽기',body:'막히면 제일 먼저 볼 문서예요.',href:'/guide/'},
  ]},
];

// Plain-language health rows from the numbers the server reports.
export function healthRows({status:s,now}){
  const rows=[],add=(tone,title,body,route,action)=>rows.push({tone,title,body,route,action});
  s.admins>=2?add('ok','관리자 계정',`${s.admins}개가 등록돼 있어요.`):add('warn','관리자 계정이 하나뿐이에요','이 계정이 잠기면 아무도 관리할 수 없어요. 지도교사를 관리자로 등록해 두세요.',{view:'members'},'등록하기');
  s.ended?add('warn',`활동이 끝난 기수 ${s.ended}명이 아직 활성이에요`,'로그인할 수 있는 상태예요. 졸업 기수 정리에서 한 번에 바꿀 수 있어요.',{view:'members'},'정리하기'):add('ok','부원 명단',`활동 중인 부원 ${s.students}명${s.neverLoggedIn?`, 아직 로그인 안 한 부원 ${s.neverLoggedIn}명`:''}이에요.`);
  const age=daysSince(s.signupUpdatedAt,now);
  !s.signupEnabled?add('info','학생 가입이 꺼져 있어요','신입 부원을 받을 때 켜 주세요.',{view:'members'},'가입 설정'):age>330?add('warn','가입 코드가 1년 가까이 그대로예요','졸업생도 아는 코드예요. 새로 바꿔 주세요.',{view:'members'},'코드 바꾸기'):add('ok','학생 가입',`열려 있어요. 가입 코드는 ${day(s.signupUpdatedAt)||'이전'}에 바꿨어요.`);
  s.editors>=2?add('ok','편집 작업자','편집장과 부편집장 이름이 있어요.'):add('warn','편집 작업자 이름이 비어 있어요','편집 파일을 시작하려면 필요해요.',{view:'editor-settings'},'입력하기');
  const locked=daysSince(s.lockStartedAt,now);if(s.lockStartedAt)add(locked>=3?'warn':'info',`${s.lockOwner||'누군가'}님이 편집 파일 작업 중이에요`,locked>=3?`${locked}일째예요. 작업이 끝났는지 물어봐 주세요.`:'끝나면 새 버전을 올려야 다른 사람이 이어받을 수 있어요.',{view:'files'},'편집 파일');
  if(s.waitingReview)add('info',`결론을 기다리는 기사 ${s.waitingReview}개`,'승인하거나 수정 요청을 보내 주세요.',{view:'board'},'보드 열기');
  s.serverErrors?add('warn',`최근 30일 서버 오류 ${s.serverErrors}건`,'부원이 제출하다 겪은 오류예요.',{view:'student-activity',error:'any'},'확인하기'):add('ok','제출 오류','최근 30일 동안 서버 오류가 없어요.');
  add(s.lastPhotoAt?'ok':'info','사진 업로드',s.lastPhotoAt?`마지막 사진은 ${day(s.lastPhotoAt)}에 올라왔어요.`:'아직 올라온 사진이 없어요.');
  editorialConfig.kakaoJsKey?add('ok','카톡 공유','연결돼 있어요.'):add('info','카톡 공유가 연결되지 않았어요','공유 버튼을 누르면 내용이 복사돼요.');
  return rows.sort((a,b)=>['warn','info','ok'].indexOf(a.tone)-['warn','info','ok'].indexOf(b.tone));
}

async function shareInvite(){
  const url=`${location.origin}/signup/`;
  try{await kakaoShareLink({title:"The Lion's Pride 신입 부원 가입 안내",description:'학교 Google 계정으로 PrideDesk에 가입해 주세요. 가입 코드는 따로 알려드려요.',url,button:'가입하러 가기'});}
  catch{try{await navigator.clipboard.writeText(`[The Lion's Pride] PrideDesk 가입 링크: ${url}\n학교 Google 계정으로 로그인하고, 가입 코드는 따로 알려드려요.`);toast('가입 안내를 복사했어요. 단톡방에 붙여 넣으세요.');}catch{toast('공유하지 못했어요.','error');}}
}

export function createOperations(navigate){
  let stamp=0;
  function bind(root,data,prefix,paint,steps){
    root.querySelectorAll('[data-op-done]').forEach(c=>c.onchange=async()=>{
      const id=`${prefix}:${c.dataset.opDone}`,done=c.checked;c.disabled=true;
      try{await api('/api/admin/operations',{method:'PUT',body:JSON.stringify({id,done})});if(done)data.checks[id]=new Date().toISOString();else delete data.checks[id];if(root.isConnected)paint();root.querySelector(`[data-op-done="${c.dataset.opDone}"]`)?.focus({preventScroll:true});}
      catch(error){c.checked=!done;c.disabled=false;toast(error.message,'error');}
    });
    root.querySelectorAll('[data-op-go]').forEach(b=>b.onclick=()=>{const s=steps.find(x=>x.id===b.dataset.opGo);if(s.share)void shareInvite();else navigate(s.route);});
    root.querySelectorAll('[data-health-go]').forEach(b=>b.onclick=()=>navigate(JSON.parse(b.dataset.healthGo)));
  }
  const action=(s,data)=>s.folder?(data.photoFolderUrl?`<a class="button" href="${e(data.photoFolderUrl)}" target="_blank" rel="noopener">${e(s.action)} ↗</a>`:''):s.href?`<a class="button" href="${e(s.href)}" target="_blank" rel="noopener">열기 ↗</a>`:s.action?`<button type="button" class="${s.share?'btn-kakao':''}" data-op-go="${s.id}">${e(s.action)} →</button>`:'';
  const step=(s,n,data,prefix)=>{const at=data.checks[`${prefix}:${s.id}`];return `<li class="ny-step ${at?'is-done':''}"><span class="ny-num" aria-hidden="true">${at?'✓':n}</span><div class="ny-body"><h3>${e(s.title)}</h3><p>${e(s.body)}</p><div class="ny-actions">${action(s,data)}<label class="ny-check"><input type="checkbox" data-op-done="${s.id}" ${at?'checked':''}> ${at?`완료 · ${e(day(at))}`:'완료로 표시'}</label></div></div></li>`;};
  async function load(root,title,draw){
    const mine=++stamp;root.innerHTML=loadingState(title+' 불러오는 중…');
    try{const data=await api('/api/admin/operations');if(mine===stamp&&root.isConnected)draw({checks:{},status:{},...data});}
    catch(error){if(mine!==stamp||!root.isConnected)return;root.innerHTML=`<div class="notice notice--error" role="status">${e(error.message)} <button type="button">다시 시도</button></div>`;root.querySelector('button').onclick=()=>load(root,title,draw);}
  }
  function newYear(root,year=new Date().getFullYear()){
    return load(root,'새 학년 마법사',data=>{const prefix=`year-${year}`,paint=()=>{
      const count=NEW_YEAR_STEPS.filter(s=>data.checks[`${prefix}:${s.id}`]).length;
      root.innerHTML=`<header class="page-head"><div><p class="eyebrow">설정 · ${year}학년도</p><h1>새 학년 마법사</h1><p>3월 첫 주에 위에서부터 차례대로 하면 돼요. 체크한 내용은 다른 기기에서도 똑같이 보여요.</p></div><div class="ny-progress"><b>${count}</b> / ${NEW_YEAR_STEPS.length} 완료</div></header><ol class="ny-steps">${NEW_YEAR_STEPS.map((s,i)=>step(s,i+1,data,prefix)).join('')}</ol>${count===NEW_YEAR_STEPS.length?'<p class="ny-finish">새 학년 준비가 모두 끝났어요.</p>':''}`;
      bind(root,data,prefix,paint,NEW_YEAR_STEPS);};paint();});
  }
  function handover(root,year=new Date().getFullYear()){
    return load(root,'인계·점검',data=>{const prefix=`handover-${year}`,all=HANDOVER.flatMap(g=>g.items),health=healthRows(data),paint=()=>{
      const count=all.filter(s=>data.checks[`${prefix}:${s.id}`]).length,warn=health.filter(h=>h.tone==='warn').length;
      root.innerHTML=`<header class="page-head"><div><p class="eyebrow">설정 · ${year}년</p><h1>인계·점검</h1><p>지금 상태를 확인하고, 다음 운영진에게 넘길 것을 하나씩 체크해요.</p></div><div class="ny-progress"><b>${count}</b> / ${all.length} 완료</div></header>
      <section class="health panel" aria-label="현재 상태"><h2>${warn?`확인할 것이 ${warn}개 있어요`:'모두 정상이에요'}</h2><ul>${health.map(h=>`<li class="is-${h.tone}"><span class="health-dot" aria-hidden="true"></span><div><b>${e(h.title)}</b><small>${e(h.body)}</small></div>${h.route&&h.tone!=='ok'?`<button type="button" data-health-go="${e(JSON.stringify(h.route))}">${e(h.action)}</button>`:''}</li>`).join('')}</ul></section>
      ${HANDOVER.map(g=>`<section class="handover-group"><h2>${e(g.title)}</h2><p>${e(g.note)}</p><ol class="ny-steps">${g.items.map((s,i)=>step(s,i+1,data,prefix)).join('')}</ol></section>`).join('')}${count===all.length?'<p class="ny-finish">인계가 끝났어요. 수고 많았어요.</p>':''}`;
      bind(root,data,prefix,paint,all);};paint();});
  }
  return {newYear,handover,cancel(){stamp++;}};
}
