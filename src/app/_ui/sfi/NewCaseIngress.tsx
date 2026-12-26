'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuthState } from '@/app/_ui/auth/AuthProvider';
import { resolveUniversalCaseIntake } from '@/core/case-platform/caseIntakeResolver';
import { SFI_SERVICE_PROFILES } from '@/core/case-platform/serviceProfiles';
import type { SfiTemporalBasis, SfiTemporalMode } from '@/core/contracts/sfi';
import { SessionControls } from './SessionControls';
import './NewCaseIngress.css';

type Row = Record<string, any>;
type IngressMode = 'PROJECT' | 'CASE';

const TEMPORAL_BASES: Array<{ value: SfiTemporalBasis; label: string }> = [
  { value: 'OBSERVED_TIME', label: 'Observed time' },
  { value: 'RECONSTRUCTED_TIME', label: 'Reconstructed time' },
  { value: 'SIMULATED_TIME', label: 'Simulated time' },
  { value: 'PROJECTED_TIME', label: 'Projected time' },
];

function localDateTimeValue(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
function slug(value: string) { return value.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 72) || 'untitled'; }
function messageFromFailure(payload: unknown, status: number) {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const row = payload as Record<string, unknown>;
    const error = typeof row.error === 'string' ? row.error : null;
    const details = typeof row.details === 'string' ? row.details : null;
    if (error || details) return [error, details].filter(Boolean).join(' · ');
  }
  return `SFI_INGRESS_FAILED:${status}`;
}

