// Photo upload sheet: pick files, add tags, optional one-line caption.
// Replaces the old school/feature type select, source fields and rights checkbox.
import {api} from '../services/api-client.js';
import {escapeHtml as e} from '../shared/ui.js';

export const MAX_TAGS=10,MAX_TAG_LENGTH=20,MAX_FILE_BYTES=15*1024*1024;
const ACCEPTED=['image/jpeg','image/png','image/webp'];
const FALLBACK_SUGGESTIONS=['학교행사','인터뷰','동아리','체육대회','표지후보'];

export function cleanTag(raw){
  return String(raw||'').replace(/^#+/,'').replace(/\s+/g,'').replace(/[<>"'`\u0000-\u001f]/g,'').slice(0,MAX_TAG_LENGTH);
}

export function acceptableFile(file){return ACCEPTED.includes(file.type)&&file.size<=MAX_FILE_BYTES;}

export function createPhotoUpload(form,{onSubmit}){
  const state={files:[],tags:[],urls:new Map(),suggestions:null};
  const $=s=>form.querySelector(s);
  const input=$('[data-upload-files]'),grid=$('[data-upload-previews]'),chips=$('[data-upload-tags]'),tagInput=$('[data-upload-tag-input]'),suggest=$('[data-upload-suggestions]'),title=$('[data-upload-title]'),submit=$('[data-upload-submit]'),drop=$('[data-upload-drop]');

  function urlFor(file){if(!state.urls.has(file))state.urls.set(file,URL.createObjectURL(file));return state.urls.get(file);}
  function paintFiles(){
    const n=state.files.length;
    title.textContent=n?`사진 ${n}장 올리기`:'사진 올리기';
    submit.textContent=n?`${n}장 올리기`:'올리기';
    submit.disabled=!n||form.dataset.uploading==='true';
    drop.classList.toggle('has-files',n>0);
    grid.innerHTML=state.files.map((file,i)=>`<figure class="upload-thumb"><img src="${e(urlFor(file))}" alt="${e(file.name)}"><button type="button" class="upload-thumb-remove" data-remove-file="${i}" aria-label="${e(file.name)} 빼기">×</button></figure>`).join('')+(n?`<label class="upload-thumb upload-thumb-add" aria-label="사진 더 고르기">＋<input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple data-upload-more hidden></label>`:'');
    grid.querySelectorAll('[data-remove-file]').forEach(b=>b.onclick=()=>{const [gone]=state.files.splice(Number(b.dataset.removeFile),1);URL.revokeObjectURL(state.urls.get(gone));state.urls.delete(gone);paintFiles();});
    const more=grid.querySelector('[data-upload-more]');if(more)more.onchange=()=>{addFiles(more.files);more.value='';};
  }
  function addFiles(list){
    const picked=[...list],bad=picked.filter(f=>!acceptableFile(f));
    for(const f of picked)if(acceptableFile(f)&&!state.files.some(x=>x.name===f.name&&x.size===f.size&&x.lastModified===f.lastModified))state.files.push(f);
    status(bad.length?`${bad.length}개는 뺐어요. JPG·PNG·WebP, 장당 15MB 이하만 올릴 수 있어요.`:'');
    paintFiles();
  }
  function paintTags(){
    chips.innerHTML=state.tags.map(t=>`<button type="button" class="tag-chip is-on" data-remove-tag="${e(t)}" aria-label="태그 ${e(t)} 빼기">#${e(t)} <span aria-hidden="true">×</span></button>`).join('');
    chips.querySelectorAll('[data-remove-tag]').forEach(b=>b.onclick=()=>{state.tags=state.tags.filter(t=>t!==b.dataset.removeTag);paintTags();tagInput.focus();});
    tagInput.disabled=state.tags.length>=MAX_TAGS;tagInput.placeholder=state.tags.length>=MAX_TAGS?'태그는 10개까지':(state.tags.length?'태그 더 달기':'#태그 입력 후 Enter');
    paintSuggestions();
  }
  function paintSuggestions(){
    const pool=(state.suggestions?.length?state.suggestions.map(s=>s.tag):FALLBACK_SUGGESTIONS).filter(t=>!state.tags.includes(t)).slice(0,8);
    suggest.innerHTML=pool.map(t=>`<button type="button" class="tag-chip" data-add-tag="${e(t)}">#${e(t)}</button>`).join('');
    suggest.closest('[data-upload-suggest-wrap]').hidden=!pool.length;
    suggest.querySelectorAll('[data-add-tag]').forEach(b=>b.onclick=()=>addTag(b.dataset.addTag));
  }
  function addTag(raw){const tag=cleanTag(raw);if(tag&&!state.tags.includes(tag)&&state.tags.length<MAX_TAGS){state.tags.push(tag);paintTags();}}
  function commitTypedTags(){const parts=tagInput.value.split(/[,\s]+/);tagInput.value='';parts.forEach(addTag);}
  function status(text){$('[data-upload-progress]').textContent=text;}

  input.onchange=()=>{addFiles(input.files);input.value='';};
  tagInput.addEventListener('keydown',ev=>{
    if(ev.isComposing)return;
    if(ev.key==='Enter'||ev.key===','||ev.key===' '){if(tagInput.value.trim()){ev.preventDefault();commitTypedTags();}else if(ev.key==='Enter')ev.preventDefault();}
    else if(ev.key==='Backspace'&&!tagInput.value&&state.tags.length){state.tags.pop();paintTags();}
  });
  tagInput.addEventListener('blur',()=>{if(tagInput.value.trim())commitTypedTags();});
  ['dragenter','dragover'].forEach(t=>drop.addEventListener(t,ev=>{ev.preventDefault();drop.classList.add('is-dragging');}));
  ['dragleave','drop'].forEach(t=>drop.addEventListener(t,ev=>{ev.preventDefault();drop.classList.remove('is-dragging');}));
  drop.addEventListener('drop',ev=>addFiles(ev.dataTransfer?.files||[]));

  form.onsubmit=async ev=>{
    ev.preventDefault();
    if(form.dataset.uploading==='true')return;
    if(tagInput.value.trim())commitTypedTags();
    if(!state.files.length){status('올릴 사진을 먼저 골라 주세요.');return;}
    form.dataset.uploading='true';form.setAttribute('aria-busy','true');const controls=[...form.querySelectorAll('button,input,textarea,select')],was=controls.map(c=>c.disabled);controls.forEach(c=>c.disabled=true);const label=submit.textContent;submit.textContent='올리는 중…';
    try{
      await onSubmit({tags:[...state.tags],caption:$('[name=caption]').value.trim()},[...state.files],progress=>status(progress.pending?`${progress.completed+1}/${progress.total}번째 사진을 올리는 중…`:`${progress.completed}/${progress.total}장 완료`));
      reset();return true;
    }
    finally{delete form.dataset.uploading;form.removeAttribute('aria-busy');controls.forEach((c,i)=>{if(c.isConnected)c.disabled=was[i];});submit.textContent=label;paintFiles();paintTags();}
  };

  function reset(){state.urls.forEach(u=>URL.revokeObjectURL(u));state.urls.clear();state.files=[];state.tags=[];form.reset();status('');paintFiles();paintTags();}
  async function open(){
    paintFiles();paintTags();
    if(state.suggestions===null){state.suggestions=[];try{state.suggestions=await api('/api/photo-tags');}catch{state.suggestions=[];}paintSuggestions();}
  }
  paintFiles();paintTags();
  return {open,reset,state};
}
