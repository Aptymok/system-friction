import Link from 'next/link';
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
export function RootCycleNotice({ health }: { health: InstitutionalRunHealth }) {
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
  </section>;
}
