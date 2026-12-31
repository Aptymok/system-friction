import 'server-only';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { readInstitutionalRunHealth, readScheduledInstitutionalHealth } from '@/core/continuity/institutionalRunHealth';

// Called only after requireFounderPage('/root') by the existing server page.
// The shared heartbeat contract keeps this notice and operational escalation consistent.
export async function readRootLandingInstitutionalHealth() {
  const cutoff = new Date().toISOString();
  try {
    return await readScheduledInstitutionalHealth(createServiceSupabaseClient(), cutoff);
  } catch {
    // A missing primary configuration is not an empty run history or evidence of failure.
    return readInstitutionalRunHealth(cutoff, async () => { throw new Error('primary_read_unavailable'); });
  }
}
