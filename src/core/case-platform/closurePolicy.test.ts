import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateCaseInactivity } from './closurePolicy';

test('alerts after two distinct reviews and closes after three', () => {
  const review = (cycleId: string) => ({ cycleId, result: 'unchanged' as const });
  assert.equal(evaluateCaseInactivity([review('a'), review('a'), review('b')]).action, 'alert');
  assert.equal(evaluateCaseInactivity([review('a'), review('b'), review('c')]).action, 'close');
});

test('failed review cannot advance the counter and new work resets it', () => {
  const history = [{ cycleId: 'a', result: 'unchanged' as const }, { cycleId: 'b', result: 'unchanged' as const }];
  assert.deepEqual(evaluateCaseInactivity([...history, { cycleId: 'c', result: 'blocked' }]), { inactiveCycles: 2, threshold: 3, action: 'blocked' });
  assert.equal(evaluateCaseInactivity([...history, { cycleId: 'd', result: 'progress' }]).inactiveCycles, 0);
});

test('case membership requires an active project with an explicit attractor in the same tenant',async()=>{
 const {resolveCaseProjectAssignment,requireCaseAttractorProject}=await import('./caseProjectAssignment');
 const project={id:'project',tenantId:'tenant',status:'ACTIVE',attractorRefId:'declared-attr'};
 assert.deepEqual(resolveCaseProjectAssignment('tenant','project',project),{tenantId:'tenant',projectId:'project'});
 assert.equal(requireCaseAttractorProject(project,'tenant').id,'project');
 assert.throws(()=>requireCaseAttractorProject(null,'tenant'),/ATTRACTOR_PROJECT_REQUIRED/);
 assert.throws(()=>requireCaseAttractorProject(project,'other'),/ATTRACTOR_PROJECT_REQUIRED/);
 assert.throws(()=>requireCaseAttractorProject({...project,attractorRefId:null},'tenant'),/ATTRACTOR_PROJECT_REQUIRED/);
 assert.throws(()=>resolveCaseProjectAssignment('tenant','project',{...project,attractorRefId:null}),/ATTRACTOR_REQUIRED/);
 assert.throws(()=>requireCaseAttractorProject({...project,status:'CLOSED'},'tenant'),/ATTRACTOR_PROJECT_REQUIRED/);
});
