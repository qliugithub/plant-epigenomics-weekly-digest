const fs=require('fs'),vm=require('vm'),assert=require('assert');
class Node{constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.textContent='';this.classList={toggle(){}};this.attributes={};}append(...xs){for(const x of xs){this.children.push(x);if(x&&typeof x==='object')x.parentNode=this;}}prepend(...xs){this.children.unshift(...xs);}appendChild(x){this.append(x);return x;}replaceChildren(...xs){this.children=[];this.append(...xs);}setAttribute(k,v){this.attributes[k]=v;}click(){this.onclick?.();}}
const nodes=new Map(),local=new Map(),document={body:{dataset:{}},documentElement:{},getElementById:id=>{if(!nodes.has(id))nodes.set(id,new Node('div'));return nodes.get(id)},createElement:t=>new Node(t),createTextNode:text=>({textContent:text}),querySelector:()=>new Node('div'),querySelectorAll:()=>[]};
const ctx={document,window:{addEventListener(){}},localStorage:{getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)},fetch:()=>new Promise(()=>{}),history:{replaceState(){}},location:{pathname:'/',search:'',reload(){}},URLSearchParams,URL,Date,Set,Blob,setTimeout,console};vm.createContext(ctx);
for(const file of ['i18n','reader','journal-club','app'])vm.runInContext(fs.readFileSync('dist/'+file+'.js','utf8'),ctx);
for(const[k,f]of [['data','digest'],['catalog','catalog'],['topics','topics'],['pool','candidates'],['revisions','revisions']])vm.runInContext(k+'='+fs.readFileSync('dist/'+f+'.json','utf8'),ctx);
const run=s=>vm.runInContext(s,ctx),walk=n=>[n,...(n.children||[]).flatMap(walk)],text=n=>walk(n).map(x=>x.textContent||'').join(' ');
assert.equal(run('filteredPapers().length'),run('catalog.papers.length'));
run("tags.add('species:拟南芥');tags.add('regulation:H3K27me3')");assert(run('filteredPapers().length')>=1);assert(run("filteredPapers().every(p=>p.classification.species.includes('拟南芥')&&p.classification.regulation.includes('H3K27me3'))"));
run("filters.methods='Fiber-seq'");assert(run("filteredPapers().every(p=>p.classification.methods.includes('Fiber-seq'))"));
run("tags.clear();filters.methods='';selected='2026-08-21'");assert.equal(run('filteredPapers().length'),5);
run("selected='';lang='en';render()");assert.equal(document.documentElement.lang,'en');
for(let i=0;i<run('catalog.papers.length');i++){const paper=run('renderPaper(catalog.papers['+i+'],0,true)');assert.equal(walk(paper).filter(n=>n.tag==='li').length,6);const commentary=walk(paper).filter(n=>n.tag==='li').map(text).join(' ');assert(!/[\u4e00-\u9fff]/.test(commentary),'Chinese commentary leaked into English paper '+i);}
for(const view of ['topics','personal','candidates','library'])run(`view='${view}';render()`);
run("view='topics';topicId='h3k27me3';render()");assert(run('filteredPapers().length')>0);
run("view='library';topicId='';query='tomato';render()");assert(run('filteredPapers().length')>0);
run("view='personal';query='';render()");
assert.equal(run('filteredPapers().length'),0);
assert(!text(document.getElementById('tools')).includes('Export reading'));
run('unlocked=true');
const id=run('catalog.papers[0].id');run(`R.set('${id}',{state:'read',star:true,note:'Private <script> text'});view='personal';query='';render()`);assert.equal(run('filteredPapers().length'),1);
const before=run('JSON.stringify(R.backup().records)');assert.throws(()=>run(`R.restore({format:'plant-epigenomics-reading',version:1,records:{bad:{}}})`));assert.equal(run('JSON.stringify(R.backup().records)'),before);
run(`R.restore({format:'plant-epigenomics-reading',version:1,records:{'${id}':{state:'todo',star:false,note:'Older',updated_at:'2020-01-01T00:00:00Z'}}})`);assert.equal(run(`R.get('${id}').state`),'read');
assert(run('R.ris(catalog.papers.slice(0,1))').includes('TY  - JOUR'));assert(run('R.bibtex([{...catalog.papers[0],metadata:null,title:"A & B_{x}"}])').includes('A \\& B\\_\\{x\\}'));
run(`R.set('${id}',{state:'deep',tags:['H3K27ac'],projects:[projects[0]],idea:'New hypothesis'});words='hypothesis h3k27ac';project=projects[0]`);
assert.equal(run('filteredPapers().length'),1);
run('project=projects[1]');assert.equal(run('filteredPapers().length'),0);
run("project=words='';unlocked=false;render()");
assert.equal(run('filteredPapers().length'),0);
assert(!text(document.getElementById('papers')).includes('Private <script> text'));
assert(!local.has('plant-epigenomics-weekly-digest:reading:v1'));
run("R.clear();view='library'");
console.log('PASS: bilingual 13×6, combined tags, filters, topic views, reading state, atomic backup validation, citation escaping and private search and signed-out isolation.');
assert.equal(run("importDOI('https://www.biorxiv.org/content/10.1234/abc123v2.full-text')"),'10.1234/abc123');
run("view='import';lang='en';render()");assert.equal(document.getElementById('edition-title').textContent,'Historical import');
let importNodes=walk(document.getElementById('topic-content')),input=importNodes.find(n=>n.tag==='input'),check=importNodes.find(n=>n.tag==='button');
input.value=run("catalog.papers.map(p=>p.doi||p.url).find(v=>importDOI(v))");check.click();assert(text(document.getElementById('topic-content')).includes('Already archived'));
input.value='10.1234/new-paper';check.click();assert(text(document.getElementById('topic-content')).includes('Run workflow'));
input.value='https://example.com/no-doi';check.click();assert(text(document.getElementById('topic-content')).includes('No DOI recognized'));
console.log('PASS: import navigation, existing DOI, administrator handoff and invalid input.');
run("sortBy='cited';access='';view='library';query='';selected='';topicId=''");
const sorted=run("sortPapers([{id:'unknown',date:'2026-09-01'},{id:'zero',date:'2026-08-01',openalex:{status:'matched',cited_by_count:0}},{id:'cited',date:'2026-07-01',openalex:{status:'matched',cited_by_count:12}}]).map(p=>p.id).join(',')");assert.equal(sorted,'cited,zero,unknown');
assert.equal(run("citationCount({openalex:{status:'conflict',cited_by_count:99}})"),null);
run("access='open'");assert.equal(run("matchesAccess({openalex:{status:'matched',is_oa:true}})"),true);assert.equal(run("matchesAccess({})"),false);
run("access='unknown'");assert.equal(run("matchesAccess({})"),true);run("access=''");
const metric=run("renderMetrics({openalex:{status:'matched',checked_at:'2026-09-04',cited_by_count:0,referenced_works_count:12,is_oa:true,authors:[],counts_by_year:[{year:2026,cited_by_count:0}]}},true)");assert(text(metric).includes('0'));assert(walk(metric).some(n=>n.tag==='table'));assert(!text(metric).includes('undefined'));
const missing=run("renderMetrics({},false)");assert(text(missing).includes('unavailable'));assert(!text(missing).includes('undefined'));
console.log('PASS: bibliometric sorting, unknown versus zero, OA filtering, annual table and missing-data rendering.');
for(const page of ['topics','journalclub','projects','personal']){
 run(`unlocked=false;view='${page}';render()`);
 assert(!document.getElementById('navigation').children.some(a=>a.href?.includes('view='+page)));
 assert.equal(document.getElementById('papers').children.length,0);
}
run(`unlocked=true;window.JournalClub.unlock();privateCards.set(catalog.papers[0].id,${JSON.stringify({"origin":"literature","traits":["fruit_quality"],"kind":"hypothesis","conservation":"unverified","zh":{"goal":"FixtureCard goal","strategy_results":"FixtureCard strategy_results","pepper_basis":"FixtureCard pepper_basis","engineering_outcome":"FixtureCard engineering_outcome","tradeoffs_metrics":"FixtureCard tradeoffs_metrics","next_step":"FixtureCard next_step"},"en":{"goal":"FixtureCard goal","strategy_results":"FixtureCard strategy_results","pepper_basis":"FixtureCard pepper_basis","engineering_outcome":"FixtureCard engineering_outcome","tradeoffs_metrics":"FixtureCard tradeoffs_metrics","next_step":"FixtureCard next_step"}})});lang='en';view='journalclub';render()`);assert(text(document.getElementById('papers')).includes('FixtureCard'));assert(text(document.getElementById('papers')).includes('functional conservation remain unverified'));
const jcID=run('catalog.papers[0].id');
run(`window.JournalClub.set('${jcID}',{tracked:true,state:'evidence',reason:'Check orthology',action:'Read the source',owner:'Researcher'});view='projects';render()`);
assert(text(document.getElementById('papers')).includes('FixtureCard'));
const jcBefore=run('JSON.stringify(window.JournalClub.backup())');
assert.throws(()=>run("window.JournalClub.restore({format:'pepper-improvement-journal-club',version:1,records:{bad:{}}})"));assert.equal(run('JSON.stringify(window.JournalClub.backup())'),jcBefore);
run(`window.JournalClub.restore({format:'pepper-improvement-journal-club',version:1,records:{'${jcID}':{tracked:false,state:'paused',reason:'old',action:'',owner:'',due:'',updated_at:'2020-01-01'}}})`);assert.equal(run(`window.JournalClub.get('${jcID}').state`),'evidence');
ctx.localStorage.setItem=()=>{throw Error("No quota")};
assert.equal(run(`window.JournalClub.set('${jcID}',{reason:'Preserve on quota failure'})`),false);assert.equal(run(`window.JournalClub.get('${jcID}').reason`),'Preserve on quota failure');
const sourceRecords=run('JSON.stringify(window.DigestReader.backup().records)');run(`window.JournalClub.set('${jcID}',{state:'priority'})`);assert.equal(run('JSON.stringify(window.DigestReader.backup().records)'),sourceRecords);
run("lang='zh';view='journalclub';render()");assert(text(document.getElementById('papers')).includes('下一步最小行动'));
console.log('PASS: Journal Club routes, bilingual cards, project decisions, atomic backup import and isolated local storage.');

