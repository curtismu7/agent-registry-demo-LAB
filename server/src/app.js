// One Express app. /api = the demo API: the live mock registry (keys, grants), the mock gateway, a virtual clock, scenario runs.
// Loopback Host check and same-origin writes on everything. Serves web/dist when it exists.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { makeHostCheck, makeSameOriginWrites, scanHosts, scanKeys } from './safety.js';
import { createWorkspaces, workspaceMiddleware, DEFAULT_WORKSPACE, WorkspaceError } from './workspaces.js';
import { createHealth } from './health.js';
import { createWorld, rotateSafely } from './world.js';
import { RULES, SCOPES } from './registry.js';
import { runScenario, runAll } from './runner.js';
import { SCENARIOS, VERTICALS, getScenario, getVertical, storyCorpus, renderScenario } from './stories.js';
import { loadCustomer, DEFAULT_CUSTOMER } from './customer.js';
import { shelfInfo } from './shelfLink.js';

const WEB_DIST = process.env.WEB_DIST || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
const bad = (res, message, status = 400) => res.status(status).json({ error: status === 404 ? 'not_found' : status === 409 ? 'conflict' : 'bad_request', message });
const MAX_ADVANCE_S = 10 * 365 * 86400;

// Mock/Real: the registry and gateway are always in-process simulators; Real is available only when a gateway door is configured (ARG_GW_*).
// `realAvailable` is a test-only seam (never read from the environment) so the switch itself can be tested.
// Real is the shared gateway hop: an agent key from the shared settings file calling a live Privilege MCP door.
const NO_REAL = 'Real is not configured: set ARG_GW_URL, ARG_GW_APPS and at least one ARG_GW_KEY_<NAME> in the shared settings file (~/Development/.env, or STANDALONE_ENV). Mock keeps working.';

import { readFileSettings, doorConfig, createRealDoor } from './gatewayReal.js';
import { traceFromDoor } from './gatewayTrace.js';
import { setAllowedOrigins } from './netguard.js';

// The environment wins over the file (the family rule): overlay ARG_* variables on the parsed file text.
export function realDoorFrom(env = process.env) {
  const p = env.STANDALONE_ENV || `${env.HOME || ''}/Development/.env`;
  let text = '';
  try { text = fs.readFileSync(p, 'utf8'); } catch { /* the environment may still carry the keys */ }
  for (const [k, v] of Object.entries(env)) if (k.startsWith('ARG_GW_') && v) text += `\n${k}=${v}`;
  const cfg = doorConfig(text, 'ARG');
  return cfg.ok ? createRealDoor({ config: cfg, clientInfo: { name: 'agent-registry-demo', version: '0.2.0' }, capture: true }) : null;
}

