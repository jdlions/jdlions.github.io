// Word (.docx) export of finished articles, zipped for the page editor.
// Paragraph styles are named, so InDesign can map them once and reuse them.
import {escapeHtml as e,toast} from '../shared/ui.js';
import {openDialog} from '../shared/dialog.js';
import {BOARD_COLUMNS} from './article-board.js';

const enc=new TextEncoder();
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const CRC=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc=b=>{let c=0xffffffff;for(const x of b)c=CRC[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};

// Stored (uncompressed) ZIP with UTF-8 names; enough for text documents.
export function zip(files){
  const parts=[],central=[];let offset=0;
  for(const [name,content] of files){
    const n=enc.encode(name),data=typeof content==='string'?enc.encode(content):content,sum=crc(data);
    const head=new DataView(new ArrayBuffer(30));[[0,0x04034b50,4],[4,20,2],[6,0x800,2],[12,0x21,2],[14,sum,4],[18,data.length,4],[22,data.length,4],[26,n.length,2]].forEach(([o,v,s])=>s===4?head.setUint32(o,v,true):head.setUint16(o,v,true));
    const dir=new DataView(new ArrayBuffer(46));[[0,0x02014b50,4],[4,20,2],[6,20,2],[8,0x800,2],[14,0x21,2],[16,sum,4],[20,data.length,4],[24,data.length,4],[28,n.length,2],[42,offset,4]].forEach(([o,v,s])=>s===4?dir.setUint32(o,v,true):dir.setUint16(o,v,true));
    parts.push(new Uint8Array(head.buffer),n,data);central.push(new Uint8Array(dir.buffer),n);offset+=30+n.length+data.length;
  }
  const size=central.reduce((a,b)=>a+b.length,0),end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,offset,true);
  const all=[...parts,...central,new Uint8Array(end.buffer)],out=new Uint8Array(all.reduce((a,b)=>a+b.length,0));let at=0;for(const p of all){out.set(p,at);at+=p.length;}return out;
}

