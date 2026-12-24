import * as THREE from 'three';
import { getSkyPhase } from '../core/thermalSimulator.js';
import { ROOM } from './roomGeometry.js';

/**
 * 3D Thermal Heatmap & Airflow Streamline Visualizer.
 * Computes a real-time 28x28 micro-climate temperature field across the room
 * based on AC cooling plume, solar gain through windows/curtains, balcony ventilation,
 * and fan air mixing — plus animated 3D airflow streamlines!
 */

const GRID_W = 28;
const GRID_H = 32;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Map temperature (°C) to an RGB color on a clean scientific thermal scale:
 * 18°C Ice Cyan -> 24°C Emerald -> 29°C Amber -> 36°C+ Coral Red
 */
export function tempToThermalRgb(temp) {
  const stops = [
    { t: 18, r: 14, g: 165, b: 233 }, // #0ea5e9
    { t: 23.5, r: 45, g: 212, b: 191 }, // #2dd4bf
    { t: 26.5, r: 16, g: 185, b: 129 }, // #10b981
    { t: 30.0, r: 245, g: 158, b: 11 }, // #f59e0b
    { t: 36.5, r: 244, g: 63, b: 94 }, // #f43f5e
  ];

  if (temp <= stops[0].t) return stops[0];
  const last = stops[stops.length - 1];
  if (temp >= last.t) return last;

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (temp >= a.t && temp <= b.t) {
      const f = (temp - a.t) / (b.t - a.t);
      return {
        r: Math.round(lerp(a.r, b.r, f)),
        g: Math.round(lerp(a.g, b.g, f)),
        b: Math.round(lerp(a.b, b.b, f)),
      };
    }
  }
  return last;
}

function makeStreamlineRibbon(points, colorHex) {
  const curve = new THREE.CatmullRomCurve3(points);
  const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.012, 6, false);
  const tubeMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const tube = new THREE.Mesh(tubeGeo, tubeMat);
  tube.userData.ignoreRaycast = true;

  // Animated glowing air-pulse beads traveling along the curve
  const beads = [];
  const beadGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const beadMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.9,
  });
  for (let i = 0; i < 3; i++) {
    const bead = new THREE.Mesh(beadGeo, beadMat);
    bead.userData.ignoreRaycast = true;
    beads.push({ mesh: bead, offset: i / 3 });
  }

  return { curve, tube, beads };
}

