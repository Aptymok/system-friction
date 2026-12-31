import Link from 'next/link';
import type { RootCaseAttentionQueue } from '@/root/readRootLandingInstitutionalHealth';
import type { InstitutionalRunHealth } from '@/core/continuity/institutionalRunHealth';

const warningLabels: Record<string,string> = {
  CPRT_B_PROVENANCE_GAP: 'Decision provenance gap (CPRT-B)',
  MEMORY_TRUNCATION_REPORTED: 'Memory scan truncation reported',
  ADAPTIVE_SCOPE_REPORTED: 'Adaptive-learning scope warning reported',
  ADDITIONAL_LIMITATIONS_RECORDED: 'Additional limitations recorded',
};
const labels: Record<InstitutionalRunHealth['condition'], string> = {
  CLOSED: 'Last scheduled cycle recorded CLOSED',
  EVIDENCE_PENDING: 'Scheduled cycle needs evidence',
  PERSISTENT_EVIDENCE_PENDING: 'Repeated scheduled cycle evidence debt',
  ESCALATED: 'Scheduled cycle requires investigation',
  NOT_OBSERVED: 'Expected scheduled receipt not observed',
  READ_UNAVAILABLE: 'Institutional run records unavailable',
  AMBIGUOUS_RECEIPTS: 'Scheduled cycle receipts ambiguous',
  NOT_CHECKED: 'Scheduled cycle not checked',
};
function utc(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Not observed';
  return new Date(value).toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}
