export type AudioRightsState = 'UNKNOWN' | 'OBSERVATION_ONLY' | 'EXECUTION_ALLOWED' | 'DERIVATIVE_ALLOWED' | 'PUBLICATION_ALLOWED' | 'RESTRICTED';
export type InstrumentQualityState = 'TEST' | 'REHEARSAL' | 'PRODUCTION';
export type SfiInstrumentManifest = {
  id: string; name: string; family: string; origin: string; engine: 'sfz'; packageRef: string; packageHash: string; license: string;
  rightsStatus: AudioRightsState; rangeLow: number; rangeHigh: number; articulations: string[]; velocityLayers: number; roundRobins: number;
  sampleRate: number; qualityState: InstrumentQualityState; culturalProfiles: string[]; version: string; verifiedAt: string | null;
};
export type AudioPerformanceEvent = { id: string; bar: number; startSeconds: number; durationSeconds: number; midiNote: number; velocity: number; articulation: string; microtimingMs?: number };
export type AudioPerformancePart = { instrumentId: string; role: string; gainDb?: number; pan?: number; events: AudioPerformanceEvent[] };
export type AudioPerformance = { contract: 'SFI-AUDIO-PERFORMANCE-1.0'; bpm: number; meter: [number, number]; key: string; culturalProfile: string; parts: AudioPerformancePart[]; provenance: { epistemicClass: 'DECLARED' | 'DERIVED' | 'INFERRED'; sourceRefs: string[] } };
export type MaterialProductionMode = 'VOICE_MUSICALIZE' | 'MASTER_ADJUST';
export type MaterialProductionReceipt = {
  contract: 'SFI-MATERIAL-AUDIO-EXECUTION-1.1'; runId: string; mode: MaterialProductionMode; source: { ref: string; sha256: string };
  instruments: Array<{ id: string; packageRef: string; packageHash: string; rightsStatus: AudioRightsState }>;
  effectiveParameters: { bpm: number | null; key: string | null; culturalProfile: string | null };
  performanceHash: string; adapter: { id: 'SFI-SFZ-RENDER-1.0' | 'SFI-FFMPEG-MASTER-1.0'; ffmpeg: string };
  outputs: Array<{ kind: 'stem' | 'mix' | 'master'; ref: string; sha256: string }>;
  startedAt: string; finishedAt: string; cleanupState: 'PASS' | 'FAIL'; rightsAssertions: string[]; lineage: string[]; executionState: 'GENERATED' | 'COMPLETED' | 'FAILED'; returnRequired: false; returnState: 'NOT_OBSERVED'; outputVerification?: { method: 'STORED_SHA256_READBACK'; sha256: string };
};


export function verifyMaterialOutputCompletion(expected: string, observed: string) {
  const normalize=(value:string)=>value.replace(/^sha256:/i,'').toLowerCase();
  const digest=normalize(expected);
  if(!/^[0-9a-f]{64}$/.test(digest)||normalize(observed)!==digest)throw new Error('MATERIAL_OUTPUT_HASH_MISMATCH');
  return {executionState:'COMPLETED' as const,returnRequired:false as const,returnState:'NOT_OBSERVED' as const,
    outputVerification:{method:'STORED_SHA256_READBACK' as const,sha256:digest}};
}
