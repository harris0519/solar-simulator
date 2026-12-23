// Setup checklist and tips: what is still missing from the system, and what to do next.

const name = (c) => (c ? [c.brand, c.model].filter(Boolean).join(' ') : '');
const kwh = (v) => `${v.toFixed(v < 10 ? 1 : 0)} kWh`;
const kw = (v) => `${v.toFixed(v < 10 ? 2 : 1)} kW`;
const TYPE_NAME = { grid_tied: 'a grid-tied', hybrid: 'a hybrid', off_grid: 'an off-grid' };

// Energy the appliances use between 6 PM and 6 AM, when there is no sun.
const nightKwh = (profile) => profile.avg.reduce((a, v, h) => a + (h < 6 || h >= 18 ? v : 0), 0);

// One entry per thing the system needs. `required` steps block the simulation until done.
export function setupSteps({ systemType, controllerMode, panel, panelCount, inverter, inverterCount, controller, controllerCount, battery, batteryCount, loads }) {
  const steps = [];
  steps.push({
    key: 'panels', title: 'Solar panels', required: true, done: !!panel && panelCount > 0, action: 'Choose panels',
    message: 'Panels make the electricity. Nothing can be simulated until you choose a panel and how many you plan to install.',
    doneText: panel && `${panelCount} × ${name(panel)}`,
  });
  if (controllerMode) {
    steps.push({
      key: 'controllers', title: 'Charge controller', required: true, done: !!controller, action: 'Choose controller',
      message: 'This layout needs a solar charge controller between the panels and the battery. Panels must never be wired straight to a battery.',
      doneText: controller && `${controllerCount} × ${name(controller)}`,
    });
  }
  steps.push({
    key: 'inverters', title: 'Inverter', required: true, done: !!inverter, action: 'Choose inverter',
    message: controllerMode
      ? 'The inverter turns battery power into the 230 V your appliances use, and sets how much can run at once.'
      : 'The inverter turns panel power into the 230 V your appliances use, and sets how much can run at once.',
    doneText: inverter && `${inverterCount} × ${name(inverter)}`,
  });
  if (systemType !== 'grid_tied') {
    const offGrid = systemType === 'off_grid';
    steps.push({
      key: 'batteries', title: 'Battery', required: offGrid, done: !!battery && batteryCount > 0, action: battery ? 'Add a battery' : 'Choose battery',
      message: battery && !batteryCount
        ? 'A battery is picked but the quantity is 0. Set it to at least 1.'
        : offGrid
          ? 'An off-grid system has no power at night or under cloud without a battery.'
          : 'Without a battery a hybrid system gives no backup in a brownout and stores no solar for the night.',
      doneText: battery && `${batteryCount} × ${name(battery)}`,
    });
  }
  steps.push({
    key: 'appliances', title: 'Appliances', required: false, done: loads.length > 0, action: 'Add appliance',
    message: 'Add what you want to run. Without appliances the simulator cannot show what the system carries, what you save or how long the battery lasts.',
    doneText: `${loads.length} appliance${loads.length === 1 ? '' : 's'} added`,
  });
  return steps;
}

