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

# Dedicated pepper terms, disambiguation, cross-lane dedup and the global cap.
def candidate(i, text, lane, score, doi=None):
 return {'key':i,'title':text,'abstract':'Fruit development and chromatin.', 'lanes':[lane],
         'score':score,'doi':doi if doi is not None else '10.1234/'+i}
assert rr.direct_pepper('Chromatin dynamics in chilli fruit')
assert rr.direct_pepper('Fruit methylation in pepper during ripening')
assert not rr.direct_pepper('Methylation in black pepper fruit (Piper nigrum)')
general=[candidate(f'{lane}-{i}', f'{lane} study {i}',lane,100-i)
         for lane in ('solanaceae','general','method','improvement') for i in range(12)]
pepper=[candidate(f'pep{i}',f'Pepper fruit study {i}','pepper',9-i) for i in range(6)]
overlap=candidate('copy',pepper[0]['title'],'solanaceae',3,'')
chosen,count=u.shortlist(general+pepper+[overlap],[])
assert count==54 and len(chosen)==24 and len({r['key'] for r in chosen})==24
assert [r['key'] for r in chosen[:4]]==['pep0','pep1','pep2','pep3']
assert chosen[0]['lanes']==['pepper','solanaceae']
assert len(u.shortlist(general,[])[0])==24
assert 'pep0' not in {r['key'] for r in u.shortlist(pepper,[pepper[0]])[0]}

with tempfile.TemporaryDirectory() as folder:
 store.ROOT=u.ROOT=Path(folder);(u.ROOT/'dist').mkdir()
 current={'date':'2026-12-11','entries':[{'paper_id':'prior','revision':1}]}
 store.write('issues.json',[current]);store.write('papers.json',[])
 run_at=datetime(2026,12,11,19,54,tzinfo=timezone.utc)
 status=lambda:json.loads((u.ROOT/'dist/status.json').read_text())
 u.save_status('generated',retrieved=7)
 def no_model(*args):raise AssertionError('No model call expected')
 u.model_json=no_model
 def all_failed(url):raise TimeoutError()
 rr.request=all_failed;u.collect=lambda:rr.collect(force=True)
 try:u.main(run_at=run_at,weekly_slot=True);raise AssertionError('All-failed existing issue was skipped')
 except u.RetrievalFailure:pass
 assert status()['last_attempt']['outcome']=='retrieval_failed'
 assert len(status()['last_attempt']['lanes'])==6
 assert status()['last_search']['retrieved']==7
 assert store.read('issues.json',[])==[current] and store.read('papers.json',[])==[]
 # One reachable lane is a partial success; an existing issue remains unchanged.
 def mixed(url):
  if 'chilies' in url:return {'hitCount':2,'resultList':{'result':[
   {'id':'11','source':'MED','title':'Histone changes in pepper fruit','abstractText':'Gene regulation'},
   {'id':'12','source':'MED','title':'Black pepper fruit methylation','abstractText':'Piper nigrum'}]}}
  raise TimeoutError()
 rr.request=mixed
 u.main(run_at=run_at,weekly_slot=True)
 assert status()['last_attempt']['outcome']=='existing_issue_skipped'
 assert status()['last_attempt']['partial'] and status()['last_attempt']['retrieved']==1
 assert {r['key'] for r in store.read('candidates.json',{})['records']}=={'MED:11'}
 assert store.read('issues.json',[])==[current]
 # A capped lane is incomplete, not a hard outage. With no eligible abstracts,
 # it must not publish an empty edition and then prevent the next scheduled retry.
 store.write('issues.json',[])
 u.collect=lambda:{'records':[],'searches':[{'lane':'pepper','ok':False,'count':500,'error':'retrieval_cap'}],
                   'retrieved':500,'partial':True}
 try:u.main(run_at=run_at,weekly_slot=True);raise AssertionError('Partial search produced an empty issue')
 except u.RetrievalFailure:pass
 assert status()['last_attempt']['outcome']=='incomplete_no_recommendations'
 assert store.read('issues.json',[])==[]
print('PASS: pepper coverage, Piper exclusion, reserved deduplicated slots, hard/partial retrieval and archive protection.')

# Source joins across result and method sections must not transfer another gene's ID.
sections={'abstract':{'kind':'abstract','text':''},
 'result':{'kind':'open_text','label':'Results','url':'https://example.org','text':'CaBBM was enriched in stamens.'},
 'methods':{'kind':'open_text','label':'Methods','url':'https://example.org','text':'CaBBM (CaT2T12g02487) was examined.'}}
data={'gene_rows':[dict(gene='CaBBM',species='Capsicum annuum',type='expression',
 source='result',support='CaBBM was enriched',expression={'zh':'雄蕊高表达','en':'Enriched in stamens.'})]}
e=ge.complete_ids(ge.validate_rows(data,sections),sections)['rows'][0]
assert e['gene_id']=='CaT2T12g02487' and e['id_source']['label']=='Methods' and not e['phenotype'] and e['expression']
sections['other']=dict(sections['methods'],text='CaBBM (CaT2T12g02488)')
assert not ge.complete_ids(ge.validate_rows(data,sections),sections)['rows'][0]['gene_id']
assert not ge.verify_pair(dict(text='SlA (Solyc01g123456) and SlB (Solyc02g123456).'),'SlA','Solyc02g123456')
assert rr.journal_key('The Plant Cell') in rr.FOCUS_JIF and rr.journal_key('Plant Cell Reports') not in rr.FOCUS_JIF
rr.request=lambda url:{'message':{'items':[{'DOI':'10.1234/a','title':['Tomato chromatin'],'container-title':['The Plant Cell'],'abstract':'Fruit ripening','is-referenced-by-count':55,'published':{'date-parts':[[2026,12,4]]}}]}}
hits={}
audit=rr.publisher_hits(hits,[],'2026-11-15','2026-12-12','2026-12-12')
assert audit['ok'] and len(hits)==1 and hits['10.1234/a']['score_parts']['citations']==1
assert hits['10.1234/a']['jif_2024']==11.6
print('PASS: publisher deduplication, journal ranking, full text gene linking and expression isolation.')
