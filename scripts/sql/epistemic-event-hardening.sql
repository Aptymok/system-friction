-- SFI-EPISTEMIC-MISSING-CONFIDENCE-APPEND-ONLY-1.0
-- Preserve historical values; missing confidence is NULL prospectively.
ALTER TABLE public.epistemic_events
  ALTER COLUMN confidence DROP DEFAULT,
  ALTER COLUMN confidence DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.sfi_append_epistemic_event_v2(
  p_event_id text, p_event_name text, p_logbook_id text, p_epistemic_class text,
  p_schema_version text, p_source jsonb, p_actor_id text, p_node_id uuid,
  p_confidence numeric, p_payload jsonb, p_checksum text, p_lineage text[],
  p_uncertainty text, p_occurred_at timestamptz, p_canonical_attributes jsonb,
  p_canonical_utf8 text, p_receipt_only boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_prev text;
  v_event_hash text;
  v_row public.epistemic_events%ROWTYPE;
BEGIN
  IF p_logbook_id IS NULL OR length(p_logbook_id) = 0 THEN RAISE EXCEPTION 'SFI_LOGBOOK_ID_REQUIRED'; END IF;
  IF p_event_id IS NULL OR length(p_event_id) = 0 THEN RAISE EXCEPTION 'SFI_EVENT_ID_REQUIRED'; END IF;
  IF p_payload IS NULL OR p_canonical_attributes IS NULL OR p_source IS NULL THEN RAISE EXCEPTION 'SFI_EVENT_MATERIAL_REQUIRED'; END IF;
  IF p_confidence IS NOT NULL AND (p_confidence < 0 OR p_confidence > 1) THEN RAISE EXCEPTION 'SFI_CONFIDENCE_OUT_OF_RANGE'; END IF;
  IF NOT (p_canonical_attributes ? 'confidence') THEN RAISE EXCEPTION 'SFI_CONFIDENCE_STATE_REQUIRED'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('SFI-EPISTEMIC-LEDGER:' || p_logbook_id, 0));
  SELECT hash_self INTO v_prev FROM public.epistemic_events WHERE logbook_id = p_logbook_id ORDER BY sequence DESC LIMIT 1;

  IF p_canonical_attributes->>'hashPrev' IS DISTINCT FROM v_prev THEN RAISE EXCEPTION 'SFI_EPIS_HEAD_STALE_RETRY'; END IF;
  IF p_canonical_attributes->>'checksum' IS DISTINCT FROM p_checksum THEN RAISE EXCEPTION 'SFI_EPIS_CHECKSUM_MISMATCH'; END IF;
  IF p_canonical_attributes->>'eventId' IS DISTINCT FROM p_event_id
    OR p_canonical_attributes->>'eventName' IS DISTINCT FROM p_event_name
    OR p_canonical_attributes->>'logbookId' IS DISTINCT FROM p_logbook_id
    OR p_canonical_attributes->>'epistemicClass' IS DISTINCT FROM p_epistemic_class
    OR p_canonical_attributes->>'schemaVersion' IS DISTINCT FROM p_schema_version
    OR p_canonical_attributes->>'occurredAt' IS DISTINCT FROM to_char(p_occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    OR (p_canonical_attributes->'source') IS DISTINCT FROM p_source
    OR (p_canonical_attributes->'payload') IS DISTINCT FROM p_payload
    OR (p_canonical_attributes->'lineage') IS DISTINCT FROM to_jsonb(p_lineage)
    OR (p_canonical_attributes->>'confidence')::numeric IS DISTINCT FROM p_confidence
    OR p_canonical_attributes->>'uncertainty' IS DISTINCT FROM p_uncertainty
  THEN RAISE EXCEPTION 'SFI_EPIS_CANONICAL_MATERIAL_MISMATCH'; END IF;

  IF p_canonical_attributes ? '__canonical_utf8' OR p_canonical_utf8 IS NULL THEN RAISE EXCEPTION 'SFI_EPIS_CANONICAL_SERIALIZATION_REQUIRED'; END IF;
  IF p_canonical_utf8::jsonb IS DISTINCT FROM p_canonical_attributes THEN RAISE EXCEPTION 'SFI_EPIS_CANONICAL_SERIALIZATION_MISMATCH'; END IF;
  v_event_hash := encode(digest(convert_to(p_canonical_utf8, 'UTF8'), 'sha256'), 'hex');

  INSERT INTO public.epistemic_events (
    event_id,event_name,logbook_id,epistemic_class,schema_version,source,actor_id,node_id,
    confidence,payload,checksum,lineage,uncertainty,occurred_at,hash_prev,hash_self
  ) VALUES (
    p_event_id,p_event_name,p_logbook_id,p_epistemic_class,p_schema_version,p_source,p_actor_id,p_node_id,
    p_confidence,p_payload,p_checksum,p_lineage,p_uncertainty,p_occurred_at,v_prev,v_event_hash
  ) RETURNING * INTO v_row;

  RETURN CASE WHEN p_receipt_only THEN
    jsonb_build_object('id',v_row.id,'event_id',v_row.event_id,'event_name',v_row.event_name,
      'logbook_id',v_row.logbook_id,'epistemic_class',v_row.epistemic_class,
      'occurred_at',v_row.occurred_at,'sequence',v_row.sequence,'hash_self',v_row.hash_self)
    ELSE to_jsonb(v_row) END;
END;
$$;

CREATE OR REPLACE FUNCTION public.sfi_reject_epistemic_event_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'SFI_EPISTEMIC_EVENTS_APPEND_ONLY' USING ERRCODE = '55000';
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.sfi_reject_epistemic_event_mutation() FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS epistemic_events_append_only_row_guard ON public.epistemic_events;
CREATE TRIGGER epistemic_events_append_only_row_guard BEFORE UPDATE OR DELETE ON public.epistemic_events
  FOR EACH ROW EXECUTE FUNCTION public.sfi_reject_epistemic_event_mutation();
DROP TRIGGER IF EXISTS epistemic_events_append_only_truncate_guard ON public.epistemic_events;
CREATE TRIGGER epistemic_events_append_only_truncate_guard BEFORE TRUNCATE ON public.epistemic_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.sfi_reject_epistemic_event_mutation();

REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public.epistemic_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.epistemic_events TO service_role;
COMMENT ON COLUMN public.epistemic_events.confidence IS 'Nullable 0..1. NULL means unassessed; explicit zero remains zero. Historical values are not rewritten.';
COMMENT ON TABLE public.epistemic_events IS 'Append-only epistemic event history. Updates, deletes and truncation are rejected by database triggers.';
