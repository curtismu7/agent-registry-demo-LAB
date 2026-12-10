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
  it("a gateway is configured and the page is in Mock: the card explains Mock, never POSTs gateway-check, and shows no Real-only trace button", async () => {
    await configureGateway();
    live = await startLive();
    expect((await live.api("POST", "/api/mode", { source: "mock" })).status).toBe(200);
    expect((await live.api("GET", "/api/info")).data).toMatchObject({ source: "mock", realAvailable: true });
    const calls = counting();
    render(<App />);
    await screen.findByTestId("top-menu");
    for (const [, label] of TABS) {
      await userEvent.click(screen.getByRole("tab", { name: label }));
      await waitFor(() => expect(screen.getByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true"));
      await waitFor(() => expect(screen.getByTestId("mode-mock")).toHaveAttribute("aria-pressed", "true"));
      expect(await screen.findByTestId("privilege-check")).toHaveTextContent("Mock mode: no gateway call is made. Switch to Real, then run the check.");
      await settle();
      expect(screen.queryByTestId("real-trace-run")).toBeNull();
    }
    expect(checks(calls)).toBe(0);
  });

  it("no gateway configured (the default Mock): still no call, and the app-owned Mock wrapper explains Mock rather than offering Real setup", async () => {
    for (const k of ENV) delete process.env[k];
    process.env.STANDALONE_ENV = "/nonexistent/none.env";
    live = await startLive();
    await live.api("POST", "/api/mode", { source: "mock" });
    const calls = counting();
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("mode-mock")).toHaveAttribute("aria-pressed", "true"));
    await waitFor(() => expect(screen.getByTestId("privilege-check")).toHaveTextContent("Mock mode: no gateway call is made. Switch to Real, then run the check."));
    const card = screen.getByTestId("privilege-check");
    expect(card.querySelector("button")).toBeNull();
    await settle();
    expect(checks(calls)).toBe(0);
    expect(screen.queryByTestId("real-trace-run")).toBeNull();
  });

  it("Real (configured) is unchanged: the card runs the check once on load and shows the trace button; switching to Mock replaces the Real evidence with the honest Mock card; back to Real checks again", async () => {
    await configureGateway();
    live = await startLive();
    const calls = counting();
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("mode-real")).toHaveAttribute("aria-pressed", "true"));
    expect(await screen.findByTestId("real-trace-run")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("privilege-check")).toHaveTextContent(/tools\/list/));
    expect(checks(calls)).toBe(1);

    await userEvent.click(screen.getByTestId("mode-mock"));
    await waitFor(() => expect(screen.getByTestId("mode-mock")).toHaveAttribute("aria-pressed", "true"));
    await waitFor(() => expect(screen.queryByTestId("real-trace-run")).toBeNull());
    await waitFor(() => expect(screen.getByTestId("privilege-check")).toHaveTextContent("Mock mode: no gateway call is made."));
    await settle();
    expect(checks(calls)).toBe(1);

    await userEvent.click(screen.getByTestId("mode-real"));
    await waitFor(() => expect(screen.getByTestId("real-trace-run")).toBeInTheDocument(), { timeout: 8000 });
    await waitFor(() => expect(checks(calls)).toBeGreaterThanOrEqual(2), { timeout: 8000 });
  });
});

describe("Version button", () => {
  it("shows this lab's version and generic current release-note wording, never another lab's content", async () => {
    live = await startLive();
    const { version } = (await live.api("GET", "/api/info")).data;
    expect(version).toBeTruthy();
    render(<App />);
    await screen.findByTestId("top-menu");
    await screen.findByTestId("mode-seg");
    await settle();
    await userEvent.click(screen.getByTestId("help-menu"));
    await userEvent.click(screen.getByTestId("version"));
    const notes = await screen.findByTestId("release-notes");
    expect(notes).toHaveTextContent(`Version ${version}`);
    expect(notes).toHaveTextContent("No release notes are bundled with this lab.");
    expect(notes).not.toHaveTextContent(/Token Workbench/);
  });
});
