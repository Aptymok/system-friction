'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import './MethodLabResearchReview.css';

export type PublicRepositoryLink = {
  id: string;
  slug: string;
  title: string;
};

export type ResearchEvidenceInventoryItem = {
  id: string;
  label: string;
  kind: string;
  source: string;
  observedAt: string | null;
};

export type MethodLabFindingView = {
  id: string;
  title: string;
  state: string;
  summary: string;
  evidenceRefs: string[];
};

export type MethodLabResearchObjectView = {
  objectId: string;
  objectClass: string;
  title: string;
  publicTitle: string;
  objective: string;
  method: string;
  state: string;
  epistemicState: string;
  returnState: string;
  publicationState: string;
  summary: string;
  publicSummary: string;
  confidence: number | null;
  evidenceRefs: string[];
  findings: MethodLabFindingView[];
  publicFindings: MethodLabFindingView[];
  metrics: Record<string, string | number | boolean | null>;
  publicMetrics: Record<string, string | number | boolean | null>;
  limitations: string[];
  publicLimitations: string[];
  lineage: string[];
  version: string;
  source: string;
  updatedAt: string | null;
};

export type MethodLabResearchStateView = {
  generatedAt: string;
  sourceOfTruth: string;
  publicationRule: string;
  transportRule: string;
  objects: MethodLabResearchObjectView[];
  warnings: string[];
  publicDeliveries?: readonly {objectId:string;version:string;packageHash:string;receiptHash:string;commit:string;objectUrl:string;checkedAt:string;state:string}[];
};

type JsonRecord = Record<string, unknown>;

async function postJson(url: string, body: JsonRecord) {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({})) as JsonRecord;
  if (!response.ok || payload.ok === false) throw new Error(String(payload.details ?? payload.error ?? `HTTP_${response.status}`));
  return payload;
}

const FLOW = ['OBJECT', 'OBSERVE', 'MODEL', 'FRICTION', 'GOVERNANCE', 'INTERVENTION', 'RETURN', 'PUBLIC TRACE'];

/** Viewer-only resolution: the presence of a reference does not prove its target exists. */
function referencedResearchId(ref: string, objects: MethodLabResearchObjectView[]): string | null {
  const candidate = ref.startsWith('research:') ? ref.slice('research:'.length) : ref.startsWith('object:') ? ref.slice('object:'.length) : ref;
  return objects.some(object => object.objectId === candidate) ? candidate : null;
}

function ReferenceList({ label, refs, objects, evidenceInventory, onSelect }: {
  label: string;
  refs: readonly string[];
  objects: MethodLabResearchObjectView[];
  evidenceInventory: readonly ResearchEvidenceInventoryItem[];
  onSelect: (id: string) => void;
}) {
  return <section className="mlr-reference-section">
    <h4>{label} <small>{refs.length} recorded</small></h4>
    {refs.length === 0 ? <p>No references are recorded in this field.</p> : (
      <ul className="mlr-reference-list">
        {[...new Set(refs)].map(ref => {
          const target = referencedResearchId(ref, objects);
          const evidenceKey = ref.startsWith('evidence:') ? ref.slice('evidence:'.length) : ref;
          const inventoryItem = evidenceInventory.find(item => item.id === evidenceKey);
          return <li key={ref}>
            {target ? (
              <button type="button" onClick={() => onSelect(target)} title="Open the linked record in Method Lab">{ref} · open record</button>
            ) : <code>{ref}</code>}
            <small>{target ? 'Indexed record · External evidence not verified' : inventoryItem ? 'Evidence located in the partial inventory · Contents not verified' : 'Recorded reference · Not located in the partial inventory'}</small>
            {inventoryItem ? <small>{inventoryItem.label} · {inventoryItem.kind} · {inventoryItem.source} · {inventoryItem.observedAt ?? 'date unknown'}</small> : null}
          </li>;
        })}
      </ul>
    )}
  </section>;
}

function metricPreview(object: MethodLabResearchObjectView) {
  return Object.entries(object.metrics).slice(0, 4);
}


