"""Collect an auditable candidate pool and check bibliographic metadata, not claims."""
import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request
from difflib import SequenceMatcher
from urllib.error import HTTPError
try:
    from .store import read,write
except ImportError:
    from store import read,write

def request(url):
    req=urllib.request.Request(url,headers={'User-Agent':'PlantEpigenomicsWeeklyDigest/3.0 (public research bibliography)','Accept':'application/json'})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req,timeout=25) as response:return json.load(response)
        except Exception as exc:
            if attempt or (isinstance(exc,HTTPError) and exc.code not in [429,500,502,503,504]):raise
            time.sleep(1)
def plain(s):return html.unescape(re.sub('<[^>]+>','',s or '')).strip()
def normalize(s):return re.sub(r'[^a-z0-9]','',plain(s).lower())
def doi_of(p):
    if p.get('doi'):return p['doi'].lower().removeprefix('https://doi.org/').strip()
    match=re.search(r'(10\.\d{4,9}/[^?#\s]+)',p.get('url',''))
    return re.sub(r'(v\d+)?(?:\.full(?:-text)?|/full)?/?$','',match.group(1)).lower() if match else ''
def today():return dt.datetime.now(dt.timezone.utc).date()
def timestamp():return dt.datetime.now(dt.timezone.utc).isoformat()
PEPPER_SPECIES = r'\b(?:capsicum|chill?i(?:es|s)?|chile peppers?|bell peppers?|sweet peppers?|hot peppers?)\b'
OTHER_PEPPER = r'\b(?:black|white|green|pink|long|sichuan) peppercorns?\b|\b(?:black|white|pink|long|sichuan) peppers?\b|\bpiper(?:aceae| nigrum| longum)?\b'
PEPPER_CONTEXT = r'\b(?:fruit|ripen\w*|cultivar\w*|plant\w*|capsaicin\w*|pericarp|placenta|genom\w*|chromatin|histone\w*|methylat\w*)\b'

def direct_pepper(title, abstract=''):
    text = title + ' ' + abstract
    return bool(re.search(PEPPER_SPECIES,text,re.I) or
                (re.search(r'\bpeppers?\b',text,re.I) and re.search(PEPPER_CONTEXT,text,re.I)
                 and not re.search(OTHER_PEPPER,text,re.I)))

LANES={
 'pepper':'(Capsicum OR pepper OR peppers OR chili OR chilli OR chilies OR chillies OR "chile pepper") AND (epigenom* OR methylation OR histone OR chromatin OR "multi-omics" OR genom* OR "fruit development" OR ripen* OR "gene function" OR CRISPR OR transcriptom* OR postharvest OR capsaicin*)',
 'improvement':'(plant OR crop OR Capsicum OR tomato OR Solanaceae) AND ("gene editing" OR CRISPR OR "gene function" OR overexpression OR "loss of function") AND ("disease resistance" OR "stress tolerance" OR architecture OR flowering OR yield OR "nutritional quality")',
 'solanaceae':'(Capsicum OR tomato OR Solanaceae OR potato) AND (epigenom* OR methylation OR histone OR chromatin OR "multi-omics" OR "fruit development" OR "fruit ripening")',
 'general':'(plant OR Arabidopsis OR fruit) AND ("DNA methylation" OR "histone modification" OR "chromatin accessibility" OR "chromatin remodeling" OR "H3K27me3")',
 'method':'(plant OR Capsicum OR tomato OR Arabidopsis) AND ("Fiber-seq" OR "CUT&Tag" OR "single-cell multiome" OR "single-nucleus" OR "epigenome editing" OR "multi-omics database" OR "cis-regulatory grammar")'
}
try:
    from .identity import duplicate
except ImportError:
    from identity import duplicate

def journal_key(value):
    name=re.split(r'[:(]',value.lower())[0].strip().removeprefix('the ')
    return re.sub('[^a-z0-9]','',name.replace('&','and'))

