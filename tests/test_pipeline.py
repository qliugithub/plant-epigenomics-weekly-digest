import sys,json,tempfile,os,copy
from datetime import datetime, timezone
from pathlib import Path
sys.path.insert(0,str(Path.cwd()/'scripts'))
import store,update_digest as u,refresh_resources as rr,build_site as build
from catalog import TAXONOMY
papers=store.read('papers.json',[])
assert len(papers)>=13
for p in papers:
 assert len(p['sections'])==len(p['translations']['en']['sections'])==6
assert rr.doi_of({'url':'https://www.biorxiv.org/content/10.1234/2026.01.01.42v2.full-text'})=='10.1234/2026.01.01.42'
p={'title':'Chromatin accessibility in pepper fruit','date':'2026-08-20'}
m={'title':[p['title']],'DOI':'10.test/x','published-online':{'date-parts':[[2026,8,19]]},'author':[{'given':'A','family':'Liu'}],'relation':{'is-preprint-of':[{'id-type':'doi','id':'10.test/y'}]}}
r=rr.metadata_from(p,m);assert r['status']=='matched' and r['differences'] and r['relations']
assert rr.metadata_from(p,{**m,'title':['Completely unrelated study']})['status']=='conflict'
with tempfile.TemporaryDirectory() as folder:
 store.ROOT=u.ROOT=Path(folder);(store.ROOT/'dist').mkdir()
 store.write('issues.json',[]);store.write('papers.json',[])
 # Friday 19:54 UTC is already Saturday in Singapore.
 run_at=datetime(2026,12,11,19,54,tzinfo=timezone.utc)
 run_update=lambda: u.main(run_at=run_at, weekly_slot=True)
 record={'key':'10.test/42','title':'Tomato fruit chromatin','abstract':'Evidence','doi':'10.test/42','date':run_at.date().isoformat(),'journal':'Test','kind':'预印本','url':'https://doi.org/10.test/42','score':12,'lanes':['solanaceae'],'recommended':False,'last_seen':run_at.date().isoformat()}
 pool={'updated_at':run_at.isoformat(),'records':[record],'searches':[{'ok':True}],'retrieved':1,'partial':False}
 u.collect=lambda:copy.deepcopy(pool);os.environ['OPENAI_API_KEY']='offline-test'
 result={'summary':'中文','summary_en':'English','papers':[{'id':0,'journal_club':None,'heading':'标题','priority':'全文精读','tags':[],'classification':{k:[] for k in TAXONOMY},'sections':[{'label':v,'text':'Test'} for v in ['真正的新发现','机制或方法上的关键点','与你的辣椒研究关系','对22组织图谱的具体启示','需要注意','建议优先看']],'translations':{'en':{'heading':'Title','sections':[{'label':v,'text':'Evidence'} for v in ['What is new','Mechanistic or methodological key point','Relevance to pepper research','Implications for the 22-tissue atlas','Limitations','What to read first']]}}}]}
 def mock_model_request(url, payload, key):
  assert payload['text']['format']['type']=='json_object'
  instruction, _, data=payload['input'].partition('\n\n')
  assert 'json' in instruction.lower() and json.loads(data)[0]['title']==record['title']
  return {'status':'completed','output':[{'content':[{'type':'output_text','text':json.dumps(result)}]}]}
 u.request=mock_model_request
 run_update();assert len(store.read('papers.json',[]))==1
 assert store.read('issues.json',[])[0]['entries'][0]['revision']==1
 assert store.read('issues.json',[])[0]['date']=='2026-12-11'
 before=store.read('issues.json',[]);run_update();assert store.read('issues.json',[])==before
 # English omissions must fail before adding an issue or changing paper records.
 store.write('issues.json',[]);before=store.read('papers.json',[]);store.write('papers.json',[]);result['papers'][0]['translations']['en']['sections'].pop()
 try:run_update();raise AssertionError('Missing English accepted')
 except ValueError:pass
 assert store.read('papers.json',[])==[] and store.read('issues.json',[])==[]
 # A revision leaves the prior snapshot intact.
 p=before[0];p['heading']='Revised';store.record_revision(p,'test');assert p['revision']==2
 h=store.read('revisions.json',{})[p['id']];assert h[0]['content']['heading']=='标题'
 # Partial retrieval retains prior records and exposes failure.
 store.write('candidates.json',{'records':[record],'searches':[]})
 def mock(url):
  if 'Capsicum' in url:raise TimeoutError()
  return {'resultList':{'result':[{'id':'99','source':'MED','title':'Plant chromatin','doi':'10.test/99','abstractText':'A'}]},'hitCount':1}
 rr.request=mock;out=rr.collect(force=True);assert out['partial'] and any(r['key']=='10.test/42' for r in out['records'])
