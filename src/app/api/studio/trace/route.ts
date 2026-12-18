import { NextResponse } from 'next/server';
import { authorizeStudio } from '@/lib/studio/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await authorizeStudio();
  if (!auth.ok) return auth.response;
  return NextResponse.json({
    ok: true,
    contract: 'SFI Studio Cultural Intervention Laboratory',
    stages: [
      'input_archaeology',
      'mihm_deep_evaluation',
      'world_spectrum_comparison',
      'emergence_identification',
      'projection_registry',
      'intervention_design',
      'simulation_engine',
      'implementation_console',
      'outcome_forecast',
    ],
  });
}
