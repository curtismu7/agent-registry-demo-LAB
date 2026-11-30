# Changelog

## Unreleased

- Mock makes no gateway call: in Mock the page no longer posts `/api/gateway-check` (the server answers 409 there) and does not show the Real-only "What Privilege did" button; with no gateway configured the card still says what Real needs. The header no longer shows a version button, which opened another lab's (Token Workbench) release notes. The server's 409 guard is unchanged.
- Verification mark in the header: the shared `VerifyMark` (vendored byte for byte from AI-DEMO-Standalone `shared/verify-mark`, pinned) shows this lab's Verified / In progress mark from the demo shelf, at the end of the header's top menu, next to the Shelf link (the top menu gives the badge its own pill, so its text keeps contrast on the dark bar in both themes). It reads the same `GET /api/shelf` call the Shelf link makes, so it shows through the lab-proxy and nothing when the lab is opened on its own port, when the shelf has no mark for it, or when the shelf is unreachable.

## 0.1.0 (step AR0)
Core: registry simulator, grants, mock gateway, nine stories in three verticals, trace envelope, netguard, doctor, health, reset, content pack, shelf entry, CI, tests and a mutation check. UI follows in AR1.

## AR1 - web UI

React + Vite SPA: registry list and register wizard (llm RealKey rule, workload mode), grant panel, rotate-by-replacement stepper with the no-in-place-rotation explanation, revoke and delete traps, gateway simulator (401/403/429 with trace and gateway log), story player with persona picker, presenter mode, ReactFlow lifecycle diagram, Raw trace tab, vitest suite.

## Mock/Real toggle

Mock/Real toggle in every page header, `GET /api/info`, `POST /api/mode`. Mock only by design: Real is disabled (409 from the API). Vendored `standalone-ui.css` re-synced to the canonical copy (comment line only).

## AR2 - integration and docs

Dockerfile and docker-compose (loopback-only publish pinned by a test, read-only container, healthcheck), run.sh builds the UI, README true as run, talk track, optional owner-run live-checks guide, shelf entry points at the compose file.
