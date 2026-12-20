import { createServiceSupabaseClient } from '@/integrations/supabase/server';

type AnyRecord = Record<string, any>;

const EMPTY_STATE = {
  perturbations: [],
  capabilityChecks: [],
  ledgerEntries: [],
  mediaAssets: [],
  outcomes: [],
  lessons: [],
};

export async function readSfiExecutionState(caseId: string) {
  try {
    const supabase = createServiceSupabaseClient();

    const [perturbations, capabilityChecks, ledgerEntries, mediaAssets, outcomes, lessons] =
      await Promise.all([
        supabase.from('sfi_field_perturbations').select('*').eq('case_id', caseId).order('created_at', { ascending: false }),
        supabase.from('sfi_capability_checks').select('*').eq('case_id', caseId).order('created_at', { ascending: false }),
        supabase.from('sfi_execution_ledger').select('*').eq('case_id', caseId).order('created_at', { ascending: false }),
        supabase.from('sfi_media_assets').select('*').eq('case_id', caseId).order('created_at', { ascending: false }),
        supabase.from('sfi_outcomes').select('*').eq('case_id', caseId).order('created_at', { ascending: false }),
        supabase.from('sfi_lessons').select('*').eq('case_id', caseId).order('created_at', { ascending: false }),
      ]);

    const firstError =
      perturbations.error ||
      capabilityChecks.error ||
      ledgerEntries.error ||
      mediaAssets.error ||
      outcomes.error ||
      lessons.error;

    if (firstError) throw firstError;

    return {
      ok: true,
      perturbations: perturbations.data ?? [],
      capabilityChecks: capabilityChecks.data ?? [],
      ledgerEntries: ledgerEntries.data ?? [],
      mediaAssets: mediaAssets.data ?? [],
      outcomes: outcomes.data ?? [],
      lessons: lessons.data ?? [],
    };
  } catch (error) {
    console.error('[readSfiExecutionState]', error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'execution_state_failed',
      ...EMPTY_STATE,
    };
  }
}

export async function persistSfiMediaAssets(input: {
  case_id?: string;
  provider?: string;
  prompt?: string;
  media?: AnyRecord;
}) {
  const caseId = input.case_id || 'SFI-OP-001';
  const assets = input.media?.assets ?? {};
  const assetTypes = ['image', 'video', 'audio', 'markdown', 'json'] as const;

  const media_asset_ids: string[] = [];
  let all_persisted = true;

  try {
    const supabase = createServiceSupabaseClient();

    for (const assetType of assetTypes) {
      const asset = assets[assetType];
      if (!asset?.url) continue;

      const result = await supabase
        .from('sfi_media_assets')
        .insert({
          case_id: caseId,
          provider_used: asset.provider_used ?? input.media?.provider_used ?? input.provider ?? 'unknown',
          fallback_used: Boolean(asset.fallback_used ?? input.media?.fallback_used ?? false),
          asset_type: assetType,
          file_url: asset.url,
          file_path: asset.filePath ?? asset.file ?? null,
          prompt: asset.prompt ?? input.prompt ?? null,
          source_pipeline: { render: true, timestamp: new Date().toISOString() },
        })
        .select('id')
        .single();

      if (result.error) {
        console.error(`[persistMedia] Failed to insert ${assetType}:`, result.error);
        all_persisted = false;
      } else {
        media_asset_ids.push(result.data.id);
      }
    }

    return { supabaseOk: all_persisted, media_asset_ids, all_persisted };
  } catch (error) {
    console.error('[persistMedia] Caught error:', error);
    return {
      supabaseOk: false,
      media_asset_ids,
      all_persisted: false,
      error: error instanceof Error ? error.message : 'media_asset_persistence_failed',
    };
  }
}