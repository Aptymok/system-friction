'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuthState } from '@/app/_ui/auth/AuthProvider';
import { SfiFriccionautaPanel } from './SfiFriccionautaPanel';
import {projectCaseLabel} from '@/root/caseDisplayName';
import './SfiRootWorkspace.css';

type Row = Record<string, any>;
type CacheEntry = { at:number; data:Row };

const BASE_CACHE_TTL_MS=120_000;
const DOSSIER_CACHE_TTL_MS=300_000;
const REPORT_CACHE_TTL_MS=300_000;
const baseCache=new Map<string,CacheEntry>();
const dossierCache=new Map<string,CacheEntry>();
const reportCache=new Map<string,CacheEntry>();

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter((item): item is Row => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : [];
}
function canQueueMissionTarget(mission:Row|undefined,kind:string) {
  return mission?.executorBound===true&&mission.humanApprovalRequired!==true&&
    mission.c07Queue?.state==='STRUCTURALLY_ELIGIBLE'&&mission.c07Queue.simpleFormEligible===true&&
    Array.isArray(mission.c07Queue.eligibleTargetKinds)&&mission.c07Queue.eligibleTargetKinds.includes(kind);
}
function txt(value: unknown, fallback = '—') { return typeof value === 'string' && value.trim() ? value.trim() : fallback; }
function when(value: unknown) { if (typeof value !== 'string' || !value) return '—'; const parsed = new Date(value); return Number.isNaN(parsed.valueOf()) ? value : parsed.toLocaleString('en-US'); }
function cacheFresh(entry:CacheEntry|undefined,ttl:number){return Boolean(entry&&Date.now()-entry.at<ttl)}
async function jsonFetch(url: string, init?: RequestInit) {
  const response = await fetch(url, { cache: 'no-store', ...init });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.ok) throw new Error(json?.details || json?.message || json?.error || `${response.status}`);
  return json;
}