# Same 2024 JIF snapshot and curated priority list as the website.
FOCUS_JIF={journal_key(alias):score for score,names in [(11.6, 'Plant Cell|TPC'), (11.6, 'Plant Communications|Plant Commun|Plant Communication|XPLC'), (24.1, 'Molecular Plant|Mol Plant|Molecular Plants'), (13.6, 'Nature Plants|Nat Plants'), (15.7, 'Nature Communications|Nat Commun|Nature Communication'), (6.9, 'Plant Physiology|Plant Physiol'), (9.4, 'Genome Biology|Genome Biol'), (48.5, 'Nature'), (42.5, 'Cell'), (45.8, 'Science'), (29.0, 'Nature Genetics|Nat Genet'), (9.3, 'Journal of Integrative Plant Biology|J Integr Plant Biol|JIPB'), (10.5, 'Plant Biotechnology Journal|Plant Biotechnol J|PBJ'), (5.7, 'Plant Journal|Plant J|TPJ'), (8.1, 'New Phytologist|New Phytol'), (6.3, 'Plant Cell and Environment|Plant Cell Environ|PCE'), (5.7, 'Journal of Experimental Botany|J Exp Bot|JXB'), (8.5, 'Horticulture Research|Hortic Res'), (20.8, 'Trends in Plant Science|Trends Plant Sci'), (7.5, 'Current Opinion in Plant Biology|Curr Opin Plant Biol'), (14.1, 'Advanced Science|Adv Sci')] for alias in names.split('|')}

def rank_record(record,citations):
    text=(record['title']+' '+record['abstract']).lower()
    weights={'capsicum':8,'tomato':6,'solanaceae':6,'fruit':4,'methylation':4,'chromatin':4,'histone':4,'multi-omics':2}
    topical=sum(v for k,v in weights.items() if k in text)
    if direct_pepper(text) and 'capsicum' not in text:topical+=8
    if re.search(r'demethyl|dml2|h3k(?:27|4)|atac-seq|cut&tag',text):topical+=3
    jif=FOCUS_JIF.get(journal_key(record.get('journal') or ''))
    cited=int(citations) if str(citations).isdigit() else None
    points={'topic':topical,'focus':3 if jif else 0,'jif':int((jif or 0)>=10),
            'citations':min(1,(cited or 0)/10)}
    record.update(score=sum(points.values()),score_parts=points,jif_2024=jif,citations=cited)

def publisher_hits(existing,papers,start,now,observed_at):
    searches=[]
    for terms in ['Capsicum fruit ripening','tomato fruit chromatin','plant DNA methylation histone','pepper fruit demethylase']:
        count=0
        try:
            url='https://api.crossref.org/works?'+urllib.parse.urlencode({
                'filter':f'from-pub-date:{start},until-pub-date:{now},type:journal-article',
                'query.bibliographic':terms,'rows':50,
                'select':'DOI,title,container-title,abstract,published,is-referenced-by-count'})
            hits=request(url)['message']['items']
            for item in hits:
                doi=(item.get('DOI') or '').lower()
                title=plain((item.get('title') or [''])[0])
                if not title or not re.fullmatch(r'10\.\d{4,9}/\S+',doi):continue
                abstract=plain(item.get('abstract'))
                content=(title+' '+abstract).lower()
                lanes=[]
                if direct_pepper(title,abstract):lanes.append('pepper')
                if re.search(r'\b(tomato|potato|solanaceae|solanum)\b',content):lanes.append('solanaceae')
                if re.search(r'\b(plant[s]?|arabidopsis|crop[s]?)\b',content) and re.search('methylat|histone|chromatin|epigen',content):lanes.append('general')
                if not lanes or not re.search('fruit|ripen|methylat|chromatin|histone|epigen|postharvest|capsaicin|transcriptom',content):continue
                old=existing.get(doi,{})
                active=old.get('last_seen')==observed_at
                date='-'.join(str(n).zfill(2) for n in item.get('published',{}).get('date-parts',[[]])[0])
                rec=dict(old,key=doi,doi=doi,title=old.get('title') or title,abstract=old.get('abstract') or abstract,
                         journal=old.get('journal') or (item.get('container-title') or ['Crossref'])[0],
                         date=old.get('date') or date,kind=old.get('kind','期刊记录（审稿状态请核对原文）'),
                         url='https://doi.org/'+doi,first_seen=old.get('first_seen',observed_at),last_seen=observed_at,
                         source='Europe PMC + Crossref' if active and 'Europe PMC' in old.get('source','') else 'Crossref',
                         lanes=sorted(set(lanes+(old.get('lanes',[]) if active else []))),
                         recommended=bool(duplicate({'doi':doi,'title':title},papers)))
                rank_record(rec,item.get('is-referenced-by-count',old.get('citations')))
                existing[doi]=rec;count+=1
            searches.append((terms,count,True))
        except (OSError,KeyError,ValueError,TypeError,IndexError,RuntimeError):
            searches.append((terms,count,False))
    return dict(lane='crossref',count=sum(r[1] for r in searches),ok=all(r[2] for r in searches),
                error=None if all(r[2] for r in searches) else 'publisher_partial',queries=searches,at=timestamp())

