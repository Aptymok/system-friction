import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file: string) => readFileSync(file, 'utf8');

test('closed prediction verification mutation uses atomic RPC instead of two calls', () => {
  const source = read('src/lib/sfi/predictions/verificationService.ts');
  const block = source.slice(source.indexOf('export async function supersedeVerification('));
  assert.match(block, /\.rpc\('sfi_supersede_prediction_verification'/);
  assert.doesNotMatch(block, /createVerificationRule\(input\)/);
  assert.doesNotMatch(block, /\.update\(/);
  assert.match(source, /\.in\('verification_state', \['OPEN', 'DUE', 'OVERDUE', 'DISPUTED'\]\)/);
});

test('migration enforces immutability and restricts supersession RPC to service_role', () => {
  const sql = read('supabase/migrations/20261115013822_sfi_prediction_verification_atomic_integrity.sql');
  assert.match(sql, /BEFORE UPDATE OR DELETE ON public\.sfi_prediction_verifications/);
  assert.match(sql, /WHERE id=p_previous_id FOR UPDATE/);
  assert.match(sql, /UPDATE public\.sfi_prediction_verifications SET verification_state='SUPERSEDED'/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.sfi_supersede_prediction_verification\(uuid,jsonb\)/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.sfi_supersede_prediction_verification\(uuid,jsonb\)\s+TO service_role/);
});

test('bounded ROOT P4 closure delegates to existing verification owner and fails closed', () => {
  const source=read('src/app/api/external/v1/root/operate/route.ts');
  const block=source.slice(source.indexOf("if (operation === 'predictions_verify_p4')"),source.indexOf("if (operation === 'predictions_create_p4')"));
  assert.match(block,/listVerificationsForPrediction\(id\)/);
  assert.match(block,/closeVerification\(/);
  assert.match(block,/CONFIRMED_EXECUTE_SCOPE_REQUIRED/);
  assert.match(block,/EXACT_EXISTING_VERIFICATION_RULE_REQUIRED/);
  assert.match(block,/PREDECLARED_COMPARATOR_RECONCILIATION_REQUIRED/);
  assert.match(block,/SOURCE_RULE_RECONCILIATION_REQUIRED/);
  assert.match(block,/redirect:'error'/);
  assert.match(block,/length>4096/);
  assert.match(block,/score\.scored===1/);
  assert.doesNotMatch(block,/createVerificationRule\(/);
  assert.doesNotMatch(block,/body\.(url|source_value|evaluation_result|verified_by)/);
  assert.doesNotMatch(block,/utm_source/);
});
