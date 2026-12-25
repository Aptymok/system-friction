'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import './MethodLabNativeHub.css';
import { MethodLabPanorama } from './MethodLabPanorama';

type Protocol = {
  id: string;
  name: string;
  purpose: string;
  status: string;
  epistemicClass: string;
  runCount: number;
  lastRunAt: string | null;
  lastValidationLevel: string | null;
  missingDependencies: string[];
  warnings: string[];
};

type DecisionTransfer = {
  status: string;
  totalEvaluations: number;
  passCount: number;
  failCount: number;
  blockedCount: number;
  validationRule: string;
  authorityRule: string;
};

type HistoricalSignalCalibration = ReturnType<typeof import('../mihmFoundationDiagnostic').evaluateMihmHistoricalSignalCalibration>;

type LabState = {
  generatedAt: string;
  contractVersion: string;
  status: string;
  sharedPersistence: string;
  epistemicRule: string;
  promotionRule: string;
  protocols: Protocol[];
  decisionTransfer: DecisionTransfer;
  historicalSignalCalibration?: HistoricalSignalCalibration;
  warnings: string[];
  modelAccess?: {status:string; endpoint:string; operationId:string; scope:string; authentication:string; boundary:string};
};

type Session = {
  id: string;
  sessionKey: string;
  title: string;
  objective: string;
  condition: string;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  eventCount: number;
  analysisCount: number;
};

type EvidenceOption = {
  id: string;
  label: string;
  kind: string;
  source: 'root_evidence_entries' | 'sfi_evidence_ledger';
  caseId: string | null;
  observedAt: string | null;
  claimBoundary: string | null;
};

type Props = {
  initialState: LabState;
  initialSessions: Session[];
  evidenceOptions: EvidenceOption[];
  evidenceWarnings: string[];
  economicGeographies:readonly string[];
};

type JsonRecord = Record<string, unknown>;

async function postJson(url: string, body: JsonRecord) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({})) as JsonRecord;
  if (!response.ok || payload.ok === false) {
    const detail = String(payload.details ?? payload.error ?? `HTTP_${response.status}`);
    throw new Error(detail);
  }
  return payload;
}