export function MethodLabResearchReview({ research, evidenceInventory = [], publicRepositoryObjects = [] }: { research: MethodLabResearchStateView; evidenceInventory?: readonly ResearchEvidenceInventoryItem[]; publicRepositoryObjects?: readonly PublicRepositoryLink[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<JsonRecord | null>(null);
  const [approval,setApproval]=useState({proposalId:'',expectedVersion:'',expectedPackageHash:'',confirm:false});
  const [selectedId, setSelectedId] = useState(research.objects.find((item) => item.objectClass === 'RESEARCH')?.objectId ?? research.objects[0]?.objectId ?? '');
  const [searchTerm, setSearchTerm] = useState('');
  const [publicationFilter, setPublicationFilter] = useState<'ALL'|'PUBLIC'|'DEVELOPMENT'>('ALL');
  const [draft, setDraft] = useState({ objectId: '', objectClass: 'AUDIT', title: '', method: 'SFI_AUDIT', summary: '' });

  const selected = useMemo(() => research.objects.find((item) => item.objectId === selectedId) ?? research.objects[0] ?? null, [research.objects, selectedId]);
  async function execute(label: string, action: () => Promise<JsonRecord>) {
    setBusy(label); setMessage(''); setResult(null);
    try { const payload = await action(); setResult(payload); setMessage(`${label}: OK`);
      if(payload.operation==='promote'){
        const proposal=payload.proposal as JsonRecord|undefined,object=payload.researchObject as JsonRecord|undefined;
        setApproval({proposalId:String(proposal?.id??''),expectedVersion:String(object?.version??''),expectedPackageHash:String(payload.packageHash??''),confirm:false});
      }
      router.refresh(); }
    catch (error) { setMessage(`${label}: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setBusy(null); }
  }

  const visibleObjects = research.objects.filter((object) => {
    const query = searchTerm.trim().toLowerCase();
    const published = ['HUB_PUBLISHED','RELEASE_CANDIDATE','RELEASED'].includes(object.publicationState);
    return (publicationFilter === 'ALL' || (publicationFilter === 'PUBLIC' ? published : !published))
      && (!query || [object.title, object.objectId, object.method, object.objectClass, object.state].join(' ').toLowerCase().includes(query));
  });
  const publicRepositoryLink = selected
    ? publicRepositoryObjects.find(record =>
        record.id === selected.objectId
        || selected.lineage.includes(record.id)
        || selected.lineage.includes(`object:${record.id}`)
        || selected.lineage.includes(`publication:${record.id}`)
      ) ?? null
    : null;
  const referenceCoverage = selected ? (() => {
    const references = [...new Set([...selected.evidenceRefs,...selected.findings.flatMap(finding=>finding.evidenceRefs)])];
    const resolved = references.filter(ref=>evidenceInventory.some(item=>item.id===(ref.startsWith('evidence:')?ref.slice(9):ref))).length;
    const linksWithEvidence = selected.findings.filter(finding=>finding.evidenceRefs.length>0).length;
    return {references:references.length,resolved,unresolved:references.length-resolved,findings:selected.findings.length,linksWithEvidence};
  })() : null;
  const audits = research.objects.filter((item) => item.objectClass === 'AUDIT').length;
  const ready = research.objects.filter((item) => item.publicationState === 'PUBLIC_DERIVATIVE_READY').length;
  const promotion = research.objects.filter((item) => item.publicationState === 'PROMOTION_REQUESTED').length;

  return (
    <section className="mlr-shell">
      <div className="mlr-head">
        <div>
          <span>Research archive</span>
          <h2>Research and available evidence</h2>
        </div>
        <p>{research.publicationRule}</p>
      </div>

      <div className="mlr-dashboard">
        <div className="mlr-stat"><span>OBJECTS</span><strong>{research.objects.length}</strong><small>{research.sourceOfTruth}</small></div>
        <div className="mlr-stat"><span>AUDITS</span><strong>{audits}</strong><small>bounded external objects</small></div>
        <div className="mlr-stat"><span>PUBLIC READY</span><strong>{ready}</strong><small>not yet promoted</small></div>
        <div className="mlr-stat"><span>PROMOTION</span><strong>{promotion}</strong><small>ROOT decision required</small></div>
      </div>

      <div className="mlr-library-controls" style={{display:'flex',flexWrap:'wrap',gap:10,alignItems:'center',margin:'14px 0'}}>
        <label htmlFor="mlr-search" style={{fontSize:12,color:'#b0cadf'}}>Search research</label>
        <input id="mlr-search" value={searchTerm} onChange={event=>setSearchTerm(event.target.value)} placeholder="Title, method, reference…" style={{flex:'1 1 260px',padding:10,background:'#071019',color:'#e7f2f9',border:'1px solid #35566c'}} />
        <select aria-label="Filter by publication status" value={publicationFilter} onChange={event=>setPublicationFilter(event.target.value as typeof publicationFilter)} style={{padding:10,background:'#071019',color:'#e7f2f9',border:'1px solid #35566c'}}>
          <option value="ALL">All</option><option value="PUBLIC">Published</option><option value="DEVELOPMENT">In development or review</option>
        </select>
        <small style={{color:'#86a5ba'}}>{visibleObjects.length} visible studies</small>
      </div>
      <div className="mlr-object-grid">
        {visibleObjects.map((object) => (
          <button key={object.objectId} data-selected={object.objectId === selected?.objectId} onClick={() => setSelectedId(object.objectId)}>
            <span>{object.objectClass}</span><b>{object.objectId}</b><p>{object.title}</p><small>{object.state} · {object.publicationState}</small>
          </button>
        ))}
      </div>

      {selected ? (
        <div className="mlr-process">
          <header>
            <div><span>{selected.objectClass} · {selected.objectId}</span><h3>{selected.title}</h3></div>
            <div className="mlr-badges"><b>{selected.epistemicState}</b><b>{selected.publicationState}</b><b>RETURN {selected.returnState}</b></div>
          </header>
          <nav className="mlr-repository-connection" aria-label="Connection to the institutional repository">
            <a href="/repository">Open the public repository</a>
            {publicRepositoryLink ? (
              <a href={`/repository?object=${encodeURIComponent(publicRepositoryLink.slug)}`}>View related public record: {publicRepositoryLink.title}</a>
            ) : <span>No explicit public record is linked to this study. Its internal status remains unchanged.</span>}
          </nav>
          {referenceCoverage ? <section className="mlr-coverage" aria-label="Evidence coverage">
            <div><span>Recorded findings</span><strong>{referenceCoverage.findings}</strong><small>{referenceCoverage.linksWithEvidence} with declared references</small></div>
            <div><span>Unique references</span><strong>{referenceCoverage.references}</strong><small>Cited by this study or its findings</small></div>
            <div><span>Located in inventory</span><strong>{referenceCoverage.resolved}</strong><small>Identity recognized; content not verified here</small></div>
            <div><span>Not located in this read</span><strong>{referenceCoverage.unresolved}</strong><small>Requires documentary resolution; does not establish absence</small></div>
          </section>:null}
          <p style={{fontSize:11,color:'#94adbc',margin:'14px 0 0'}}>This is a reference sequence. A status name does not establish that a stage was executed or verified.</p>
          <div className="mlr-flow">
            {FLOW.map((stage, index) => <div key={stage} data-active={false}><i>{String(index + 1).padStart(2, '0')}</i><span>{stage}</span></div>)}
          </div>
          <div className="mlr-review-grid">
            <article>
              <span>OBJECT / METHOD</span>
              <p>{selected.objective || selected.summary}</p>
              <dl><div><dt>METHOD</dt><dd>{selected.method}</dd></div><div><dt>STATE</dt><dd>{selected.state}</dd></div><div><dt>VERSION</dt><dd>{selected.version}</dd></div><div><dt>SOURCE</dt><dd>{selected.source}</dd></div></dl>
            </article>
            <article>
              <span>FINDINGS</span>
              <div className="mlr-findings">{selected.findings.length ? selected.findings.map((finding) => <div key={finding.id}><b>{finding.id}</b><em>{finding.state}</em><p>{finding.title}</p></div>) : <p>No findings registered.</p>}</div>
            </article>
            <article>
              <span>METRICS</span>
              <dl>{metricPreview(selected).map(([key, value]) => <div key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{String(value)}</dd></div>)}</dl>
              <small>{selected.evidenceRefs.length} evidence refs · {selected.lineage.length} lineage nodes</small>
            </article>
            <article>
              <span>REVIEW / REPORTING</span>
              <p>{selected.publicSummary || selected.summary}</p>
              <div className="mlr-actions">
                <button disabled={Boolean(busy)} onClick={() => execute(`REPORT ${selected.objectId}`, () => postJson('/api/root/method-lab/research', { operation: 'report', objectId: selected.objectId }))}>GENERATE REVIEW PACKAGE</button>
                <button className="mlr-promote" disabled={Boolean(busy) || !['PUBLIC_DERIVATIVE_READY', 'PROMOTION_REQUESTED'].includes(selected.publicationState)} onClick={() => execute(`PROMOTE ${selected.objectId}`, () => postJson('/api/root/method-lab/research', { operation: 'promote', objectId: selected.objectId }))}>REQUEST HUB PROMOTION</button>
              </div>
              {research.publicDeliveries?.filter(delivery=>delivery.objectId===selected.objectId).map(delivery=><p key={delivery.receiptHash}>Observed Hub delivery · version {delivery.version} · {delivery.checkedAt} · <a href={delivery.objectUrl} target="_blank" rel="noopener noreferrer">Read public research</a><br/><small>Exact GitHub main and live Hub readback; separate from scientific RETURN and the captured research state.</small></p>)}
              <small>No GitHub or Zenodo mutation occurs from this screen. ROOT decides the proposal, explicitly authorizes its exact publication hash, and a separate authenticated executor transports and verifies the package.</small>
              <details>
                <summary>Authorize this exact public release · ROOT only</summary>
                <p>Requires a recorded ROOT decision first. Disclosure is limited to this version and digest. No empirical validation, canon promotion, DOI or delivery is implied.</p>
                <label>Promotion proposal ID<input value={approval.proposalId} onChange={e=>setApproval({...approval,proposalId:e.target.value,confirm:false})}/></label>
                <label>Exact version<input value={approval.expectedVersion} onChange={e=>setApproval({...approval,expectedVersion:e.target.value,confirm:false})}/></label>
                <label>Exact package SHA-256<input value={approval.expectedPackageHash} onChange={e=>setApproval({...approval,expectedPackageHash:e.target.value,confirm:false})}/></label>
                <label><input type="checkbox" checked={approval.confirm} onChange={e=>setApproval({...approval,confirm:e.target.checked})}/> I explicitly authorize disclosure of this exact public derivative to the independent Research Hub.</label>
                <div className="mlr-actions"><button disabled={Boolean(busy)||!approval.confirm||!approval.proposalId||!approval.expectedVersion||!/^[a-f0-9]{64}$/.test(approval.expectedPackageHash)} onClick={()=>execute('AUTHORIZE EXACT PUBLIC RELEASE',()=>postJson('/api/root/method-lab/research',{operation:'authorize_hub_publication',...approval}))}>AUTHORIZE EXACT RELEASE</button></div>
              </details>
            </article>
          </div>
          <details className="mlr-trace-panel">
            <summary>Technical trace · Evidence and connections</summary>
            <p>Read-only institutional record. A reference does not establish that its source exists, is accessible or supports a claim. This panel does not run experiments or publish information.</p>
            <div className="mlr-trace-meta">
              <span>IDENTITY: {selected.objectId}</span>
              <span>VERSION: {selected.version}</span>
              <span>EVIDENCE STATUS: {selected.epistemicState}</span>
              <span>RETURN: {selected.returnState}</span>
              <span>LAST RECORD: {selected.updatedAt ?? 'NOT RECORDED'}</span>
            </div>
            <div className="mlr-trace-columns">
              <ReferenceList label="Evidence cited by the study" refs={selected.evidenceRefs} objects={research.objects} evidenceInventory={evidenceInventory} onSelect={setSelectedId} />
              <ReferenceList label="Lineage and declared connections" refs={selected.lineage} objects={research.objects} evidenceInventory={evidenceInventory} onSelect={setSelectedId} />
            </div>
            <h4>Findings and supporting evidence</h4>
            {selected.findings.length === 0 ? <p>This record contains no individual findings. Their absence elsewhere is not inferred.</p> : (
              <div className="mlr-finding-traces">{selected.findings.map(finding => (
                <article key={finding.id}>
                  <div><strong>{finding.id} · {finding.title}</strong><span>{finding.state}</span></div>
                  <p>{finding.summary || 'No description recorded.'}</p>
                  <ReferenceList label="Sources linked to this finding" refs={finding.evidenceRefs} objects={research.objects} evidenceInventory={evidenceInventory} onSelect={setSelectedId} />
                </article>
              ))}</div>
            )}
            <div className="mlr-trace-boundary">
              <strong>Reality Passport · Documentary coverage</strong>
              <p>T0′, observation, inference, authority, intervention, RETURN, contrast, integration and T1′ require their own dated records and evidence. This index shows available status without filling missing stages.</p>
              <p>DOI not verified in this record. Full text and appendices are not automatically linked. File integrity has not been validated here.</p>
            </div>
          </details>
        </div>
      ) : null}

      <details className="mlr-new-research" style={{marginTop:18}}>
        <summary style={{cursor:'pointer',padding:'14px 16px',border:'1px solid rgba(105,158,202,.25)',color:'#c5ddec'}}>Advanced administration · Register or update research</summary>
      <div className="mlr-agent-grid">
        <form onSubmit={(event) => {
          event.preventDefault();
          if (!draft.objectId.trim() || !draft.title.trim()) return;
          void execute(`REGISTER ${draft.objectId}`, () => postJson('/api/root/method-lab/research', {
            operation: 'upsert',
            object: {
              ...draft,
              publicTitle: draft.title,
              objective: draft.summary,
              state: 'CAPTURED',
              epistemicState: 'DERIVED',
              returnState: 'PENDING',
              publicationState: 'PRIVATE',
              publicSummary: draft.summary,
              confidence: null,
              evidenceRefs: [], findings: [], publicFindings: [], metrics: {}, publicMetrics: {}, limitations: [], publicLimitations: [], lineage: ['METHOD_LAB'], version: '0.1.0', source: 'METHOD_LAB', updatedAt: null,
            },
          }));
        }}>
          <span>REGISTER OBJECT</span>
          <input placeholder="SFI-AUDIT-0002" value={draft.objectId} onChange={(event) => setDraft({ ...draft, objectId: event.target.value.toUpperCase() })} />
          <select value={draft.objectClass} onChange={(event) => setDraft({ ...draft, objectClass: event.target.value })}><option>AUDIT</option><option>RESEARCH</option><option>CASE</option><option>SPECIFICATION</option><option>DERIVATIVE</option></select>
          <input placeholder="Title" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          <input placeholder="Method / protocol" value={draft.method} onChange={(event) => setDraft({ ...draft, method: event.target.value })} />
          <textarea placeholder="Bounded object / objective" value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} />
          <button disabled={Boolean(busy) || !draft.objectId.trim() || !draft.title.trim()}>PERSIST IN METHOD LAB</button>
        </form>

        <div className="mlr-agent-contract">
          <span>EXTERNAL AGENT CONTRACT</span>
          <h3>ChatGPT · Gemini · Claude</h3>
          <p>{research.transportRule}</p>
          <code>POST /api/external/v1/lab</code>
          <pre>{`{
  "operation": "persist",
  "commandId": "research:SFI-AUDIT-0002:v0.1.0",
  "title": "Research object snapshot",
  "content": "Bounded update",
  "metadata": {
    "kind": "METHOD_LAB_RESEARCH_OBJECT",
    "researchObject": { "objectId": "SFI-AUDIT-0002", "...": "..." }
  }
}`}</pre>
          <p>Use <code>{`{"operation":"report","objectId":"<AUTHORIZED_OBJECT_ID>"}`}</code> to retrieve the current review and publication package.</p>
        </div>
      </div>

      </details>

      {research.warnings.length ? <div className="mlr-warnings">{research.warnings.map((warning) => <p key={warning}>{warning}</p>)}</div> : null}
      {message ? <div className="mlr-toast" data-error={!message.endsWith(': OK')}>{message}</div> : null}
      {result ? <details className="mlr-result"><summary>REVIEW OUTPUT</summary><pre>{JSON.stringify(result, null, 2)}</pre></details> : null}
    </section>
  );
}
