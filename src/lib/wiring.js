// Preliminary sizing of wires, breakers, fuses and surge protection for the
// selected components. Rules used:
//  - PV circuits: design current = Isc x 1.56 (125% for irradiance above STC, 125% for continuous duty)
//  - Battery and AC circuits: protection >= 125% of the continuous current
//  - Conductor ampacity >= the protective device rating, then upsized for voltage drop
// A licensed electrical engineer must confirm the result against the Philippine
// Electrical Code and the inverter and battery manuals.

const RHO = 0.0214; // ohm mm2/m, copper at about 75 C

// Flexible single-core copper (PV cable, battery cable): IEC 60364-5-52 method B1, two loaded conductors.
const FLEX = [[4, 32], [6, 41], [10, 57], [16, 76], [25, 101], [35, 125], [50, 151], [70, 192], [95, 232], [120, 269]];
// Battery cable: 90 C flexible copper, short open run (IEC 60364-5-52 method C, two loaded conductors).
const BATT = [[4, 45], [6, 58], [10, 80], [16, 107], [25, 138], [35, 171], [50, 209], [70, 269], [95, 328], [120, 382]];
// THHN building wire in Philippine metric sizes, 75 C terminations. Values at or just under the
// equivalent AWG size's 75 C rating; sizes up to 5.5 mm2 carry the small-conductor breaker limits.
const THHN = [[2.0, 15], [3.5, 20], [5.5, 30], [8.0, 50], [14, 65], [22, 85], [30, 110], [38, 125], [50, 145], [60, 160], [80, 195], [100, 220]];
// Equipment grounding conductor by breaker rating.
const EGC = [[15, 2.0], [20, 3.5], [60, 5.5], [100, 8.0], [200, 14], [300, 22]];

const DC_BREAKERS = [10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125];
const PV_FUSES = [10, 12, 15, 20, 25, 30, 32];
const AC_BREAKERS = [10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200];
const BATT_OCPD = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600];
const DC_VOLTS = [250, 500, 600, 800, 1000, 1500];

const nextUp = (list, v) => list.find((x) => x >= v - 1e-9) ?? null;
const dropPct = (lengthM, amps, mm2, volts) => ((2 * lengthM * amps * RHO) / mm2 / volts) * 100;

// Smallest cable that carries `amps` and keeps voltage drop within `maxDrop` percent.
function pickCable(table, amps, lengthM, dropAmps, volts, maxDrop) {
  let parallel = 1;
  let idx = table.findIndex(([, a]) => a >= amps);
  while (idx === -1 && parallel < 4) { parallel += 1; idx = table.findIndex(([, a]) => a * parallel >= amps); }
  if (idx === -1) return null;
  let upsized = false;
  while (idx < table.length - 1 && dropPct(lengthM, dropAmps / parallel, table[idx][0], volts) > maxDrop) { idx += 1; upsized = true; }
  const [mm2, ampacity] = table[idx];
  return { mm2, ampacity: ampacity * parallel, parallel, upsized, drop: dropPct(lengthM, dropAmps / parallel, mm2, volts) };
}

const r1 = (v) => Math.round(v * 10) / 10;