run("view='library';lang='zh';render()");
assert(walk(document.getElementById('navigation')).some(n=>n.textContent==='Zachary Lippman 专刊'&&n.href==='./special-issues/zachary-lippman/'));
const geneEvidence={status:'found',scope:'open_text',rows:[{gene:'SlWUS',gene_id:'Solyc02g083950',species:'Solanum lycopersicum',
  type:'expression',phenotype:{zh:'表达不变',en:'Expression unchanged'},
  source:{url:'https://example.org/article',label:'Results'},figure:{url:'https://example.org/article#Fig1',label:'Fig. 1'}}]};
const panel=run('renderGeneEvidence('+JSON.stringify(geneEvidence)+',true)');
assert(panel.open&&text(panel).includes('Solyc02g083950')&&text(panel).includes('表达证据'));
assert(walk(panel).some(n=>n.href==='https://example.org/article#Fig1'));
run("lang='en';catalog.papers[0].gene_evidence="+JSON.stringify(geneEvidence)+";query='Solyc02g083950'");
assert.equal(run('filteredPapers().length'),1);
assert(text(run('renderPaper(catalog.papers[0],0,true)')).includes('Expression unchanged'));
console.log('PASS: special-issue navigation, gene search, bilingual evidence and original figure links.');
run("view='genes';topicId='';unlocked=false;render()");
assert.equal(document.getElementById('papers').children.length,0);
run("unlocked=true;lang='zh';render()");
const geneBox=document.getElementById('papers'),searchBox=walk(document.getElementById('tools')).find(n=>n.type==='search');
assert(text(geneBox).includes('CaBBM'));
searchBox.value='CaT2T12g02487 雄蕊';searchBox.oninput();
assert(text(geneBox).includes('CaBBM')&&!text(geneBox).includes('CaCRK10'));
console.log('PASS: private gene directory, ID and expression search.');

