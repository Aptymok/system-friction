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

## Toolchain provenance and reproducibility boundary

Verified against the upstream action tags using Git ref resolution, and against the action SHAs in successful CI run 51788443858:
- [actions/checkout v4.4.0](https://github.com/actions/checkout/tree/11d5960a326750d5838078e36cf38b85af677262)
- [actions/setup-node v4.4.0](https://github.com/actions/setup-node/tree/49933ea5288caeca8642d1e84afbd3f7d6820020)
- [actions/upload-artifact v4.6.2](https://github.com/actions/upload-artifact/tree/ea165f8d65b6e75b540449e92b4886f43607fa02)
- Node v22.24.0: [official distribution index](https://nodejs.org/dist/index.json), release date 2026-12-07; exact version is checked at runtime.
- Lean v4.35.0 Linux x64: [official GitHub release metadata](https://api.github.com/repos/leanprover/lean4/releases/tags/v4.35.0), asset ID 634574462, published digest `sha256:7289597a44543246c9227b8cae501767e095ce17f6d448b95fc4a8dc97268f6d`. The workflow checks the downloaded bytes before extraction; an absent or mismatching digest blocks proof execution.

The OS family is pinned to Ubuntu 26.04 (the previous successful runner reported Ubuntu 26.04.1) but GitHub's hosted image, kernel, runner agent, and Ubuntu apt security updates are not immutable. We record the actual environment and package versions, not claim a bit-for-bit reproducible machine. These dependencies and GitHub's artifact-attestation boundary remain trusted infrastructure; the official asset digest is not independent proof of the publisher's correctness. No sandbox bypass is used.