export function designWiring({ systemType, panel, panelCount, perString, inverter, inverterCount = 1, bank, settings, runs, controllerMode = false, controller = null, controllerCount = 1 }) {
  if (!panel || !inverter || !panelCount) return null;
  if (controllerMode && !controller) return null;
  const ctrlN = Math.max(1, controllerCount);
  const inputName = controllerMode ? 'charge controller' : 'MPPT input';
  const invN = Math.max(1, inverterCount);
  const micro = !controllerMode && inverter.type === 'micro';
  const hasBatt = systemType !== 'grid_tied' && bank && bank.compatible && bank.used > 0;
  const items = [];
  const notes = [];
  const add = (key, item, spec, qty, basis) => { items.push({ n: items.length + 1, key, item, spec, qty, basis }); return items.length; };
  const out = { items, notes, micro, hasBatt, systemType, invN, controllerMode, ctrlN };

  // ---- PV side
  if (!micro) {
    const per = Math.max(1, Math.min(perString || 1, panelCount));
    const strings = Math.ceil(panelCount / per);
    const mppts = controllerMode ? ctrlN : Math.max(1, (inverter.mpptCount || 1) * invN);
    const perMppt = Math.ceil(strings / mppts);
    const inputs = Math.min(strings, mppts);
    const vocCold = panel.voc * per * settings.coldVocFactor;
    const vString = panel.vmp * per;
    const iDesign = panel.isc * 1.56;
    const iRun = panel.imp || panel.isc;
    const cable = pickCable(FLEX, iDesign, runs.pv, iRun, vString, 3);
    const vRating = nextUp(DC_VOLTS, vocCold);
    const needFuses = perMppt >= 3;
    const fuse = needFuses ? nextUp(PV_FUSES, iDesign) : null;
    const breaker = nextUp(DC_BREAKERS, iDesign * perMppt);
    Object.assign(out, { per, strings, perMppt, inputs, vocCold, vString, iDesign, pvCable: cable, vRating, needFuses, fuse, dcBreaker: breaker });

    out.nPv = add('pv', 'PV string cable', cable ? `${cable.mm2} mm² solar cable (PV1-F / H1Z2Z2-K), red for + and black for −` : 'Beyond this tool: needs engineered sizing',
      `about ${Math.round(strings * 2 * runs.pv)} m`,
      `String short-circuit current ${r1(panel.isc)} A × 1.56 = ${r1(iDesign)} A design current. ${cable ? `${cable.mm2} mm² carries ${cable.ampacity} A and drops ${r1(cable.drop)}% over ${runs.pv} m${cable.upsized ? ' (upsized to stay under 3%)' : ''}.` : ''}`);
    add('mc4', 'MC4 connectors', `MC4 pairs rated ${vRating >= 1500 ? 1500 : 1000} V DC, same make as the panel connectors`, `${strings * 2} pairs`, 'One pair at each end of every string home run. Mixing connector brands is a common cause of roof fires.');
    out.nFuse = needFuses
      ? add('fuse', 'String fuses', `${fuse ?? '—'} A gPV fuse, ${vRating} V DC, with touch-safe holder`, `${strings * 2}`, `${perMppt} strings share one ${inputName}, so a fault in one string can be fed by the others. Fuse both poles of each string; the rating must not exceed the panel's maximum series fuse.`)
      : null;
    out.nDcBreaker = add('dcb', 'DC breaker / isolator', `${breaker ?? '—'} A 2-pole DC MCB, ${vRating} V DC`, `${inputs}`,
      `One per ${inputName}. ${perMppt > 1 ? `${perMppt} strings in parallel: ` : ''}${r1(iDesign * perMppt)} A design current, next standard size up. Must be DC-rated for ${Math.round(vocCold)} V (string voltage on a cool morning).`);
    if (perMppt > 1) {
      const trunk = breaker ? pickCable(FLEX, breaker, 3, iRun * perMppt, vString, 3) : null;
      out.pvTrunk = trunk;
      out.nTrunk = add('pvt', 'Combined PV cable', trunk ? `${trunk.parallel > 1 ? `${trunk.parallel} × ` : ''}${trunk.mm2} mm² solar or flexible copper cable, from the combining point to the ${controllerMode ? 'charge controller' : 'inverter'}` : 'Beyond this tool: needs engineered sizing', `${inputs} short pairs`,
        `After ${perMppt} strings join, the cable carries ${r1(iDesign * perMppt)} A design current and must be rated at or above the ${breaker} A breaker. Keep this run short.`);
    }
    out.nDcSpd = add('dcspd', 'DC surge protector', `Type 2 PV SPD, ${nextUp([600, 800, 1000, 1500], vocCold)} V DC, 20–40 kA`, `${inputs}`, `One per ${inputName}, wired to the ground bar with the shortest possible lead. Lightning is frequent in the Philippines.`);
    if (perMppt === 2) notes.push(`Two strings share each ${inputName}. Join them with a 2-to-1 MC4 branch connector or in the combiner box; fuses are not required for two strings.`);
    if (panelCount % per) notes.push(`${panelCount} panels do not divide evenly into strings of ${per}; the diagram assumes equal strings.`);
  } else {
    notes.push('Microinverters have no high-voltage DC strings: each panel plugs into its microinverter, and the AC trunk cable carries the output. Follow the maker\'s trunk-cable limit for units per branch.');
  }

  // ---- Charge controller output
  if (controllerMode && hasBatt) {
    const iC = controller.maxChargeA;
    const ocpd = nextUp(BATT_OCPD, iC * 1.25);
    const cable = ocpd ? pickCable(BATT, ocpd, runs.batt, iC, bank.voltage, 1.5) : null;
    Object.assign(out, { ctrlA: iC, ctrlOcpd: ocpd, ctrlCable: cable });
    out.nCtrlCable = add('ctrlc', 'Controller to battery cable', cable ? `${cable.mm2} mm² flexible copper cable (90 °C rated) per pole, red + and black −` : 'Beyond this tool: needs engineered sizing', `about ${Math.round(2 * runs.batt * ctrlN)} m`,
      `The controller can push ${iC} A into the battery. ${cable ? `Cable carries ${cable.ampacity} A, at or above the ${ocpd} A breaker, and drops ${r1(cable.drop)}% over ${runs.batt} m${cable.upsized ? ' (upsized to stay under 1.5%)' : ''}.` : ''} Check that the controller's terminals accept this size.`);
    out.nCtrlBreaker = add('ctrlb', 'Controller output breaker', `${ocpd ?? '—'} A DC breaker or fuse, ≥ ${bank.voltage > 60 ? nextUp(DC_VOLTS, bank.voltage * 1.2) : 80} V DC`, `${ctrlN}`,
      `${iC} A × 1.25 = ${r1(iC * 1.25)} A, next standard size up. Between controller and battery, near the battery. Connect the battery to the controller before the panels, and disconnect the panels first.`);
    if (ctrlN > 1) notes.push(`${ctrlN} charge controllers in parallel: split the strings evenly between them and give each its own PV and battery-side breaker.`);
  }

  // ---- Battery side
  if (hasBatt) {
    const iInv = (inverter.acW / (inverter.eff ?? 0.95)) / (bank.voltage * 0.9);
    const iMax = Math.max(inverter.maxDischargeA ?? 0, inverter.maxChargeA ?? 0) || iInv;
    const ocpd = nextUp(BATT_OCPD, iMax * 1.25);
    const cable = ocpd ? pickCable(BATT, ocpd, runs.batt, iMax, bank.voltage, 1.5) : null;
    Object.assign(out, { battA: iMax, battOcpd: ocpd, battCable: cable });
    out.nBattCable = add('battc', controllerMode ? 'Battery to inverter cable' : 'Battery cable', cable ? `${cable.parallel > 1 ? `${cable.parallel} × ` : ''}${cable.mm2} mm² flexible copper battery cable (90 °C rated) per pole, red + and black −, crimped lugs` : 'Beyond this tool: needs engineered sizing',
      `about ${Math.round(2 * runs.batt * invN * (cable?.parallel || 1))} m`,
      `Up to ${Math.round(iMax)} A between inverter and battery. ${cable ? `Cable carries ${cable.ampacity} A, at or above the ${ocpd} A protection, and drops ${r1(cable.drop)}% over ${runs.batt} m${cable.upsized ? ' (upsized to stay under 1.5%)' : ''}.` : ''} Keep both cables the same length and as short as possible. If the inverter manual lists a battery cable size, use the larger of the two.`);
    out.nBattFuse = add('battf', controllerMode ? 'Inverter battery fuse or DC breaker' : 'Battery fuse or DC breaker', `${ocpd ?? '—'} A ${bank.voltage > 60 ? `${nextUp(DC_VOLTS, bank.voltage * 1.2)} V DC breaker` : bank.lead ? 'DC breaker or ANL fuse, ≥ 80 V DC' : 'class T fuse or DC MCCB, ≥ 80 V DC, high breaking capacity'}`, `${invN}`,
      `${Math.round(iMax)} A × 1.25 = ${Math.round(iMax * 1.25)} A, next standard size up. On the positive cable, close to the battery.${bank.lead ? '' : ' Lithium batteries can deliver thousands of amps into a short, so the breaking capacity matters.'}`);
    if (bank.strings > 1) notes.push(`${bank.strings} battery ${bank.series > 1 ? 'strings' : 'units'} in parallel: join them on a busbar with equal-length cables so they share current evenly.`);
    if (bank.series > 1) notes.push(`${bank.series} batteries in series per string: use identical batteries of the same age.`);
  }

  // ---- AC side
  const iAc = (inverter.acW * (micro ? invN : 1)) / 230;
  const acBreaker = nextUp(AC_BREAKERS, iAc * 1.25);
  const acIdx = THHN.findIndex(([, a]) => a >= (acBreaker ?? Infinity));
  const acCable = acBreaker ? pickCable(THHN.slice(Math.max(0, acIdx)), acBreaker, runs.ac, iAc, 230, 3) : null;
  const egc = acBreaker ? (EGC.find(([a]) => a >= acBreaker) || EGC[EGC.length - 1])[1] : null;
  Object.assign(out, { iAc, acBreaker, acCable, egc });
  const acSpec = acCable ? `${acCable.parallel > 1 ? `${acCable.parallel} × ` : ''}${acCable.mm2.toFixed(1)} mm² THHN copper, line and neutral, plus ${egc.toFixed(1)} mm² green ground, in conduit` : 'Beyond this tool: needs engineered sizing';
  const acBasis = `${Math.round(inverter.acW * (micro ? invN : 1))} W ÷ 230 V = ${r1(iAc)} A, × 1.25 = ${r1(iAc * 1.25)} A, next standard breaker ${acBreaker} A. ${acCable ? `Wire carries ${acCable.ampacity} A and drops ${r1(acCable.drop)}% over ${runs.ac} m${acCable.upsized ? ' (upsized to stay under 3%)' : ''}.` : ''}`;
  const perInv = !micro && invN > 1 ? ' per inverter' : '';
  if (systemType === 'off_grid') {
    out.nLoadWire = add('acw', 'Inverter output wire', acSpec, `about ${Math.round(runs.ac * 2 * (micro ? 1 : invN))} m + ground`, acBasis);
    out.nLoadBreaker = add('acb', 'Inverter output breaker', `${acBreaker} A 2-pole AC MCB, 230 V, 6 kA or higher${perInv}`, `${micro ? 1 : invN}`, 'Protects the wire from the inverter to the loads panel. Each appliance circuit keeps its own branch breaker in the panel.');
  } else {
    out.nGridWire = add('acw', systemType === 'hybrid' ? 'Inverter grid-side wire' : 'Inverter output wire', acSpec, `about ${Math.round(runs.ac * 2 * (micro ? 1 : invN))} m + ground`, acBasis);
    out.nGridBreaker = add('acb', systemType === 'hybrid' ? 'Grid-side breaker' : 'Solar breaker in main panel', `${acBreaker} A 2-pole AC MCB, 230 V, 6 kA or higher${perInv}`, `${micro ? 1 : invN}`,
      systemType === 'hybrid' ? 'Between the main panel and the inverter\'s GRID input. If the inverter manual gives a higher maximum AC input (for grid pass-through), size the breaker and wire to that figure.' : 'Dedicated breaker for the solar feed. Label it as a second power source.');
    if (systemType === 'hybrid') {
      out.nLoadWire = add('acw2', 'Backup output wire', acSpec.replace('line and neutral, plus', 'line and neutral, plus'), `about ${Math.round(runs.ac * 2 * invN)} m + ground`, 'Same sizing as the grid side: the backup output is limited to the inverter rating.');
      out.nLoadBreaker = add('acb2', 'Backup output breaker', `${acBreaker} A 2-pole AC MCB, 230 V, 6 kA or higher${perInv}`, `${invN}`, 'Feeds the essential-loads panel from the inverter\'s LOAD / BACKUP output. Only circuits moved to that panel stay on in a brownout.');
    }
  }
  out.nAcSpd = add('acspd', 'AC surge protector', 'Type 2 AC SPD, 1P+N, 275 V, 20–40 kA, with its own 32 A breaker or fuse', '1', 'At the panel the inverter connects to, tied to the ground bar.');
  out.nGround = add('gnd', 'Grounding', `6 mm² green or bare copper bonding every panel frame and rail; ${(egc ?? 5.5).toFixed(1)} mm² equipment ground with the AC wires; 16 mm × 2.4 m copper-clad ground rod`, '1 system',
    'All metal parts, both surge protectors and the inverter chassis go to one ground bar, bonded to the house grounding electrode. Target 25 Ω or less to earth.');
  if (systemType !== 'off_grid') {
    out.nMeter = add('meter', settings.netMetering ? 'Bi-directional meter' : 'Export limiter (CT or smart meter)', settings.netMetering ? 'Supplied and installed by the distribution utility under net metering' : 'Current sensor at the main panel, wired to the inverter to hold export at zero', '1',
      settings.netMetering ? 'Needed to earn credits for exported energy. The utility also requires a visible, lockable disconnect near the meter.' : 'Without net metering the utility\'s standard meter may bill exported energy as consumption, so the inverter must not export.');
  }
  if (!micro && invN > 1) notes.push(`${invN} inverters in parallel: quantities above cover all of them; each needs its own DC and AC protection, and the makers' parallel kit and settings.`);
  return out;
}
