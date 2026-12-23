// Hour-by-hour model of a typical day. Energy per hour is in kWh, which equals
// the average kW over that hour.

const HOURS = Array.from({ length: 24 }, (_, h) => h);

// Share of the day's sun falling in each hour (sunrise ~6, sunset ~18).
export const SUN_SHAPE = (() => {
  const raw = HOURS.map((h) => {
    const x = Math.sin((Math.PI * (h + 0.5 - 6)) / 12);
    return x > 0 ? Math.pow(x, 1.3) : 0;
  });
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => v / sum);
})();

export function voltageClass(v) {
  if (v == null) return null;
  if (v < 18) return 12;
  if (v < 36) return 24;
  if (v <= 60) return 48;
  return v;
}

// How a set of batteries wires up to the inverter's battery input.
export function batteryBank(inverter, battery, count) {
  if (!battery || !count) return null;
  const lead = battery.type === 'lead_acid';
  const bClass = voltageClass(battery.voltage);
  let series = 1;
  let compatible = true;
  let reason = null;
  const iV = inverter?.battV ?? null;
  if (inverter && iV == null && inverter.battVMin == null) {
    compatible = false;
    reason = 'This inverter has no battery input.';
  } else if (inverter) {
    const hvInverter = (inverter.battVMin ?? iV) > 60;
    if (hvInverter) {
      const min = inverter.battVMin ?? iV * 0.8;
      const max = inverter.battVMax ?? iV * 1.2;
      series = battery.voltage > 60 ? 1 : count;
      const v = battery.voltage * series;
      if (v < min || v > max) {
        compatible = false;
        reason = `Battery bank is ${Math.round(v)} V but the inverter needs ${Math.round(min)} to ${Math.round(max)} V.`;
      }
    } else if (bClass > 60) {
      compatible = false;
      reason = `High-voltage battery (${battery.voltage} V) cannot connect to a ${voltageClass(iV)} V inverter.`;
    } else {
      const target = voltageClass(iV);
      const s = Math.max(1, Math.round(target / battery.voltage));
      const v = s * battery.voltage;
      if (v < target * 0.95 || v > target * 1.2) {
        compatible = false;
        reason = `${battery.voltage} V batteries cannot be combined into the ${target} V bank this inverter needs.`;
      } else series = s;
    }
  }
  const strings = Math.max(0, Math.floor(count / series));
  const used = strings * series;
  const voltage = battery.voltage * series;
  const ahPerString = battery.ah ?? (battery.kwh * 1000) / battery.voltage;
  const chargeA = (battery.maxChargeA ?? ahPerString * (lead ? 0.15 : 0.5)) * strings;
  const dischargeA = (battery.maxDischargeA ?? ahPerString * (lead ? 0.3 : 0.5)) * strings;
  const kwh = (battery.kwh ?? (battery.voltage * ahPerString) / 1000) * used;
  const dod = battery.dod ?? (lead ? 0.5 : 0.9);
  return {
    compatible, reason, series, strings, used, leftover: count - used, voltage,
    kwh, usableKwh: kwh * dod, dod, rte: battery.rte ?? (lead ? 0.82 : 0.95),
    chargeKw: (chargeA * voltage) / 1000, dischargeKw: (dischargeA * voltage) / 1000,
    chargeA, dischargeA, lead,
  };
}

// Suggest panels per string that fits the inverter's voltage window.
export function autoString(panel, inverter, count, settings) {
  if (!panel || !inverter || !count) return 1;
  if (inverter.type === 'micro') return 1;
  const maxSeries = Math.max(1, Math.floor(inverter.maxPvV / (panel.voc * settings.coldVocFactor)));
  const minSeries = inverter.mpptMinV ? Math.ceil(inverter.mpptMinV / (panel.vmp * settings.hotVmpFactor)) : 1;
  for (let k = 1; k <= count; k++) {
    if (count % k) continue;
    const per = count / k;
    if (per <= maxSeries && per >= minSeries) return per;
  }
  return Math.max(1, Math.min(maxSeries, count));
}