/* Owner-only integration overlay: mapping IDs are independent of original paper IDs. */
const atlasFixture={schema_version:1,mapping_source:'https://example.org/mapping',entries:[
 {species:'Capsicum annuum',gene:'CaBBM',source_id:'CaT2T12g02487',source_assembly:'CaT2T G1-36576',
  candidates:[{zlc:'ZLC12G0024950',cohort:'current',evidence:'reciprocal',identity:100,qcov:100,tcov:100,bits:1219,synteny:689},
              {zlc:'ZLC12G0024960',cohort:'historical',evidence:'directional',rank:2,identity:90,qcov:90,tcov:90}]},
 {species:'Solanum lycopersicum',gene:'CaBBM',source_id:'Solyc99g999999',source_assembly:'Fixture',
  candidates:[{zlc:'ZLC99G9999999',cohort:'current',identity:99}]}
]};
run("privateCards.set('gene-atlas-links-v1',"+JSON.stringify(atlasFixture)+");view='genes';topicId='';lang='zh';unlocked=true;render()");
const atlasHost=document.getElementById('papers');
assert(text(atlasHost).includes('PepperENCODE 同源基因')&&text(atlasHost).includes('辣椒多组学证据'));
assert(text(atlasHost).includes('ZLC12G0024950')&&text(atlasHost).includes('ZLC12G0024960'));
assert(!text(atlasHost).includes('ZLC99G9999999'));
const mappedSearch=walk(document.getElementById('tools')).find(n=>n.type==='search');
mappedSearch.value='ZLC12G0024950';mappedSearch.oninput();
assert(text(atlasHost).includes('CaBBM')&&!text(atlasHost).includes('CaCRK10'));
assert(walk(atlasHost).some(n=>typeof n.href==='string'&&n.href.startsWith('https://pepperatlas.org/gene.html?gene=ZLC12G0024950&lang=en')));
run("lang='en';render()");
assert(text(atlasHost).includes('PepperENCODE homologs')&&text(atlasHost).includes('Pepper multi-omics evidence'));
run("unlocked=false;view='genes';render()");
assert.equal(document.getElementById('papers').children.length,0);
console.log('PASS: owner-only atlas overlay, exact species and source ID, candidate search, original atlas link, bilingual columns and signed-out isolation.');
