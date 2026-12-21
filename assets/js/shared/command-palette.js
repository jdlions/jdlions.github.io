// Ctrl/⌘+K quick search: jump to any screen or action without hunting through menus.
import {escapeHtml as e} from './ui.js';

const norm=s=>String(s||'').toLowerCase().replace(/\s+/g,'');
export function rankCommands(commands,query){
  const q=norm(query);if(!q)return commands.slice();
  return commands.map(c=>{const hay=norm(c.label+' '+(c.keywords||'')+' '+(c.group||''));const i=hay.indexOf(q);return {c,score:i<0?-1:(norm(c.label).startsWith(q)?0:1)+i/100};}).filter(x=>x.score>=0).sort((a,b)=>a.score-b.score).map(x=>x.c);
}

export function initCommandPalette({commands,search}){
  let dialog,active=0,list=[],opener=null;
  function close(){if(!dialog)return;dialog.close();}
  function run(item){close();item?.run?.();}
  function paint(){
    const q=dialog.querySelector('input').value.trim();
    list=rankCommands(commands,q);
    if(q&&search)list.push({label:`"${q}" 기사 검색`,group:'검색',icon:'⌕',run:()=>search(q)});
    active=Math.min(active,Math.max(0,list.length-1));
    const box=dialog.querySelector('[data-cmd-list]');
    let lastGroup='';
    box.innerHTML=list.length?list.map((c,i)=>{const head=c.group!==lastGroup?`<li class="cmd-group" role="presentation">${e(c.group||'')}</li>`:'';lastGroup=c.group;return `${head}<li role="option" id="cmd-${i}" class="cmd-item ${i===active?'is-active':''}" aria-selected="${i===active}" data-cmd="${i}"><span class="cmd-icon" aria-hidden="true">${e(c.icon||'→')}</span><span class="cmd-label">${e(c.label)}</span>${c.hint?`<small>${e(c.hint)}</small>`:''}</li>`;}).join(''):'<li class="cmd-empty">찾는 화면이 없어요</li>';
    dialog.querySelector('input').setAttribute('aria-activedescendant',list.length?`cmd-${active}`:'');
    box.querySelectorAll('[data-cmd]').forEach(li=>{li.onmousemove=()=>{if(active!==Number(li.dataset.cmd)){active=Number(li.dataset.cmd);paint();}};li.onclick=()=>run(list[Number(li.dataset.cmd)]);});
    box.querySelector('.is-active')?.scrollIntoView({block:'nearest'});
  }
  function open(){
    if(document.querySelector('dialog[open]:not(.cmd-palette)'))return;
    opener=document.activeElement;
    dialog=document.createElement('dialog');dialog.className='cmd-palette';dialog.setAttribute('aria-label','빠른 검색');
    dialog.innerHTML=`<div class="cmd-box"><div class="cmd-input"><span aria-hidden="true">⌕</span><input type="text" role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-autocomplete="list" placeholder="어디로 갈까요? 화면·할 일·기사 제목" autocomplete="off"><kbd>Esc</kbd></div><ul class="cmd-list" id="cmd-list" role="listbox" data-cmd-list></ul></div>`;
    document.body.append(dialog);dialog.showModal();
    const input=dialog.querySelector('input');active=0;paint();input.focus();
    input.oninput=()=>{active=0;paint();};
    input.onkeydown=ev=>{if(ev.isComposing)return;if(ev.key==='ArrowDown'){ev.preventDefault();active=(active+1)%Math.max(1,list.length);paint();}else if(ev.key==='ArrowUp'){ev.preventDefault();active=(active-1+list.length)%Math.max(1,list.length);paint();}else if(ev.key==='Enter'){ev.preventDefault();run(list[active]);}};
    dialog.addEventListener('click',ev=>{if(ev.target===dialog)close();});
    dialog.addEventListener('close',()=>{dialog.remove();dialog=null;if(opener?.isConnected)opener.focus?.();},{once:true});
  }
  document.addEventListener('keydown',ev=>{if((ev.ctrlKey||ev.metaKey)&&!ev.altKey&&(ev.key==='k'||ev.key==='K')){ev.preventDefault();dialog?close():open();}});
  document.querySelectorAll('[data-open-palette]').forEach(b=>b.onclick=open);
  return {open,close};
}
