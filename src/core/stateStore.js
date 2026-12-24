/**
 * Centralized Reactive State Store for the Digital Twin Room.
 * Synchronizes Web HUD, 3D Three.js Scene, WebXR Spatial HUD, and Automation Engine.
 */

import {
  DEFAULT_RULES,
  evaluateAutomation,
  formatTimeMinutes,
  validateRules,
} from './automationEngine.js';
import {
  clamp,
  getOutdoorAmbientTemp,
  HUMIDITY_MAX,
  HUMIDITY_MIN,
  stepThermalSimulation,
  TEMP_MAX,
  TEMP_MIN,
} from './thermalSimulator.js';

const MAX_HISTORY_POINTS = 48;
const MAX_LOG_ENTRIES = 30;

export function createInitialState() {
  const initialTemp = 28.0;
  const initialTime = 840; // 14:00
  return {
    mode: 'auto', // 'auto' | 'manual'
    sensors: {
      temperature: initialTemp,
      humidity: 58,
      timeMinutes: initialTime,
      ambientTemp: getOutdoorAmbientTemp(initialTime),
      thermalRatePerMin: 0,
    },
    simulation: {
      running: true,
      speed: 1, // 1 | 5 | 20
      thermalPhysics: true,
    },
    rules: { ...DEFAULT_RULES },
    devices: {
      lights: { on: false, brightness: 100 },
      ac: { on: false, targetTemp: 24 },
      ceilingFan: { on: false, speed: 0 },
      floorFan: { on: false, speed: 0, oscillate: true },
    },
    ui: {
      activeCamera: 'overview',
      showSpatialHud: false,
      vrMode: 'none', // 'none' | 'webxr' | 'cardboard'
    },
    history: Array.from({ length: 16 }, () => initialTemp),
    logs: [
      {
        id: 'init-1',
        time: formatTimeMinutes(initialTime),
        level: 'info',
        message: 'ระบบ Digital Twin พร้อมทำงาน (โหมดอัตโนมัติ)',
      },
    ],
  };
}

