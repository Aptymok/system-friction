import { SFI_RESEARCH_HUB } from '@/app/_shared/public/researchHubLinks';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SFI_PUBLIC_PROFILE } from '@/app/_shared/public/institutionProfile';
import { projectSfiInstitutionHistory } from '@/app/_shared/public/institutionHistory';
import './institution.css';

const profile = SFI_PUBLIC_PROFILE.institution;
const programme = SFI_PUBLIC_PROFILE.observableProgramme;

export const metadata: Metadata = {
  title: 'Institute',
  description: profile.primaryDefinition,
  alternates: { canonical: '/institution' },
};

const sections = [
  { name: 'Services', href: '/servicios', description: 'Bring a question, decision or complex system.' },
  { name: 'Research & Methods (Hub)', href: SFI_RESEARCH_HUB.home, description: 'Read the public scientific record, methods, evidence and experiments.' },
  { name: 'Publications & records', href: '/repository', description: 'Examine SFI publications and their record passports.' },
  { name: 'Observatory', href: '/observatory', description: 'Explore the world field and its recorded trajectories.' },
  { name: 'Method Lab Program', href: SFI_RESEARCH_HUB.programme, description: 'Examine registered public research questions, protocols, evidence and limitations.' },
  { name: 'Reality Chain', href: '/reality-chain', description: 'Trace evidence, authority and observed consequences.' },
  { name: 'Institutional timeline', href: '/timeline', description: 'Sign in to examine the recorded institutional history.' },
] as const;

type HistoryEntry = ReturnType<typeof projectSfiInstitutionHistory>['entries'][number];

function MilestoneList({ entries }: { entries: readonly HistoryEntry[] }) {
  return <ol className="sfiEditorialTimeline">
    {entries.map(({ milestone, passport, knowledgeTime }) => <li key={milestone.id}>
      <div className="sfiEditorialTimelineDate">
        <time dateTime={milestone.occurredAt} title={milestone.occurredAt}>{milestone.eventTimePrecision === 'DAY' ? milestone.occurredAt : new Date(milestone.occurredAt).toISOString().slice(0, 10)}</time>
        <span>{passport.epistemicState}</span>
      </div>
      <article>
        <h3>{milestone.title}</h3>
        <p>{milestone.summary}</p>
        {milestone.outcome ? <p className="sfiEditorialMetaLine">Outcome: {milestone.outcome}</p> : null}
        <p className="sfiEditorialMetaLine">
          Source: <a href={milestone.sourceUrl}>{milestone.sourceLabel} ↗</a>
          {' · Inspection recorded: '}
          {knowledgeTime.now.knownAt
            ? <time dateTime={knowledgeTime.now.knownAt}>{knowledgeTime.now.knownAt}</time>
            : 'Unknown'}
        </p>
        {milestone.documentaryRecordAt ? <p className="sfiEditorialMetaLine">Documentary record: <time dateTime={milestone.documentaryRecordAt}>{milestone.documentaryRecordAt}</time></p> : null}
        {milestone.evidence?.some(ref => ref.url !== milestone.sourceUrl) ? <ul className="sfiEditorialCitationList" aria-label="Additional evidence references">{milestone.evidence.filter(ref => ref.url !== milestone.sourceUrl).map(ref => <li key={ref.url}><a href={ref.url}>{ref.label} ↗</a></li>)}</ul> : null}
        {milestone.limitations?.length ? <p className="sfiEditorialMetaLine">Limits: {milestone.limitations}</p> : null}
        <p className="sfiEditorialMetaLine">
          Next observation: {passport.verification.nextBestObservation ?? 'Unknown'}
        </p>
      </article>
    </li>)}
  </ol>;
}

