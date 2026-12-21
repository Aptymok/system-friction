import { redirect } from 'next/navigation';
import { AccessDeniedError, requireUserProfile } from '@/root/system/access/server';
import { RealityChainWorkbench } from '@/app/_ui/sfi/RealityChainWorkbench';

export const dynamic = 'force-dynamic';
export const metadata = { title:'Reality Chain | System Friction Institute', robots:{index:false,follow:false} };

export default async function RealityChainPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const query=await searchParams;
  const target=new URLSearchParams();
  for(const key of ['case','project'])if(typeof query[key]==='string')target.set(key,query[key] as string);
  const next='/reality-chain'+(target.size?'?'+target.toString():'');
  try { await requireUserProfile(); }
  catch(error){
    if(error instanceof AccessDeniedError && error.status===401)redirect('/login?next='+encodeURIComponent(next));
    redirect('/unauthorized');
  }
  return <RealityChainWorkbench/>;
}