export function NewCaseIngress() {
  const router = useRouter();
  const auth = useAuthState();
  const [mode, setMode] = useState<IngressMode>('PROJECT');
  const [tenants, setTenants] = useState<Row[]>([]);
  const [projects, setProjects] = useState<Row[]>([]);
  const [tenantId, setTenantId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [attractor, setAttractor] = useState('');
  const [projectContext, setProjectContext] = useState('');
  const [serviceProfileId, setServiceProfileId] = useState<string>('CUSTOM_RESEARCH');
  const [subject, setSubject] = useState('');
  const [subjectType,setSubjectType]=useState<string>('CASE');
  const [scope, setScope] = useState('');
  const [temporalMode, setTemporalMode] = useState<SfiTemporalMode>('CROSS_SECTIONAL');
  const [temporalBasis, setTemporalBasis] = useState<SfiTemporalBasis>('OBSERVED_TIME');
  const [cutoffLocal, setCutoffLocal] = useState(localDateTimeValue);
  const [horizonLocal,setHorizonLocal]=useState('');
  const [timezone, setTimezone] = useState(() => typeof Intl === 'undefined' ? 'UTC' : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const declaration=mode==='PROJECT'?attractor:subject;
  const intake=useMemo(()=>resolveUniversalCaseIntake({question:declaration,signal:{kind:'text'},context:{}}),[declaration]);
  const clarificationLabels:Record<string,string>={SYSTEM_BOUNDARY:'What system and boundaries apply?',TEMPORAL_BOUNDARY:'Which period or knowledge cutoff matters?',OUTCOME_CRITERIA:'What would count as success or failure?',DISCRIMINATING_RETURN:'What future observation could contradict the explanation?'};
  const profile = useMemo(() => SFI_SERVICE_PROFILES.find((item) => item.id === serviceProfileId) ?? SFI_SERVICE_PROFILES[0], [serviceProfileId]);

  useEffect(() => {
    if (auth.status !== 'authenticated') return;
    // One-time handoff from the public service inquiry (/servicios/solicitar):
    // a draft kept only in sessionStorage prefills the case form. It is
    // removed on read, valid for 30 minutes, and never submitted automatically.
    try {
      const raw = sessionStorage.getItem('sfi-service-inquiry-draft');
      if (!raw) return;
      sessionStorage.removeItem('sfi-service-inquiry-draft');
      const draft = JSON.parse(raw) as { serviceProfileId?: unknown; subject?: unknown; scope?: unknown; createdAt?: unknown; intent?: unknown };
      if (!draft || typeof draft.createdAt !== 'number' || !Number.isFinite(draft.createdAt)
        || draft.createdAt > Date.now() || Date.now() - draft.createdAt > 30 * 60_000) return;
      const profileId = typeof draft.serviceProfileId === 'string'
        && SFI_SERVICE_PROFILES.some((item) => item.id === draft.serviceProfileId)
        ? draft.serviceProfileId : null;
      if (profileId) changeProfile(profileId);
      if (typeof draft.subject === 'string' && draft.subject.trim()) setSubject(draft.subject.trim().slice(0, 1000));
      if (typeof draft.scope === 'string' && draft.scope.trim()) setScope(draft.scope.trim().slice(0, 2000));
      if(draft.intent==='PROJECT'&&typeof draft.scope==='string'&&draft.scope.trim()){
        setAttractor(draft.scope.trim().slice(0,4000));
        setProjectName((typeof draft.subject==='string'&&draft.subject.trim()?draft.subject:draft.scope).trim().slice(0,120));
        setMode('PROJECT');
      }else setMode('CASE');
    } catch { /* malformed draft: ignore, blank form */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status]);

  useEffect(() => {
    if (auth.status !== 'authenticated') return;
    let cancelled = false;
    void Promise.all([
      fetch('/api/cases/tenants', { cache: 'no-store' }).then((response) => response.json()),
      fetch('/api/cases', { cache: 'no-store' }).then((response) => response.json()),
    ]).then(([tenantPayload, casePayload]) => {
      if (cancelled) return;
      const nextTenants = Array.isArray(tenantPayload?.tenants) ? tenantPayload.tenants : [];
      const nextProjects:Row[] = Array.isArray(casePayload?.projects) ? casePayload.projects : [];
      setTenants(nextTenants);
      setProjects(nextProjects);
      const preselected=new URLSearchParams(window.location.search).get('project');
      if(preselected&&nextProjects.some(p=>p.id===preselected&&p.status==='ACTIVE')){
        setProjectId(preselected);setMode('CASE');
      }
      else {const umbrella=nextProjects.find(p=>p.key==='sfi-institution'&&p.status==='ACTIVE');if(umbrella)setProjectId(current=>current||String(umbrella.id));}
      if(nextTenants.length===1)setTenantId(current=>current||String(nextTenants[0].id??''));
    }).catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : 'SFI_CONTEXT_READ_FAILED'); });
    return () => { cancelled = true; };
  }, [auth.status]);

  function changeProfile(nextId: string) {
    setServiceProfileId(nextId);
    setSubjectType(nextId==='CUSTOM_RESEARCH'?'CASE':'');
    const next = SFI_SERVICE_PROFILES.find((item) => item.id === nextId);
    if (next && !next.temporalPolicy.includes(temporalMode as never)) setTemporalMode(next.temporalPolicy[0] as SfiTemporalMode);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (auth.status !== 'authenticated' || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'PROJECT') {
        if (!tenantId) throw new Error('Select the institutional or client space where the project will live.');
        const key = slug(projectName || attractor);
        const description=['Declared target: '+attractor.trim(),projectContext.trim()&&'Context: '+projectContext.trim()].filter(Boolean).join('\n\n');
        if(description.length>4000)throw new Error('Target and context together must fit in 4,000 characters.');
        const response = await fetch('/api/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            resource: 'PROJECT',
            tenantId,
            projectKey: key,
            name: projectName.trim() || attractor.trim(),
            description,
            attractorRef: { id: `ATTRACTOR:${key}`, version: '1.0', hash: null },
            trajectoryRef: { id: `TRAJECTORY:${key}`, version: '1.0', hash: null },
          }),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(messageFromFailure(payload, response.status));
        const savedProjectId=payload?.project?.id;
        if(typeof savedProjectId!=='string'||!savedProjectId)throw new Error('Project creation receipt is missing its identity.');
        router.push('/reality-chain?project='+encodeURIComponent(savedProjectId));
        router.refresh();
        return;
      }

      const cutoff = new Date(cutoffLocal);
      if (Number.isNaN(cutoff.getTime())) throw new Error('TEMPORAL_CUTOFF_INVALID');
      const projecting=temporalMode==='PROJECTIVE'||temporalBasis==='PROJECTED_TIME';
      const horizon=projecting?new Date(horizonLocal):null;
      if(projecting&&(!horizon||!Number.isFinite(horizon.getTime())||horizon<=cutoff))throw new Error('Choose a projection horizon after the knowledge cutoff.');
      if(!profile.acceptedSubjects.some(item=>item===subjectType))throw new Error('Select what type of system the question concerns.');
      const description=[subject.trim().replace(/[.!?]+$/,''),scope.trim()].filter(Boolean).join('.\n');
      if(description.length>2000)throw new Error('The question and scope together must fit in 2,000 characters.');
      const autoBoundary = `${subjectType}:${slug(subject)}`;
      const selectedProject = projects.find((item) => String(item.id) === projectId);
      if(!selectedProject)throw new Error('Choose an existing project/attractor before creating the case.');
      const response = await fetch('/api/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resource: 'CASE',
          tenantId: selectedProject?.tenantId ?? null,
          projectId: projectId || null,
          serviceProfileId,
          subject: subjectType,
          scope: description,
          systemBoundaryRef: { id: autoBoundary, version: '1.0', hash: null },
          temporalWindow: {
            mode: temporalMode,
            basis: temporalBasis,
            start: null,
            end: null,
            cutoff: cutoff.toISOString(),
            timezone: timezone.trim() || 'UTC',
            reconstructionAsOf: temporalBasis === 'RECONSTRUCTED_TIME' ? cutoff.toISOString() : null,
            horizon: horizon?.toISOString()??null,
          },
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(messageFromFailure(payload, response.status));
      const caseId = payload && typeof payload === 'object' && !Array.isArray(payload) ? String((payload as { case?: { id?: unknown } }).case?.id ?? '') : '';
      if (!caseId) throw new Error('CASE_CREATE_RECEIPT_MISSING_ID');
      router.push(`/reality-chain?case=${encodeURIComponent(caseId)}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'SFI_INGRESS_FAILED');
    } finally {
      setSubmitting(false);
    }
  }

  if (auth.status !== 'authenticated') {
    return <main className="newCaseShell"><header className="newCaseTop"><Link href="/cases" className="newCaseWordmark">SFI</Link><SessionControls /></header><section className="newCaseAccess"><span>WORK SPACE</span><h1>Authentication is required.</h1><p>The authenticated identity determines which projects, cases, evidence and memory are visible or mutable.</p><SessionControls /></section></main>;
  }

  return <main className="newCaseShell">
    <header className="newCaseTop"><div className="newCaseIdentity"><Link href="/cases" className="newCaseWordmark">SFI</Link><div><strong>NEW WORK OBJECT</strong><small>Project / Attractor or Case</small></div></div><div className="newCaseTopActions"><Link href="/cases">BACK TO CASES</Link><SessionControls /></div></header>

    <section className="newCaseFrame">
      <div className="newCaseIntro"><span>DECLARE → OBSERVE → CONTRAST → RETURN</span><h1>What should SFI follow?</h1><p>A Project begins with a declared target state and trajectory. A Case begins with a bounded problem, system or phenomenon that requires observation.</p></div>

      <div className="newCaseMode" role="tablist" aria-label="Work object type"><button type="button" className={mode === 'PROJECT' ? 'active' : ''} onClick={() => setMode('PROJECT')}><strong>PROJECT / ATTRACTOR</strong><span>A declared target state and its trajectory are followed over time.</span></button><button type="button" className={mode === 'CASE' ? 'active' : ''} onClick={() => setMode('CASE')}><strong>CASE</strong><span>A bounded problem is observed, reconstructed or resolved.</span></button></div>

      <form className="newCaseForm" onSubmit={submit}>
        {mode === 'PROJECT' ? <>
          <label className="newCaseWide"><span>What do you want to achieve?</span><textarea required maxLength={4000} rows={3} value={attractor} onChange={(event) => setAttractor(event.target.value)} placeholder="Describe the target state. SFI records it as an attractor declaration, not as evidence that the state is attainable." /></label>
          <label><span>Project name</span><input required maxLength={240} value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="e.g. Manhattan Observatory" /></label>
          <label hidden={tenants.length===1}><span>Space / organization</span><select required value={tenantId} onChange={(event) => setTenantId(event.target.value)}><option value="">Select…</option>{tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{String(tenant.name ?? tenant.tenantKey ?? tenant.id)}</option>)}</select></label>
          <details className="newCaseAdvanced newCaseWide"><summary>Add context (optional)</summary><label><span>Initial context · optional</span><textarea maxLength={4000} rows={4} value={projectContext} onChange={(event) => setProjectContext(event.target.value)} placeholder="Current conditions, preserved constraints and known limitations enter as declaration/context, not verified fact." /></label></details>
          <div className="newCaseAuthority newCaseWide"><strong>What SFI will do next</strong><p>It will persist the Project, declared target and trajectory references. The target is not yet an observed attractor or validated trajectory. Cases, observations, evidence, hypotheses, perturbations and RETURN can be linked later without losing prior state.</p></div>
        </> : <>
          <label className="newCaseWide"><span>What do you want SFI to investigate?</span><textarea rows={3} required maxLength={1000} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="e.g. why a certification loses validity after normal changes" /></label>
          <details className="newCaseAdvanced newCaseWide"><summary>Refine the question or change its scope (optional)</summary><label><span>What should SFI observe, and what is out of scope?</span><textarea maxLength={2000} rows={3} value={scope} onChange={(event) => setScope(event.target.value)} placeholder="Describe the problem in ordinary language, its boundaries and what would be useful to determine." /></label>
          <label><span>Work function</span><select value={serviceProfileId} onChange={event=>changeProfile(event.target.value)}>{SFI_SERVICE_PROFILES.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <label><span>What are we observing?</span><select required value={subjectType} onChange={event=>setSubjectType(event.target.value)}><option value="">Choose system type…</option>{profile.acceptedSubjects.map(item=><option key={item} value={item}>{item.replaceAll('_',' ').toLowerCase()}</option>)}</select></label></details>
          <label className="newCaseWide"><span>Project / Attractor · required</span><select required value={projectId} onChange={(event) => setProjectId(event.target.value)}><option value="">Choose an existing attractor project</option>{projects.filter((project) => project.status === 'ACTIVE').map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <details className="newCaseAdvanced newCaseWide"><summary>Advanced options</summary><div className="newCaseAdvancedGrid"><p>Required sources: {profile.requiredSources.join(' · ')}</p><label><span>Temporal mode</span><select value={temporalMode} onChange={(event) => setTemporalMode(event.target.value as SfiTemporalMode)}>{profile.temporalPolicy.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label><span>Temporal basis</span><select value={temporalBasis} onChange={(event) => setTemporalBasis(event.target.value as SfiTemporalBasis)}>{TEMPORAL_BASES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label><span>Knowledge cutoff</span><input required type="datetime-local" value={cutoffLocal} onChange={(event) => setCutoffLocal(event.target.value)} /></label>{(temporalMode==='PROJECTIVE'||temporalBasis==='PROJECTED_TIME')&&<label><span>Projection horizon</span><input required type="datetime-local" value={horizonLocal} onChange={event=>setHorizonLocal(event.target.value)}/></label>}<label><span>Timezone</span><input required maxLength={120} value={timezone} onChange={(event) => setTimezone(event.target.value)} /></label></div></details>
          {!subjectType&&<p role="alert" className="newCaseWide">Choose a system type in Refine the question to use this specialist function.</p>}<div className="newCaseAuthority newCaseWide"><strong>Next step</strong><p>The question is saved exactly as declared, initially as unclassified custom research unless you choose a specialist function. SFI must establish the system boundary and required evidence before drawing conclusions.</p></div>
        </>}

        {declaration.trim()&&<div className="newCaseAuthority newCaseWide"><strong>Initial reading · proposed, not verified</strong><p>{intake.caseClass.toLowerCase().replaceAll('_',' ')}{intake.missingContext.some(key=>clarificationLabels[key])?' · SFI still needs to resolve:':''}</p>{intake.missingContext.filter(key=>clarificationLabels[key]).length>0&&<ul>{intake.missingContext.filter(key=>clarificationLabels[key]).map(key=><li key={key}>{clarificationLabels[key]}</li>)}</ul>}<small>These are preliminary questions, not additional required form fields. Observation may resolve them.</small></div>}
        {error && <div className="newCaseError newCaseWide" role="alert">{error}</div>}
        <div className="newCaseSubmit newCaseWide"><Link href="/cases">CANCEL</Link><button type="submit" disabled={submitting || (mode === 'PROJECT' ? !attractor.trim() || !projectName.trim() || !tenantId : !subject.trim() || !subjectType || !projectId)}>{submitting ? 'PERSISTING…' : mode === 'PROJECT' ? 'CREATE PROJECT / ATTRACTOR' : 'CREATE CASE'}</button></div>
      </form>
    </section>
  </main>;
}