export function RootCycleNotice({ health, caseAttention }: { health: InstitutionalRunHealth; caseAttention?: RootCaseAttentionQueue }) {
  const latest = health.latest;
  const warningCodes = latest?.warningCodes ?? [];
  const critical = ['PERSISTENT_EVIDENCE_PENDING','ESCALATED','READ_UNAVAILABLE','AMBIGUOUS_RECEIPTS'].includes(health.condition);
  const severity = health.condition === 'CLOSED' ? 'neutral' : critical ? 'critical' : 'warning';
  return <section className="rootCycleNotice" aria-label="Institutional execution notice" data-severity={severity} data-condition={health.condition}>
    <header><span>ROOT / INSTITUTIONAL RUN</span><strong>{labels[health.condition]}</strong></header>
    {latest && <p>Receipt: <b>{latest.status}</b> · {utc(latest.finishedAt ?? latest.createdAt)} <small>· {latest.receiptId}</small></p>}
    {health.previous && <p><small>Previous scheduled receipt: {health.previous.status} at {utc(health.previous.finishedAt ?? health.previous.createdAt)} · {health.previous.receiptId}</small></p>}
    {!health.previous && <p><small>Previous scheduled receipt: {health.previousObservation.replaceAll('_', ' ')}</small></p>}
    {warningCodes.length > 0 && <p><b>Recorded warning categories:</b> {warningCodes.map(code => warningLabels[code] ?? 'Unclassified warning').join(' · ')}</p>}
    {!!latest?.additionalLimitationCount && <p><small>{latest.additionalLimitationCount} additional recorded limitations not expanded here.</small></p>}
    <p><b>Next recommended action:</b> {health.nextAction}</p>
    <p><small>Expected slot: {utc(health.expectedSlot)} · Checked: {utc(health.checkedAt)} · Scheduled receipts only; closure does not establish external RETURN. {health.condition !== 'CLOSED' && 'Suggested review role: institutional runtime maintainer (no owner assigned). '}No execution promise is inferred.</small></p>
    <p><Link href="/twin/learning">Inspect cognitive evidence and learning</Link> · <Link href="/root?view=activity">Read institutional activity</Link></p>
    {caseAttention && <details className="rootCaseAttention" data-state={caseAttention.state}>
      <summary><b>Case evidence queue</b> · {caseAttention.listedCount===null?'Inventory read unavailable':`${caseAttention.items.length} inspected of ${caseAttention.listedCount} listed nonterminal cases`}
      {caseAttention.state==='PARTIAL'?' · incomplete read':''} · {caseAttention.items.filter(item=>item.humanNeeded).length} explicit custodian requests in inspected cases</summary>
      <p>Checked {utc(caseAttention.checkedAt)}. Next scheduled continuity check: {utc(caseAttention.nextCheck)}. Not a promise that every case will be processed in that slot.</p>
      <p><b>Notification delivery:</b> {caseAttention.notification&&caseAttention.notification.state!=='NO_EXTERNAL_RECEIPT'?<>{caseAttention.notification.state.replaceAll('_',' ')} · {utc(caseAttention.notification.at)} · {caseAttention.notification.caseCount} cases · {caseAttention.notification.requestCount} custodian requests. {caseAttention.notification.state==='DELIVERED'?'Recipient mail server delivery observed.':'Provider status recorded; delivery is tracked separately.'} Founder acknowledgement: awaiting observation.</>:<>Console only. No external delivery receipt or founder acknowledgement observed.</>}</p>
      {caseAttention.items.map(item=><details key={item.id} className="rootCaseAttentionItem">
        <summary><Link href={`/reality-chain?case=${encodeURIComponent(item.id)}`}>{item.subject}</Link> · {item.status} · evidence links: {item.gap.references.evidence??'unknown'} · {item.humanNeeded?'Custodian input required':'SFI to investigate'}</summary>
        <p><b>Evidence required:</b> {item.gap.missingSourceTypes?.length?item.gap.missingSourceTypes.join(' · '):item.gap.sourceReadiness.replaceAll('_',' ')}.</p>
        {item.requirements.length>0&&<ul>{item.requirements.map((r,i)=><li key={i}>{r.kind?.replaceAll('_',' ')}: {r.statement} (proposed requirement, not frozen)</li>)}</ul>}
        <p><b>SFI next:</b> {item.nextAction}</p>
        {item.tasks.sfi.map((task,i)=><p key={i}><small>SFI · {task.stage?.replaceAll('_',' ')} · {task.sourceType}: {task.action} {task.windowStart||task.windowEnd?`(${utc(task.windowStart)} – ${utc(task.windowEnd)})`:''}</small></p>)}
        {item.humanNeeded&&<><p><b>Case owner or custodian:</b> provide only the recorded input below through the existing private case intake. Do not substitute an approval or fabricate data.</p>{item.tasks.human.map((task,i)=><p key={i}>{task.sourceType??task.stage}: {task.action} {task.windowStart||task.windowEnd?`(${utc(task.windowStart)} – ${utc(task.windowEnd)})`:''}</p>)}</>}
        {!item.humanNeeded&&<p>No specific human evidence request established by the case acquisition planner; SFI must establish it before asking.</p>}
        <p><b>RETURN:</b> {item.returnAction}</p>
        <p><b>Source review:</b> {item.reviewState.replaceAll('_',' ')}{item.reviewAt?` · ${utc(item.reviewAt)} · ${item.reviewReceiptId}`:''}{item.reviewReceiptState?` · ${item.reviewReceiptState.replaceAll('_',' ')}`:''}. Attempted retrievals: {item.sourceRetrievalAttempts??'unknown'}; public query attempts: {item.publicIndexQueryAttempts??'unknown'}; public query: {item.publicIndexQueryStatus?.replaceAll('_',' ')??'unknown'}.</p>
        {item.priorReviewReceiptId&&<p><small>Prior revision receipt: {item.priorReviewReceiptId} · {utc(item.priorReviewAt)}; not a current-case result.</small></p>}
        <p><small>Observation-window end: {utc(item.declaredDeadline)}. Work deadline: not assigned. Check: {utc(item.nextCheck)} (scheduled heartbeat, not a case execution commitment). No delivery/acknowledgement or closure inferred.</small></p>
      </details>)}
      {caseAttention.failedCount!==null&&caseAttention.failedCount>0&&<p role="alert">{caseAttention.failedCount} case or receipt reads were unavailable or incomplete; no zero inferred.</p>}
    </details>}
  </section>;
}
