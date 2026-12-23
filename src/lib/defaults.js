// Generic reference components. These carry typical specs and no price, so the
// app works before (and alongside) the researched Philippine catalog.

export const GENERIC_PANELS = [
  { id: 'panel:generic-100', brand: 'Generic', model: '100 W mono (12 V class)', watts: 100, voc: 22.5, vmp: 18.5, isc: 5.8, imp: 5.4, tempCoeff: -0.38, lengthMm: 1000, widthMm: 670, weightKg: 7, generic: true },
  { id: 'panel:generic-450', brand: 'Generic', model: '450 W mono half-cut', watts: 450, voc: 41.5, vmp: 34.4, isc: 13.9, imp: 13.1, tempCoeff: -0.35, lengthMm: 1903, widthMm: 1134, weightKg: 24, generic: true },
  { id: 'panel:generic-550', brand: 'Generic', model: '550 W mono half-cut', watts: 550, voc: 49.9, vmp: 41.9, isc: 13.9, imp: 13.1, tempCoeff: -0.35, lengthMm: 2278, widthMm: 1134, weightKg: 28, generic: true },
];

export const GENERIC_INVERTERS = [
  { id: 'inverter:generic-gt-3', type: 'grid_tied', brand: 'Generic', model: '3 kW grid-tied', acW: 3000, surgeW: 3300, maxPvW: 4500, maxPvV: 600, mpptMinV: 80, mpptMaxV: 550, mpptCount: 1, maxPvA: 16, eff: 0.97, exportCapable: true, generic: true },
  { id: 'inverter:generic-gt-5', type: 'grid_tied', brand: 'Generic', model: '5 kW grid-tied', acW: 5000, surgeW: 5500, maxPvW: 7500, maxPvV: 600, mpptMinV: 80, mpptMaxV: 550, mpptCount: 2, maxPvA: 16, eff: 0.975, exportCapable: true, generic: true },
  { id: 'inverter:generic-hy-5', type: 'hybrid', brand: 'Generic', model: '5 kW hybrid 48 V', acW: 5000, surgeW: 10000, maxPvW: 6500, maxPvV: 500, mpptMinV: 125, mpptMaxV: 425, mpptCount: 2, maxPvA: 13, battV: 48, maxChargeA: 120, maxDischargeA: 120, eff: 0.96, exportCapable: true, generic: true },
  { id: 'inverter:generic-hy-8', type: 'hybrid', brand: 'Generic', model: '8 kW hybrid 48 V', acW: 8000, surgeW: 16000, maxPvW: 10400, maxPvV: 500, mpptMinV: 125, mpptMaxV: 425, mpptCount: 2, maxPvA: 26, battV: 48, maxChargeA: 190, maxDischargeA: 190, eff: 0.96, exportCapable: true, generic: true },
  { id: 'inverter:generic-og-1', type: 'off_grid', brand: 'Generic', model: '1 kW off-grid 12 V', acW: 1000, surgeW: 2000, maxPvW: 1000, maxPvV: 100, mpptMinV: 15, mpptMaxV: 80, mpptCount: 1, maxPvA: 20, battV: 12, maxChargeA: 60, maxDischargeA: 100, eff: 0.9, exportCapable: false, generic: true },
  { id: 'inverter:generic-og-3', type: 'off_grid', brand: 'Generic', model: '3 kW off-grid 24 V', acW: 3000, surgeW: 6000, maxPvW: 4000, maxPvV: 500, mpptMinV: 120, mpptMaxV: 450, mpptCount: 1, maxPvA: 18, battV: 24, maxChargeA: 80, maxDischargeA: 140, eff: 0.93, exportCapable: false, generic: true },
  { id: 'inverter:generic-bi-1', type: 'battery_inverter', brand: 'Generic', model: '1 kW battery inverter 12 V', acW: 1000, surgeW: 2000, battV: 12, eff: 0.9, exportCapable: false, generic: true },
  { id: 'inverter:generic-bi-3', type: 'battery_inverter', brand: 'Generic', model: '3 kW battery inverter 24 V', acW: 3000, surgeW: 6000, battV: 24, eff: 0.9, exportCapable: false, generic: true },
  { id: 'inverter:generic-bi-5', type: 'battery_inverter', brand: 'Generic', model: '5 kW battery inverter 48 V', acW: 5000, surgeW: 10000, battV: 48, eff: 0.9, exportCapable: false, generic: true },
  { id: 'inverter:generic-og-5', type: 'off_grid', brand: 'Generic', model: '5 kW off-grid 48 V', acW: 5000, surgeW: 10000, maxPvW: 6000, maxPvV: 500, mpptMinV: 120, mpptMaxV: 450, mpptCount: 1, maxPvA: 22, battV: 48, maxChargeA: 100, maxDischargeA: 120, eff: 0.93, exportCapable: false, generic: true },
];

