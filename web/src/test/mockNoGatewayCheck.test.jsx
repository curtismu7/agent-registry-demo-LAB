// Behaviour: in Mock the page never calls POST /api/gateway-check (the server answers 409 mock_mode there, so the call could only fail), even when a
// gateway door is configured and the visitor switched back to Mock. Real is unchanged. The lab shows no other lab's release notes.
import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App, { TABS } from "../App.jsx";
import { startLive } from "./liveServer.js";
import { startFakeGateway } from "../../../server/test/fakeGateway.js";

const ENV = ["STANDALONE_ENV", "ARG_GW_URL", "ARG_GW_APPS", "ARG_GW_KEY_TESTER"];
let live; let gw; let saved;
beforeEach(() => { window.location.hash = "#/registry"; try { localStorage.clear(); } catch { /* none */ } saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]])); });
afterEach(async () => {
  cleanup(); sessionStorage.clear(); await live?.stop(); live = null; await gw?.close(); gw = null;
  for (const k of ENV) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
});
const configureGateway = async () => {
  const key = `fake-key-${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`;
  gw = await startFakeGateway({ key });
  Object.assign(process.env, { STANDALONE_ENV: "/nonexistent/none.env", ARG_GW_URL: gw.origin, ARG_GW_APPS: "flights-mcp", ARG_GW_KEY_TESTER: key });
};
const counting = () => { const calls = []; const f = globalThis.fetch; globalThis.fetch = (u, i = {}) => { calls.push(`${i.method || "GET"} ${u}`); return f(u, i); }; return calls; };
const checks = (calls) => calls.filter((c) => c === "POST /api/gateway-check").length;
const settle = () => new Promise((r) => setTimeout(r, 300));

describe("Mock makes no gateway-check call", () => {
  it("a gateway is configured and the page is in Mock: no POST /api/gateway-check on any tab, no Real-only trace button, no gateway card", async () => {
    await configureGateway();
    live = await startLive();
    expect((await live.api("POST", "/api/mode", { source: "mock" })).status).toBe(200);
    expect((await live.api("GET", "/api/info")).data).toMatchObject({ source: "mock", realAvailable: true });
    const calls = counting();
    render(<App />);
    await screen.findByRole("tablist");
    for (const [, label] of TABS) {
      await userEvent.click(screen.getByRole("tab", { name: label }));
      await waitFor(() => expect(screen.getByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true"));
      await waitFor(() => expect(screen.getByTestId("mode-select")).toHaveValue("mock"));
      await settle();
      expect(screen.queryByTestId("real-trace-run")).toBeNull();
      expect(screen.queryByTestId("privilege-check")).toBeNull();
    }
    expect(checks(calls)).toBe(0);
  });

  it("no gateway configured (the default Mock): still no call, and the card keeps its honest reason", async () => {
    for (const k of ENV) delete process.env[k];
    process.env.STANDALONE_ENV = "/nonexistent/none.env";
    live = await startLive();
    const calls = counting();
    render(<App />);
    const card = await screen.findByTestId("privilege-check");
    await waitFor(() => expect(card).toHaveTextContent(/Real needs the gateway settings|Real is not configured/));
    await settle();
    expect(checks(calls)).toBe(0);
    expect(screen.queryByTestId("real-trace-run")).toBeNull();
  });

  it("Real (configured) is unchanged: the card runs the check once on load and shows the trace button; switching to Mock removes both with no further call; back to Real checks again", async () => {
    await configureGateway();
    live = await startLive();
    const calls = counting();
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("mode-select")).toHaveValue("real"));
    expect(await screen.findByTestId("real-trace-run")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("privilege-check")).toHaveTextContent(/tools\/list/));
    expect(checks(calls)).toBe(1);

    await userEvent.selectOptions(screen.getByTestId("mode-select"), "mock");
    await waitFor(() => expect(screen.getByTestId("mode-select")).toHaveValue("mock"));
    await waitFor(() => expect(screen.queryByTestId("real-trace-run")).toBeNull());
    await settle();
    expect(screen.queryByTestId("privilege-check")).toBeNull();
    expect(checks(calls)).toBe(1);

    // The shell remounts once a switch has refetched its data: retry the pick until it sticks (same as mode-modal.test.jsx).
    await waitFor(async () => { await userEvent.selectOptions(screen.getByTestId("mode-select"), "real"); expect(screen.getByTestId("mode-select")).toHaveValue("real"); }, { timeout: 10000 });
    await waitFor(() => expect(screen.getByTestId("real-trace-run")).toBeInTheDocument(), { timeout: 8000 });
    await waitFor(() => expect(checks(calls)).toBeGreaterThanOrEqual(2), { timeout: 8000 });
  });
});

describe("Version button", () => {
  it("does not offer another lab's release notes: no version button, no release-notes dialog, no Token Workbench text", async () => {
    live = await startLive();
    expect((await live.api("GET", "/api/info")).data.version).toBeTruthy(); // the server does know a version; the page must not wire it to the shared notes
    render(<App />);
    await screen.findByRole("tablist");
    await screen.findByTestId("mode-select");
    await settle();
    expect(screen.queryByTestId("version")).toBeNull();
    expect(screen.queryByTestId("release-notes")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Token Workbench/);
  });
});
