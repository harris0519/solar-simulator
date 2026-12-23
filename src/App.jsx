import { useEffect, useMemo, useState } from 'react';
import { buildCatalog, byId, label } from './lib/catalog.js';
import { DEFAULT_SETTINGS, INVERTER_TYPES_FOR, MONTHS, SYSTEM_TYPES } from './lib/defaults.js';
import { applianceVerdict, autoString, autoStringController, batteryBank, loadProfile, runChecks, simulate } from './lib/sim.js';
import { fmt, hourLabel, peso, reducedMotion, useAnimatedNumber, useLocalStorage } from './lib/hooks.js';
import SystemDiagram from './components/SystemDiagram.jsx';
import { DayChart, HourTable, SocChart, YearChart } from './components/Charts.jsx';
import { CustomForm, Picker, specLine } from './components/Modals.jsx';
import { GoodToKnow, PriceGuide, benchmark } from './components/Guides.jsx';
import WiringDiagram from './components/WiringDiagram.jsx';
import { designWiring } from './lib/wiring.js';
import { SetupCard, TipsCard } from './components/Setup.jsx';
import { buildTips, setupSteps } from './lib/guide.js';

const START = {
  systemType: 'hybrid', locationId: null, month: 'avg',
  panelId: null, panelCount: 1, perString: 1, autoString: true,
  inverterId: null, inverterCount: 1,
  batteryId: null, batteryCount: 1,
  topology: 'aio', controllerId: null, controllerCount: 1,
  loads: null, settings: {}, runs: { pv: 20, batt: 2, ac: 15 },
  custom: { panels: [], inverters: [], batteries: [], appliances: [], controllers: [] },
};

const LED = [/led bulb/i, /led/i];
const FAN = [/stand fan/i, /fan/i];
const REF = [/refrigerator.*inverter/i, /refrigerator/i];
const TV = [/tv 4[23]/i, /tv 32/i, /tv/i];
const LOAD_PRESETS = {
  Essentials: [[LED, 5, 6, 18], [FAN, 2, 10, 20], [REF, 1, 24, 0], [TV, 1, 5, 18], [[/router/i], 1, 24, 0], [[/phone/i], 3, 3, 22]],
  'Family home': [[LED, 8, 6, 18], [FAN, 3, 10, 20], [REF, 1, 24, 0], [TV, 1, 5, 18], [[/router/i], 1, 24, 0], [[/air ?con split 1(\.0)? ?hp inverter/i, /air ?con.*1(\.0)? ?hp.*inverter/i, /air ?con/i], 1, 8, 21], [[/rice cooker, mid/i, /rice cooker/i], 1, 1, 11], [[/washing machine, top/i, /washing/i], 1, 1, 9], [[/laptop/i], 2, 8, 9]],
  'Sari-sari store': [[[/chest/i, /freezer/i], 1, 24, 0], [REF, 1, 24, 0], [LED, 4, 12, 6], [FAN, 2, 12, 8], [TV, 1, 10, 8]],
};

let uid = 0;
const newId = () => `l${Date.now().toString(36)}${uid++}`;
function presetLoads(name, appliances) {
  return LOAD_PRESETS[name].map(([res, qty, hours, start]) => {
    let a;
    for (const re of res) { a = appliances.find((x) => re.test(x.name)); if (a) break; }
    return a && { id: newId(), applianceId: a.id, qty, hours, start };
  }).filter(Boolean);
}

function Stepper({ value, onChange, min = 0, max = 999, label: aria }) {
  return (
    <span className="stepper">
      <button onClick={() => onChange(Math.max(min, value - 1))} aria-label={`Fewer ${aria}`}>−</button>
      <input value={value} inputMode="numeric" aria-label={aria}
        onChange={(e) => { const n = parseInt(e.target.value, 10); onChange(Number.isNaN(n) ? min : Math.min(max, Math.max(min, n))); }} />
      <button onClick={() => onChange(Math.min(max, value + 1))} aria-label={`More ${aria}`}>+</button>
    </span>
  );
}

function Metric({ label: name, value, digits = 1, unit, prefix = '', sub, tone }) {
  const v = useAnimatedNumber(value ?? 0);
  return (
    <div className={`metric${tone ? ` ${tone}` : ''}`}>
      <span className="metric-label">{name}</span>
      <span className="metric-value">{value == null ? '—' : <>{prefix}{fmt(v, digits)}<small>{unit}</small></>}</span>
      {sub && <span className="metric-sub">{sub}</span>}
    </div>
  );
}

