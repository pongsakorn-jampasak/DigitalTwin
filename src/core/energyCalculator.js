/**
 * Real-time Power & Electricity Cost Estimator for Studio Twin 304.
 * Models inverter AC compressor load, fans, LED tubes, and baseline appliances
 * (mini fridge + laptop) and compares against a constant-AC baseline to quantify Auto savings.
 */

export const BASE_APPLIANCE_WATTS = 110; // Mini fridge avg + laptop + router
export const CONSTANT_AC_BASELINE_WATTS = 960; // Typical non-automated room running AC continuously
export const DEFAULT_RATE_PER_KWH = 7.0; // Typical Thai studio/dorm electricity rate (THB/unit)

/**
 * Compute live power consumption in Watts for the current device state.
 *
 * @param {object} devices
 * @param {number} indoorTemp
 * @returns {{ totalWatts: number, breakdown: { base: number, lights: number, ac: number, ceilingFan: number, floorFan: number } }}
 */
export function calculateLiveWatts(devices, indoorTemp = 28) {
  const lights = devices.lights?.on
    ? Math.round(36 * ((devices.lights.brightness ?? 100) / 100))
    : 0;

  let ac = 0;
  if (devices.ac?.on) {
    const target = devices.ac.targetTemp ?? 24;
    const tempGap = Math.max(0, indoorTemp - target);
    // Inverter AC ramps from 620W maintenance up to 1050W peak cooling
    ac = Math.round(620 + Math.min(430, tempGap * 65));
  }

  const ceilingFanTable = [0, 25, 45, 65];
  const floorFanTable = [0, 20, 35, 50];
  const ceilingFan = devices.ceilingFan?.on
    ? ceilingFanTable[devices.ceilingFan.speed] ?? 45
    : 0;
  const floorFan = devices.floorFan?.on
    ? floorFanTable[devices.floorFan.speed] ?? 35
    : 0;

  const totalWatts = BASE_APPLIANCE_WATTS + lights + ac + ceilingFan + floorFan;
  return {
    totalWatts,
    breakdown: {
      base: BASE_APPLIANCE_WATTS,
      lights,
      ac,
      ceilingFan,
      floorFan,
    },
  };
}

/**
 * Step accumulated energy metrics over simMinutes.
 *
 * @param {object} params
 * @returns {{ watts: number, deltaKwh: number, baselineDeltaKwh: number, estDailyBaht: number, estMonthlyBaht: number, savingsPercent: number }}
 */
export function computeEnergyMetrics({
  devices,
  indoorTemp,
  simMinutes = 0,
  ratePerKwh = DEFAULT_RATE_PER_KWH,
  kwhTotal = 0,
  baselineKwhTotal = 0,
}) {
  const { totalWatts } = calculateLiveWatts(devices, indoorTemp);
  const hours = Math.max(0, simMinutes) / 60;
  const deltaKwh = (totalWatts / 1000) * hours;
  const baselineDeltaKwh = (CONSTANT_AC_BASELINE_WATTS / 1000) * hours;

  const nextKwh = kwhTotal + deltaKwh;
  const nextBaselineKwh = baselineKwhTotal + baselineDeltaKwh;

  // Instantaneous projected daily/monthly cost if running at current average load
  const projectedDailyKwh = (totalWatts / 1000) * 24;
  const estDailyBaht = Number((projectedDailyKwh * ratePerKwh).toFixed(1));
  const estMonthlyBaht = Number((estDailyBaht * 30).toFixed(0));

  // Savings compared to constant AC baseline (uses cumulative once > 0.01 kWh, else live ratio)
  let savingsPercent = 0;
  if (nextBaselineKwh > 0.01) {
    savingsPercent = Math.round(((nextBaselineKwh - nextKwh) / nextBaselineKwh) * 100);
  } else {
    savingsPercent = Math.round(((CONSTANT_AC_BASELINE_WATTS - totalWatts) / CONSTANT_AC_BASELINE_WATTS) * 100);
  }
  savingsPercent = Math.max(-50, Math.min(95, savingsPercent));

  return {
    watts: totalWatts,
    kwhTotal: Number(nextKwh.toFixed(4)),
    baselineKwhTotal: Number(nextBaselineKwh.toFixed(4)),
    estDailyBaht,
    estMonthlyBaht,
    savingsPercent,
  };
}

/**
 * Build a UTF-8 CSV telemetry report ready for download and spreadsheet analysis.
 *
 * @param {Array<object>} records
 * @returns {string}
 */
export function buildTelemetryCsv(records) {
  const header = [
    'Timestamp',
    'SimTime',
    'IndoorTemp_C',
    'Humidity_Pct',
    'OutdoorAmbient_C',
    'Power_W',
    'Energy_kWh',
    'Mode',
    'Lights',
    'AC',
    'CeilingFan_Speed',
    'FloorFan_Speed',
    'Curtains',
    'BalconyDoor',
  ].join(',');

  const rows = records.map((r) =>
    [
      r.timestamp,
      r.simTime,
      r.temperature,
      r.humidity,
      r.ambientTemp,
      r.watts,
      r.kwhTotal,
      r.mode,
      r.lights ? 'ON' : 'OFF',
      r.ac ? 'ON' : 'OFF',
      r.ceilingFanSpeed,
      r.floorFanSpeed,
      r.curtainsOpen ? 'OPEN' : 'CLOSED',
      r.balconyDoorOpen ? 'OPEN' : 'CLOSED',
    ].join(',')
  );

  // Prefix UTF-8 BOM so Thai/Excel opens cleanly without mojibake
  return `\uFEFF${[header, ...rows].join('\n')}\n`;
}
