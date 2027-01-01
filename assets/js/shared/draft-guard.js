// Keeps unsaved writing on this device until the server confirms it, and walks
// the writer through signing in again when the session ends mid-sentence.
import {escapeHtml as e} from './ui.js';
import {editorialUrl} from '../config.js';
const PREFIX='pridedesk:draft:',RETURN='pridedesk:return',KEEP_MS=14*86400000;
const read=key=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};

export function createDraftGuard(owner){
  const key=id=>`${PREFIX}${owner}:${id}`;
  try{for(const k of Object.keys(localStorage))if(k.startsWith(PREFIX)&&!(Date.now()-Number(read(k)?.at||0)<KEEP_MS))localStorage.removeItem(k);}catch{}
  return {
    keep(id,data){try{localStorage.setItem(key(id),JSON.stringify({at:Date.now(),data}));return true;}catch{return false;}},
    read:id=>read(key(id)),
    drop(id){try{localStorage.removeItem(key(id));}catch{}}
  };
}
export const sessionEnded=error=>error?.status===401;

export function askSignIn(){
  if(document.querySelector('[data-session-ended]'))return;
  const bar=document.createElement('div');bar.className='session-ended';bar.dataset.sessionEnded='';bar.setAttribute('role','alert');
  bar.innerHTML='<div><b>로그인 시간이 끝났어요</b><p>쓰던 내용은 이 기기에 보관했어요. 다시 로그인하면 이어서 쓸 수 있어요.</p></div><button type="button" class="btn-primary">다시 로그인</button>';
  bar.querySelector('button').onclick=()=>{try{sessionStorage.setItem(RETURN,location.pathname+location.hash);}catch{}location.href=editorialUrl('/editorial/login/?reason=login&returnTo='+encodeURIComponent(location.pathname));};
  document.body.append(bar);
}
// After signing in, go back to the article that was open.
export function resumeRoute(){
  try{const saved=sessionStorage.getItem(RETURN);sessionStorage.removeItem(RETURN);if(saved&&!location.hash&&saved.startsWith(location.pathname+'#'))history.replaceState(null,'',saved);}catch{}
}
export function offerRestore(host,kept,savedAt,{restore,discard}){
  const box=document.createElement('div');box.className='draft-restore';box.setAttribute('role','status');
  const time=new Date(kept.at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}),newer=savedAt&&new Date(savedAt).getTime()>kept.at;
  box.innerHTML=`<div><b>저장되지 않은 내용이 있어요</b><p>${e(time)}에 쓰던 내용이에요.${newer?' 그 뒤에 저장된 내용이 따로 있으니 확인하고 골라 주세요.':''}</p></div><button type="button" class="btn-primary" data-draft-restore>되살리기</button><button type="button" data-draft-discard>버리기</button>`;
  box.querySelector('[data-draft-restore]').onclick=()=>{box.remove();restore();};
  box.querySelector('[data-draft-discard]').onclick=()=>{box.remove();discard();};
  host.prepend(box);
}
