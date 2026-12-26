import type {AuditRequest} from '@/core/types';
import {CognitiveTwin} from './cognitive-twin';
export {CognitiveTwin};

export async function executeAudit(request:AuditRequest){
 const seed=await CognitiveTwin.extractSeed(request.narrative??'');
 return {
  ihg:null,nti:null,ldi:null,loop_score:null,divergence:null,
  verdict:'UNASSESSED',diagnosis:seed.boundary,entities:[],pattern:null,hard_stop:false,
  proposed_action:'Read the authorized evidence and verify the operational criterion before acting.',
  assessment:seed.assessment,
 };
}
