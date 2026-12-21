import { NextResponse } from 'next/server';
import { auditRootAction, requireRootActor } from '@/root/server';
import {
  ingestInegiNationalField,
  readInegiNationalFieldConfiguration,
} from '@/world/observatory/inegiNationalField';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

type Row = Record<string, unknown>;

export async function GET() {
  const gate = await requireRootActor('national_field.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  return NextResponse.json({ ok: true, nationalField: readInegiNationalFieldConfiguration() });
}

export async function POST(request: Request) {
  const gate = await requireRootActor('national_field.ingest');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const body = await request.json().catch(() => ({})) as Row;
  const publicEnoeGeography=body.publicEnoeGeography;
  const publicWorldCountry=body.publicWorldCountry;
  if(publicWorldCountry!==undefined&&(typeof publicWorldCountry!=='string'||!publicWorldCountry.trim()||publicWorldCountry.length>100||publicEnoeGeography!==undefined))return NextResponse.json({ok:false,error:'public_world_country_invalid'},{status:400});
  if(publicEnoeGeography!==undefined&&(typeof publicEnoeGeography!=='string'||!/^(0[0-9]|[12][0-9]|3[0-2])$/.test(publicEnoeGeography)))return NextResponse.json({ok:false,error:'public_enoe_geography_invalid'},{status:400});
  try {
  const result = await ingestInegiNationalField({
    includeStates: body.includeStates === true,
    includeDenue: publicEnoeGeography===undefined&&body.includeDenue === true,
    publicEnoeGeography:publicEnoeGeography as string|undefined,
    publicWorldCountry:publicWorldCountry as string|undefined,
  });

  const audit = await auditRootAction({
    actorId: gate.ctx.user.id,
    action: 'national_field.ingest',
    target: 'world_source_observations',
    payload: {
      collected: result.collected,
      persisted: result.persisted,
      alreadyPresent: result.alreadyPresent,
      publicEnoeCoverage: result.publicEnoeCoverage,
      partialCoverage: result.partialCoverage,
      sources: result.sources,
      warningCount: result.warnings.length,
      includeStates: body.includeStates === true,
      includeDenue: publicEnoeGeography===undefined&&body.includeDenue === true,
      publicEnoeGeography:publicEnoeGeography??null,
      publicWorldCountry:publicWorldCountry??null,
      epistemicClass: result.epistemicClass,
      noAutomaticFrictionReading: result.noAutomaticFrictionReading,
      noAutomaticHypothesisPromotion: result.noAutomaticHypothesisPromotion,
    },
    request,
  });

  if (!audit.ok) return NextResponse.json(audit, { status: 500 });
  return NextResponse.json({ ok: result.ok, nationalField: result, audit }, { status: result.ok ? 200 : 503 });
  } catch(error){
    const details=error instanceof Error?error.message:String(error);
    return NextResponse.json({ok:false,error:'national_field_ingest_failed',details},{status:details.includes('COUNTRY_NOT_UNAMBIGUOUS')?400:503});
  }
}
