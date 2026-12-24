import * as THREE from 'three';
import { formatTimeMinutes } from '../core/automationEngine.js';

/**
 * Diegetic 3D Floating Control Tablet ("Spatial HUD") for WebXR & Cardboard VR.
 * Renders a crisp 1024x640 Architectural Spatial Glass dashboard onto a CanvasTexture
 * with UV-mapped large hit targets, click-flash reaction, and summon-in-front positioning.
 */

const CANVAS_W = 1024;
const CANVAS_H = 640;

const BUTTONS = [
  { id: 'mode', label: 'MODE', x: 750, y: 42, w: 230, h: 78 },
  { id: 'lights', label: 'ไฟเพดาน', x: 44, y: 205, w: 222, h: 175 },
  { id: 'ac', label: 'แอร์ติดผนัง', x: 284, y: 205, w: 222, h: 175 },
  { id: 'ceilingFan', label: 'พัดลมเพดาน', x: 524, y: 205, w: 222, h: 175 },
  { id: 'floorFan', label: 'พัดลมตั้งพื้น', x: 764, y: 205, w: 216, h: 175 },
  { id: 'tempDown', label: '− 1°C', x: 44, y: 416, w: 180, h: 108 },
  { id: 'tempUp', label: '+ 1°C', x: 242, y: 416, w: 180, h: 108 },
  { id: 'cycleTime', label: 'สลับช่วงเวลา', x: 440, y: 416, w: 270, h: 108 },
  { id: 'heightDown', label: 'ต่ำลง', x: 728, y: 416, w: 118, h: 108 },
  { id: 'heightUp', label: 'สูงขึ้น', x: 862, y: 416, w: 118, h: 108 },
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

  // Sleek frosted glass backing bezel — blocks rays from falling through to the floor!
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

  // Interactive screen plane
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

  /**
   * Place the floating tablet cleanly in front of the user's live head pose
   * at a comfortable chest-to-eye reading height, clamped safely inside the room.
   */
  function placeInFrontOf(viewerCamera, distance = 1.15) {
    viewerCamera.getWorldPosition(tmpPos);
    viewerCamera.getWorldDirection(tmpDir);
    // Horizontal forward vector so tablet always stays upright and level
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
      case 'tempDown':
        store.setTemperature(state.sensors.temperature - 1);
        break;
      case 'tempUp':
        store.setTemperature(state.sensors.temperature + 1);
        break;
      case 'cycleTime': {
        const stops = [420, 840, 1080, 1320];
        const current = state.sensors.timeMinutes;
        const next = stops.find((s) => s > current + 30) ?? stops[0];
        store.setTimeMinutes(next);
        break;
      }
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
    const { sensors, devices, mode } = state;
    const sig = JSON.stringify({
      t: sensors.temperature.toFixed(1),
      h: Math.round(sensors.humidity),
      m: Math.floor(sensors.timeMinutes),
      mode,
      d: devices,
      hov: hoveredButtonId,
      fl: flashedButtonId,
    });
    if (sig === lastRenderSignature) return;
    lastRenderSignature = sig;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // Smoked glass background
    drawRoundedRect(ctx, 8, 8, CANVAS_W - 16, CANVAS_H - 16, 30);
    ctx.fillStyle = 'rgba(15, 19, 27, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Header Title & Live Telemetry
    ctx.fillStyle = '#9aa3b2';
    ctx.font = '600 22px "IBM Plex Sans Thai", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STUDIO TWIN 304 • SPATIAL VR HUD', 46, 66);

    const tempColor =
      sensors.temperature > 30 ? '#f43f5e' : sensors.temperature > 27 ? '#f59e0b' : '#38bdf8';
    ctx.fillStyle = tempColor;
    ctx.font = '700 52px "JetBrains Mono", monospace';
    ctx.fillText(`${sensors.temperature.toFixed(1)}°C`, 46, 138);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 30px "JetBrains Mono", monospace';
    ctx.fillText(`RH ${Math.round(sensors.humidity)}%`, 270, 134);
    ctx.fillStyle = '#9aa3b2';
    ctx.fillText(`•  ${formatTimeMinutes(sensors.timeMinutes)}`, 430, 134);

    // Divider
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(44, 172, CANVAS_W - 88, 2);

    // Draw all interactive buttons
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
      } else if (btn.id === 'tempDown' || btn.id === 'tempUp') {
        accent = '#94a3b8';
        subText = 'อุณหภูมิ';
      } else if (btn.id === 'cycleTime') {
        accent = '#f59e0b';
        subText = `เวลา ${formatTimeMinutes(sensors.timeMinutes)}`;
      } else if (btn.id === 'heightDown' || btn.id === 'heightUp') {
        accent = '#38bdf8';
        subText = 'ความสูง';
      }

      drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 18);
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
      } else if (btn.y === 205) {
        // Device tiles
        ctx.fillStyle = isActive ? accent : '#64748b';
        ctx.beginPath();
        ctx.arc(btn.x + 32, btn.y + 34, 10, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 26px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(btn.label, btn.x + 24, btn.y + 102);

        ctx.fillStyle = isActive ? accent : '#94a3b8';
        ctx.font = '500 22px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(subText, btn.x + 24, btn.y + 142);
      } else {
        // Bottom simulation + height row
        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 25px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + 50);

        ctx.fillStyle = '#9aa3b2';
        ctx.font = '400 18px "IBM Plex Sans Thai", sans-serif';
        ctx.fillText(subText, btn.x + btn.w / 2, btn.y + 84);
      }
    }

    // Footer hint
    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 19px "IBM Plex Sans Thai", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      'จอยซ้าย: เดินตามทิศมอง • จอยขวา: หมุน • Trigger: กด/Teleport • Grip: เรียกแผงมาข้างหน้า',
      CANVAS_W / 2,
      590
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