// Panels per string for a separate charge controller: high enough to charge the battery, under its voltage limit.
export function autoStringController(panel, controller, bankV, count, settings) {
  if (!panel || !controller || !count) return 1;
  const maxSeries = Math.max(1, Math.floor(controller.maxPvV / (panel.voc * settings.coldVocFactor)));
  const need = bankV ? bankV * 1.25 : 0;
  const minSeries = Math.max(1, Math.ceil(need / (panel.vmp * settings.hotVmpFactor)));
  if (controller.type === 'pwm') return Math.min(maxSeries, minSeries);
  for (let k = 1; k <= count; k++) {
    if (count % k) continue;
    const per = count / k;
    if (per <= maxSeries && per >= minSeries) return per;
  }
  return Math.max(1, Math.min(maxSeries, count));
}

// Hourly demand from the appliance list.
export function loadProfile(loads, appliances) {
  const avg = HOURS.map(() => 0); // kW averaged over the hour (duty cycle applied)
  const peak = HOURS.map(() => 0); // kW if everything scheduled is drawing at once
  const surge = HOURS.map(() => 0); // extra kW when the hardest-starting item kicks in
  const active = HOURS.map(() => []);
  for (const l of loads) {
    const a = appliances.find((x) => x.id === l.applianceId);
    if (!a || !l.qty) continue;
    const kw = (a.watts * l.qty) / 1000;
    const hours = Math.min(24, Math.max(0, l.hours ?? a.hours ?? 1));
    const extra = (a.watts * ((a.surgeMult || 1) - 1)) / 1000;
    for (let i = 0; i < Math.ceil(hours); i++) {
      const h = ((l.start ?? 0) + i) % 24;
      const frac = Math.min(1, hours - i);
      avg[h] += kw * (a.duty ?? 1) * frac;
      peak[h] += kw;
      surge[h] = Math.max(surge[h], extra);
      active[h].push({ id: l.id, name: a.name, qty: l.qty, watts: a.watts * l.qty });
    }
  }
  return { avg, peak, surge, active };
}