// Short, specific suggestions for the current state. Most useful first.
export function buildTips({ systemType, controllerMode, panel, panelCount, inverter, controller, battery, batteryCount, loads, profile, sim, psh, ready, rateSet, hasTariffs, outage }) {
  const tips = [];
  const add = (title, detail) => tips.push({ id: `tip-${tips.length}`, title, detail });
  const hasBatt = systemType !== 'grid_tied';
  const hasGrid = systemType !== 'off_grid';
  const load = sim.totals.load;
  const night = nightKwh(profile);

  if (!loads.length) {
    add('List your appliances early', 'Everything else is sized from what you run. Start from a preset and adjust the hours. As a check, the kWh on your monthly electric bill divided by 30 should be close to the daily total.');
  }

  if (!panel) {
    add('Check your roof space first', 'A common 550 W panel is about 2.3 m by 1.1 m. Count how many fit on the sunny side of your roof before settling on a size.');
  } else if (load > 0) {
    const each = (panel.watts / 1000) * psh * sim.derate * sim.eff;
    const need = Math.ceil(load / each);
    if (need > panelCount) add(`About ${need} of these panels would match your usage`, `Each ${panel.watts} W panel yields about ${kwh(each)} a day here after losses, and your appliances use ${kwh(load)}. You have ${panelCount}.`);
  } else if (panelCount <= 1) {
    add('Set how many panels you plan to install', 'Use the − and + buttons on the panel card. Once appliances are added, a tip here shows roughly how many panels cover them.');
  }

  if (!inverter) {
    add(`Size the inverter for watts, not kWh`, `The picker only lists inverters that work in ${TYPE_NAME[systemType]} system. Choose one rated for the most you run at the same time${sim.peakLoadKw > 0 ? `: your appliances peak at ${kw(sim.peakLoadKw)}, and motors need extra for start-up` : ''}.`);
  }

  if (controllerMode && !controller && panel) {
    const v = sim.bankOk ? sim.bank.voltage : inverter?.battV;
    if (v) add(`Look for a controller of about ${Math.ceil((panel.watts * panelCount * 0.8) / (v * 1.07) / 10) * 10} A or more`, `That is what ${panelCount} × ${panel.watts} W can deliver into a ${Math.round(v)} V battery in good sun. MPPT controllers harvest more than PWM, and two smaller ones in parallel also work.`);
    else add('Pick the battery voltage before the controller', 'A charge controller must support the battery bank voltage (12, 24 or 48 V), so choose the inverter and battery first.');
  }

  if (hasBatt && (!battery || !batteryCount)) {
    const parts = [];
    if (inverter?.battV) parts.push(`This inverter needs a ${inverter.battV} V battery bank, so pick a battery of that voltage or one that reaches it in series.`);
    if (night > 0.1) parts.push(`Your appliances use about ${kwh(night)} between 6 PM and 6 AM; that is the usable capacity needed to get through a night on battery alone.`);
    if (!parts.length) parts.push('Match the battery voltage to the inverter, and size the capacity for what you use after sunset.');
    add('Choosing a battery', parts.join(' '));
  } else if (hasBatt && hasGrid && sim.bankOk && night > sim.bank.usableKwh * 1.1) {
    const extra = Math.ceil((night - sim.bank.usableKwh) / (sim.bank.usableKwh / sim.bank.strings));
    add('The battery will not last the whole night', `Appliances use about ${kwh(night)} from 6 PM to 6 AM and the bank holds ${kwh(sim.bank.usableKwh)} usable, so the grid covers the rest. ${extra} more in parallel would carry the night${extra > 3 ? ', or move heavy loads to daytime' : ''}.`);
  }

  if (ready && hasGrid && !outage && sim.totals.gridImport > 1 && sim.totals.gridExport + sim.totals.curtailed > 1) {
    add('Move flexible loads to midday', `About ${kwh(sim.totals.gridExport + sim.totals.curtailed)} of solar a day is ${sim.totals.gridExport > sim.totals.curtailed ? 'exported' : 'left unused'} while you still buy ${kwh(sim.totals.gridImport)} from the grid. Running laundry, pumping, ironing or cooking between 9 AM and 3 PM uses your own solar instead. Change an appliance's start time to try it.`);
  }

  if (ready && hasBatt && hasGrid && sim.bankOk && !outage) {
    add('Try a brownout', 'Switch on "Simulate brownout" under the diagram to see which hours the battery and panels can carry on their own.');
  }

  if (ready && hasGrid && !rateSet && hasTariffs) {
    add('Use your own electricity rate', 'Savings are worked out from a typical rate. Pick your utility under "Rates and assumptions" to use its current price per kWh.');
  }

  if (!ready) {
    add('Have a quote already?', 'In any picker, use the "+ Custom" button to enter the exact model and price an installer quoted, then simulate that system.');
  }
  add('Your setup is saved', 'Choices are kept in this browser, so you can close the page and continue later. Reset at the top clears them.');

  return tips.slice(0, 5);
}
