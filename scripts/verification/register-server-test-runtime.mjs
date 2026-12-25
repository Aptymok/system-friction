// The Node test runner executes server-side code, not Next's client bundle.
// Resolve only Next's server-only marker to the same official server-side
// entry that Next's compiler uses. Do not enable react-server globally:
// Next server route tests also exercise ordinary React/Next modules.
import { registerHooks } from 'node:module';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

if (!process.env.NODE_TEST_CONTEXT) {
  throw new Error('This resolver is reserved for Node test workers.');
}
const require = createRequire(import.meta.url);
const serverOnly = pathToFileURL(require.resolve('next/dist/compiled/server-only/empty.js')).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') {
      return { url: serverOnly, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