export const GENERIC_CONTROLLERS = [
  { id: 'controller:generic-pwm-30', type: 'pwm', brand: 'Generic', model: '30 A PWM 12/24 V', maxChargeA: 30, maxPvV: 50, battVs: [12, 24], generic: true },
  { id: 'controller:generic-mppt-40', type: 'mppt', brand: 'Generic', model: '40 A MPPT 100 V', maxChargeA: 40, maxPvV: 100, battVs: [12, 24], eff: 0.97, generic: true },
  { id: 'controller:generic-mppt-60', type: 'mppt', brand: 'Generic', model: '60 A MPPT 150 V', maxChargeA: 60, maxPvV: 150, battVs: [12, 24, 48], eff: 0.97, generic: true },
  { id: 'controller:generic-mppt-100', type: 'mppt', brand: 'Generic', model: '100 A MPPT 250 V', maxChargeA: 100, maxPvV: 250, battVs: [12, 24, 48], eff: 0.97, generic: true },
];

export const GENERIC_BATTERIES = [
  { id: 'battery:generic-lfp-12-100', type: 'lifepo4', brand: 'Generic', model: '12.8 V 100 Ah LiFePO4', voltage: 12.8, ah: 100, kwh: 1.28, dod: 0.9, maxChargeA: 50, maxDischargeA: 100, cycles: 4000, rte: 0.95, generic: true },
  { id: 'battery:generic-lfp-24-100', type: 'lifepo4', brand: 'Generic', model: '25.6 V 100 Ah LiFePO4', voltage: 25.6, ah: 100, kwh: 2.56, dod: 0.9, maxChargeA: 50, maxDischargeA: 100, cycles: 6000, rte: 0.95, generic: true },
  { id: 'battery:generic-lfp-48-100', type: 'lifepo4', brand: 'Generic', model: '51.2 V 100 Ah LiFePO4', voltage: 51.2, ah: 100, kwh: 5.12, dod: 0.9, maxChargeA: 50, maxDischargeA: 100, cycles: 6000, rte: 0.95, generic: true },
  { id: 'battery:generic-lfp-48-280', type: 'lifepo4', brand: 'Generic', model: '51.2 V 280 Ah LiFePO4', voltage: 51.2, ah: 280, kwh: 14.34, dod: 0.9, maxChargeA: 140, maxDischargeA: 200, cycles: 6000, rte: 0.95, generic: true },
  { id: 'battery:generic-gel-12-200', type: 'lead_acid', brand: 'Generic', model: '12 V 200 Ah gel', voltage: 12, ah: 200, kwh: 2.4, dod: 0.5, maxChargeA: 40, maxDischargeA: 100, cycles: 1200, rte: 0.82, generic: true },
];

