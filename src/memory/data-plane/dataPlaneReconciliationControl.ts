import 'server-only';

import { probePrimaryDataPlane } from '@/memory/data-plane/dataPlaneRpc';
import { describeSfiReplicationRetirement } from '@/memory/data-plane/replicationRetirementPolicy';

/**
 * Compatibility name for the former two-provider reconciliation status.
 * Replication is retired. Read one bounded primary REST probe; do not open
 * the retired continuity connection, inspect old queues, or certify parity.
 * A probe result is narrower than primary write health or database recovery.
 */
export async function readDataPlaneReconciliationStatus() {
  let primaryReadState: 'READ_CONFIRMED' | 'READ_HTTP_ERROR' | 'NOT_CONFIGURED' | 'READ_PROBE_FAILED';
  let primaryReadHttpStatus: number | null = null;
  try {
    const observed = await probePrimaryDataPlane();
    primaryReadState = observed.ok ? 'READ_CONFIRMED' : 'READ_HTTP_ERROR';
    primaryReadHttpStatus = observed.status;
  } catch (error) {
    primaryReadState = error instanceof Error && error.message === 'SFI_PRIMARY_RPC_NOT_CONFIGURED'
      ? 'NOT_CONFIGURED' : 'READ_PROBE_FAILED';
  }
  const observedAt = new Date().toISOString();
  return {
    contract: 'SFI-PRIMARY-DATA-PLANE-STATUS-1.0' as const,
    observedAt,
    replicationEnabled: false as const,
    replication: describeSfiReplicationRetirement(),
    dataPlane: {
      mode: 'PRIMARY_DECLARED_BY_POLICY' as const,
      primaryProvider: 'SUPABASE' as const,
      epoch: null,
      primaryLastOkAt: primaryReadState === 'READ_CONFIRMED' ? observedAt : null,
      primaryErrorCode: primaryReadState === 'READ_CONFIRMED' ? null : primaryReadState,
      primaryMirrorCertified: null,
      primaryMirrorRecordedCertified: null,
      primaryMirrorCertificateReason: 'NOT_APPLICABLE_REPLICATION_RETIRED' as const,
      primaryMirrorVerifiedAt: null,
      primaryMirrorBacklog: null,
    },
    primaryRead: {
      state: primaryReadState,
      httpStatus: primaryReadHttpStatus,
      scope: 'BOUNDED_PRIMARY_PROFILE_SELECT' as const,
      boundary: 'HTTP outcome of the existing primary read probe only; does not establish all tables, writes, capacity or recovery.',
    },
    primaryWriteState: 'NOT_TESTED' as const,
    continuityProbeState: 'NOT_PERFORMED' as const,
    legacyReplicationState: 'RETIRED_NOT_QUERIED' as const,
    journal: null,
    primaryOutbox: null,
    primaryMirrorCertificate: null,
    primaryOutboxError: null,
    safeRecoveryEligible: false as const,
    blocker: 'SFI_REPLICATION_RETIRED_BY_FOUNDER' as const,
    scheduling: null,
    boundary: 'This is an observed status response, not a healthy-primary assertion. No cross-provider mirroring, journal replay, backlog drain, parity certificate, forced failover, credential change, or write.',
  };
}

/**
 * Compatibility endpoint for retired replication. Does not read or write
 * either data plane: old backlogs are historical and not operational debt.
 */
export async function attemptBoundedDataPlaneReconciliation(maxTransactions: number) {
  void maxTransactions;
  return {ok:false as const,attempted:false as const,
    outcome:'SFI_REPLICATION_RETIRED_BY_FOUNDER' as const,
    replicationEnabled:false as const,
    primaryMirror:null,authoritySupersession:null,before:null,after:null,
    forcedFailover:false as const};
}
