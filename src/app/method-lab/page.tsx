import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';
import { redirect } from 'next/navigation';
import './labInstitutional.css';
import { MethodLabNativeHub } from '@/lab/ui/MethodLabNativeHub';
import { LabCreateDialog } from '@/lab/ui/LabCreateDialog';
import { MethodLabResearchReview } from '@/lab/ui/MethodLabResearchReview';
import { readMethodLabResearchState } from '@/lab/researchObjects';
import { SFI_CANONICAL_OBJECT_REGISTRY, canonicalPublicationDisposition } from '@/core/discovery/canonicalObjectRegistry';
import { PersonalCognitiveLabWorkspace } from '@/lab/ui/PersonalCognitiveLabWorkspace';
import { MethodLabExperimentWorkbench } from '@/lab/ui/MethodLabExperimentWorkbench';
import { readInstitutionalMethodInventory } from '@/core/institutional/resolvedDevelopmentRegistry';
import { readMethodLabState } from '@/lab/readModel';
import { readMihmOperationalShadow, readMihmRegistryInventory } from '@/methods/mihm/operationalShadowRead';
import { readHypothesisConditionalBranches } from '@/world/observatory/hypothesisConditionalBranches';
import { HypothesisConditionalLab } from '@/world/ui/HypothesisConditionalLab';
import { ENOE_GEOGRAPHIES } from '@/world/observatory/inegiNationalField';
import { readMethodLabEvidenceOptions } from '@/lab/readHubEvidence';
import { readInstitutionalEvidenceInventory } from '@/memory/evidence/readInstitutionalEvidenceInventory';
import { InstitutionalEvidenceInventory } from '@/root/ui/InstitutionalEvidenceInventory';
import { getCognitiveLabSession, listCognitiveLabSessions } from '@/lab/personal/service';
import { canObserveRoot, isRootUser } from '@/integrations/server/productionBackend';
import { hasVerifiedEmail } from '@/root/system/access/founderAuthority';
import { AccessDeniedError, requireUserProfile } from '@/root/system/access/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = { robots: { index: false, follow: false, nocache: true } };

type Row = Record<string, unknown>;

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

