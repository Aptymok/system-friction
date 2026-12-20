import { NextResponse } from 'next/server';
import { requireFounder } from '@/root/system/access/server';
import { studioApiAccessError } from '@/studio/production/studioApiAuth';
import { readStudioGoldState } from '@/studio/gold/studioGoldAdapter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireFounder();
    const state = await readStudioGoldState();
    return NextResponse.json({ ok: true, state });
  } catch (error) {
    return studioApiAccessError(error);
  }
}
