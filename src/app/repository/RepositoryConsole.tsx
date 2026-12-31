'use client';
import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';

import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { PublicPassportReading } from '@/memory/repository/publicPassportProjection';
import { projectRepositoryMihmTimeline } from '@/memory/repository/repositoryTemporalProjection';
import { TIMELINE_CLOCKS } from '@/methods/mihm/timelineClocks';
import { RepositoryMihmTimeline } from './RepositoryMihmTimeline';

export type RepositoryEditorial={
  editorialKind:string;
  collection:string;
  observationKind:string|null;
  language:string;
  series:string;
  issue:string;
  subtitle:string;
  motto:string;
  deck:string;
  publishedAt:string;
  mediumUrl:string|null;
  coverImage:string|null;
  contentState:string;
  visuals:Array<{id:string;src:string;alt:string;caption:string}>;
  renditions:Array<{kind:string;mediaType:string;filename:string;byteLength:number;sha256:string;publicUrl:string|null;state:string}>;
  sections:Array<{id:string;title:string;paragraphs:string[];items?:string[]}>;
  cadence:Array<{interval:string;name:string;scope:string}>;
  domains:string[];
  epistemicBoundary:string[];
  temporalProfile:({code:string;coordinate:string;year:number;month:number;phase:string;state:string;returnState:string;cutoffLabel:string;scopeLabel:string;authorityLabel:string;nextAuthority:string;followUpPrompts:string[]})|null;
};

export type RepositoryDiscovery={
  ownedMachineSurfaceCount:number;
  channels:Array<{id:string;state:string;basis:string}>;
  lifecycle:Array<{id:string;meaning:string;state:string}>;
  machineLinks:Array<{label:string;href:string}>;
  crawlerBots:string[];
  trainingReuse:string;
  publicApiPaths:string[];
};

export type RepositoryObject={
  id:string;
  slug:string;
  objectKey:string;
  objectType:string;
  canonicalUrl:string;
  title:string;
  summary:string;
  epistemicState:string;
  version:string;
  language:string;
  authors:string[];
  methods:string[];
  relatedObjects:string[];
  sourceRefs:string[];
  evidenceRefs:string[];
  publicState:string;
  publicationState:string;
  license:string|null;
  createdAt:string;
  updatedAt:string;
  limitations:string[];
  missing:Array<{field:string;reason:string;sourceRef:string}>;
  editorial:RepositoryEditorial|null;
};


type Filter='ALL'|'PUBLICATION'|'OBSERVATION'|'REPORT'|'PAPER'|'METHOD'|'DATASET'|'RETURN'|'INSTRUMENT'|'SOFTWARE';
type Selection={kind:'object'|'source'|'evidence';id:string};
type ReaderMode='READ'|'SOURCES'|'RECORD';
const palette:Record<string,string>={PUBLICATION:'gold',REPORT:'teal',PAPER:'blue',METHOD:'violet',DATASET:'mint',RETURN:'red',OBSERVATION:'teal',SOFTWARE:'blue',INSTRUMENT:'gold',SOURCE:'blue',EVIDENCE:'mint'};
const uniq=(arr:readonly string[])=>[...new Set(arr.filter(Boolean))];
const date=(x:string)=>Number.isFinite(Date.parse(x))?new Intl.DateTimeFormat('en-US',{dateStyle:'medium'}).format(new Date(x)):'Not recorded';
const short=(s:string,n=44)=>s.length>n?s.slice(0,n-1)+'…':s;
const safeURL=(s:string)=>{try{const url=new URL(s);return url.protocol==='https:'||url.protocol==='http:'?url.href:null}catch{return null}};
const value=(s:string|null|undefined)=>s&&s.trim()?s:'Not recorded';
const passportTile=(key:string,label:string,tone:string,children:ReactNode,open=false)=><details key={key} className="repoPassportTile" data-tone={tone} open={open}><summary>{label}<span aria-hidden="true">⌄</span></summary><div className="repoTileContent">{children}</div></details>;

