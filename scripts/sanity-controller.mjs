import fs from 'fs';
import { simulate, runChecks, loadProfile, autoStringController, batteryBank } from '../src/lib/sim.js';
import { designWiring } from '../src/lib/wiring.js';
import { DEFAULT_SETTINGS, GENERIC_CONTROLLERS, GENERIC_INVERTERS } from '../src/lib/defaults.js';
const raw = JSON.parse(fs.readFileSync(new URL('../src/data/catalog.json', import.meta.url)));
const cat = { panels: raw.panels, batteries: raw.batteries, controllers: GENERIC_CONTROLLERS, inverters: GENERIC_INVERTERS };
const s = DEFAULT_SETTINGS;
const find = (list, re) => list.find((x) => re.test(`${x.brand} ${x.model}`));
const A = [{ id: 'f', name: 'Fridge', watts: 100, duty: 0.4, surgeMult: 3 }, { id: 'l', name: 'Lights', watts: 60 }];
const loads = [{ id: 1, applianceId: 'f', qty: 1, hours: 24, start: 0 }, { id: 2, applianceId: 'l', qty: 2, hours: 6, start: 18 }];
const cases = [
  ['12 V PWM, 2 x 100 W-class', { panel: { watts: 100, voc: 22, vmp: 18, isc: 6, imp: 5.6 }, n: 2, ctrl: /30 A PWM/, inv: /1 kW battery inverter 12 V/, batt: { type: 'lead_acid', voltage: 12, ah: 100, kwh: 1.2, dod: 0.5, rte: 0.8 }, nb: 2 }],
  ['12 V PWM with a 620 W panel (mismatch)', { panel: find(cat.panels, /620/), n: 1, ctrl: /30 A PWM/, inv: /1 kW battery inverter 12 V/, batt: { type: 'lead_acid', voltage: 12, ah: 100, kwh: 1.2, dod: 0.5, rte: 0.8 }, nb: 2 }],
  ['24 V MPPT 40 A, 4 x 620 W (too high V)', { panel: find(cat.panels, /620/), n: 4, per: 4, ctrl: /40 A MPPT/, inv: /3 kW battery inverter 24 V/, batt: { type: 'lifepo4', voltage: 25.6, ah: 100, kwh: 2.56, dod: 0.8, rte: 0.95 }, nb: 2 }],
  ['48 V MPPT 60 A x2, 8 x 620 W', { panel: find(cat.panels, /620/), n: 8, ctrl: /60 A MPPT/, nc: 2, inv: /5 kW battery inverter 48 V/, batt: find(cat.batteries, /48100/), nb: 2 }],
];
for (const [name, c] of cases) {
  const controller = find(cat.controllers, c.ctrl); const inverter = find(cat.inverters, c.inv);
  const bank = batteryBank(inverter, c.batt, c.nb);
  const per = c.per ?? autoStringController(c.panel, controller, bank.voltage, c.n, s);
  const base = { systemType: 'off_grid', panel: c.panel, panelCount: c.n, perString: per, controller, controllerCount: c.nc ?? 1, controllerMode: true, inverter, inverterCount: 1, battery: c.batt, batteryCount: c.nb, psh: 4.75, profile: loadProfile(loads, A), settings: s };
  const sim = simulate(base);
  const t = sim.totals;
  const bal = t.pvToLoad + t.discharge + t.gridImport + t.unmet - t.load;
  console.log(`\n== ${name} | per string ${per} | bank ${bank.voltage} V ok=${sim.bankOk} | pv ${t.pv.toFixed(2)} load ${t.load.toFixed(2)} unmet ${t.unmet.toFixed(2)} | pwm ${sim.pwmFactor.toFixed(2)} ctrl ${sim.ctrlKw.toFixed(2)} kW | balance ${bal.toFixed(4)}`);
  for (const k of runChecks({ ...base, loads, location: null, month: 'avg' }, sim)) if (k.level !== 'info') console.log(`  [${k.level}] ${k.title}`);
  const w = designWiring({ ...base, bank: sim.bank, runs: { pv: 10, batt: 2, ac: 10 } });
  if (w) for (const i of w.items) console.log(`  ${i.n}. ${i.item}: ${i.spec.slice(0, 70)} [${i.qty}]`); else console.log('  no wiring design');
}
