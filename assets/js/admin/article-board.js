// Kanban view of assignment slots for one campaign: where every article stands.
import {escapeHtml as e,emptyState} from '../shared/ui.js';

export const BOARD_COLUMNS=[
  {key:'unwritten',label:'미작성',match:s=>!s},
  {key:'draft',label:'작성 중',match:s=>s==='draft'},
  {key:'review',label:'검토 대기',match:s=>s==='submitted'||s==='reviewing'},
  {key:'revision',label:'수정 요청',match:s=>s==='revision_requested'||s==='hold'},
  {key:'done',label:'승인',match:s=>s==='approved'||s==='scheduled'},
];
const TYPE={school:'학교',feature:'피처',opinion:'오피니언',culture:'문화',sports:'스포츠',other:'기타'};
const ago=v=>{if(!v)return '';const m=(Date.now()-new Date(v).getTime())/60000;return m<1?'방금':m<60?`${Math.floor(m)}분 전`:m<1440?`${Math.floor(m/60)}시간 전`:`${Math.floor(m/1440)}일 전`;};

export function pickCampaign(campaigns,wanted){
  if(wanted&&campaigns.some(c=>c.id===wanted))return wanted;
  const live=campaigns.filter(c=>c.status==='active');
  return (live[0]||campaigns.find(c=>c.status!=='draft')||campaigns[0])?.id||'';
}

export function groupBoard(rows){
  return BOARD_COLUMNS.map(col=>({...col,items:rows.filter(r=>col.match(r.articleStatus||null)).sort((a,b)=>new Date(a.articleUpdatedAt||0)-new Date(b.articleUpdatedAt||0))}));
}

export function renderBoard(root,{campaigns,assignments,campaignId,onCampaign,onOpen,onExport}){
  const current=pickCampaign(campaigns,campaignId),rows=assignments.filter(a=>a.campaignId===current),cols=groupBoard(rows);
  const done=cols.find(c=>c.key==='done').items.length+cols.find(c=>c.key==='review').items.length;
  root.innerHTML=`<header class="page-head"><div><p class="eyebrow">PrideDesk · 기사 보드</p><h1>기사 보드</h1><p>${rows.length?`기사 ${rows.length}개 중 ${done}개 제출 · 카드를 누르면 검토 화면이 열려요`:'과제를 고르면 기사 진행 상황이 보여요'}</p></div>${campaigns.length?`<div class="board-tools">${rows.some(r=>r.articleId)&&onExport?'<button type="button" data-board-export>원고 내려받기 (Word)</button>':''}<label class="board-campaign"><span class="sr-only">과제 선택</span><select data-board-campaign>${campaigns.filter(c=>c.status!=='draft').map(c=>`<option value="${e(c.id)}" ${c.id===current?'selected':''}>${e(c.name)}${c.status==='closed'?' (종료)':''}</option>`).join('')}</select></label></div>`:''}</header>
  ${rows.length?`<div class="board" role="list">${cols.map(col=>`<section class="board-col board-col--${col.key}" role="listitem" aria-label="${col.label} ${col.items.length}개"><header><b>${col.label}</b><span>${col.items.length}</span></header><div class="board-cards">${col.items.map(a=>{const name=a.studentName||'이름 미확인';return a.articleId?`<button type="button" class="board-card" data-board-open="${e(a.articleId)}" data-board-col="${col.key}"><b>${e(a.slotName)}${a.ordinal>1?` ${a.ordinal}`:''}</b><span class="board-meta"><span class="board-type">${e(TYPE[a.articleType]||a.articleType)}</span>${e(name)}${a.articleUpdatedAt?` · ${ago(a.articleUpdatedAt)}`:''}</span></button>`:`<div class="board-card is-empty"><b>${e(a.slotName)}${a.ordinal>1?` ${a.ordinal}`:''}</b><span class="board-meta"><span class="board-type">${e(TYPE[a.articleType]||a.articleType)}</span>${e(name)}</span></div>`;}).join('')||'<p class="board-empty">없음</p>'}</div></section>`).join('')}</div>`:emptyState(campaigns.length?'이 과제에 배부된 기사가 없어요':'아직 과제가 없어요','과제 탭에서 과제를 만들고 배부하면 여기서 진행 상황을 볼 수 있어요.')}`;
  root.querySelector('[data-board-campaign]')?.addEventListener('change',ev=>onCampaign(ev.target.value));
  root.querySelector('[data-board-export]')?.addEventListener('click',ev=>onExport(campaigns.find(c=>c.id===current),rows,ev.currentTarget));
  root.querySelectorAll('[data-board-open]').forEach(b=>b.onclick=()=>{const col=b.dataset.boardCol,queue=[...root.querySelectorAll(`[data-board-col="${col}"]`)].map(x=>x.dataset.boardOpen);onOpen(b.dataset.boardOpen,col==='review'?queue:[]);});
}
