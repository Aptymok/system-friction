import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/root/system/access/server';
import { studioApiAccessError } from '@/studio/production/studioApiAuth';
import { listStudioDeliverables } from '@/studio/production/studioProductionRepository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { user } = await requireAuthenticatedUser();
    const result = await listStudioDeliverables(user.id);
    return NextResponse.json(result, { status: result.ok ? 200 : result.status });
  } catch (error) {
    return studioApiAccessError(error);
  }
}