export function RepositoryConsole({objects,initialObject,discovery,publicReadings}:{objects:readonly RepositoryObject[];initialObject:string|null;discovery:RepositoryDiscovery;publicReadings:Record<string,PublicPassportReading>}){
  const initial=objects.find(x=>x.id===initialObject||x.slug===initialObject)||objects[0];
  const [selection,setSelection]=useState<Selection>({kind:'object',id:initial?.id||''});
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<Filter>('ALL');
  const [platform,setPlatform]=useState('ALL');
  const [order,setOrder]=useState<'new'|'old'|'name'>('new');
  const [view,setView]=useState<'cards'|'graph'>('cards');
  const [readerOpen,setReaderOpen]=useState(true);
  const [readerMode,setReaderMode]=useState<ReaderMode>('READ');
  const [zoom,setZoom]=useState(1);
  const horizontal=useRef<HTMLDivElement>(null);
  const readerRef=useRef<HTMLDivElement>(null);
  const selectedObject=objects.find(x=>x.id===selection.id)||null;
  const connected=selection.kind==='object'?selectedObject:
    objects.find(o=>(selection.kind==='source'?o.sourceRefs:o.evidenceRefs).includes(selection.id))||null;
  const active=selectedObject||connected;
  const reading=selection.kind==='object'&&active?(publicReadings[active.id]||publicReadings[active.slug]||publicReadings[active.objectKey]):null;
  const sources=useMemo(()=>uniq(objects.flatMap(o=>o.sourceRefs)),[objects]);
  const evidence=useMemo(()=>uniq(objects.flatMap(o=>o.evidenceRefs)),[objects]);
  const related=useMemo(()=>uniq(objects.flatMap(o=>o.relatedObjects)),[objects]);
  const versions=useMemo(()=>uniq(objects.map(o=>o.version)),[objects]);
  const matched=useMemo(()=>{
    const q=query.toLocaleLowerCase().trim();
    return objects.filter(o=>
      (filter==='ALL'||o.objectType===filter)&&
      (platform==='ALL'||(platform==='MEDIUM'?Boolean(o.editorial?.mediumUrl):platform==='SFI'?Boolean(o.canonicalUrl):false))&&
      (!q||[o.title,o.summary,o.id,o.objectKey,o.objectType,...o.sourceRefs,...o.evidenceRefs,...o.methods].join(' ').toLocaleLowerCase().includes(q))
    ).sort((a,b)=>order==='name'?a.title.localeCompare(b.title):order==='old'?Date.parse(a.createdAt)-Date.parse(b.createdAt):Date.parse(b.createdAt)-Date.parse(a.createdAt));
  },[objects,filter,platform,query,order]);
  const select=(kind:Selection['kind'],id:string)=>{
    setSelection({kind,id});setReaderOpen(true);setReaderMode('READ');
    const ref=kind==='object'?objects.find(o=>o.id===id):null;
    if(ref&&typeof window!=='undefined')window.history.replaceState({},'', '/repository?object='+encodeURIComponent(ref.slug));
  };
  const goto=(index:number)=>horizontal.current?.querySelectorAll<HTMLElement>('.repoFloating')[index]?.scrollIntoView({behavior:'smooth',block:'start',inline:'nearest'});
  const jumpReader=()=>{setReaderOpen(true);readerRef.current?.scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'})};
  const categories:[string,number|string][]=[['SOURCE RECORDS',sources.length],['EVIDENCE',evidence.length],['PUBLICATIONS',objects.filter(o=>o.objectType==='PUBLICATION').length],['CASE OBJECTS',related.length],['PROVENANCE',sources.length],['VERSIONS',versions.length],['HASHES','NOT MATERIALIZED'],['LINEAGE',related.length],['MANIFESTS',objects.length]];
  const safeDoc=selection.kind==='object'?active?.editorial?.renditions.find(r=>r.publicUrl&&safeURL(r.publicUrl) && (r.mediaType==='application/pdf'||r.filename.toLowerCase().endsWith('.pdf')))||null:null;
  const graphObjects=matched.slice(0,15);
  const graphSources=uniq(graphObjects.flatMap(o=>o.sourceRefs)).slice(0,10);
  const graphLayout=new Map<string,{x:number,y:number}>();
  graphObjects.forEach((o,i)=>graphLayout.set(o.id,{x:120+(i%5)*150+(Math.floor(i/5)%2)*27,y:80+Math.floor(i/5)*112}));
  graphSources.forEach((s,i)=>graphLayout.set('source:'+s,{x:100+(i%5)*170,y:405+Math.floor(i/5)*65}));
  const nodeEdges=graphObjects.flatMap(o=>o.sourceRefs.filter(s=>graphLayout.has('source:'+s)).map(s=>({a:o.id,b:'source:'+s})));
  const description=selection.kind==='object'?active?.summary:selection.kind==='source'?'A source cited in the public record. A citation is not independent evidence.':'An evidence reference recorded by this object. Its contents are not automatically public.';
  const objectTitle=selection.kind==='object'?active?.title||'No record selected':short(selection.id,68);
  const stateText=selection.kind==='object'?active?.epistemicState:'REFERENCE';
  const showRow=(label:string,text:string|null|undefined)=><div className="repoFieldRow" key={label}><span>{label}</span><strong>{value(text)}</strong></div>;
  const selectSource=(ref:string)=>select('source',ref);
  const onTemporalSelect=(id:string)=>{select('object',id);goto(2)};
  const temporal=projectRepositoryMihmTimeline(objects,Object.fromEntries(objects.flatMap(o=>{
    const read=publicReadings[o.id]??publicReadings[o.slug]??publicReadings[o.objectKey];
    return read?[[o.id,read]]:[];
  })));
  const selectedTemporal=selection.kind==='object'?temporal.find(t=>t.id===selection.id):null;
  return <main className="repositoryShell repoLiveV2">
    <div className="repoToolbar">
      <span className="repoToolbarIdentity">PUBLICATIONS <small>SFI public archive · Record passport</small></span>
      <a href={SFI_RESEARCH_HUB.home} rel="noreferrer" className="repoLabAccess" title="Open the public research and methods catalogue">Research &amp; Methods (Hub) ↗</a>
      <a href="/method-lab" className="repoLabAccess" title="Open the authenticated research workspace; access requires permission">Method Lab · Internal access</a>
      <label className="repoQuery"><span aria-hidden="true">⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search SFI publications and public records…" aria-label="Search records"/></label>
      <select aria-label="Filter by platform" value={platform} onChange={e=>setPlatform(e.target.value)}><option value="ALL">All platforms</option><option value="SFI">SFI</option><option value="MEDIUM">Medium</option></select>
      <select aria-label="Sort records" value={order} onChange={e=>setOrder(e.target.value as 'new'|'old'|'name')}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="name">Title A–Z</option></select>
      <button type="button" onClick={()=>setView(view==='cards'?'graph':'cards')} aria-pressed={view==='graph'}>{view==='cards'?'View connections':'View records'}</button>
    </div>
    <div className="repoFieldScroll" ref={horizontal} aria-label="Explore the repository" tabIndex={0}>
      <div className="repoFieldTrack">
        <aside className="repoIdentity repoFloating">
          <span>Explore</span><p>Choose a type of record. Each passport uses only the authorized information available.</p>
          <div className="repoCategoryList">{categories.map(([k,count])=><div key={k}><i/><span>{k}</span><b>{count}</b></div>)}</div>
          <div className="repoNarrowFilters">{(['ALL','PUBLICATION','OBSERVATION','REPORT','PAPER','METHOD','DATASET','RETURN','INSTRUMENT','SOFTWARE'] as Filter[]).map(t=><button key={t} data-active={filter===t} onClick={()=>setFilter(t)}>{t==='ALL'?'All':t}</button>)}</div>
          <p className="repoScopeNote">Counts cover admitted public records, not the private SFI inventory.</p>
          <button className="repoPhaseButton" onClick={()=>goto(1)}>Browse the archive →</button>
        </aside>
        <section className="repoArchiveRail repoFloating" data-view={view} aria-label="Browse admitted records">
          <div className="repoHero"><small>Institutional archive</small><p>Choose a record.<br/>Trace its source.</p><span>{matched.length} public records</span></div>
          <div className="repoCategoryDoors">{(['PUBLICATION','METHOD','REPORT','DATASET'] as Filter[]).map(t=><button key={t} data-active={filter===t} onClick={()=>setFilter(t)}><strong>{t}</strong><small>{objects.filter(o=>o.objectType===t).length} records</small></button>)}</div>
          <div className="repoArchiveHead"><span>PUBLICATIONS / OBJECTS · {matched.length}</span><div><button data-active={view==='cards'} onClick={()=>setView('cards')}>Records</button><button data-active={view==='graph'} onClick={()=>setView('graph')}>Connections</button></div></div>
          {view==='cards'?<div className="repoObjectCards">{matched.map(o=><a key={o.id} href={o.canonicalUrl} className="repoObjectCard" data-tone={palette[o.objectType]||'gold'} data-active={o.id===selection.id} onClick={event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();select('object',o.id)}}>
            <span className="repoObjectVisual">{o.editorial?.coverImage?<img src={o.editorial.coverImage} alt=""/>:<i aria-hidden="true">◇</i>}</span>
            <small>{o.objectType} · {o.epistemicState}</small><strong>{o.title}</strong><span>{short(o.summary,110)}</span><em>{date(o.createdAt)}{o.id==='SFI-RC-2026-METHOD-001'?'':` · v${o.version}`}</em>
          </a>)}{!matched.length?<p className="repoNothing">No admitted public records match this filter. Missing records are not inferred.</p>:null}</div>:
            <div className="repoGraphWrap"><svg viewBox="0 0 900 560" role="img" aria-label="Recorded connections between public records and their sources">
              {nodeEdges.map((edge,i)=>{const a=graphLayout.get(edge.a)!,b=graphLayout.get(edge.b)!;return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#c9aa74" strokeOpacity=".34" strokeWidth="1"/>})}
              {graphObjects.map(o=>{const p=graphLayout.get(o.id)!;return <g key={o.id} onClick={()=>select('object',o.id)} role="button" tabIndex={0} aria-label={'Open '+o.title} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')select('object',o.id)}} style={{cursor:'pointer'}}><circle cx={p.x} cy={p.y} r={o.id===selection.id?20:14} fill="#0c1317" stroke="#d3af68" strokeWidth="2"/><text x={p.x} y={p.y+32} fontSize="9" textAnchor="middle" fill="#f0ddba">{short(o.title,20)}</text></g>})}
              {graphSources.map(s=>{const p=graphLayout.get('source:'+s)!;return <g key={s} role="button" tabIndex={0} onClick={()=>selectSource(s)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')selectSource(s)}} style={{cursor:'pointer'}}><rect x={p.x-9} y={p.y-9} width="18" height="18" fill="#0e171d" stroke="#74b4c9" transform={`rotate(45 ${p.x} ${p.y})`}/><text x={p.x} y={p.y+29} textAnchor="middle" fontSize="8" fill="#acc0c8">{short(s.replace('https://',''),24)}</text></g>})}
            </svg><span>Only recorded references are drawn. A source connection does not establish corroboration.</span></div>}
                    <div className="repoArchiveActions"><button className="repoPhaseButton" onClick={()=>goto(2)}>Open passport →</button><button className="repoPhaseButton" onClick={()=>goto(3)}>View sources and evidence →</button></div>
        </section>
        <section className="repoObjectInspector repoFloating" aria-live="polite">
          <div className="repoObjectState"><span>PASSPORT / {selection.kind.toUpperCase()}</span><b>{stateText}</b></div>
          <h1 className="repoPassportTitle">{objectTitle}</h1><p>{description}</p>
          <div className="repoPassportTiles">
            {passportTile('id','Technical identity, status and authority','gold',<>{showRow('ID',selection.id)}{showRow('Type',selection.kind==='object'?active?.objectType:selection.kind.toUpperCase())}{showRow('Evidence status',stateText)}{showRow('Publication',selection.kind==='object'?active?.publicationState:null)}{showRow('Language',selection.kind==='object'?active?.language:null)}{showRow('License',selection.kind==='object'?active?.license:null)}{showRow('Record date',selection.kind==='object'&&active?date(active.createdAt):null)}{active?.id==='SFI-RC-2026-METHOD-001'?null:showRow('Version',selection.kind==='object'?active?.version:null)}</>)}
            {passportTile('prov','Provenance and sources','blue',<><p>Cited links identify the source. They do not establish independence or prove the event occurred.</p>{(selection.kind==='source'?[selection.id]:active?.sourceRefs||[]).map(s=><button className="repoPassportLink" key={s} onClick={()=>selectSource(s)}>{short(s,55)} <span>↗</span></button>)}{!(active?.sourceRefs.length)&&selection.kind!=='source'?<p>NOT OBSERVED · No explicit sources</p>:null}</>)}
            {selection.kind==='object'?passportTile('clocks','MIHM-T · Seven source-dated clocks','teal',<>
              <p>The editorial record date does not replace event, observation, knowledge, authority, execution or outcome dates.</p>
              {TIMELINE_CLOCKS.map(clock=>{
                const reading=selectedTemporal?.profile.readings.find(r=>r.clock===clock.id);
                return <div className="repoFieldRow" key={clock.id}>
                  <span title={clock.description}>{clock.id}</span>
                  <strong>{reading?.at??'UNKNOWN'} {reading?.sourceRef?' · '+reading.sourceRef:''}</strong>
                </div>;
              })}
              <p>{selectedTemporal?.profile.sourceCompleteness??'NO_CLOCK_EVIDENCE'} · NO_INFERRED_TIMESTAMPS · NO VALIDATED MIHM-T</p>
            </>):null}
            {passportTile('t0','Before and after · Temporal comparison','teal',<>{reading&&(reading.t0||reading.t1)?<>{showRow('T0',reading.t0)}{showRow('T1',reading.t1)}</>:<p>NOT OBSERVED IN PUBLIC PROJECTION · No public before-and-after comparison is recorded. The publication date is not the date knowledge was recorded.</p>}</>)}
            {reading?.sixQuestions.length?passportTile('six','Six questions for evaluation','gold',<>{reading.sixQuestions.map((q,i)=><div key={i} className="repoQA"><b>{i+1}. {q.question}</b><p>{value(q.answer)}</p></div>)}</>):null}
            {reading?.hypothesis||reading?.rivalHypotheses.length?passportTile('h','Hypothesis and alternatives','red',<>{showRow('Hypothesis',reading.hypothesis)}{reading.rivalHypotheses.map((h,i)=><p key={i}>Rival {i+1}: {h}</p>)}</>):null}
            {reading?.expectedReturn||reading?.observedReturn?passportTile('returns','Expected and observed outcomes','mint',<>{showRow('Expected',reading.expectedReturn)}{showRow('Observed',reading.observedReturn)}</>):null}
            {passportTile('lin','Lineage and connections','mint',<><p>{active?.relatedObjects.length||0} explicitly related records</p>{(active?.relatedObjects||[]).map(id=><button className="repoPassportLink" key={id} onClick={()=>select('object',id)}>{id}</button>)}{!(active?.relatedObjects.length)?<p>NOT OBSERVED · No connection is recorded.</p>:null}{showRow('Evidence references',String(active?.evidenceRefs.length||0))}</>)}
            {passportTile('versions','VERSIONS · HASHES · MANIFEST','blue',<>{active?.id==='SFI-RC-2026-METHOD-001'?null:showRow('Version',selection.kind==='object'?active?.version:null)}{showRow('Referencing record',active?.id)}{showRow('OBJECT KEY',selection.kind==='object'?active?.objectKey:null)}{showRow('HASHES','NOT MATERIALIZED')}{showRow('Integrity','Object identity ≠ content hash.')}{showRow('SOURCES',String(active?.sourceRefs.length||0))}{showRow('MISSING',String(active?.missing.length||0))}{active?.missing.map(m=><p key={m.field}>{m.field}: {m.reason}</p>)}</>)}
            {passportTile('discovery','Discovery Mesh · Exposure','gold',<><p>{discovery.ownedMachineSurfaceCount} OWNED SURFACES</p>{discovery.channels.map(c=><div key={c.id} className="repoFieldRow"><span>{c.id}</span><strong>{c.state}</strong></div>)}<p>PUBLICATION = EXPOSURE · EXPOSURE ≠ DISCOVERY ≠ RECOGNITION ≠ INTERACTION ≠ RELATION ≠ PROPAGATION ≠ PULL ≠ RETURN</p></>)}
          </div>
          <button type="button" className="repoPrimaryAction" onClick={jumpReader}>Read publication →</button>
        </section>
        <aside className="repoSourceDrawer repoFloating" aria-label="Sources and evidence">
          <div className="repoSourceDrawerHead"><small>Sources and evidence</small><h2>Recorded provenance</h2><p>Choose a reference to inspect its passport. Source references do not cover the entire publications graph.</p></div>
          <div className="repoArchiveLower"><div className="repoRailColumn repoSources"><header><span>SOURCE RECORDS</span><b>{sources.length}</b></header><div className="repoRailScroll">{sources.slice(0,12).map(s=><button key={s} onClick={()=>selectSource(s)}><span>{short(s)}</span><small>Recorded reference</small></button>)}</div></div><div className="repoRailColumn repoEvidence"><header><span>EVIDENCE</span><b>{evidence.length}</b></header><div className="repoRailScroll">{evidence.slice(0,12).map(e=><button key={e} onClick={()=>select('evidence',e)}><span>{short(e)}</span><small>Reference · Contents not public</small></button>)}</div></div></div>
        </aside>
        <section className="repoProvenance repoFloating" ref={readerRef}>
          <div className="repoReader" aria-label="Document and record viewer">
            <div className="repoViewerHeading"><span>VIEWER / {selection.kind.toUpperCase()}</span><button onClick={()=>setReaderOpen(!readerOpen)} aria-expanded={readerOpen}>{readerOpen?'Collapse −':'Expand +'}</button></div>
            {readerOpen?<><div className="repoReaderTabs" role="tablist" aria-label="Document reading">{(['READ','SOURCES','RECORD'] as ReaderMode[]).map(mode=><button key={mode} onClick={()=>setReaderMode(mode)} data-active={readerMode===mode}>{mode}</button>)}</div>
            <div className="repoViewerBody">
              {readerMode==='READ'?selection.kind==='object'&&active?.editorial?.sections.length?<><span className="repoDocType">{active.editorial.collection} · {active.id}</span><h2>{active.title}</h2><p>{active.editorial.deck||active.summary}</p>{active.editorial.coverImage?<img className="repoDocCover" src={active.editorial.coverImage} alt={active.title}/>:null}{active.editorial.sections.map(sec=><details key={sec.id} className="repoDocumentTile" open><summary>{sec.title}</summary><div>{sec.paragraphs.map((p,i)=><p key={i}>{p}</p>)}{sec.items?.map((item,i)=><p key={i}>{item}</p>)}</div></details>)}{active.editorial.visuals.map(v=><figure key={v.id}><img src={v.src} alt={v.alt}/><figcaption>{v.caption}</figcaption></figure>)}</>:
                safeDoc?.publicUrl?<><h2>{safeDoc.filename}</h2><iframe src={safeDoc.publicUrl} title="Published document" sandbox="allow-scripts allow-same-origin allow-downloads" referrerPolicy="no-referrer" loading="lazy" className="repoDocumentFrame"/><p>If the source cannot be embedded, open the authorized public source.</p></>:
                <><h2>{objectTitle}</h2><p>{description}</p><p>NOT MATERIALIZED · No public reading content is attached to this selection.</p></>:
                readerMode==='SOURCES'?<><h2>Sources and supporting material</h2>{(active?.sourceRefs||[]).map(s=><div key={s} className="repoSourceItem"><button onClick={()=>selectSource(s)}>{short(s,70)}</button>{safeURL(s)?<a href={safeURL(s)!} target="_blank" rel="noopener noreferrer">Open original source ↗</a>:null}</div>)}{!active?.sourceRefs.length?<p>NOT OBSERVED · No public sources.</p>:null}{active?.editorial?.renditions.map(r=><div key={r.filename} className="repoSourceItem"><b>{r.filename}</b><span>{r.state}</span><code>SHA-256 {r.sha256 || 'NOT MATERIALIZED'}</code>{r.publicUrl&&safeURL(r.publicUrl)?<a href={r.publicUrl} rel="noopener noreferrer" target="_blank">Open file ↗</a>:null}</div>)}</>:
                <><h2>Document record</h2>{showRow('Record',active?.id)}{active?.id==='SFI-RC-2026-METHOD-001'?null:showRow('Version',active?.version)}{showRow('Authors',active?.authors.join(', '))}{showRow('Methods',active?.methods.join(', '))}{showRow('Status',active?.epistemicState)}{showRow('CANONICAL URL',active?.canonicalUrl)}{reading?showRow('Recorded publication',date(reading.publishedAt)):null}{(active?.limitations||[]).map((s,i)=><p key={i}>{s}</p>)}</>}
            </div></>:null}
          </div>
          <div className="repoDiscovery"><h3>DISCOVERY MESH</h3><p>Machine-readable resources make SFI discoverable; indexing, retrieval and recognition are tracked separately.</p><div className="repoMachineLinks">{discovery.machineLinks.map(l=><a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>)}</div></div>
        </section>
      </div>
    </div>
    <RepositoryMihmTimeline
      objects={objects}
      publicReadings={publicReadings}
      selectedId={selection.kind==='object'?selection.id:null}
      onSelect={onTemporalSelect}
      onBackward={()=>goto(0)}
      onForward={()=>goto(1)}
    />
  </main>;
}
