import { NextResponse } from 'next/server';
import { readInstitutionalReadiness } from '@/root/closure/readInstitutionalReadiness';
import { recordTotalProofReceipt } from '@/root/closure/totalProof';
import { readAgentPassports } from '@/agents/runtime/agentPassports';
import { readInstitutionalAgentComponents } from '@/agents/runtime/agentDossierRead';
import { requireRootActor, requireRootViewer } from '@/root/server';

export const dynamic='force-dynamic';
export const runtime='nodejs';

export async function GET(request?:Request){
  if(request&&new URL(request.url).searchParams.get('view')==='agent-components'){
    const gate=await requireRootActor('root.agent-components.read');
    if(!gate.ok)return NextResponse.json(gate.body,{status:gate.status,headers:{'Cache-Control':'no-store'}});
    try{
      const registry=await readAgentPassports();
      const readiness=await readInstitutionalReadiness(registry);
      return NextResponse.json({ok:true,...await readInstitutionalAgentComponents(gate.ctx.user!.id,registry,readiness)},{headers:{'Cache-Control':'no-store'}});
    }catch{return NextResponse.json({ok:false,error:'agent_components_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  const gate=await requireRootViewer('root.readiness.read');
  if(!gate.ok)return NextResponse.json(gate.body,{status:gate.status});
  try{return NextResponse.json({ok:true,readiness:await readInstitutionalReadiness()},{headers:{'Cache-Control':'no-store'}});}catch(error){return NextResponse.json({ok:false,error:'institutional_readiness_failed',details:error instanceof Error?error.message:String(error)},{status:503});}
}

export async function POST(){
  try{
    const result=await recordTotalProofReceipt();
    return NextResponse.json(result.body,{status:result.status});
  }catch(error){return NextResponse.json({ok:false,error:'total_proof_record_failed',details:error instanceof Error?error.message:String(error)},{status:503});}
}
