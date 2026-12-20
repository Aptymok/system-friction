import { NextResponse } from 'next/server';
import { getWorldVectorToday } from '@/world/vector/readModel';
import { persistWorldVectorObservation } from '@/world/vector/persistence';
import { AccessDeniedError, requireFounder } from '@/root/system/access/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const shouldPersist = url.searchParams.get('persist') === 'true';
  if (shouldPersist) {
    try {
      await requireFounder();
    } catch (error) {
      if (error instanceof AccessDeniedError) {
        return NextResponse.json({ ok: false, error: error.code }, { status: error.status, headers: { 'Cache-Control': 'no-store' } });
      }
      throw error;
    }
  }
  const data = await getWorldVectorToday();
  const persistence = shouldPersist
    ? await persistWorldVectorObservation({
      observation: data.observation,
      cycleRange: data.cycle_range,
    })
    : data.persistence;

  return NextResponse.json({
    ok: true,
    mode: shouldPersist ? 'read_write' : 'read_only',
    data: {
      ...data,
      persistence,
    },
  });
}
