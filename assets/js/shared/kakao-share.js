// Kakao Talk share (default text template). The SDK loads on first use only.
import {editorialConfig} from '../config.js';

const SDK='https://t1.kakaocdn.net/kakao_js_sdk/2.8.2/kakao.min.js';
const SRI='sha384-zt/G7/KfaRQ9dT/QIkS0ujMtzouJqzuSJcXVQu50x0rl/+mD1dc70AeOejVbMD9E';
let loading=null;

export function loadKakao(){
  if(window.Kakao?.Share)return Promise.resolve(window.Kakao);
  if(!editorialConfig.kakaoJsKey)return Promise.reject(new Error('카카오 공유가 설정되지 않았어요.'));
  loading??=new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src=SDK;s.integrity=SRI;s.crossOrigin='anonymous';s.async=true;
    s.onload=()=>window.Kakao?resolve(window.Kakao):reject(new Error('카카오 SDK를 불러오지 못했어요.'));
    s.onerror=()=>{loading=null;s.remove();reject(new Error('카카오 SDK를 불러오지 못했어요.'));};
    document.head.append(s);
  }).then(Kakao=>{if(!Kakao.isInitialized())Kakao.init(editorialConfig.kakaoJsKey);return Kakao;});
  return loading;
}

const IMAGE='https://pridesk.vercel.app/assets/images/pridedesk-social.jpg';
export function noticeTemplate(notice,url){
  const kind={deadline:'⏰ 마감',photo:'📷 사진 요청'}[notice.kind]||'📢 공지';
  const body=String(notice.body||'').replace(/\s+/g,' ').trim();
  const due=notice.dueAt?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'numeric',minute:'2-digit'}).format(new Date(notice.dueAt)):'';
  const description=[due&&`마감 ${due}`,body].filter(Boolean).join(' · ');
  const link={webUrl:url,mobileWebUrl:url};
  return {objectType:'feed',content:{title:`[${kind}] ${notice.title}`.slice(0,80),description:(description||'PrideDesk에서 확인해 주세요.').slice(0,120),imageUrl:IMAGE,imageWidth:1200,imageHeight:630,link},buttons:[{title:'PrideDesk에서 보기',link}]};
}

export async function kakaoShareNotice(notice,url){
  const Kakao=await loadKakao();
  Kakao.Share.sendDefault(noticeTemplate(notice,url));
}

export async function kakaoShareReminder({title,due,url}){
  const Kakao=await loadKakao();
  const when=due?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'numeric',minute:'2-digit'}).format(new Date(due)):'';
  const link={webUrl:url,mobileWebUrl:url};
  Kakao.Share.sendDefault({objectType:'feed',content:{title:`⏰ ${title}`.slice(0,80),description:`${when?`마감 ${when} · `:''}아직 제출 안 했으면 PrideDesk에서 제출해 주세요`.slice(0,120),imageUrl:IMAGE,imageWidth:1200,imageHeight:630,link},buttons:[{title:'PrideDesk 열기',link}]});
}

export async function kakaoShareLink({title,description,url,button='열기'}){
  const Kakao=await loadKakao();const link={webUrl:url,mobileWebUrl:url};
  Kakao.Share.sendDefault({objectType:'feed',content:{title:String(title).slice(0,80),description:String(description||'').slice(0,120),imageUrl:IMAGE,imageWidth:1200,imageHeight:630,link},buttons:[{title:button,link}]});
}
