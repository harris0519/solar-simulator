import researched from '../data/catalog.json';
import {
  GENERIC_PANELS, GENERIC_INVERTERS, GENERIC_BATTERIES, GENERIC_APPLIANCES, GENERIC_LOCATIONS, GENERIC_CONTROLLERS,
} from './defaults.js';

const has = (a) => Array.isArray(a) && a.length > 0;

// Researched items first, generic reference items after, custom items on top.
export function buildCatalog(custom = {}) {
  const mark = (list) => (list || []).map((x) => ({ ...x, custom: true }));
  const k = researched.constants || {};
  const batteries = (researched.batteries || []).map((b) => ({
    ...b,
    dod: b.dod ?? (b.type === 'lead_acid' ? k.leadDod ?? 0.5 : k.lfpDod ?? 0.8),
    rte: b.rte ?? (b.type === 'lead_acid' ? k.leadRte ?? 0.8 : k.lfpRte ?? 0.95),
  }));
  return {
    retrieved: researched.retrieved,
    panels: [...mark(custom.panels), ...(researched.panels || []), ...GENERIC_PANELS],
    inverters: [...mark(custom.inverters), ...(researched.inverters || []), ...GENERIC_INVERTERS],
    batteries: [...mark(custom.batteries), ...batteries, ...GENERIC_BATTERIES],
    controllers: [...mark(custom.controllers), ...(researched.controllers || []), ...GENERIC_CONTROLLERS],
    appliances: [...mark(custom.appliances), ...(has(researched.appliances) ? researched.appliances : GENERIC_APPLIANCES)],
    locations: has(researched.locations) ? researched.locations : GENERIC_LOCATIONS,
    tariffs: researched.tariffs || [],
    constants: researched.constants || {},
    costs: researched.costs || [],
    bos: researched.bos || [],
    notes: researched.notes || [],
    benchmarks: researched.benchmarks || {},
    netMetering: researched.netMetering || null,
  };
}

export const byId = (list, id) => list.find((x) => x.id === id) || null;

export const label = (c) => (c ? [c.brand, c.model].filter(Boolean).join(' ') : '');

// The specs a custom component needs before it can be simulated.
export const CUSTOM_FIELDS = {
  panels: [
    { key: 'brand', label: 'Brand', type: 'text' },
    { key: 'model', label: 'Model', type: 'text', required: true },
    { key: 'watts', label: 'Rated power', unit: 'W', required: true, hint: 'Pmax at STC' },
    { key: 'voc', label: 'Open-circuit voltage (Voc)', unit: 'V', required: true },
    { key: 'vmp', label: 'Max-power voltage (Vmp)', unit: 'V', required: true },
    { key: 'isc', label: 'Short-circuit current (Isc)', unit: 'A', required: true },
    { key: 'imp', label: 'Max-power current (Imp)', unit: 'A' },
    { key: 'tempCoeff', label: 'Temp. coefficient of Pmax', unit: '%/°C', hint: 'Usually -0.29 to -0.40' },
    { key: 'lengthMm', label: 'Length', unit: 'mm' },
    { key: 'widthMm', label: 'Width', unit: 'mm' },
    { key: 'weightKg', label: 'Weight', unit: 'kg' },
    { key: 'price', label: 'Price each', unit: '₱' },
  ],
  inverters: [
    { key: 'type', label: 'Type', type: 'select', required: true, options: [['grid_tied', 'Grid-tied'], ['hybrid', 'Hybrid'], ['off_grid', 'Off-grid (all-in-one)'], ['battery_inverter', 'Battery inverter (no solar input)'], ['micro', 'Microinverter']] },
    { key: 'brand', label: 'Brand', type: 'text' },
    { key: 'model', label: 'Model', type: 'text', required: true },
    { key: 'acW', label: 'Rated AC output', unit: 'W', required: true },
    { key: 'surgeW', label: 'Surge / peak output', unit: 'W', hint: 'Blank = same as rated' },
    { key: 'maxPvW', label: 'Max PV input power', unit: 'W', required: true, notFor: 'battery_inverter' },
    { key: 'maxPvV', label: 'Max PV input voltage', unit: 'V', required: true, notFor: 'battery_inverter' },
    { key: 'mpptMinV', label: 'MPPT range, low', unit: 'V' },
    { key: 'mpptMaxV', label: 'MPPT range, high', unit: 'V' },
    { key: 'mpptCount', label: 'MPPT trackers', unit: '' },
    { key: 'maxPvA', label: 'Max PV current per MPPT', unit: 'A' },
    { key: 'battV', label: 'Battery voltage', unit: 'V', hint: '12, 24 or 48. Blank for grid-tied' },
    { key: 'maxChargeA', label: 'Max charge current', unit: 'A' },
    { key: 'maxDischargeA', label: 'Max discharge current', unit: 'A' },
    { key: 'effPct', label: 'Efficiency', unit: '%', hint: 'Blank = 95' },
    { key: 'price', label: 'Price each', unit: '₱' },
  ],
  controllers: [
    { key: 'type', label: 'Type', type: 'select', required: true, options: [['mppt', 'MPPT'], ['pwm', 'PWM']] },
    { key: 'brand', label: 'Brand', type: 'text' },
    { key: 'model', label: 'Model', type: 'text', required: true },
    { key: 'maxChargeA', label: 'Rated charge current', unit: 'A', required: true },
    { key: 'maxPvV', label: 'Max PV input voltage', unit: 'V', required: true, hint: 'Open-circuit limit' },
    { key: 'battVsText', label: 'Battery voltages supported', type: 'text', required: true, hint: 'e.g. 12, 24, 48' },
    { key: 'effPct', label: 'Efficiency', unit: '%', hint: 'Blank = 97 for MPPT' },
    { key: 'price', label: 'Price each', unit: '₱' },
  ],
  batteries: [
    { key: 'type', label: 'Chemistry', type: 'select', required: true, options: [['lifepo4', 'LiFePO4 (lithium)'], ['lead_acid', 'Lead-acid / gel / AGM']] },
    { key: 'brand', label: 'Brand', type: 'text' },
    { key: 'model', label: 'Model', type: 'text', required: true },
    { key: 'voltage', label: 'Nominal voltage', unit: 'V', required: true, hint: 'e.g. 12.8, 25.6, 51.2' },
    { key: 'ah', label: 'Capacity', unit: 'Ah', required: true },
    { key: 'dodPct', label: 'Usable depth of discharge', unit: '%', hint: 'Blank = 90 lithium, 50 lead-acid' },
    { key: 'maxChargeA', label: 'Max charge current', unit: 'A' },
    { key: 'maxDischargeA', label: 'Max discharge current', unit: 'A' },
    { key: 'cycles', label: 'Cycle life', unit: 'cycles' },
    { key: 'rtePct', label: 'Round-trip efficiency', unit: '%', hint: 'Blank = 95 lithium, 82 lead-acid' },
    { key: 'price', label: 'Price each', unit: '₱' },
  ],
  appliances: [
    { key: 'name', label: 'Name', type: 'text', required: true },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'watts', label: 'Running power', unit: 'W', required: true },
    { key: 'surgeMult', label: 'Start-up surge', unit: '× running', hint: '1 for heaters and electronics, 3 to 5 for motors' },
    { key: 'dutyPct', label: 'Duty cycle', unit: '%', hint: 'Share of time actually drawing power. 100 unless it cycles' },
    { key: 'hours', label: 'Hours used per day', unit: 'h' },
  ],
};