function CompCard({ kind, title, item, count, onCount, onChoose, missing, children }) {
  return (
    <div className={`comp${item ? '' : ' empty'}`}>
      <div className="comp-head">
        <span className="comp-kind">{title}</span>
        <button className="link" onClick={onChoose}>{item ? 'Change' : 'Choose'}</button>
      </div>
      {item ? (
        <>
          <div className="comp-name">{label(item)}{item.custom && <em className="tag custom">Custom</em>}{item.generic && <em className="tag">Typical specs</em>}{item.priceConfidence === 'low' && <em className="tag weak">Unverified price</em>}</div>
          <div className="comp-spec">{specLine(kind, item)}</div>
          <div className="comp-row">
            <Stepper value={count ?? 1} onChange={onCount} min={kind === 'batteries' ? 0 : 1} label={title} />
            <span className="comp-price">{item.price != null ? <>{peso(item.price * count)} <small>({peso(item.price)} each)</small></> : <small>No price on file</small>}</span>
          </div>
          {children}
        </>
      ) : (
        <>
          <button className="btn ghost" onClick={onChoose}>Choose {title.toLowerCase()}</button>
          {missing && <p className="hint">{missing}</p>}
        </>
      )}
    </div>
  );
}

const ICON = { critical: '⛔', warning: '⚠️', good: '✅', info: 'ℹ️' };
const START_HOURS = Array.from({ length: 24 }, (_, h) => h);

