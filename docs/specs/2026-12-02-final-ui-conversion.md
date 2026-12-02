# Agent Registry Lifecycle final-UI conversion

**Status:** draft  **Owner:** curtismu7  **Tier:** 2

## Goal
Bring Agent Registry Lifecycle to the approved final UI standard without changing its registry/grant/lifecycle semantics, gateway refusal outcomes, business stories, or isolation and real-gateway boundaries.

## Acceptance criteria
1. Vendor shared sources only from canonical AI-DEMO-Standalone `main` `da1b968c1eb3b4824cc2a685fb261a6a5669a052` byte-for-byte and regenerate all current package pins. Hand-edit no vendored source and exclude unmerged #865/#868.
2. Use the shared final-UI header, navigation slot, help and mode dialog, removing duplicate theme/text controls while retaining Shelf, VerifyMark, ReturnLink, vertical selection, reset, presenter, talk-track and release-note behavior.
3. Preserve registry/keys/grants/lifecycle, six tabs, scenario deep links/handovers, arrows and diagram editing/reset, raw evidence, gateway trace/401/403/429 refusals, W3C mock hops, long identity names and vertical packs including the current default. No feature or refusal is dropped or silently made Real.
4. Mock never calls a gateway; `/api/gateway-check` retains Mock 409 before network activity. Real remains limited to the existing configured Privilege gateway check on an explicit user action; registry/lifecycle simulation and mode wording remain truthful. The conversion does not perform Real calls.
5. Apply current tokens, status/message patterns, text floors, neutral selection, primary/deny semantics, visible focus and usable responsive layout at 1600/1280/900/768/375 in both themes. Decisive controls, approval states, raw errors and evidence are neither clipped nor hidden on phone or desktop.
6. Add failing-first tests for changed behavior; run complete baseline/final suites, build, doctor/content/generated gates, canonical pins/CSS/UI-pattern/conformance and isolated production Mock browser verification. Independently review the exact implementation patch before draft publication; owner visual approval and merge remain separate.

## Unhappy paths
- Empty/loading/unavailable registry, catalog or lifecycle yields readable recovery without fabricated data.
- Malformed/unknown agents, duplicate registration, revoked/rotated keys and 401/403/429 gateway refusals remain distinct and show the existing error meaning.
- Reset and scenario-run failures do not pretend server state changed; request races cannot substitute results for another scenario.
- Missing gateway configuration, mode switch failure or Mock gateway 409 remains explicit and makes no network attempt; no real call is tested in this sweep.
- Long keys/agents and evidence stay readable, token-like mock values remain educational only and execute nowhere.

## Out of scope
No tenant/Real operations, changed registry/gateway/security behavior, new features, shared-source edits, dependency additions, deployment, container changes, recording, submodule pin, merge, AI-DEMO2 or another lab. Pre-existing audit/drift findings are disclosed, not silently rewritten without conversion relevance.

## Protected / must not break
Loopback/host/same-origin/netguard, per-visitor mock workspaces, fake `sk-MOCK-` values, handoff links, five refusal paths and lifecycle scenarios, exact shared GatewayTrace decisions, mode globals and existing APIs/409, current AirGuard default if present, generated story/doc invariants, including the canonical `PrivilegeCheck skipInMock` re-vendor requested by existing TODO.

## Verification plan
Inspect features/baseline and test initial behavior. Implement with failing-first UI regressions and byte-identical canonical production copies. Run all suites/gates using disclosed local fallback if Air remains unavailable. Launch only an owned isolated no-env Mock production server on its safe free port; confirm `/api/info`, gateway Mock behavior and no real operation before browser work. Inspect every tab/registry operation/scenario/diagram/refusal/HITL-like state, loading/error/long content, modal and controls in all widths/themes, keyboard/reduced motion with axe. Save evidence outside repo. Exact-head independent read-only review, findings resolved/rechecked, then draft PR with owner visual pending. Stop only owned resources and retain clean worktree.
