import { NextResponse } from 'next/server';
import { projectSfiInstitutionHistory } from '@/app/_shared/public/institutionHistory';

export const dynamic = 'force-dynamic';

export async function GET() {
  const reconstruction=projectSfiInstitutionHistory();
  return NextResponse.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    contract: 'SFI-INSTITUTION-HISTORY-1.0',
    epistemicClass: 'DERIVED',
    reconstructionEpistemicClass: 'DERIVED',
    epistemicBoundary: 'This collection is a documentary projection. Each milestone has its own epistemic classification; source anchors, reconstructed relationships, interpretations and unknowns do not certify the events.',
    boundary: reconstruction.boundary,
    milestones: reconstruction.milestones,
    reconstruction,
  });
}
