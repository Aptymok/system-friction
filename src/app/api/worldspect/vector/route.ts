import { NextResponse } from 'next/server';
import { WORLDSPECT_SOURCE_ADMISSION_CONTRACT } from '@/world/spect/source-registry';
import { readWorldSpectVectorSnapshot } from '@/world/spect/vector-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const result = await readWorldSpectVectorSnapshot();
  return NextResponse.json({...result,measurementContract:WORLDSPECT_SOURCE_ADMISSION_CONTRACT}, {
    status: 200,
    headers: { 'cache-control': 'no-store' },
  });
}