export default async function MethodLabPage() {
  let account: Awaited<ReturnType<typeof requireUserProfile>>;
  try {
    account = await requireUserProfile();
  } catch (error) {
    if (error instanceof AccessDeniedError && error.status === 401) redirect('/login?next=%2Fmethod-lab');
    redirect('/unauthorized');
  }

  const role = String(account.profile.role || '').toLowerCase();
  const institutional = Boolean(account.member) || role === 'root' || role === 'system';
  const isRoot = isRootUser(role, account.user.email, hasVerifiedEmail(account.user));

  // Reuse the identity already verified for this request. A second independent
  // auth-provider resolution here could disagree transiently with the first one
  // and redirect an authenticated founder/member back to /login mid-navigation.
  if (!canObserveRoot(role, account.user.email, hasVerifiedEmail(account.user))) {
    redirect('/unauthorized');
  }

  if (!institutional) return (
    <>
      <header className="sfi-lab-page-head"><small>Method Lab · Personal workspace</small><h1>Research and records</h1><p>Review recorded research. Starting an experiment is optional.</p></header>
      <PersonalCognitiveLabWorkspace />
      <div className="sfi-lab-create-row"><LabCreateDialog label="Register an experiment"><MethodLabExperimentWorkbench /></LabCreateDialog></div>
    </>
  );

  const methodologyInventory = isRoot ? readInstitutionalMethodInventory() : null;
  const mihmShadow = isRoot
    ? await readMihmOperationalShadow().catch(() => ({
        ok: false as const,
        status: 'SOURCE_UNAVAILABLE' as const,
        observations: [],
      }))
    : null;
  const mihmRegistries = isRoot
    ? await readMihmRegistryInventory().catch(() => null)
    : null;

  const [state, sessions, evidence, conditional, inventory, research] = await Promise.all([
    readMethodLabState(),
    listCognitiveLabSessions(18),
    readMethodLabEvidenceOptions(120),
    readHypothesisConditionalBranches().then(model=>({model,error:null})).catch(error=>({model:null,error:error instanceof Error?error.message:'CONDITIONAL_HYPOTHESIS_READ_FAILED'})),
    readInstitutionalEvidenceInventory(12),
    readMethodLabResearchState(),
  ]);

  // Link only explicitly public canonical records; never project private Method Lab data into Repository.
  const publicRepositoryObjects = SFI_CANONICAL_OBJECT_REGISTRY
    .filter(record => canonicalPublicationDisposition(record).disposition === 'PUBLISH')
    .map(record => ({ id: record.id, slug: record.slug, title: record.title }));

  const sessionViews = await Promise.all((sessions as Row[]).map(async (session) => {
    const id = text(session.id);
    let eventCount = 0;
    let analysisCount = 0;
    if (id) {
      try {
        const detail = await getCognitiveLabSession(id);
        eventCount = detail.events.length;
        analysisCount = detail.analyses.length;
      } catch {
        // A degraded detail read must not hide the session from the Lab.
      }
    }
    return {
      id,
      sessionKey: text(session.session_key),
      title: text(session.title),
      objective: text(session.objective),
      condition: text(session.condition),
      status: text(session.status),
      startedAt: text(session.started_at) || null,
      endedAt: text(session.ended_at) || null,
      eventCount,
      analysisCount,
    };
  }));

  return (
    <>
      <header className="sfi-lab-page-head">
        <small>METHOD LAB · INSTITUTIONAL WORKSPACE</small>
        <h1>Research and experiment records</h1>
        <p>Choose a study to examine its findings, sources, provenance and limitations. You do not need to create a study to read one. Public research and methods are presented separately in the <a href={SFI_RESEARCH_HUB.programme} rel="noreferrer">Research Hub · Method Lab Program ↗</a>. This authenticated workspace remains the operational record.</p>
        <div className="sfi-lab-page-facts"><span>{research.objects.length} registered records</span><span>{evidence.options.length} references in the queried inventory</span><span>{research.warnings.length} warnings</span></div>
      </header>
      <MethodLabResearchReview research={research} evidenceInventory={evidence.options} publicRepositoryObjects={publicRepositoryObjects} />
      <div className="sfi-lab-create-row">
        <LabCreateDialog label="Start a study">
          <PersonalCognitiveLabWorkspace intakeOnly />
        </LabCreateDialog>
        <LabCreateDialog label="Register an experiment">
          <MethodLabExperimentWorkbench />
        </LabCreateDialog>
      </div>
      <details style={{maxWidth:1500,margin:'18px auto',padding:'14px 20px',border:'1px solid rgba(104,170,230,.15)',borderRadius:12,color:'#e7edf0'}}>
        <summary style={{cursor:'pointer'}}>Evidence inventory</summary>
        <InstitutionalEvidenceInventory inventory={inventory} context="METHOD_LAB" />
      </details>

      <details className="sfi-lab-operations">
        <summary>Advanced work · Protocols, sessions, hypotheses and records</summary>
        <MethodLabNativeHub
        initialState={state}
        initialSessions={sessionViews}
        evidenceOptions={evidence.options}
        evidenceWarnings={evidence.warnings}
        economicGeographies={ENOE_GEOGRAPHIES}
      />
      {conditional.model ? <HypothesisConditionalLab model={conditional.model} context="METHOD_LAB" />
        : <section role="status">Hypothesis conditional laboratory unavailable: {conditional.error}. No conditional branches have been inferred.</section>}
      </details>
      {methodologyInventory && <details className="sfi-lab-operations">
        <summary>Institutional methods and developments · {methodologyInventory.developments.length} registered developments</summary>
        <section className="mlh-section" aria-label="Institutional method inventory">
          <p>{methodologyInventory.boundary}</p>
          <p>Every empirical instrument claim requires identifiability and independent calibration review through the Method Lab Grounding contract. No registered development, protocol or source inventory entry implies prior calibration; unassessed stays unassessed.</p>
          <ul>{methodologyInventory.developments.map(item => <li key={item.id}>
            <strong>{item.name}</strong> · {item.classification} · Declared {item.state} · {item.nextGate} · {item.identificationAdmission.status}
          </li>)}</ul>
          <h3>MIHM instruments</h3>
          <ul>{methodologyInventory.mihm.map(item => <li key={item.id}><details><summary>{item.label} · {item.version} · {item.status} · {item.source} · {item.identificationAdmission.status}</summary>
            <p>{item.measurementPlan.scientificStatus} · {item.measurementPlan.measurand}</p>
            <p>Independent reference: {item.measurementPlan.reference}</p>
            <p>Controls: {item.measurementPlan.control}</p>
            <p>Error policy: {item.measurementPlan.errorPolicy}</p>
            <p>Identifiability: {item.measurementPlan.identifiability}</p>
            <p>Abstain when: {item.measurementPlan.abstention}</p>
          </details></li>)}</ul>
          <p>Phi: {methodologyInventory.phiSymbols.join(', ')}</p>
          <h3>Method Lab contracts</h3>
          <ul>{methodologyInventory.lab.map(item => <li key={item.id}>{item.label} · {item.version} · {item.status} · Maximum validation level: {item.maximumValidationLevel} · {item.identificationAdmission.status}</li>)}</ul>
          <h3>MOP-S protocols</h3>
          <ul>{methodologyInventory.mops.map(item => <li key={item.id}>{item.label} · {item.version} · {item.status} · {item.identificationAdmission.status}</li>)}</ul>
          <h3>Additional sources and unresolved contracts</h3>
          <ul>{methodologyInventory.additionalRefs.map(item => <li key={item.id}>{item.label} · {item.status} · {item.source} · {item.identificationAdmission.status}</li>)}</ul>
          <p>Reality Passport stages: {methodologyInventory.realityPassportStages.join(' → ')}</p>
        </section>
      </details>}
      <details className="sfi-lab-operations">
        <summary>MIHM diagnostics · Observations and records</summary>
        {mihmShadow ? (
        <section aria-label="MIHM operational shadow audit" className="mlh-section">
          <header className="mlh-section-head">
            <h2>MIHM · Recorded operational observations</h2>
          </header>
          <p>
            Status: <strong>{mihmShadow.status}</strong>. Source: institutional event record.
            This is a read-only view. It does not trigger proposals or predictions.
          </p>
          {mihmShadow.observations.length === 0 ? (
            <p>{mihmShadow.ok
              ? 'The queried record contains no observations for this contract. Operational success is not established.'
              : 'The institutional record could not be read; absence of events is not inferred.'}</p>
          ) : (
            <ul>
              {mihmShadow.observations.map((item) => (
                <li key={item.eventId}>
                  <strong>{item.readback}</strong>
                  {' · '}Event {item.eventId}
                  {' · '}Date {item.occurredAt ?? 'unknown'}
                  {' · '}Processed {item.processed ?? 'unknown'}
                  {' · '}Stages {item.stages.map((stage) => stage.stage ?? 'unknown').join(', ') || 'no result'}
                </li>
              ))}
            </ul>
          )}
          {mihmRegistries ? (
            <div>
              <h3>Recorded institutional data</h3>
              <ul>
                {mihmRegistries.counts.map((entry) => (
                  <li key={entry.table}>
                    {entry.table}: {entry.status === 'OBSERVED' ? entry.count : 'UNKNOWN'}
                  </li>
                ))}
              </ul>
              <p>The existence of records does not certify effectiveness, causality or empirical validation.</p>
            </div>
          ) : null}
          <p>Scope: the latest 25 observations. This does not certify a prospective prediction, counterfactual or independent result.</p>
        </section>
      ) : null}
      </details>
    </>
  );
}
