import { describe, expect, it } from 'vitest';
import {
  getOutdoorAmbientTemp,
  getSkyPhase,
  HUMIDITY_MAX,
  HUMIDITY_MIN,
  stepThermalSimulation,
  TEMP_MAX,
  TEMP_MIN,
} from '../../src/core/thermalSimulator.js';

describe('thermalSimulator', () => {
  it('models tropical diurnal outdoor ambient temperature peaking in afternoon', () => {
    const dawnTemp = getOutdoorAmbientTemp(4 * 60);
    const afternoonTemp = getOutdoorAmbientTemp(14 * 60 + 30);
    expect(afternoonTemp).toBeGreaterThan(dawnTemp + 6);
  });

  it('cools room temperature down when AC is running', () => {
    const startTemp = 32.0;
    const res = stepThermalSimulation({
      temperature: startTemp,
      humidity: 65,
      timeMinutes: 840,
      devices: {
        ac: { on: true, targetTemp: 24 },
        ceilingFan: { on: true, speed: 1 },
        floorFan: { on: false, speed: 0 },
        lights: { on: false },
      },
      speedMultiplier: 10,
      thermalPhysics: true,
      deltaSeconds: 1,
    });

    expect(res.temperature).toBeLessThan(startTemp);
    expect(res.humidity).toBeLessThan(65);
    expect(res.thermalRatePerMin).toBeLessThan(0);
  });

  it('warms room toward hot outdoor ambient temperature when cooling is off at midday', () => {
    const startTemp = 23.0;
    const res = stepThermalSimulation({
      temperature: startTemp,
      humidity: 50,
      timeMinutes: 870, // 14:30 peak heat
      devices: {
        ac: { on: false, targetTemp: 24 },
        ceilingFan: { on: false, speed: 0 },
        floorFan: { on: false, speed: 0 },
        lights: { on: true },
      },
      speedMultiplier: 10,
      thermalPhysics: true,
      deltaSeconds: 1,
    });

    expect(res.temperature).toBeGreaterThan(startTemp);
  });

  it('clamps temperature and humidity strictly within physical bounds', () => {
    const high = stepThermalSimulation({
      temperature: 60,
      humidity: 120,
      timeMinutes: 840,
      devices: {},
      thermalPhysics: false,
      deltaSeconds: 1,
    });
    expect(high.temperature).toBe(TEMP_MAX);
    expect(high.humidity).toBe(HUMIDITY_MAX);

    const low = stepThermalSimulation({
      temperature: 5,
      humidity: 2,
      timeMinutes: 120,
      devices: {},
      thermalPhysics: false,
      deltaSeconds: 1,
    });
    expect(low.temperature).toBe(TEMP_MIN);
    expect(low.humidity).toBe(HUMIDITY_MIN);
  });

  it('returns correct Thai sky phase labels across the day', () => {
    expect(getSkyPhase(7 * 60).phase).toBe('morning');
    expect(getSkyPhase(13 * 60).phase).toBe('day');
    expect(getSkyPhase(17 * 60 + 30).phase).toBe('evening');
    expect(getSkyPhase(23 * 60).phase).toBe('night');
  });
});
