// New school year wizard: a guided checklist over existing screens (no hidden bulk changes).
import {escapeHtml as e,toast} from '../shared/ui.js';
import {kakaoShareLink} from '../shared/kakao-share.js';

const KEY=year=>`pridedesk:new-year:${year}`;
export const NEW_YEAR_STEPS=[
  {id:'graduates',title:'졸업·탈퇴 부원 정리',body:'부원 명단에서 기수 필터로 졸업 기수를 골라 비활성으로 바꿔 주세요. 비활성 부원은 과제 배부에서 빠지고, 쓴 기사와 사진은 그대로 남아요.',action:'부원 명단 열기',route:{view:'members'}},
  {id:'code',title:'새 가입 코드 만들기',body:'작년 코드는 졸업생도 알고 있어요. 부원 명단 아래 가입 코드 설정에서 새 코드로 바꿔 주세요.',action:'가입 코드 바꾸기',route:{view:'members'}},
  {id:'invite',title:'신입 부원에게 가입 링크 보내기',body:'단톡방에 가입 링크를 공유하고, 새 가입 코드는 따로 알려 주세요. 가입하면 부원 명단에 바로 떠요.',action:'카톡으로 가입 링크 공유',share:true},
  {id:'handover',title:'운영진 인계',body:'편집자 설정에서 편집 작업자 이름을 새 운영진으로 바꾸고, 관리자 공용 계정(editor@) 비밀번호를 새로 정해서 다음 편집장에게 직접 전해 주세요.',action:'편집자 설정 열기',route:{view:'editor-settings'}},
  {id:'project',title:'새 호수 편집 파일 준비',body:'편집 파일에서 올해 호수 프로젝트를 만들어 두면 InDesign 파일 버전을 거기에 쌓을 수 있어요.',action:'편집 파일 열기',route:{view:'files'}},
  {id:'assign',title:'첫 과제 배부',body:'기사 > 과제에서 새 과제를 만들고 신입 부원까지 포함해 배부해 주세요. 배부하면 학생 홈의 "다음 할 일"에 바로 떠요.',action:'과제 만들기',route:{view:'assignments',action:'new'}},
];

export function renderNewYear(root,{navigate,year=new Date().getFullYear()}){
  let done={};try{done=JSON.parse(localStorage.getItem(KEY(year))||'{}');}catch{}
  const save=()=>{try{localStorage.setItem(KEY(year),JSON.stringify(done));}catch{}};
  const paint=()=>{
    const count=NEW_YEAR_STEPS.filter(s=>done[s.id]).length;
    root.innerHTML=`<header class="page-head"><div><p class="eyebrow">설정 · ${year}학년도</p><h1>새 학년 마법사</h1><p>3월에 한 번, 위에서부터 차례대로 하면 돼요. 각 단계는 실제 화면으로 바로 이동해요.</p></div><div class="ny-progress" aria-label="진행률"><b>${count}</b> / ${NEW_YEAR_STEPS.length} 완료</div></header>
    <ol class="ny-steps">${NEW_YEAR_STEPS.map((s,i)=>`<li class="ny-step ${done[s.id]?'is-done':''}"><span class="ny-num" aria-hidden="true">${done[s.id]?'✓':i+1}</span><div class="ny-body"><h2>${e(s.title)}</h2><p>${e(s.body)}</p><div class="ny-actions"><button type="button" class="${s.share?'btn-kakao':''}" data-ny-go="${s.id}">${e(s.action)} →</button><label class="ny-check"><input type="checkbox" data-ny-done="${s.id}" ${done[s.id]?'checked':''}> 완료</label></div></div></li>`).join('')}</ol>
    ${count===NEW_YEAR_STEPS.length?'<p class="ny-finish">모두 끝났어요. 올해도 좋은 신문 만들어요 🦁</p>':''}`;
    root.querySelectorAll('[data-ny-done]').forEach(c=>c.onchange=()=>{done[c.dataset.nyDone]=c.checked;save();paint();});
    root.querySelectorAll('[data-ny-go]').forEach(b=>b.onclick=async()=>{const s=NEW_YEAR_STEPS.find(x=>x.id===b.dataset.nyGo);if(!s.share){navigate(s.route);return;}const url=`${location.origin}/signup/`;try{await kakaoShareLink({title:"🦁 The Lion's Pride 신입 부원 가입 안내",description:'학교 Google 계정으로 PrideDesk에 가입해 주세요. 가입 코드는 따로 알려드려요.',url,button:'가입하러 가기'});}catch{try{await navigator.clipboard.writeText(`[The Lion's Pride] PrideDesk 가입 링크: ${url}\n학교 Google 계정으로 로그인하고, 가입 코드는 따로 알려드려요.`);toast('가입 안내를 복사했어요. 단톡방에 붙여 넣으세요.');}catch{toast('공유하지 못했어요.','error');}}});
  };
  paint();
}
