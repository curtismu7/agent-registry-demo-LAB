import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ShelfLink from "./components/ShelfLink.jsx";
import VerifyMark from "./components/VerifyMark.jsx";
import ReturnLink from "./return-link/ReturnLink.jsx";
import { readReturnContext } from "./return-link/returnTargets.js";
import { scenarioFor, verticalFor } from "./handoffMap.js";
import { getCatalog, getInfo, loadWorld, resetServer, runScenario, setMode } from "./lib/api.js";
import { fill } from "./lib/fill.js";
import RegistryTab from "./tabs/RegistryTab.jsx";
import LifecycleTab from "./tabs/LifecycleTab.jsx";
import GatewayTab from "./tabs/GatewayTab.jsx";
import { START_BOXES, default as DiagramTab } from "./tabs/DiagramTab.jsx";
import RawTab from "./tabs/RawTab.jsx";
import TalkTrackTab from "./tabs/TalkTrackTab.jsx";
import HelpDialog from "./help-dialog/HelpDialog.jsx";
import { HELP_SECTIONS } from "./helpContent";
import TopMenu, { applyFontSize } from "./top-menu/TopMenu.jsx";
import { setPresenter, initPresenter, presenterOn } from "./presenter.js";
import PrivilegeCheck from "./privilege-check/PrivilegeCheck.jsx";
import MockPrivilegeCard from "./components/MockPrivilegeCard.jsx";
import RealGatewayTrace from "./components/RealGatewayTrace.jsx";
import ModeModal from "./mode-modal/ModeModal.jsx";

// The Real-or-mock modal's lines (it replaced the simulation banner). Real here is one live Privilege gateway check (tools/list, then one refused
// tool call, answered by the gateway itself); the registry, grants, lifecycle stories and the Gateway tab's call simulator stay this lab's simulator.
export const MODE_LINES = {
  mock: "Mock: a simulated registry, not the real product; keys are fake sk-MOCK- values and addresses are reserved .invalid names. No gateway or network is called in Mock.",
  real: "A live check runs through your configured Privilege gateway when the page loads and on retry: tools/list, then one refused tool call, with the gateway's own answers. The registry, grants, lifecycle stories and the Gateway tab's call simulator are still this lab's simulator, not the real product.",
};
export const TABS = [["registry", "Registry"], ["lifecycle", "Lifecycle"], ["gateway", "Gateway"], ["diagram", "Diagram"], ["raw", "Raw"], ["talk", "Talk track"]];
// Only tabs without their own primary action use the shared card's primary retry.
const PRIMARY_RETRY_TABS = ["lifecycle", "raw", "talk"];