export function createApp({ health = createHealth(), world: initialWorld = createWorld({ start: Date.now() }), realAvailable = false, customer = loadCustomer(), allowedHosts = new Set() } = {}) {
  // Workspaces (rule 13): the x-workspace header scopes the mock world. 'default' keeps
  // the old single-world behaviour; a new id builds a fresh world; reset clears that id only.
  const workspaces = createWorkspaces({
    build: (id) => (id === DEFAULT_WORKSPACE && initialWorld ? initialWorld : createWorld({ start: Date.now() })),
    reset: () => createWorld({ start: Date.now() }),
  });
  if (initialWorld) workspaces.get(DEFAULT_WORKSPACE);
  let world = initialWorld; // the default workspace's world (also what /api/reset swaps)
  const canReal = realAvailable === true || Boolean(realDoorFrom(process.env));
  // The ONE origin Real may reach (the door's). Permitted in netguard only while the mode is Real: in Mock nothing is permitted.
  let doorOrigin = null;
  if (canReal) {
    const cfg = doorConfig((() => { try { return fs.readFileSync(process.env.STANDALONE_ENV || `${process.env.HOME || ''}/Development/.env`, 'utf8'); } catch { return ''; } })(), 'ARG');
    const origin = cfg.ok ? cfg.origin : (realDoorFrom(process.env)?.origin ?? null);
    const envOrigin = Object.entries(process.env).find(([k]) => k === 'ARG_GW_URL')?.[1];
    doorOrigin = envOrigin || origin || null;
  }
  const modeState = { source: canReal ? 'real' : 'mock' };
  const applyNetguardPermit = () => setAllowedOrigins(modeState.source === 'real' && doorOrigin ? [doorOrigin] : []);
  applyNetguardPermit();
  const info = () => ({ source: modeState.source, realAvailable: canReal, realReason: canReal ? null : NO_REAL, workspace: DEFAULT_WORKSPACE, version: (() => { try { return JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version || null; } catch { return null; } })() });
  const app = express();
  app.disable('x-powered-by');
  app.use(makeHostCheck(allowedHosts));
  app.use(makeSameOriginWrites(allowedHosts));
  app.use(workspaceMiddleware());
  app.use((_req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });

  const api = express.Router();
  api.use(express.json({ limit: '8kb' }));
  // Every /api call below (except /health and /info) works on the caller's workspace's world.
  api.use((req, res, next) => {
    if (req.path === '/health' || req.path === '/info') return next();
    try { world = workspaces.get(req.workspaceId); } catch (e) { if (e instanceof WorkspaceError) return bad(res, e.code, e.status); throw e; }
    next();
  });
  api.use('/health', health.router);
  api.get('/info', (_req, res) => res.json(info()));
  // The Mock/Real switch. Body is exactly {source: "mock" | "real"}. Real is refused (409) unless a gateway door is configured.
  api.post('/mode', (req, res) => {
    const b = req.body;
    if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).length !== 1 || !['mock', 'real'].includes(b.source)) return bad(res, 'body must be exactly {"source": "mock" or "real"}');
    if (b.source === 'real' && !canReal) return bad(res, NO_REAL, 409);
    modeState.source = b.source;
    applyNetguardPermit();
    return res.json(info());
  });

  // One real gateway check: tools/list through the door with the agent key, then the gateway's refusal for a
  // tool nothing grants. The gateway's own words come back unaltered (keys scrubbed). Gated by mode: in Mock it answers 409 before
  // it reads any gateway setting, builds a door or touches the network, and netguard permits no origin.
  api.post('/gateway-check', async (req, res) => {
    if (modeState.source !== 'real') return res.status(409).json({ error: 'mock_mode', message: 'Mock mode: no gateway is called. Switch to Real to run the gateway check.' });
    const door = realDoorFrom(process.env);
    if (!door) return bad(res, NO_REAL, 409);
    if (req.body && Object.keys(req.body).some((k) => !['app', 'caller'].includes(k))) return bad(res, 'the only accepted body fields are { "app", "caller" }');
    const app = String(req.body?.app || door.apps[0]);
    if (!door.apps.includes(app)) return bad(res, `app must be one of ${door.apps.join(', ')}`);
    const caller = req.body?.caller && door.callers.some((c) => c.id === req.body.caller) ? req.body.caller : door.callers[0].id;
    // The hop captures every HTTP exchange (redacted at capture); the card reads the summaries, the "What Privilege did" panel reads `traces`.
    const exchange = (step, title, rpcMethod, { wire, ...summary }) => {
      const trace = traceFromDoor({ ...summary, wire }, { rpcMethod });
      return { summary, ex: { step, title, status: trace.response?.status ?? null, trace } };
    };
    const first = exchange(1, 'Gateway check: tools/list', 'tools/list', await door.list(app, caller));
    const out = { app, caller, gateway: door.origin, ...(door.version ? { version: door.version } : {}), listing: first.summary, traces: [first.ex] };
    if (first.summary.ok) {
      const second = exchange(2, 'Refusal probe: tools/call', 'tools/call', await door.call(app, caller, 'agent_registry_refusal_probe_tool', {}));
      out.refusal = second.summary;
      out.traces.push(second.ex);
    }
    res.json(out);
  });
  const send = (res, out) => res.status(out.status).json({ response: out.body, notes: out.notes || [] });

  api.get('/catalog', (req, res) => {
    const v = getVertical(req.query.vertical || VERTICALS[0].id);
    if (!v) return bad(res, 'unknown vertical');
    res.json({
      verticals: VERTICALS.map(({ id, name, cast }) => ({ id, name, cast })),
      vertical: v.id, scopes: SCOPES, rules: RULES,
      customer: { ...DEFAULT_CUSTOMER, ...customer },
      scenarios: SCENARIOS.map((s) => { const r = renderScenario(s, v); return { id: r.id, slug: r.slug, kind: r.kind, title: r.title, takeaway: r.takeaway, expectedOutcome: r.outcome, rules: r.rules, steps: r.steps.length }; }),
    });
  });
  api.post('/run', (req, res) => {
    const { scenario, vertical = VERTICALS[0].id } = req.body || {};
    if (typeof scenario !== 'string' || !getScenario(scenario)) return bad(res, 'scenario must be a known id or slug');
    if (typeof vertical !== 'string' || !getVertical(vertical)) return bad(res, 'unknown vertical');
    res.json(runScenario(scenario, vertical));
  });
  api.post('/run-all', (req, res) => {
    const { vertical = VERTICALS[0].id } = req.body || {};
    if (typeof vertical !== 'string' || !getVertical(vertical)) return bad(res, 'unknown vertical');
    const results = runAll(vertical);
    res.json({ vertical, total: results.length, passed: results.filter((r) => r.pass).length, results });
  });

  // The live mock registry. Same rules as the stories use.
  api.get('/registry/keys', (_req, res) => send(res, world.registry.list()));
  api.post('/registry/keys', (req, res) => send(res, world.registry.create(req.body)));
  api.get('/registry/keys/:name', (req, res) => send(res, world.registry.get(req.params.name)));
  api.put('/registry/keys/:name', (req, res) => send(res, world.registry.update(req.params.name, req.body)));
  api.post('/registry/keys/:name/revoke', (req, res) => send(res, world.registry.revoke(req.params.name)));
  api.delete('/registry/keys/:name', (req, res) => send(res, world.registry.del(req.params.name, { heldRealKey: (req.body || {}).heldRealKey })));
  api.post('/registry/keys/:name/rotate', (req, res) => {
    const { successorName, realKey } = req.body || {};
    send(res, rotateSafely(world, req.params.name, { successorName, realKey }));
  });
  api.get('/registry/grants', (_req, res) => res.json({ items: world.grants.list(), warnings: world.grants.warnings() }));
  api.post('/registry/grants', (req, res) => send(res, world.grants.grant(req.body || {})));
  api.delete('/registry/grants/:id', (req, res) => send(res, world.grants.remove(req.params.id)));
  api.get('/events', (_req, res) => res.json({ items: world.registry.events() }));

  // The mock gateway and its virtual clock. The gateway's own status is data here, so the HTTP status is always 200.
  api.post('/gateway/call', (req, res) => {
    const b = req.body || {};
    const cred = b.credential || {};
    let credential = cred;
    if (cred.type === 'workload') {
      const c = cred.claims || {};
      const t = Math.floor(world.clock.now() / 1000);
      credential = { type: 'workload', claims: { iss: c.iss, aud: c.aud, sub: c.sub, iat: c.iat ?? t, exp: c.exp ?? t + (Number.isFinite(c.lifetime) ? c.lifetime : 300) } };
    } else if (cred.type !== 'bearer') return bad(res, 'credential.type must be bearer or workload');
    res.json(world.gateway.evaluate({ credential, route: b.route, traceparent: b.traceparent, tokens: b.tokens, costUsd: b.costUsd }));
  });
  api.get('/clock', (_req, res) => res.json({ now: new Date(world.clock.now()).toISOString(), virtual: true }));
  api.post('/clock/advance', (req, res) => {
    const s = (req.body || {}).seconds;
    if (!Number.isFinite(s) || s < 0 || s > MAX_ADVANCE_S) return bad(res, 'seconds must be a number between 0 and 10 years');
    world.clock.advance(s);
    res.json({ now: new Date(world.clock.now()).toISOString(), virtual: true });
  });

  // Reset: forget every key, grant, usage counter and event; the virtual clock starts again from the real time.
  api.post('/reset', (req, res) => {
    workspaces.reset(req.workspaceId); // clears the caller's workspace only
    world = workspaces.get(req.workspaceId);
    res.json({ ok: true, reset: 'mock registry, grants, gateway usage and events cleared', workspace: req.workspaceId });
  });
  api.get('/safety-scan', (_req, res) => {
    const offenders = storyCorpus().map(({ where, text }) => ({ where, hosts: scanHosts(text), keys: scanKeys(text) })).filter((x) => x.hosts.length || x.keys.length);
    res.json({ ok: offenders.length === 0, offenders });
  });
  api.use((_req, res) => bad(res, 'no such endpoint', 404));
  api.use((err, _req, res, _next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'payload_too_large' });
    if (err.type === 'entity.parse.failed') return bad(res, 'request body is not valid JSON');
    console.error('[agent-registry-demo] api error:', err.message);
    return res.status(500).json({ error: 'server_error' });
  });
  app.get('/api/shelf', (_req, res) => { res.set('Cache-Control', 'no-store'); res.json(shelfInfo()); }); // the header "Shelf" button
  app.use('/api', api);

  if (fs.existsSync(path.join(WEB_DIST, 'index.html'))) {
    app.use(express.static(WEB_DIST));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(WEB_DIST, 'index.html')));
  }
  return app;
}

export function startHttpServer({ port, host, app = createApp() } = {}) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host, () => resolve({ server, url: `http://${host}:${server.address().port}/` }));
    server.once('error', reject);
  });
}