def collect(force=False):
    pool=read('candidates.json',{'records':[],'searches':[]})
    observed_at=timestamp()
    now=dt.date.fromisoformat(observed_at[:10])
    if not force and (pool.get('updated_at') or '')[:10]==str(now) and pool.get('searches') and {s.get('lane') for s in pool['searches']}==set(LANES)|{'crossref'} and all(s.get('ok') for s in pool['searches']):return pool
    start=now-dt.timedelta(days=28);papers=read('papers.json',[])
    existing={r['key']:r for r in pool.get('records',[])};searches=[];total=0
    for lane,terms in LANES.items():
        # Publication OR first-index date catches late indexing; original date remains visible.
        query=f'({terms}) AND (FIRST_PDATE:[{start} TO {now}] OR FIRST_IDATE:[{start} TO {now}])'
        cursor='*';count=0;complete=False;scanned=0
        try:
            for page in range(5):
                result=request('https://www.ebi.ac.uk/europepmc/webservices/rest/search?'+urllib.parse.urlencode(dict(query=query,format='json',resultType='core',pageSize=100,cursorMark=cursor)))
                batch=result.get('resultList',{}).get('result',[])
                if 'hitCount' not in result or not isinstance(batch,list):
                    raise ValueError('Unexpected Europe PMC search response')
                scanned+=len(batch)
                for r in batch:
                    title=plain(r.get('title',''));doi=r.get('doi','').lower();source=r.get('source','');rid=r.get('id','')
                    if not title or not rid:continue
                    key=doi or source+':'+rid;old=existing.get(key,{})
                    abstract=plain(r.get('abstractText',''))
                    pepper=direct_pepper(title,abstract)
                    if lane=='pepper' and not pepper:continue
                    previous=old.get('lanes',[]) if old.get('last_seen')==observed_at else []
                    record=dict(key=key,title=title,doi=doi,date=r.get('firstPublicationDate',''),journal=r.get('journalInfo',{}).get('journal',{}).get('title') or 'Europe PMC',kind='预印本' if source=='PPR' or 'preprint' in json.dumps(r.get('pubTypeList',{})).lower() else '期刊记录（审稿状态请核对原文）',url='https://doi.org/'+doi if doi else 'https://europepmc.org/article/'+urllib.parse.quote(source)+'/'+urllib.parse.quote(rid),abstract=abstract,lanes=sorted(set(previous+[lane])),first_seen=old.get('first_seen',observed_at),last_seen=observed_at,recommended=bool(duplicate({'doi':doi,'title':title},papers)),source='Europe PMC')
                    rank_record(record,r.get('citedByCount'))
                    record['full_text_id']=r.get('pmcid') or (rid if source=='PPR' else '')
                    existing[key]=record;count+=1
                nxt=result.get('nextCursorMark')
                if not batch or not nxt or nxt==cursor or scanned>=int(result['hitCount']):complete=True;break
                cursor=nxt
            searches.append(dict(lane=lane,ok=complete,count=count,query=query,at=timestamp(),error=None if complete else 'retrieval_cap'))
        except Exception as exc:searches.append(dict(lane=lane,ok=False,count=count,query=query,at=timestamp(),error=type(exc).__name__+(f' {exc.code}' if isinstance(exc,HTTPError) else '')))
        total+=count
    extra=publisher_hits(existing,papers,start,now,observed_at)
    searches.append(extra);total+=extra['count']
    records=sorted(existing.values(),key=lambda r:(r.get('date',''),r['score']),reverse=True)
    pool=dict(updated_at=observed_at,records=records,searches=searches,retrieved=total,partial=not all(s['ok'] for s in searches))
    write('candidates.json',pool);print(f'Candidate pool: {len(records)} unique retained records; {sum(s["ok"] for s in searches)}/{len(searches)} complete search lanes.')
    return pool