export function createStateStore(initialOverride = null) {
  let state = initialOverride ? structuredClone(initialOverride) : createInitialState();
  const listeners = new Set();
  let logSeq = 10;
  let historyAccumulator = 0;

  function emit() {
    for (const listener of listeners) {
      listener(state);
    }
  }

  function appendLogs(entries) {
    if (!entries || entries.length === 0) return;
    const stamped = entries.map((e) => ({
      id: `log-${++logSeq}`,
      time: e.time ?? formatTimeMinutes(state.sensors.timeMinutes),
      level: e.level ?? 'info',
      message: e.message,
    }));
    state.logs = [...stamped.reverse(), ...state.logs].slice(0, MAX_LOG_ENTRIES);
  }

  function runAutomation({ silent = false } = {}) {
    const result = evaluateAutomation(state);
    state.devices = result.devices;
    if (!silent && result.decisions.length > 0) {
      appendLogs(result.decisions);
    }
  }

  // Initial automation sync for 28.0°C at 14:00 (turns fans on right away)
  runAutomation();

  return {
    getState() {
      return state;
    },

    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },

    setMode(mode) {
      const nextMode = mode === 'auto' ? 'auto' : 'manual';
      if (state.mode === nextMode) return;
      state.mode = nextMode;
      appendLogs([
        {
          level: nextMode === 'auto' ? 'info' : 'manual',
          message:
            nextMode === 'auto'
              ? 'สลับเป็นโหมดอัตโนมัติ (AUTO) — ระบบเซ็นเซอร์ควบคุมอุปกรณ์'
              : 'สลับเป็นโหมดควบคุมเอง (MANUAL)',
        },
      ]);
      if (nextMode === 'auto') {
        runAutomation();
      }
      emit();
    },

    toggleMode() {
      this.setMode(state.mode === 'auto' ? 'manual' : 'auto');
    },

    setTemperature(value) {
      const nextTemp = clamp(Number(value), TEMP_MIN, TEMP_MAX);
      if (Number.isNaN(nextTemp)) return;
      state.sensors.temperature = Number(nextTemp.toFixed(1));
      state.history = [...state.history.slice(-(MAX_HISTORY_POINTS - 1)), state.sensors.temperature];
      runAutomation();
      emit();
    },

    setHumidity(value) {
      const nextHumidity = clamp(Number(value), HUMIDITY_MIN, HUMIDITY_MAX);
      if (Number.isNaN(nextHumidity)) return;
      state.sensors.humidity = Math.round(nextHumidity);
      emit();
    },

    setTimeMinutes(minutes) {
      const normalized = ((Number(minutes) % 1440) + 1440) % 1440;
      if (Number.isNaN(normalized)) return;
      state.sensors.timeMinutes = normalized;
      state.sensors.ambientTemp = getOutdoorAmbientTemp(normalized);
      runAutomation();
      emit();
    },

    setSimulationRunning(running) {
      state.simulation.running = Boolean(running);
      emit();
    },

    setSimulationSpeed(speed) {
      const parsed = Number(speed);
      if (![1, 5, 20].includes(parsed)) return;
      state.simulation.speed = parsed;
      emit();
    },

    setThermalPhysics(enabled) {
      state.simulation.thermalPhysics = Boolean(enabled);
      emit();
    },

    /**
     * Advance simulation by real deltaSeconds.
     */
    tick(deltaSeconds) {
      if (!state.simulation.running) return;
      const result = stepThermalSimulation({
        temperature: state.sensors.temperature,
        humidity: state.sensors.humidity,
        timeMinutes: state.sensors.timeMinutes,
        devices: state.devices,
        speedMultiplier: state.simulation.speed,
        thermalPhysics: state.simulation.thermalPhysics,
        deltaSeconds,
      });

      state.sensors.temperature = result.temperature;
      state.sensors.humidity = result.humidity;
      state.sensors.timeMinutes = result.timeMinutes;
      state.sensors.ambientTemp = result.ambientTemp;
      state.sensors.thermalRatePerMin = result.thermalRatePerMin;

      historyAccumulator += deltaSeconds;
      if (historyAccumulator >= 0.8) {
        historyAccumulator = 0;
        state.history = [
          ...state.history.slice(-(MAX_HISTORY_POINTS - 1)),
          Number(state.sensors.temperature.toFixed(1)),
        ];
      }

      runAutomation();
      emit();
    },

    /**
     * Manual device action — automatically switches to manual mode when user overrides an actuator.
     */
    _ensureManualForOverride(label) {
      if (state.mode === 'auto') {
        state.mode = 'manual';
        appendLogs([
          {
            level: 'manual',
            message: `ผู้ใช้สั่งงาน "${label}" ด้วยตนเอง → สลับเป็นโหมด MANUAL`,
          },
        ]);
      }
    },

    toggleLights() {
      this._ensureManualForOverride('ไฟนีออนเพดาน');
      state.devices.lights.on = !state.devices.lights.on;
      appendLogs([
        {
          level: 'light',
          message: state.devices.lights.on ? 'เปิดไฟนีออนเพดาน (Manual)' : 'ปิดไฟนีออนเพดาน (Manual)',
        },
      ]);
      emit();
    },

    setLightBrightness(brightness) {
      const val = clamp(Math.round(Number(brightness)), 20, 100);
      if (Number.isNaN(val)) return;
      state.devices.lights.brightness = val;
      emit();
    },

    toggleAc() {
      this._ensureManualForOverride('แอร์ติดผนัง');
      state.devices.ac.on = !state.devices.ac.on;
      appendLogs([
        {
          level: 'cooling',
          message: state.devices.ac.on
            ? `เปิดแอร์ติดผนัง เป้าหมาย ${state.devices.ac.targetTemp}°C (Manual)`
            : 'ปิดแอร์ติดผนัง (Manual)',
        },
      ]);
      emit();
    },

    setAcTargetTemp(target) {
      const val = clamp(Math.round(Number(target)), 18, 28);
      if (Number.isNaN(val)) return;
      state.devices.ac.targetTemp = val;
      state.rules.acTargetTemp = val;
      emit();
    },

    toggleCeilingFan() {
      this._ensureManualForOverride('พัดลมเพดาน');
      if (state.devices.ceilingFan.on) {
        state.devices.ceilingFan.on = false;
        state.devices.ceilingFan.speed = 0;
      } else {
        state.devices.ceilingFan.on = true;
        state.devices.ceilingFan.speed = 2;
      }
      appendLogs([
        {
          level: 'airflow',
          message: state.devices.ceilingFan.on
            ? `เปิดพัดลมเพดาน เบอร์ ${state.devices.ceilingFan.speed} (Manual)`
            : 'ปิดพัดลมเพดาน (Manual)',
        },
      ]);
      emit();
    },

    setCeilingFanSpeed(speed) {
      const s = clamp(Math.round(Number(speed)), 0, 3);
      if (Number.isNaN(s)) return;
      this._ensureManualForOverride('พัดลมเพดาน');
      state.devices.ceilingFan.speed = s;
      state.devices.ceilingFan.on = s > 0;
      emit();
    },

    toggleFloorFan() {
      this._ensureManualForOverride('พัดลมตั้งพื้น');
      if (state.devices.floorFan.on) {
        state.devices.floorFan.on = false;
        state.devices.floorFan.speed = 0;
      } else {
        state.devices.floorFan.on = true;
        state.devices.floorFan.speed = 2;
      }
      appendLogs([
        {
          level: 'airflow',
          message: state.devices.floorFan.on
            ? `เปิดพัดลมตั้งพื้น เบอร์ ${state.devices.floorFan.speed} (Manual)`
            : 'ปิดพัดลมตั้งพื้น (Manual)',
        },
      ]);
      emit();
    },

    setFloorFanSpeed(speed) {
      const s = clamp(Math.round(Number(speed)), 0, 3);
      if (Number.isNaN(s)) return;
      this._ensureManualForOverride('พัดลมตั้งพื้น');
      state.devices.floorFan.speed = s;
      state.devices.floorFan.on = s > 0;
      emit();
    },

    toggleFloorFanOscillate() {
      state.devices.floorFan.oscillate = !state.devices.floorFan.oscillate;
      emit();
    },

    toggleAllFans() {
      this._ensureManualForOverride('พัดลมทั้งหมด');
      const turnOn = !(state.devices.ceilingFan.on || state.devices.floorFan.on);
      state.devices.ceilingFan.on = turnOn;
      state.devices.ceilingFan.speed = turnOn ? 2 : 0;
      state.devices.floorFan.on = turnOn;
      state.devices.floorFan.speed = turnOn ? 2 : 0;
      appendLogs([
        {
          level: 'airflow',
          message: turnOn ? 'เปิดพัดลมทั้งหมด (Manual)' : 'ปิดพัดลมทั้งหมด (Manual)',
        },
      ]);
      emit();
    },

    updateRules(partialRules) {
      const candidate = { ...state.rules, ...partialRules };
      const check = validateRules(candidate);
      if (!check.valid) {
        return check;
      }
      state.rules = {
        ...candidate,
        fanOnTemp: Number(candidate.fanOnTemp),
        acOnTemp: Number(candidate.acOnTemp),
        allOffTemp: Number(candidate.allOffTemp),
        hysteresis: Number(candidate.hysteresis),
        autoNightLight: Boolean(candidate.autoNightLight),
      };
      appendLogs([
        {
          level: 'info',
          message: `อัปเดตเกณฑ์: พัดลม >${state.rules.fanOnTemp}°C, แอร์ >${state.rules.acOnTemp}°C, ปิด <${state.rules.allOffTemp}°C`,
        },
      ]);
      if (state.mode === 'auto') {
        runAutomation();
      }
      emit();
      return { valid: true, error: null };
    },

    resetRules() {
      return this.updateRules({ ...DEFAULT_RULES });
    },

    clearLogs() {
      state.logs = [];
      emit();
    },

    setActiveCamera(preset) {
      state.ui.activeCamera = preset;
      emit();
    },

    setShowSpatialHud(visible) {
      state.ui.showSpatialHud = Boolean(visible);
      emit();
    },

    setVrMode(vrMode) {
      state.ui.vrMode = vrMode;
      emit();
    },
  };
}
