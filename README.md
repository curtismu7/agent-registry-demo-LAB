# Agent Registry Lifecycle LAB

Tier: Demo. Shows the life of a non-human identity, an AI agent, in an Agent Registry: **register** it (name, scopes, custodian, caps, expiry), **grant** it to a tool, **rotate** it safely, **retire** it, and watch the gateway refuse it (401, 403, 429).

Repo: https://github.com/curtismu7/agent-registry-demo-LAB

Everything is a mock. An in-process registry simulator and a tiny mock gateway run inside one Node process. In Mock there is no tenant, no credential and no outbound network (a runtime netguard refuses and self-tests that); only in Real, with a gateway configured (see Real mode below), netguard allows that one gateway host and the Privilege card calls it. Every key is an obviously fake `sk-MOCK-...` value.

**Status: step AR2, integration and docs.** Server, simulator, gateway, stories, doctor and tests, a React + Vite UI with five tabs (Registry, Lifecycle, Gateway, Diagram, Raw), a ReactFlow lifecycle diagram, presenter mode and dark/light, Docker packaging (loopback publish pinned by a test), Learning Hub content pack, shelf entry, talk track and an optional owner-run live-check guide.

## Run from a clone

Prerequisites: Node 26. Docker (OrbStack) only for the Docker form.

```
git clone https://github.com/curtismu7/agent-registry-demo-LAB.git
cd agent-registry-demo-LAB
npm ci
npm run build
npm run doctor
npm start
```

## Ports, and what to do if the port is taken

```
Ports: agent-registry-demo-LAB listens on 5010 (set with PORT, default 5010).
Port range for this app: 5010-5049.

If the port is taken:
1. Find what is using it:
   lsof -iTCP:5010 -sTCP:LISTEN -n -P
2. If it is an old copy of this app, stop that process: kill <PID>.
3. If it is something else, stop it, or start this app on another port:
   PORT=<other port> npm start
```

Other variable: `HOST_PORT=5019` (Docker host port). Keep both inside 5010-5049.

## Run it

```sh
./scripts/run.sh          # installs if needed, runs the doctor, starts the server
```

Then open http://localhost:5010/ (health: http://localhost:5010/api/health). Port 5010 is the default; `PORT` must be 5010-5049. Copy `.env.example` to `.env` to change it. The server binds 127.0.0.1 only unless you set `AREG_BIND` on purpose.

```sh
npm test                  # server (node:test) + web (vitest, against the real server app) + repo checks
npm run doctor            # preflight: node, bind, port, stories clean, netguard self-test, every scenario behaves
npm run reset             # forget every key, grant and event in a RUNNING server (loopback only; if you used HOST_PORT=5019 with Docker, run PORT=5019 npm run reset)
npm run mutation-check    # break each rule on purpose and require the tests to fail
npm run content-pack      # validate content-pack.json (Learning Hub)
```

Note: the delete guard on llm keys (409 until you show the RealKey) is a demo guard; the real API would let you delete. See docs/safety.md.

## What it teaches

Nine stories (`server/data/scenarios.json`), each run in three verticals (Travel, Banking, Retail) by filling `{{cast}}` tokens from `server/data/verticals.json`:

| Id | Story | Outcome |
| --- | --- | --- |
| S01 | Register, grant, call | 200 |
| S02 | Revoke the agent | 401 |
| S03 | Scope too narrow; app never granted | 403 (named) and 403 (bare) |
| S04 | Per-key rate cap | 429 with retry-after |
| S05 | In-place rotation attempt (ignored) vs rotation by replacement | PUT 200 and nothing changes; replacement works |
| S06 | Delete an llm key without its RealKey | blocked, revoke instead |
| S07 | Delete and recreate under the same name | the new key inherits the old grants |
| S08 | Workload identity (now called Federated Identity), no static secret | 200, wrong audience 401, over-long token 401 |
| S09 | Expiry and renewal | 401, then edit renews |

The real-behaviour rules the simulator encodes, and which are verified, a demo-added guard, or UNVERIFIED, are in [docs/safety.md](docs/safety.md). The mock never pretends in-place rotation exists.

## API (loopback, same-origin writes)

Responses from `/api/registry/*` are `{ "response": <wire body>, "notes": [...] }`; the notes are demo annotations, not part of the wire.

| Endpoint | What |
| --- | --- |
| `GET /api/health` | `demo-health/1` (public, no-store) |
| `GET /api/info` | `{ source, realAvailable, realReason }`: the current mode and whether Real can be used |
| `POST /api/mode` `{source: "mock" \| "real"}` | switch Mock/Real at runtime (anything else 400; `real` 409) |
| `GET /api/catalog?vertical=` | verticals, scenarios, the rules table with status |
| `POST /api/run` `{scenario, vertical}` | run one story, returns every step with its trace |
| `POST /api/run-all` `{vertical}` | run all nine, pass/fail |
| `GET/POST /api/registry/keys` | list, create |
| `GET/PUT/DELETE /api/registry/keys/:name` | read, update (a PUT carrying a new VirtualKey returns 200 and is ignored), delete (llm keys blocked without `{heldRealKey}`) |
| `POST /api/registry/keys/:name/revoke` | revoke (the only non-destructive kill) |
| `POST /api/registry/keys/:name/rotate` `{successorName, realKey?}` | rotation by replacement: snapshot, create successor, copy grants, verify, revoke old |
| `GET/POST /api/registry/grants`, `DELETE /api/registry/grants/:id` | grants by key NAME; GET also returns inherited and dangling warnings |
| `POST /api/gateway/call` `{credential, route, tokens?, costUsd?}` | one call through the mock gateway; returns status, headers, body, trace |
| `GET /api/clock`, `POST /api/clock/advance` `{seconds}` | the virtual clock (nothing ever sleeps) |
| `GET /api/events` | the small lifecycle event list |
| `POST /api/reset` | clear all state |
| `GET /api/safety-scan` | host and key scan of every shipped story |