def metadata_from(p,message):
    title=plain((message.get('title') or [''])[0]);match=SequenceMatcher(None,normalize(title),normalize(p['title'])).ratio()
    # Even an exact DOI is insufficient if the title resolves to another work.
    if match<.94:return dict(status='conflict',bibliography={'title':title,'doi':message.get('DOI','')},differences=[{'zh':'检索标题与原记录不一致，请核对原文。','en':'The retrieved title differs from the archived record. Check the original.'}],relations=[],updates=[])
    dates=[]
    for k in ['published-online','published-print','published','issued']:
        parts=message.get(k,{}).get('date-parts',[[]])[0]
        if parts:dates.append('-'.join([str(parts[0])]+[f'{v:02d}' for v in parts[1:]]))
    date=next((d for d in dates if len(d)==10),dates[0] if dates else '')
    differences=[]
    if date and len(date)==10 and p.get('date') and date!=p['date']:differences.append({'zh':f'出版方日期 {date} 与原周报日期 {p["date"]} 不同；保留历史记录。','en':f'Publisher date {date} differs from archived date {p["date"]}; the historical record is preserved.'})
    relations=[]
    for kind,items in message.get('relation',{}).items():
        for item in items:
            if item.get('id-type')=='doi':relations.append({'type':kind,'id':item['id'],'url':'https://doi.org/'+item['id']})
    updates=[{'type':u.get('type','update'),'doi':u.get('DOI',''),'url':'https://doi.org/'+u['DOI']} for u in message.get('update-to',[]) if u.get('DOI')]
    return dict(status='matched',bibliography=dict(title=title,doi=message.get('DOI',''),journal=plain((message.get('container-title')or[''])[0]),date=date,authors=[{k:a[k] for k in ['family','given'] if k in a} for a in message.get('author',[])],type=message.get('type','')),differences=differences,relations=relations,updates=updates)

def verify(force=False):
    papers=read('papers.json',[]);checked=0
    for p in papers:
        old=p.get('metadata',{})
        if not force and old.get('checked_at') and (today()-dt.date.fromisoformat(old['checked_at'][:10])).days<7 and old.get('status') not in ['error'] and old.get('update_check')!='unavailable':continue
        doi=doi_of(p);source='https://api.crossref.org/works/'+urllib.parse.quote(doi,safe='') if doi else 'https://api.crossref.org/works?'+urllib.parse.urlencode({'query.title':p['title'],'rows':1})
        try:
            response=request(source);message=response.get('message',{})
            if not doi:message=next(iter(message.get('items',[])),{})
            result=metadata_from(p,message) if message else {'status':'not_found','relations':[],'updates':[]}
            result.update(checked_at=timestamp(),source_url=source)
            # Crossref's update-to is carried by update notices; query notices targeting this DOI too.
            if result['status']=='matched' and result['bibliography'].get('doi'):
                try:
                    notices=request('https://api.crossref.org/works?'+urllib.parse.urlencode({'filter':'updates:'+result['bibliography']['doi'],'rows':20})).get('message',{}).get('items',[])
                    for notice in notices:
                        target=[u for u in notice.get('update-to',[]) if u.get('DOI','').lower()==result['bibliography']['doi'].lower()]
                        if target and notice.get('DOI'):result['updates'].append({'type':target[0].get('type','update'),'doi':notice['DOI'],'url':'https://doi.org/'+notice['DOI']})
                    result['update_check']='completed'
                except Exception as exc:result['update_check']='unavailable';result['update_error']=type(exc).__name__+(' '+str(exc.code) if isinstance(exc,HTTPError) else '')
            if old and old.get('bibliography')!=result.get('bibliography'):result['history']=old.get('history',[])+[{'at':old.get('checked_at'),'status':old.get('status'),'bibliography':old.get('bibliography')}]
            elif old.get('history'):result['history']=old['history']
            p['metadata']=result
        except Exception as exc:
            if old.get('status')=='matched':p['metadata']={**old,'last_attempt_at':timestamp(),'last_error':type(exc).__name__}
            else:p['metadata']={'status':'not_found' if isinstance(exc,HTTPError) and exc.code==404 else 'error','checked_at':timestamp(),'source_url':source,'error':type(exc).__name__}
        checked+=1
    write('papers.json',papers);print(f'Bibliographic checks: {checked}; statuses: '+json.dumps({s:sum(p.get('metadata',{}).get('status')==s for p in papers) for s in ['matched','conflict','not_found','error']}))
if __name__=='__main__':collect();verify()