export default function InstitutionPage() {
  const history = projectSfiInstitutionHistory();
  const chronological = [...history.entries].sort((a, b) =>
    Date.parse(b.milestone.occurredAt) - Date.parse(a.milestone.occurredAt));
  const recent = chronological.slice(0, 8);
  const earlier = chronological.slice(8);
  return <main className="sfiEditorialPage" id="institution">
    <section className="sfiEditorialOpening">
      <div className="sfiEditorialPhoto" aria-hidden="true"/>
      <div className="sfiEditorialFrame" aria-hidden="true"><i/><i/><i/><i/></div>
      <div className="sfiEditorialCopy">
        <p className="sfiEditorialMetadata">SYSTEM FRICTION INSTITUTE / MEXICO</p>
        <h1>{profile.name}</h1>
        <p className="sfiEditorialTagline">{profile.tagline}</p>
        <p>{profile.primaryDefinition}</p>
        <Link href="/juan">Juan Antonio Marín Liera · Founder ↗</Link>
      </div>
    </section>

    <section className="sfiEditorialIndex sfiEditorialStatement" aria-labelledby="institution-definition-heading">
      <p className="sfiEditorialMetadata">01 / INSTITUTIONAL DEFINITION</p>
      <h2 id="institution-definition-heading">A research institute.</h2>
      <div className="sfiEditorialProse">{profile.definition.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div>
      <aside className="sfiEditorialDistinction" aria-label="SFI and SFT">
        <p className="sfiEditorialMetadata">INSTITUTE ≠ THEORY</p>
        <p>{profile.sfiSftDistinction}</p>
      </aside>
      <p className="sfiEditorialSlogan">{profile.slogan}</p>
    </section>

    <section className="sfiEditorialIndex" aria-labelledby="institution-programme-heading">
      <p className="sfiEditorialMetadata">02 / RESEARCH &amp; METHODS</p>
      <h2 id="institution-programme-heading">Method Lab Program.</h2>
      <p className="sfiEditorialLead">The Research Hub is the public scholarly face of Method Lab. Read the research questions, methodology, hypotheses, experiment results, evidence and limitations in their own public record.</p>
      <nav aria-label="Public research">
        <a href={SFI_RESEARCH_HUB.home} rel="noreferrer"><span className="sfiEditorialDot" aria-hidden="true"/><span><strong>Research &amp; Methods (Hub)</strong><small>The scientific record of the Institute.</small></span><span aria-hidden="true">↗</span></a>
        <a href={SFI_RESEARCH_HUB.programme} rel="noreferrer"><span className="sfiEditorialDot" aria-hidden="true"/><span><strong>Method Lab Program</strong><small>Research objects, editorial portfolio and chronological results.</small></span><span aria-hidden="true">↗</span></a>
        <a href={SFI_RESEARCH_HUB.methodology} rel="noreferrer"><span className="sfiEditorialDot" aria-hidden="true"/><span><strong>Methodology</strong><small>Scientific approach and reproducibility boundaries.</small></span><span aria-hidden="true">↗</span></a>
        <Link href="/method-lab"><span className="sfiEditorialDot" aria-hidden="true"/><span><strong>Method Lab workspace</strong><small>Authenticated study and experimental records; authorization required.</small></span><span aria-hidden="true">↗</span></Link>
      </nav>
      <aside className="sfiEditorialDistinction" aria-label="Historical research programme snapshot">
        <p className="sfiEditorialMetadata">HISTORICAL DOCUMENTARY SNAPSHOT</p>
        <p>Source snapshot <time dateTime={programme.asOf}>{programme.asOf}</time> · Revision <code>{programme.sourceHead.slice(0, 12)}</code> · {programme.authority}. No current production operation or external empirical validation is established by this source inventory.</p>
        <p className="sfiEditorialMetaLine"><a href={programme.programme}>Archived master programme ↗</a> · <a href={programme.queue}>Reconciliation queue ↗</a></p>
      </aside>
    </section>

    <section className="sfiEditorialIndex" aria-labelledby="institution-history-heading">
      <p className="sfiEditorialMetadata">03 / ARCHIVAL RECONSTRUCTION</p>
      <h2 id="institution-history-heading">Reconstructed public history.</h2>
      <p className="sfiEditorialLead">{history.boundary}</p>
      <div className="sfiEditorialHorizon">
        <p className="sfiEditorialMetadata">RECONSTRUCTION HORIZON / BOUNDED PUBLIC DOCUMENTARY RECORD</p>
        <div className="sfiEditorialHorizonGrid">
          <div><strong>{history.coverage.milestones}</strong><small>Represented milestones</small></div>
          <div><strong>{history.coverage.sourceInspectionTimeRecorded}</strong><small>Source inspection time recorded</small></div>
          <div><strong>{history.coverage.sourceInspectionTimeNotRecorded}</strong><small>Source inspection time unknown</small></div>
        </div>
        <p>Horizon status: <strong>{history.horizon.status}</strong>. A crossing date has {history.horizon.horizonCrossedAt ? 'been recorded in the bounded projection' : 'not been established'}. Complete institutional registry, external custody and empirical RETURN are not verified.</p>
        <p className="sfiEditorialMetaLine">Each displayed milestone is linked to a read-only Reality Passport and a knowledge-time assessment. Event dates do not establish when SFI learned the event. <Link href="/api/public/history">Structured public reconstruction ↗</Link></p>
      </div>
      <p className="sfiEditorialMetaLine">Latest documentary events first; dates shown in UTC.</p>
      <MilestoneList entries={recent}/>
      {earlier.length > 0 ? <details className="sfiEditorialHistoryDetails">
        <summary>Earlier milestones ({earlier.length})</summary>
        <MilestoneList entries={earlier}/>
      </details> : null}
    </section>

    <section className="sfiEditorialIndex" aria-label="Explore the institute">
      <p className="sfiEditorialMetadata">04 / EXPLORE</p>
      <h2>Explore the institute.</h2>
      <nav>{sections.map(section=>{
        const content=<><span className="sfiEditorialDot" aria-hidden="true"/><span><strong>{section.name}</strong><small>{section.description}</small></span><span aria-hidden="true">↗</span></>;
        return section.href.startsWith('https://')?<a href={section.href} key={section.href} rel="noreferrer">{content}</a>:<Link href={section.href} key={section.href}>{content}</Link>;
      })}</nav>
      <footer><Link href="/servicios/solicitar">Discuss a project with SFI ↗</Link><Link href="/login">Institutional access ↗</Link><Link href="/">Return to the field ↗</Link></footer>
    </section>
  </main>;
}