function State({ value }: { value: unknown }) {
  const raw = String(value ?? '').toUpperCase();
  const attention = /HIGH|BLOCK|MISSING|REJECT|CONFLICT|LIMITATION|FAILED|DEGRADED/.test(raw);
  const sovereign = /PROPOSED|REQUIRED|LEARNING_PROMOTION|CAPABILITY_IMPLEMENTATION|INSTITUTIONAL_CHANGE/.test(raw);
  return <span className={`rootState ${attention ? 'attention' : sovereign ? 'sovereign' : ''}`}>{raw.replaceAll('_', ' ') || 'MISSING'}</span>;
}
function Section({ title, children }: { title: string; children: ReactNode }) { return <section className="rootDossierSection"><h3>{title}</h3>{children}</section>; }
function Trace({ value }: { value: unknown }) { return <details className="rootTrace"><summary>View technical trace</summary><pre>{JSON.stringify(value, null, 2)}</pre></details>; }
function HumanReportBody({ value }: { value: unknown }) {
  const raw = txt(value, 'MISSING · no readable report body exists.');
  const blocks = raw.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  return <div className="rootReportBody">{blocks.map((block, index) => {
    const cleaned = block.replace(/^#{1,6}\s*/gm, '').replace(/^[-*]\s+/gm, '• ');
    const heading = cleaned.length < 90 && /^[A-ZÁÉÍÓÚÑ0-9 /·:_-]+$/.test(cleaned);
    return heading ? <h4 key={index}>{cleaned}</h4> : <p key={index}>{cleaned}</p>;
  })}</div>;
}

export function SfiRootWorkspace({ enabled, decisionOnly = false, missionOnly = false, observationDraft }: { enabled: boolean; decisionOnly?: boolean; missionOnly?: boolean; observationDraft?: {target:string;purpose:string;missionId?:string} | null }) {
  const search = useSearchParams();
  const auth=useAuthState();
  const userKey=auth.identity?.userId??'unknown';
  const selectedId = search.get('decision');
  const [base, setBase] = useState<Row | null>(null);
  const [dossier, setDossier] = useState<Row | null>(null);
  const [reportArchive, setReportArchive] = useState<Row | null>(null);
  const [reportArchiveLoading, setReportArchiveLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [lastReadAt, setLastReadAt] = useState<string | null>(null);
  const [missionQueue, setMissionQueue] = useState<Row | null>(null);
  const [missionQueueLoading, setMissionQueueLoading] = useState(false);
  const [missionQueueError, setMissionQueueError] = useState<string | null>(null);
  const [missionDefinitions, setMissionDefinitions] = useState<Row[]>([]);
  const [missionQueueEnabled, setMissionQueueEnabled] = useState(false);
  const [selectedMissionId, setSelectedMissionId] = useState('SFI-C06:meta_orchestrator');
  const [selectedMissionTarget, setSelectedMissionTarget] = useState('');
  const [missionPurpose, setMissionPurpose] = useState('');
  const [caseDirectory,setCaseDirectory]=useState<Row[]|null>(null);
  const [projectDirectory,setProjectDirectory]=useState<Row[]>([]);
  const [caseDirectoryError,setCaseDirectoryError]=useState<string|null>(null);
  const [missionBusy, setMissionBusy] = useState(false);
  const [missionActionResult, setMissionActionResult] = useState<Row | null>(null);
  const [missionActionError, setMissionActionError] = useState<string | null>(null);
  const [missionDetailJobId,setMissionDetailJobId]=useState<string|null>(null);
  const [missionDetail,setMissionDetail]=useState<Row|null>(null);
  const [missionDetailLoading,setMissionDetailLoading]=useState(false);
  const [missionDetailError,setMissionDetailError]=useState<string|null>(null);
  const [costMeter,setCostMeter]=useState<Row|null>(null);
  const [costMeterBusy,setCostMeterBusy]=useState(false);
  const [costMeterError,setCostMeterError]=useState<string|null>(null);
  const [pilotEconomics, setPilotEconomics] = useState<Row | null>(null);
  const [pilotEconomicsLoading, setPilotEconomicsLoading] = useState(false);
  const [pilotEconomicsError, setPilotEconomicsError] = useState<string | null>(null);
  const [worldSpectClocks, setWorldSpectClocks] = useState<Row | null>(null);
  const [worldSpectClocksLoading, setWorldSpectClocksLoading] = useState(false);
  const [worldSpectClocksError, setWorldSpectClocksError] = useState<string | null>(null);

  const loadBase = useCallback(async (force=false) => {
    if (!enabled) return;
    const key=`${userKey}:root`;
    const cached=baseCache.get(key);
    if(!force&&userKey!=='unknown'&&cacheFresh(cached,BASE_CACHE_TTL_MS)){
      setBase(cached!.data);setLastReadAt(new Date(cached!.at).toISOString());setError(null);return;
    }
    try { const data=await jsonFetch('/api/root/interactive?surface=root'); if(userKey!=='unknown')baseCache.set(key,{at:Date.now(),data});setBase(data);setLastReadAt(new Date().toISOString());setError(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }, [enabled,userKey]);

  const loadDossier = useCallback(async (id: string,force=false) => {
    const key=`${userKey}:decision:${id}`;
    const cached=dossierCache.get(key);
    if(!force&&userKey!=='unknown'&&cacheFresh(cached,DOSSIER_CACHE_TTL_MS)){setDossier(cached!.data.dossier??null);setError(null);return;}
    setLoading(true);
    try { const data = await jsonFetch(`/api/root/decision-dossier?kind=proposal&id=${encodeURIComponent(id)}`); if(userKey!=='unknown')dossierCache.set(key,{at:Date.now(),data});setDossier(data.dossier ?? null); setError(null); }
    catch (cause) { setDossier(null); setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setLoading(false); }
  }, [userKey]);

  const loadReportArchive = useCallback(async (force=false) => {
    if (reportArchiveLoading) return;
    const key=`${userKey}:reports`;
    const cached=reportCache.get(key);
    if(!force&&userKey!=='unknown'&&cacheFresh(cached,REPORT_CACHE_TTL_MS)){setReportArchive(cached!.data);setError(null);return;}
    if(reportArchive&&!force)return;
    setReportArchiveLoading(true);
    try { const data=await jsonFetch('/api/root/reports');if(userKey!=='unknown')reportCache.set(key,{at:Date.now(),data});setReportArchive(data);setError(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setReportArchiveLoading(false); }
  }, [reportArchive, reportArchiveLoading,userKey]);

  const loadMissionQueue = useCallback(async () => {
    if (!enabled || missionQueueLoading) return;
    setMissionQueueLoading(true);
    setMissionQueueError(null);
    try {
      const data = await jsonFetch('/api/root/cognitive-runtime');
      setMissionQueue(data.ownerQueue ?? { available: false, state: 'READ_UNAVAILABLE', jobs: [] });
      setMissionDefinitions(rows(data.missionDefinitions));
      setMissionQueueEnabled(data.queuedMissionEnabled === true);
    } catch (cause) {
      setMissionQueue(null);
      setMissionQueueError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setMissionQueueLoading(false);
    }
  }, [enabled, missionQueueLoading]);

  const loadCostMeter=useCallback(async()=>{
    if(!enabled||costMeterBusy)return;
    setCostMeterBusy(true);setCostMeterError(null);
    try {setCostMeter(await jsonFetch('/api/root/cost-meter'));}
    catch(error){setCostMeter(null);setCostMeterError(error instanceof Error?error.message:String(error));}
    finally{setCostMeterBusy(false);}
  },[enabled,costMeterBusy]);

  const readMissionDetail=useCallback(async(jobId:string)=>{
    if(missionDetailLoading)return;
    if(missionDetailJobId===jobId){setMissionDetailJobId(null);setMissionDetail(null);return;}
    setMissionDetailJobId(jobId);setMissionDetail(null);setMissionDetailError(null);setMissionDetailLoading(true);
    try {
      const data=await jsonFetch('/api/root/cognitive-runtime?jobId='+encodeURIComponent(jobId));
      setMissionDetail(data);
    } catch(cause) {
      setMissionDetailError(cause instanceof Error?cause.message:String(cause));
    } finally {setMissionDetailLoading(false);}
  },[missionDetailLoading,missionDetailJobId]);

  const runMissionAction=useCallback(async (operation:'queue_mission'|'run_queue_once')=>{
    if(!enabled||missionBusy||!missionQueueEnabled)return;
    const mission=missionDefinitions.find(m=>m.missionId===selectedMissionId);
    const [kind,id]=selectedMissionTarget.split(':');
    if(operation==='queue_mission'&&(!canQueueMissionTarget(mission,kind)||!id||!['CASE','PROJECT'].includes(kind)||!missionPurpose.trim())) {
      setMissionActionError('Choose a project or case, an agent and describe the work.');
      return;
    }
    setMissionBusy(true);setMissionActionError(null);setMissionActionResult(null);
    try {
      const payload:Row={operation};
      if(operation==='queue_mission'&&mission){
        payload.missionId=mission.missionId;
        payload.agentId=mission.agentId;
        payload.idempotencyKey='root-mission-'+crypto.randomUUID();
        payload.purpose=missionPurpose.trim();
        payload.targets=[{kind,id}];
        payload.anchors=[{kind,id}];
        payload.governanceContext={
          subjectType:'NOT_DECLARED', jurisdiction:null,
          containsPersonalData:null, containsSensitiveData:null,
          affectsDecisionAboutPersons:null, declaredPurposeBasis:null,
        };
      }
      const result=await jsonFetch('/api/root/cognitive-runtime',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),
      });
      setMissionActionResult(result);
      await loadMissionQueue();
    }catch(cause){
      setMissionActionError(cause instanceof Error?cause.message:String(cause));
      await loadMissionQueue();
    }finally{setMissionBusy(false);}
  },[enabled,missionBusy,missionQueueEnabled,missionDefinitions,selectedMissionId,selectedMissionTarget,missionPurpose,loadMissionQueue]);

  const loadPilotEconomics = useCallback(async () => {
    if (!enabled || pilotEconomicsLoading) return;
    setPilotEconomicsLoading(true);
    setPilotEconomicsError(null);
    try {
      const data = await jsonFetch('/api/root/continuity?economics=1');
      setPilotEconomics(data);
    } catch (cause) {
      setPilotEconomics(null);
      setPilotEconomicsError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPilotEconomicsLoading(false);
    }
  }, [enabled, pilotEconomicsLoading]);

  const loadWorldSpectClocks = useCallback(async () => {
    if(!enabled || worldSpectClocksLoading)return;
    setWorldSpectClocksLoading(true);
    setWorldSpectClocksError(null);
    try {
      const data=await jsonFetch('/api/root/continuity?worldspect_planes=1');
      setWorldSpectClocks(data);
    } catch(cause) {
      setWorldSpectClocks(null);
      setWorldSpectClocksError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setWorldSpectClocksLoading(false);
    }
  },[enabled,worldSpectClocksLoading]);

  useEffect(() => {
    if(!enabled||!missionOnly)return;
    let cancelled=false;
    void jsonFetch('/api/cases').then(data=>{
      if(cancelled)return;
      setCaseDirectory(rows(data.cases));
      setProjectDirectory(rows(data.projects));
      setCaseDirectoryError(null);
    }).catch(cause=>{
      if(cancelled)return;
      setCaseDirectoryError(cause instanceof Error?cause.message:String(cause));
    });
    return ()=>{cancelled=true};
  },[enabled,missionOnly,userKey]);

  useEffect(() => {
    if (!enabled || !missionOnly || missionQueue || missionQueueLoading || missionQueueError) return;
    void loadMissionQueue();
  }, [enabled, missionOnly, missionQueue, missionQueueLoading, missionQueueError, loadMissionQueue]);

  useEffect(() => {
    // Never reuse a previous ROOT principal's actor-scoped job snapshot.
    setMissionQueue(null);
    setMissionQueueError(null);
    setMissionDefinitions([]);
    setMissionQueueEnabled(false);
    setSelectedMissionTarget('');
    setMissionPurpose('');
    setMissionActionResult(null);
    setMissionActionError(null);
    setPilotEconomics(null);
    setPilotEconomicsError(null);
    setWorldSpectClocks(null);
    setWorldSpectClocksError(null);
  }, [userKey]);

  useEffect(() => {
    if(!missionOnly||!observationDraft)return;
    setSelectedMissionTarget(observationDraft.target);
    setSelectedMissionId(observationDraft.missionId??'SFI-C06:evidence_hunter');
    setMissionPurpose(observationDraft.purpose.slice(0,4000));
  },[missionOnly,observationDraft,userKey]);

  useEffect(() => { void loadBase(false); }, [loadBase]);
  useEffect(() => { if (selectedId) void loadDossier(selectedId,false); else setDossier(null); setNote(''); }, [selectedId, loadDossier]);

  const operational = base?.operationalNext ?? {};
  const items = rows(operational.items);
  const cycles = rows(operational.cycles);
  const actionable = items.filter((item) => item.rootActionRequired === true);
  const observable = items.filter((item) => item.rootActionRequired !== true);
  const cases = missionOnly ? (caseDirectory ?? []) : rows(base?.caseIndex?.cases);
  const projects = missionOnly ? projectDirectory : rows(base?.caseIndex?.projects);
  const activeCases = cases.filter(item=>['OPEN','OBSERVING','ANALYZING'].includes(String(item.status).toUpperCase()));
  const activeProjects = projects.filter(item=>String(item.status).toUpperCase()==='ACTIVE');
  const [selectedTargetKind,selectedTargetId]=selectedMissionTarget.split(':');
  const targetKind=selectedTargetKind==='PROJECT'?'PROJECT':'CASE';
  const selectedTargetRecord=(targetKind==='PROJECT'?activeProjects:activeCases).find(item=>String(item.id)===selectedTargetId);
  useEffect(()=>{
    if(!missionOnly||!observationDraft||observationDraft.purpose||observationDraft.target!==selectedMissionTarget||!selectedTargetRecord)return;
    const declared=targetKind==='PROJECT'?selectedTargetRecord.description:selectedTargetRecord.scope;
    if(typeof declared==='string'&&declared.trim())setMissionPurpose(current=>current||declared.slice(0,4000));
  },[missionOnly,observationDraft,selectedMissionTarget,selectedTargetRecord,targetKind]);
  const eligibleMissions=missionDefinitions.filter(mission=>canQueueMissionTarget(mission,targetKind));
  const withheldMissions=missionDefinitions.filter(mission=>mission.c07Queue?.state==='HUMAN_APPROVAL_RESERVED'||
    mission.c07Queue?.state==='INCOMPATIBLE_SINGLE_CASE_PROJECT_LANE');
  const selectedMissionRecord=eligibleMissions.find(item=>item.missionId===selectedMissionId);

  const readState = base ? (error ? 'DEGRADED' : 'OBSERVED') : (error ? 'DEGRADED' : 'MISSING');
  const pulseValue = (value: number) => base ? value : 'MISSING';

  const decide = async (decision: 'accept' | 'deny') => {
    if (!dossier?.id || dossier?.actionability?.actionable !== true) return;
    setBusy(decision);
    try {
      await jsonFetch('/api/root/decisions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'proposal', id: dossier.id, decision, note: note.trim() || null }) });
      setNotice(decision === 'accept' ? 'Change accepted. Subsequent execution keeps its own limits, evidence and RETURN.' : 'Change denied. The dossier and its trace remain available.');
      setNote('');
      await Promise.all([loadBase(true), loadDossier(dossier.id,true)]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(null); }
  };

  const requestEvidence = async () => {
    if (!dossier?.id || dossier?.actionability?.actionable !== true) return;
    setBusy('evidence');
    try {
      await jsonFetch(`/api/sfi/proposals/${dossier.id}/request-evidence`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ evidence_required: note.trim() || 'Find enough evidence to support, contradict or make this proposal indeterminate before deciding.' }) });
      setNotice('Evidence request recorded. SFI started governed acquisition and the decision remains open.');
      setNote('');
      await Promise.all([loadBase(true), loadDossier(dossier.id,true)]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(null); }
  };

  if (!enabled) return null;
  const plain = dossier?.plainLanguage ?? {};
  const reportItems = rows(reportArchive?.inbox?.items);
  const reportLanes = rows(reportArchive?.health?.lanes);

  const decisionSurface = (
    <div className="rootDecisionLayout">
      <aside className="rootDecisionQueue"><header><div><span>DECISIONS THAT REQUIRE ROOT</span><b>{base ? actionable.length : 'MISSING'}</b></div></header>{actionable.map((item) => <Link key={item.id} href={`/root?decision=${encodeURIComponent(String(item.id))}`} className={`rootDecisionCard ${selectedId === item.id ? 'selected' : ''}`}><div><State value={item.rootDecisionClass ?? item.decisionClass}/><State value={item.riskLevel}/></div><strong>{txt(item.title, 'Institutional change')}</strong><p>{txt(item.actionability?.question, 'Open the dossier to understand what would change and why.')}</p><small>Open decision →</small></Link>)}{base && !actionable.length && <div className="rootEmpty">No institutional changes currently require a ROOT decision.</div>}{!base && <div className="rootEmpty">{readState} · zero is not projected until the read contract is observed.</div>}{!!observable.length && <details className="rootObservable"><summary>Work SFI is resolving · {observable.length}</summary>{observable.slice(0, 80).map((item) => <article key={item.id}><strong>{txt(item.title, 'Operational work')}</strong><p>{txt(item.actionability?.question, 'SFI continues within existing authority.')}</p></article>)}</details>}</aside>

      <main className="rootDecisionDetail">
        {loading && <div className="rootEmpty large">Reconstructing dossier…</div>}
        {!loading && !dossier && <div className="rootEmpty large"><strong>There is nothing to approve here by default.</strong><p>A dossier appears only when SFI proposes a sovereign change. All other work continues automatically or remains observable.</p></div>}
        {!loading && dossier && <article className="rootDossier"><header className="rootDossierHero"><div><State value={dossier.decisionClass}/><h2>{txt(dossier.title, 'Institutional decision')}</h2><p>{txt(dossier.statusMeaning, dossier.status)}</p></div><State value={dossier.risk?.level}/></header>
          <Section title="Who brings it"><p>{txt(plain.who, 'The origin was not normalized. The technical trace must show exactly what is missing.')}</p></Section><Section title="What happened"><p>{txt(plain.whatHappened, 'No sufficient human-readable explanation was recorded.')}</p></Section><Section title="Why it matters"><p>{txt(plain.whyItMatters)}</p></Section><Section title="What it proposes"><p>{txt(plain.proposal)}</p></Section><Section title="What SFI gains"><p>{txt(plain.sfiGain)}</p></Section><Section title="What evidence exists"><p>{txt(plain.evidence)}</p><small>ROOT may request more evidence, but pressing a button does not turn a source into admitted evidence.</small></Section><Section title="If accepted"><p>{txt(plain.ifAccepted)}</p></Section><Section title="If denied"><p>{txt(plain.ifDenied)}</p></Section><Section title="Why this decision belongs to ROOT"><p>{txt(plain.whyRoot)}</p></Section>
          {dossier.actionability?.actionable === true ? <section className="rootDecisionActions"><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional note or specification of missing evidence"/><div><button disabled={Boolean(busy)} onClick={() => void decide('accept')}>ACCEPT</button><button className="deny" disabled={Boolean(busy)} onClick={() => void decide('deny')}>DENY</button><button className="evidence" disabled={Boolean(busy)} onClick={() => void requestEvidence()}>REQUEST EVIDENCE</button><Link className="rootEvidenceLink" href="/root/evidence-review">CONTRIBUTE / REVIEW EVIDENCE →</Link></div></section> : <div className="rootEmpty">There is no actionable ROOT decision now. Operational work continues without asking for authorization.</div>}
          <Trace value={dossier.technicalTrace ?? dossier}/>
        </article>}
      </main>
    </div>
  );

  const missionSurface = (
    <details className="rootReports" data-c09-actor-scoped-mission-status="SFI-C09-READ-ONLY-1.0"
      open={missionOnly ? true : undefined}
      onToggle={(event) => { if (event.currentTarget.open && !missionQueue && !missionQueueLoading) void loadMissionQueue(); }}>
      <summary>MISSIONS · GOVERNED QUEUE · RECEIPTS</summary>
      <div className="rootReportList">
        <p>This queue preserves authority and genuine receipts. Placing a mission in the queue does not mean it has run.
          ROOT can initiate an authorized trial. The C08 worker continues the queue under the deployed policy.</p>
        <button type="button" disabled={missionQueueLoading}
          onClick={() => void loadMissionQueue()}>Refresh mission status</button>
        <section className="rootReportItem" data-sfi-cost-meter="PRIMARY_ON_DEMAND_NO_SYNC">
          <strong>SFI costs and limits</strong>
          <p>On-demand measurement without Neon synchronization. Unmeasured external spending is not zero.</p>
          <button type="button" disabled={costMeterBusy} onClick={()=>void loadCostMeter()}>
            {costMeterBusy?'Checking…':'Check costs and budget'}
          </button>
          {costMeterError&&<p role="alert">Read unavailable: {costMeterError}</p>}
          {costMeter&&<div className="rootReportHealth" role="status">
            <article><span>Missions today</span><strong>{String(costMeter.quota?.admittedToday??'Not measured')} / {String(costMeter.quota?.limits?.perDay??'Not measured')}</strong></article>
            <article><span>Missions this month</span><strong>{String(costMeter.quota?.admittedMonth??'Not measured')} / {String(costMeter.quota?.limits?.perMonth??'Not measured')}</strong></article>
            <article><span>Remaining allowance today / this month</span><strong>{String(costMeter.quota?.remainingToday??'Not measured')} / {String(costMeter.quota?.remainingMonth??'Not measured')}</strong></article>
            <article><span>New missions</span><strong>{costMeter.quota?.admissionAllowed===true?'Available':'Limited'}</strong></article>
            <article><span>Observed model calls</span><strong>{String(costMeter.providerSpending?.modelCalls??'Not measured')}</strong></article>
            <article><span>Model costs, USD</span><strong>{costMeter.providerSpending?.observedUsd===null||costMeter.providerSpending?.observedUsd===undefined?'Not measured':String(costMeter.providerSpending.observedUsd)+' USD (C07 only)'}</strong></article>
            <article><span>Supabase and Vercel billed costs</span><strong>Not connected</strong></article>
            <small>Read at {when(costMeter.snapshotAt)}. This measures C07 work and reported model spending, not the total infrastructure bill.</small>
          </div>}
        </section>
        <div className="rootReportItem" data-c07-authorized-canary-control="SFI-C07-WORK-OBJECT-MISSION-1.0">
          <strong>Assign an agent</strong>
          <p>Choose a project or case, select a compatible agent, and describe the work. You can follow its result below.</p>
          <label htmlFor="sfi-c07-case-choice">Project or case</label>
          <select id="sfi-c07-case-choice" value={selectedMissionTarget}
            onChange={(event)=>{setSelectedMissionTarget(event.target.value);setSelectedMissionId('SFI-C06:meta_orchestrator');}}>
            <option value="">Choose a project or case</option>
            <optgroup label="Projects">{activeProjects.map(item=><option key={String(item.id)} value={'PROJECT:'+String(item.id)}>{txt(item.name)} · {txt(item.status)}</option>)}</optgroup>
            <optgroup label="Cases">{activeCases.map(item=><option key={String(item.id)} value={'CASE:'+String(item.id)}>
              {projectCaseLabel({id:String(item.id),subject:txt(item.subject,''),scope:item.scope,projectName:txt(projects.find(p=>p.id===item.projectId)?.name,''),boundary:txt(item.systemBoundaryRef?.id,'')}).title} · {txt(item.status)}
            </option>)}</optgroup>
          </select>
          {missionOnly&&caseDirectory===null&&!caseDirectoryError&&<p role="status">Loading projects and cases…</p>}
          {caseDirectoryError&&<p role="alert">Projects and cases could not be read: {caseDirectoryError}.</p>}
          {selectedTargetRecord&&<div className="rootReportHealth">
            <article><span>Selected {targetKind.toLowerCase()}</span><strong>{txt(targetKind==='PROJECT'?selectedTargetRecord.name:selectedTargetRecord.subject)}</strong></article>
            <article><span>Scope</span><strong>{txt(targetKind==='PROJECT'?selectedTargetRecord.description:selectedTargetRecord.scope,'Scope unavailable')}</strong></article>
          </div>}
          <label htmlFor="sfi-c07-purpose">What should the agent do?</label>
          <textarea id="sfi-c07-purpose" value={missionPurpose} maxLength={4000} rows={4} onChange={event=>setMissionPurpose(event.target.value)} placeholder="Describe the question, desired result, or work to investigate."/>
          <label htmlFor="sfi-c07-mission-choice">Agent</label>
          <select id="sfi-c07-mission-choice" value={selectedMissionId}
            onChange={(event)=>setSelectedMissionId(event.target.value)}>
            {!selectedMissionRecord&&<option value="">Choose a compatible agent</option>}
            {eligibleMissions.map(m=><option key={String(m.missionId)} value={String(m.missionId)}>
              {txt(m.agentName,txt(m.agentId))} · {txt(m.title)}
            </option>)}
          </select>
          {withheldMissions.length>0&&<details className="rootTrace">
            <summary>Why some agents are not in this queue</summary>
            <ul>{withheldMissions.map(m=><li key={String(m.missionId)}>{txt(m.agentName,txt(m.agentId))}: {m.c07Queue.state==='HUMAN_APPROVAL_RESERVED'
              ? 'Human approval reserved; the queue does not grant it.'
              : 'This mission needs a different authorized target contract. The queue accepts only one CASE or PROJECT.'}</li>)}</ul>
          </details>}
          {selectedMissionRecord&&<div className="rootReportHealth" data-c07-agent-confirmation="EXPLAIN_AGENT_BEFORE_ENQUEUE">
            <article><span>Agent / mission</span><strong>{txt(selectedMissionRecord.agentName,txt(selectedMissionRecord.agentId))} · {txt(selectedMissionRecord.title)}</strong></article>
            <article><span>What it will do</span><strong>{txt(selectedMissionRecord.objective)}</strong></article>
            <article><span>Prerequisite</span><strong>{txt(selectedMissionRecord.prerequisite)}</strong></article>
          </div>}
          <button type="button" disabled={!missionQueueEnabled||missionBusy||!selectedTargetRecord||!missionPurpose.trim()||
            !selectedMissionRecord}
            onClick={()=>void runMissionAction('queue_mission')}>
            {missionBusy?'Working…':'Send agent'}
          </button>
          <button type="button" disabled={!missionQueueEnabled||missionBusy} onClick={()=>void runMissionAction('run_queue_once')}>
            Process one pending mission
          </button>
          {missionActionError&&<p role="alert">Mission could not be submitted: {missionActionError}</p>}
          {missionActionResult&&<div className="rootReportHealth">
            <article><span>Operation</span><strong>{txt(missionActionResult.operation)}</strong></article>
            <article><span>Observed status</span><State value={missionActionResult.state||missionActionResult.result?.state}/></article>
            <article><span>Receipt</span><strong>{txt(missionActionResult.jobId||missionActionResult.result?.executionId,'Not confirmed')}</strong></article>
          </div>}
        </div>
        {!missionQueueEnabled&&missionQueue&&<p role="alert">
          The mission queue is unavailable in this deployment. You can inspect agents; no execution is confirmed.
        </p>}
        {missionQueueLoading && <div className="rootEmpty">Checking governed mission queue…</div>}
        {missionQueueError && <div className="rootEmpty" role="alert">Queue read unavailable: {missionQueueError}. No zero count is inferred.</div>}
        {missionQueue && <div className="rootReportHealth">
          <article><span>Queue status</span><State value={missionQueue.state}/></article>
          <article><span>Result scope</span><strong>Authenticated operator · latest 20</strong></article>
          <article><span>External RETURN</span><strong>NOT INFERRED FROM JOB STATUS</strong></article>
        </div>}
        {missionQueue?.available === false && <div className="rootEmpty">
          The mission queue is disabled or unavailable. No tasks or executions are inferred.
        </div>}
        {missionQueue?.available === true && rows(missionQueue.jobs).length === 0 &&
          <div className="rootEmpty">No owned jobs returned in this bounded snapshot.</div>}
        {missionQueue?.available === true && rows(missionQueue.jobs).map((job) =>
          <article className="rootReportItem" key={String(job.id)}>
            <div><State value={job.status}/><small>{when(job.updated_at)}</small></div>
            <strong>{txt(job.mission_id, 'Unidentified mission')}</strong>
            <p>Execution ID: {txt(job.execution_id)} · Attempts: {Number(job.attempts ?? 0)} / {Number(job.max_attempts ?? 0)}</p>
            <p>Confirmed receipt: {txt(job.receipt_event_id, 'NOT OBSERVED')}</p>
            <small>Return observation: {txt(job.return_observation, 'NOT OBSERVED')}</small>
            <button type="button" disabled={missionDetailLoading}
              onClick={()=>void readMissionDetail(String(job.id))}>
              {missionDetailJobId===String(job.id)?'Close result':'Read result and evidence'}
            </button>
            {missionDetailJobId===String(job.id)&&<div className="rootReportHealth" role="status">
              {missionDetailLoading&&<p>Reading primary receipt…</p>}
              {missionDetailError&&<p role="alert">The result could not be verified: {missionDetailError}</p>}
              {missionDetail&&<>
                <article><span>Assigned to</span><strong>{rows(missionDetail.outcome?.targets).map(target=>txt(target.title,txt(target.id))).join(' · ')||'Not recorded'}</strong></article>
                <article><span>Requested work</span><strong>{txt(missionDetail.outcome?.purpose,'Not recorded')}</strong></article>
                <article><span>Independent receipt</span><strong>{txt(missionDetail.outcome?.verification)}</strong></article>
                {missionDetail.outcome?.cognitivePlan&&<article><span>Proposed agent sequence (not dispatched)</span><strong>{(missionDetail.outcome.cognitivePlan.executionOrder??[]).map((id:string)=>txt(missionDefinitions.find(m=>m.agentId===id)?.agentName,id)).join(' → ')||'No steps recorded'}</strong></article>}
                {missionDetail.outcome?.cognitivePlan?.missingInputs?.length>0&&<article><span>Missing inputs</span><strong>{missionDetail.outcome.cognitivePlan.missingInputs.join(', ')}</strong></article>}
                {missionDetail.outcome?.agentInsight&&<details><summary>Read agent findings</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(missionDetail.outcome.agentInsight,null,2)}</pre></details>}
                <article><span>Scientific result</span><strong>{txt(missionDetail.outcome?.scientificResult,'Not observed')}</strong></article>
                <article><span>Sources recorded / read</span><strong>{
                  String(missionDetail.outcome?.caseSourceInventory?.references??'Not measured')+' / '+
                  String(missionDetail.outcome?.caseSourceInventory?.retrievedContents??'Not measured')
                }</strong></article>
                <article><span>Case hypotheses</span><strong>{
                  String(missionDetail.outcome?.caseSourceInventory?.hypotheses??'Not measured')
                }</strong></article>
                <article><span>Missing evidence identified</span><strong>{
                  String(missionDetail.outcome?.evidenceHunter?.missingDetected??'Not measured')
                }</strong></article>
                <article><span>External model / observed outcome</span><strong>{
                  txt(missionDetail.outcome?.modelExecution,'Not observed')+' / '+
                  txt(missionDetail.outcome?.externalReturn,'Not observed')
                }</strong></article>
                <p>A completed receipt does not establish that sources were read, outcomes compared, adoption occurred or learning was integrated. Unmeasured values are not zero.</p>
              </>}
            </div>}
          </article>)}
        {missionQueue?.truncated === true && <div className="rootEmpty">
          Only the most recent twenty owned jobs are shown. This is not a complete historical count.
        </div>}
      </div>
    </details>
  );

  if (missionOnly) return <section className="rootWorkspace rootMissionEmbedded"
    data-root-missions-panel="SFI-ROOT-ACTUAL-FIELD-MISSION-CONSOLE-1.0">
    {missionSurface}
  </section>;

  if (decisionOnly) return <section className="rootWorkspace rootDecisionEmbedded" data-root-decision-interface="SFI-ROOT-SOVEREIGN-DECISION-1.0">
    {(error || notice) && <div className={`rootToast ${error ? 'error' : ''}`}><span>{error || notice}</span><button onClick={() => { setError(null); setNotice(null); }}>×</button></div>}
    <header className="rootDecisionEmbeddedHeader"><span>SOVEREIGN DECISIONS · ROOT</span><strong>{base ? actionable.length : 'MISSING'}</strong><small>Only authority-bound changes appear here. Observation and routine execution continue autonomously.</small></header>
    {decisionSurface}
  </section>;

  return <div className="rootWorkspace" data-root-visual-contract="SFI-ROOT-VISUAL-2.0" data-root-module-count="dynamic">


    {(error || notice) && <div className={`rootToast ${error ? 'error' : ''}`}><span>{error || notice}</span><button onClick={() => { setError(null); setNotice(null); }}>×</button></div>}

    <header className="rootHeader"><div className="rootHeaderCopy"><span>ROOT · INSTITUTIONAL SOVEREIGNTY · AUTHORITY / OBSERVATION / RETURN</span><h1>Decide what is sovereign. Observe and read the rest.</h1><p>SFI operates, searches for evidence, executes already-authorized capabilities, records RETURN and closes routine work without asking permission. ROOT intervenes when a real authority decision exists and retains complete visibility over reports, cases, learning and RETURN.</p></div><div className="rootReadState"><span>READ STATE</span><b>{lastReadAt ? `${readState} · ${when(lastReadAt)}` : `${readState} · waiting for first observation`}</b><button onClick={() => void loadBase(true)}>Refresh</button></div></header>

    <section className="rootPulse" aria-label="Observable institutional state"><article data-epistemic-state={readState}><span>ROOT decisions</span><b>{pulseValue(actionable.length)}</b><small>Sovereign changes only.</small></article><article data-epistemic-state={readState}><span>Active cases</span><b>{pulseValue(activeCases.length)}</b><small>Observed; not approved.</small></article><article data-epistemic-state={readState}><span>Open cycles</span><b>{pulseValue(cycles.length)}</b><small>May close autonomously.</small></article><article data-epistemic-state={readState}><span>Observable work</span><b>{pulseValue(observable.length)}</b><small>SFI continues within its authority.</small></article></section>

    <section className="rootRule"><strong>SFI OPERATES WITHOUT ASKING PERMISSION.</strong><span>OBSERVATION ≠ INFERENCE · SIMULATION ≠ OBSERVATION · operating ≠ governing · closing ≠ learning · evidence ≠ approval · report ≠ decision.</span></section>

    <section className="rootRule" aria-label="Autonomous world observation">
      <strong>WORLD ATTENTION · {base?.worldAttention?.status==='RECORDED'?'RECORDED':base?.worldAttention?.status==='READ_UNAVAILABLE'?'READ UNAVAILABLE':'NOT OBSERVED'}</strong>
      {base?.worldAttention?.notice?<div>
        <p>{txt(base.worldAttention.notice.status).replaceAll('_',' ')} · {when(base.worldAttention.notice.occurred_at)} · last recorded change, not a live health guarantee.</p>
        {rows(base.worldAttention.notice.signals).map(signal=><p key={signal.domain}>{txt(signal.domain)} · {txt(signal.state).replaceAll('_',' ')} · deviation {typeof signal.delta==='number'?signal.delta.toFixed(3):'unknown'}</p>)}
        {Array.isArray(base.worldAttention.notice.saturatedDomains)&&base.worldAttention.notice.saturatedDomains.length>0&&<p>Scale boundaries: {base.worldAttention.notice.saturatedDomains.join(' · ')}. Sensitivity may be limited.</p>}
        {Array.isArray(base.worldAttention.notice.insufficientDomains)&&base.worldAttention.notice.insufficientDomains.length>0&&<p>Insufficient comparable history: {base.worldAttention.notice.insufficientDomains.join(' · ')}.</p>}
        <small>Derived screening · no ROOT decision or empirical RETURN inferred. <Link href="/observatory">Inspect observed field</Link></small>
      </div>:<span>No persisted world-attention notice can be confirmed from this read.</span>}
    </section>

    <section className="rootRule" aria-label="Autonomous historical reconstruction">
      <strong>HISTORICAL RECONSTRUCTION · {txt(base?.historicalReconstruction?.status,'NOT OBSERVED').replaceAll('_',' ')}</strong>
      {base?.historicalReconstruction?.counts?<span>{base.historicalReconstruction.counts.events} events · {base.historicalReconstruction.counts.root} ROOT captures · {base.historicalReconstruction.counts.ledger} institutional ledger records traversed. Last checkpoint: {when(base.historicalReconstruction.recordedAt)}.</span>:<span>No confirmed reconstruction checkpoint in this read.</span>}
      <span>{base?.scheduledReconstructionEnabled===true?'Automatic bounded continuation enabled.':base?.scheduledReconstructionEnabled===false?'Automatic primary writes restricted by cost policy.':'Automatic status unavailable.'} <Link href="/root/evidence-review">Inspect records and unresolved gaps ↗</Link></span>
    </section>

    <SfiFriccionautaPanel />

    {decisionSurface}

    <details className="rootReports" data-sfi-pilot-light-economics="SFI-PILOT-LIGHT-ECONOMICS-OBSERVE-1.0">
      <summary>Continuity · Costs and capacity</summary>
      <div className="rootReportList">
        <p>Supabase and Neon are independent providers. Automatic replication was withdrawn by the founder.
          Measurement only on explicit request: actual activity, storage and recorded units. No inferred charges.</p>
        <button type="button" disabled={pilotEconomicsLoading} onClick={() => void loadPilotEconomics()}>
          {pilotEconomicsLoading ? 'Measuring…' : 'Measure now'}
        </button>
        {pilotEconomicsError && <p role="alert">Measurement unavailable: {pilotEconomicsError}</p>}
        {pilotEconomics && <div className="rootReportHealth">
          <article><span>Current source</span><strong>{txt(pilotEconomics.neonMode,'Not observed')}</strong></article>
          <article><span>Neon PostgreSQL</span><strong>
            {typeof pilotEconomics.neonStorage?.databaseBytes === 'number'
              ? (pilotEconomics.neonStorage.databaseBytes / 1_000_000).toFixed(1) + ' MB'
              : 'Not observed'}
          </strong></article>
          <article><span>Neon journal history (replication not required)</span><strong>
            {typeof pilotEconomics.neonStorage?.journalBytes === 'number'
              ? (pilotEconomics.neonStorage.journalBytes / 1_000_000).toFixed(1) + ' MB'
              : 'Not observed'}
          </strong></article>
          <article><span>Historical primary outbox (no drain required)</span><strong>
            {typeof pilotEconomics.primaryOutbox?.pending === 'number'
              ? pilotEconomics.primaryOutbox.pending
              : 'Not observed'}
          </strong></article>
          <article><span>Recorded institutional executions (30 days, maximum 250)</span>
            <strong>{typeof pilotEconomics.operationalConsumption?.observedRuns==='number'
              ? pilotEconomics.operationalConsumption.observedRuns.toLocaleString()
              : 'Not observed'}</strong></article>
          <article><span>Elapsed time of observed executions</span>
            <strong>{typeof pilotEconomics.operationalConsumption?.observedDurationMs==='number'
              ? (pilotEconomics.operationalConsumption.observedDurationMs/60000).toFixed(1)+' min'
              : 'Not observed'}</strong></article>
          <article><span>Recorded capability operations</span>
            <strong>{typeof pilotEconomics.operationalConsumption?.executedCapabilityChecks==='number'
              ? pilotEconomics.operationalConsumption.executedCapabilityChecks.toLocaleString()
              : 'Not observed'}</strong></article>
          <article><span>Usage accounting</span><strong>
            {pilotEconomics.measuredUsage?.status==='OBSERVED'
              ? String(pilotEconomics.measuredUsage.eventCount)+' measured events (last 30 days)'
              : 'Not read'}
          </strong></article>
          <article><span>Monetary cost and remaining quota</span><strong>Unknown · provider billing not available</strong></article>
          <article><span>Database policy</span><strong>No replication · independent providers</strong></article>
          {Array.isArray(pilotEconomics.measuredUsage?.units)&&pilotEconomics.measuredUsage.units.slice(0,12).map((item: Row, i: number)=>
            <article key={'cost-ledger-'+i}><span>{txt(item.kind,'TYPE')} · {txt(item.unit,'UNIT')}</span>
              <strong>{Number(item.amount).toLocaleString()} measured units</strong></article>)}
        </div>}
        {pilotEconomics?.errors?.neon && <p role="alert">Neon: incomplete measurement.</p>}
        {pilotEconomics?.errors?.primary && <p role="alert">PRIMARY: incomplete measurement.</p>}
        <p>These usage readings come from the primary ledger; they are not an invoice.
          Rates and quotas must come from each provider. Neon keeps its own information without mirroring Supabase.</p>
      </div>
    </details>

    <details className="rootReports" data-sfi-worldspect-provider-clocks="SFI-WORLDSPECT-INDEPENDENT-PLANE-CLOCK-1.0"
      >
      <summary>WORLDSPECT · OBSERVATION TIMES BY PROVIDER</summary>
      <div className="rootReportList">
        <p>Supabase PRIMARY and Neon retain independent observations. This comparison does not replicate data,
          change the write provider or establish that the observations are equivalent.</p>
        <button type="button" disabled={worldSpectClocksLoading} onClick={()=>void loadWorldSpectClocks()}>
          {worldSpectClocksLoading?'Comparing…':'Compare now'}
        </button>
        {worldSpectClocksError && <p role="alert">Read unavailable: {worldSpectClocksError}</p>}
        {worldSpectClocks && <div className="rootReportHealth">
          <article><span>Observation time comparison</span><State value={worldSpectClocks.status}/></article>
          <article><span>Supabase PRIMARY · latest observation</span><strong>{when(worldSpectClocks.primary?.observedAt)}</strong></article>
          <article><span>Neon · latest observation</span><strong>{when(worldSpectClocks.neon?.observedAt)}</strong></article>
          <article><span>Difference: Neon − PRIMARY</span><strong>
            {typeof worldSpectClocks.differenceMinutes==='number'
              ? worldSpectClocks.differenceMinutes.toLocaleString()+' min'
              : 'Insufficient data'}
          </strong></article>
        </div>}
        {worldSpectClocks && <p>{worldSpectClocks.status==='NEON_NEWER'
          ? 'Neon has a more recent measurement; the PRIMARY reading does not establish absence of observation.'
          : worldSpectClocks.status==='PRIMARY_NEWER'
            ? 'PRIMARY records a measurement after the last known observation in Neon.'
            : worldSpectClocks.status==='SAME_OBSERVED_TIME_UNVERIFIED'
              ? 'The observation times match; this does not establish identical content or replication.'
              : 'The available evidence cannot establish which observation is more recent.'}</p>}
        {(worldSpectClocks?.readWarnings?.primary || worldSpectClocks?.readWarnings?.neon) &&
          <p role="alert">At least one read was unavailable. Neither zero nor parity is inferred.</p>}
      </div>
    </details>

    {missionSurface}

    <details className="rootReports" onToggle={(event) => { if (event.currentTarget.open) void loadReportArchive(false); }}>
      <summary>REPORTS · OBSERVATIONS · HYPOTHESES · LEARNING · RETURN</summary>
      {reportArchiveLoading && <div className="rootEmpty">Reading reports…</div>}
      {reportArchive && <div className="rootReportList">
        <p>Reports are read in full here. They inform and reconstruct; they do not require ACCEPT/DENY to exist or be used under current authority.</p>
        {!!reportLanes.length && <div className="rootReportHealth">{reportLanes.map((lane) => <article key={lane.key}><span>{txt(lane.label, lane.key)}</span><State value={lane.state}/><small>{lane.lastGeneratedAt ? when(lane.lastGeneratedAt) : 'no observed generation'}</small></article>)}</div>}
        {reportItems.slice(0, 80).map((item) => <details className="rootReportItem" key={`${item.source}:${item.id}`}><summary><div><State value={item.status}/><State value={item.category}/><small>{when(item.createdAt)}</small></div><strong>{txt(item.title, 'Report')}</strong><span>{txt(item.reportType, 'report')} · {txt(item.cadence, 'unknown')}</span></summary><HumanReportBody value={item.body}/><div className="rootReportFacts"><span>EVIDENCE {rows(item.evidence).length || (Array.isArray(item.evidence) ? item.evidence.length : 0)}</span><span>WARNINGS {Array.isArray(item.warnings) ? item.warnings.length : 0}</span><span>PROVIDER {txt(item.provider, '—')}</span><span>MODEL {txt(item.model, '—')}</span></div><Trace value={{ evidence: item.evidence, warnings: item.warnings, trace: item.trace, metadata: item.metadata }}/></details>)}
      </div>}
    </details>

    <section className="rootSummaryTile" aria-label="Operational summary"><span>PROJECTS {base ? projects.length : 'MISSING'}</span><span>CASES {base ? cases.length : 'MISSING'}</span><span>DECISION / EVIDENCE / REPORTS / RETURN</span><span>RULE: ROOT DECIDES; SFI DOES THE WORK.</span></section>
  </div>;
}

/** A bounded reading of the existing report and event stores, not another writer. */
export function RootRecordsReading({view}:{view:'reports'|'activity'}){
  const [data,setData]=useState<Row|null>(null);
  const [error,setError]=useState(false);
  const [filter,setFilter]=useState('all');
  const [query,setQuery]=useState('');
  const [target,setTarget]=useState('');
  const [scanBusy,setScanBusy]=useState(false);
  const [scanMessage,setScanMessage]=useState('');
  async function scan(){
    setScanBusy(true);setScanMessage('Searching public sources; no external contact will be made.');
    try{
      await jsonFetch('/api/root/agentic/prospect-radar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:target.trim()?'investigate':'discover',company:target.trim()||undefined,region:'New York City, United States',sector:'institutional research and AI governance',lookbackDays:30,maxCandidates:3,allowProvisionalOffers:false})});
      setData(await jsonFetch('/api/root/reports'));setScanMessage('Search and report completed. Review source support and qualification below.');
    }catch{setScanMessage('The search or its persistence could not be confirmed. Inspect the recorded activity before retrying.');}finally{setScanBusy(false)}
  }
  useEffect(()=>{let active=true;setData(null);setError(false);setFilter('all');jsonFetch(view==='reports'?'/api/root/reports':'/api/logbook/visible?view=activity').then(data=>{if(active)setData(data)}).catch(()=>{if(active)setError(true)});return()=>{active=false}},[view]);
  const reports=rows(data?.inbox?.items);
  const entries=rows(data?.entries);
  const prospects=reports.filter(r=>r.category==='prospects'&&r.metadata?.qualification==='candidate');
  const demand=reports.filter(r=>r.category==='prospects'&&Number(r.metadata?.demandCount??0)>0);
  const scans=reports.filter(r=>r.category==='prospects'&&r.metadata?.qualification==='unqualified_scan');
  const categories=view==='reports'?['all','demand','prospects','scans','world','internal','attractor','evidence','drafts','other']:['all',...Array.from(new Set(entries.map(e=>txt(e.agent,'SFI'))))];
  const title=(v:string)=>({all:'All',demand:'External needs and capability gaps',prospects:'Qualified candidates',scans:'Unqualified scans',world:'World',internal:'Institutional',attractor:'Attractors',evidence:'Evidence',drafts:'Drafts',other:'Other'} as Record<string,string>)[v]??v.replaceAll('_',' ');
  const matching=(view==='reports'?reports:entries).filter(item=>{
    const eligible=filter==='all'||(view==='activity'?item.agent===filter:filter==='demand'?item.category==='prospects'&&Number(item.metadata?.demandCount??0)>0:filter==='prospects'?item.category==='prospects'&&item.metadata?.qualification==='candidate':filter==='scans'?item.category==='prospects'&&item.metadata?.qualification==='unqualified_scan':item.category===filter);
    return eligible&&(!query||[item.title,item.body,item.summary,item.purpose,item.agent].some(v=>txt(v,'').toLowerCase().includes(query.toLowerCase())));
  });
  return <section className="rootRecordsReading">
    <header><p>ROOT / INSTITUTIONAL RECORDS</p><h1>{view==='reports'?'Reports and opportunities':'SFI activity log'}</h1><p>{view==='reports'?'Read what SFI has investigated and what still needs verification. A search result is not a client, and a draft is not a collaboration.':'Read recorded objectives, decisions, interpretations and observations. This is not a transcript of private model reasoning.'}</p><nav><Link href="/root">Relationships</Link><Link href="/root?view=reports">Reports</Link><Link href="/root?view=activity">Activity log</Link><Link href="/root/discovery">Discoverability</Link><Link href="/reality-chain">Research cases</Link></nav></header>
    {error?<p role="alert">The record store is unavailable. No conclusion about activity can be made.</p>:!data?<p>Reading institutional records…</p>:<>
      {view==='reports'&&<><div className="rootRecordFilters"><label>Research a NYC organization <input value={target} onChange={e=>setTarget(e.target.value)} placeholder="Optional organization name"/></label><button type="button" disabled={scanBusy} onClick={()=>void scan()}>{scanBusy?'Searching…':'Search external needs'}</button></div>{scanMessage&&<p role="status">{scanMessage}</p>}<div className="rootRecordSummary"><div><strong>{prospects.length}</strong><span>Qualified candidates in this sample</span></div><div><strong>{demand.length}</strong><span>External demand assessments</span></div><div><strong>{scans.length}</strong><span>Unqualified scans and historical radar reports</span></div><div><strong>{reports.length}</strong><span>Reports retrieved</span></div></div></>}
      <div className="rootRecordFilters"><label>Show <select value={filter} onChange={e=>setFilter(e.target.value)}>{categories.map(c=><option value={c} key={c}>{title(c)}</option>)}</select></label><label>Search <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find an entry"/></label></div>
      <p><small>Bounded recent records, not the entire institutional history. Closure does not establish an observed outcome.</small></p>
      {matching.length===0?<p>No matching records were observed in this sample.</p>:matching.map(item=><details className="rootReportItem" key={String(item.id)}><summary><small>{when(item.createdAt??item.at)} · {view==='reports'?title(txt(item.category)):title(txt(item.agent))}</small><strong>{txt(item.title,'Untitled record')}</strong></summary>{view==='reports'?<><HumanReportBody value={item.body}/>{Array.isArray(item.evidence)&&item.evidence.filter((v:unknown)=>typeof v==='string'&&/^https?:\/\//i.test(v)).map((url:string)=><p key={url}><a href={url} target="_blank" rel="noreferrer">Read source ↗</a></p>)}<details><summary>Record details and limitations</summary><Trace value={{status:item.status,warnings:item.warnings,metadata:item.metadata}}/></details></>:<><p><b>Acceptance:</b> {txt(item.acceptance?.status,'NOT ESTABLISHED')}</p><p>{txt(item.acceptance?.boundary,'A recorded checkpoint does not establish accepted work.')}</p><p><b>Purpose:</b> {txt(item.purpose,'No purpose was recorded in this entry.')}</p><p><b>Recorded interpretation:</b> {txt(item.summary,'No readable interpretation was recorded.')}</p>{(['observations','hypotheses','missing','recommendations','reason'] as const).map(key=>Array.isArray(item[key])&&item[key].length>0?<section key={key}><h4>{key==='missing'?'Missing evidence':key==='reason'?'Decision or limitation':key[0].toUpperCase()+key.slice(1)}</h4><ul>{item[key].map((value:string,i:number)=><li key={i}>{value}</li>)}</ul></section>:null)}<small>Epistemic record: {txt(item.epistemic,'Unknown')}</small></>}</details>)}
      {view==='reports'&&rows(data?.health?.lanes).length>0&&<details><summary>Report schedule and availability</summary>{rows(data?.health?.lanes).map(lane=><p key={lane.key}>{lane.label}: {lane.currentPeriodPresent?'Current period recorded':'No current period report observed'} · {when(lane.lastGeneratedAt)}</p>)}</details>}
    </>}
  </section>;
}
