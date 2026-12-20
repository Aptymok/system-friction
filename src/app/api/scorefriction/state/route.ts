import { NextResponse } from 'next/server';
import { requireRootViewer } from '@/root/server';
import { buildScoreFrictionScopeState } from '@/memory/amv/scopes/scorefriction/scorefrictionStateConnector';
import { publicAmvStateProjection } from '@/memory/amv/core/publicAmvStateProjection';

export const dynamic = 'force-dynamic';

export async function GET() {
  const gate = await requireRootViewer('root.scorefriction.state.read').catch(() => null);
  const state = await buildScoreFrictionScopeState();
  return NextResponse.json(gate?.ok === true ? state : publicAmvStateProjection(state), {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
