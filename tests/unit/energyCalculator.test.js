import { describe, expect, it } from 'vitest';
import {
  BASE_APPLIANCE_WATTS,
  buildTelemetryCsv,
  calculateLiveWatts,
  computeEnergyMetrics,
} from '../../src/core/energyCalculator.js';

describe('energyCalculator', () => {
  it('calculates base load only when all controllable appliances are off', () => {
    const { totalWatts, breakdown } = calculateLiveWatts(
      {
        lights: { on: false, brightness: 100 },
        ac: { on: false, targetTemp: 24 },
        ceilingFan: { on: false, speed: 0 },
        floorFan: { on: false, speed: 0 },
      },
      27
    );

    expect(totalWatts).toBe(BASE_APPLIANCE_WATTS);
    expect(breakdown.ac).toBe(0);
    expect(breakdown.lights).toBe(0);
  });

  it('scales AC wattage with thermal load gap and sums lights + fans accurately', () => {
    const hot = calculateLiveWatts(
      {
        lights: { on: true, brightness: 100 },
        ac: { on: true, targetTemp: 24 },
        ceilingFan: { on: true, speed: 2 },
        floorFan: { on: true, speed: 3 },
      },
      34
    );
    const cool = calculateLiveWatts(
      {
        lights: { on: true, brightness: 50 },
        ac: { on: true, targetTemp: 24 },
        ceilingFan: { on: false, speed: 0 },
        floorFan: { on: false, speed: 0 },
      },
      24
    );

    expect(hot.breakdown.ac).toBeGreaterThan(cool.breakdown.ac);
    expect(hot.breakdown.lights).toBe(36);
    expect(cool.breakdown.lights).toBe(18);
    expect(hot.totalWatts).toBe(
      BASE_APPLIANCE_WATTS + hot.breakdown.lights + hot.breakdown.ac + 45 + 50
    );
  });

  it('accumulates kWh, estimates Baht/day-month, and computes positive Auto savings vs constant AC', () => {
    const metrics = computeEnergyMetrics({
      devices: {
        lights: { on: false, brightness: 100 },
        ac: { on: false, targetTemp: 24 },
        ceilingFan: { on: true, speed: 2 },
        floorFan: { on: false, speed: 0 },
      },
      indoorTemp: 27,
      simMinutes: 60, // 1 simulated hour
      ratePerKwh: 7.0,
      kwhTotal: 0,
      baselineKwhTotal: 0,
    });

    // 110W base + 45W ceiling fan = 155W -> 0.155 kWh in 1h
    expect(metrics.watts).toBe(155);
    expect(metrics.kwhTotal).toBeCloseTo(0.155, 3);
    expect(metrics.estDailyBaht).toBeCloseTo((0.155 * 24) * 7.0, 1);
    expect(metrics.savingsPercent).toBeGreaterThan(75);
  });

  it('generates UTF-8 BOM CSV with header and telemetry rows', () => {
    const csv = buildTelemetryCsv([
      {
        timestamp: '2026-12-24T12:00:00.000Z',
        simTime: '14:00',
        temperature: '28.0',
        humidity: 58,
        ambientTemp: '34.4',
        watts: 190,
        kwhTotal: '0.1200',
        mode: 'auto',
        lights: false,
        ac: false,
        ceilingFanSpeed: 2,
        floorFanSpeed: 2,
        curtainsOpen: false,
        balconyDoorOpen: true,
      },
    ]);

    expect(csv.startsWith('\uFEFFTimestamp,SimTime')).toBe(true);
    expect(csv).toContain('14:00,28.0,58,34.4,190,0.1200,auto,OFF,OFF,2,2,CLOSED,OPEN');
  });
});