// Turn the form's text values into a simulation-ready component.
export function finishCustom(kind, raw, existingId) {
  const n = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
  const id = existingId || `custom:${kind}:${Date.now().toString(36)}`;
  const out = { id, custom: true };
  for (const f of CUSTOM_FIELDS[kind]) {
    out[f.key] = f.type === 'text' || f.type === 'select' ? (raw[f.key] || '').trim() : n(raw[f.key]);
  }
  if (kind === 'controllers') {
    out.battVs = (out.battVsText.match(/\d+/g) || []).map(Number);
    out.eff = out.effPct ? out.effPct / 100 : null;
  }
  if (kind === 'inverters') {
    out.eff = out.effPct ? out.effPct / 100 : out.type === 'battery_inverter' ? 0.9 : 0.95;
    out.surgeW = out.surgeW || out.acW;
    out.exportCapable = out.type !== 'off_grid' && out.type !== 'battery_inverter';
  }
  if (kind === 'batteries') {
    const lead = out.type === 'lead_acid';
    out.kwh = (out.voltage * out.ah) / 1000;
    out.dod = out.dodPct ? out.dodPct / 100 : lead ? 0.5 : 0.9;
    out.rte = out.rtePct ? out.rtePct / 100 : lead ? 0.82 : 0.95;
  }
  if (kind === 'appliances') {
    out.category = out.category || 'Custom';
    out.surgeMult = out.surgeMult || 1;
    out.duty = out.dutyPct ? out.dutyPct / 100 : 1;
    out.hours = out.hours || 1;
    out.start = 8;
  }
  if (kind !== 'appliances') out.brand = out.brand || 'Custom';
  return out;
}

export function validateCustom(kind, raw) {
  const errors = {};
  for (const f of CUSTOM_FIELDS[kind]) {
    const v = raw[f.key];
    const empty = v === '' || v == null;
    if (f.required && empty && f.notFor !== raw.type) errors[f.key] = 'Required';
    else if (!empty && f.type !== 'text' && f.type !== 'select') {
      const num = Number(v);
      if (Number.isNaN(num)) errors[f.key] = 'Must be a number';
      else if (num <= 0 && f.key !== 'tempCoeff') errors[f.key] = 'Must be above zero';
    }
  }
  if (kind === 'controllers' && !errors.battVsText && !/\d/.test(raw.battVsText || '')) errors.battVsText = 'List at least one voltage';
  if (kind === 'inverters' && raw.type === 'battery_inverter' && !raw.battV) errors.battV = 'Required for a battery inverter';
  if (kind === 'panels' && !errors.voc && !errors.vmp && Number(raw.vmp) >= Number(raw.voc)) errors.vmp = 'Vmp must be below Voc';
  if (kind === 'inverters' && raw.mpptMinV && raw.mpptMaxV && Number(raw.mpptMinV) >= Number(raw.mpptMaxV)) errors.mpptMaxV = 'Must be above the low end';
  for (const k of ['dodPct', 'rtePct', 'effPct', 'dutyPct']) {
    if (raw[k] && !errors[k] && Number(raw[k]) > 100) errors[k] = 'Cannot exceed 100';
  }
  return errors;
}
