import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, requireFounder } from '@/root/system/access/server';
import { studioApiAccessError } from '@/studio/production/studioApiAuth';
import { readStudioProductionState } from '@/studio/production/studioProductionAdapter';
import { scopeStudioStateForMember } from '@/studio/production/scopeStudioStateForMember';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { user } = await requireAuthenticatedUser();
    const objectId = new URL(request.url).searchParams.get('objectId');
    let isFounder = false;
    try {
      await requireFounder();
      isFounder = true;
    } catch {
      isFounder = false;
    }

    const rawState = await readStudioProductionState({
      ownerId: user.id,
      includeLegacy: isFounder,
      objectId,
    });
    const state = isFounder ? rawState : scopeStudioStateForMember(rawState);
    return NextResponse.json({ ok: true, state });
  } catch (error) {
    return studioApiAccessError(error);
  }
}
