import * as THREE from 'three';
import { formatTimeMinutes } from '../core/automationEngine.js';

/**
 * Diegetic 3D Floating Control Tablet ("Spatial HUD" v2) for WebXR & Cardboard VR.
 * Displays live Temperature, Humidity, Power (Watts), Time, Auto/Manual mode,
 * 4 appliance tiles, Thermal View toggle, Curtains, Balcony Door, Temp ±1°C, and Eye Height ±.
 */

const CANVAS_W = 1024;
const CANVAS_H = 640;

const BUTTONS = [
  { id: 'mode', label: 'MODE', x: 760, y: 42, w: 220, h: 78 },
  // Row 1: Main Controllable Appliances
  { id: 'lights', label: 'ไฟเพดาน', x: 44, y: 196, w: 222, h: 162 },
  { id: 'ac', label: 'แอร์ติดผนัง', x: 284, y: 196, w: 222, h: 162 },
  { id: 'ceilingFan', label: 'พัดลมเพดาน', x: 524, y: 196, w: 222, h: 162 },
  { id: 'floorFan', label: 'พัดลมตั้งพื้น', x: 764, y: 196, w: 216, h: 162 },
  // Row 2: Environment + Thermal View + Sim Controls + Height
  { id: 'thermal', label: 'ความร้อน 3D', x: 44, y: 382, w: 175, h: 122 },
  { id: 'curtains', label: 'ผ้าม่าน', x: 232, y: 382, w: 145, h: 122 },
  { id: 'balcony', label: 'ระเบียง', x: 390, y: 382, w: 145, h: 122 },
  { id: 'tempDown', label: '−1°C', x: 548, y: 382, w: 98, h: 122 },
  { id: 'tempUp', label: '+1°C', x: 658, y: 382, w: 98, h: 122 },
  { id: 'heightDown', label: 'ต่ำ −', x: 768, y: 382, w: 100, h: 122 },
  { id: 'heightUp', label: 'สูง +', x: 880, y: 382, w: 100, h: 122 },
];

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createSpatialHud(scene, store, { onAdjustHeight } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const group = new THREE.Group();
  group.name = 'SpatialHudTablet';
  group.position.set(0.02, 1.46, -0.35);
  group.rotation.x = -0.05;
  group.visible = false;

  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.58, 0.016),
    new THREE.MeshStandardMaterial({
      color: 0x0e121a,
      roughness: 0.25,
      metalness: 0.4,
    })
  );
  bezel.position.z = -0.01;
  bezel.userData.isSpatialHudBlocker = true;
  group.add(bezel);

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.55),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true })
  );
  screenMesh.userData.isSpatialHud = true;
  group.add(screenMesh);

  scene.add(group);

  let hoveredButtonId = null;
  let flashedButtonId = null;
  let flashTimer = null;
  let lastRenderSignature = '';

  const tmpPos = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  function placeInFrontOf(viewerCamera, distance = 1.15) {
    viewerCamera.getWorldPosition(tmpPos);
    viewerCamera.getWorldDirection(tmpDir);
    tmpDir.y = 0;
    if (tmpDir.lengthSq() < 1e-4) tmpDir.set(0, 0, -1);
    tmpDir.normalize();

    const targetX = Math.max(-1.25, Math.min(1.25, tmpPos.x + tmpDir.x * distance));
    const targetZ = Math.max(-1.45, Math.min(1.45, tmpPos.z + tmpDir.z * distance));
    const targetY = Math.max(1.1, Math.min(1.95, tmpPos.y - 0.14));

    group.position.set(targetX, targetY, targetZ);
    group.lookAt(tmpPos.x, targetY + 0.06, tmpPos.z);
  }

  function hitTestUV(uv) {
    if (!uv) return null;
    const px = uv.x * CANVAS_W;
    const py = (1 - uv.y) * CANVAS_H;
    for (const btn of BUTTONS) {
      if (px >= btn.x && px <= btn.x + btn.w && py >= btn.y && py <= btn.y + btn.h) {
        return btn;
      }
    }
    return null;
  }

  function flashButton(buttonId) {
    flashedButtonId = buttonId;
    if (flashTimer) window.clearTimeout(flashTimer);
    render(store.getState());
    flashTimer = window.setTimeout(() => {
      flashedButtonId = null;
      render(store.getState());
    }, 200);
  }

  function triggerAction(buttonId) {
    const state = store.getState();
    flashButton(buttonId);
    switch (buttonId) {
      case 'mode':
        store.toggleMode();
        break;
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
      case 'thermal':
        store.toggleThermalView();
        break;
      case 'curtains':
        store.toggleCurtains();
        break;
      case 'balcony':
        store.toggleBalconyDoor();
        break;
      case 'tempDown':
        store.setTemperature(state.sensors.temperature - 1);
        break;
      case 'tempUp':
        store.setTemperature(state.sensors.temperature + 1);
        break;
      case 'heightDown':
        onAdjustHeight?.(-0.15);
        break;
      case 'heightUp':
        onAdjustHeight?.(0.15);
        break;
      default:
        break;
    }
  }

  function render(state) {
    const { sensors, devices, environment, energy, ui, mode } = state;
    const sig = JSON.stringify({
      t: sensors.temperature.toFixed(1),
      h: Math.round(sensors.humidity),
      m: Math.floor(sensors.timeMinutes),
      w: energy.watts,
      mode,
      d: devices,
      env: environment,
      tv: ui.thermalView,
      hov: hoveredButtonId,
      fl: flashedButtonId,
    });
    if (sig === lastRenderSignature) return;
    lastRenderSignature = sig;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    drawRoundedRect(ctx, 8, 8, CANVAS_W - 16, CANVAS_H - 16, 30);
    ctx.fillStyle = 'rgba(15, 19, 27, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Header Title & Live Telemetry (Temp + RH + Watts + Time)
    ctx.fillStyle = '#9aa3b2';
    ctx.font = '600 21px "IBM Plex Sans Thai", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STUDIO TWIN 304 • SPATIAL VR HUD v2', 46, 62);

    const tempColor =
      sensors.temperature > 30 ? '#f43f5e' : sensors.temperature > 27 ? '#f59e0b' : '#38bdf8';
    ctx.fillStyle = tempColor;
    ctx.font = '700 48px "JetBrains Mono", monospace';
    ctx.fillText(`${sensors.temperature.toFixed(1)}°C`, 46, 134);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 27px "JetBrains Mono", monospace';
    ctx.fillText(`RH ${Math.round(sensors.humidity)}%`, 246, 130);

    ctx.fillStyle = energy.watts > 600 ? '#f59e0b' : '#2dd4bf';
    ctx.fillText(`${energy.watts}W`, 406, 130);

    ctx.fillStyle = '#9aa3b2';
    ctx.fillText(`• ${formatTimeMinutes(sensors.timeMinutes)}`, 532, 130);

    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(44, 166, CANVAS_W - 88, 2);

    for (const btn of BUTTONS) {
      const isHovered = hoveredButtonId === btn.id;
      const isFlashed = flashedButtonId === btn.id;
      let isActive = false;
      let accent = '#38bdf8';
      let subText = '';

      if (btn.id === 'mode') {
        isActive = mode === 'auto';
        accent = isActive ? '#10b981' : '#f59e0b';
        subText = isActive ? 'AUTO' : 'MANUAL';
      } else if (btn.id === 'lights') {
        isActive = devices.lights.on;
        accent = '#f59e0b';
        subText = isActive ? `เปิด ${devices.lights.brightness}%` : 'ปิดอยู่';
      } else if (btn.id === 'ac') {
        isActive = devices.ac.on;
        accent = '#38bdf8';
        subText = isActive ? `เปิด ${devices.ac.targetTemp}°C` : 'ปิดอยู่';
      } else if (btn.id === 'ceilingFan') {
        isActive = devices.ceilingFan.on;
        accent = '#2dd4bf';
        subText = isActive ? `เบอร์ ${devices.ceilingFan.speed}` : 'ปิดอยู่';
      } else if (btn.id === 'floorFan') {
        isActive = devices.floorFan.on;
        accent = '#2dd4bf';
        subText = isActive ? `เบอร์ ${devices.floorFan.speed}` : 'ปิดอยู่';
      } else if (btn.id === 'thermal') {
        isActive = ui.thermalView;
        accent = '#f43f5e';
        subText = isActive ? 'กำลังแสดง' : 'ปิดอยู่';
      } else if (btn.id === 'curtains') {
        isActive = environment.curtainsOpen;
        accent = '#f59e0b';
        subText = isActive ? 'เปิดม่าน' : 'ปิดม่าน';
      } else if (btn.id === 'balcony') {
        isActive = environment.balconyDoorOpen;
        accent = '#38bdf8';
        subText = isActive ? 'เปิดรับลม' : 'ปิดประตู';
      } else if (btn.id === 'tempDown' || btn.id === 'tempUp') {
        accent = '#94a3b8';
        subText = 'อุณหภูมิ';
      } else if (btn.id === 'heightDown' || btn.id === 'heightUp') {
        accent = '#38bdf8';
        subText = 'สายตา';
      }

      drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 16);
      ctx.fillStyle = isFlashed
        ? 'rgba(56, 189, 248, 0.55)'
        : isHovered
          ? 'rgba(56, 189, 248, 0.26)'
          : isActive
            ? 'rgba(255, 255, 255, 0.11)'
            : 'rgba(255, 255, 255, 0.045)';
      ctx.fill();

      ctx.strokeStyle = isFlashed
        ? '#ffffff'
        : isHovered
          ? '#ffffff'
          : isActive
            ? accent
            : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = isHovered || isFlashed ? 4.5 : 2.5;
      ctx.stroke();

      if (btn.id === 'mode') {
        ctx.fillStyle = accent;
        ctx.font = '700 30px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(subText, btn.x + btn.w / 2, btn.y + 50);
      } else if (btn.y === 196) {
        ctx.fillStyle = isActive ? accent : '#64748b';
        ctx.beginPath();
        ctx.arc(btn.x + 30, btn.y + 32, 9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 25px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(btn.label, btn.x + 22, btn.y + 96);

        ctx.fillStyle = isActive ? accent : '#94a3b8';
        ctx.font = '500 21px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(subText, btn.x + 22, btn.y + 134);
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 23px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + 56);

        ctx.fillStyle = isActive ? accent : '#9aa3b2';
        ctx.font = '500 18px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(subText, btn.x + btn.w / 2, btn.y + 92);
      }
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 18.5px "IBM Plex Sans Thai", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      'จอยซ้าย: เดิน • จอยขวา: หมุน 30° • Trigger: กด/วาร์ปโค้งพาราโบลา • Grip: เรียกแผงควบคุม',
      CANVAS_W / 2,
      588
    );

    texture.needsUpdate = true;
  }

  return {
    group,
    screenMesh,
    bezel,
    setVisible(v) {
      group.visible = Boolean(v);
    },
    setHovered(buttonId) {
      if (hoveredButtonId !== buttonId) {
        hoveredButtonId = buttonId;
        render(store.getState());
      }
    },
    placeInFrontOf,
    hitTestUV,
    triggerAction,
    render,
  };
}