export function createThermalOverlay(scene) {
  const root = new THREE.Group();
  root.name = 'ThermalAirflowOverlay';
  root.visible = false;

  // 1. Dynamic 2D Thermal Field CanvasTexture draped just above floor
  const canvas = document.createElement('canvas');
  canvas.width = GRID_W;
  canvas.height = GRID_H;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(GRID_W, GRID_H);

  const heatTex = new THREE.CanvasTexture(canvas);
  heatTex.minFilter = THREE.LinearFilter;
  heatTex.magFilter = THREE.LinearFilter;
  heatTex.colorSpace = THREE.SRGBColorSpace;

  const floorPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.width - 0.06, ROOM.length - 0.06),
    new THREE.MeshBasicMaterial({
      map: heatTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.y = 0.026;
  floorPlane.userData.ignoreRaycast = true;
  root.add(floorPlane);

  // Subtle vertical thermal mist slice across the middle of the room
  const midSlice = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.width - 0.1, ROOM.length - 0.1),
    new THREE.MeshBasicMaterial({
      map: heatTex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  midSlice.rotation.x = -Math.PI / 2;
  midSlice.position.y = 1.15;
  midSlice.userData.ignoreRaycast = true;
  root.add(midSlice);

  // 2. Animated 3D Airflow Streamlines
  const acStreamsGroup = new THREE.Group();
  const acStreams = [
    makeStreamlineRibbon(
      [
        new THREE.Vector3(0.58, 2.26, -1.92),
        new THREE.Vector3(0.45, 1.82, -1.1),
        new THREE.Vector3(0.18, 1.28, -0.1),
        new THREE.Vector3(-0.35, 0.95, 0.75),
      ],
      0x38bdf8
    ),
    makeStreamlineRibbon(
      [
        new THREE.Vector3(0.86, 2.26, -1.92),
        new THREE.Vector3(0.86, 1.72, -1.05),
        new THREE.Vector3(0.76, 1.05, -0.15),
        new THREE.Vector3(0.42, 0.72, 0.72),
      ],
      0x7dd3fc
    ),
    makeStreamlineRibbon(
      [
        new THREE.Vector3(1.14, 2.26, -1.92),
        new THREE.Vector3(1.18, 1.65, -1.2),
        new THREE.Vector3(1.05, 0.95, -0.35),
        new THREE.Vector3(0.85, 0.68, 0.4),
      ],
      0x38bdf8
    ),
  ];
  for (const s of acStreams) {
    acStreamsGroup.add(s.tube);
    s.beads.forEach((b) => acStreamsGroup.add(b.mesh));
  }
  root.add(acStreamsGroup);

  // Ceiling fan downward radial swirl streams
  const ceilingStreamsGroup = new THREE.Group();
  const ceilingStreams = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const s = makeStreamlineRibbon(
      [
        new THREE.Vector3(0.05 + Math.cos(a) * 0.25, 2.36, -0.05 + Math.sin(a) * 0.25),
        new THREE.Vector3(0.05 + Math.cos(a + 0.5) * 0.72, 1.8, -0.05 + Math.sin(a + 0.5) * 0.72),
        new THREE.Vector3(0.05 + Math.cos(a + 1.0) * 1.15, 1.15, -0.05 + Math.sin(a + 1.0) * 1.15),
      ],
      0x2dd4bf
    );
    ceilingStreams.push(s);
    ceilingStreamsGroup.add(s.tube);
    s.beads.forEach((b) => ceilingStreamsGroup.add(b.mesh));
  }
  root.add(ceilingStreamsGroup);

  // Floor fan breeze streams (near entrance door blowing toward desk & center)
  const floorFanStreamsGroup = new THREE.Group();
  const floorFanStreams = [
    makeStreamlineRibbon(
      [
        new THREE.Vector3(1.12, 0.72, 0.74),
        new THREE.Vector3(0.45, 0.84, 0.42),
        new THREE.Vector3(-0.35, 0.95, 0.12),
      ],
      0x5eead4
    ),
    makeStreamlineRibbon(
      [
        new THREE.Vector3(1.1, 0.66, 0.66),
        new THREE.Vector3(0.48, 0.74, 0.15),
        new THREE.Vector3(-0.22, 0.82, -0.35),
      ],
      0x2dd4bf
    ),
  ];
  for (const s of floorFanStreams) {
    floorFanStreamsGroup.add(s.tube);
    s.beads.forEach((b) => floorFanStreamsGroup.add(b.mesh));
  }
  root.add(floorFanStreamsGroup);

  // Natural ventilation streams from open balcony door
  const balconyStreamsGroup = new THREE.Group();
  const balconyStreams = [
    makeStreamlineRibbon(
      [
        new THREE.Vector3(-0.72, 1.45, -2.05),
        new THREE.Vector3(-0.55, 1.38, -1.2),
        new THREE.Vector3(-0.25, 1.25, -0.25),
      ],
      0x93c5fd
    ),
    makeStreamlineRibbon(
      [
        new THREE.Vector3(-0.62, 0.95, -2.05),
        new THREE.Vector3(-0.4, 0.92, -1.15),
        new THREE.Vector3(0.05, 0.9, -0.2),
      ],
      0x93c5fd
    ),
  ];
  for (const s of balconyStreams) {
    balconyStreamsGroup.add(s.tube);
    s.beads.forEach((b) => balconyStreamsGroup.add(b.mesh));
  }
  root.add(balconyStreamsGroup);

  scene.add(root);

  let clock = 0;
  let fieldTimer = 0;
  const tmpPt = new THREE.Vector3();

  function updateHeatmapTexture(state) {
    const { sensors, devices, environment } = state;
    const baseTemp = sensors.temperature;
    const { dayFactor } = getSkyPhase(sensors.timeMinutes);
    const acOn = devices.ac.on;
    const fanMixing =
      (devices.ceilingFan.on ? devices.ceilingFan.speed * 0.18 : 0) +
      (devices.floorFan.on ? devices.floorFan.speed * 0.14 : 0);
    const solarStrength = dayFactor * (environment.curtainsOpen ? 4.4 : 1.1);
    const balconyOpen = environment.balconyDoorOpen;
    const ambientDelta = sensors.ambientTemp - baseTemp;

    const data = imgData.data;
    const halfW = ROOM.width / 2;
    const halfL = ROOM.length / 2;

    for (let gy = 0; gy < GRID_H; gy++) {
      const wz = -halfL + (gy / (GRID_H - 1)) * ROOM.length;
      for (let gx = 0; gx < GRID_W; gx++) {
        const wx = -halfW + (gx / (GRID_W - 1)) * ROOM.width;
        let localTemp = baseTemp;

        // 1. Solar warm zone along North-East & East windows
        const dNorthWin = Math.hypot((wx - 0.85) * 0.85, wz + halfL);
        const dEastWin = Math.hypot(wx - halfW, (wz + 1.05) * 0.85);
        localTemp += solarStrength * Math.exp(-dNorthWin * 1.15);
        localTemp += solarStrength * 0.85 * Math.exp(-dEastWin * 1.15);

        // 2. AC Cold Plume extending from (0.86, -1.8) down into the center
        if (acOn) {
          const dAc = Math.hypot((wx - 0.72) * 0.9, (wz + 1.05) * 0.62);
          const plumeSpread = 0.85 - fanMixing * 0.28;
          localTemp -= 5.2 * Math.exp(-dAc * plumeSpread);
        }

        // 3. Ceiling fan gently cools/homogenizes center zone
        if (devices.ceilingFan.on) {
          const dCenter = Math.hypot(wx - 0.05, wz + 0.05);
          localTemp -= 0.7 * devices.ceilingFan.speed * Math.exp(-dCenter * 0.9);
        }

        // 4. Floor fan pushes air from entryway toward desk
        if (devices.floorFan.on) {
          const dFloor = Math.hypot((wx - 0.35) * 0.75, (wz - 0.35) * 0.9);
          localTemp -= 0.45 * devices.floorFan.speed * Math.exp(-dFloor * 1.1);
        }

        // 5. Open balcony door exchanges heat with outdoor ambient at North-West
        if (balconyOpen) {
          const dBalc = Math.hypot(wx + 0.75, wz + halfL);
          localTemp += ambientDelta * 0.75 * Math.exp(-dBalc * 0.95);
        }

        const rgb = tempToThermalRgb(localTemp);
        const idx = (gy * GRID_W + gx) * 4;
        data[idx] = rgb.r;
        data[idx + 1] = rgb.g;
        data[idx + 2] = rgb.b;
        data[idx + 3] = 225;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    heatTex.needsUpdate = true;
  }

  function animateStreams(streams, speed) {
    for (const s of streams) {
      for (const b of s.beads) {
        const t = (clock * speed + b.offset) % 1;
        s.curve.getPointAt(t, tmpPt);
        b.mesh.position.copy(tmpPt);
      }
    }
  }

  function update(state, dt) {
    const visible = Boolean(state.ui.thermalView);
    root.visible = visible;
    if (!visible) return;

    clock += dt;
    fieldTimer += dt;
    if (fieldTimer >= 0.25) {
      fieldTimer = 0;
      updateHeatmapTexture(state);
    }

    acStreamsGroup.visible = state.devices.ac.on;
    if (acStreamsGroup.visible) animateStreams(acStreams, 0.55);

    ceilingStreamsGroup.visible = state.devices.ceilingFan.on;
    if (ceilingStreamsGroup.visible) {
      const spd = 0.28 + state.devices.ceilingFan.speed * 0.18;
      animateStreams(ceilingStreams, spd);
      ceilingStreamsGroup.rotation.y -= dt * (0.4 + state.devices.ceilingFan.speed * 0.35);
    }

    floorFanStreamsGroup.visible = state.devices.floorFan.on;
    if (floorFanStreamsGroup.visible) {
      animateStreams(floorFanStreams, 0.38 + state.devices.floorFan.speed * 0.2);
    }

    balconyStreamsGroup.visible = state.environment.balconyDoorOpen;
    if (balconyStreamsGroup.visible) {
      animateStreams(balconyStreams, 0.35);
    }
  }

  return {
    root,
    update,
    forceRefresh: updateHeatmapTexture,
  };
}
