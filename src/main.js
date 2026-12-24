import './ui/styles.css';
import * as THREE from 'three';
import { createStateStore } from './core/stateStore.js';
import { createDigitalTwinScene } from './scene/createScene.js';
import { createSpatialHud } from './vr/spatialHud.js';
import { createVrManager } from './vr/vrManager.js';
import { createCardboardManager } from './vr/cardboardManager.js';
import { createHudController } from './ui/hudController.js';
import { createWasdController } from './utils/wasdController.js';

/**
 * Application Bootstrap: connects Reactive StateStore, Three.js Scene,
 * Desktop WASD + 3D Pointer Interaction, WebXR VR, Cardboard Gaze VR, and Web HUD.
 */
function initApp() {
  const canvasHost = document.getElementById('canvas-host');
  const tooltipEl = document.getElementById('hover-tooltip');
  const tooltipLabel = document.getElementById('tooltip-label');
  const tooltipDot = document.getElementById('tooltip-dot');
  const tooltipHint = document.getElementById('tooltip-hint');

  const store = createStateStore();
  const twin = createDigitalTwinScene(canvasHost);

  let vrManager;
  let cardboardManager;

  const spatialHud = createSpatialHud(twin.scene, store, {
    onAdjustHeight: (delta) => {
      if (vrManager?.isActive()) vrManager.adjustHeight(delta);
      else if (cardboardManager?.isActive()) cardboardManager.adjustHeight(delta);
    },
  });

  const wasdController = createWasdController({
    camera: twin.camera,
    controls: twin.controls,
    cameraAnimator: twin.cameraAnimator,
    isDisabled: () => Boolean(vrManager?.isActive() || cardboardManager?.isActive()),
  });

  function activateDevice(deviceId) {
    switch (deviceId) {
      case 'lights':
        store.toggleLights();
        break;
      case 'ac':
        store.toggleAc();
        break;
      case 'ceilingFan':
        store.toggleCeilingFan();
        break;
      case 'floorFan':
        store.toggleFloorFan();
        break;
      case 'sensor':
        hud.switchTab('sensors');
        hud.showToast(
          `เซ็นเซอร์ผนัง: ${store.getState().sensors.temperature.toFixed(1)}°C / RH ${Math.round(
            store.getState().sensors.humidity
          )}%`,
          'info'
        );
        break;
      default:
        break;
    }
  }

  const hud = createHudController({
    store,
    onCameraPreset: (preset) => twin.cameraAnimator.flyTo(preset),
    onEnterWebXR: () => {
      if (cardboardManager.isActive()) cardboardManager.exit();
      vrManager.enterVR();
    },
    onToggleCardboard: () => {
      cardboardManager.toggle();
    },
  });

  vrManager = createVrManager({
    renderer: twin.renderer,
    scene: twin.scene,
    camera: twin.camera,
    cameraRig: twin.cameraRig,
    controls: twin.controls,
    spatialHud,
    store,
    onDeviceActivate: activateDevice,
    onDeviceHover: (deviceId) => twin.appliances.setHoveredDevice(deviceId),
    onNotify: (msg, variant) => hud.showToast(msg, variant),
  });

  cardboardManager = createCardboardManager({
    renderer: twin.renderer,
    scene: twin.scene,
    camera: twin.camera,
    cameraRig: twin.cameraRig,
    controls: twin.controls,
    spatialHud,
    store,
    wasdController,
    onDeviceActivate: activateDevice,
    onDeviceHover: (deviceId) => twin.appliances.setHoveredDevice(deviceId),
    onNotify: (msg, variant) => hud.showToast(msg, variant),
  });

  // Check WebXR hardware availability gracefully
  vrManager.checkSupport().then((supported) => {
    hud.setWebXrStatus(supported);
  });

  window.addEventListener('resize', () => {
    cardboardManager.resize(window.innerWidth, window.innerHeight);
  });

  // ------------------------------------------------------------------
  // Desktop 3D Raycasting (Hover Tooltip + Highlight + Direct Click)
  // ------------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  function getDeviceTooltipInfo(deviceId, state) {
    const { devices, sensors } = state;
    if (deviceId === 'lights') {
      return {
        text: `ไฟนีออนเพดาน • ${devices.lights.on ? `เปิด (${devices.lights.brightness}%)` : 'ปิดอยู่'}`,
        color: '#f59e0b',
        hint: 'คลิกเพื่อสลับ',
      };
    }
    if (deviceId === 'ac') {
      return {
        text: `แอร์ติดผนัง • ${devices.ac.on ? `เปิด (${devices.ac.targetTemp}°C)` : 'ปิดอยู่'}`,
        color: '#38bdf8',
        hint: 'คลิกเพื่อสลับ',
      };
    }
    if (deviceId === 'ceilingFan') {
      return {
        text: `พัดลมเพดาน • ${devices.ceilingFan.on ? `เบอร์ ${devices.ceilingFan.speed}` : 'ปิดอยู่'}`,
        color: '#2dd4bf',
        hint: 'คลิกเพื่อสลับ',
      };
    }
    if (deviceId === 'floorFan') {
      return {
        text: `พัดลมตั้งพื้น • ${devices.floorFan.on ? `เบอร์ ${devices.floorFan.speed}` : 'ปิดอยู่'}`,
        color: '#2dd4bf',
        hint: 'คลิกเพื่อสลับ',
      };
    }
    if (deviceId === 'sensor') {
      return {
        text: `เซ็นเซอร์ห้อง • ${sensors.temperature.toFixed(1)}°C / ${Math.round(sensors.humidity)}%`,
        color: '#10b981',
        hint: 'คลิกเพื่อเปิดแผงเซ็นเซอร์',
      };
    }
    return null;
  }

  function updatePointerCoords(event) {
    const rect = twin.renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function raycastDesktop() {
    raycaster.setFromCamera(pointer, twin.camera);
    const hits = raycaster.intersectObjects(twin.scene.children, true);
    for (const hit of hits) {
      const obj = hit.object;
      if (!obj.visible || obj.userData?.ignoreRaycast || obj.isPoints || obj.isLine) continue;
      let hiddenAncestor = false;
      let p = obj.parent;
      while (p) {
        if (!p.visible) {
          hiddenAncestor = true;
          break;
        }
        p = p.parent;
      }
      if (hiddenAncestor) continue;
      return hit;
    }
    return null;
  }

  twin.renderer.domElement.addEventListener('pointermove', (e) => {
    if (cardboardManager.isActive() || vrManager.isActive()) {
      tooltipEl.hidden = true;
      return;
    }
    updatePointerCoords(e);
    const hit = raycastDesktop();

    let foundDevice = null;
    let hoveredSpatialBtn = null;

    if (hit) {
      if (hit.object === spatialHud.screenMesh && spatialHud.group.visible) {
        const btn = spatialHud.hitTestUV(hit.uv);
        if (btn) hoveredSpatialBtn = btn.id;
      } else if (hit.object.userData?.interactiveDevice) {
        foundDevice = hit.object.userData.interactiveDevice;
      }
    }

    spatialHud.setHovered(hoveredSpatialBtn);
    twin.appliances.setHoveredDevice(foundDevice);

    if (foundDevice) {
      const info = getDeviceTooltipInfo(foundDevice, store.getState());
      if (info) {
        tooltipLabel.textContent = info.text;
        tooltipHint.textContent = info.hint;
        tooltipDot.style.background = info.color;
        tooltipEl.style.left = `${e.clientX}px`;
        tooltipEl.style.top = `${e.clientY}px`;
        tooltipEl.hidden = false;
        twin.renderer.domElement.style.cursor = 'pointer';
        return;
      }
    }

    tooltipEl.hidden = true;
    twin.renderer.domElement.style.cursor = hoveredSpatialBtn ? 'pointer' : 'grab';
  });

  twin.renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  twin.renderer.domElement.addEventListener('pointerup', (e) => {
    if (cardboardManager.isActive() || vrManager.isActive()) return;
    const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (moveDist > 6) return; // Ignore orbit drags

    updatePointerCoords(e);
    const hit = raycastDesktop();
    if (!hit) return;

    if (hit.object === spatialHud.screenMesh && spatialHud.group.visible) {
      const btn = spatialHud.hitTestUV(hit.uv);
      if (btn) spatialHud.triggerAction(btn.id);
      return;
    }
    if (hit.object.userData?.interactiveDevice) {
      activateDevice(hit.object.userData.interactiveDevice);
    }
  });

  // Subscribe UI & Spatial HUD to store updates
  store.subscribe((state) => {
    hud.render(state);
    twin.updateTimeOfDayLighting(state.sensors.timeMinutes);
    if (!vrManager.isActive() && !cardboardManager.isActive()) {
      spatialHud.setVisible(state.ui.showSpatialHud);
    }
    if (spatialHud.group.visible) {
      spatialHud.render(state);
    }
  });

  // Expose debug handle for automated E2E inspection without polluting app logic
  window.__DIGITAL_TWIN__ = {
    store,
    camera: twin.camera,
    cameraRig: twin.cameraRig,
  };

  // ------------------------------------------------------------------
  // Main WebXR-Compatible Animation Loop
  // ------------------------------------------------------------------
  let lastTime = performance.now();
  let simAccum = 0;

  twin.renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    // Step thermal simulation at ~4Hz to keep DOM smooth and responsive
    simAccum += dt;
    if (simAccum >= 0.25) {
      store.tick(simAccum);
      simAccum = 0;
    }

    const state = store.getState();
    twin.appliances.update(state, dt);

    if (vrManager.isActive()) {
      vrManager.update(dt);
      twin.renderer.render(twin.scene, twin.camera);
    } else if (cardboardManager.isActive()) {
      cardboardManager.updateAndRender(dt);
    } else {
      wasdController.update(dt);
      twin.cameraAnimator.update(dt);
      twin.controls.update();
      twin.renderer.render(twin.scene, twin.camera);
    }
  });
}

initApp();