// Typical values; replaced by the researched list when the catalog is built.
export const GENERIC_APPLIANCES = [
  { id: 'app:led-bulb', name: 'LED bulb 9 W', category: 'Lighting', watts: 9, surgeMult: 1, duty: 1, hours: 6, start: 18 },
  { id: 'app:stand-fan', name: 'Stand fan 16"', category: 'Cooling', watts: 60, surgeMult: 1.5, duty: 1, hours: 10, start: 20 },
  { id: 'app:ceiling-fan', name: 'Ceiling fan', category: 'Cooling', watts: 70, surgeMult: 1.5, duty: 1, hours: 10, start: 20 },
  { id: 'app:ac-1hp-inv', name: 'Aircon 1.0 HP split inverter', category: 'Cooling', watts: 800, surgeMult: 1.2, duty: 0.65, hours: 8, start: 21 },
  { id: 'app:ac-1hp-win', name: 'Aircon 1.0 HP window (non-inverter)', category: 'Cooling', watts: 950, surgeMult: 3.5, duty: 0.75, hours: 8, start: 21 },
  { id: 'app:ac-15hp-inv', name: 'Aircon 1.5 HP split inverter', category: 'Cooling', watts: 1200, surgeMult: 1.2, duty: 0.65, hours: 8, start: 21 },
  { id: 'app:ref-inv', name: 'Refrigerator 8 cu ft inverter', category: 'Kitchen', watts: 90, surgeMult: 2, duty: 0.45, hours: 24, start: 0 },
  { id: 'app:ref-conv', name: 'Refrigerator 8 cu ft conventional', category: 'Kitchen', watts: 150, surgeMult: 5, duty: 0.5, hours: 24, start: 0 },
  { id: 'app:chest-freezer', name: 'Chest freezer 7 cu ft', category: 'Kitchen', watts: 160, surgeMult: 5, duty: 0.5, hours: 24, start: 0 },
  { id: 'app:rice-cooker', name: 'Rice cooker 1.8 L', category: 'Kitchen', watts: 700, surgeMult: 1, duty: 1, hours: 1, start: 11 },
  { id: 'app:microwave', name: 'Microwave oven', category: 'Kitchen', watts: 1200, surgeMult: 1.5, duty: 1, hours: 0.25, start: 12 },
  { id: 'app:induction', name: 'Induction cooker', category: 'Kitchen', watts: 1800, surgeMult: 1, duty: 0.7, hours: 1, start: 18 },
  { id: 'app:kettle', name: 'Electric kettle', category: 'Kitchen', watts: 1500, surgeMult: 1, duty: 1, hours: 0.2, start: 6 },
  { id: 'app:tv-43', name: 'LED TV 43"', category: 'Entertainment', watts: 80, surgeMult: 1, duty: 1, hours: 5, start: 18 },
  { id: 'app:laptop', name: 'Laptop', category: 'Electronics', watts: 65, surgeMult: 1, duty: 1, hours: 8, start: 9 },
  { id: 'app:desktop', name: 'Desktop PC with monitor', category: 'Electronics', watts: 250, surgeMult: 1.2, duty: 1, hours: 8, start: 9 },
  { id: 'app:router', name: 'Wi-Fi router', category: 'Electronics', watts: 12, surgeMult: 1, duty: 1, hours: 24, start: 0 },
  { id: 'app:phone', name: 'Phone charger', category: 'Electronics', watts: 15, surgeMult: 1, duty: 1, hours: 3, start: 22 },
  { id: 'app:washer', name: 'Washing machine (top load)', category: 'Laundry', watts: 400, surgeMult: 3, duty: 1, hours: 1, start: 9 },
  { id: 'app:iron', name: 'Flat iron', category: 'Laundry', watts: 1000, surgeMult: 1, duty: 0.6, hours: 0.5, start: 10 },
  { id: 'app:pump-05', name: 'Water pump 0.5 HP', category: 'Utility', watts: 400, surgeMult: 4, duty: 1, hours: 1, start: 7 },
  { id: 'app:pump-1', name: 'Water pump 1 HP', category: 'Utility', watts: 800, surgeMult: 4, duty: 1, hours: 1, start: 7 },
  { id: 'app:shower-heater', name: 'Shower water heater', category: 'Utility', watts: 3500, surgeMult: 1, duty: 1, hours: 0.3, start: 6 },
];

// Approximate peak sun hours (kWh/m2/day); replaced by researched values.
export const GENERIC_LOCATIONS = [
  { id: 'loc:manila', name: 'Metro Manila', pshAnnual: 4.9, pshMonthly: [4.6, 5.3, 6.0, 6.3, 5.5, 4.7, 4.3, 4.1, 4.3, 4.4, 4.3, 4.2], approx: true },
  { id: 'loc:cebu', name: 'Cebu', pshAnnual: 5.0, pshMonthly: [4.5, 5.1, 5.7, 6.1, 5.6, 4.9, 4.8, 4.9, 4.8, 4.7, 4.5, 4.3], approx: true },
  { id: 'loc:davao', name: 'Davao', pshAnnual: 4.8, pshMonthly: [4.4, 4.8, 5.2, 5.4, 4.9, 4.5, 4.6, 4.8, 4.9, 4.9, 4.7, 4.4], approx: true },
];

export const DEFAULT_SETTINGS = {
  rate: 12.5, // PHP per kWh bought from the utility
  exportRate: 6.5, // PHP per kWh credited for export under net metering
  netMetering: true,
  tempLoss: 0.1, // hot-climate module temperature loss
  soilingLoss: 0.03,
  wiringLoss: 0.02,
  otherLoss: 0.02, // mismatch, shading allowance, light-induced degradation
  coldVocFactor: 1.05, // string Voc margin for the coolest morning
  hotVmpFactor: 0.87, // string Vmp at hot cell temperature
  installPerKw: 0, // optional extra PHP per kWp for mounting, wiring, labour
  co2PerKwh: 0.7,
};

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const SYSTEM_TYPES = [
  { id: 'grid_tied', label: 'Grid-tied', blurb: 'Panels cut your bill. No batteries, no power in a brownout.' },
  { id: 'hybrid', label: 'Hybrid', blurb: 'Grid plus batteries. Keeps loads on during brownouts.' },
  { id: 'off_grid', label: 'Off-grid', blurb: 'No utility connection. Panels and batteries carry everything.' },
];

export const INVERTER_TYPES_FOR = {
  grid_tied: ['grid_tied', 'micro', 'hybrid'],
  hybrid: ['hybrid'],
  off_grid: ['off_grid', 'hybrid'],
};
