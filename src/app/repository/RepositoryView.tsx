import {
  SFI_DISCOVERY_CRAWLER_POLICY,
  SFI_PUBLIC_DISCOVERY_API_PATHS,
} from '@/core/discovery/crawlerPolicy';
import { discoveryExposurePlan } from '@/core/discovery/exposureProjection';
import { discoveryMachineResources } from '@/core/discovery/discoveryEmitter';
import { SFI_DISCOVERY_LIFECYCLE } from '@/core/discovery/institutionalDiscoveryMesh';
import { readPublishedRepositoryPassports } from '@/memory/repository/publicPassportProjection';
import { RepositoryConsole, type RepositoryDiscovery } from './RepositoryConsole';
import './repository.css';
import { projectPublicRepositoryObjects } from './publicRecordRoute';

export async function RepositoryView({initialObject}:{initialObject:string|null}){
  const objects=projectPublicRepositoryObjects();

  // Published snapshots may enhance public Passports. Operational/private data never does.
  const publicReadings=await readPublishedRepositoryPassports(objects.flatMap(object=>[object.id,object.slug,object.objectKey]));

  const resources=discoveryMachineResources();
  const exposure=discoveryExposurePlan();
  const discovery:RepositoryDiscovery={
    ownedMachineSurfaceCount:exposure.targets.filter((target)=>target.targetClass==='OWNED_MACHINE_SURFACE').length,
    channels:[
      {id:'HUMAN',state:'PUBLIC SURFACE',basis:'Repository is directly readable by people.'},
      {id:'SEARCH',state:SFI_DISCOVERY_CRAWLER_POLICY.searchDiscovery.state,basis:'Crawler access, index presence, retrieval and recognition have separate observation records.'},
      {id:'LLM',state:'ADDRESSABLE',basis:'Machine-readable representations exist; addressability is not observed discovery.'},
      {id:'MCP',state:'PUBLIC_READ_ONLY',basis:'Public canonical resources are exposed under read-only authority.'},
      {id:'API',state:'ALLOWLISTED_ONLY',basis:'Only explicitly public discovery APIs are eligible.'},
    ],
    lifecycle:SFI_DISCOVERY_LIFECYCLE.stages.map((stage)=>({
      id:stage.id,
      meaning:stage.meaning,
      state:stage.id==='EXPOSURE'?'AVAILABLE':'NOT OBSERVED IN THIS PUBLIC PROJECTION',
    })),
    machineLinks:[
      {label:'AI INDEX',href:resources.aiIndex},
      {label:'LLMS',href:resources.llms},
      {label:'LLMS FULL',href:resources.llmsFull},
      {label:'SITEMAP',href:resources.sitemap},
      {label:'JSON FEED',href:resources.jsonFeed},
      {label:'MCP',href:resources.mcp.endpoint},
    ],
    crawlerBots:[...SFI_DISCOVERY_CRAWLER_POLICY.searchDiscovery.bots],
    trainingReuse:SFI_DISCOVERY_CRAWLER_POLICY.modelTrainingDataReuse.state,
    publicApiPaths:[...SFI_PUBLIC_DISCOVERY_API_PATHS],
  };

  return <RepositoryConsole objects={objects} initialObject={initialObject} discovery={discovery} publicReadings={publicReadings}/>;
}
