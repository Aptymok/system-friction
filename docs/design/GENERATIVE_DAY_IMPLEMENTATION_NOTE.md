# Implementation note — Generative Day design layer

- Owner: root layout / public chrome (visual lens over all canonical
  surfaces; not a new surface, not a bounded context).
- Existing capability inspected: `PublicEntryGateway` (cover clocks,
  constellation), `SfiUnifiedSurfaces.css`, `globals.css` tokens,
  public MCP `get_public_world_state`, canonical surfaces doc.
- Absorb vs create decision: absorb the approved "Un solo día, muchas
  distancias" design into the live hub as one generative layer in the
  root layout; delete the standalone prototype page it replaces.
- Authoritative writer: none. Read-only visual layer; no institutional
  object is mutated.
- Persistence/lineage impact: none. Missing World Vector reading is
  declared in the HUD ("sin lectura"); no value is invented.
- Front delta: `SfiGenerativeDay` canvas + HUD + unified CSS grammar
  applied to every current screen, transformed per route family.
- Back delta: NONE (consumes existing public MCP read contract).
- DB delta: NONE.
- Redundancy removed: `public/prototipo-un-solo-dia.html` standalone
  prototype and its video asset (design now lives in the real screens).
- Execution/ROOT boundary: no execution, no authorization change, no
  mathematics or process altered.
- Rollback: remove the component from `layout.tsx` (one line) and the
  two component files; git history preserves everything.
- Verification: typecheck + build + canonical audits before merge;
  visual check per route family.
