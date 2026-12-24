import { formatTimeMinutes } from '../core/automationEngine.js';
import { ESP32_SAMPLE_CODE, parseSensorPayload } from '../core/iotBridge.js';
import { getSkyPhase } from '../core/thermalSimulator.js';
import { hydrateIcons, ICONS } from './icons.js';
import { renderTempSparkline } from './sparklineChart.js';

/**
 * Web HUD Controller v2: binds DOM elements cleanly to the reactive StateStore,
 * handling 4 tabs (Devices, Sensors & Energy, Automation Rules, Live IoT Bridge),
 * Thermal Legend, First-Person Banner, Spatial Audio Toggle, Scenarios, CSV Export & Shortcuts.
 */
export function createHudController({
  store,
  onCameraPreset,
  onEnterWebXR,
  onToggleCardboard,
  onToggleFirstPerson,
  onToggleAudio,
  onIotConnect,
  onIotDisconnect,
}) {
  hydrateIcons(document);

  const $ = (id) => document.getElementById(id);

  const els = {
    simPulseDot: $('sim-pulse-dot'),
    skyPhaseLabel: $('sky-phase-label'),
    hudTemp: $('hud-temp'),
    hudHumidity: $('hud-humidity'),
    hudWatts: $('hud-watts'),
    hudTime: $('hud-time'),
    btnModePill: $('btn-mode-pill'),
    modePillText: $('mode-pill-text'),

    btnThermalView: $('btn-thermal-view'),
    btnFirstPerson: $('btn-first-person'),
    btnAudioToggle: $('btn-audio-toggle'),
    audioToggleIcon: $('audio-toggle-icon'),
    btnWebxr: $('btn-webxr'),
    webxrLabel: $('webxr-label'),
    btnCardboard: $('btn-cardboard'),
    btnToggleDrawer: $('btn-toggle-drawer'),
    drawer: $('control-drawer'),

    thermalLegend: $('thermal-legend'),
    fpBanner: $('fp-banner'),
    btnExitFp: $('btn-exit-fp'),

    // Devices & Environment
    cardLights: $('card-lights'),
    toggleLights: $('toggle-lights'),
    statusLights: $('status-lights'),
    sliderLightDim: $('slider-light-dim'),
    valLightDim: $('val-light-dim'),

    cardAc: $('card-ac'),
    toggleAc: $('toggle-ac'),
    statusAc: $('status-ac'),
    acTempDown: $('ac-temp-down'),
    acTempUp: $('ac-temp-up'),
    valAcTarget: $('val-ac-target'),

    cardCeilingFan: $('card-ceiling-fan'),
    toggleCeilingFan: $('toggle-ceiling-fan'),
    statusCeilingFan: $('status-ceiling-fan'),
    ceilingFanSpeed: $('ceiling-fan-speed'),

    cardFloorFan: $('card-floor-fan'),
    toggleFloorFan: $('toggle-floor-fan'),
    statusFloorFan: $('status-floor-fan'),
    floorFanSpeed: $('floor-fan-speed'),
    btnFloorOscillate: $('btn-floor-oscillate'),

    toggleCurtains: $('toggle-curtains'),
    statusCurtains: $('status-curtains'),
    toggleBalcony: $('toggle-balcony'),
    statusBalcony: $('status-balcony'),

    toggleSpatialHud: $('toggle-spatial-hud'),
    toggleThermalCheckbox: $('toggle-thermal-checkbox'),
    toggleVrVignette: $('toggle-vr-vignette'),

    // Sensors & Energy
    btnSimPlay: $('btn-sim-play'),
    simPlayIcon: $('sim-play-icon'),
    simPlayLabel: $('sim-play-label'),
    simSpeedGroup: $('sim-speed-group'),
    sparklineCanvas: $('temp-sparkline'),
    sparklineNow: $('sparkline-now'),
    valAmbientTemp: $('val-ambient-temp'),
    valThermalDelta: $('val-thermal-delta'),
    valEnergyWatts: $('val-energy-watts'),
    valEnergyKwh: $('val-energy-kwh'),
    valEnergyDaily: $('val-energy-daily'),
    valEnergyMonthly: $('val-energy-monthly'),
    valEnergySavings: $('val-energy-savings'),
    inputEnergyRate: $('input-energy-rate'),
    btnExportCsv: $('btn-export-csv'),
    btnResetEnergy: $('btn-reset-energy'),

    sliderTemp: $('slider-temp'),
    valTemp: $('val-temp'),
    sliderHumidity: $('slider-humidity'),
    valHumidity: $('val-humidity'),
    sliderTime: $('slider-time'),
    valTime: $('val-time'),
    toggleThermalPhysics: $('toggle-thermal-physics'),

    // Rules
    toggleAutoMode: $('toggle-auto-mode'),
    modeBannerDesc: $('mode-banner-desc'),
    rulesForm: $('rules-form'),
    ruleFanOn: $('rule-fan-on'),
    ruleAcOn: $('rule-ac-on'),
    ruleAllOff: $('rule-all-off'),
    ruleHysteresis: $('rule-hysteresis'),
    ruleAutoNightLight: $('rule-auto-night-light'),
    rulesError: $('rules-error'),
    btnResetRules: $('btn-reset-rules'),
    decisionLog: $('decision-log'),
    btnClearLog: $('btn-clear-log'),

    // Live IoT Tab
    iotStatusPill: $('iot-status-pill'),
    iotLastMsg: $('iot-last-msg'),
    iotForm: $('iot-form'),
    iotProtocolGroup: $('iot-protocol-group'),
    iotUrl: $('iot-url'),
    iotTopicRow: $('iot-topic-row'),
    iotTopic: $('iot-topic'),
    iotError: $('iot-error'),
    btnIotConnect: $('btn-iot-connect'),
    btnIotDisconnect: $('btn-iot-disconnect'),
    iotMockPayload: $('iot-mock-payload'),
    btnIotInject: $('btn-iot-inject'),
    esp32Code: $('esp32-code'),
    btnCopyEsp32: $('btn-copy-esp32'),

    toastContainer: $('toast-container'),
  };

  if (els.esp32Code) {
    els.esp32Code.textContent = ESP32_SAMPLE_CODE;
  }

  // Hydrate initial persisted inputs from store
  const initState = store.getState();
  if (els.ruleFanOn) els.ruleFanOn.value = initState.rules.fanOnTemp;
  if (els.ruleAcOn) els.ruleAcOn.value = initState.rules.acOnTemp;
  if (els.ruleAllOff) els.ruleAllOff.value = initState.rules.allOffTemp;
  if (els.ruleHysteresis) els.ruleHysteresis.value = initState.rules.hysteresis;
  if (els.ruleAutoNightLight) els.ruleAutoNightLight.checked = initState.rules.autoNightLight;
  if (els.inputEnergyRate) els.inputEnergyRate.value = initState.energy.ratePerKwh.toFixed(1);
  if (els.iotUrl) els.iotUrl.value = initState.iot.url;
  if (els.iotTopic) els.iotTopic.value = initState.iot.topic;

  function showToast(message, variant = 'info') {
    if (!els.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast toast--${variant}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    window.setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  function setSwitchState(btn, isOn) {
    if (!btn) return;
    btn.classList.toggle('is-on', Boolean(isOn));
    btn.setAttribute('aria-checked', String(Boolean(isOn)));
  }

  // ------------------------------------------------------------------
  // Tab Switching
  // ------------------------------------------------------------------
  const tabButtons = Array.from(document.querySelectorAll('.drawer-tab'));
  const tabPanels = Array.from(document.querySelectorAll('.tab-panel'));

  function switchTab(tabKey) {
    tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === tabKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    tabPanels.forEach((panel) => {
      const active = panel.id === `panel-${tabKey}`;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // ------------------------------------------------------------------
  // Top Bar Actions: Cameras, Thermal View, First-Person, Audio, VR, Drawer
  // ------------------------------------------------------------------
  const cameraBtns = Array.from(document.querySelectorAll('[data-camera]'));
  cameraBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.camera;
      store.setActiveCamera(preset);
      onCameraPreset?.(preset);
    });
  });

  function toggleDrawer() {
    const collapsed = els.drawer.classList.toggle('is-collapsed');
    els.btnToggleDrawer.setAttribute('aria-expanded', String(!collapsed));
  }
  els.btnToggleDrawer?.addEventListener('click', toggleDrawer);

  els.btnThermalView?.addEventListener('click', () => store.toggleThermalView());
  els.btnFirstPerson?.addEventListener('click', () => onToggleFirstPerson?.());
  els.btnExitFp?.addEventListener('click', () => onToggleFirstPerson?.(false));
  els.btnAudioToggle?.addEventListener('click', () => onToggleAudio?.());
  els.btnWebxr?.addEventListener('click', () => onEnterWebXR?.());
  els.btnCardboard?.addEventListener('click', () => onToggleCardboard?.());

  // ------------------------------------------------------------------
  // Devices & Room Environment Controls
  // ------------------------------------------------------------------
  els.btnModePill?.addEventListener('click', () => store.toggleMode());
  els.toggleAutoMode?.addEventListener('click', () => store.toggleMode());

  els.toggleLights?.addEventListener('click', () => store.toggleLights());
  els.sliderLightDim?.addEventListener('input', (e) => store.setLightBrightness(e.target.value));

  els.toggleAc?.addEventListener('click', () => store.toggleAc());
  els.acTempDown?.addEventListener('click', () => {
    store.setAcTargetTemp(store.getState().devices.ac.targetTemp - 1);
  });
  els.acTempUp?.addEventListener('click', () => {
    store.setAcTargetTemp(store.getState().devices.ac.targetTemp + 1);
  });

  els.toggleCeilingFan?.addEventListener('click', () => store.toggleCeilingFan());
  els.ceilingFanSpeed?.querySelectorAll('[data-speed]').forEach((btn) => {
    btn.addEventListener('click', () => store.setCeilingFanSpeed(btn.dataset.speed));
  });

  els.toggleFloorFan?.addEventListener('click', () => store.toggleFloorFan());
  els.floorFanSpeed?.querySelectorAll('[data-speed]').forEach((btn) => {
    btn.addEventListener('click', () => store.setFloorFanSpeed(btn.dataset.speed));
  });
  els.btnFloorOscillate?.addEventListener('click', () => store.toggleFloorFanOscillate());

  els.toggleCurtains?.addEventListener('click', () => store.toggleCurtains());
  els.toggleBalcony?.addEventListener('click', () => store.toggleBalconyDoor());

  els.toggleSpatialHud?.addEventListener('change', (e) => store.setShowSpatialHud(e.target.checked));
  els.toggleThermalCheckbox?.addEventListener('change', (e) => store.setThermalView(e.target.checked));
  els.toggleVrVignette?.addEventListener('change', (e) => store.setVrComfortVignette(e.target.checked));

  // ------------------------------------------------------------------
  // Scenarios, Sensors, Energy & CSV Export
  // ------------------------------------------------------------------
  document.querySelectorAll('.scenario-chip[data-scenario]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.applyScenario(btn.dataset.scenario);
      showToast(`เปิดสถานการณ์ "${btn.textContent}" แล้ว`, 'info');
    });
  });

  els.btnSimPlay?.addEventListener('click', () => {
    store.setSimulationRunning(!store.getState().simulation.running);
  });

  els.simSpeedGroup?.querySelectorAll('[data-speed]').forEach((btn) => {
    btn.addEventListener('click', () => store.setSimulationSpeed(btn.dataset.speed));
  });

  els.sliderTemp?.addEventListener('input', (e) => store.setTemperature(e.target.value));
  els.sliderHumidity?.addEventListener('input', (e) => store.setHumidity(e.target.value));
  els.sliderTime?.addEventListener('input', (e) => store.setTimeMinutes(e.target.value));
  els.toggleThermalPhysics?.addEventListener('change', (e) => {
    store.setThermalPhysics(e.target.checked);
  });

  document.querySelectorAll('.preset-chip[data-minutes]').forEach((btn) => {
    btn.addEventListener('click', () => store.setTimeMinutes(Number(btn.dataset.minutes)));
  });

  els.inputEnergyRate?.addEventListener('change', (e) => store.setEnergyRate(e.target.value));
  document.querySelectorAll('.rate-chip[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rate = Number(btn.dataset.rate);
      store.setEnergyRate(rate);
      if (els.inputEnergyRate) els.inputEnergyRate.value = rate.toFixed(1);
    });
  });

  els.btnResetEnergy?.addEventListener('click', () => {
    store.resetEnergyMeter();
    showToast('รีเซ็ตมิเตอร์พลังงานสะสมแล้ว', 'info');
  });

  els.btnExportCsv?.addEventListener('click', () => {
    const csv = store.exportTelemetryCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `studio-twin-304-telemetry-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('ดาวน์โหลดไฟล์ข้อมูล CSV เรียบร้อยแล้ว', 'info');
  });

  // ------------------------------------------------------------------
  // Automation Rules Form + Validation + localStorage Persistence
  // ------------------------------------------------------------------
  els.rulesForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const res = store.updateRules({
      fanOnTemp: els.ruleFanOn.value,
      acOnTemp: els.ruleAcOn.value,
      allOffTemp: els.ruleAllOff.value,
      hysteresis: els.ruleHysteresis.value,
      autoNightLight: els.ruleAutoNightLight.checked,
    });
    if (!res.valid) {
      els.rulesError.textContent = res.error;
      els.rulesError.hidden = false;
      return;
    }
    els.rulesError.hidden = true;
    showToast('บันทึกเกณฑ์อัตโนมัติลงเครื่องเรียบร้อยแล้ว', 'info');
  });

  els.btnResetRules?.addEventListener('click', () => {
    store.resetRules();
    const r = store.getState().rules;
    els.ruleFanOn.value = r.fanOnTemp;
    els.ruleAcOn.value = r.acOnTemp;
    els.ruleAllOff.value = r.allOffTemp;
    els.ruleHysteresis.value = r.hysteresis;
    els.ruleAutoNightLight.checked = r.autoNightLight;
    els.rulesError.hidden = true;
    showToast('รีเซ็ตเกณฑ์กลับเป็นค่าเริ่มต้นแล้ว', 'info');
  });

  els.btnClearLog?.addEventListener('click', () => store.clearLogs());

  // ------------------------------------------------------------------
  // Tab 4: Live IoT Bridge & Mock JSON Injector
  // ------------------------------------------------------------------
  els.iotProtocolGroup?.querySelectorAll('[data-protocol]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setIotConfig({ protocol: btn.dataset.protocol });
    });
  });

  els.iotForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = els.iotUrl.value.trim();
    const topic = els.iotTopic.value.trim();
    const protocol = store.getState().iot.protocol;
    store.setIotConfig({ url, topic, protocol });
    onIotConnect?.({ protocol, url, topic });
  });

  els.btnIotDisconnect?.addEventListener('click', () => {
    onIotDisconnect?.();
  });

  els.btnIotInject?.addEventListener('click', () => {
    const raw = els.iotMockPayload.value.trim();
    const parsed = parseSensorPayload(raw);
    if (!parsed.valid) {
      els.iotError.textContent = parsed.error;
      els.iotError.hidden = false;
      return;
    }
    els.iotError.hidden = true;
    store.applyIotSensorReading(parsed, 'Mock JSON');
    showToast(`รับค่าเซ็นเซอร์ JSON แล้ว (${parsed.temperature ?? '-'}°C)`, 'info');
  });

  els.btnCopyEsp32?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(ESP32_SAMPLE_CODE);
      showToast('คัดลอกตัวอย่างโค้ด ESP32 เรียบร้อยแล้ว', 'info');
    } catch {
      showToast('กรุณาลากคลุมโค้ดด้านล่างเพื่อคัดลอก', 'warn');
    }
  });

  // ------------------------------------------------------------------
  // Keyboard Shortcuts (1–4 Camera, L Lights, C AC, F Fans, T Thermal, V FP, M Audio, H HUD)
  // ------------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === '1') {
      store.setActiveCamera('overview');
      onCameraPreset?.('overview');
    } else if (key === '2') {
      store.setActiveCamera('desk');
      onCameraPreset?.('desk');
    } else if (key === '3') {
      store.setActiveCamera('bed');
      onCameraPreset?.('bed');
    } else if (key === '4') {
      store.setActiveCamera('door');
      onCameraPreset?.('door');
    } else if (key === 'l') {
      store.toggleLights();
    } else if (key === 'c') {
      store.toggleAc();
    } else if (key === 'f') {
      store.toggleAllFans();
    } else if (key === 't') {
      store.toggleThermalView();
    } else if (key === 'v') {
      onToggleFirstPerson?.();
    } else if (key === 'm') {
      onToggleAudio?.();
    } else if (key === 'h') {
      toggleDrawer();
    }
  });

  // ------------------------------------------------------------------
  // Reactive DOM Render from StateStore
  // ------------------------------------------------------------------
  let lastLogFingerprint = '';

  function render(state) {
    const { sensors, devices, environment, energy, iot, mode, simulation, rules, ui, history, logs } = state;

    // Top Telemetry Strip
    const timeStr = formatTimeMinutes(sensors.timeMinutes);
    const sky = getSkyPhase(sensors.timeMinutes);
    els.skyPhaseLabel.textContent = sky.label;
    els.hudTemp.textContent = `${sensors.temperature.toFixed(1)}°C`;
    els.hudHumidity.textContent = `${Math.round(sensors.humidity)}%`;
    if (els.hudWatts) els.hudWatts.textContent = `${energy.watts}W`;
    els.hudTime.textContent = timeStr;
    els.simPulseDot.classList.toggle('is-paused', !simulation.running);

    // Mode Badge & Switch
    const isAuto = mode === 'auto';
    els.btnModePill.classList.toggle('mode-badge--auto', isAuto);
    els.btnModePill.classList.toggle('mode-badge--manual', !isAuto);
    els.btnModePill.setAttribute('aria-pressed', String(isAuto));
    els.modePillText.textContent = isAuto ? 'AUTO' : 'MANUAL';
    setSwitchState(els.toggleAutoMode, isAuto);
    els.modeBannerDesc.textContent = isAuto
      ? 'ระบบกำลังปรับแอร์ พัดลม และไฟตามค่าเซ็นเซอร์อัตโนมัติ'
      : 'โหมดควบคุมเอง — เซ็นเซอร์ยังคงอ่านค่าแต่จะไม่สั่งเปิด-ปิดอุปกรณ์ทับ';

    // Top Bar Active States
    cameraBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.camera === ui.activeCamera && !ui.firstPerson);
    });
    els.btnThermalView?.classList.toggle('is-active', ui.thermalView);
    els.btnThermalView?.setAttribute('aria-pressed', String(ui.thermalView));
    if (els.thermalLegend) els.thermalLegend.hidden = !ui.thermalView || ui.vrMode === 'cardboard';

    els.btnFirstPerson?.classList.toggle('is-active', ui.firstPerson);
    els.btnFirstPerson?.setAttribute('aria-pressed', String(ui.firstPerson));
    if (els.fpBanner) els.fpBanner.hidden = !ui.firstPerson;

    els.btnAudioToggle?.classList.toggle('is-active', ui.audioEnabled);
    els.btnAudioToggle?.setAttribute('aria-pressed', String(ui.audioEnabled));
    if (els.audioToggleIcon) {
      els.audioToggleIcon.innerHTML = ui.audioEnabled ? ICONS.volumeOn : ICONS.volumeOff;
    }

    els.btnCardboard?.classList.toggle('is-active', ui.vrMode === 'cardboard');
    els.btnWebxr?.classList.toggle('is-active', ui.vrMode === 'webxr');

    // Device Cards
    els.cardLights.classList.toggle('is-on', devices.lights.on);
    setSwitchState(els.toggleLights, devices.lights.on);
    els.statusLights.textContent = devices.lights.on
      ? `เปิดอยู่ • ความสว่าง ${devices.lights.brightness}%`
      : 'ปิดอยู่ • 2 หลอด LED';
    els.sliderLightDim.value = devices.lights.brightness;
    els.valLightDim.textContent = `${devices.lights.brightness}%`;

    els.cardAc.classList.toggle('is-on', devices.ac.on);
    setSwitchState(els.toggleAc, devices.ac.on);
    els.statusAc.textContent = devices.ac.on
      ? `กำลังทำความเย็น • เป้าหมาย ${devices.ac.targetTemp}°C`
      : `ปิดอยู่ • เป้าหมาย ${devices.ac.targetTemp}°C`;
    els.valAcTarget.textContent = `${devices.ac.targetTemp}°C`;

    els.cardCeilingFan.classList.toggle('is-on', devices.ceilingFan.on);
    setSwitchState(els.toggleCeilingFan, devices.ceilingFan.on);
    els.statusCeilingFan.textContent = devices.ceilingFan.on
      ? `เปิดอยู่ • ระดับความแรงเบอร์ ${devices.ceilingFan.speed}`
      : 'ปิดอยู่ • 3 ใบพัด';
    els.ceilingFanSpeed.querySelectorAll('[data-speed]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.speed) === devices.ceilingFan.speed);
    });

    els.cardFloorFan.classList.toggle('is-on', devices.floorFan.on);
    setSwitchState(els.toggleFloorFan, devices.floorFan.on);
    els.statusFloorFan.textContent = devices.floorFan.on
      ? `เปิดอยู่ • เบอร์ ${devices.floorFan.speed} (${devices.floorFan.oscillate ? 'ส่าย' : 'นิ่ง'})`
      : `ปิดอยู่ • ${devices.floorFan.oscillate ? 'ส่ายเปิด' : 'ส่ายปิด'}`;
    els.floorFanSpeed.querySelectorAll('[data-speed]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.speed) === devices.floorFan.speed);
    });
    els.btnFloorOscillate.classList.toggle('is-active', devices.floorFan.oscillate);
    els.btnFloorOscillate.setAttribute('aria-pressed', String(devices.floorFan.oscillate));

    // Room Environment Cards
    els.toggleCurtains?.classList.toggle('is-on', environment.curtainsOpen);
    els.toggleCurtains?.setAttribute('aria-pressed', String(environment.curtainsOpen));
    if (els.statusCurtains) {
      els.statusCurtains.textContent = environment.curtainsOpen ? 'เปิดม่าน (รับแสงแดด)' : 'ปิดม่าน (กันแดด)';
    }

    els.toggleBalcony?.classList.toggle('is-on', environment.balconyDoorOpen);
    els.toggleBalcony?.setAttribute('aria-pressed', String(environment.balconyDoorOpen));
    if (els.statusBalcony) {
      els.statusBalcony.textContent = environment.balconyDoorOpen ? 'เปิดรับลมธรรมชาติ' : 'ปิดอยู่';
    }

    els.toggleSpatialHud.checked = ui.showSpatialHud;
    if (els.toggleThermalCheckbox) els.toggleThermalCheckbox.checked = ui.thermalView;
    if (els.toggleVrVignette) els.toggleVrVignette.checked = ui.vrComfortVignette;

    // Sensors & Energy Tab
    els.btnSimPlay.classList.toggle('is-active', simulation.running);
    els.btnSimPlay.setAttribute('aria-pressed', String(simulation.running));
    els.simPlayLabel.textContent = simulation.running ? 'จำลองทำงานอยู่' : 'หยุดจำลองชั่วคราว';
    els.simPlayIcon.innerHTML = simulation.running ? ICONS.pause : ICONS.play;
    els.simSpeedGroup.querySelectorAll('[data-speed]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.speed) === simulation.speed);
    });

    els.sparklineNow.textContent = `${sensors.temperature.toFixed(1)}°C`;
    els.valAmbientTemp.textContent = `${sensors.ambientTemp.toFixed(1)}°C`;
    els.valThermalDelta.textContent =
      sensors.thermalRatePerMin < -0.015
        ? 'กำลังเย็นลง'
        : sensors.thermalRatePerMin > 0.015
          ? 'กำลังอุ่นขึ้น'
          : 'คงที่';
    renderTempSparkline(els.sparklineCanvas, history, rules);

    if (els.valEnergyWatts) els.valEnergyWatts.textContent = `${energy.watts} W`;
    if (els.valEnergyKwh) els.valEnergyKwh.textContent = `${energy.kwhTotal.toFixed(2)} kWh`;
    if (els.valEnergyDaily) els.valEnergyDaily.textContent = `฿${energy.estDailyBaht.toFixed(1)}`;
    if (els.valEnergyMonthly) els.valEnergyMonthly.textContent = `฿${energy.estMonthlyBaht.toLocaleString()}`;
    if (els.valEnergySavings) {
      els.valEnergySavings.textContent =
        energy.savingsPercent >= 0
          ? `ประหยัด ${energy.savingsPercent}%`
          : `ใช้ไฟสูง +${Math.abs(energy.savingsPercent)}%`;
      els.valEnergySavings.classList.toggle('is-negative', energy.savingsPercent < 0);
    }
    document.querySelectorAll('.rate-chip[data-rate]').forEach((btn) => {
      btn.classList.toggle('is-active', Math.abs(Number(btn.dataset.rate) - energy.ratePerKwh) < 0.05);
    });

    if (document.activeElement !== els.sliderTemp) {
      els.sliderTemp.value = sensors.temperature.toFixed(1);
    }
    els.valTemp.textContent = `${sensors.temperature.toFixed(1)}°C`;

    if (document.activeElement !== els.sliderHumidity) {
      els.sliderHumidity.value = Math.round(sensors.humidity);
    }
    els.valHumidity.textContent = `${Math.round(sensors.humidity)}%`;

    if (document.activeElement !== els.sliderTime) {
      els.sliderTime.value = Math.floor(sensors.timeMinutes);
    }
    els.valTime.textContent = timeStr;
    els.toggleThermalPhysics.checked = simulation.thermalPhysics;

    const presetChips = document.querySelectorAll('.preset-chip[data-minutes]');
    let bestChip = null;
    let bestDiff = Infinity;
    presetChips.forEach((chip) => {
      const target = Number(chip.dataset.minutes);
      const rawDiff = Math.abs(sensors.timeMinutes - target);
      const circularDiff = Math.min(rawDiff, 1440 - rawDiff);
      if (circularDiff < bestDiff) {
        bestDiff = circularDiff;
        bestChip = chip;
      }
    });
    presetChips.forEach((chip) => chip.classList.toggle('is-active', chip === bestChip));

    // IoT Tab Status
    if (els.iotStatusPill) {
      els.iotStatusPill.className = `iot-pill iot-pill--${iot.status} mono`;
      els.iotStatusPill.textContent =
        iot.status === 'connected'
          ? 'LIVE IOT'
          : iot.status === 'connecting'
            ? 'CONNECTING'
            : iot.status === 'error'
              ? 'ERROR'
              : 'SIMULATION';
    }
    if (els.iotLastMsg) {
      els.iotLastMsg.textContent = iot.lastMessage
        ? `ข้อมูลล่าสุด: ${iot.lastMessage}`
        : iot.status === 'connected'
          ? `เชื่อมต่อแล้ว (${iot.protocol.toUpperCase()}) รอรับข้อมูล...`
          : 'กำลังใช้ข้อมูลจำลอง (Simulation)';
    }
    if (els.iotError && iot.error) {
      els.iotError.textContent = iot.error;
      els.iotError.hidden = false;
    } else if (els.iotError && iot.status !== 'error' && !els.iotError.textContent.includes('JSON')) {
      els.iotError.hidden = true;
    }
    if (els.btnIotConnect && els.btnIotDisconnect) {
      const liveOrConnecting = iot.status === 'connected' || iot.status === 'connecting';
      els.btnIotConnect.hidden = liveOrConnecting;
      els.btnIotDisconnect.hidden = !liveOrConnecting;
    }
    els.iotProtocolGroup?.querySelectorAll('[data-protocol]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.protocol === iot.protocol);
    });
    if (els.iotTopicRow) {
      els.iotTopicRow.hidden = iot.protocol !== 'mqtt';
    }

    // Decision Log
    const fp = logs.map((l) => l.id).join(',');
    if (fp !== lastLogFingerprint) {
      lastLogFingerprint = fp;
      els.decisionLog.innerHTML = '';
      if (logs.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'log-item';
        empty.innerHTML = '<span class="log-msg">ยังไม่มีบันทึกการตัดสินใจ</span>';
        els.decisionLog.appendChild(empty);
      } else {
        for (const item of logs) {
          const li = document.createElement('li');
          li.className = `log-item log-item--${item.level}`;
          const timeSpan = document.createElement('span');
          timeSpan.className = 'log-time mono';
          timeSpan.textContent = item.time;
          const msgSpan = document.createElement('span');
          msgSpan.className = 'log-msg';
          msgSpan.textContent = item.message;
          li.append(timeSpan, msgSpan);
          els.decisionLog.appendChild(li);
        }
      }
    }
  }

  function setWebXrStatus(supported) {
    if (!els.btnWebxr) return;
    els.btnWebxr.classList.toggle('is-unsupported', !supported);
    if (!supported && els.webxrLabel) {
      els.webxrLabel.textContent = 'VR (ไม่รองรับ)';
      els.btnWebxr.title = 'อุปกรณ์นี้ไม่รองรับ WebXR — คลิกเพื่อดูคำแนะนำหรือใช้โหมด Cardboard';
    }
  }

  return {
    render,
    showToast,
    setWebXrStatus,
    switchTab,
  };
}