print('PASS: metadata mismatch, DOI version handling, bilingual generator validation, idempotence, immutable revisions and partial retrieval preservation.')

# Preserve the distinction between a mutant and a gene measured in that mutant.
import gene_evidence as ge
import xml.etree.ElementTree as ET
source_xml=ET.fromstring('''<article>
<front><article-meta><article-id pub-id-type="doi">10.1234/plant</article-id></article-meta></front>
<body><sec><title>Results</title>
<p>The fab mutant has wider meristems. SlWUS expression is unchanged.</p>
<fig id="Fig1"><label>Fig. 1</label><caption><p>fab mutant with wider meristems.</p></caption></fig>
</sec><sec><title>Methods</title><p>The accession of FAB is Solyc04g081590.</p></sec></body>
</article>''')
ge.read_xml=lambda _:source_xml
record={'title':'Plant paper','abstract':'The fab mutant has wider meristems.',
        'url':'https://doi.org/10.1234/plant','doi':'10.1234/plant','full_text_id':'PMC12345'}
sources=ge.context(record)
assert ge.context({**record,'doi':'10.1234/other'}).keys()=={'abstract'}
assert ge.context({**record,'full_text_id':'../../outside'}).keys()=={'abstract'}
result_source=next(key for key,row in sources.items() if row['label']=='Results')
gene={'gene':'FAB','gene_id':'Solyc04g081590','species':'Solanum lycopersicum','allele':'fab',
      'type':'direct_genetics','phenotype':{'zh':'分生组织更宽','en':'Wider meristems'},
      'source':result_source,'support':'The fab mutant has wider meristems.','figure':'figure1'}
expression={**gene,'gene':'SlWUS','type':'expression','support':'SlWUS expression is unchanged.',
            'phenotype':{'zh':'表达未改变','en':'Expression unchanged'}}
checked=ge.validate_rows({'gene_rows':[gene,expression,{**gene,'gene':'Nonexistent'}]},sources)
assert checked['scope']=='open_text' and len(checked['rows'])==2
a,b=checked['rows']
assert a['gene_id']=='Solyc04g081590' and a['id_source']['label']=='Gene annotation / accession'
assert a['figure']['url']=='https://pmc.ncbi.nlm.nih.gov/articles/PMC12345/#Fig1'
assert b['type']=='expression' and b['gene_id']=='' and 'figure' not in b
assert 'support' not in a
assert ge.validate_rows({'gene_status':'not_reported','gene_rows':[]},sources)['status']=='not_reported'
assert ge.validate_rows({'gene_status':'not_reported','gene_rows':[{'type':[]}]},sources)['status']=='unavailable'
paper={'id':'paper-regression'}
u.model_json=lambda *a,**k:{'papers':[{'id':paper['id'],'gene_rows':[gene]}]}
u.add_gene_evidence([(record,{},paper)],'offline-test')
assert store.snapshot(paper)['gene_evidence']['rows'][0]['figure']['label']=='Fig. 1'
def unavailable_model(*args):
 raise RuntimeError('mocked API outage')
u.model_json=unavailable_model
u.add_gene_evidence([(record,{'gene_rows':[{**gene,'source':'abstract'}]},paper)],'offline-test')
assert paper['gene_evidence']['scope']=='abstract' and paper['gene_evidence']['status']=='found'
assert 'figure' not in paper['gene_evidence']['rows'][0]
print('PASS: open-text identity, exact ID and source checks, figures, expression evidence, snapshotting and abstract fallback.')

# Late results, long paragraphs, supplementary tables and figure captions.
source_xml=ET.fromstring('<article><front><article-meta><article-id pub-id-type="doi">10.1234/plant</article-id></article-meta></front><body><sec><title>Results</title>'+ '<p>Fruit phenotype.</p>'*30+'<p>'+'x '*2500+'LateOutcome</p>'+ '<fig id="a"><caption>Evidence</caption></fig>'*13 + '<supplementary-material><table-wrap><label>Table S1</label><table><tr><td>ZLC01G1234567</td></tr></table></table-wrap></supplementary-material></sec></body></article>')
all_sources=ge.context(record)
blocks=list(ge.batches(all_sources,1000))
assert len(blocks)>1 and 'figure13' in all_sources
assert any('LateOutcome' in x['text'] for block in blocks for x in block.values())
assert any(x['label']=='Table S1' and ge.LOCUS.search(x['text']) for x in all_sources.values())
assert sum(map(len,blocks))==len(all_sources)-1
