import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildRoomArchitecture } from './roomGeometry.js';
import { buildRoomFurniture } from './furnitureBuilder.js';
import { buildAppliances } from './appliancesBuilder.js';
import { CAMERA_PRESETS, createCameraAnimator } from '../utils/cameraPresets.js';

/**
 * Bootstraps the Three.js WebGLRenderer, Scene, Camera Rig (for WebXR/Cardboard),
 * Dynamic Day/Night Sky & Sun lighting, OrbitControls, and interactive 3D Raycasting.
 */
export function createDigitalTwinScene(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x131722);

  // Camera inside a dolly rig so WebXR teleportation & Cardboard positioning work seamlessly
  const cameraRig = new THREE.Group();
  cameraRig.name = 'CameraRig';
  scene.add(cameraRig);

  const camera = new THREE.PerspectiveCamera(
    55,
    container.clientWidth / Math.max(1, container.clientHeight),
    0.05,
    60
  );
  camera.position.copy(CAMERA_PRESETS.overview.position);
  cameraRig.add(camera);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.xr.enabled = true;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxDistance = 6.5;
  controls.minDistance = 0.7;
  controls.maxPolarAngle = Math.PI * 0.88;
  controls.target.copy(CAMERA_PRESETS.overview.target);
  controls.update();

  const cameraAnimator = createCameraAnimator(camera, controls);
  controls.addEventListener('start', () => cameraAnimator.cancel());

  // ------------------------------------------------------------------
  // Ambient & Diurnal Sky/Sun Lighting
  // ------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(0xdcebff, 0x7c746a, 0.75);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.05);
  sunLight.position.set(3.2, 4.2, -3.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 14;
  sunLight.shadow.camera.left = -3.5;
  sunLight.shadow.camera.right = 3.5;
  sunLight.shadow.camera.top = 3.5;
  sunLight.shadow.camera.bottom = -3.5;
  sunLight.shadow.bias = -0.001;
  scene.add(sunLight);

  // Subtle fill light from outside windows
  const windowBounceLight = new THREE.PointLight(0x9ecbff, 0.55, 7, 1.5);
  windowBounceLight.position.set(0.95, 1.55, -1.65);
  scene.add(windowBounceLight);

  // Build Room Shell, Furniture, and Controllable Appliances
  const { skyPaneMat } = buildRoomArchitecture(scene);
  buildRoomFurniture(scene);
  const appliances = buildAppliances(scene);

  /**
   * Update sky glow, sun angle, and exterior background color based on time-of-day.
   */
  const skyColor = new THREE.Color();
  const bgColor = new THREE.Color();
  function updateTimeOfDayLighting(timeMinutes) {
    const h = (((timeMinutes % 1440) + 1440) % 1440) / 60;
    // Daylight factor 0 (night) .. 1 (noon)
    const dayFactor = Math.max(0, Math.sin(((h - 6) / 12) * Math.PI));
    const twilight = Math.max(0, 1 - Math.abs(h - 18) / 2.2) + Math.max(0, 1 - Math.abs(h - 6.3) / 1.8);

    if (dayFactor > 0.05) {
      skyColor.setRGB(
        0.52 + dayFactor * 0.22 + twilight * 0.28,
        0.70 + dayFactor * 0.16 - twilight * 0.12,
        0.92 + dayFactor * 0.06 - twilight * 0.34
      );
      bgColor.setRGB(
        0.09 + dayFactor * 0.08,
        0.11 + dayFactor * 0.10,
        0.16 + dayFactor * 0.14
      );
    } else {
      skyColor.setHex(0x0b1224);
      bgColor.setHex(0x090c14);
    }

    skyPaneMat.color.copy(skyColor);
    scene.background.copy(bgColor);

    // Sun angle & intensity
    const sunAngle = ((h - 6) / 12) * Math.PI;
    sunLight.position.set(Math.cos(sunAngle) * 4.5, Math.max(0.8, Math.sin(sunAngle) * 5), -3.2);
    sunLight.intensity = dayFactor * 1.15;
    sunLight.color.setHex(twilight > 0.35 ? 0xffb37a : 0xfff7ea);

    hemiLight.intensity = 0.24 + dayFactor * 0.65;
    windowBounceLight.intensity = 0.1 + dayFactor * 0.6;
    windowBounceLight.color.copy(skyColor);
  }

  function resize() {
    const w = container.clientWidth;
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  window.addEventListener('resize', resize);

  return {
    scene,
    camera,
    cameraRig,
    renderer,
    controls,
    cameraAnimator,
    appliances,
    updateTimeOfDayLighting,
    resize,
    dispose() {
      window.removeEventListener('resize', resize);
      controls.dispose();
      renderer.dispose();
    },
  };
}
