import 'server-only';
import { readGovernanceRuntime } from '@/root/governance/governanceRuntime';
import { readWorldSpectContextAtCutoff } from '@/world/spect/snapshotStore';
import { bounded, dateValue, selectRows, source } from './readerSupport';

export async function readRootSystemState() {
  const [governance, world, events, audits, primary] = await Promise.all([
    bounded('governanceRuntime', () => readGovernanceRuntime(), 3200),
    selectRows({ table: 'world_vector_observations', select: 'id,cycle_id,observed_at,day_of_week,sector,status,dominant_signal,interpretation,confidence,source_snapshot_id,domain_values,dominant_sources,warnings,created_at', order: 'observed_at', limit: 1 }),
    selectRows({ table: 'epistemic_events', select: 'id,event_id,event_name,epistemic_class,confidence,source,payload,lineage,occurred_at,created_at', order: 'occurred_at', limit: 1 }),
    selectRows({ table: 'root_audit_events', select: 'id,actor_id,action,target,payload,created_at', order: 'created_at', limit: 1 }),
    readWorldSpectContextAtCutoff(new Date().toISOString()),
  ]);
  const observedAt = dateValue(world.rows[0]?.observed_at ?? events.rows[0]?.occurred_at ?? audits.rows[0]?.created_at);
  const recorded=world.rows[0];
  return source(
    {
      governance: governance.data,
      worldVector: null,
      worldPressureAdmission:'WITHHELD_NO_ADMITTED_INPUT' as const,
      worldNativeContext:primary,
      archivedWorldVector:recorded?{archiveOnly:true,id:recorded.id,cycle_id:recorded.cycle_id,source_snapshot_id:recorded.source_snapshot_id,observed_at:recorded.observed_at,created_at:recorded.created_at,recordedStatus:recorded.status,boundary:'Stored derived vector receipt only; no independently admitted pressure or verified linkage established here.'}:null,
      latestEpistemicEvent: events.rows[0] ?? null,
      latestAudit: audits.rows[0] ?? null,
      matrix: [],
    },
    'governanceRuntime + world_vector + epistemic audit',
    [governance.error, world.error, events.error, audits.error],
    observedAt,
    !governance.data && !world.rows.length,
  );
}
