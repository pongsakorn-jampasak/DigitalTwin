/**
 * Centralized Reactive State Store for the Digital Twin Room (v2).
 * Synchronizes Web HUD, 3D Three.js Scene, Thermal Overlay, Spatial Audio,
 * WebXR/Cardboard VR, Energy Monitor, Live IoT Bridge, localStorage, and CSV Export.
 */

import {
  DEFAULT_RULES,
  evaluateAutomation,
  formatTimeMinutes,
  validateRules,
} from './automationEngine.js';
import {
  buildTelemetryCsv,
  computeEnergyMetrics,
  DEFAULT_RATE_PER_KWH,
} from './energyCalculator.js';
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
const MAX_TELEMETRY_RECORDS = 240;
const MAX_LOG_ENTRIES = 35;
const STORAGE_KEY = 'studio-twin-304-prefs-v2';

function loadSavedPrefs() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function persistPrefs(state) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload = {
      rules: state.rules,
      ratePerKwh: state.energy.ratePerKwh,
      vrComfortVignette: state.ui.vrComfortVignette,
      iot: {
        protocol: state.iot.protocol,
        url: state.iot.url,
        topic: state.iot.topic,
      },
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage quota or private browsing — ignore cleanly
  }
}

export function createInitialState({ loadPersisted = true } = {}) {
  const saved = loadPersisted ? loadSavedPrefs() : null;
  const initialTemp = 28.0;
  const initialTime = 840; // 14:00
  const rules =
    saved?.rules && validateRules(saved.rules).valid
      ? { ...DEFAULT_RULES, ...saved.rules }
      : { ...DEFAULT_RULES };

  const ratePerKwh =
    typeof saved?.ratePerKwh === 'number' && saved.ratePerKwh >= 1 && saved.ratePerKwh <= 25
      ? saved.ratePerKwh
      : DEFAULT_RATE_PER_KWH;

  const devices = {
    lights: { on: false, brightness: 100 },
    ac: { on: false, targetTemp: rules.acTargetTemp ?? 24 },
    ceilingFan: { on: false, speed: 0 },
    floorFan: { on: false, speed: 0, oscillate: true },
  };

  const energyInit = computeEnergyMetrics({
    devices,
    indoorTemp: initialTemp,
    simMinutes: 0,
    ratePerKwh,
  });

  return {
    mode: 'auto', // 'auto' | 'manual'
    sensors: {
      temperature: initialTemp,
      humidity: 58,
      timeMinutes: initialTime,
      ambientTemp: getOutdoorAmbientTemp(initialTime),
      thermalRatePerMin: 0,
    },
    environment: {
      curtainsOpen: false,
      balconyDoorOpen: false,
    },
    simulation: {
      running: true,
      speed: 1, // 1 | 5 | 20
      thermalPhysics: true,
    },
    rules,
    devices,
    energy: {
      ...energyInit,
      ratePerKwh,
    },
    iot: {
      source: 'simulation', // 'simulation' | 'live'
      protocol: saved?.iot?.protocol ?? 'mqtt', // 'mqtt' | 'ws'
      url: saved?.iot?.url ?? 'wss://broker.hivemq.com:8884/mqtt',
      topic: saved?.iot?.topic ?? 'studio-twin-304/sensors',
      status: 'disconnected', // 'disconnected' | 'connecting' | 'connected' | 'error'
      lastMessage: null,
      error: null,
    },
    ui: {
      activeCamera: 'overview',
      showSpatialHud: false,
      thermalView: false,
      audioEnabled: false,
      firstPerson: false,
      vrComfortVignette: saved?.vrComfortVignette ?? true,
      vrMode: 'none', // 'none' | 'webxr' | 'cardboard'
    },
    history: Array.from({ length: 16 }, () => initialTemp),
    telemetryRecords: [],
    logs: [
      {
        id: 'init-1',
        time: formatTimeMinutes(initialTime),
        level: 'info',
        message: 'ระบบ Digital Twin v2 พร้อมทำงาน (โหมดอัตโนมัติ)',
      },
    ],
  };
}