export function simulate({ systemType, panel, panelCount, perString = 1, inverter, inverterCount = 1, controller = null, controllerCount = 1, controllerMode = false, battery, batteryCount, psh, profile, settings, outage = false }) {
  const s = settings;
  const invN = inverter ? Math.max(1, inverterCount) : 0;
  const invKw = inverter ? (inverter.acW * invN) / 1000 : 0;
  const eff = inverter?.eff ?? 0.95;
  const arrayKw = panel ? (panel.watts * panelCount) / 1000 : 0;
  const derate = (1 - s.tempLoss) * (1 - s.soilingLoss) * (1 - s.wiringLoss) * (1 - s.otherLoss);
  const maxPvKw = inverter ? ((inverter.maxPvW ?? Infinity) * invN) / 1000 : 0;
  const hasGrid = systemType !== 'off_grid' && !outage;
  const usesBattery = systemType !== 'grid_tied';
  const bank = usesBattery ? batteryBank(inverter, battery, batteryCount) : null;
  const bankOk = bank && bank.compatible && bank.used > 0;
  const canExport = hasGrid && s.netMetering && inverter?.exportCapable !== false;
  // A grid-tied inverter must shut down when the grid is down (anti-islanding).
  const pvOn = inverter && !(systemType === 'grid_tied' && outage) && (systemType === 'grid_tied' || bankOk || inverter.type !== 'off_grid' || true);

  const dcPotential = HOURS.map((h) => arrayKw * psh * derate * SUN_SHAPE[h]);
  // Separate charge controller: it sits between the panels and the battery and caps what the array can deliver.
  const ctrlN = Math.max(1, controllerCount);
  const pwm = controller?.type === 'pwm';
  const ctrlEff = controller ? controller.eff ?? (pwm ? 1 : 0.97) : 1;
  // A PWM controller ties the panels to battery voltage, so voltage above that is lost.
  const pwmFactor = controllerMode && pwm && panel && bankOk ? Math.min(1, (bank.voltage * 1.12) / (panel.vmp * Math.max(1, perString))) : 1;
  const ctrlKw = controllerMode && controller && bankOk ? (controller.maxChargeA * ctrlN * bank.voltage) / 1000 : 0;
  const dc = controllerMode
    ? dcPotential.map((v) => (controller && bankOk ? Math.min(v * ctrlEff * pwmFactor, ctrlKw) : 0))
    : dcPotential.map((v) => (pvOn ? Math.min(v, maxPvKw) : 0));

  let chargeLimit = 0;
  let dischargeLimit = 0;
  if (bankOk) {
    const invCharge = inverter.maxChargeA ? (inverter.maxChargeA * invN * bank.voltage) / 1000 : Infinity;
    const invDischarge = inverter.maxDischargeA ? (inverter.maxDischargeA * invN * bank.voltage) / 1000 : Infinity;
    chargeLimit = controllerMode ? bank.chargeKw : Math.min(bank.chargeKw, invCharge);
    dischargeLimit = Math.min(bank.dischargeKw, invDischarge);
  }
  const oneWay = bankOk ? Math.sqrt(bank.rte) : 1;
  const minSoc = bankOk ? 1 - bank.dod : 0;

  let soc = bankOk ? Math.max(minSoc, 0.5) : 0;
  let day;
  for (let d = 0; d < 4; d++) {
    day = HOURS.map((h) => {
      const load = profile.avg[h];
      const pvAc = dc[h] * eff;
      const pvToLoad = Math.min(pvAc, load, invKw);
      let surplusDc = dc[h] - pvToLoad / eff;
      let charge = 0;
      let discharge = 0;
      if (bankOk && surplusDc > 0) {
        const room = ((1 - soc) * bank.kwh) / oneWay;
        charge = Math.max(0, Math.min(surplusDc, chargeLimit, room));
        soc += (charge * oneWay) / bank.kwh;
        surplusDc -= charge;
      }
      let deficit = load - pvToLoad;
      if (bankOk && deficit > 0) {
        const energy = Math.max(0, (soc - minSoc) * bank.kwh * oneWay * eff);
        discharge = Math.max(0, Math.min(deficit, dischargeLimit * eff, invKw - pvToLoad, energy));
        soc -= discharge / (oneWay * eff) / bank.kwh;
        deficit -= discharge;
      }
      const exportKw = canExport ? Math.max(0, Math.min(surplusDc * eff, invKw - pvToLoad - discharge)) : 0;
      const curtailed = Math.max(0, surplusDc * eff - exportKw) + Math.max(0, dcPotential[h] - dc[h]) * eff;
      const gridImport = hasGrid ? Math.max(0, deficit) : 0;
      const unmet = hasGrid ? 0 : Math.max(0, deficit);
      return {
        h, load, potential: dcPotential[h] * eff, pv: pvToLoad + charge + exportKw, pvToLoad, charge, discharge,
        gridImport, gridExport: exportKw, curtailed, unmet, soc: bankOk ? soc : null,
        peak: profile.peak[h], surge: profile.surge[h], active: profile.active[h],
      };
    });
  }

  const sum = (k) => day.reduce((a, r) => a + r[k], 0);
  const loadKwh = sum('load');
  const totals = {
    load: loadKwh, potential: sum('potential'), pv: sum('pv'), pvToLoad: sum('pvToLoad'), charge: sum('charge'),
    discharge: sum('discharge'), gridImport: sum('gridImport'), gridExport: sum('gridExport'),
    curtailed: sum('curtailed'), unmet: sum('unmet'),
  };
  const selfServed = totals.pvToLoad + totals.discharge;
  const peakLoadKw = Math.max(0, ...profile.peak);
  const worstStartKw = Math.max(0, ...HOURS.map((h) => profile.peak[h] + profile.surge[h]));
  const avgLoadKw = loadKwh / 24;
  const savingsDay = hasGrid || systemType === 'off_grid'
    ? selfServed * s.rate + (canExport ? totals.gridExport * s.exportRate : 0)
    : 0;

  return {
    day, totals, bank, bankOk, arrayKw, invKw, eff, derate, hasGrid, canExport, psh,
    surgeKw: inverter ? ((inverter.surgeW ?? inverter.acW) * invN) / 1000 : 0,
    peakLoadKw, worstStartKw, avgLoadKw,
    selfSufficiency: loadKwh > 0 ? selfServed / loadKwh : 0,
    coverage: loadKwh > 0 ? (loadKwh - totals.unmet) / loadKwh : 1,
    unmetHours: day.filter((r) => r.unmet > 0.005).length,
    savingsDay,
    backupHours: bankOk && avgLoadKw > 0 ? (bank.usableKwh * oneWay * eff) / avgLoadKw : null,
    backupHoursPeak: bankOk && peakLoadKw > 0 ? (bank.usableKwh * oneWay * eff) / peakLoadKw : null,
    chargeLimit, dischargeLimit, controllerMode, ctrlKw, pwmFactor, ctrlEff,
  };
}

