import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {SignedExecutionLifecycleReading} from './SignedExecutionLifecycleReading';

test('shared lifecycle guide is an unavailable read, no live record or fixture data',()=>{
 const html=renderToStaticMarkup(createElement(SignedExecutionLifecycleReading,{legacyReceipt:true}));
 assert.match(html,/data-sfi-signed-lifecycle="VERIFIED_READ_UNAVAILABLE"/);
 assert.match(html,/Actual|actual/);
 assert.match(html,/provider-attested actual identity/);
 assert.match(html,/PASS, FAIL or ABSTAIN/);
 assert.match(html,/missed deadline is not proof of irrecoverability/);
 assert.doesNotMatch(html,/https?:\/\/|<pre>|T0 VERIFIED|T1 VERIFIED|RETURN VERIFIED/);
});
test('Governance detail wires the same guide and does not expose arbitrary legacy trace JSON or assert actual model',()=>{
 // Wiring assertion: the stateful Governance workspace hydrates only after
 // authenticated selection; rendering its read-independent component above
 // checks actual stage markup without invoking any service.
 const source=readFileSync(new URL('../../../root/ui/SfiGovernanceWorkspace.tsx',import.meta.url),'utf8');
 assert.match(source,/<SignedExecutionLifecycleReading legacyReceipt=\{Boolean\(selectedExecution\)\}/);
 assert.match(source,/Actual provider\/version not independently verified/);
 assert.doesNotMatch(source,/<Trace value=|JSON\.stringify\(value,null,2\)/);
});
