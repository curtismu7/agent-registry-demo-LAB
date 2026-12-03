# Mock/Real refused-switch test readiness

**Status:** verified **Owner:** curtismu7

## Goal
Make the refused-switch browser test wait for the initial server-confirmed mode, without changing production behavior.

## Acceptance criteria
1. A controlled test establishes initial Real before choosing Mock; a 409 response remains visible and Real stays pressed.
2. The existing interaction sequence fails intermittently in the unmodified full parallel suite, and its same precondition becomes deterministic after the test-only fix.
3. Full web tests pass with the repository's normal parallel command; no product source changes.

## Unhappy paths
- A delayed initial `/api/info` response must not let the test mistake an enabled placeholder control for server-confirmed Real.
- An assertion or server-close failure must not bypass ordinary test cleanup; investigate only if evidence shows a separate problem.

## Out of scope
- Mode-switch implementation, gateway or tenant behavior, and shared components.

## Protected
- Mock/Real semantics, refusal copy, PIN-gated packages, and existing teaching workflows.

## Verification plan
Record the failing reproduction before the focused test-only change, repeat full parallel web tests afterwards, obtain independent review, and run draft-PR CI. No merge or deployment without explicit owner authorization.