## What Privilege did (Rule 25)

Under a Gateway-tab call and under each gateway step of a Lifecycle story, the page shows the exact request, the exact response and the decisions the gateway made in between (authentication, key state, scope, then grant or provider and model and caps). Here the lab's own mock gateway computed every decision, so each is marked *checked*; a check the chain never reached is marked *not reached*. In Real, **Show what Privilege did** runs the gateway check once and shows each HTTP exchange the shared hop captured (the agent key is replaced by its length): the gateway reports no per-check detail, so those decisions are only *inferred* from the status or *observed* in the response. The panel is the shared `GatewayTrace`, vendored byte for byte and pinned by a hash.

## Mock and Real

Every page header has a **Mock** / **Real** toggle (the pressed button is the current mode). The registry and the gateway are always in-process simulators. In Mock the server calls nothing. With no gateway configured `realAvailable` is `false`, the **Real** button is disabled and its tooltip says why; with one configured (see Real mode below) `realAvailable` is `true`, Real is the starting mode, and only in Real does the Privilege card make one live gateway check (when the page loads and on retry). In Mock `POST /api/gateway-check` answers `409 {"error":"mock_mode"}` before any network access, and netguard permits no gateway host.

- `GET /api/info` returns `{ source, realAvailable, realReason }`. `source` is `mock` unless a gateway is configured (then Real is the starting mode).
- `POST /api/mode` takes exactly `{ "source": "mock" | "real" }`: anything else is `400`; `real` is `409` unless a gateway is configured. Switching needs no restart; the switch itself makes no outbound request (it only adds or removes netguard's permit for the one gateway host).
- The mode lives in memory, per app instance. After a successful switch the page refetches `/api/info`, the catalog and the registry data.
- Modes are server-global, not per page: a page learns the mode when it loads or when its own switch fires, so if a second client flips the server's mode, an already open page keeps showing the old mode until it is reloaded or its own switch is used.
- Real works only when `ARG_GW_URL`, `ARG_GW_APPS` and an `ARG_GW_KEY_<NAME>` are set. The tests also use a test-only `createApp({ realAvailable: true })` seam (never read from the environment) to prove the switch goes both ways.

Try it (server running):

```sh
curl -s -X POST http://localhost:5010/api/run -H 'content-type: application/json' -d '{"scenario":"S05","vertical":"travel"}'
```

## Docker (OrbStack)

```sh
HOST_PORT=5010 docker compose up --build -d     # http://127.0.0.1:5010/  (HOST_PORT must be in 5010-5049)
docker compose down
```

The server listens on all interfaces inside the container (`AREG_BIND=0.0.0.0`, set in the Dockerfile on purpose) but `docker-compose.yml` publishes the port on `127.0.0.1` only, and `scripts/compose.test.mjs` pins that. The container is read-only, drops all capabilities and has a `demo-health/1` healthcheck.

## Reset

The Reset button in the UI, or `npm run reset` (`node scripts/reset.mjs [base-url]`, loopback only), forgets every key, grant and event and restarts the virtual clock. `POST /api/reset` is the endpoint behind both.

## Docs

- [docs/talk-track.md](docs/talk-track.md): ten-minute script for SEs.
- [docs/live-checks.md](docs/live-checks.md): optional, owner-run, read-only comparison with a real Privilege console. Instructions only; nothing here runs it.

## Not this demo

Runtime guardrail screening (AI Guard sidecar), kill switch and cost or rate cap enforcement, and the audit trail belong to separate demos (catalog D12, D14, D17). Here caps are registration attributes and the gateway only shows the refusal shape; the lifecycle event list is a small own list, not an audit product. `~/Development/privilege-demo` is the Cedar enforcement demo for human personas; nothing here imports it.

See [docs/architecture.md](docs/architecture.md), [docs/safety.md](docs/safety.md), `content-pack.json` and `docs/shelf-entry.json`.

## Web UI

`npm run build` then `npm start` serves the UI and API together at the loopback URL it prints (default port 5010). For hot reload run `npm start` and, in another terminal, `npm run dev -w web` (Vite on 5011, proxying /api). The page opens on a MOCK or REAL modal that says "simulated registry, not the real product" (once per mode per browser session, presenter mode included).

---

## Real mode: through the PingOne Privilege gateway

Real mode here is one live call through the SE PingOne Privilege gateway (its URL is the
`ARG_GW_URL` value in the shared settings file) with an agent access key from the same settings
file (`~/Development/.env`, or the file `STANDALONE_ENV` names).

**Privilege objects this lab uses:**

| Object | Value |
|---|---|
| Gateway | the SE PingOne Privilege gateway: URL from `ARG_GW_URL` in the shared settings file (it runs on the SE cluster) |
| Door (Agentic App) | `aggregate-limited` — client path `/aggregate-limited/mcp` |
| Caller | agent access key `ARG_GW_KEY_LAB_AGENT` (write-only, never shown) |
| Backend | `aggregate` = the gateway's MCP aggregate over `opensearch` (9 tools) + `banking-mcp` (33 tools); `aggregate-limited` = the same members with a tool filter |

**What runs in Real:** the **Privilege gateway check** (`POST /api/gateway-check`, card on the
page) — one live `tools/list` through the door with the key, then one `tools/call` probe of a
tool no policy grants, so you see the gateway's own refusal shape. The gateway's words come
back unaltered (keys scrubbed). Settings keys: `ARG_GW_URL`, `ARG_GW_APPS`,
`ARG_GW_KEY_<NAME>` (optional `ARG_GW_VERSION`).