// Article HTML -> paragraphs of {text,bold,italic} runs.
export function paragraphs(html){
  const root=new DOMParser().parseFromString(html||'','text/html').body,list=[];let line=[];
  const flush=()=>{if(line.some(r=>r.text.trim()))list.push(line);line=[];};
  const walk=(node,bold,italic)=>{
    if(node.nodeType===3){const text=node.nodeValue.replace(/[\r\n\t]+/g,' ');if(text)line.push({text,bold,italic});return;}
    if(node.nodeType!==1)return;const tag=node.tagName;
    if(tag==='BR'){flush();return;}
    const block=/^(P|DIV|H[1-6]|LI|UL|OL|BLOCKQUOTE|PRE|TR|TABLE)$/.test(tag);if(block)flush();
    for(const child of node.childNodes)walk(child,bold||/^(B|STRONG|H[1-6])$/.test(tag),italic||/^(I|EM)$/.test(tag));
    if(block)flush();
  };
  walk(root,false,false);flush();return list;
}
export function docx({titleKo,titleEn,byline,html}){
  const para=(style,runs)=>`<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${runs.map(r=>`<w:r>${r.bold||r.italic?`<w:rPr>${r.bold?'<w:b/>':''}${r.italic?'<w:i/>':''}</w:rPr>`:''}<w:t xml:space="preserve">${xml(r.text)}</w:t></w:r>`).join('')}</w:p>`;
  const style=(id,name,size,extra='')=>`<w:style w:type="paragraph" w:customStyle="1" w:styleId="${id}"><w:name w:val="${name}"/><w:pPr><w:spacing w:after="160"/></w:pPr><w:rPr>${extra}<w:sz w:val="${size}"/></w:rPr></w:style>`;
  const body=[titleEn&&para('ArticleTitle',[{text:titleEn}]),titleKo&&para('ArticleTitleKo',[{text:titleKo}]),byline&&para('ArticleByline',[{text:byline}]),...paragraphs(html).map(p=>para('ArticleBody',p))].filter(Boolean).join('');
  const ns='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    ['[Content_Types].xml',`${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`],
    ['_rels/.rels',`${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/_rels/document.xml.rels',`${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['word/document.xml',`${head}<w:document ${ns}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ['word/styles.xml',`${head}<w:styles ${ns}>${style('ArticleTitle','기사 제목',36,'<w:b/>')}${style('ArticleTitleKo','기사 한글 제목',26)}${style('ArticleByline','기사 글쓴이',20,'<w:i/>')}${style('ArticleBody','기사 본문',22)}</w:styles>`]
  ]);
}
export const safeName=s=>String(s||'').replace(/[\\/:*?"<>|\x00-\x1f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,60)||'제목 없음';
export const csv=rows=>'\ufeff'+rows.map(r=>r.map(v=>{const s=String(v??'');return `"${(/^[=+\-@\t\r]/.test(s)?"'"+s:s).replace(/"/g,'""')}"`;}).join(',')).join('\r\n');
export function saveFile(name,data,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}

const LABEL={draft:'작성 중',submitted:'제출됨',reviewing:'확인 중',revision_requested:'수정 요청',hold:'보류',approved:'승인',scheduled:'발행 예정'};
const SCOPES=[['done','승인된 기사만','편집 파일에 넣을 최종 원고예요.',BOARD_COLUMNS.find(c=>c.key==='done').match],['in','제출된 기사 전부','검토 중·보류까지 포함해요.',s=>['submitted','reviewing','hold','approved','scheduled'].includes(s)],['all','쓰고 있는 기사까지 전부','학기 말 백업용이에요.',s=>Boolean(s)]];

export function openArticleExport({campaign,rows,getArticle,trigger}){
  const counts=SCOPES.map(s=>rows.filter(r=>r.articleId&&s[3](r.articleStatus)).length),first=Math.max(0,counts.findIndex(Boolean));
  const d=document.createElement('dialog');d.className='upload-modal export-dialog';d.setAttribute('aria-labelledby','export-title');
  d.innerHTML=`<form><h2 id="export-title">원고 내려받기</h2><p>${e(campaign.name)} 기사를 워드 파일로 묶어서 받아요. 편집본이 있으면 편집본이, 없으면 학생 원고가 들어가요.</p><div class="export-scopes">${SCOPES.map(([id,label,note],i)=>`<label><input type="radio" name="scope" value="${i}" ${i===first?'checked':''} ${counts[i]?'':'disabled'}><span><b>${label} · ${counts[i]}개</b><small>${note}</small></span></label>`).join('')}</div><p role="status" data-export-state></p><div class="actions"><button type="submit" class="btn-primary" ${counts.some(Boolean)?'':'disabled'}>내려받기</button><button type="button" data-export-close>닫기</button></div></form>`;
  document.body.append(d);let stop=false;d.addEventListener('close',()=>{stop=true;d.remove();},{once:true});d.querySelector('[data-export-close]').onclick=()=>d.close();openDialog(d,trigger);
  d.querySelector('form').onsubmit=async event=>{
    event.preventDefault();const pick=SCOPES[Number(new FormData(event.currentTarget).get('scope'))],list=rows.filter(r=>r.articleId&&pick[3](r.articleStatus)),state=d.querySelector('[data-export-state]'),button=d.querySelector('[type=submit]');button.disabled=true;
    try{
      const files=[],table=[['기사','제목(한글)','제목(영문)','글쓴이','상태','최근 수정','파일']],used=new Set();
      for(const [i,row] of list.entries()){
        if(stop)return;state.textContent=`${i+1} / ${list.length} 준비 중…`;
        const a=await getArticle(row.articleId),author=row.studentName||a.studentName||'';
        const base=`${safeName(row.slotName)}_${safeName(author)}_${safeName(a.titleKo||a.titleEn)}`;let name=base+'.docx',n=2;while(used.has(name))name=`${base} ${n++}.docx`;used.add(name);
        files.push([name,docx({titleKo:a.titleKo,titleEn:a.titleEn,byline:author,html:a.editorDraftHtml||a.draftHtml})]);
        table.push([row.slotName,a.titleKo,a.titleEn,author,LABEL[a.status]||a.status,String(a.updatedAt||'').slice(0,10),name]);
      }
      files.unshift(['기사 목록.csv',csv(table)]);saveFile(`${safeName(campaign.name)} 원고.zip`,zip(files),'application/zip');
      d.close();toast(`기사 ${list.length}개를 내려받았어요.`);
    }catch(error){state.textContent=error.message;button.disabled=false;}
  };
}
