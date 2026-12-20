import { NextResponse } from 'next/server';
import { runStudioCulturalPipeline } from '@/studio/cultural-lab/pipeline';
import { authorizeStudio } from '@/studio/auth';
import type { StudioArtifactInput } from '@/studio/cultural-lab/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await authorizeStudio();
  if (!auth.ok) return auth.response;
  try {
    const input = (await request.json()) as StudioArtifactInput;
    const trace = await runStudioCulturalPipeline(input);
    const simulation = trace.stages.find((stage) => stage.id === 'simulation_engine');
    return NextResponse.json({ ok: true, simulation, trace });
  } catch (error) {
    console.error('[Studio Simulate] Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'error_desconocido';
    return NextResponse.json(
      { ok: false, error: errorMessage },
      { status: 500 }
    );
  }
}