import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App, { MODE_LINES } from "../App.jsx";
import { startLive } from "./liveServer.js";

// The Real-or-mock modal's wiring (the component's own behaviour is tested in the shared mode-modal folder), against the real server app.
let live;
beforeEach(() => { window.location.hash = "#/registry"; try { localStorage.clear(); sessionStorage.clear(); } catch { /* none */ } });
afterEach(async () => { cleanup(); try { sessionStorage.clear(); } catch { /* none */ } await live?.stop(); live = null; });

describe("the Real-or-mock modal", () => {
  it("closes on Got it and stays away after a same-session remount", async () => {
    live = await startLive();
    const { unmount } = render(<App />);
    fireEvent.click(await screen.findByTestId("mode-modal-ok"));
    expect(screen.queryByTestId("mode-modal")).toBeNull();
    unmount();
    render(<App />);
    await screen.findByRole("tablist");
    expect(screen.queryByTestId("mode-modal")).toBeNull();
  });

  it("Real: MOCK until /api/info answers, then REAL with the line that says only one gateway check is live; the rest stays simulated", async () => {
    live = await startLive({ realAvailable: true });
    const f = globalThis.fetch;
    let release;
    const held = new Promise((r) => { release = r; });
    globalThis.fetch = async (u, i) => { if (String(u) === "/api/info") await held; return f(u, i); };
    render(<App />);
    expect(await screen.findByTestId("mode-modal")).toHaveAttribute("data-mode", "mock");
    release();
    await waitFor(() => expect(screen.getByTestId("mode-modal")).toHaveAttribute("data-mode", "real"));
    const modal = screen.getByTestId("mode-modal");
    expect(modal).toHaveTextContent(/^REAL/);
    expect(modal.textContent).toContain(MODE_LINES.real);
    expect(modal).toHaveTextContent(/One live check/);
    expect(modal).toHaveTextContent(/still this lab's simulator/);
    globalThis.fetch = f;
  });

  it("switching Real to Mock shows MOCK even though REAL was dismissed; switching back shows nothing, because REAL was already dismissed this session", async () => {
    live = await startLive({ realAvailable: true });
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("mode-modal")).toHaveAttribute("data-mode", "real"));
    fireEvent.click(screen.getByTestId("mode-modal-ok"));
    expect(screen.queryByTestId("mode-modal")).toBeNull();
    await userEvent.selectOptions(await screen.findByTestId("mode-select"), "mock");
    await waitFor(() => expect(screen.getByTestId("mode-modal")).toHaveAttribute("data-mode", "mock"));
    fireEvent.click(screen.getByTestId("mode-modal-ok"));
    await userEvent.selectOptions(screen.getByTestId("mode-select"), "real");
    await waitFor(() => expect(screen.getByTestId("mode-select")).toHaveValue("real"));
    expect(screen.queryByTestId("mode-modal")).toBeNull();
  });
});