export default function App() {
  const [cfg, setCfg] = useLocalStorage('solar-sim-ph:v2', START);
  const [hour, setHour] = useState(12);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [outage, setOutage] = useState(false);
  const [modal, setModal] = useState(null);
  const up = (patch) => setCfg((c) => ({ ...c, ...patch }));
  const setS = (patch) => setCfg((c) => ({ ...c, settings: { ...c.settings, ...patch } }));

  const catalog = useMemo(() => buildCatalog(cfg.custom), [cfg.custom]);
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...catalog.constants, ...cfg.settings }), [catalog.constants, cfg.settings]);
  const loads = useMemo(() => (cfg.loads ?? []).filter((l) => byId(catalog.appliances, l.applianceId)), [cfg.loads, catalog.appliances]);
  const setLoads = (fn) => up({ loads: typeof fn === 'function' ? fn(loads) : fn });

  const panel = byId(catalog.panels, cfg.panelId);
  const inverter = byId(catalog.inverters, cfg.inverterId);
  const battery = byId(catalog.batteries, cfg.batteryId);
  const bench = benchmark(catalog.benchmarks, cfg.systemType, panel ? (panel.watts * cfg.panelCount) / 1000 : 0);
  const location = byId(catalog.locations, cfg.locationId) || catalog.locations[0];
  const controllerMode = cfg.systemType === 'off_grid' && cfg.topology === 'controller';
  const controller = controllerMode ? byId(catalog.controllers, cfg.controllerId) : null;
  const allowedInverters = controllerMode ? ['battery_inverter', 'off_grid'] : INVERTER_TYPES_FOR[cfg.systemType];
  const preBank = controllerMode ? batteryBank(inverter, battery, cfg.batteryCount) : null;
  const perString = !cfg.autoString ? cfg.perString
    : controllerMode ? autoStringController(panel, controller, preBank?.compatible ? preBank.voltage : inverter?.battV, cfg.panelCount, settings)
      : autoString(panel, inverter, cfg.panelCount, settings);
  const pshFor = (m) => (m === 'avg' ? location.pshAnnual : location.pshMonthly[m]);

  const profile = useMemo(() => loadProfile(loads, catalog.appliances), [loads, catalog.appliances]);
  const base = { systemType: cfg.systemType, panel, panelCount: cfg.panelCount, perString, controller, controllerCount: cfg.controllerCount, controllerMode, inverter, inverterCount: cfg.inverterCount, battery, batteryCount: cfg.batteryCount, profile, settings };
  const sim = useMemo(() => simulate({ ...base, psh: pshFor(cfg.month), outage: outage && cfg.systemType !== 'off_grid' }),
    [cfg.systemType, panel, cfg.panelCount, perString, controller, cfg.controllerCount, controllerMode, inverter, cfg.inverterCount, battery, cfg.batteryCount, profile, settings, cfg.month, location, outage]);
  const months = useMemo(() => MONTHS.map((_, m) => {
    const r = simulate({ ...base, psh: pshFor(m) });
    return { psh: pshFor(m), potential: r.totals.potential, unmet: r.totals.unmet, savings: r.savingsDay };
  }), [cfg.systemType, panel, cfg.panelCount, perString, controller, cfg.controllerCount, controllerMode, inverter, cfg.inverterCount, battery, cfg.batteryCount, profile, settings, location]);
  const checks = useMemo(() => runChecks({ ...cfg, panel, inverter, battery, perString, location, loads, settings, controllerMode, controller }, sim),
    [cfg, panel, inverter, battery, perString, location, loads, settings, sim, controllerMode, controller]);

  const runs = { pv: 20, batt: 2, ac: 15, ...cfg.runs };
  const wiring = useMemo(() => designWiring({ systemType: cfg.systemType, panel, panelCount: cfg.panelCount, perString, inverter, inverterCount: cfg.inverterCount, bank: sim.bank, settings, runs, controllerMode, controller, controllerCount: cfg.controllerCount }),
    [controllerMode, controller, cfg.controllerCount, cfg.systemType, panel, cfg.panelCount, perString, inverter, cfg.inverterCount, sim.bank, settings, runs.pv, runs.batt, runs.ac]);

  useEffect(() => {
    if (!playing) return undefined;
    const t = setInterval(() => setHour((h) => (h + 1) % 24), 1300);
    return () => clearInterval(t);
  }, [playing]);

  const row = sim.day[hour];
  const hasBatt = cfg.systemType !== 'grid_tied';
  const hasGrid = cfg.systemType !== 'off_grid';
  const annualSavings = months.reduce((a, m, i) => a + m.savings * [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i], 0);
  const costLines = [
    panel && { name: label(panel), qty: cfg.panelCount, price: panel.price, source: panel.source },
    controllerMode && controller && { name: label(controller), qty: cfg.controllerCount, price: controller.price, source: controller.source },
    inverter && { name: label(inverter), qty: cfg.inverterCount, price: inverter.price, source: inverter.source },
    hasBatt && battery && cfg.batteryCount > 0 && { name: label(battery), qty: cfg.batteryCount, price: battery.price, source: battery.source },
  ].filter(Boolean);
  const missing = costLines.filter((l) => l.price == null);
  const partsTotal = costLines.reduce((a, l) => a + (l.price ?? 0) * l.qty, 0);
  const installCost = (settings.installPerKw || 0) * sim.arrayKw;
  const total = partsTotal + installCost;
  const payback = !missing.length && total > 0 && annualSavings > 0 ? total / annualSavings : null;

  const setSystemType = (t) => {
    const patch = { systemType: t };
    // Swap an inverter that no longer fits; never pick one the user has not chosen.
    if (inverter && !INVERTER_TYPES_FOR[t].includes(inverter.type)) {
      const next = catalog.inverters.find((i) => i.type === INVERTER_TYPES_FOR[t][0] && i.acW >= inverter.acW) || catalog.inverters.find((i) => i.type === INVERTER_TYPES_FOR[t][0]);
      patch.inverterId = next?.id ?? null;
    }
    if (t === 'off_grid') setOutage(false);
    up(patch);
  };
  const setTopology = (topology) => {
    const patch = { topology };
    const v = inverter?.battV ?? 48;
    if (topology === 'controller') {
      if (inverter && inverter.type !== 'battery_inverter') {
        const list = catalog.inverters.filter((i) => i.type === 'battery_inverter');
        patch.inverterId = (list.find((i) => i.battV === v && i.acW >= inverter.acW * 0.8) || list.find((i) => i.battV === v) || list[0])?.id ?? null;
      }
    } else if (inverter?.type === 'battery_inverter') {
      const list = catalog.inverters.filter((i) => i.type === 'off_grid');
      patch.inverterId = (list.find((i) => i.battV === v && i.acW >= inverter.acW) || list[0])?.id ?? null;
    }
    up(patch);
  };

  const pick = (kind, c) => {
    if (kind === 'appliances') setLoads((ls) => [...ls, { id: newId(), applianceId: c.id, qty: 1, hours: c.hours ?? 1, start: c.start ?? 8 }]);
    else up({ [{ panels: 'panelId', inverters: 'inverterId', batteries: 'batteryId', controllers: 'controllerId' }[kind]]: c.id, ...(kind === 'batteries' && !cfg.batteryCount ? { batteryCount: 1 } : {}) });
    setModal(null);
  };
  const saveCustom = (kind, c) => {
    setCfg((prev) => {
      const list = prev.custom[kind] || [];
      const custom = { ...prev.custom, [kind]: list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [c, ...list] };
      const next = { ...prev, custom };
      if (kind === 'appliances') {
        const cur = prev.loads ?? loads;
        if (!cur.some((l) => l.applianceId === c.id)) next.loads = [...cur, { id: newId(), applianceId: c.id, qty: 1, hours: c.hours, start: c.start }];
      } else next[{ panels: 'panelId', inverters: 'inverterId', batteries: 'batteryId', controllers: 'controllerId' }[kind]] = c.id;
      return next;
    });
    setModal(null);
  };
  const deleteCustom = (kind, c) => setCfg((prev) => ({ ...prev, custom: { ...prev.custom, [kind]: prev.custom[kind].filter((x) => x.id !== c.id) } }));
  const patchLoad = (id, patch) => setLoads((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const steps = setupSteps({ systemType: cfg.systemType, controllerMode, panel, panelCount: cfg.panelCount, inverter, inverterCount: cfg.inverterCount, controller, controllerCount: cfg.controllerCount, battery, batteryCount: cfg.batteryCount, loads });
  const ready = steps.every((s) => s.done || !s.required);
  const blockers = ready ? checks.filter((c) => c.blocking) : [];
  const running = ready && !blockers.length;
  const stepFor = Object.fromEntries(steps.map((s) => [s.key, s]));
  const tips = buildTips({ systemType: cfg.systemType, controllerMode, panel, panelCount: cfg.panelCount, inverter, controller, battery, batteryCount: cfg.batteryCount, loads, profile, sim, psh: pshFor(cfg.month), ready: running, rateSet: cfg.settings?.rate != null, hasTariffs: catalog.tariffs.length > 0, outage });
  const sceneLoads = loads.map((l) => { const a = byId(catalog.appliances, l.applianceId); return { id: l.id, name: a.name, category: a.category, qty: l.qty }; });
  const diagramCfg = { ...cfg, panelCount: panel ? cfg.panelCount : 0, batteryCount: battery ? cfg.batteryCount : 0 };

  const priced = (list) => list.filter((x) => !x.generic && !x.custom).length;

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1><span className="logo" aria-hidden="true" />Solar System Simulator <small>Philippines</small></h1>
          <p>Add your devices and appliances, then watch a typical day play out.</p>
        </div>
        <div className="top-meta">
          {catalog.retrieved
            ? <span>{priced(catalog.panels)} panels · {priced(catalog.inverters)} inverters · {priced(catalog.batteries)} batteries · prices seen {catalog.retrieved}</span>
            : <span>Using typical reference components (no prices)</span>}
          <button className="link" onClick={() => { if (window.confirm('Reset everything, including your custom components?')) setCfg(START); }}>Reset</button>
        </div>
      </header>

      <main className="layout">
        <section className="build">
          <div className="card">
            <h2>1. System type</h2>
            <div className="seg" role="radiogroup" aria-label="System type">
              {SYSTEM_TYPES.map((t) => (
                <button key={t.id} role="radio" aria-checked={cfg.systemType === t.id} className={cfg.systemType === t.id ? 'on' : ''} onClick={() => setSystemType(t.id)}>{t.label}</button>
              ))}
            </div>
            <p className="hint">{SYSTEM_TYPES.find((t) => t.id === cfg.systemType).blurb}</p>
            {cfg.systemType === 'off_grid' && (
              <>
                <div className="seg two-opt" role="radiogroup" aria-label="Inverter setup" style={{ marginTop: 10 }}>
                  <button role="radio" aria-checked={!controllerMode} className={!controllerMode ? 'on' : ''} onClick={() => setTopology('aio')}>All-in-one inverter</button>
                  <button role="radio" aria-checked={controllerMode} className={controllerMode ? 'on' : ''} onClick={() => setTopology('controller')}>Charge controller + inverter</button>
                </div>
                <p className="hint">{controllerMode ? 'Panels feed a solar charge controller that charges the battery. A separate inverter turns battery power into 230 V.' : 'One unit holds the solar charger, battery charger and inverter.'}</p>
              </>
            )}
            <div className="two">
              <label>Location
                <select value={location.id} onChange={(e) => up({ locationId: e.target.value })}>
                  {catalog.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </label>
              <label>Month
                <select value={cfg.month} onChange={(e) => up({ month: e.target.value === 'avg' ? 'avg' : Number(e.target.value) })}>
                  <option value="avg">Yearly average</option>
                  {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
                </select>
              </label>
            </div>
            <p className="hint">{fmt(pshFor(cfg.month), 2)} peak sun hours per day{location.approx ? ' (approximate)' : ''}.</p>
          </div>

          <div className="card">
            <h2>2. Components</h2>
            <CompCard kind="panels" missing={stepFor.panels?.message} title="Solar panels" item={panel} count={cfg.panelCount} onCount={(n) => up({ panelCount: n })} onChoose={() => setModal({ mode: 'pick', kind: 'panels' })}>
              <div className="comp-foot">
                <span><b>{fmt(sim.arrayKw, 2)} kWp</b> array</span>
                {(controllerMode || inverter?.type !== 'micro') && (
                  <span className="strings">
                    <label className="check"><input type="checkbox" checked={cfg.autoString} onChange={(e) => up({ autoString: e.target.checked, perString })} /> Auto strings</label>
                    {cfg.autoString
                      ? <span>{Math.ceil(cfg.panelCount / perString)} × {perString} in series</span>
                      : <span><input className="mini" value={cfg.perString} inputMode="numeric" aria-label="Panels per string" onChange={(e) => up({ perString: Math.max(1, parseInt(e.target.value, 10) || 1) })} /> per string</span>}
                  </span>
                )}
              </div>
            </CompCard>
            {controllerMode && (
              <CompCard kind="controllers" missing={stepFor.controllers?.message} title="Charge controller" item={controller} count={cfg.controllerCount} onCount={(n) => up({ controllerCount: n })} onChoose={() => setModal({ mode: 'pick', kind: 'controllers' })}>
                {controller && sim.bankOk && <div className="comp-foot"><span>Passes up to <b>{fmt(sim.ctrlKw, 2)} kW</b> into the {fmt(sim.bank.voltage, 1)} V battery{sim.pwmFactor < 1 ? ` · PWM uses ${Math.round(sim.pwmFactor * 100)}% of panel output` : ''}</span></div>}
              </CompCard>
            )}
            <CompCard kind="inverters" missing={stepFor.inverters?.message} title="Inverter" item={inverter} count={cfg.inverterCount} onCount={(n) => up({ inverterCount: n })} onChoose={() => setModal({ mode: 'pick', kind: 'inverters' })}>
              <div className="comp-foot"><span><b>{fmt(sim.invKw, 1)} kW</b> continuous · {fmt(sim.surgeKw, 1)} kW surge</span></div>
            </CompCard>
            {hasBatt && (
              <CompCard kind="batteries" missing={stepFor.batteries?.message} title="Battery" item={battery} count={cfg.batteryCount} onCount={(n) => up({ batteryCount: n })} onChoose={() => setModal({ mode: 'pick', kind: 'batteries' })}>
                {sim.bank && sim.bank.compatible && sim.bank.used > 0 && (
                  <div className="comp-foot"><span><b>{fmt(sim.bank.kwh, 1)} kWh</b> bank · {fmt(sim.bank.usableKwh, 1)} usable · {sim.bank.series > 1 ? `${sim.bank.series} in series × ${sim.bank.strings}` : `${sim.bank.strings} in parallel`} · {fmt(sim.bank.voltage, 1)} V</span></div>
                )}
              </CompCard>
            )}
          </div>

          <div className="card">
            <div className="card-head">
              <h2>3. Appliances</h2>
              <button className="btn primary small" onClick={() => setModal({ mode: 'pick', kind: 'appliances' })}>+ Add</button>
            </div>
            <div className="chips">
              {Object.keys(LOAD_PRESETS).map((p) => <button key={p} onClick={() => setLoads(presetLoads(p, catalog.appliances))}>{p}</button>)}
              <button onClick={() => setLoads([])}>Clear</button>
            </div>
            <ul className="loads">
              {loads.map((l) => {
                const a = byId(catalog.appliances, l.applianceId);
                const v = blockers.length ? { level: 'critical', text: 'Not calculated' } : applianceVerdict(a, sim, cfg.systemType);
                return (
                  <li key={l.id}>
                    <div className="load-top">
                      <span className="load-name">{a.name}{a.custom && <em className="tag custom">Custom</em>}</span>
                      <button className="icon-btn" onClick={() => setLoads((ls) => ls.filter((x) => x.id !== l.id))} aria-label={`Remove ${a.name}`}>✕</button>
                    </div>
                    <div className="load-meta">
                      <span>{fmt(a.watts, 0)} W</span>
                      <span className={`badge ${v.level}`}>{v.text}</span>
                      <span className="load-kwh">{fmt((a.watts * l.qty * (a.duty ?? 1) * l.hours) / 1000, 2)} kWh/day</span>
                    </div>
                    <div className="load-ctl">
                      <Stepper value={l.qty} min={1} max={99} onChange={(n) => patchLoad(l.id, { qty: n })} label={`${a.name} quantity`} />
                      <label><input className="mini" value={l.hours} inputMode="decimal" aria-label="Hours per day"
                        onChange={(e) => patchLoad(l.id, { hours: e.target.value === '' ? '' : Math.min(24, Math.max(0, Number(e.target.value) || 0)) })} /> h/day</label>
                      <label>from <select value={l.start} disabled={Number(l.hours) >= 24} onChange={(e) => patchLoad(l.id, { start: Number(e.target.value) })}>
                        {START_HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                      </select></label>
                    </div>
                  </li>
                );
              })}
              {!loads.length && <li className="empty">No appliances yet. Tap + Add, or start from a preset above.</li>}
            </ul>
          </div>

          <details className="card">
            <summary><h2>4. Rates and assumptions</h2></summary>
            {catalog.tariffs.length > 0 && (
              <label>Utility
                <select value="" onChange={(e) => { const t = catalog.tariffs[Number(e.target.value)]; if (t) setS({ rate: t.rate, ...(t.generation ? { exportRate: t.generation } : {}) }); }}>
                  <option value="">Pick to fill in the rate…</option>
                  {catalog.tariffs.map((t, i) => <option key={t.utility} value={i}>{t.utility}: ₱{t.rate}/kWh{t.month ? ` (${t.month})` : ''}</option>)}
                </select>
              </label>
            )}
            <div className="two">
              {[['rate', 'Electricity rate (₱/kWh)', 1], ['exportRate', 'Export credit (₱/kWh)', 1], ['tempLoss', 'Heat loss (%)', 100], ['soilingLoss', 'Dust loss (%)', 100], ['wiringLoss', 'Wiring loss (%)', 100], ['otherLoss', 'Other losses (%)', 100], ['installPerKw', 'Install cost (₱ per kWp)', 1]].map(([k, name, mult]) => (
                <label key={k}>{name}
                  <input value={Math.round(settings[k] * mult * 100) / 100} inputMode="decimal" onChange={(e) => setS({ [k]: Math.max(0, Number(e.target.value) || 0) / mult })} />
                </label>
              ))}
            </div>
            {hasGrid && <label className="check"><input type="checkbox" checked={settings.netMetering} onChange={(e) => setS({ netMetering: e.target.checked })} /> Net metering (sell surplus to the utility)</label>}
            <p className="hint">Overall, {Math.round(sim.derate * sim.eff * 100)}% of the panels' rated output reaches your appliances.</p>
          </details>
        </section>

        <section className="view">
          <SetupCard steps={steps} ready={ready} presets={Object.keys(LOAD_PRESETS)}
            onAction={(kind) => setModal({ mode: 'pick', kind })}
            onPreset={(p) => setLoads(presetLoads(p, catalog.appliances))} />
          {blockers.length > 0 && (
            <div className="card blocked">
              <h2>These parts cannot work together</h2>
              <p className="hint">Nothing is calculated or animated until this is fixed, because the numbers would not describe a system that can run.</p>
              <ul className="checks">
                {blockers.map((c) => (
                  <li key={c.id + c.title} className="critical">
                    <span className="check-icon" aria-hidden="true">{ICON.critical}</span>
                    <div><strong>{c.title}</strong><p>{c.detail}</p></div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="card stage">
            <SystemDiagram row={running ? row : sim.day[9]} sim={sim} cfg={diagramCfg} live={running} loads={sceneLoads} have={{ inverter: !!inverter, battery: !!battery, controller: !!controller }} onPick={(kind) => setModal({ mode: 'pick', kind })} controllerMode={controllerMode} controllerLabel={label(controller)} outage={outage && hasGrid} panelLabel={label(panel)} inverterLabel={label(inverter)} batteryLabel={label(battery)} />
            {running && (<>
            <div className="scrub">
              <button className="btn round" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play the day'}>{playing ? '❚❚' : '▶'}</button>
              <input type="range" min="0" max="23" value={hour} aria-label="Time of day" onChange={(e) => { setPlaying(false); setHour(Number(e.target.value)); }} />
              <span className="scrub-time">{hourLabel(hour)}</span>
              {hasGrid && <label className={`switch${outage ? ' on' : ''}`}><input type="checkbox" checked={outage} onChange={(e) => setOutage(e.target.checked)} /> Simulate brownout</label>}
            </div>
            <div className="running">
              <span className="running-label">Running now</span>
              {row.active.length ? row.active.map((a) => <span key={a.id} className="run-chip">{a.qty > 1 ? `${a.qty}× ` : ''}{a.name}</span>) : <span className="muted">Nothing scheduled this hour</span>}
            </div>
            </>)}
            <p className="hint stage-hint">The house fills in as you add things. Click the roof, a room or the equipment to add or change it.</p>
          </div>
          {!running && <TipsCard tips={tips} />}
          {running && (<>

          <div className="metrics">
            <Metric label="Solar produced" value={sim.totals.potential} unit=" kWh/day" sub={`${fmt(sim.arrayKw, 2)} kWp array`} />
            <Metric label="Appliances use" value={sim.totals.load} unit=" kWh/day" sub={`peak ${fmt(sim.peakLoadKw, 2)} kW`} />
            <Metric label="Covered by solar" value={sim.selfSufficiency * 100} digits={0} unit="%" sub={hasBatt ? 'direct and via battery' : 'used as it is produced'} tone={sim.selfSufficiency > 0.8 ? 'good' : ''} />
            {hasGrid
              ? <Metric label="Bought from grid" value={sim.totals.gridImport} unit=" kWh/day" sub={sim.totals.gridExport > 0.05 ? `sold ${fmt(sim.totals.gridExport, 1)} kWh` : outage ? 'grid is down' : 'nothing sold'} />
              : <Metric label="Not powered" value={sim.totals.unmet} unit=" kWh/day" sub={sim.unmetHours ? `${sim.unmetHours} hour(s) short` : 'fully covered'} tone={sim.totals.unmet > 0.01 ? 'crit' : 'good'} />}
            {hasBatt && <Metric label="Battery backup" value={sim.backupHours} unit=" h" sub="at your average use, no sun" />}
            <Metric label={hasGrid ? 'Bill savings' : 'Value of energy'} value={annualSavings / 12} digits={0} prefix="₱" unit="/month" sub={`${peso(annualSavings)} a year`} tone="good" />
          </div>

          <div className="card">
            <h2>What to know about this system</h2>
            <ul className="checks">
              {checks.map((c) => (
                <li key={c.id + c.title} className={c.level}>
                  <span className="check-icon" aria-hidden="true">{ICON[c.level]}</span>
                  <div><strong>{c.title}</strong><p>{c.detail}</p></div>
                </li>
              ))}
            </ul>
          </div>

          <TipsCard tips={tips} />

          <div className="card">
            <h2>Where your power comes from, hour by hour</h2>
            <p className="hint">Typical {cfg.month === 'avg' ? 'day (yearly average sun)' : `${MONTHS[cfg.month]} day`} in {location.name}{outage && hasGrid ? ', with the grid down' : ''}. Click an hour to jump there.</p>
            <DayChart day={sim.day} hour={hour} onHour={(h) => { setPlaying(false); setHour(h); }} hasBattery={hasBatt && sim.bankOk} hasGrid={hasGrid && !outage} />
            {hasBatt && sim.bankOk && (<><h3>Battery level</h3><SocChart day={sim.day} hour={hour} reserve={1 - sim.bank.dod} /></>)}
            <HourTable day={sim.day} hasBattery={hasBatt && sim.bankOk} />
          </div>

          <div className="card wiring-card">
            <h2>Wiring diagram</h2>
            <p className="hint">Wire sizes, breakers, fuses and surge protection worked out from the components you picked. Set your cable run lengths to check voltage drop.</p>
            <WiringDiagram design={wiring} controller={controller} cfg={{ ...cfg, netMetering: settings.netMetering }} runs={runs} onRuns={(r) => up({ runs: r })} panelLabel={panel && `${cfg.panelCount} × ${label(panel)}`} inverterLabel={inverter && `${cfg.inverterCount} × ${label(inverter)}`} batteryLabel={battery && `${cfg.batteryCount} × ${label(battery)}`} inverter={inverter} bank={sim.bank} sim={sim} />
          </div>

          <div className="card">
            <h2>Through the year</h2>
            <p className="hint">Click a month to simulate it.</p>
            <YearChart months={months} month={cfg.month} onMonth={(m) => up({ month: m })} loadKwh={sim.totals.load} />
          </div>

          <div className="card">
            <h2>Cost and payback</h2>
            <table className="cost">
              <tbody>
                {costLines.map((l) => (
                  <tr key={l.name}>
                    <td>{l.qty} × {l.name}{l.source && <> <a href={l.source} target="_blank" rel="noreferrer">source</a></>}</td>
                    <td>{l.price != null ? peso(l.price * l.qty) : <span className="muted">no price</span>}</td>
                  </tr>
                ))}
                {installCost > 0 && <tr><td>Mounting, wiring, protection and labour</td><td>{peso(installCost)}</td></tr>}
                <tr className="total"><td>{missing.length ? 'Total of priced items' : 'Estimated total'}</td><td>{peso(total)}</td></tr>
              </tbody>
            </table>
            <p className="hint">
              {missing.length > 0 && <>No price on file for {missing.map((m) => m.name).join(', ')}. Add it as a custom component with your quoted price to complete the total. </>}
              {payback != null && <>At {peso(annualSavings)} saved a year, {installCost ? 'this' : 'the parts alone'} pay{installCost ? 's' : ''} back in about <b>{fmt(payback, 1)} years</b>{installCost ? '' : '; a full installation takes longer'}. </>}
              {!installCost && <>Mounting, wiring, breakers and labour are not included; set a cost per kWp under Rates and assumptions. </>}
              {bench && <>Installers in the Philippines typically quote <b>{peso(Math.round(bench.min / 1000) * 1000)} to {peso(Math.round(bench.max / 1000) * 1000)}</b> for a complete {SYSTEM_TYPES.find((t) => t.id === cfg.systemType).label.toLowerCase()} system of this size{cfg.systemType === 'hybrid' ? ', depending on battery size' : ''} (<a href={bench.source} target="_blank" rel="noreferrer">source</a>). </>}
              Offsets about {fmt((sim.totals.pvToLoad + sim.totals.discharge + sim.totals.gridExport) * 365 * settings.co2PerKwh / 1000, 1)} tonnes of CO₂ a year.
            </p>
          </div>
          </>)}
          <PriceGuide bos={catalog.bos} costs={catalog.costs} />
          <GoodToKnow notes={catalog.notes} netMetering={catalog.netMetering} />
          <p className="foot">Estimates for planning only. Output uses a typical-day sun curve and average losses; real days vary with cloud, shade and roof direction. Have a licensed installer confirm string sizing, wiring and protection before buying.</p>
        </section>
      </main>

      {modal?.mode === 'pick' && (
        <Picker kind={modal.kind} items={catalog[modal.kind]} allowedTypes={allowedInverters}
          selectedId={{ panels: panel?.id, inverters: inverter?.id, batteries: battery?.id, controllers: controller?.id }[modal.kind]}
          onPick={(c) => pick(modal.kind, c)} onClose={() => setModal(null)}
          onCustom={() => setModal({ mode: 'custom', kind: modal.kind })}
          onEdit={(c) => setModal({ mode: 'custom', kind: modal.kind, edit: c })}
          onDelete={(c) => deleteCustom(modal.kind, c)} />
      )}
      {modal?.mode === 'custom' && (
        <CustomForm kind={modal.kind} initial={modal.edit} onSave={(c) => saveCustom(modal.kind, c)} onClose={() => setModal({ mode: 'pick', kind: modal.kind })} />
      )}
    </div>
  );
}