function formatTime(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

function chooseProtocol(objective:string): 'economic_simulation' | 'sociotechnical_simulation' {
  return /(econom|market|mercado|capital|price|precio|cost|inflaci|labor|empleo|contrat|vacante|salario|trade|comercio|finan|budget|presupuesto|recurso|fiscal|monetar)/i.test(objective)
    ? 'economic_simulation' : 'sociotechnical_simulation';
}
function suggestedEvidence(options:EvidenceOption[],objective:string):string[] {
  const tokens=objective.toLowerCase().split(/[^a-záéíóúñ0-9]+/i).filter(word=>word.length>2);
  const ranked=options.map((item,index)=>({item,index,score:tokens.reduce((score,word)=>score+([item.label,item.kind,item.caseId??'',item.source].join(' ').toLowerCase().includes(word)?4:0),0)})).sort((a,b)=>b.score-a.score || a.index-b.index);
  return ranked.filter(item=>item.score>0).slice(0,6).map(item=>item.item.id);
}

export function MethodLabNativeHub({ initialState, initialSessions, evidenceOptions, evidenceWarnings, economicGeographies }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string>('');
  const [result, setResult] = useState<JsonRecord | null>(null);
  const [evidenceSearch, setEvidenceSearch] = useState('');
  const [economicGeography,setEconomicGeography]=useState('');
  const [economicCountry,setEconomicCountry]=useState('');
  const [economicSource,setEconomicSource]=useState<'COUNTRY'|'MEXICO'>('COUNTRY');
  const [economicHorizon,setEconomicHorizon]=useState(3);
  const [automaticObjective,setAutomaticObjective] = useState('');
  const [taskContext,setTaskContext]=useState<string|null>(null);
  const [selectedEvidence, setSelectedEvidence] = useState<string[]>([]);
  const [simulationProtocol, setSimulationProtocol] = useState<'sociotechnical_simulation' | 'economic_simulation' | 'mihm_foundation_diagnostic'>('sociotechnical_simulation');
  const [newSession, setNewSession] = useState({ title: '', objective: '', condition: 'FOUNDER_TWIN' });
  const [eventDraft, setEventDraft] = useState({ sessionId: initialSessions.find((item) => item.status === 'OPEN')?.id ?? '', eventKind: 'OBSERVATION', provenance: 'FOUNDER_ORIGINATED', actorKey: 'FOUNDER', content: '' });
  const [interactionPrompts, setInteractionPrompts] = useState<Record<string, string>>({});
  const [founderReadings, setFounderReadings] = useState<Record<string, string>>({});

  const visibleEvidence = useMemo(() => {
    const q = evidenceSearch.trim().toLowerCase();
    if (!q) return evidenceOptions;
    return evidenceOptions.filter((item) => [item.label, item.kind, item.caseId ?? '', item.source].join(' ').toLowerCase().includes(q));
  }, [evidenceOptions, evidenceSearch]);

  useEffect(()=>{
    const id=new URLSearchParams(window.location.search).get('case');
    if(!id)return;
    const controller=new AbortController();
    void fetch('/api/cases/'+encodeURIComponent(id),{cache:'no-store',signal:controller.signal}).then(async response=>{
      const detail=await response.json();
      if(!response.ok||detail.caseRecord?.id!==id||typeof detail.caseRecord.scope!=='string')throw new Error('Task unavailable');
      if(!controller.signal.aborted){setTaskContext(id);setAutomaticObjective(current=>current||detail.caseRecord.scope);}
    }).catch(()=>{if(!controller.signal.aborted)setMessage('The selected task could not be read. No context was invented.')});
    return()=>controller.abort();
  },[]);
  const automaticProtocol=chooseProtocol(automaticObjective);
  const automaticEvidence=useMemo(()=>suggestedEvidence(taskContext?evidenceOptions.filter(item=>item.caseId===taskContext):evidenceOptions,automaticObjective),[evidenceOptions,automaticObjective,taskContext]);
  const automaticEconomic=automaticProtocol==='economic_simulation'&&!selectedEvidence.length;
  const preparedEvidence=selectedEvidence.length?selectedEvidence:automaticEconomic?[]:automaticEvidence;

  const automaticMissing=[
    ...(!automaticObjective.trim()?['Describe the question or hypothesis.']:[]),
    ...(automaticObjective.trim()&&automaticEconomic&&!(economicSource==='MEXICO'?economicGeography:economicCountry.trim())?['Choose the territory or country so SFI can retrieve the correct observations.']:[]),
    ...(automaticObjective.trim()&&!automaticEconomic&&!preparedEvidence.length?['No matching recorded evidence was found. Select evidence from the inventory or obtain observations before running this protocol.']:[]),
    ...(automaticProtocol==='economic_simulation'&&(!Number.isInteger(economicHorizon)||economicHorizon<1||economicHorizon>12)?['Choose a horizon of 1–12 periods.']:[])
  ];
  async function runAutomaticExperiment(){
    const request={protocolId:automaticProtocol,evidenceIds:preparedEvidence,parameters:{
      objective:automaticObjective.trim(),
      preparationMode:automaticEconomic?(economicSource==='MEXICO'?'PUBLIC_ENOE_SCOPE':'PUBLIC_WORLD_BANK_SCOPE'):selectedEvidence.length?'MANUAL_EVIDENCE_OVERRIDE':'AUTO_EVIDENCE_SELECTION',
      ...(automaticProtocol==='economic_simulation'?{horizonPeriods:economicHorizon}:{}),
      ...(automaticEconomic?(economicSource==='MEXICO'?{scope:`MX-INEGI:${economicGeography}`}:{country:economicCountry.trim()}):{}),
    },cognitiveSpineContextRefs:[]};
    try{return await postJson('/api/root/method-lab/simulate',request);}
    catch(error){
      // Only a pre-execution missing-evidence outcome permits acquisition and
      // one retry. Never rerun after a timeout, persistence or audit failure.
      if(!automaticEconomic||!(error instanceof Error)||error.message!==(economicSource==='MEXICO'?'METHOD_LAB_PUBLIC_ENOE_EVIDENCE_INSUFFICIENT':'METHOD_LAB_PUBLIC_WORLD_EVIDENCE_INSUFFICIENT'))throw error;
      setMessage('Retrieving official statistical evidence…');
      await postJson('/api/root/cognitive-twin/national-field',economicSource==='MEXICO'?{publicEnoeGeography:economicGeography}:{publicWorldCountry:economicCountry.trim()});
      setMessage('Comparing the retrieved series…');
      return await postJson('/api/root/method-lab/simulate',request);
    }
  }

  async function execute(label: string, action: () => Promise<JsonRecord>) {
    setBusy(label);
    setMessage('');
    setResult(null);
    try {
      const payload = await action();
      setResult(payload);
      setMessage(payload.projectionOutcome==='ABSTAIN'? 'Analysis recorded: insufficient evidence for a projection.' : `${label}: OK`);
      router.refresh();
    } catch (error) {
      setMessage(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(null);
    }
  }

  function toggleEvidence(id: string) {
    setSelectedEvidence((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  const operational = initialState.protocols.filter((item) => item.status === 'OPERATIONAL').length;
  const gated = initialState.protocols.filter((item) => item.status === 'GATED').length;
  const degraded = initialState.protocols.filter((item) => item.status === 'DEGRADED').length;

  return (
    <main className="mlh-shell">
      <header className="mlh-topbar">
        <span className="mlh-brand">SFI.</span>
        <div><span>METHOD LAB</span><b>{initialState.status}</b></div>
        <div><span>CONTRACT</span><b>{initialState.contractVersion}</b></div>
        <span className="mlh-return">Methods · Evidence · Results</span>
      </header>

      <div className="mlh-horizontalTrack" aria-label="Method Lab horizontal operational workspaces">
      <MethodLabPanorama protocols={initialState.protocols} sessions={initialSessions} evidenceCount={evidenceOptions.length} decisionTransfer={initialState.decisionTransfer} status={initialState.status} generatedAt={initialState.generatedAt}/>

      <section className="mlh-hero">
        <div>
          <span className="mlh-kicker">PROTOCOL · EVIDENCE · RUN · RETURN · CONTRAST</span>
          <p className="mlh-operational-instruction">Define the objective, select evidence, run the test and compare the outcomes.</p>
          <p>{initialState.epistemicRule}</p>
        </div>
        <div className="mlh-metrics">
          <details className="mlh-tile mlh-metric-tile" data-tone="gold"><summary className="mlh-tile-trigger"><span><small>Protocols</small><strong>{initialState.protocols.length}</strong></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary><p>{operational} operational. Expand the record to see the status of each method.</p></details>
          <details className="mlh-tile mlh-metric-tile" data-tone="red"><summary className="mlh-tile-trigger"><span><small>DEPENDENCIES</small><strong>{gated} gated</strong></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary><p>{degraded} degraded. Check dependencies before running.</p></details>
          <details className="mlh-tile mlh-metric-tile" data-tone="teal"><summary className="mlh-tile-trigger"><span><small>CRL SESSIONS</small><strong>{initialSessions.length}</strong></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary><p>{initialSessions.filter((item) => item.status === 'CLOSED').length} closed. Review the blind reading and comparison in their records.</p></details>
          <details className="mlh-tile mlh-metric-tile" data-tone="blue"><summary className="mlh-tile-trigger"><span><small>Decision transfer · Check transfer</small><strong>{initialState.decisionTransfer.status}</strong></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary><p>{initialState.decisionTransfer.totalEvaluations} evaluations. Review transfer and authority rules.</p></details>
        </div>
      </section>

      <section id="mlh-instruments" className="mlh-section">
        <div className="mlh-section-head"><div><span>01 / REGISTRY</span><p className="mlh-section-instruction">Select a protocol and expand its evidence.</p></div><p>{initialState.promotionRule}</p></div>
        <div className="mlh-protocol-grid">
          {initialState.historicalSignalCalibration && <details className="mlh-card mlh-tile" data-tone="gold" data-weight="wide">
            <summary className="mlh-tile-trigger"><span><small>MIHM / SFT · Measurement research</small><strong>Historical signal calibration</strong></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary>
            <p>{initialState.historicalSignalCalibration.status} · {initialState.historicalSignalCalibration.archivedDays} archived days · {initialState.historicalSignalCalibration.epistemicClass}</p>
            <p>{initialState.historicalSignalCalibration.reason} No independent outcome labels; false alarm rate and scientific validation remain unknown.</p>
            <p>Archive SHA-256: <code>{initialState.historicalSignalCalibration.archiveSHA256}</code></p>
            {initialState.historicalSignalCalibration.series.map((r)=> <details key={r.dimension}>
              <summary>{r.dimension} · {r.screen?.status??'ABSTAINED'}</summary>
              <p>{r.meaning} · {r.unit} · {r.boundary}. <a href={r.sourceUrl} target="_blank" rel="noreferrer">Source documentation</a></p>
              <p>Legacy weekly-change P90: {r.legacyP90??'unknown'}; validation exceedances: {r.legacyValidationExceedances??'unknown'}.</p>
              {r.screen?.status==='EXPLORATORY_SCREENING' ? <>
                <p>Signed median/MAD reference · block threshold {r.screen.threshold.toFixed(3)} · validation crossings {r.screen.validation.crossings}/{r.screen.validation.days} days · exposed audit crossings {r.screen.historicalAudit.crossings}/{r.screen.historicalAudit.days} days.</p>
                <p>Crossings are research candidates, not verified loss, instability or causal signals.</p>
                <ul>{r.screen.candidateDays.map(c=><li key={c.segment+':'+c.day}>{c.day} · {c.direction} · {c.score.toFixed(3)} · {c.segment}</li>)}</ul>
              </> : <p>{r.screen?.reason??'No admissible source series.'}</p>}
            </details>)}
          </details>}
          {initialState.protocols.map((protocol,index) => (
            <details className="mlh-card mlh-tile" data-tone={protocol.status==='GATED'?'red':protocol.status==='OPERATIONAL'?'teal':'gold'} data-weight={index%3===0?'wide':index%3===1?'compact':'balanced'} data-state={protocol.status} key={protocol.id} open={index===0}>
              <summary className="mlh-tile-trigger"><span><strong>{protocol.name}</strong><small>{protocol.epistemicClass} · {protocol.status}</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary>
              <div className="mlh-tile-body"><p>{protocol.purpose}</p>
              <dl>
                <div><dt>RUNS</dt><dd>{protocol.runCount}</dd></div>
                <div><dt>LAST</dt><dd>{formatTime(protocol.lastRunAt)}</dd></div>
                <div><dt>VALIDATION</dt><dd>{protocol.lastValidationLevel ?? 'NO QUALIFYING RUN'}</dd></div>
              </dl>
              {protocol.missingDependencies.length ? <small className="mlh-warning">MISSING: {protocol.missingDependencies.join(' · ')}</small> : <small>DEPENDENCIES AVAILABLE</small>}
              </div>
            </details>
          ))}
        </div>
      </section>

      <section id="mlh-simulation" className="mlh-section">
        <div className="mlh-section-head"><div><span>02 / SIMULATION</span><p className="mlh-section-instruction">Form a hypothesis, link evidence and run a governed simulation.</p></div><p>Sociotechnical, Economic, and MIHM Foundation G1 diagnostics run with persisted evidence. MIHM G1 uses controlled synthetic fixtures and does not measure real-world homeostasis; all outputs remain SIMULATED.</p></div>
        <details className="mlh-panel mlh-auto-experiment mlh-tile" data-tone="gold" open>
          <summary className="mlh-tile-trigger"><span><strong>Define what you want to test.</strong><small>Objective → protocol → evidence → run</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary>
          <label>WHAT DO YOU WANT TO TEST?<textarea value={automaticObjective} onChange={event=>setAutomaticObjective(event.target.value)} placeholder="Describe the question, hypothesis or systemic friction…" /></label>
          {automaticProtocol==='economic_simulation' ? <>
            {automaticEconomic ? <>
              <label>OBSERVATION SCALE<select value={economicSource} onChange={e=>setEconomicSource(e.target.value as 'COUNTRY'|'MEXICO')}><option value="COUNTRY">Country · annual · World Bank</option><option value="MEXICO">Mexico by state · quarterly · ENOE</option></select></label>
              {economicSource==='COUNTRY'?<label>PROJECT COUNTRY<input value={economicCountry} onChange={e=>setEconomicCountry(e.target.value)} placeholder="Ireland, Japan, Mexico…"/></label>:<label>OBSERVATION TERRITORY
              <select value={economicGeography} onChange={e=>setEconomicGeography(e.target.value)}>
                <option value="">Select territory…</option>
                {economicGeographies.map((name,i)=><option key={i} value={String(i).padStart(2,'0')}>{name}</option>)}
              </select>
            </label>}</> : null}
            <label>HORIZON {automaticEconomic?(economicSource==='MEXICO'?'(QUARTERS)':"(YEARS)"):"(SERIES PERIODS)"}<input type="number" min="1" max="12" value={economicHorizon} onChange={e=>setEconomicHorizon(Number(e.target.value))}/></label>
          </> : null}
          <div className="mlh-auto-reading"><span>AUTO PROTOCOL · {automaticProtocol.replaceAll('_',' ')}</span><span>{automaticEconomic?(economicSource==='MEXICO'?"EVIDENCE · ENOE by territory":"EVIDENCE · World Bank by country"):`EVIDENCE · ${preparedEvidence.length} persisted references`}</span></div>
          {automaticMissing.length>0&&<div className="mlh-boundary" role="status"><strong>Before SFI can continue</strong><ul>{automaticMissing.map(m=><li key={m}>{m}</li>)}</ul></div>}
          <button type="button" className="mlh-action" disabled={Boolean(busy)||!automaticObjective.trim()||(automaticEconomic?(economicSource==='MEXICO'?!economicGeography:!economicCountry.trim()):preparedEvidence.length===0)||(automaticProtocol==='economic_simulation'&&(!Number.isInteger(economicHorizon)||economicHorizon<1||economicHorizon>12))} onClick={()=>void execute('AUTO METHOD LAB RUN',runAutomaticExperiment)}>{busy==='AUTO METHOD LAB RUN'?'RUNNING EXPERIMENT…':automaticEconomic?'FIND OFFICIAL SOURCES & RUN':'RUN WITH MATCHING EVIDENCE'}</button>
          <p className="mlh-boundary">SIMULATED ≠ OBSERVED · The automatically chosen protocol and persisted sources do not prove validation or a real-world RETURN.</p>
        </details>
        <div className="mlh-two-col">
          <details className="mlh-panel mlh-tile" data-tone="teal">
            <summary className="mlh-tile-trigger"><span><strong>Choose a protocol and sources.</strong><small>Manual selection · Recorded evidence</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary>
            <label>PROTOCOL
              <select value={simulationProtocol} onChange={(event) => setSimulationProtocol(event.target.value as typeof simulationProtocol)}>
                <option value="sociotechnical_simulation">Sociotechnical Simulation</option>
                <option value="economic_simulation">Observable Economic Simulation</option>
                <option value="mihm_foundation_diagnostic">MIHM Foundation · G1 Missingness (synthetic)</option>
              </select>
            </label>
            <label>SEARCH EVIDENCE
              <input value={evidenceSearch} onChange={(event) => setEvidenceSearch(event.target.value)} placeholder="case, title, type, source…" />
            </label>
            <div className="mlh-evidence-list">
              {visibleEvidence.slice(0, 60).map((item) => (
                <label key={item.id} className="mlh-evidence-row">
                  <input type="checkbox" checked={selectedEvidence.includes(item.id)} onChange={() => toggleEvidence(item.id)} />
                  <span><b>{item.label}</b><small>{item.kind} · {item.caseId ?? item.source} · {item.id}</small>{item.claimBoundary ? <em>{item.claimBoundary}</em> : null}</span>
                </label>
              ))}
            </div>
            <button className="mlh-action" disabled={Boolean(busy) || selectedEvidence.length === 0} onClick={() => execute('METHOD LAB RUN', () => postJson('/api/root/method-lab/simulate', { protocolId: simulationProtocol, evidenceIds: selectedEvidence, parameters: simulationProtocol==='economic_simulation'?{horizonPeriods:economicHorizon}:{}, cognitiveSpineContextRefs: [] }))}>
              {busy === 'METHOD LAB RUN' ? 'RUNNING…' : `RUN WITH ${selectedEvidence.length} EVIDENCE ITEMS`}
            </button>
            {simulationProtocol === 'economic_simulation' ? <p className="mlh-boundary">Economic Simulation runs only with genuinely admissible economic or world evidence; execution count alone is not a validation target.</p> : null}
            {simulationProtocol === 'mihm_foundation_diagnostic' ? <p className="mlh-boundary">MIHM G1 runs fixed synthetic null-versus-zero variants. Selected persisted evidence anchors the research trace only; its values are NOT used as real-world MIHM measurements. No observed RETURN or canonical promotion.</p> : null}
          </details>
          <details className="mlh-panel mlh-readout mlh-tile" data-tone="red" open>
            <summary className="mlh-tile-trigger"><span><strong>Check the limits of the result.</strong><small>Simulated ≠ observed</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary>
            <span>BOUNDARY</span>
            <p>A simulation does not establish a real-world change.</p>
            <p>A run tests the instrument and leaves a reproducible result. Only a later RETURN can raise validation.</p>
            <dl>
              <div><dt>SELECTED EVIDENCE</dt><dd>{selectedEvidence.length}</dd></div>
              <div><dt>PERSISTENCE</dt><dd>{initialState.sharedPersistence}</dd></div>
              <div><dt>DT</dt><dd>{initialState.decisionTransfer.passCount} PASS / {initialState.decisionTransfer.failCount} FAIL / {initialState.decisionTransfer.blockedCount} BLOCKED</dd></div>
            </dl>
          </details>
        </div>
      </section>

      <section id="mlh-sessions" className="mlh-section">
        <div className="mlh-section-head"><div><span>03 / COGNITIVE RELATIONAL LAB</span><p className="mlh-section-instruction">Open a session → record facts → perform a blind reading → compare.</p></div><p>BLIND always runs before receiving the founder reading.</p></div>

        <div className="mlh-three-col">
          <details className="mlh-tile mlh-form-tile" data-tone="gold" open>
          <summary className="mlh-tile-trigger"><span><strong>Activate a session.</strong><small>Set objective and condition</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary>
          <form className="mlh-panel" onSubmit={(event) => { event.preventDefault(); void execute('CREATE CRL SESSION', () => postJson('/api/root/cognitive-lab/sessions', newSession)); }}>
            <p className="mlh-form-instruction">Set the objective and condition, then activate the session.</p>
            <label>TITLE<input value={newSession.title} onChange={(event) => setNewSession({ ...newSession, title: event.target.value })} /></label>
            <label>OBJECTIVE<textarea value={newSession.objective} onChange={(event) => setNewSession({ ...newSession, objective: event.target.value })} /></label>
            <label>CONDITION<select value={newSession.condition} onChange={(event) => setNewSession({ ...newSession, condition: event.target.value })}>
              <option value="FOUNDER_TWIN">FOUNDER + COGNITIVE TWIN</option>
              <option value="FOUNDER_MODEL">FOUNDER + MODEL</option>
              <option value="FOUNDER_SOLO">FOUNDER SOLO</option>
              <option value="FOUNDER_HUMAN_TECH">FOUNDER + HUMAN + TECH</option>
              <option value="TWIN_ONLY">TWIN ONLY</option>
              <option value="OTHER">OTHER</option>
            </select></label>
            <button className="mlh-action" disabled={Boolean(busy) || !newSession.title.trim() || !newSession.objective.trim()}>ACTIVATE SESSION</button>
          </form></details>

          <details className="mlh-tile mlh-form-tile" data-tone="teal">
          <summary className="mlh-tile-trigger"><span><strong>Record a verifiable event.</strong><small>ACTOR · SOURCE · EVIDENCE</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary>
          <form className="mlh-panel" onSubmit={(event) => { event.preventDefault(); if (!eventDraft.sessionId) return; void execute('RECORD CRL EVENT', () => postJson(`/api/root/cognitive-lab/sessions/${eventDraft.sessionId}/events`, { eventKind: eventDraft.eventKind, provenance: eventDraft.provenance, actorKey: eventDraft.actorKey, payload: { content: eventDraft.content }, evidenceRefs: selectedEvidence })); }}>
            <p className="mlh-form-instruction">Link an event to its session, actor and source.</p>
            <label>SESSION<select value={eventDraft.sessionId} onChange={(event) => setEventDraft({ ...eventDraft, sessionId: event.target.value })}><option value="">SELECT…</option>{initialSessions.filter((item) => !['CLOSED', 'REJECTED'].includes(item.status)).map((item) => <option value={item.id} key={item.id}>{item.sessionKey} · {item.status}</option>)}</select></label>
            <label>EVENT<select value={eventDraft.eventKind} onChange={(event) => setEventDraft({ ...eventDraft, eventKind: event.target.value })}>{['OBSERVATION','FOUNDER_DECISION','TOOL_EXECUTION','ARTIFACT','OUTCOME','FRICTION','OMISSION','OTHER'].map((value) => <option key={value}>{value}</option>)}</select></label>
            <label>PROVENANCE<select value={eventDraft.provenance} onChange={(event) => setEventDraft({ ...eventDraft, provenance: event.target.value })}>{['FOUNDER_ORIGINATED','MODEL_PROPOSED','CO_DEVELOPED','SYSTEM_EMERGENT','EXTERNAL','FOUNDER_AUTHORIZATION','UNKNOWN'].map((value) => <option key={value}>{value}</option>)}</select></label>
            <label>ACTOR<input value={eventDraft.actorKey} onChange={(event) => setEventDraft({ ...eventDraft, actorKey: event.target.value })} /></label>
            <label>CONTENT<textarea value={eventDraft.content} onChange={(event) => setEventDraft({ ...eventDraft, content: event.target.value })} /></label>
            <button className="mlh-action" disabled={Boolean(busy) || !eventDraft.sessionId || !eventDraft.content.trim()}>RECORD</button>
          </form></details>

          <details className="mlh-panel mlh-readout mlh-tile" data-tone="blue">
            <summary className="mlh-tile-trigger"><span><strong>Review the sessions and their status.</strong><small>{initialSessions.length} SESSIONS · BLIND / COMPARISON</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary>
            <p>{initialSessions.filter((item) => item.status === 'READY_FOR_BLIND').length} ready for BLIND · {initialSessions.filter((item) => item.status === 'BLIND_COMPLETE').length} ready for contrast.</p>
            <p className="mlh-boundary">FOUNDER_AUTHORIZATION is not equivalent to FOUNDER_ORIGINATED.</p>
          </details>
        </div>

        <div className="mlh-session-list">
          {initialSessions.map((session) => (
            <details id={"mlh-session-"+session.id} className="mlh-session mlh-tile" data-tone={session.status==='READY_FOR_BLIND'?'gold':session.status==='CLOSED'?'teal':'blue'} data-state={session.status} key={session.id} open={session.status==='READY_FOR_BLIND'}>
              <summary className="mlh-tile-trigger"><span><strong>{session.sessionKey||session.title}</strong><small>{session.condition} · {session.status}</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary>
              <div className="mlh-tile-body"><p>{session.title} · {session.objective}</p>
              <dl><div><dt>EVENTS</dt><dd>{session.eventCount}</dd></div><div><dt>ANALYSES</dt><dd>{session.analysisCount}</dd></div><div><dt>START</dt><dd>{formatTime(session.startedAt)}</dd></div><div><dt>END</dt><dd>{formatTime(session.endedAt)}</dd></div></dl>

              {!['CLOSED', 'REJECTED'].includes(session.status) && ['FOUNDER_MODEL', 'FOUNDER_TWIN', 'TWIN_ONLY'].includes(session.condition) ? <div className="mlh-inline-action"><textarea value={interactionPrompts[session.id] ?? ''} onChange={(event) => setInteractionPrompts({ ...interactionPrompts, [session.id]: event.target.value })} placeholder="Real prompt to record interaction…"/><button disabled={Boolean(busy) || !(interactionPrompts[session.id] ?? '').trim()} onClick={() => execute('CRL INTERACTION', () => postJson(`/api/root/cognitive-lab/sessions/${session.id}/interact`, { prompt: interactionPrompts[session.id] ?? '', history: [] }))}>INTERACT</button></div> : null}

              {session.status === 'READY_FOR_BLIND' ? <button className="mlh-action" disabled={Boolean(busy)} onClick={() => execute('CRL BLIND', () => postJson(`/api/root/cognitive-lab/sessions/${session.id}/blind`, {}))}>RUN BLIND</button> : null}

              {['BLIND_COMPLETE', 'CONTRAST_PENDING'].includes(session.status) ? <div className="mlh-contrast"><label>FOUNDER READING<textarea value={founderReadings[session.id] ?? ''} onChange={(event) => setFounderReadings({ ...founderReadings, [session.id]: event.target.value })} placeholder="Post-BLIND reading: agreements, divergences, omissions, causal claims and observed influence…" /></label><button className="mlh-action" disabled={Boolean(busy) || !(founderReadings[session.id] ?? '').trim()} onClick={() => execute('CRL CONTRAST', () => postJson(`/api/root/cognitive-lab/sessions/${session.id}/contrast`, { founderReading: founderReadings[session.id] ?? '' }))}>CONTRAST AND CLOSE</button></div> : null}</div>
            </details>
          ))}
        </div>
      </section>

      <section className="mlh-section mlh-status-section">
        <details className="mlh-tile" data-tone="blue"><summary className="mlh-tile-trigger"><span><strong>Check decision transfer.</strong><small>{initialState.decisionTransfer.status}</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary><p>{initialState.decisionTransfer.validationRule}</p></details>
        <details className="mlh-tile" data-tone="red"><summary className="mlh-tile-trigger"><span><strong>Verify authority before acting.</strong><small>ROOT · Governed decision</small></span><span className="mlh-tile-chevron" aria-hidden="true">⌄</span></summary><p>{initialState.decisionTransfer.authorityRule}</p></details>
      </section>

      {[...initialState.warnings, ...evidenceWarnings].length ? <section className="mlh-section"><div className="mlh-warning-box"><span>WARNINGS</span>{[...initialState.warnings, ...evidenceWarnings].map((warning) => <p key={warning}>{warning}</p>)}</div></section> : null}
      </div>

      {message ? <div className="mlh-toast" data-error={!message.endsWith(': OK')}>{message}</div> : null}
      {result ? <details className="mlh-result"><summary>LATEST RESULT</summary><pre>{JSON.stringify(result, null, 2)}</pre></details> : null}
    </main>
  );
}
