import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  evaluateAutomation,
  formatTimeMinutes,
  isNightTime,
  validateRules,
} from '../../src/core/automationEngine.js';
import { createInitialState, createStateStore } from '../../src/core/stateStore.js';

describe('automationEngine', () => {
  it('turns on both fans when temperature exceeds fanOnTemp (27°C) in auto mode', () => {
    const state = createInitialState();
    state.sensors.temperature = 28.2;
    const { devices, decisions } = evaluateAutomation(state);

    expect(devices.ceilingFan.on).toBe(true);
    expect(devices.floorFan.on).toBe(true);
    expect(devices.ac.on).toBe(false);
    expect(decisions.length).toBeGreaterThan(0);
  });

  it('turns on AC at targetTemp when temperature exceeds acOnTemp (30°C)', () => {
    const state = createInitialState();
    state.sensors.temperature = 31.5;
    const { devices, decisions } = evaluateAutomation(state);

    expect(devices.ac.on).toBe(true);
    expect(devices.ac.targetTemp).toBe(24);
    expect(devices.ceilingFan.on).toBe(true);
    expect(devices.ceilingFan.speed).toBe(1);
    expect(decisions.some((d) => d.level === 'cooling')).toBe(true);
  });

  it('turns off AC and fans when temperature drops below allOffTemp (24°C)', () => {
    const state = createInitialState();
    state.devices.ac.on = true;
    state.devices.ceilingFan = { on: true, speed: 2 };
    state.devices.floorFan = { on: true, speed: 2, oscillate: true };
    state.sensors.temperature = 23.2;

    const { devices, decisions } = evaluateAutomation(state);
    expect(devices.ac.on).toBe(false);
    expect(devices.ceilingFan.on).toBe(false);
    expect(devices.floorFan.on).toBe(false);
    expect(decisions.length).toBeGreaterThan(0);
  });

  it('respects hysteresis so small oscillations around 27°C do not shut off running fans abruptly', () => {
    const state = createInitialState();
    state.devices.ceilingFan = { on: true, speed: 2 };
    state.devices.floorFan = { on: true, speed: 2, oscillate: true };
    // Inside hysteresis band [26.5 .. 27.0]
    state.sensors.temperature = 26.8;

    const { devices, decisions } = evaluateAutomation(state);
    expect(devices.ceilingFan.on).toBe(true);
    expect(devices.floorFan.on).toBe(true);
    expect(decisions).toHaveLength(0);
  });

  it('does not override devices when in manual mode', () => {
    const state = createInitialState();
    state.mode = 'manual';
    state.sensors.temperature = 36.0;
    state.devices.ac.on = false;

    const { devices, decisions } = evaluateAutomation(state);
    expect(devices.ac.on).toBe(false);
    expect(decisions).toHaveLength(0);
  });

  it('automatically turns lights on during night time and off during daytime', () => {
    expect(isNightTime(22 * 60)).toBe(true);
    expect(isNightTime(5 * 60)).toBe(true);
    expect(isNightTime(14 * 60)).toBe(false);

    const state = createInitialState();
    state.sensors.timeMinutes = 21 * 60; // 21:00
    const nightResult = evaluateAutomation(state);
    expect(nightResult.devices.lights.on).toBe(true);

    state.devices = nightResult.devices;
    state.sensors.timeMinutes = 10 * 60; // 10:00
    const dayResult = evaluateAutomation(state);
    expect(dayResult.devices.lights.on).toBe(false);
  });

  it('rejects invalid threshold orderings and excessive hysteresis', () => {
    expect(validateRules(DEFAULT_RULES).valid).toBe(true);

    const badOff = validateRules({ ...DEFAULT_RULES, allOffTemp: 28, fanOnTemp: 27 });
    expect(badOff.valid).toBe(false);
    expect(badOff.error).toBeTruthy();

    const badAc = validateRules({ ...DEFAULT_RULES, fanOnTemp: 31, acOnTemp: 30 });
    expect(badAc.valid).toBe(false);

    const badNaN = validateRules({ ...DEFAULT_RULES, fanOnTemp: 'abc' });
    expect(badNaN.valid).toBe(false);

    const badGap = validateRules({ ...DEFAULT_RULES, allOffTemp: 26.8, fanOnTemp: 27, hysteresis: 0.5 });
    expect(badGap.valid).toBe(false);
  });

  it('switches from auto to manual automatically when user manually toggles an appliance via store', () => {
    const store = createStateStore();
    expect(store.getState().mode).toBe('auto');

    store.toggleLights();
    expect(store.getState().mode).toBe('manual');
    expect(store.getState().devices.lights.on).toBe(true);
  });

  it('formats minutes to HH:MM cleanly', () => {
    expect(formatTimeMinutes(0)).toBe('00:00');
    expect(formatTimeMinutes(845)).toBe('14:05');
    expect(formatTimeMinutes(1439)).toBe('23:59');
  });
});
