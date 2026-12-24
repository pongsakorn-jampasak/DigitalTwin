import * as THREE from 'three';
import { createEnergyLabelTexture, createWallSensorDisplay } from './textures.js';
import { ROOM } from './roomGeometry.js';

/**
 * Tag every mesh inside an appliance group so Desktop Raycaster, WebXR Laser,
 * and Cardboard Gaze Reticle can identify & highlight interactive devices uniformly.
 */
function tagInteractive(root, deviceId, label) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.userData.interactiveDevice = deviceId;
      obj.userData.deviceLabel = label;
    }
  });
}

/**
 * Builds all controllable 3D actuators & the wall IoT sensor:
 * 1. Dual Fluorescent LED Tube Lights (West Desk Wall + East Window Wall) + real PointLights
 * 2. Wall-Mounted Split AC Unit (North Wall above Window) + animated louver + Cold Airflow Particles
 * 3. White 3-Blade Ceiling Fan (Room Center) with smooth inertial speed ramping
 * 4. Blue-Black Hatari-style Standing Floor Fan (Near Door) with spinning blades & oscillation
 * 5. Wall-Mounted IoT Temp/Humidity Sensor Box with live OLED CanvasTexture
 */
export function buildAppliances(scene) {
  const halfW = ROOM.width / 2;
  const halfL = ROOM.length / 2;
  const H = ROOM.height;

  const interactiveGroups = {};

  // ------------------------------------------------------------------
  // 1. FLUORESCENT TUBE LIGHTS (2 fixtures matching frames 11, 14, 15)
  // ------------------------------------------------------------------
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'MainLights';

  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xfffaf0),
    emissiveIntensity: 0.05,
    roughness: 0.25,
  });
  const fixtureBaseMat = new THREE.MeshStandardMaterial({ color: 0xd8dce3, roughness: 0.5 });

  function makeFluorescentTube() {
    const g = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 1.24), fixtureBaseMat);
    g.add(housing);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.2, 12), tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0.025, -0.01, 0);
    g.add(tube);
    return g;
  }

  // Tube #1 on West Wall above desk
  const tubeWest = makeFluorescentTube();
  tubeWest.position.set(-halfW + 0.04, 2.46, 0.15);
  lightsGroup.add(tubeWest);

  // Tube #2 on East Wall above window
  const tubeEast = makeFluorescentTube();
  tubeEast.rotation.y = Math.PI;
  tubeEast.position.set(halfW - 0.04, 2.46, -0.85);
  lightsGroup.add(tubeEast);

  // Real Three.js PointLights driven by the fluorescent tubes
  const roomLight1 = new THREE.PointLight(0xf6f9ff, 0, 9.5, 1.6);
  roomLight1.position.set(-1.15, 2.38, 0.15);
  roomLight1.castShadow = true;
  roomLight1.shadow.mapSize.set(512, 512);
  roomLight1.shadow.bias = -0.002;
  lightsGroup.add(roomLight1);

  const roomLight2 = new THREE.PointLight(0xf6f9ff, 0, 8.5, 1.6);
  roomLight2.position.set(1.15, 2.38, -0.75);
  lightsGroup.add(roomLight2);

  tagInteractive(lightsGroup, 'lights', 'ไฟนีออนเพดาน');
  scene.add(lightsGroup);
  interactiveGroups.lights = lightsGroup;

  // ------------------------------------------------------------------
  // 2. WALL-MOUNTED SPLIT AC UNIT (North Wall above blue curtain, frame 13)
  // ------------------------------------------------------------------
  const acGroup = new THREE.Group();
  acGroup.name = 'WallAC';
  acGroup.position.set(0.86, 2.38, -halfL + 0.13);

  const acBodyMat = new THREE.MeshStandardMaterial({
    color: 0xece8d6, // Slightly warm cream matching frame 13
    roughness: 0.42,
    metalness: 0.05,
  });

  const acBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.22), acBodyMat);
  acBody.castShadow = true;
  acGroup.add(acBody);

  // Vent recess
  const acVent = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.055, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.8 })
  );
  acVent.position.set(0, -0.1, 0.095);
  acGroup.add(acVent);

  // Animated louver blade
  const acLouver = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.035, 0.012), acBodyMat);
  acLouver.position.set(0, -0.115, 0.115);
  acGroup.add(acLouver);

  // Energy Label #5 (yellow sticker visible on right side in frame 13)
  const labelMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.08, 0.1),
    new THREE.MeshStandardMaterial({ map: createEnergyLabelTexture(), roughness: 0.45 })
  );
  labelMesh.position.set(0.35, -0.02, 0.112);
  acGroup.add(labelMesh);

  // AC Power Status LED
  const acLedMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0,
  });
  const acLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.01), acLedMat);
  acLed.position.set(0.24, 0.05, 0.112);
  acGroup.add(acLed);

  // Cold Airflow Particle System (visible when AC is ON)
  const particleCount = 72;
  const particlePositions = new Float32Array(particleCount * 3);
  const particleSeeds = new Float32Array(particleCount);
  for (let i = 0; i < particleCount; i++) {
    particleSeeds[i] = Math.random();
    particlePositions[i * 3] = (Math.random() - 0.5) * 0.72;
    particlePositions[i * 3 + 1] = -0.12;
    particlePositions[i * 3 + 2] = 0.14;
  }
  const airGeo = new THREE.BufferGeometry();
  airGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));

  // Soft circular mist sprite so airflow particles look smooth instead of hard WebGL squares
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 64;
  mistCanvas.height = 64;
  const mctx = mistCanvas.getContext('2d');
  const mgrad = mctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  mgrad.addColorStop(0, 'rgba(186, 230, 253, 0.95)');
  mgrad.addColorStop(0.45, 'rgba(125, 211, 252, 0.45)');
  mgrad.addColorStop(1, 'rgba(125, 211, 252, 0)');
  mctx.fillStyle = mgrad;
  mctx.fillRect(0, 0, 64, 64);
  const mistTexture = new THREE.CanvasTexture(mistCanvas);

  const airMat = new THREE.PointsMaterial({
    color: 0xbae6fd,
    map: mistTexture,
    size: 0.11,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const acAirParticles = new THREE.Points(airGeo, airMat);
  acAirParticles.userData.ignoreRaycast = true;
  acGroup.add(acAirParticles);

  tagInteractive(acGroup, 'ac', 'แอร์ติดผนัง');
  scene.add(acGroup);
  interactiveGroups.ac = acGroup;

  // ------------------------------------------------------------------
  // 3. WHITE 3-BLADE CEILING FAN (Center Ceiling, frame 10)
  // ------------------------------------------------------------------
  const ceilingFanGroup = new THREE.Group();
  ceilingFanGroup.name = 'CeilingFan';
  ceilingFanGroup.position.set(0.05, H, -0.05);

  const fanCreamMat = new THREE.MeshStandardMaterial({ color: 0xefede4, roughness: 0.42 });
  const fanAccentMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c2, roughness: 0.5 });

  // Canopy + Downrod
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 16), fanCreamMat);
  canopy.position.y = -0.04;
  ceilingFanGroup.add(canopy);

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 12), fanCreamMat);
  rod.position.y = -0.22;
  ceilingFanGroup.add(rod);

  // Rotating Rotor Hub + 3 Curved Blades
  const ceilingRotor = new THREE.Group();
  ceilingRotor.position.y = -0.39;

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.07, 20), fanCreamMat);
  hub.castShadow = true;
  ceilingRotor.add(hub);

  const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 10), fanAccentMat);
  hubCap.scale.set(1, 0.32, 1);
  hubCap.position.y = -0.03;
  ceilingRotor.add(hubCap);

  for (let i = 0; i < 3; i++) {
    const bladePivot = new THREE.Group();
    bladePivot.rotation.y = (i / 3) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.01, 0.11), fanCreamMat);
    blade.position.set(0.36, 0, 0);
    blade.rotation.x = 0.14;
    blade.castShadow = true;
    bladePivot.add(blade);
    ceilingRotor.add(bladePivot);
  }
  ceilingFanGroup.add(ceilingRotor);

  tagInteractive(ceilingFanGroup, 'ceilingFan', 'พัดลมเพดาน');
  scene.add(ceilingFanGroup);
  interactiveGroups.ceilingFan = ceilingFanGroup;

  // ------------------------------------------------------------------
  // 4. BLUE-BLACK FLOOR FAN NEAR DOOR (Hatari-style, frame 4)
  // ------------------------------------------------------------------
  const floorFanGroup = new THREE.Group();
  floorFanGroup.name = 'FloorFan';
  floorFanGroup.position.set(halfW - 0.56, 0, 0.84);
  floorFanGroup.rotation.y = -2.25; // Facing inward toward desk & bed

  const fanBlueMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.38 });
  const fanDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.55 });

  // Base + Stand
  const floorBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.055, 20), fanDarkMat);
  floorBase.position.y = 0.028;
  floorBase.castShadow = true;
  floorFanGroup.add(floorBase);

  const floorPole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.62, 12), fanDarkMat);
  floorPole.position.y = 0.34;
  floorFanGroup.add(floorPole);

  // Oscillating Head Group
  const floorFanHead = new THREE.Group();
  floorFanHead.position.set(0, 0.68, 0);

  const motorHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.16, 14), fanBlueMat);
  motorHousing.rotation.x = Math.PI / 2;
  motorHousing.position.z = -0.05;
  floorFanHead.add(motorHousing);

  // Blue outer safety guard rim (distinctive blue ring from frame 4!)
  const guardRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 10, 28), fanBlueMat);
  guardRim.position.z = 0.06;
  guardRim.castShadow = true;
  floorFanHead.add(guardRim);

  // Translucent dark mesh cage
  const cageMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    wireframe: true,
    transparent: true,
    opacity: 0.45,
  });
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 16, 1, true), cageMat);
  cage.rotation.x = Math.PI / 2;
  cage.position.z = 0.05;
  floorFanHead.add(cage);

  // Front center badge
  const centerBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16), fanBlueMat);
  centerBadge.rotation.x = Math.PI / 2;
  centerBadge.position.z = 0.092;
  floorFanHead.add(centerBadge);

  // Spinning 3-blade rotor inside cage
  const floorRotor = new THREE.Group();
  floorRotor.position.z = 0.055;
  const floorBladeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.3,
    transparent: true,
    opacity: 0.85,
  });
  for (let i = 0; i < 3; i++) {
    const bp = new THREE.Group();
    bp.rotation.z = (i / 3) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.17, 0.008), floorBladeMat);
    b.position.y = 0.1;
    b.rotation.y = 0.25;
    bp.add(b);
    floorRotor.add(bp);
  }
  floorFanHead.add(floorRotor);
  floorFanGroup.add(floorFanHead);

  tagInteractive(floorFanGroup, 'floorFan', 'พัดลมตั้งพื้น');
  scene.add(floorFanGroup);
  interactiveGroups.floorFan = floorFanGroup;

  // ------------------------------------------------------------------
  // 5. WALL-MOUNTED IOT TEMPERATURE & HUMIDITY SENSOR BOX
  // ------------------------------------------------------------------
  const sensorGroup = new THREE.Group();
  sensorGroup.name = 'WallSensor';
  sensorGroup.rotation.y = -Math.PI / 2;
  sensorGroup.position.set(halfW - 0.025, 1.48, 0.14);

  const sensorCase = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.125, 0.032),
    new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.35, metalness: 0.2 })
  );
  sensorCase.castShadow = true;
  sensorGroup.add(sensorCase);

  const sensorDisplay = createWallSensorDisplay();
  const sensorScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.165, 0.102),
    new THREE.MeshBasicMaterial({ map: sensorDisplay.texture })
  );
  sensorScreen.position.z = 0.017;
  sensorGroup.add(sensorScreen);

  tagInteractive(sensorGroup, 'sensor', 'เซ็นเซอร์อุณหภูมิ/ความชื้น');
  scene.add(sensorGroup);
  interactiveGroups.sensor = sensorGroup;

  // Animation state for smooth physical inertia
  let ceilingCurrentSpeed = 0;
  let floorCurrentSpeed = 0;
  let oscPhase = 0;
  let airClock = 0;
  let lastSensorKey = '';

  function update(state, dt) {
    const { devices, sensors, mode } = state;

    // 1. Lights
    const dimFactor = (devices.lights.brightness ?? 100) / 100;
    const lightPower = devices.lights.on ? dimFactor : 0;
    tubeMat.emissiveIntensity = devices.lights.on ? 0.3 + lightPower * 1.4 : 0.03;
    roomLight1.intensity = lightPower * 4.4;
    roomLight2.intensity = lightPower * 3.6;

    // 2. AC Louver, LED & Cold Airflow Particles
    const acOn = devices.ac.on;
    acLedMat.emissiveIntensity = acOn ? 2.2 : 0;
    acLedMat.color.setHex(acOn ? 0x38bdf8 : 0x334155);

    const targetLouverRot = acOn ? 0.45 + Math.sin(airClock * 1.4) * 0.25 : 0;
    acLouver.rotation.x += (targetLouverRot - acLouver.rotation.x) * Math.min(1, dt * 6);

    airClock += dt;
    airMat.opacity += ((acOn ? 0.65 : 0) - airMat.opacity) * Math.min(1, dt * 4);
    if (airMat.opacity > 0.01) {
      const posArr = airGeo.attributes.position.array;
      for (let i = 0; i < particleCount; i++) {
        const t = (airClock * 0.65 + particleSeeds[i]) % 1;
        const spreadX = ((i % 12) / 11 - 0.5) * 0.72 * (1 + t * 0.7);
        posArr[i * 3] = spreadX + Math.sin(airClock * 2 + i) * 0.03;
        posArr[i * 3 + 1] = -0.12 - t * 1.35;
        posArr[i * 3 + 2] = 0.14 + t * 1.85;
      }
      airGeo.attributes.position.needsUpdate = true;
    }

    // 3. Ceiling Fan inertial spin
    const ceilingTargetRadPerSec = devices.ceilingFan.on
      ? [0, 4.2, 8.2, 13.5][devices.ceilingFan.speed] ?? 7
      : 0;
    ceilingCurrentSpeed += (ceilingTargetRadPerSec - ceilingCurrentSpeed) * Math.min(1, dt * 2.4);
    ceilingRotor.rotation.y -= ceilingCurrentSpeed * dt;

    // 4. Floor Fan inertial spin & oscillation
    const floorTargetRadPerSec = devices.floorFan.on
      ? [0, 9.0, 15.5, 22.0][devices.floorFan.speed] ?? 14
      : 0;
    floorCurrentSpeed += (floorTargetRadPerSec - floorCurrentSpeed) * Math.min(1, dt * 3.5);
    floorRotor.rotation.z -= floorCurrentSpeed * dt;

    if (devices.floorFan.on && devices.floorFan.oscillate) {
      oscPhase += dt * 0.75;
      floorFanHead.rotation.y = Math.sin(oscPhase) * 0.58;
    }

    // 5. Wall Sensor OLED Screen (redraw only when readings change)
    const sensorKey = `${sensors.temperature.toFixed(1)}-${Math.round(sensors.humidity)}-${mode}`;
    if (sensorKey !== lastSensorKey) {
      lastSensorKey = sensorKey;
      sensorDisplay.update({
        temperature: sensors.temperature,
        humidity: sensors.humidity,
        mode,
      });
    }
  }

  // Hover highlight state (gives instant visual reaction in Desktop, WebXR laser & Cardboard gaze)
  let hoveredDeviceId = null;
  const hoverHighlightColor = new THREE.Color(0x38bdf8);

  function setGroupHighlight(deviceId, active) {
    const grp = interactiveGroups[deviceId];
    if (!grp) return;
    grp.traverse((obj) => {
      if (!obj.isMesh || !obj.material || obj.material === tubeMat || obj.material === acLedMat) return;
      if (!('emissive' in obj.material)) return;
      if (active) {
        if (!obj.userData._origEmissive) {
          obj.userData._origEmissive = obj.material.emissive.clone();
          obj.userData._origEmissiveIntensity = obj.material.emissiveIntensity;
        }
        obj.material.emissive.copy(hoverHighlightColor);
        obj.material.emissiveIntensity = 0.28;
      } else if (obj.userData._origEmissive) {
        obj.material.emissive.copy(obj.userData._origEmissive);
        obj.material.emissiveIntensity = obj.userData._origEmissiveIntensity;
      }
    });
  }

  function setHoveredDevice(deviceId) {
    if (hoveredDeviceId === deviceId) return;
    if (hoveredDeviceId) setGroupHighlight(hoveredDeviceId, false);
    hoveredDeviceId = deviceId;
    if (hoveredDeviceId) setGroupHighlight(hoveredDeviceId, true);
  }

  function registerInteractiveGroup(deviceId, group) {
    interactiveGroups[deviceId] = group;
  }

  return {
    interactiveGroups,
    registerInteractiveGroup,
    setHoveredDevice,
    update,
  };
}
