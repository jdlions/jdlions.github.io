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

export function noticeTemplate(notice,url){
  const kind={deadline:'⏰ 마감',photo:'📷 사진 요청'}[notice.kind]||'📢 공지';
  const text=`[${kind}] ${notice.title}\n\n${String(notice.body||'').slice(0,160)}${String(notice.body||'').length>160?'…':''}`;
  return {objectType:'text',text:text.slice(0,200),link:{webUrl:url,mobileWebUrl:url},buttonTitle:'PrideDesk에서 보기'};
}

export async function kakaoShareNotice(notice,url){
  const Kakao=await loadKakao();
  Kakao.Share.sendDefault(noticeTemplate(notice,url));
}
