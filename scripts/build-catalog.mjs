// Turns the raw research files in data/ into the single catalog the app loads
// (src/data/catalog.json). Run with: npm run catalog
import fs from 'node:fs';

const read = (name) => {
  try { return JSON.parse(fs.readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8')); } catch { return null; }
};
const nums = (v) => (typeof v === 'number' ? [v] : typeof v === 'string' ? (v.replace(/(\d),(?=\d{3})/g, '$1').match(/-?\d+(\.\d+)?/g) || []).map(Number) : Array.isArray(v) ? v.flatMap(nums) : v && typeof v === 'object' ? Object.values(v).flatMap(nums) : []);
const num = (v) => { const n = nums(v)[0]; return Number.isFinite(n) ? n : null; };
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
const uniq = (prefix) => { const seen = new Set(); return (s) => { let id = `${prefix}:${slug(s)}`; let i = 2; while (seen.has(id)) id = `${prefix}:${slug(s)}-${i++}`; seen.add(id); return id; }; };
const price = (i) => {
  const min = num(i.price_php_min); const max = num(i.price_php_max);
  return { price: min ?? max ?? null, priceMax: max ?? null, source: i.source_url || null, seller: i.seller || null, priceConfidence: i.price_confidence === 'weak' ? 'low' : i.price_confidence || null, dateSeen: i.date_seen || null };
};
const skipped = {};
const skip = (kind, why, name) => { (skipped[kind] ||= []).push(`${name}: ${why}`); return null; };

// ---- panels
const panelsRaw = read('panels.json');
const pid = uniq('panel');
const panelsNoSpec = [];
const shop = (b) => { const m = /^Unbranded \("([^"]+)"/.exec(b || ''); return m ? `Unbranded (${m[1]} listing)` : b; };
const panels = (panelsRaw?.items || []).map((i) => {
  i.brand = shop(i.brand);
  const name = `${i.brand} ${i.model}`;
  const watts = num(i.watts_stc); const voc = num(i.voc_v); const vmp = num(i.vmp_v); const isc = num(i.isc_a);
  if (!watts || !voc || !vmp || !isc) { panelsNoSpec.push(i); return skip('panels', 'no electrical specs published: listed in the price guide instead', name); }
  const dims = nums(i.dimensions_mm).map(Math.abs).sort((a, b) => b - a);
  return {
    id: pid(name), brand: i.brand, model: String(i.model), cellType: i.cell_type || null, watts, voc, vmp, isc, imp: num(i.imp_a),
    tempCoeff: num(i.temp_coeff_pmax_pct_per_c), lengthMm: dims[0] ?? null, widthMm: dims[1] ?? null, weightKg: num(i.weight_kg),
    efficiency: num(i.efficiency_pct), warrantyYears: num(i.product_warranty_years), ...price(i),
  };
}).filter(Boolean);

// ---- inverters
const invRaw = read('inverters.json');
const iid = uniq('inverter');
const TYPE = { grid_tied: 'grid_tied', 'grid-tied': 'grid_tied', string: 'grid_tied', micro: 'micro', microinverter: 'micro', hybrid: 'hybrid', off_grid: 'off_grid', 'off-grid': 'off_grid' };
const controllers = [];
const unsimulated = [];
const inverters = (invRaw?.items || []).map((i) => {
  const name = `${i.brand} ${i.model}`;
  const type = TYPE[String(i.type).toLowerCase()];
  if (!type) { if (/charge/.test(String(i.type))) controllers.push(i); return skip('inverters', `type "${i.type}" is not simulated`, name); }
  const acW = num(i.rated_ac_output_w); const maxPvV = num(i.max_pv_voltage_v);
  if (!acW) return skip('inverters', 'missing rated AC output', name);
  if (!maxPvV && type !== 'micro' && /no built-in MPPT|inverter\/charger/i.test(i.notes || '') && nums(i.battery_voltage_v).length) {
    const bvv = Math.abs(nums(i.battery_voltage_v)[0]);
    const e = num(i.max_efficiency_pct);
    return { id: iid(name), type: 'battery_inverter', brand: i.brand, model: String(i.model).replace(/ - model code not stated$/, ''), acW, surgeW: num(i.surge_power_w) ?? acW, battV: bvv < 18 ? 12 : bvv < 36 ? 24 : 48, eff: e ? e / 100 : 0.9, effAssumed: !e, exportCapable: false, ...price(i) };
  }
  if (!maxPvV && type !== 'micro') { unsimulated.push(i); return skip('inverters', 'no PV input specs published: listed in the price guide instead', name); }
  const mppt = nums(i.mppt_voltage_range_v).map(Math.abs);
  const bv = nums(i.battery_voltage_v).map(Math.abs);
  const batt = {};
  if (bv.length && type !== 'grid_tied' && type !== 'micro') {
    const lo = Math.min(...bv); const hi = Math.max(...bv);
    if (hi > 64) Object.assign(batt, { battV: lo, battVMin: lo, battVMax: hi });
    else { const mid = bv.length > 1 ? (lo + hi) / 2 : lo; batt.battV = mid < 18 ? 12 : mid < 36 ? 24 : 48; }
  }
  const eff = num(i.max_efficiency_pct);
  return {
    id: iid(name), type, brand: i.brand, model: String(i.model), acW, surgeW: num(i.surge_power_w) ?? acW, phase: i.phase ?? null,
    maxPvW: num(i.max_pv_input_w), maxPvV, mpptMinV: mppt.length > 1 ? Math.min(...mppt) : null, mpptMaxV: mppt.length > 1 ? Math.max(...mppt) : null,
    mpptCount: num(i.mppt_count), maxPvA: num(i.max_pv_input_current_a), ...batt,
    maxChargeA: num(i.max_charge_current_a), maxDischargeA: num(i.max_discharge_current_a),
    eff: eff ? Math.round(Math.min(0.995, eff / 100) * 1000) / 1000 : 0.95, exportCapable: type === 'off_grid' ? false : i.grid_export_capable !== false,
    warrantyYears: num(i.warranty_years), ...price(i),
  };
}).filter(Boolean);

// ---- charge controllers
const cid = uniq('controller');
const controllerRest = [];
const chargeControllers = controllers.map((c) => {
  const maxChargeA = num(c.max_charge_current_a); const maxPvV = num(c.max_pv_voltage_v); const battVs = nums(c.battery_voltage_v).map(Math.abs);
  if (!maxChargeA || !maxPvV || !battVs.length) { controllerRest.push(c); return skip('controllers', 'missing charge current, PV voltage or battery voltage: listed in the price guide instead', `${c.brand} ${c.model}`); }
  const e = num(c.max_efficiency_pct);
  const byV = c.max_pv_input_w_by_battery_v && typeof c.max_pv_input_w_by_battery_v === 'object' ? Object.fromEntries(Object.entries(c.max_pv_input_w_by_battery_v).map(([k, v]) => [k, num(v)]).filter(([, v]) => v)) : null;
  return { id: cid(`${c.brand} ${c.model}`), type: /pwm/i.test(c.controller_type || '') ? 'pwm' : 'mppt', brand: c.brand, model: String(c.model), maxChargeA, maxPvV, battVs, maxPvWByV: byV, eff: e ? e / 100 : null, ...price(c), ...(num(c.price_php_min) && num(c.price_php_min) < 300 ? { priceConfidence: 'low' } : {}) };
}).filter(Boolean);

// ---- batteries
const battRaw = read('batteries.json');
const bid = uniq('battery');
const LEAD = ['lead_flooded', 'agm', 'gel', 'tubular'];
const SUB = { lifepo4_rack: 'rack', lifepo4_wall: 'wall-mount', lifepo4_12v: '12 V drop-in', hv_stack: 'high-voltage', lead_flooded: 'flooded', agm: 'AGM', gel: 'gel', tubular: 'tubular' };
const accessories = [];
const batteries = (battRaw?.items || []).map((i) => {
  const name = `${i.brand} ${i.model}`;
  if (['cell', 'bms', 'diy_kit'].includes(i.type)) { accessories.push(i); return skip('batteries', 'cell, BMS or kit: listed in the price guide instead', name); }
  const voltage = num(i.nominal_voltage_v); const kwhRaw = num(i.energy_kwh); const ahRaw = num(i.capacity_ah);
  if (!voltage || (!kwhRaw && !ahRaw)) return skip('batteries', 'missing voltage or capacity', name);
  const lead = LEAD.includes(i.type);
  const ah = ahRaw ?? (kwhRaw * 1000) / voltage;
  const dod = num(i.usable_dod_pct); const rte = num(i.round_trip_efficiency_pct);
  const cyc = nums(i.cycle_life).filter((n) => n >= 200);
  return {
    id: bid(name), type: lead ? 'lead_acid' : 'lifepo4', subtype: SUB[i.type] || i.type, brand: i.brand, model: String(i.model), voltage, ah: Math.round(ah * 10) / 10,
    kwh: kwhRaw ?? (voltage * ah) / 1000, dod: dod ? dod / 100 : null, maxChargeA: num(i.max_continuous_charge_a), maxDischargeA: num(i.max_continuous_discharge_a),
    cycles: cyc[0] ?? null, rte: rte ? rte / 100 : null, warrantyYears: num(i.warranty_years), ...price(i),
  };
}).filter(Boolean);

// ---- simulation reference
const ref = read('simulation_reference.json');
const START = { lighting: 18, cooling_fan: 20, air_conditioner: 21, refrigeration: 0, cooking: 11, water_heating: 6, pump: 7, laundry: 9, entertainment: 18, computing: 9, security: 0, personal_care: 7, power_tool: 10, ev_charging: 22 };
const CAT = { cooling_fan: 'Fans', air_conditioner: 'Aircon', refrigeration: 'Refrigeration', cooking: 'Kitchen', water_heating: 'Water heating', pump: 'Pumps', laundry: 'Laundry', entertainment: 'Entertainment', computing: 'Computers', security: 'Security', lighting: 'Lighting', personal_care: 'Personal care', power_tool: 'Power tools', ev_charging: 'EV charging' };
const constant = (id) => num(ref?.constants?.find((c) => c.id === id)?.recommended_default);
const motorSurge = constant('motor_start_multiplier') ?? 3;
const aid = uniq('app');
const appliances = (ref?.appliances || []).map((a) => {
  const watts = num(a.suggested_default_watts) ?? num(a.running_watts_typical);
  if (!watts) return skip('appliances', 'no wattage found', a.name);
  let surgeMult = num(a.surge_multiplier);
  let surgeAssumed = false;
  if (!surgeMult && num(a.surge_watts)) surgeMult = Math.round(((watts + num(a.surge_watts)) / watts) * 10) / 10;
  if (!surgeMult) { surgeAssumed = true; surgeMult = !a.is_inductive ? 1 : /inverter/i.test(a.name) ? 1.2 : motorSurge; }
  const hours = Math.min(24, num(a.typical_hours_per_day) ?? 1);
  return {
    id: aid(a.name), name: a.name, category: CAT[a.category] || a.category, watts, wattsMin: num(a.running_watts_min), wattsMax: num(a.running_watts_max),
    surgeMult, surgeAssumed, duty: (num(a.duty_cycle_pct) ?? 100) / 100, hours, start: hours >= 24 ? 0 : START[a.category] ?? 8,
    confidence: a.confidence || null, source: a.source_url || null,
  };
}).filter(Boolean);

const locations = (ref?.solar_resource?.locations || []).map((l) => {
  const monthly = (l.monthly || []).map((m) => num(m.gsa_gti_optimal_tilt_kwh_m2_day));
  const annual = num(l.peak_sun_hours_annual_avg?.recommended_for_simulation_gti_optimal_tilt) ?? num(l.peak_sun_hours_annual_avg);
  if (!annual || monthly.length !== 12 || monthly.some((v) => !v)) return skip('locations', 'incomplete sun data', l.name);
  return { id: `loc:${l.id || slug(l.name)}`, name: l.name, pshAnnual: annual, pshMonthly: monthly, tiltDeg: num(l.optimal_tilt_deg), source: 'Global Solar Atlas' };
}).filter(Boolean);

const tariffs = (ref?.tariffs?.utilities || []).map((t) => {
  const rate = num(t.overall_rate_php_per_kwh);
  if (!rate) return skip('tariffs', 'no rate found', t.utility);
  return { utility: t.utility, area: t.area || null, rate: Math.round(rate * 100) / 100, generation: num(t.generation_charge_php_per_kwh), month: t.applies_to || null, source: t.source_url || null };
}).filter(Boolean);

const pct = (id) => { const v = constant(id); return v == null ? null : v / 100; };
const lumped = pct('system_losses_total_pvwatts');
const rd = ref?.tariffs?.recommended_defaults || {};
const constants = Object.fromEntries(Object.entries({
  rate: num(rd.retail_rate_php_per_kwh), exportRate: num(rd.export_credit_php_per_kwh),
  tempLoss: pct('temperature_derate_ph'), soilingLoss: pct('soiling_loss'), wiringLoss: pct('wiring_loss'),
  otherLoss: lumped != null ? Math.round((lumped - (pct('soiling_loss') ?? 0) - (pct('wiring_loss') ?? 0)) * 1000) / 1000 : null,
  co2PerKwh: constant('grid_emission_factor_luzon_visayas'),
  lfpDod: pct('battery_dod_lfp'), leadDod: pct('battery_dod_lead_acid'), lfpRte: pct('battery_rte_lfp'), leadRte: pct('battery_rte_lead_acid'),
}).filter(([, v]) => v != null));

const notes = (ref?.warnings || []).map((w) => ({ id: w.id, severity: w.severity, title: w.condition, detail: w.why_it_matters, source: w.source_url || null }));
const netMetering = ref?.net_metering ? { summary: ref.net_metering.summary, rules: (ref.net_metering.rules || []).map((r) => (typeof r === 'string' ? { text: r } : { text: r.rule || r.text || r.summary || r.description || r.name, detail: r.detail || r.notes || null, source: r.source_url || null })).filter((r) => r.text) } : null;

// ---- balance of system
const bosRaw = read('bos.json');
const specText = (k) => (k && typeof k === 'object' ? Object.entries(k).filter(([, v]) => v != null && v !== '').map(([key, v]) => `${key.replace(/_/g, ' ')} ${v}`).join(', ') : '');
const GROUP = { mounting: 'Mounting', dc_side: 'DC side', ac_side: 'AC side', battery_side: 'Battery side', earthing: 'Earthing', monitoring: 'Monitoring' };
const bos = [
  ...(bosRaw?.materials || []).map((m) => ({ group: GROUP[m.group] || m.group, item: m.item, brand: m.brand || null, model: m.model || null, specs: specText(m.key_specs), unit: m.unit, min: num(m.price_php_min), max: num(m.price_php_max), seller: m.seller || null, source: m.source_url || null, note: m.notes || null })),
  ...accessories.map((a) => ({ group: 'Battery building', item: `${a.brand} ${a.model}`, brand: a.brand, model: null, specs: a.type === 'cell' ? 'LiFePO4 cell' : a.type === 'bms' ? 'BMS' : 'DIY kit', unit: 'piece', min: num(a.price_php_min), max: num(a.price_php_max), seller: a.seller || null, source: a.source_url || null, note: a.notes || null })),
  ...controllerRest.map((c) => ({ group: 'Charge controllers', item: `${c.brand} ${c.model}`, brand: c.brand, model: null, specs: [num(c.max_charge_current_a) && `${num(c.max_charge_current_a)} A`, num(c.max_pv_voltage_v) && `${num(c.max_pv_voltage_v)} V PV max`].filter(Boolean).join(', '), unit: 'piece', min: num(c.price_php_min), max: num(c.price_php_max), seller: c.seller || null, source: c.source_url || null, note: c.notes || null })),
  ...panelsNoSpec.map((c) => ({ group: 'Panels without electrical specs', item: `${c.brand} ${c.model}`, brand: c.brand, model: null, specs: num(c.watts_stc) ? `${num(c.watts_stc)} W` : '', unit: 'piece', min: num(c.price_php_min), max: num(c.price_php_max), seller: c.seller || null, source: c.source_url || null, note: c.notes || null })),
  ...unsimulated.map((c) => ({ group: 'Inverters without PV specs', item: `${c.brand} ${c.model}`, brand: c.brand, model: null, specs: `${num(c.rated_ac_output_w)} W ${String(c.type).replace('_', '-')}`, unit: 'piece', min: num(c.price_php_min), max: num(c.price_php_max), seller: c.seller || null, source: c.source_url || null, note: c.notes || null })),
].filter((m) => m.min != null || m.max != null);

const costs = (bosRaw?.costs || []).map((c) => ({ name: c.name, appliesTo: c.applies_to || null, min: num(c.amount_php_min), max: num(c.amount_php_max), unit: c.unit, source: c.source_url || null, note: c.notes || null }));
// Installer package prices by size, used to benchmark a configuration.
const benchmarks = { grid_tied: [], hybrid: [] };
for (const c of costs) {
  const m = /^Packaged installed price, (\d+(?:\.\d+)?) kWp (grid-tied|hybrid)/.exec(c.name);
  if (m && c.min && c.max) benchmarks[m[2] === 'hybrid' ? 'hybrid' : 'grid_tied'].push({ kw: Number(m[1]), min: c.min, max: c.max, source: c.source });
}
const og = costs.find((c) => /^Installed cost per kW, off-grid/.test(c.name));
if (og?.min) benchmarks.off_grid = [{ kw: 1, min: og.min, max: og.max, source: og.source, perKw: true }];

const catalog = {
  retrieved: panelsRaw?.retrieved || invRaw?.retrieved || battRaw?.retrieved || ref?.retrieved || null,
  panels, inverters, controllers: chargeControllers, batteries, appliances, locations, tariffs, constants, costs, benchmarks, bos, notes, netMetering,
};
fs.writeFileSync(new URL('../src/data/catalog.json', import.meta.url), JSON.stringify(catalog));

const priced = (l) => l.filter((x) => x.price != null).length;
console.log(`panels ${panels.length} (${priced(panels)} priced) | inverters ${inverters.length} (${priced(inverters)} priced) | batteries ${batteries.length} (${priced(batteries)} priced)`);
console.log(`controllers ${chargeControllers.length} | battery inverters ${inverters.filter((i) => i.type === 'battery_inverter').length}`);
console.log(`appliances ${appliances.length} | locations ${locations.length} | tariffs ${tariffs.length} | bos rows ${bos.length} | costs ${costs.length} | notes ${notes.length}`);
console.log('constants', JSON.stringify(constants));
console.log('benchmarks', JSON.stringify(benchmarks));
for (const [k, v] of Object.entries(skipped)) console.log(`skipped ${k} (${v.length}):\n  ${v.join('\n  ')}`);