export function createStateStore(initialOverride = null) {
  let state = initialOverride ? structuredClone(initialOverride) : createInitialState();
  const listeners = new Set();
  const soundCallbacks = new Set();
  let logSeq = 10;
  let historyAccumulator = 0;

  function emit() {
    for (const listener of listeners) {
      listener(state);
    }
  }

  function triggerSound(kind) {
    for (const cb of soundCallbacks) {
      cb(kind);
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

  function refreshEnergy(simMinutes = 0) {
    const next = computeEnergyMetrics({
      devices: state.devices,
      indoorTemp: state.sensors.temperature,
      simMinutes,
      ratePerKwh: state.energy.ratePerKwh,
      kwhTotal: state.energy.kwhTotal,
      baselineKwhTotal: state.energy.baselineKwhTotal,
    });
    state.energy = {
      ...next,
      ratePerKwh: state.energy.ratePerKwh,
    };
  }

  function recordTelemetrySnapshot() {
    const snap = {
      timestamp: new Date().toISOString(),
      simTime: formatTimeMinutes(state.sensors.timeMinutes),
      temperature: state.sensors.temperature.toFixed(1),
      humidity: Math.round(state.sensors.humidity),
      ambientTemp: state.sensors.ambientTemp.toFixed(1),
      watts: state.energy.watts,
      kwhTotal: state.energy.kwhTotal.toFixed(4),
      mode: state.mode,
      lights: state.devices.lights.on,
      ac: state.devices.ac.on,
      ceilingFanSpeed: state.devices.ceilingFan.on ? state.devices.ceilingFan.speed : 0,
      floorFanSpeed: state.devices.floorFan.on ? state.devices.floorFan.speed : 0,
      curtainsOpen: state.environment.curtainsOpen,
      balconyDoorOpen: state.environment.balconyDoorOpen,
    };
    state.telemetryRecords = [...state.telemetryRecords.slice(-(MAX_TELEMETRY_RECORDS - 1)), snap];
  }

  function runAutomation({ silent = false } = {}) {
    const result = evaluateAutomation(state);
    state.devices = result.devices;
    if (!silent && result.decisions.length > 0) {
      appendLogs(result.decisions);
    }
    refreshEnergy(0);
  }

  // Initial automation sync + first telemetry snapshot
  runAutomation();
  recordTelemetrySnapshot();

  return {
    getState() {
      return state;
    },

    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },

    onSoundEvent(cb) {
      soundCallbacks.add(cb);
      return () => soundCallbacks.delete(cb);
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
      recordTelemetrySnapshot();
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
     * Advance simulation & energy meter by real deltaSeconds.
     */
    tick(deltaSeconds) {
      if (!state.simulation.running) return;
      // When receiving Live IoT data, still track clock & energy without overwriting live sensor temps
      const usePhysics = state.simulation.thermalPhysics && state.iot.source !== 'live';
      const result = stepThermalSimulation({
        temperature: state.sensors.temperature,
        humidity: state.sensors.humidity,
        timeMinutes: state.sensors.timeMinutes,
        devices: state.devices,
        environment: state.environment,
        speedMultiplier: state.simulation.speed,
        thermalPhysics: usePhysics,
        deltaSeconds,
      });

      state.sensors.temperature = result.temperature;
      state.sensors.humidity = result.humidity;
      state.sensors.timeMinutes = result.timeMinutes;
      state.sensors.ambientTemp = result.ambientTemp;
      state.sensors.thermalRatePerMin = result.thermalRatePerMin;

      refreshEnergy(result.simMinutes);

      historyAccumulator += deltaSeconds;
      if (historyAccumulator >= 0.8) {
        historyAccumulator = 0;
        state.history = [
          ...state.history.slice(-(MAX_HISTORY_POINTS - 1)),
          Number(state.sensors.temperature.toFixed(1)),
        ];
        recordTelemetrySnapshot();
      }

      runAutomation();
      emit();
    },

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
      triggerSound('switch');
      appendLogs([
        {
          level: 'light',
          message: state.devices.lights.on ? 'เปิดไฟนีออนเพดาน (Manual)' : 'ปิดไฟนีออนเพดาน (Manual)',
        },
      ]);
      refreshEnergy(0);
      emit();
    },

    setLightBrightness(brightness) {
      const val = clamp(Math.round(Number(brightness)), 20, 100);
      if (Number.isNaN(val)) return;
      state.devices.lights.brightness = val;
      refreshEnergy(0);
      emit();
    },

    toggleAc() {
      this._ensureManualForOverride('แอร์ติดผนัง');
      state.devices.ac.on = !state.devices.ac.on;
      triggerSound(state.devices.ac.on ? 'acOn' : 'acOff');
      appendLogs([
        {
          level: 'cooling',
          message: state.devices.ac.on
            ? `เปิดแอร์ติดผนัง เป้าหมาย ${state.devices.ac.targetTemp}°C (Manual)`
            : 'ปิดแอร์ติดผนัง (Manual)',
        },
      ]);
      refreshEnergy(0);
      emit();
    },

    setAcTargetTemp(target) {
      const val = clamp(Math.round(Number(target)), 18, 28);
      if (Number.isNaN(val)) return;
      state.devices.ac.targetTemp = val;
      state.rules.acTargetTemp = val;
      triggerSound('beep');
      refreshEnergy(0);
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
      triggerSound('switch');
      appendLogs([
        {
          level: 'airflow',
          message: state.devices.ceilingFan.on
            ? `เปิดพัดลมเพดาน เบอร์ ${state.devices.ceilingFan.speed} (Manual)`
            : 'ปิดพัดลมเพดาน (Manual)',
        },
      ]);
      refreshEnergy(0);
      emit();
    },

    setCeilingFanSpeed(speed) {
      const s = clamp(Math.round(Number(speed)), 0, 3);
      if (Number.isNaN(s)) return;
      this._ensureManualForOverride('พัดลมเพดาน');
      state.devices.ceilingFan.speed = s;
      state.devices.ceilingFan.on = s > 0;
      triggerSound('switch');
      refreshEnergy(0);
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
      triggerSound('switch');
      appendLogs([
        {
          level: 'airflow',
          message: state.devices.floorFan.on
            ? `เปิดพัดลมตั้งพื้น เบอร์ ${state.devices.floorFan.speed} (Manual)`
            : 'ปิดพัดลมตั้งพื้น (Manual)',
        },
      ]);
      refreshEnergy(0);
      emit();
    },

    setFloorFanSpeed(speed) {
      const s = clamp(Math.round(Number(speed)), 0, 3);
      if (Number.isNaN(s)) return;
      this._ensureManualForOverride('พัดลมตั้งพื้น');
      state.devices.floorFan.speed = s;
      state.devices.floorFan.on = s > 0;
      triggerSound('switch');
      refreshEnergy(0);
      emit();
    },

    toggleFloorFanOscillate() {
      state.devices.floorFan.oscillate = !state.devices.floorFan.oscillate;
      triggerSound('switch');
      emit();
    },

    toggleAllFans() {
      this._ensureManualForOverride('พัดลมทั้งหมด');
      const turnOn = !(state.devices.ceilingFan.on || state.devices.floorFan.on);
      state.devices.ceilingFan.on = turnOn;
      state.devices.ceilingFan.speed = turnOn ? 2 : 0;
      state.devices.floorFan.on = turnOn;
      state.devices.floorFan.speed = turnOn ? 2 : 0;
      triggerSound('switch');
      appendLogs([
        {
          level: 'airflow',
          message: turnOn ? 'เปิดพัดลมทั้งหมด (Manual)' : 'ปิดพัดลมทั้งหมด (Manual)',
        },
      ]);
      refreshEnergy(0);
      emit();
    },

    // ------------------------------------------------------------------
    // Room Environment: Interactive Curtains & Sliding Balcony Door
    // ------------------------------------------------------------------
    toggleCurtains() {
      state.environment.curtainsOpen = !state.environment.curtainsOpen;
      triggerSound('curtain');
      appendLogs([
        {
          level: 'info',
          message: state.environment.curtainsOpen
            ? 'เปิดผ้าม่านหน้าต่าง (รับแสงแดดธรรมชาติ + ความร้อนภายนอกเพิ่มขึ้น)'
            : 'ปิดผ้าม่านหน้าต่าง (ช่วยลดความร้อนจากแสงแดด)',
        },
      ]);
      emit();
    },

    toggleBalconyDoor() {
      state.environment.balconyDoorOpen = !state.environment.balconyDoorOpen;
      triggerSound('door');
      appendLogs([
        {
          level: 'airflow',
          message: state.environment.balconyDoorOpen
            ? 'เปิดประตูระเบียง (เพิ่มการระบายอากาศธรรมชาติกับภายนอก)'
            : 'ปิดประตูระเบียง (เก็บความเย็นภายในห้อง)',
        },
      ]);
      emit();
    },

    // ------------------------------------------------------------------
    // 1-Click Scenario Presets
    // ------------------------------------------------------------------
    applyScenario(scenarioId) {
      if (scenarioId === 'summer') {
        state.mode = 'auto';
        state.sensors.timeMinutes = 840; // 14:00
        state.sensors.temperature = 38.0;
        state.sensors.humidity = 46;
        state.sensors.ambientTemp = 38.5;
        state.environment.curtainsOpen = true;
        state.environment.balconyDoorOpen = false;
        appendLogs([{ level: 'cooling', message: 'สถานการณ์: บ่ายเมษา 38°C (AUTO)' }]);
        runAutomation();
      } else if (scenarioId === 'rainy') {
        state.mode = 'auto';
        state.sensors.timeMinutes = 990; // 16:30
        state.sensors.temperature = 23.0;
        state.sensors.humidity = 82;
        state.sensors.ambientTemp = 23.2;
        state.environment.curtainsOpen = true;
        state.environment.balconyDoorOpen = true;
        appendLogs([{ level: 'info', message: 'สถานการณ์: ฝนตกเย็นสบาย 23°C — เปิดประตูรับลมธรรมชาติ' }]);
        runAutomation();
      } else if (scenarioId === 'sleep') {
        state.mode = 'manual';
        state.sensors.timeMinutes = 1380; // 23:00
        state.sensors.ambientTemp = getOutdoorAmbientTemp(1380);
        state.devices.lights.on = false;
        state.devices.ac.on = true;
        state.devices.ac.targetTemp = 25;
        state.devices.ceilingFan = { on: true, speed: 1 };
        state.devices.floorFan = { ...state.devices.floorFan, on: false, speed: 0 };
        state.environment.curtainsOpen = false;
        state.environment.balconyDoorOpen = false;
        appendLogs([{ level: 'cooling', message: 'สถานการณ์: โหมดนอนหลับ (ปิดไฟ • แอร์ 25°C • ปิดม่าน)' }]);
      } else if (scenarioId === 'away') {
        state.mode = 'manual';
        state.devices.lights.on = false;
        state.devices.ac.on = false;
        state.devices.ceilingFan = { on: false, speed: 0 };
        state.devices.floorFan = { ...state.devices.floorFan, on: false, speed: 0 };
        state.environment.curtainsOpen = false;
        state.environment.balconyDoorOpen = false;
        appendLogs([{ level: 'manual', message: 'สถานการณ์: ไม่อยู่ห้อง (Away Mode) — ปิดอุปกรณ์ทุกชิ้นเพื่อประหยัดไฟ' }]);
      } else {
        return;
      }

      state.history = [...state.history.slice(-(MAX_HISTORY_POINTS - 1)), state.sensors.temperature];
      refreshEnergy(0);
      recordTelemetrySnapshot();
      triggerSound('beep');
      emit();
    },

    // ------------------------------------------------------------------
    // Energy Rate, Rules Persistence & CSV Export
    // ------------------------------------------------------------------
    setEnergyRate(rate) {
      const parsed = clamp(Number(rate), 1, 25);
      if (Number.isNaN(parsed)) return;
      state.energy.ratePerKwh = Number(parsed.toFixed(2));
      refreshEnergy(0);
      persistPrefs(state);
      emit();
    },

    resetEnergyMeter() {
      state.energy.kwhTotal = 0;
      state.energy.baselineKwhTotal = 0;
      refreshEnergy(0);
      emit();
    },

    exportTelemetryCsv() {
      if (state.telemetryRecords.length === 0) recordTelemetrySnapshot();
      return buildTelemetryCsv(state.telemetryRecords);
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
      persistPrefs(state);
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

    // ------------------------------------------------------------------
    // Live IoT Bridge State
    // ------------------------------------------------------------------
    setIotConfig({ protocol, url, topic }) {
      if (protocol) state.iot.protocol = protocol;
      if (typeof url === 'string') state.iot.url = url;
      if (typeof topic === 'string') state.iot.topic = topic;
      persistPrefs(state);
      emit();
    },

    setIotStatus(status, error = null) {
      state.iot.status = status;
      state.iot.error = error;
      state.iot.source = status === 'connected' ? 'live' : 'simulation';
      emit();
    },

    applyIotSensorReading({ temperature, humidity }, rawLabel = 'IoT') {
      if (typeof temperature === 'number') {
        state.sensors.temperature = clamp(Number(temperature.toFixed(1)), TEMP_MIN, TEMP_MAX);
        state.history = [...state.history.slice(-(MAX_HISTORY_POINTS - 1)), state.sensors.temperature];
      }
      if (typeof humidity === 'number') {
        state.sensors.humidity = clamp(Math.round(humidity), HUMIDITY_MIN, HUMIDITY_MAX);
      }
      state.iot.lastMessage = `${formatTimeMinutes(state.sensors.timeMinutes)} • ${rawLabel}`;
      runAutomation();
      recordTelemetrySnapshot();
      emit();
    },

    // ------------------------------------------------------------------
    // UI, Thermal View, Audio, First-Person & VR Flags
    // ------------------------------------------------------------------
    setActiveCamera(preset) {
      state.ui.activeCamera = preset;
      emit();
    },

    setShowSpatialHud(visible) {
      state.ui.showSpatialHud = Boolean(visible);
      emit();
    },

    toggleThermalView() {
      state.ui.thermalView = !state.ui.thermalView;
      emit();
    },

    setThermalView(visible) {
      state.ui.thermalView = Boolean(visible);
      emit();
    },

    setAudioEnabled(enabled) {
      state.ui.audioEnabled = Boolean(enabled);
      emit();
    },

    toggleAudio() {
      state.ui.audioEnabled = !state.ui.audioEnabled;
      emit();
    },

    setFirstPerson(active) {
      state.ui.firstPerson = Boolean(active);
      emit();
    },

    setVrComfortVignette(enabled) {
      state.ui.vrComfortVignette = Boolean(enabled);
      persistPrefs(state);
      emit();
    },

    setVrMode(vrMode) {
      state.ui.vrMode = vrMode;
      emit();
    },
  };
}
