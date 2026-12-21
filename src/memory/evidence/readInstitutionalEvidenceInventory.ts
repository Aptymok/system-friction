import 'server-only';

import { HISTORICAL_RECONSTRUCTION_EVENT, EVIDENCE_RECONSTRUCTION_EVENT, RECONSTRUCTION_PROGRESS_EVENT, PASSPORT_ANALYSIS_EVENT } from '@/memory/events/eventStore';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import {
  projectLedgerEvidence, projectOperationalEvent, projectRootEvidence, projectReconstruction,
  type InstitutionalEvidenceInventory,
} from './institutionalInventoryProjection';

/**
 * Read-only, bounded, institutional inventory.
 * Only safe metadata is selected; never fetch tenant case bodies, evidence payloads,
 * personal identifiers or model outputs. No source is admitted or promoted here.
 */
export async function readInstitutionalEvidenceInventory(limit = 20): Promise<InstitutionalEvidenceInventory> {
  const db = createServiceSupabaseClient();
  const bounded = Math.min(40, Math.max(1, Math.floor(Number.isFinite(limit) ? limit : 20)));
  const [root, ledger, events, rootCount, ledgerCount, eventCount] = await Promise.all([
    db.from('root_evidence_entries')
      .select('id,title,evidence_type,evidence_hash,epistemic_event_id,created_at')
      .order('created_at', { ascending: false }).limit(bounded),
    db.from('sfi_evidence_ledger')
      .select('id,source_name,evidence_kind,evidence_hash,trust_level,observed_at,created_at')
      .order('created_at', { ascending: false }).limit(bounded),
    db.from('epistemic_events')
      .select('event_id,event_name,epistemic_class,occurred_at').not('event_name','in','('+[HISTORICAL_RECONSTRUCTION_EVENT,EVIDENCE_RECONSTRUCTION_EVENT,RECONSTRUCTION_PROGRESS_EVENT,PASSPORT_ANALYSIS_EVENT].join(',')+')')
      .order('occurred_at', { ascending: false }).limit(bounded),
    db.from('root_evidence_entries').select('id', { head: true, count: 'exact' }),
    db.from('sfi_evidence_ledger').select('id', { head: true, count: 'exact' }),
    db.from('epistemic_events').select('id', { head: true, count: 'exact' }).not('event_name','in','('+[HISTORICAL_RECONSTRUCTION_EVENT,EVIDENCE_RECONSTRUCTION_EVENT,RECONSTRUCTION_PROGRESS_EVENT,PASSPORT_ANALYSIS_EVENT].join(',')+')'),
  ]);
  const warnings = [
    root.error && `root_evidence_entries: ${root.error.message}`,
    ledger.error && `sfi_evidence_ledger: ${ledger.error.message}`,
    events.error && `epistemic_events: ${events.error.message}`,
    rootCount.error && `root_evidence_count: ${rootCount.error.message}`,
    ledgerCount.error && `sfi_evidence_count: ${ledgerCount.error.message}`,
    eventCount.error && `epistemic_events_count: ${eventCount.error.message}`,
  ].filter((value): value is string => typeof value === 'string');

  const eventRefs=(events.data??[]).map(row=>String(row.event_id)).filter(Boolean);
  const sourceRefs=[...(root.data??[]),...(ledger.data??[])].map(row=>String(row.id)).filter(Boolean);
  // Select just assessment summary fields; no arbitrary source body or reconstructed values.
  const assessmentSelect='event_id,occurred_at,hash_self,kind:payload->>kind,originalEventId:payload->>originalEventId,originalRef:payload->>originalRef,originalSource:payload->>originalSource,counts:payload->counts,relatedEventRefs:payload->relatedEventRefs,relatedRefs:payload->relatedRefs';
  const [eventRecon,evidenceRecon]=await Promise.all([
    eventRefs.length?db.from('epistemic_events').select(assessmentSelect).eq('event_name',HISTORICAL_RECONSTRUCTION_EVENT).in('payload->>originalEventId',eventRefs).order('sequence',{ascending:false}).limit(bounded*2):Promise.resolve({data:[],error:null}),
    sourceRefs.length?db.from('epistemic_events').select(assessmentSelect+',fields:payload->fields').eq('event_name',EVIDENCE_RECONSTRUCTION_EVENT).in('payload->>originalRef',sourceRefs).order('sequence',{ascending:false}).limit(bounded*4):Promise.resolve({data:[],error:null}),
  ]);
  if(eventRecon.error)warnings.push('Historical event assessment read unavailable');
  if(evidenceRecon.error)warnings.push('Evidence assessment read unavailable');
  const reconstructions=new Map<string,ReturnType<typeof projectReconstruction>>();
  for(const raw of [...(eventRecon.data??[]),...(evidenceRecon.data??[])]){
    if(!raw||typeof raw!=='object')continue;
    const row=raw as Record<string,unknown>;
    const ref=String(row.originalEventId??row.originalRef??'');
    if(ref&&!reconstructions.has(ref))reconstructions.set(ref,projectReconstruction({...row,payload:row}));
  }
  const items=[
    ...(root.data??[]).map(projectRootEvidence),
    ...(ledger.data??[]).map(projectLedgerEvidence),
    ...(events.data??[]).map(projectOperationalEvent),
  ].map(item=>({...item,reconstruction:reconstructions.get(item.ref)}));
  return {
    generatedAt: new Date().toISOString(),
    totals: {
      rootEvidence: rootCount.error ? null : (rootCount.count ?? null),
      ledgerEvidence: ledgerCount.error ? null : (ledgerCount.count ?? null),
      operationalEvents: eventCount.error ? null : (eventCount.count ?? null),
    },
    items,
    sampleLimitPerSource: bounded,
    exhaustive: false,
    warnings,
    boundary: 'Read-only inventory. Event traces are not admitted evidence; ROOT capture and ledger records do not verify claims by themselves. Tenant case contents remain outside this inventory. No automatic Method Lab eligibility or canon promotion.',
  };
}