const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* not remembered */ } };
const tabFromHash = () => { const id = window.location.hash.replace(/^#\/?/, "").split("?")[0]; return TABS.some(([t]) => t === id) ? id : "registry"; };

export default function App() {
  // Opened from Customer Agent LAB: preselect the matching story (Lifecycle tab) and persona (handoffMap.js), once, on load.
  const [handoff] = useState(() => readReturnContext(window.location.search));
  const [catalog, setCatalog] = useState(null);
  const [world, setWorld] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [info, setInfo] = useState(null);
  const [reload, setReload] = useState(0); // bumped after a switch: the page below remounts and shows freshly fetched data
  const [modeError, setModeError] = useState("");
  const [tab, setTab] = useState(() => (!window.location.hash && scenarioFor(handoff) ? "lifecycle" : tabFromHash()));
  const [theme, setTheme] = useState(() => (["light", "dark"].includes(read("areg.theme", "")) ? read("areg.theme", "") : "system"));
  const [fontStep, setFontStep] = useState(() => (["S", "M", "L"].includes(read("areg.font", "")) ? read("areg.font", "") : "M"));
  const [present, setPresent] = useState(() => setPresenter(initPresenter() || read("areg.present", "0") === "1"));

  const refresh = useCallback(async () => { const w = await loadWorld(); setWorld(w); return w; }, []);
  useEffect(() => { Promise.all([getCatalog(verticalFor(handoff) || undefined), refresh()]).then(([c]) => setCatalog(c)).catch((e) => setLoadError(e.message)); }, [refresh, handoff]);
  useEffect(() => { getInfo().then(setInfo).catch(() => setInfo(null)); }, []);
  useEffect(() => { const on = () => setTab(tabFromHash()); window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on); }, []);
  useEffect(() => { if (theme === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { applyFontSize(fontStep); write("areg.font", fontStep); }, [fontStep]);
  useEffect(() => { if (present) document.documentElement.dataset.present = "1"; else delete document.documentElement.dataset.present; }, [present]);
  useEffect(() => {
    const onKey = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName) || event.target?.isContentEditable) return;
      if (event.key === "p" || event.key === "P") {
        event.preventDefault();
        setPresent((current) => setPresenter(!current));
      } else if (event.key === "Escape" && presenterOn()) {
        event.preventDefault();
        setPresent(setPresenter(false));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const selectMode = useCallback(async (source) => {
    setModeError("");
    try {
      setInfo(await setMode(source));
      const [c] = await Promise.all([getCatalog(), refresh()]);
      setCatalog(c);
      setReload((n) => n + 1);
    } catch (e) {
      setModeError(e.message);
      getInfo().then(setInfo).catch(() => {});
    }
  }, [refresh]);

  const shell = (body) => (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <ReturnLink app="agent-registry-demo" />
      {body}
      <ModeModal mode={info ? (info.source === "real" ? "real" : "mock") : null} lines={MODE_LINES} storageKey="areg-mode" />
    </>
  );
  return shell(<Shell key={reload} loadError={loadError} ready={Boolean(catalog && world)} info={info} onSelectMode={selectMode} modeError={modeError} catalog={catalog} setCatalog={setCatalog} world={world} refresh={refresh} tab={tab} theme={theme} setTheme={setTheme} fontStep={fontStep} setFontStep={setFontStep} present={present} setPresent={setPresent} initialScenario={scenarioFor(handoff)} />);
}

function Shell({ loadError, ready, info, onSelectMode, modeError, catalog, setCatalog, world, refresh, tab, theme, setTheme, fontStep, setFontStep, present, setPresent, initialScenario }) {
  const [run, setRun] = useState(null);
  const [scenarioId, setScenarioId] = useState(() => (catalog?.scenarios?.some((s) => s.id === initialScenario) ? initialScenario : catalog?.scenarios?.[0]?.id || ""));
  useEffect(() => { if (catalog?.scenarios?.length && !scenarioId) setScenarioId(catalog.scenarios.some((s) => s.id === initialScenario) ? initialScenario : catalog.scenarios[0].id); }, [catalog, initialScenario, scenarioId]);
  const [running, setRunning] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [runError, setRunError] = useState(null);
  const [cursor, setCursor] = useState(-1);
  const [boxes, setBoxes] = useState(START_BOXES);
  const [selected, setSelected] = useState(null);
  const [live, setLive] = useState([]);
  const [resetNote, setResetNote] = useState("");
  const tabRefs = useRef({});

  const cast = useMemo(() => catalog?.verticals?.find((v) => v.id === catalog.vertical)?.cast || {}, [catalog]);
  const addLive = useCallback((m) => setLive((l) => [...l, m]), []);

  const pickVertical = useCallback(async (id) => {
    const next = await getCatalog(id);
    setCatalog(next); setRun(null); setCursor(-1);
  }, [setCatalog]);

  const vertical = catalog?.vertical || "";
  const doRun = useCallback(async () => {
    setRunning(true); setRunError(null);
    try { setRun(await runScenario(scenarioId, vertical)); setCursor(0); }
    catch (e) { setRunError(e.message); } finally { setRunning(false); }
  }, [scenarioId, vertical]);

  const resetAll = useCallback(async () => {
    try { await resetServer(); await refresh(); setRun(null); setCursor(-1); setBoxes(START_BOXES); setSelected(null); setLive([]); setResetNote("Reset: every mock key, grant, usage counter and event is gone, and the diagram is back to its starting positions."); }
    catch (e) { setResetNote(`Reset failed: ${e.message}`); }
  }, [refresh]);

  const setThemePersist = useCallback((value) => { setTheme(value); write("areg.theme", value); }, [setTheme]);
  const togglePresent = useCallback(() => setPresent(setPresenter(!presenterOn())), [setPresent]);

  const go = useCallback((id) => { window.location.hash = `#/${id}`; }, []);
  const onTabKey = useCallback((event) => {
    const i = TABS.findIndex(([id]) => id === tab);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const [id] = TABS[(to + TABS.length) % TABS.length];
    go(id); tabRefs.current[id]?.focus();
  }, [tab, go]);
  const closeMenuOnTab = useCallback((event) => {
    const link = event.target.closest("a[href]");
    if (!link || link.getAttribute("href") === "#") return;
    const menu = document.querySelector('[data-testid="menu-button"]');
    if (menu?.getAttribute("aria-expanded") === "true") { menu.click(); menu.focus(); }
  }, []);

  const app = { catalog, cast, world, refresh, selected, setSelected, live, addLive, run, scenarioId, setScenarioId, doRun, running, runError, cursor, setCursor, boxes, setBoxes, present, theme, mode: info?.source, go };
  const panelReady = TABS.some(([id]) => id === tab);

  return (
    <>
      <header className="shell-bar" onClick={closeMenuOnTab}>
        <span className="shell-brand">
          <span className="brand-mark" aria-hidden="true">AR</span>
          <span className="shell-brand__text"><h1>Agent Registry Lifecycle</h1><span className="shell-brand__tag">Non-human identity, from register to retire</span></span>
        </span>
        <div className="tabbar shell-bar__nav" role="tablist" aria-label="Sections" onKeyDown={onTabKey}>
          {TABS.map(([id, label]) => (
            <button key={id} id={`tab-${id}`} ref={(el) => { tabRefs.current[id] = el; }} type="button" role="tab" aria-selected={id === tab} aria-controls="main" tabIndex={id === tab ? 0 : -1} className="tab" onClick={() => go(id)}>{label}</button>
          ))}
        </div>
        {ready && !loadError && <TopMenu
            mode={{ value: info?.source === "real" ? "real" : "mock", onChange: onSelectMode, realAvailable: info ? info.realAvailable === true : null, realHint: info?.realReason }}
            vertical={{ value: catalog.vertical, onChange: pickVertical, options: catalog.verticals.map((v) => v.id) }}
            theme={{ value: theme === "system" ? "auto" : theme, onChange: setThemePersist }}
            fontSize={{ value: fontStep, onChange: setFontStep }}
            present={{ active: present, onToggle: togglePresent, label: "Present (P)" }}
            talkTrack={{ active: tab === "talk", onToggle: () => go("talk") }}
            help={{ onClick: () => setHelpOpen(true), title: "What this lab is, and what is simulated" }}
            version={info?.version || null}
            onReset={resetAll}
            extra={<><ShelfLink /><ReturnLink app="agent-registry-demo" variant="header" /><VerifyMark id="agent-registry-demo" /></>}
          >
            <nav className="sheet__nav" aria-label="Menu sections">
              {TABS.map(([id, label]) => <a key={id} href={`#/${id}`} id={`sheet-tab-${id}`} aria-current={id === tab ? "page" : undefined} onClick={() => go(id)}>{label}</a>)}
              <label className="sheet__vertical">Vertical
                <select aria-label="Vertical" data-testid="sheet-vertical-select" value={catalog.vertical} onChange={(event) => pickVertical(event.target.value)}>
                  {catalog.verticals.map((v) => <option key={v.id} value={v.id}>{v.id}</option>)}
                </select>
              </label>
            </nav>
          </TopMenu>}
      </header>
      {modeError && <p className="alert page" role="alert" data-testid="mode-error">{modeError}</p>}
      <p className="muted page" role="status" data-testid="reset-note" style={{ paddingBottom: 0, paddingTop: 0 }}>{resetNote}</p>
      <main className="page" id="main" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={-1}>
        {loadError ? <p className="alert" role="alert">Could not reach the mock server: {loadError}</p>
          : !ready || !panelReady ? <p className="muted" role="status">Loading the mock registry...</p>
            : (
              <>
                {info?.source === "mock" ? <MockPrivilegeCard /> : <PrivilegeCheck skipInMock primaryRetry={PRIMARY_RETRY_TABS.includes(tab)} />}
                <RealGatewayTrace info={info} />
                <p className="lede" data-admin-only>{fill("{{custodian}} registers {{agent_label}}, grants it to {{app}}, rotates it by replacement and retires it. Switch the persona to change the cast.", cast)}</p>
                {tab === "registry" && <RegistryTab app={app} />}
                {tab === "lifecycle" && <LifecycleTab app={app} />}
                {tab === "gateway" && <GatewayTab app={app} />}
                {tab === "diagram" && <DiagramTab app={app} />}
                {tab === "raw" && <RawTab app={app} />}
                {tab === "talk" && <TalkTrackTab app={app} />}
              </>
            )}
      </main>
      <HelpDialog isOpen={helpOpen} onClose={() => setHelpOpen(false)} sections={HELP_SECTIONS} docsUrl="https://github.com/curtismu7/agent-registry-demo-LAB#readme" />
    </>
  );
}
