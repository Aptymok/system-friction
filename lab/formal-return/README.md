# Method Lab — Formal RETURN constraint check

This repository-native validation lane exercises the existing empirical RETURN owner, not an alternative authority, simulator or data store. It uses Lean 4.35.0's maintained `lake comparator` and `lake check`. It does not prove that SFI evidence is true, that its entire TypeScript implementation is formally verified, or that a real RETURN occurred.

## Source mapping
- [Quantum Topology](https://github.com/formal-math-library/quantum-topology/tree/4934c65b02a1a91fbdcd7ddc4a69bfd1e335ccbf): Apache-2.0 Lean code, CC-BY-4.0 non-code. Its separation of declarations, proofs, evidence and known faults informs this independent work; no mathematics, code or data imported. Quantum topology itself is not asserted to model institutional decisions.
- [Lean Comparator](https://github.com/leanprover/comparator/tree/865edc14486c3388e9225daa971da8e157488c3e): archived upstream recommends core comparator/check. [Lean 4.35.0 CLI](https://github.com/leanprover/lean4/blob/v4.35.0/src/lake/Lake/CLI/Help.lean): actual sandboxed checker usage. No old Comparator code imported.
- Runtime source: `src/core/cycle/universalReturnContrastIdempotency.ts`, `empiricalContrastPrerequisite` and `wasRecordedBeforeReturn`. This bounded abstraction represents eight prerequisite booleans, and positive safe integer sequences. It does not model absolute UTC event windows, JS type coercion, provenance validation, or semantic truth.

`Challenge.lean` specifies obligations separately from `Solution.lean`, which imports only the contract module. Both modules declare genuine theorems, as required by the core comparator's constant-kind check. The independently compiled challenge uses reverse case elimination; the solution uses forward case elimination. Neither relies on placeholder axioms; comparator restricts the solution to standard axioms. Runtime parity exhaustively checks the 256 boolean combinations plus a 49-case sequence boundary sample against the existing TypeScript entry point. These tests are not observations of production.

Run locally in this directory with the pinned toolchain, bubblewrap and Node >=22:
```
lake update
lake comparator --config comparator.json
lake check
node --experimental-strip-types check-runtime.mjs
```
The CI workflow retains actual checker output and source hashes. A failed or unavailable checker is not a PASS. Do not read a formal check as empirical authorization or independent evidence. Preserve the CI artifact and its originating commit when submitting findings to the existing Method Lab evidence review.
