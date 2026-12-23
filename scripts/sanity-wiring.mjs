import { designWiring } from '../src/lib/wiring.js';
import { batteryBank } from '../src/lib/sim.js';
import { DEFAULT_SETTINGS as s, GENERIC_PANELS as P, GENERIC_INVERTERS as I, GENERIC_BATTERIES as B } from '../src/lib/defaults.js';
const runs = { pv: 20, batt: 2, ac: 15 };
const go = (systemType, inv, n, per, batt, bn, extra = {}) => {
  const inverter = { ...I.find((i) => i.id === inv), ...extra };
  const bank = batt ? batteryBank(inverter, B.find((b) => b.id === batt), bn) : null;
  const d = designWiring({ systemType, panel: P[2], panelCount: n, perString: per, inverter, inverterCount: 1, bank, settings: s, runs });
  console.log(`\n${systemType} ${inverter.model}${extra.type ? ' as ' + extra.type : ''}, ${n} panels`);
  for (const it of d.items) console.log(`  ${it.n}. ${it.item}: ${it.spec} [${it.qty}]`);
};
go('grid_tied', 'inverter:generic-gt-3', 6, 6);
go('off_grid', 'inverter:generic-og-1', 2, 1, 'battery:generic-lfp-12-100', 2);
go('off_grid', 'inverter:generic-og-5', 12, 4, 'battery:generic-lfp-48-280', 1);
go('hybrid', 'inverter:generic-hy-8', 18, 6, 'battery:generic-lfp-48-280', 2);
go('grid_tied', 'inverter:generic-gt-3', 6, 1, null, 0, { type: 'micro' });