// Limits and warnings the user should know about this configuration.
export function runChecks(cfg, sim) {
  const { systemType, panel, panelCount, perString, inverter, inverterCount = 1, battery, batteryCount, settings: s, location, loads, controllerMode, controller, controllerCount = 1 } = cfg;
  const out = [];
  // blocking: the parts cannot work together, so nothing computed from them is meaningful.
  const add = (level, title, detail, blocking = false) => out.push({ id: `${level}-${out.length}`, level, title, detail, blocking });
  const kw = (v) => `${v.toFixed(v < 10 ? 2 : 1)} kW`;
  const invN = Math.max(1, inverterCount);

  if (!panel || !panelCount) add('critical', 'No solar panels selected', 'Pick a panel and set how many you plan to install.');
  if (!inverter) add('critical', 'No inverter selected', 'The inverter decides how much power the system can deliver at once.');
  if (!loads.length) add('info', 'No appliances added yet', 'Add the appliances you want to run to see what this system can carry.');
  if (!inverter) return out;

  const backupCapable = systemType !== 'grid_tied';

  // Continuous and start-up power
  if (backupCapable && sim.peakLoadKw > sim.invKw) {
    add(systemType === 'off_grid' ? 'critical' : 'warning', 'Appliances can exceed the inverter rating',
      `Everything scheduled together draws up to ${kw(sim.peakLoadKw)}, but the inverter delivers ${kw(sim.invKw)} continuously. ` +
      (systemType === 'off_grid' ? 'It will overload and shut off unless you stagger use or pick a larger inverter.' : 'On grid power the extra comes from the utility; in a brownout the inverter would overload.'));
  } else if (backupCapable && sim.worstStartKw > sim.surgeKw) {
    add('warning', 'Motor start-up may trip the inverter',
      `Starting the hardest load while the others run needs about ${kw(sim.worstStartKw)} for a moment; the inverter's surge limit is ${kw(sim.surgeKw)}. Compressors and pumps are the usual cause. An inverter-type appliance or a soft starter lowers this.`);
  } else if (backupCapable && sim.peakLoadKw > 0) {
    add('good', 'Inverter can carry your appliances', `Peak draw ${kw(sim.peakLoadKw)} of ${kw(sim.invKw)} available, with start-up surge inside the ${kw(sim.surgeKw)} limit.`);
  }

  // PV array against a separate charge controller
  if (controllerMode && panel && panelCount) {
    const n = Math.max(1, controllerCount);
    const bankV = sim.bankOk ? sim.bank.voltage : null;
    if (!controller) add('critical', 'No charge controller selected', 'This layout needs a solar charge controller between the panels and the battery. Never connect panels straight to a battery.');
    else {
      const per = Math.max(1, Math.min(perString || 1, panelCount));
      const strings = Math.ceil(panelCount / per);
      const vocCold = panel.voc * per * s.coldVocFactor;
      const vmpHot = panel.vmp * per * s.hotVmpFactor;
      const name = controller.type === 'pwm' ? 'PWM' : 'MPPT';
      if (vocCold > controller.maxPvV) add('critical', 'String voltage too high for the charge controller', `${per} panel(s) in series reach about ${Math.round(vocCold)} V on a cool morning; the controller's limit is ${controller.maxPvV} V. This can destroy it. Use fewer panels per string or a higher-voltage controller.`, true);
      else if (bankV && vmpHot < bankV * 1.2) add('critical', 'Panel voltage too low to charge the battery', `The string gives about ${Math.round(vmpHot)} V when hot, but charging a ${Math.round(bankV)} V battery needs at least ${Math.round(bankV * 1.2)} V. Put more panels in series.`, true);
      else if (bankV) add('good', 'String voltage fits the charge controller', `${strings} string(s) of ${per}: about ${Math.round(vmpHot)} to ${Math.round(vocCold)} V, under the controller's ${controller.maxPvV} V limit and above the ${Math.round(bankV)} V battery.`);
      if (bankV) {
        const cls = bankV < 18 ? 12 : bankV < 36 ? 24 : bankV <= 60 ? 48 : Math.round(bankV);
        if (controller.battVs?.length && !controller.battVs.includes(cls)) add('critical', 'Charge controller does not support this battery voltage', `The battery bank is ${cls} V; this controller works with ${controller.battVs.join(', ')} V.`, true);
        const arrayA = (panel.watts * panelCount * sim.derate) / bankV;
        const limitA = controller.maxChargeA * n;
        if (arrayA > limitA * 1.05) add('warning', 'Array is bigger than the charge controller can pass', `In good sun the array could deliver about ${Math.round(arrayA)} A to the battery, but ${n > 1 ? `${n} controllers pass` : 'the controller passes'} ${limitA} A. The rest is wasted. Add controllers in parallel or pick a larger one.`);
        const maxW = controller.maxPvWByV?.[cls];
        if (maxW && panel.watts * panelCount > maxW * n * 1.3) add('warning', 'Array exceeds the controller\'s rated PV power', `The maker rates it for ${maxW * n} W of panels at ${cls} V; you have ${panel.watts * panelCount} W. Check the manual's absolute limit before connecting.`);
        if (controller.type === 'pwm' && sim.pwmFactor < 0.7) add('warning', `PWM controller wastes about ${Math.round((1 - sim.pwmFactor) * 100)}% of this array`, `PWM pulls the panels down to battery voltage. These strings run at about ${Math.round(panel.vmp * per)} V against a ${Math.round(bankV)} V battery. Use panels whose voltage matches the battery, or an MPPT controller.`);
        else if (controller.type === 'pwm') add('info', 'PWM controller', `PWM holds the panels at battery voltage, so about ${Math.round((1 - sim.pwmFactor) * 100)}% of their rated output is not used here. That is normal for PWM; an MPPT controller usually harvests 10 to 30% more.`);
      }
      if (inverter.type !== 'battery_inverter') add('info', 'This inverter has its own solar input', `In this layout the ${name} controller charges the battery and the inverter's built-in solar input is left unused.`);
    }
  }

  // PV array against inverter input
  if (!controllerMode && panel && panelCount) {
    const arrayW = panel.watts * panelCount;
    const maxPv = (inverter.maxPvW ?? Infinity) * invN;
    if (arrayW > maxPv) {
      add('warning', 'Array is larger than the inverter accepts', `${(arrayW / 1000).toFixed(2)} kWp of panels on a ${(maxPv / 1000).toFixed(2)} kW PV input. Output above the limit is clipped, and exceeding the stated maximum can void the warranty.`);
    }
    if (inverter.type === 'micro') {
      if (panelCount > invN) add('info', 'Microinverters pair with panels', `You have ${panelCount} panels and ${invN} microinverter(s). Check how many panels each unit accepts.`);
    } else {
      const per = Math.max(1, Math.min(perString || 1, panelCount));
      const strings = Math.ceil(panelCount / per);
      const vocCold = panel.voc * per * s.coldVocFactor;
      const vmpHot = panel.vmp * per * s.hotVmpFactor;
      if (inverter.maxPvV && vocCold > inverter.maxPvV) {
        add('critical', 'String voltage too high for the inverter', `${per} panels in series reach about ${Math.round(vocCold)} V on a cool morning; the inverter's limit is ${inverter.maxPvV} V. This can destroy the inverter. Use fewer panels per string.`, true);
      } else if (inverter.mpptMinV && vmpHot < inverter.mpptMinV) {
        add('warning', 'String voltage too low to start the inverter', `${per} panels in series give about ${Math.round(vmpHot)} V when hot, below the ${inverter.mpptMinV} V the MPPT needs. Put more panels in each string.`);
      } else if (inverter.mpptMaxV && panel.vmp * per > inverter.mpptMaxV) {
        add('warning', 'String voltage above the MPPT range', `Operating voltage of about ${Math.round(panel.vmp * per)} V is over the ${inverter.mpptMaxV} V MPPT ceiling, so the inverter cannot track peak power.`);
      } else {
        add('good', 'String voltage fits the inverter', `${strings} string(s) of ${per}: about ${Math.round(vmpHot)} to ${Math.round(vocCold)} V, inside the inverter's ${inverter.mpptMinV ?? '?'} to ${inverter.maxPvV} V window.`);
      }
      if (panelCount % per) add('warning', 'Uneven strings', `${panelCount} panels do not divide into strings of ${per}. Strings on the same MPPT must be the same length.`);
      if (inverter.maxPvA && panel.isc) {
        const perMppt = Math.ceil(strings / ((inverter.mpptCount || 1) * invN));
        if (perMppt * panel.isc > inverter.maxPvA * 1.25) {
          add('warning', 'String current above the MPPT input', `${perMppt} string(s) per MPPT carry about ${(perMppt * panel.isc).toFixed(1)} A; the input is rated ${inverter.maxPvA} A. The surplus is clipped and the input may be stressed.`);
        }
      }
    }
    const ratio = arrayW / (inverter.acW * invN);
    if (ratio < 0.6 && systemType === 'grid_tied') add('info', 'Inverter is much bigger than the array', `Only ${Math.round(ratio * 100)}% of the inverter's capacity is used. A smaller inverter would cost less.`);
  }

  // Batteries
  if (backupCapable) {
    const bank = sim.bank;
    if (!battery || !batteryCount) {
      add(systemType === 'off_grid' ? 'critical' : 'warning', 'No battery selected', controllerMode ? 'A charge controller and battery inverter cannot run without a battery: the inverter draws from it, not from the panels.' : systemType === 'off_grid'
        ? 'An off-grid system has no power at night or under cloud without batteries.'
        : 'Without batteries a hybrid system behaves like grid-tied and gives no backup.');
    } else if (!bank.compatible) {
      add('critical', 'Battery does not match the inverter', bank.reason, true);
    } else {
      if (bank.used === 0) add('critical', 'Not enough batteries for one string', `The inverter needs ${bank.series} of these in series; you have ${batteryCount}.`, true);
      else if (bank.leftover) add('warning', 'Leftover batteries', `Batteries wire in sets of ${bank.series} in series. ${bank.leftover} of your ${batteryCount} cannot be used.`);
      if (bank.used && sim.dischargeLimit * sim.eff < Math.min(sim.peakLoadKw, sim.invKw) - 0.01) {
        add('warning', 'Battery cannot supply peak demand alone', `At night or in a brownout the bank delivers about ${kw(sim.dischargeLimit * sim.eff)}; your appliances can draw ${kw(sim.peakLoadKw)}. Add batteries in parallel or reduce simultaneous use.`);
      }
      if (bank.used && sim.arrayKw && bank.chargeKw < sim.arrayKw * sim.derate * 0.6 && systemType === 'off_grid') {
        add('info', 'Battery charges slower than the array can supply', `The bank accepts ${kw(bank.chargeKw)} while the array can push about ${kw(sim.arrayKw * sim.derate)} at midday. Some solar goes unused once daytime loads are met.`);
      }
      if (bank.used && bank.lead) add('info', 'Lead-acid needs gentler use', `Only about ${Math.round(bank.dod * 100)}% of the rated capacity is used here to protect battery life, and it loses roughly ${Math.round((1 - bank.rte) * 100)}% of the energy stored.`);
      if (bank.used && sim.totals.load > 0 && systemType === 'off_grid') {
        const days = bank.usableKwh / sim.totals.load;
        add(days < 1 ? 'warning' : 'info', `Battery holds ${days.toFixed(1)} day(s) of your usage`, days < 1
          ? 'One overcast day will leave you short. Off-grid systems are normally sized for 1 to 2 days of autonomy.'
          : 'This is your reserve for cloudy days with little solar.');
      }
    }
  }

  // Energy balance
  if (sim.totals.unmet > 0.01) {
    add('critical', 'Not enough energy for your appliances', `${sim.totals.unmet.toFixed(1)} kWh a day goes unserved across ${sim.unmetHours} hour(s). Add panels or batteries, or cut usage in those hours.`);
  } else if (sim.totals.load > 0 && systemType === 'off_grid' && sim.bankOk) {
    add('good', 'All appliances are powered', 'On a typical day for this month the system covers the full schedule.');
  }
  if (location && cfg.month === 'avg' && location.pshMonthly?.length === 12) {
    const min = Math.min(...location.pshMonthly);
    const drop = 1 - min / location.pshAnnual;
    if (drop > 0.1) add('info', 'Output drops in the rainy season', `In ${location.name} the weakest month gets about ${Math.round(drop * 100)}% less sun than the yearly average. Check the monthly chart${systemType === 'off_grid' ? '; off-grid systems should be sized for that month' : ''}.`);
  }
  if (sim.totals.curtailed > 0.5 && sim.totals.potential > 0) {
    add('info', 'Some solar goes unused', `About ${sim.totals.curtailed.toFixed(1)} kWh a day (${Math.round((sim.totals.curtailed / sim.totals.potential) * 100)}%) has nowhere to go. ${systemType === 'off_grid' ? 'Shift loads to daytime or add storage.' : s.netMetering ? 'It is limited by the inverter size.' : 'Net metering would earn credits for it.'}`);
  }

  // System-type facts
  if (systemType === 'grid_tied') {
    add('info', 'No power during brownouts', 'Grid-tied inverters shut down when the grid is out, even in full sun, to protect line workers. Use the brownout switch to see it.');
    if (battery && batteryCount) add('info', 'Battery ignored', 'Grid-tied systems here are modelled without storage. Switch to Hybrid to use the battery.');
  }
  if (systemType !== 'off_grid' && s.netMetering && sim.arrayKw > 100) add('warning', 'Above the net-metering cap', 'Net metering in the Philippines covers systems up to 100 kW.');
  if (systemType !== 'off_grid' && s.netMetering && sim.totals.gridExport > 0.1) {
    add('info', 'Exports are credited below the retail rate', `Exported energy earns about ₱${s.exportRate.toFixed(2)} per kWh against ₱${s.rate.toFixed(2)} for what you buy, so using solar directly is worth more than exporting it.`);
  }
  if (panel && panelCount && panel.lengthMm && panel.widthMm) {
    const area = (panel.lengthMm * panel.widthMm * panelCount) / 1e6;
    const weight = panel.weightKg ? ` and add roughly ${Math.round(panel.weightKg * panelCount * 1.15)} kg with mounting` : '';
    add('info', `Needs about ${Math.round(area * 1.15)} m² of roof`, `The panels cover ${area.toFixed(1)} m² plus spacing${weight}. The roof and mounting must be rated for typhoon winds.`);
  }
  const order = { critical: 0, warning: 1, good: 2, info: 3 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

// Can one unit of this appliance run on the system, and for how long on battery alone?
export function applianceVerdict(a, sim, systemType) {
  const kw = a.watts / 1000;
  const startKw = kw * (a.surgeMult || 1);
  if (systemType === 'grid_tied') return { level: 'info', text: 'Grid-backed' };
  if (!sim.invKw) return { level: 'info', text: 'No inverter' };
  if (kw > sim.invKw) return { level: 'critical', text: 'Too big for inverter' };
  if (startKw > sim.surgeKw) return { level: 'warning', text: 'Start-up too high' };
  if (sim.bankOk) {
    if (kw > sim.dischargeLimit * sim.eff) return { level: 'warning', text: 'Daytime only' };
    const h = (sim.bank.usableKwh * Math.sqrt(sim.bank.rte) * sim.eff) / (kw * (a.duty ?? 1));
    return { level: 'good', text: `${h >= 48 ? '48+' : h >= 10 ? Math.round(h) : h.toFixed(1)} h on battery` };
  }
  return { level: 'good', text: 'Can run' };
}
