import { formatTimeMinutes } from '../core/automationEngine.js';
import { getSkyPhase } from '../core/thermalSimulator.js';
import { hydrateIcons, ICONS } from './icons.js';
import { renderTempSparkline } from './sparklineChart.js';

/**
 * Web HUD Controller: binds DOM elements cleanly to the reactive StateStore,
 * handles tabs, sliders, inline validation, keyboard shortcuts, and toast notifications.
 */
export function createHudController({
  store,
  onCameraPreset,
  onEnterWebXR,
  onToggleCardboard,
}) {
  hydrateIcons(document);

  const $ = (id) => document.getElementById(id);

  const els = {
    simPulseDot: $('sim-pulse-dot'),
    skyPhaseLabel: $('sky-phase-label'),
    hudTemp: $('hud-temp'),
    hudHumidity: $('hud-humidity'),
    hudTime: $('hud-time'),
    btnModePill: $('btn-mode-pill'),
    modePillText: $('mode-pill-text'),

    btnWebxr: $('btn-webxr'),
    webxrLabel: $('webxr-label'),
    btnCardboard: $('btn-cardboard'),
    btnToggleDrawer: $('btn-toggle-drawer'),
    drawer: $('control-drawer'),

    // Devices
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
    toggleSpatialHud: $('toggle-spatial-hud'),

    // Sensors
    btnSimPlay: $('btn-sim-play'),
    simPlayIcon: $('sim-play-icon'),
    simPlayLabel: $('sim-play-label'),
    simSpeedGroup: $('sim-speed-group'),
    sparklineCanvas: $('temp-sparkline'),
    sparklineNow: $('sparkline-now'),
    valAmbientTemp: $('val-ambient-temp'),
    valThermalDelta: $('val-thermal-delta'),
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

    toastContainer: $('toast-container'),
  };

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
  // Camera Presets & Drawer Collapse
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

  // VR Action Buttons
  els.btnWebxr?.addEventListener('click', () => onEnterWebXR?.());
  els.btnCardboard?.addEventListener('click', () => onToggleCardboard?.());

  // ------------------------------------------------------------------
  // Mode & Device Event Listeners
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

  els.toggleSpatialHud?.addEventListener('change', (e) => {
    store.setShowSpatialHud(e.target.checked);
  });

  // ------------------------------------------------------------------
  // Sensor & Simulation Controls
  // ------------------------------------------------------------------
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

  // ------------------------------------------------------------------
  // Automation Rules Form + Validation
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
    showToast('บันทึกเกณฑ์อัตโนมัติเรียบร้อยแล้ว', 'info');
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
  // Keyboard Shortcuts (1–4 Camera, L Lights, C AC, F Fans, H Toggle HUD)
  // Note: WASD & Q/E are reserved for smooth 3D camera navigation (wasdController.js)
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
    } else if (key === 'h') {
      toggleDrawer();
    }
  });

  // ------------------------------------------------------------------
  // Reactive DOM Render from StateStore
  // ------------------------------------------------------------------
  let lastLogFingerprint = '';

  function render(state) {
    const { sensors, devices, mode, simulation, rules, ui, history, logs } = state;

    // Top Telemetry Strip
    const timeStr = formatTimeMinutes(sensors.timeMinutes);
    const sky = getSkyPhase(sensors.timeMinutes);
    els.skyPhaseLabel.textContent = sky.label;
    els.hudTemp.textContent = `${sensors.temperature.toFixed(1)}°C`;
    els.hudHumidity.textContent = `${Math.round(sensors.humidity)}%`;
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

    // Camera Presets highlight
    cameraBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.camera === ui.activeCamera);
    });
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
    els.toggleSpatialHud.checked = ui.showSpatialHud;

    // Sensors Tab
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

    // Sync active time-of-day preset chip to closest time window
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

    // Decision Log (re-render only when log entries change)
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
