'use strict';
const $=id=>document.getElementById(id),base=document.body.dataset.base||'./',detailId=document.body.dataset.paper||null,R=window.DigestReader;
const params=new URLSearchParams(location.search);
const bilingual=(zh,en)=>lang==='zh'?zh:en;
let focusOnly=params.get('journals')==='focus';
// 2024 JIF snapshot. Focus is a reading preference, independent of JIF.
// Plant sciences: https://kniznica.umb.sk/app/cmsFile.php?ID=22014&disposition=i
// Other journals: publisher metrics and historical JIF tables (Bioxbio).
function journalKey(name){
 return String(name||'').toLowerCase().split(/[:(]/)[0].trim().replace(/^the /,'').replace(/&/g,'and').replace(/[^a-z0-9]/g,'');
}
const journals=new Map();
function registerJournal(jif,aliases,focus=true){
 for(const name of aliases.split('|')) journals.set(journalKey(name),{jif,focus});
}
registerJournal(11.6,'Plant Cell|TPC');
registerJournal(11.6,'Plant Communications|Plant Commun|Plant Communication|XPLC');
registerJournal(24.1,'Molecular Plant|Mol Plant|Molecular Plants');
registerJournal(13.6,'Nature Plants|Nat Plants');
registerJournal(15.7,'Nature Communications|Nat Commun|Nature Communication');
registerJournal(6.9,'Plant Physiology|Plant Physiol');
registerJournal(9.4,'Genome Biology|Genome Biol');
registerJournal(48.5,'Nature');
registerJournal(42.5,'Cell');
registerJournal(45.8,'Science');
registerJournal(29,'Nature Genetics|Nat Genet');
registerJournal(9.3,'Journal of Integrative Plant Biology|J Integr Plant Biol|JIPB');
registerJournal(10.5,'Plant Biotechnology Journal|Plant Biotechnol J|PBJ');
registerJournal(5.7,'Plant Journal|Plant J|TPJ');
registerJournal(8.1,'New Phytologist|New Phytol');
registerJournal(6.3,'Plant Cell and Environment|Plant Cell Environ|PCE');
registerJournal(5.7,'Journal of Experimental Botany|J Exp Bot|JXB');
registerJournal(8.5,'Horticulture Research|Hortic Res');
registerJournal(20.8,'Trends in Plant Science|Trends Plant Sci');
registerJournal(7.5,'Current Opinion in Plant Biology|Curr Opin Plant Biol');
registerJournal(14.1,'Advanced Science|Adv Sci');
for(const [name,value] of Object.entries({
 'Genomics Proteomics and Bioinformatics':7.9,'Plants':4.1,'Plant Cell Reports':4.5,'Plant Physiology and Biochemistry':5.7,
 'Frontiers in Plant Science':4.8,'Current Issues in Molecular Biology':3,
 'Planta':3.8,'Natural Product Reports':10.6,'Plant Science':4.1,
 'Theoretical and Applied Genetics|TAG. Theoretical and applied genetics. Theoretische und angewandte Genetik':4.2,
 'Frontiers in Genome Editing':4.4,'Communications Biology':5.1,'Frontiers in Microbiology':4.5,
 'Plant and Cell Physiology':4,'Food Research International':8
})) registerJournal(value,name,false);
function journalInfo(p){
 return journals.get(journalKey(p.journal)) ||
 (p.metadata?.status==='matched' && journals.get(journalKey(p.metadata.bibliography?.journal))) || {};
}
function journalLabel(p){
 const {focus,jif}=journalInfo(p), label=el('strong','',(focus?'★ ':'')+(p.journal||'—')+' · '+(jif?'IF '+jif.toFixed(1)+' (2024)':bilingual('IF 暂无','IF unavailable')));
 label.setAttribute('style',focus?'display:inline-block;background:#fff0bd;color:#714500;border-left:4px solid #c78106;padding:5px 10px;border-radius:5px;font-size:14px':'font-size:13px;color:#476365');
 label.title=bilingual('★ 重点期刊 · 2024 年期刊影响因子，不能代表单篇论文质量','★ Focus journal · 2024 Journal Impact Factor, not an article score');
 return label;
}
function journalControls(rows){
 const count=rows.filter(p=>journalInfo(p).focus).length;
 const toggle=button(focusOnly?bilingual('显示全部期刊','Show all journals'):bilingual('★ 只看重点期刊','★ Focus journals')+' · '+count,()=>{focusOnly=!focusOnly;updateURL();render();});
 toggle.setAttribute('aria-pressed',String(focusOnly));
 toggle.setAttribute('style','background:#fff0bd;color:#714500;border:1px solid #d3a84d;font-weight:700');
 $('tools').append(toggle);
}

// Public configuration only. Empty settings leave the private UI locked.
const authURL='https://zbyovmlwkuimvnzphljv.supabase.co', publishableKey='sb_publishable_HyMMhPz4Rvm6RPOVKJIYlQ_RWXq0bM_';
const sessionKey='digest-auth-v2', verifierKey='digest-pkce-v2';
const ownerViews=new Set(['library','genes','topics','journalclub','projects','personal']);
let privateCards=new Map(),authEpoch=0;
let session=null, unlocked=false, versionNo=0, dirty=false, saving=false, delay, notice='', expiry;
let words='', project='', label='';
const states={todo:['待读','To read'],reading:['阅读中','Reading'],read:['已读','Read'],deep:['精读','Close reading'],star:['⭐ 重要文献','⭐ Important']};
const projects=['Pepper 22-tissue Epigenome','Fruit Development & Ripening','Postharvest','DNA Methylation & DMR','Chromatin Accessibility','AI & Multi-omics'];
const configured=()=>/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(authURL)&&publishableKey.startsWith('sb_publishable_');
function message(value){
 notice=value;
 document.querySelectorAll('[data-cloud-message]').forEach(n=>n.textContent=value);
}
async function api(path,method='GET',body,extra={}){
 const res=await fetch(authURL+path,{method,redirect:'error',cache:'no-store',credentials:'omit',
 headers:{apikey:publishableKey,'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access_token}:{}),...extra},
 body:body===undefined?undefined:JSON.stringify(body)});
 if(!res.ok)throw Error(String(res.status));
 return res.status===204?null:res.json();
}
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
async function login(){
 const verifier=b64url(crypto.getRandomValues(new Uint8Array(48)));
 const challenge=b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 sessionStorage.setItem(verifierKey,verifier);
 const target=new URL(base,location.href);
 location.assign(authURL+'/auth/v1/authorize?'+new URLSearchParams({provider:'github',redirect_to:target.href,code_challenge:challenge,code_challenge_method:'s256'}));
}
function keep(result){
 session={access_token:result.access_token,refresh_token:result.refresh_token,expires_at:Date.now()+result.expires_in*1000};
 sessionStorage.setItem(sessionKey,JSON.stringify(session));
 clearTimeout(expiry);
 expiry=setTimeout(refresh,Math.max(1000,session.expires_at-Date.now()-60000));
}
async function refresh(){
 const previous=session;
 try{
  const renewed=await api('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:previous.refresh_token});
  if(previous===session)keep(renewed);
 }catch{if(previous===session)lock('登录已过期，请重新登录。');}
}
function lock(reason=''){
 authEpoch++;
 privateCards.clear();topics=[];topicId='';
 window.JournalClub.lock();
 if(ownerViews.has(view)){view='library';selected='';updateURL();}
 clearTimeout(delay);clearTimeout(expiry);
 session=null;unlocked=dirty=false;versionNo=0;words=project=label=reading=query='';
 R.clear();sessionStorage.removeItem(sessionKey);notice=reason;
 render();
}
async function logout(){
 if(dirty&&!confirm('仍有未同步的修改。确定放弃并退出？ Discard unsaved edits?'))return;
 const revoke=api('/auth/v1/logout?scope=local','POST').catch(()=>{});
 lock();try{localStorage.setItem('digest-logout',String(Date.now()));}catch{}await revoke;
}
window.addEventListener('storage',e=>{if(e.key==='digest-logout')lock();});
async function startPrivate(){
 const epoch=authEpoch;
 if(!configured()||typeof sessionStorage==="undefined")return;
 try{
  const code=params.get('code');
  if(code){
   const verifier=sessionStorage.getItem(verifierKey);
   sessionStorage.removeItem(verifierKey);
   history.replaceState(null,'',location.pathname+'?view=personal');view='personal';
   if(!verifier)throw Error('pkce');
   keep(await api('/auth/v1/token?grant_type=pkce','POST',{auth_code:code,code_verifier:verifier}));
  }else{
   session=JSON.parse(sessionStorage.getItem(sessionKey)||'null');
   if(!session)return;
   if(session.expires_at<Date.now()+60000)await refresh();
   else expiry=setTimeout(refresh,session.expires_at-Date.now()-60000);
  }
  if(!session||await api('/rest/v1/rpc/digest_owner','POST',{})!==true)throw Error('owner');
  const [row]=await api('/rest/v1/digest_reading?select=records,revision');
  const sections=[];
  for(let offset=0;;offset+=100){
   const page=await api('/rest/v1/digest_sections?select=id,payload&order=id&limit=100&offset='+offset);
   sections.push(...page);if(page.length<100)break;
  }
  if(epoch!==authEpoch||!session)return;
  const archive=new Map(sections.map(x=>[x.id,x.payload]));
  topics=archive.get('topics')||[];archive.delete('topics');privateCards=archive;
  window.JournalClub.unlock();
  if(row){R.restore({...R.backup(),records:row.records});versionNo=row.revision;}
  unlocked=true;notice='';render();
 }catch{lock(bilingual('登录或数据验证失败，仅限站点所有者。','Sign-in or data verification failed. Owner only.'));}
}
function scheduleSave(){
 dirty=true;message(bilingual('待同步…','Pending…'));clearTimeout(delay);delay=setTimeout(saveCloud,650);
}
async function saveCloud(){
 if(!unlocked||!dirty||saving)return;
 saving=true;
 const payload=JSON.stringify(R.backup().records);
 try{
  const rows=await api('/rest/v1/digest_reading?select=revision'+(versionNo?'&revision=eq.'+versionNo:''),versionNo?'PATCH':'POST',
    {records:JSON.parse(payload),...(versionNo?{revision:versionNo+1}:{})},{Prefer:'return=representation'});
  if(!unlocked||!session)return;
  if(rows.length!==1)throw Error('409');
  versionNo=rows[0].revision;
  dirty=payload!==JSON.stringify(R.backup().records);
  if(dirty)scheduleSave();else message(bilingual('✓ 已同步','✓ Saved'));
 }catch(e){
  if(unlocked)message(e.message==='409'?bilingual('另一设备已修改，请先导出备份再刷新。','Conflict. Export before reloading.'):bilingual('保存失败，请重试或导出备份。','Save failed. Retry or export.'));
 }finally{saving=false;}
}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
function cloudStatus(){
 const n=el('small','',notice);n.dataset.cloudMessage='';n.setAttribute('role','status');return n;
}
function matchesPrivate(r){
 return !!(r.star||r.state||r.note||r.idea||r.tags?.length||r.projects?.length)
 &&(!project||r.projects?.includes(project))&&(!label||r.tags?.includes(label))
 &&words.trim().toLowerCase().split(/\s+/).every(w=>[r.note,r.idea,...(r.tags||[]),...(r.projects||[])].join(' ').toLowerCase().includes(w));
}
function renderReader(p){
 if(!unlocked)return el('span');
 const r=R.get(p.id),box=el('details','reader'),summary=el('summary'),state=el('select'),star=el('input');
 const preview=()=>{const v=R.get(p.id);summary.textContent=[v.star?'⭐':'',v.state?bilingual(...states[v.state]):t('seeNotes'),...(v.tags||[]),...(v.projects||[]),v.note?.slice(0,90),v.idea?'💡 '+v.idea.slice(0,80):''].filter(Boolean).join(' · ');};
 const edit=patch=>{if(!unlocked)return;R.set(p.id,patch);preview();scheduleSave();};
 preview();box.append(summary);
 option(state,'',t('unread'));for(const k of ['todo','reading','read','deep'])option(state,k,bilingual(...states[k]));
 state.value=r.state;state.onchange=()=>edit({state:state.value});star.type='checkbox';star.checked=r.star;star.onchange=()=>edit({star:star.checked});
 const flag=el('label','',bilingual(...states.star));flag.prepend(star);box.append(flag,state);
 const check=el('fieldset');check.append(el('legend','',bilingual('科研项目','Projects')));
 for(const name of projects){
  const input=el('input'),item=el('label','',name);input.type='checkbox';input.checked=r.projects?.includes(name)||false;
  input.onchange=()=>{const values=new Set(R.get(p.id).projects||[]);if(input.checked)values.add(name);else values.delete(name);edit({projects:[...values]});};
  item.prepend(input);item.setAttribute('style','display:block');check.append(item);
 }
 box.append(check);
 for(const [key,title] of [['tags',bilingual('标签（逗号分隔）','Tags, comma separated')],['note',t('notes')],['idea',bilingual('💡 实验灵感与待验证假设','💡 Ideas and hypotheses')]]){
  const field=el(key==='tags'?'input':'textarea'),wrap=el('label','',title);
  field.value=key==='tags'?(r.tags||[]).join(', '):r[key]||'';field.maxLength=50000;
  field.setAttribute('style','display:block;width:100%;padding:9px;margin:6px 0 14px');
  field.oninput=()=>edit({[key]:key==='tags'?[...new Set(field.value.split(/[,，]/).map(x=>x.trim()).filter(Boolean))]:field.value});
  wrap.append(field);box.append(wrap);
 }
 box.append(cloudStatus(),button(bilingual('重试','Retry'),saveCloud));return box;
}
function privateTools(){
 const box=$('tools'),search=el('input');search.type='search';search.placeholder=bilingual('全文搜索笔记、标签和灵感','Search notes, tags and ideas');search.value=words;
 function apply(){words=search.value;render();}
 search.onkeydown=e=>{if(e.key==='Enter')apply();};
 box.append(search,button(bilingual('搜索','Search'),apply));
 const allTags=new Set(Object.values(R.backup().records).flatMap(r=>r.tags||[]));
 for(const [values,title,current,set] of [[projects,bilingual('所有项目','All projects'),project,v=>project=v],[[...allTags].sort(),bilingual('所有标签','All tags'),label,v=>label=v]]){
  const select=el('select');option(select,'',title);for(const name of values)option(select,name,name);
  select.value=current;select.onchange=()=>{set(select.value);render();};box.append(select);
 }
 box.append(button(bilingual('迁移本机旧记录','Import legacy records'),()=>{
  try{const old=localStorage.getItem('plant-epigenomics-weekly-digest:reading:v1');
   if(!old){message(bilingual('本机没有旧记录','No legacy data'));return;}
   R.restore({...R.backup(),records:JSON.parse(old)});render();scheduleSave();
  }catch{message(t('invalidBackup'));}
 }),button(bilingual('重试同步','Retry sync'),saveCloud));
}
let lang=params.get('lang');if(!['zh','en'].includes(lang)){try{lang=localStorage.getItem('digest-language');}catch{}if(!['zh','en'].includes(lang))lang='zh';}
let data,catalog,topics=[],pool,revisions,statusSnapshot={},liveRuns=null,view=params.get('view')||'library',selected=params.get('issue')||'',topicId=params.get('topic')||'',query=params.get('q')||'',priority=params.get('priority')||'',reading='',sortBy=['cited','newest'].includes(params.get('sort'))?params.get('sort'):'default',access=['open','closed','unknown'].includes(params.get('access'))?params.get('access'):'';
const filters={},tags=new Set(params.getAll('tag'));
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const t=key=>window.DIGEST_I18N[lang][key]||key,term=value=>lang==='en'?(window.DIGEST_TERMS[value]||value):value;
function link(text,url){const a=el('a','',text);a.href=url;return a;}function external(text,url){const a=link(text,url);a.target='_blank';a.rel='noopener noreferrer';return a;}
function button(text,fn,cls=''){const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;}
function safeURL(url){try{return new URL(url).protocol==='https:';}catch{return false;}}
function route(values={}){const p=new URLSearchParams({lang,...values});return base+'?'+p;}
function paperHref(id,version){return base+'papers/'+encodeURIComponent(id)+'/?lang='+lang+(version?'&version='+version:'');}
function geneDirectory(){
 const zh=bilingual;
 $('controls').hidden=true;
 $('edition-title').textContent=zh('基因目录','Gene directory');
 const records=[];
 for(const p of catalog.papers)for(const r of p.gene_evidence?.rows||[])records.push({p,r});
 const value=(r,k)=>r[k]?.[lang]||r[k]?.en||r[k]?.zh||'';
 const id=({r})=>[r.species||'?',r.gene_id||r.gene].join('|').toLowerCase();
 const source=({r})=>r.source?.kind==='abstract'?'abstract':'full';
 // The atlas overlay is fetched by the existing owner-only Supabase query, never bundled into Pages.
 const atlas=unlocked?privateCards.get('gene-atlas-links-v1'):null;
 const mappingEntries=atlas?.schema_version===1&&Array.isArray(atlas.entries)?atlas.entries:[];
 const validZLC=x=>typeof x==='string'&&/^ZLC\d{2}G\d{7}$/.test(x);
 const atlasURL=z=>'https://pepperatlas.org/gene.html?gene='+encodeURIComponent(z)+'&lang='+lang+'&reg_scope=core&reg_upstream=0&reg_downstream=0';
 function matchesAtlas(r){
  const native=typeof r.gene_id==='string'?r.gene_id.replace(/\.\d+$/,''):'';
  if(/^Capsicum\s/i.test(r.species||'')&&validZLC(native))return {source_id:r.gene_id,source_assembly:'Zunla-1 v3.0',candidates:[{zlc:native,cohort:'native'}]};
  const species=(r.species||'').trim().toLowerCase();
  const gene=(r.gene||'').trim().toLowerCase();
  const same=mappingEntries.filter(x=>x&&typeof x.species==='string'&&x.species.toLowerCase()===species&&typeof x.source_id==='string'&&
    (r.gene_id? x.source_id===r.gene_id : typeof x.gene==='string'&&x.gene.toLowerCase()===gene));
  if(same.length!==1)return null;
  const entry=same[0];return {...entry,candidates:Array.isArray(entry.candidates)?entry.candidates.filter(x=>x&&validZLC(x.zlc)):[]};
 }
 const targetIDs=e=>[...new Set((e?.candidates||[]).map(x=>x.zlc))];
 const percent=x=>typeof x==='number'&&Number.isFinite(x)?x.toFixed(2)+'%':'—';
 function mappingEvidence(x){
  if(x.cohort==='native')return zh('原生 ZLC ID','Native ZLC ID');
  const cohort=x.cohort==='current'?zh('全异构体','Full-isoform'):x.cohort==='historical'?'v126':zh('版本待核对','Cohort unverified');
  const ev=x.evidence==='reciprocal'?'RBH':x.evidence==='tied'?zh('并列','Tied'):zh('单向','Directional');
  const rank=Number.isInteger(x.rank)?' · '+zh('排名','Rank')+' '+x.rank:'';
  return cohort+' · '+ev+rank+' · '+zh('一致性','Identity')+' '+percent(x.identity)+' · Q/T '+percent(x.qcov)+' / '+percent(x.tcov)+' · '+(x.synteny!=null?zh('共线性块','Synteny block')+' '+x.synteny:zh('共线性未评估/未保留','Synteny not assessed/retained'));
 }
 const search=el('input');search.type='search';search.placeholder=zh('基因名、ID、辣椒同源 ID、表型、表达或 DOI','Gene, ID, pepper homolog ID, phenotype, expression or DOI');
 search.setAttribute('aria-label',search.placeholder);
 search.setAttribute('style','flex:1 1 300px;min-width:0;padding:9px');
 const select=(title,items)=>{
  const n=el('select');n.setAttribute('aria-label',title);option(n,'',title);
  for(const [k,v] of items)option(n,k,v);return n;
 };
 const species=select(zh('全部物种','All species'),[...new Set(records.map(x=>x.r.species).filter(Boolean))].sort().map(s=>[s,s]));
 const evidence=select(zh('证据类型','Evidence'),[...new Set(records.map(x=>x.r.type))].map(k=>[k,t('geneType_'+k)]));
 const scope=select(zh('全部出处','All sources'),[['full',zh('全文证据','Full text')],['abstract',zh('仅摘要','Abstract only')]]);
 const expression=el('input');expression.type='checkbox';const only=el('label','',zh('有表达记录','With expression'));only.prepend(expression);
 const host=$('papers'),tools=$('tools');
 const count=el('p','gene-scope');$('topic-content').append(count);$('topic-content').append(el('p','gene-scope',zh('同源关系为计算候选，当前与历史比较分别列出；原站保留所有科研数据及登录保护。多组学栏链接到原站，并不证明已经检测到该信号。','Homology is computational candidate evidence; current and historical comparisons remain separate. Multi-omics links open the protected original atlas and do not prove a signal was detected.')));
 $('summary').textContent=zh('仅收录有出处的记录。物种指基因来源，异源实验另见表型。关联候选不等于已验证基因，空白表示缺少可核验证据。','Source-backed records only. Species denotes gene origin. Association does not establish causality. Missing data are shown as dashes.');
 const rows=()=>records.filter(x=>{
  const {p,r}=x;
  if(species.value&&r.species!==species.value||evidence.value&&r.type!==evidence.value||scope.value&&source(x)!==scope.value||expression.checked&&!value(r,'expression'))return false;
  const mapped=matchesAtlas(r);const str=[r.gene,r.gene_id,r.species,r.allele,p.title,p.heading,p.doi,p.url,r.source?.label,mapped?.source_id,...targetIDs(mapped),...['function','phenotype','expression'].flatMap(k=>[r[k]?.zh,r[k]?.en])].join(' ').toLowerCase();
  return (search.value||'').trim().toLowerCase().split(/\s+/).every(q=>str.includes(q));
 }).sort((a,b)=>a.r.gene.localeCompare(b.r.gene,'en',{numeric:true})||id(a).localeCompare(id(b))||b.p.date.localeCompare(a.p.date));
 const columns=zh(['基因名 / 注释','基因 ID','物种','材料 / 位点','证据类型','表达','表型 / 关联性状','功能','文章','DOI','出处','原文','ID 来源','PepperENCODE 同源基因','辣椒多组学证据','映射查询 ID','映射源基因组','映射证据','映射出处'],['Gene / product','Gene ID','Species','Material / locus','Evidence','Expression','Phenotype / trait','Function','Article','DOI','Source','URL','ID source','PepperENCODE homologs','Pepper multi-omics evidence','Mapping query ID','Mapping source assembly','Mapping evidence','Mapping source']);
 function exportRows(){
  const clean=s=>String(s||'').replace(/[\t\r\n]/g,' ').replace(/^([=+@-])/,"'$1");
  const data=rows().map(({p,r})=>{const mapped=matchesAtlas(r);return [r.gene,r.gene_id,r.species,r.allele,t('geneType_'+r.type),value(r,'expression'),value(r,'phenotype'),value(r,'function'),p.title,p.doi||p.metadata?.bibliography?.doi,r.source?.label,r.source?.url,r.id_source?.url,targetIDs(mapped).join('; '),targetIDs(mapped).map(atlasURL).join('; '),mapped?.source_id,mapped?.source_assembly,(mapped?.candidates||[]).map(x=>x.zlc+': '+mappingEvidence(x)).join('; '),mapped?safeURL(atlas?.mapping_source)?atlas.mapping_source:'':''];});
  download('gene-evidence.tsv','\uFEFF'+[columns,...data].map(row=>row.map(clean).join('\t')).join('\n'),'text/tab-separated-values;charset=utf-8');
 }
 function draw(){
  const items=rows(),n=new Set(items.map(x=>x.p.id)).size;
  const genes=new Set(items.map(id)).size;
  const covered=new Set(records.map(x=>x.p.id)).size;
  $('result-count').textContent=zh(genes+' 个基因条目 · '+n+' 篇文章 · '+items.length+' 条证据',genes+' gene entries · '+n+' papers · '+items.length+' findings');
  count.textContent=zh('全库 '+catalog.papers.length+' 篇中，'+covered+' 篇已有基因记录。按物种和 ID 计数，缺 ID 时按名称计数。','Papers with records: '+covered+' / '+catalog.papers.length+'. Counted by species and ID, falling back to name.');
  host.replaceChildren();
  if(!items.length){host.append(el('p','empty',t('noResults')));return;}
  const scroll=el('div'),table=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
  scroll.setAttribute('style','overflow:auto;max-height:72vh;background:white;border:1px solid #dce4dc;border-radius:12px');
  table.setAttribute('style','width:100%;min-width:1580px;border-collapse:collapse;font-size:14px;line-height:1.55;text-align:left');
  for(const title of [columns[0]+' / ID',columns[2],columns[4],columns[5],columns[6],columns[8],columns[13],columns[14]]){
   const th=el('th','',title);th.setAttribute('style','position:sticky;top:0;padding:12px;background:#21543d;color:white');tr.append(th);
  }
  head.append(tr);table.append(head,body);scroll.append(table);host.append(scroll);
  for(const x of items){
   const {p,r}=x,row=el('tr');
   function cell(width,...nodes){const c=el('td');c.setAttribute('style','vertical-align:top;border-bottom:1px solid #dce4dc;padding:12px;overflow-wrap:anywhere;width:'+width+'%');c.append(...nodes);row.append(c);}
   const gap=()=>el('br');
   const gene=button(r.gene,()=>{search.value=r.gene_id||r.gene;draw();},'tag');
   cell(12,gene,gap(),el('code','',r.gene_id||'—'));
   cell(8,el('em','',r.species||'—'));
   cell(10,el('strong','',t('geneType_'+r.type)),gap(),el('small','',r.allele||''));
   cell(12,el('span','',value(r,'expression')||'—'));
   const outcome=el('div','',value(r,'phenotype')||'—');
   if(value(r,'function')){const details=el('details');details.append(el('summary','',columns[7]),el('small','',value(r,'function')));outcome.append(details);}
   cell(16,outcome);
   const refs=el('div');refs.append(link(p.title,paperHref(p.id)),gap(),el('small','',p.journal+' · '+p.date),gap());
   if(safeURL(r.source?.url))refs.append(external((source(x)==='full'?zh('全文','Full text'):zh('摘要','Abstract'))+' · '+r.source.label,r.source.url));
   if(safeURL(r.id_source?.url))refs.append(gap(),external('ID · '+r.id_source.label,r.id_source.url));
   if(safeURL(r.figure?.url))refs.append(gap(),external(r.figure.label,r.figure.url));
   cell(18,refs);
   const mapped=matchesAtlas(r),ids=targetIDs(mapped),mappingBox=el('div'),atlasBox=el('div');
   if(mapped){
    mappingBox.append(el('small','',mapped.source_id+' · '+(mapped.source_assembly||'—')));
    if(safeURL(mapped.id_source))mappingBox.append(gap(),external(zh('查询 ID 来源 ↗','Query ID source ↗'),mapped.id_source));
    if(mapped.notice==='ambiguous_source')mappingBox.append(gap(),el('small','',zh('来源基因组待确定','Ambiguous source genome')));
    if(mapped.notice==='historical_only')mappingBox.append(gap(),el('small','',zh('仅历史索引有保留候选','Historical index only')));
    for(const z of ids){
     const item=el('div');item.append(el('strong','',z));
     for(const hit of mapped.candidates.filter(x=>x.zlc===z))item.append(gap(),el('small','',mappingEvidence(hit)));
     mappingBox.append(gap(),item);
     atlasBox.append(external(z+' ↗',atlasURL(z)),gap(),el('small','',zh('22组织表达 / 表观组学原站','22-tissue expression / epigenomics')),gap());
    }
    if(safeURL(atlas?.mapping_source)&&mapped.candidates.some(x=>x.cohort!=='native'))mappingBox.append(gap(),external(zh('比对来源 ↗','Mapping source ↗'),atlas.mapping_source));
   }else mappingBox.append(el('small','',zh('待核验','Pending verification')));
   if(!ids.length)atlasBox.append(el('small','','—'));
   cell(15,mappingBox);cell(9,atlasBox);body.append(row);
  }
 }
 search.oninput=draw;species.onchange=evidence.onchange=scope.onchange=expression.onchange=draw;
 tools.append(search,species,evidence,scope,only,button(zh('重置','Reset'),geneDirectoryReset),button(zh('导出 TSV','Export TSV'),exportRows));
 function geneDirectoryReset(){search.value=species.value=evidence.value=scope.value='';expression.checked=false;draw();}
 draw();
}

function renderGeneEvidence(evidence, detail){
  const panel=el('details','gene-evidence');
  panel.open=detail;
  panel.append(el('summary','',t('geneEvidence')+(evidence.rows.length?' · '+evidence.rows.length:'')));
  if(evidence.total_parts===undefined)panel.append(el('p','gene-scope',t(evidence.scope==='open_text'?'geneOpenText':'geneAbstract')));
  if(evidence.total_parts!==undefined){
    const n=evidence.reviewed_parts,m=evidence.total_parts;
    panel.append(el('p','gene-scope',m?bilingual('开放全文分段核查 '+n+'/'+m+' · 含内嵌表格和图注，未核查外部附件','Open text checked '+n+'/'+m+' · embedded tables and captions, external files excluded'):bilingual('未获取可核验的开放全文，不能据此判断未报告表型。','Open text unavailable. Phenotype status unknown.')));
  }
  if(!evidence.rows.length){
    if(evidence.total_parts!==undefined&&(!evidence.total_parts||evidence.reviewed_parts<evidence.total_parts))return panel;
    panel.append(el('p','gene-scope',t(evidence.status==='not_reported'?'geneNotReported':'geneUnavailable')));
    return panel;
  }
  for(const row of evidence.rows){
    const card=el('div','gene-row'), names=el('div','gene-name'), refs=el('div','gene-links');
    names.append(el('strong','',row.gene));
    names.append(row.gene_id?el('code','',row.gene_id):el('small','',t('geneIdMissing')));
    card.append(names,el('p','gene-scope',[row.species,row.allele,t('geneType_'+row.type),row.source?.kind==='abstract'?bilingual('仅摘要支持','Abstract only'):''].filter(Boolean).join(' · ')));
    for(const field of ['function','expression','phenotype']){
      const value=row[field]?.[lang], line=el('p','');
      line.append(el('strong','',(field==='expression'?bilingual('表达','Expression'):t('geneField_'+field))+' '),document.createTextNode(value||t('geneFieldMissing')));
      card.append(line);
    }
    if(safeURL(row.source?.url))refs.append(external(t('sourceLink')+' · '+row.source.label,row.source.url));
    if(safeURL(row.id_source?.url))refs.append(external(t('geneIdSource')+' · '+row.id_source.label,row.id_source.url));
    if(safeURL(row.figure?.url))refs.append(external(t('geneFigure')+' · '+row.figure.label,row.figure.url));
    card.append(refs);panel.append(card);
  }
  return panel;
}
function updateURL(){const p=new URLSearchParams({lang});if(view!=='library')p.set('view',view);if(selected)p.set('issue',selected);if(topicId)p.set('topic',topicId);if(view!=="personal"&&query)p.set('q',query);if(priority)p.set('priority',priority);if(focusOnly)p.set('journals','focus');if(sortBy!=='default')p.set('sort',sortBy);if(access)p.set('access',access);for(const[k,v]of Object.entries(filters))if(v)p.set(k,v);for(const tag of tags)p.append('tag',tag);if(detailId&&params.has('version'))p.set('version',params.get('version'));history.replaceState(null,'',location.pathname+'?'+p);}
function option(select,value,label){const o=el('option','',label);o.value=value;select.append(o);}
function download(name,content,type='text/plain'){const url=URL.createObjectURL(new Blob([content],{type})),a=link('',url);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exports(papers){const box=el('div','paper-actions');box.append(button(t('exportRIS'),()=>download('plant-epigenomics.ris',R.ris(papers),'application/x-research-info-systems')),button(t('exportBib'),()=>download('plant-epigenomics.bib',R.bibtex(papers),'application/x-bibtex')));return box;}
function matchesTopic(p,topic){return Object.entries(topic.match).some(([key,values])=>values.some(v=>(p.classification[key]||[]).includes(v)));}
function filteredPapers(){let rows=selected?(data.issues.find(i=>i.date===selected)?.papers||[]):catalog.papers;const topic=unlocked&&topics.find(x=>x.id===topicId);return sortPapers(rows.filter(p=>{const r=unlocked?R.get(p.id):{};return matchesAccess(p)&&(!priority||p.priority===priority)&&(!topic||matchesTopic(p,topic))&&(view!=='personal'||(unlocked&&matchesPrivate(r)))&&(!reading||(reading==='star'?r.star:r.state===reading))&&Object.entries(filters).every(([k,v])=>!v||(p.classification[k]||[]).includes(v))&&[...tags].every(tag=>{const[k,v]=tag.split(':');return(p.classification[k]||[]).includes(v);})&&(!query||[p.title,p.heading,p.journal,...(p.openalex?.status==='matched'?p.openalex.authors||[]:[]).map(a=>a.name),...(p.openalex?.status==='matched'?p.openalex.institutions||[]:[]).map(a=>a.name),...(p.tags||[]),...p.sections.map(s=>s.text),p.translations?.en?.heading,...(p.translations?.en?.sections||[]).map(s=>s.text),...(p.gene_evidence?.rows||[]).flatMap(row=>[row.gene,row.gene_id,row.species,row.allele,row.function?.zh,row.function?.en,row.phenotype?.zh,row.phenotype?.en,row.expression?.zh,row.expression?.en]),...Object.values(p.classification).flat().flatMap(v=>[v,window.DIGEST_TERMS[v]||v])].join(' ').toLowerCase().includes(query.toLowerCase()));}));}
function renderMetadata(p){const box=el('details','metadata');box.append(el('summary','',t('versions')));for(const correction of p.corrections||[]){box.append(el('p','',correction[lang]));if(safeURL(correction.source_url))box.append(external(t('sourceLink'),correction.source_url));}const m=p.metadata||{},keys={matched:'metadataMatched',conflict:'metadataConflict',not_found:'metadataMissing',error:'metadataError'};box.append(el('p','',t(keys[m.status]||'metadataNotChecked')+' · '+t('metadataOnly')));if(m.checked_at)box.append(el('p','',t('checkedAt')+': '+m.checked_at.slice(0,10)));if(m.bibliography){const b=m.bibliography;box.append(el('p','',b.title),el('p','',[b.journal,b.date,...(b.authors||[]).map(a=>[a.given,a.family].filter(Boolean).join(' '))].filter(Boolean).join(' · ')));}for(const diff of m.differences||[])box.append(el('p','error',(lang==='en'?diff.en:diff.zh)||diff.en));if(safeURL(m.source_url))box.append(external(t('sourceLink'),m.source_url));box.append(el('p','',t('related')));for(const r of p.related_papers||[])box.append(link(r.title+' · '+r.type,paperHref(r.paper_id))); if(!(m.relations||[]).length)box.append(el('p','',t(m.status==='matched'?'noRelations':'metadataNotChecked')));for(const r of m.relations||[])if(safeURL(r.url))box.append(el('p','').appendChild(external(r.type+' · '+(r.id||r.url),r.url)).parentNode);box.append(el('p','',t('updates')));if(!(m.updates||[]).length)box.append(el('p','',t(m.update_check==='completed'?'noUpdates':m.update_check==='unavailable'?'metadataError':'metadataNotChecked')));for(const u of m.updates||[])if(safeURL(u.url))box.append(el('p','').appendChild(external(u.type+' · '+u.doi,u.url)).parentNode);box.append(el('p','',t('reviewVersions')));for(const rev of revisions[p.id]||[])box.append(link('v'+rev.version+' · '+rev.at.slice(0,10)+'  ',paperHref(p.id,rev.version)));return box;}
function renderPaper(p,index,detail=false){const article=el('article','paper'),translation=lang==='en'?p.translations?.en:p,heading=translation?.heading||p.title,sections=translation?.sections||[];const title=el(detail?'h2':'h3','paper-heading');title.append(link(term(p.priority)+' | '+heading,paperHref(p.id,p.revision)));article.append(title,el('h4','',p.title));const meta=el('div','meta');meta.append(el('span','badge',term(p.priority)),el('span','',term(p.kind)),journalLabel(p),el('time','',p.date),el('span','',t(selected?'entryVersion':'version')+' '+(p.revision||1)));if(p.entry_type==='backfill')meta.append(el('span','badge',t('backfill')));article.append(meta,renderMetrics(p,detail));const note=el('div','evidence-box'),abstract=p.evidence?.source_type==='abstract';note.append(el('strong','',t('source')+': '+t(abstract?'abstract':'historical')),el('p','',t('contentPending')));if(lang==='en')note.append(el('p','',t('translationNote')));if(abstract&&p.evidence?.abstract){const evidence=el('details');evidence.append(el('summary','',t('sourceLink')),el('p','',p.evidence.abstract));if(p.evidence.retrieved_at)evidence.append(el('small','',p.evidence.retrieved_at));note.append(evidence);}article.append(note);const chips=el('div','tags');Object.entries(p.classification).forEach(([k,vs])=>vs.forEach(v=>{const b=button(term(v),()=>{if(detail){location.href=route({tag:k+':'+v});return;}const tag=k+':'+v;tags.has(tag)?tags.delete(tag):tags.add(tag);updateURL();render();},'tag');b.setAttribute('aria-pressed',String(tags.has(k+':'+v)));chips.append(b);}));article.append(chips,el('p','classification-note',t('classificationNote')));const list=el('ul','analysis-sections');sections.forEach((s,i)=>{const row=el('li','insight');row.append(el('strong','',s.label+': '));if(i<4)row.append(el('span','section-kind',t(i>=2?'proposal':abstract?'report':'legacyReport')));row.append(document.createTextNode(s.text));list.append(row);});article.append(list);if(p.gene_evidence)article.append(renderGeneEvidence(p.gene_evidence,detail));else article.append(el('small','gene-scope',bilingual('基因、ID 与表型 · 全文待核查','Genes, IDs and phenotypes · full-text review pending')));const actions=exports([p]);if(safeURL(p.url))actions.prepend(external(t('readOriginal')+' ↗',p.url));if(!detail)actions.append(link(t('viewPaper'),paperHref(p.id,p.revision)));article.append(actions,renderReader(p),renderMetadata(p));if(detail){const issues=el('p','issue-links',t('issueLinks')+': ');for(const date of p.issues||[])issues.append(link(date,route({issue:date})));article.append(issues);}return article;}
const accountButton=button('',login);
accountButton.id='digest-account';
function showAccount(){
 accountButton.hidden=!configured();
 accountButton.textContent=unlocked?bilingual('退出登录','Sign out'):bilingual('GitHub 登录','Sign in with GitHub');
 accountButton.onclick=unlocked?logout:login;
}
if(document.head){
 const css=el('style','',`
 header .languages{margin-left:auto}
 #digest-account{margin-left:14px;background:#173f30;color:white;border:1px solid #173f30;font:600 14px/1.5 system-ui;padding:8px 16px;border-radius:9px;white-space:nowrap;cursor:pointer}
 #digest-account:hover{background:#27644a}
 @media(max-width:720px){
  #digest-account{position:absolute;top:17px;right:16px;z-index:2;margin:0;background:#fffefa;color:#173f30;padding:7px 12px;font-size:13px}
  aside .brand{min-height:34px;padding-right:125px}
 }
 @media(max-width:420px){aside .brand span{display:none}}
 `);
 document.head.append(css);
 document.querySelector('main header').append(accountButton);
 showAccount();
}
function buildControls(){showAccount();document.documentElement.lang=lang==='en'?'en':'zh-CN';document.querySelectorAll('[data-i18n]').forEach(n=>n.textContent=t(n.dataset.i18n));for(const l of ['zh','en']){$(l).classList.toggle('active',lang===l);$(l).setAttribute('aria-pressed',String(lang===l));}for(const[id,values,current]of [['sort',['default','newest','cited'],sortBy],['access',['','open','closed','unknown'],access]]){const select=$(id);select.replaceChildren();for(const value of values)option(select,value,t(id+'_'+(value||'all')));select.value=current;select.setAttribute('aria-label',t(id+'Label'));select.hidden=view==='candidates';}const nav=$('navigation');nav.replaceChildren();for(const v of ['library','genes','topics','candidates','personal','import','journalclub','projects']){if(!unlocked&&ownerViews.has(v))continue;const a=link(v==='genes'?bilingual('基因目录','Gene directory'):t(v),route({view:v}));a.classList.toggle('active',view===v&&!selected);nav.append(a);}nav.append(link(t('lippmanEdition'),base+'special-issues/zachary-lippman/'));$('issues').replaceChildren(...data.issues.map(i=>{const a=link(i.date,route({issue:i.date}));a.classList.toggle('active',i.date===selected);return a;}));$('search').placeholder=t('search');$('search').setAttribute('aria-label',t('search'));$('search').value=query;$('priority').replaceChildren();option($('priority'),'',t('priority'));for(const v of ['全文精读','快速浏览','背景参考'])option($('priority'),v,term(v));$('priority').value=priority;$('priority').setAttribute('aria-label',t('priority'));$('reading').replaceChildren();option($('reading'),'',t('anyReading'));for(const v of Object.keys(states))option($('reading'),v,bilingual(...states[v]));$('reading').value=reading;$('reading').setAttribute('aria-label',t('readState'));$('filters').replaceChildren();for(const[k,c]of Object.entries(catalog.taxonomy)){const label=el('label','',term(c.label)),s=el('select');option(s,'',t('all'));for(const v of c.values)option(s,v,term(v));s.value=filters[k]||'';s.onchange=()=>{filters[k]=s.value;updateURL();render();};label.append(s);$('filters').append(label);}const counts={};for(const p of catalog.papers)for(const[k,vs]of Object.entries(p.classification))for(const v of vs)counts[k+':'+v]=(counts[k+':'+v]||0)+1;$('tagbar').replaceChildren(...Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([tag,n])=>{const b=button(term(tag.split(':')[1])+' '+n,()=>{tags.has(tag)?tags.delete(tag):tags.add(tag);updateURL();render();},'tag');b.setAttribute('aria-pressed',String(tags.has(tag)));return b;}));}
function backupTools(){if(!unlocked)return;const box=$('tools'),status=el('span');box.append(button(t('exportNotes'),()=>{download('plant-epigenomics-reading.json',JSON.stringify(R.backup(),null,2),'application/json');status.textContent=t('noteExported');}));const input=el('input');input.type='file';input.accept='.json,application/json';input.hidden=true;input.onchange=async()=>{try{const f=input.files[0];if(!f)return;if(f.size>10000000)throw Error('Large');const value=JSON.parse(await f.text());if(!unlocked)return;const ok=R.restore(value);scheduleSave();render();$('tools').append(el('span','',t(ok?'imported':'saveFailed')));}catch{status.textContent=t('invalidBackup');}finally{input.value='';}};box.append(button(t('importNotes'),()=>input.click()),input,status,el('small','',t('importHint')));}
function render(){if(!data)return;buildControls();$('reading').hidden=!unlocked;$('metrics-overview').replaceChildren();$('papers').replaceChildren();$('tools').replaceChildren();$('topic-content').replaceChildren();$('detail-nav').replaceChildren();$('result-count').textContent='';$('controls').hidden=Boolean(detailId)||view==='topics'&&!topicId;$('summary').textContent='';if(unlocked)$('tools').append(cloudStatus());
 if(!unlocked&&((ownerViews.has(view)&&!(view==="library"&&selected))||topicId)&&!detailId){
  $('controls').hidden=true;$('edition-title').textContent=bilingual('需要登录','Sign in required');
  $('summary').textContent=bilingual('仅限站点所有者使用 GitHub 登录。','Private reading · site owner only.');
  if(!configured())$('tools').append(el('p','',bilingual('等待配置 Supabase。原有阅读记录仍保留在原浏览器中。','Supabase setup pending. Legacy data remains in your browser.')));
  $('tools').append(cloudStatus());return;
 }
 if(view==='genes'&&!detailId){geneDirectory();renderStatus();return;}
 if(['journalclub','projects'].includes(view)&&!detailId){$('controls').hidden=true;$('edition-title').textContent=t(view);window.JournalClub.mount($('papers'),{lang,papers:catalog.papers.map(p=>({...p,journal_club:privateCards.get(p.id)})),projectOnly:view==='projects',paperHref,download});renderStatus();return;}if(view==='import'&&!detailId){renderImport();renderStatus();return;}if(detailId){const original=catalog.papers.find(x=>x.id===detailId),version=Number(params.get('version'));let p=original;if(p&&version){const rev=(revisions[p.id]||[]).find(r=>r.version===version);if(rev)p={...p,...rev.content,gene_evidence:rev.content.gene_evidence,revision:rev.version};}$('detail-nav').append(link('← '+t('back'),route()));$('edition-title').textContent=t('viewPaper');if(p)$('papers').append(renderPaper(p,0,true));else $('papers').append(el('p','empty',t('noResults')));backupTools();renderStatus();return;}
 $('edition-title').textContent=selected||t(view);const issue=data.issues.find(i=>i.date===selected);$('summary').textContent=issue?(lang==='en'?issue.summary_en:issue.summary):t(({library:'allDescription',topics:'topicIntro',candidates:'candidateIntro',personal:'personalIntro'})[view]||'allDescription');
 if(view==='topics'&&!topicId){const grid=el('div','topic-grid');for(const topic of topics){const x=topic[lang],card=el('section','topic-card');card.append(el('p','eyebrow',t('theme')),el('h3','',x.title),el('p','',x.intro),link(t('topicRead')+' →',route({view:'topics',topic:topic.id})));grid.append(card);}$('topic-content').append(grid);renderStatus();return;}
 if(unlocked&&topicId){const topic=topics.find(x=>x.id===topicId);if(topic){const x=topic[lang],box=el('section','topic-guide');$('edition-title').textContent=x.title;box.append(el('p','',x.intro));for(const[k,label]of [['leads','topicScope'],['methods','topicMethods'],['questions','topicQuestions'],['caution','topicCaution']]){box.append(el('h3','',t(label)));const value=x[k];if(Array.isArray(value)){const list=el('ul');value.forEach(s=>list.append(el('li','',s)));box.append(list);}else box.append(el('p','',value));}$('topic-content').append(box);}}
 if(view==='candidates'){document.querySelector('.filter-panel').hidden=true;$('tagbar').hidden=true;document.querySelector('.tag-heading').hidden=true;$('priority').hidden=true;$('reading').hidden=true;const candidates=(pool.records||[]).filter(r=>!query||(r.title+' '+(r.abstract||'')).toLowerCase().includes(query.toLowerCase()));journalControls(candidates);const rows=sortPapers(candidates.filter(p=>!focusOnly||journalInfo(p).focus));$('result-count').textContent=rows.length+' '+t('count');$('tools').append(el('span','',t('poolDate')+': '+(pool.updated_at||t('unknown'))));for(const search of pool.searches||[])$('tools').append(el('small','',(search.lane==='crossref'?'Crossref':t(search.lane+'Lane'))+': '+(search.ok?(search.count||0):search.count?t('lanePartial')+' ('+search.count+')':t('laneFailed'))));for(const r of rows){const card=el('article','candidate');card.append(journalLabel(r),el('h3','',r.title),el('p','',[r.date,t(r.recommended?'candidateSelected':'candidatePending')].filter(Boolean).join(' · ')));if(safeURL(r.url))card.append(external(t('readOriginal')+' ↗',r.url));$('papers').append(card);}if(!rows.length)$('papers').append(el('p','empty',t(pool.records?.length?'noResults':'candidateEmpty')));renderStatus();return;}
 document.querySelector('.filter-panel').hidden=false;$('tagbar').hidden=false;document.querySelector('.tag-heading').hidden=false;$('priority').hidden=false;$('reading').hidden=!unlocked;const matched=filteredPapers();journalControls(matched);const papers=focusOnly?matched.filter(p=>journalInfo(p).focus):matched;renderMetricOverview(papers);$('result-count').textContent=papers.length+' / '+catalog.papers.length+' '+t('count');$('tools').append(exports(papers),el('small','',t('citationCaution')));if(view==='personal'){$('summary').textContent=bilingual('私有阅读空间 · 修改自动保存，换设备后刷新获取最新记录。','Private library · autosave enabled. Reload for changes from other devices.');privateTools();backupTools();}$('papers').replaceChildren(...papers.map((p,i)=>renderPaper(p,i)));if(!papers.length)$('papers').append(el('p','empty',t(view==='personal'?'personalEmpty':'noResults')));renderStatus();}
async function json(url){const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);return response.json();}
function renderStatus(){const snapshot=statusSnapshot,search=snapshot.last_search;$('search-stats').textContent=search?[t('lastSearch'),search.at,search.retrieved+' '+t('retrieved'),search.candidates+' '+t('candidateCount'),search.recommended+' '+t('recommended'),search.partial?t('partial'):''].filter(Boolean).join(' · '):t('noSearch');const runs=liveRuns||snapshot.runs;if(!runs){$('run-status').textContent=t('statusUnavailable');return;}const weekly=runs.weekly||[],publish=runs.publish||[],all=[...weekly,...publish].sort((a,b)=>b.created_at.localeCompare(a.created_at)),success=all.filter(r=>r.conclusion==='success'&&r.status==='completed').sort((a,b)=>b.updated_at.localeCompare(a.updated_at))[0],grid=el('div','status-grid');for(const[key,r]of [['lastWeekly',weekly[0]],['lastTask',all[0]],['lastPublish',success]]){const cell=el('div');cell.append(el('span','',t(key)),el('strong','',r?(key==='lastPublish'?r.updated_at.replace('T',' ').replace('Z',' UTC'):t(r.status!=='completed'?'running':r.conclusion||'unknown')):t('unknown')));if(r&&safeURL(r.html_url))cell.append(external(t('runRecords')+' ↗',r.html_url));grid.append(cell);}$('run-status').replaceChildren(grid);$('status-note').textContent=(liveRuns?'':t('snapshot')+' ')+t('statusExplanation');}
for(const l of ['zh','en'])$(l).onclick=()=>{lang=l;try{localStorage.setItem('digest-language',l);}catch{}updateURL();render();};$('search').oninput=e=>{query=e.target.value;updateURL();render();};$('priority').onchange=e=>{priority=e.target.value;updateURL();render();};$('reading').onchange=e=>{reading=e.target.value;updateURL();render();};$('clear').onclick=()=>{query='';priority='';reading='';words=project=label='';focusOnly=false;sortBy='default';access='';tags.clear();for(const k of Object.keys(filters))filters[k]='';updateURL();render();};window.addEventListener('popstate',()=>location.reload());
startPrivate();
Promise.all(['digest','catalog','candidates','revisions'].map(name=>json(base+name+'.json'))).then(([d,c,cp,rv])=>{data=d;catalog=c;pool=cp;revisions=rv;data.issues.sort((a,b)=>b.date.localeCompare(a.date));if(!['library','genes','topics','personal','candidates','import','journalclub','projects'].includes(view))view='library';if(selected&&!data.issues.some(i=>i.date===selected))selected='';for(const[k,c]of Object.entries(catalog.taxonomy))filters[k]=c.values.includes(params.get(k))?params.get(k):'';render();}).catch(()=>{$('edition-title').textContent=t('loadError');});
(async()=>{try{statusSnapshot=await json(base+'status.json');}catch{}try{const root='https://api.github.com/repos/qliugithub/plant-epigenomics-weekly-digest/actions/workflows/';const[a,b]=await Promise.all([json(root+'weekly.yml/runs?per_page=10'),json(root+'publish.yml/runs?per_page=10')]);liveRuns={weekly:a.workflow_runs,publish:b.workflow_runs};}catch{}if(data)renderStatus();})();

function importDOI(value){let raw;try{raw=decodeURIComponent(value.trim());}catch{return '';}let key=(raw.match(/10\.\d{4,9}\/[^\s?#]+/i)||[''])[0].toLowerCase();if(/(?:biorxiv|medrxiv)\.org\//i.test(raw))key=key.replace(/(v\d+)?(?:\.full(?:-text)?|\.abstract)?\/?$/,'');return key;}
function renderImport(){
 $('controls').hidden=true;$('edition-title').textContent=t('import');$('summary').textContent=t('importIntro');
 const box=el('section','topic-guide'),label=el('label','',t('doiLabel')),input=el('input');input.type='text';input.placeholder='10.xxxx/…';input.setAttribute('aria-label',t('doiLabel'));label.append(input);
 const result=el('div');box.append(label,button(t('checkDOI'),()=>{result.replaceChildren();const key=importDOI(input.value);if(!key){result.append(el('p','error',t('invalidDOI')));return;}const found=catalog.papers.find(p=>importDOI(p.doi||p.url)===key);if(found){result.append(el('p','',t('alreadyImported')),link(found.title,paperHref(found.id)));return;}result.append(el('p','',t('importSteps')),el('code','',key),external(t('openImport'),'https://github.com/qliugithub/plant-epigenomics-weekly-digest/actions/workflows/weekly.yml'));}),result,el('p','',t('importEvidence')));$('topic-content').append(box);
}
function metrics(p){return p.openalex?.status==='matched'?p.openalex:null;}
function citationCount(p){const v=metrics(p)?.cited_by_count;return Number.isInteger(v)&&v>=0?v:null;}
function matchesAccess(p){const m=metrics(p);return !access||(access==='open'?m?.is_oa===true:access==='closed'?m?.is_oa===false:typeof m?.is_oa!=='boolean');}
function sortPapers(rows){if(sortBy==='cited')return [...rows].sort((a,b)=>(citationCount(b)??-1)-(citationCount(a)??-1)||b.date.localeCompare(a.date));if(sortBy==='newest')return [...rows].sort((a,b)=>b.date.localeCompare(a.date));return [...rows].sort((a,b)=>Number(!!journalInfo(b).focus)-Number(!!journalInfo(a).focus));}
function renderMetricOverview(papers){const known=papers.filter(p=>citationCount(p)!==null),box=$('metrics-overview');for(const[label,value]of [['matchedCoverage',known.length+' / '+papers.length],['knownCitations',known.length?known.reduce((n,p)=>n+citationCount(p),0).toLocaleString(lang):'—'],['oaAvailable',papers.filter(p=>metrics(p)?.is_oa===true).length]]){const cell=el('div','overview-cell');cell.append(el('strong','',String(value)),el('span','',t(label)));box.append(cell);}box.append(el('small','metrics-note',t('metricsScope')));}
function renderMetrics(p,detail){
 const m=metrics(p),box=el('section','bibliometrics');box.setAttribute('aria-label',t('bibliometrics'));const grid=el('div','metric-grid');
 for(const[label,value]of [['citations',citationCount(p)],['references',m?.referenced_works_count],['accessLabel',m?.is_oa===true?t('access_open'):m?.is_oa===false?t('access_closed'):null]]){const cell=el('div','metric');cell.append(el('span','',t(label)),el('strong','',typeof value==='number'?value.toLocaleString(lang):value??t('noMetric')));grid.append(cell);}box.append(grid);
 if(!m){const key=p.openalex?.status==='conflict'?'metricConflict':p.openalex?.status==='not_found'?'metricNotFound':'metricUnavailable';box.append(el('p','metrics-note',t(key)));if(p.openalex?.last_attempt_at)box.append(el('small','',t('lastChecked')+' '+p.openalex.last_attempt_at.slice(0,10)));return box;}
 const authors=el('p','authors');authors.append(el('strong','',t('authors')+': '));(m.authors||[]).slice(0,detail?100:5).forEach((a,i)=>{if(i)authors.append(document.createTextNode(', '));authors.append(safeURL(a.url)?external(a.name,a.url):document.createTextNode(a.name));});if(!m.authors?.length)authors.append(document.createTextNode(t('noMetric')));if(!detail&&m.authors?.length>5)authors.append(document.createTextNode(' '+t('etAl')));box.append(authors);
 const links=el('div','metric-links');if(safeURL(m.id))links.append(external(t('openAlexRecord')+' ↗',m.id));if(safeURL(m.oa_url))links.append(external(t('openFullText')+' ↗',m.oa_url));if(safeURL(m.pdf_url))links.append(external('PDF ↗',m.pdf_url));box.append(links,el('small','metrics-note','OpenAlex · '+t('lastChecked')+' '+m.checked_at.slice(0,10)+(m.last_error?' · '+t('staleMetrics'):'')));
 if(m.is_retracted)box.append(el('p','error',t('retracted')));
 const more=el('details','metric-details');if(detail)more.open=true;more.append(el('summary','',t('metricDetails')));
 if(m.institutions?.length){const affiliations=el('p','affiliations');affiliations.append(el('strong','',t('institutions')+': '));m.institutions.forEach((a,i)=>{if(i)affiliations.append(document.createTextNode(' · '));affiliations.append(safeURL(a.url)?external(a.name,a.url):document.createTextNode(a.name));});more.append(affiliations);}
 if(m.counts_by_year?.length){const table=el('table','citation-years');table.append(el('caption','',t('citationsByYear')));const head=el('tr');for(const name of ['year','citations']){const th=el('th','',t(name));th.setAttribute('scope','col');head.append(th);}const thead=el('thead');thead.append(head);table.append(thead);const body=el('tbody');for(const row of m.counts_by_year){const tr=el('tr');tr.append(el('td','',String(row.year)),el('td','',String(row.cited_by_count)));body.append(tr);}table.append(body);more.append(table,el('small','',t('yearScope')));}
 more.append(el('p','metrics-note',t('citationContext')));if(m.source_updated_at)more.append(el('small','',t('sourceUpdated')+' '+m.source_updated_at.slice(0,10)));box.append(more);return box;
}
$('sort').onchange=e=>{sortBy=e.target.value;updateURL();render();};$('access').onchange=e=>{access=e.target.value;updateURL();render();};
