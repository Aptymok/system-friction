import type {KernelContext} from '../kernelContext';
import {taskGraphFromContext} from '../adaptiveTaskGraphRuntime';

export interface ProjectExecutionState {
  activeTasks:number|null;
  blockedTasks:number|null;
  dependencyCount:number|null;
  graphCompletionRatio:number|null;
  executionReadiness:null;
  governanceRequired:boolean|null;
}
export function ProjectExecutionManagerAgent<T extends Pick<KernelContext,'evidence'|'metadata'|'risks'|'opportunities'|'simulations'>>(context:T):T {
 const graph=taskGraphFromContext(context);
 const nodes=graph?.nodes.filter(n=>n.state!=='SUPERSEDED')??[];
 const blocked=nodes.filter(n=>['WAITING_EVIDENCE','WAITING_AUTHORITY','FAILED'].includes(n.state)).length;
 const state:ProjectExecutionState={activeTasks:graph?nodes.filter(n=>['PLANNED','ADMITTED','RUNNING'].includes(n.state)).length:null,
  blockedTasks:graph?blocked:null,dependencyCount:graph?graph.edges.length:null,
  graphCompletionRatio:nodes.length?nodes.filter(n=>n.state==='COMPLETED').length/nodes.length:null,
  executionReadiness:null,governanceRequired:graph?nodes.some(n=>n.humanApprovalRequired||n.state==='WAITING_AUTHORITY'):null};
 // Graph work state is not empirical evidence and simulations are not completed dependencies.
 context.metadata={...context.metadata,projectExecutionManager:{...state,executed:true,status:graph?'GRAPH_INVENTORY_ONLY':'ABSTAIN',
  boundary:'Graph completion does not establish result acceptance, project readiness, authorization to act or RETURN.',executedAt:new Date().toISOString()}};
 return context;
}
