import * as THREE from 'three';
import { StereoEffect } from 'three/examples/jsm/effects/StereoEffect.js';

/**
 * Mobile Cardboard Split-Screen VR + DeviceOrientation Gyroscope + Gaze Dwell Reticle.
 * Allows any smartphone (iOS / Android) or desktop user to experience Stereo VR
 * and control devices completely hands-free by gazing at targets for 1.2s.
 */

const DWELL_DURATION = 1.2; // seconds to trigger a gazed target
const RING_CIRCUMFERENCE = 2 * Math.PI * 14; // matches r=14 in index.html SVG

export function createCardboardManager({
  renderer,
  scene,
  camera,
  cameraRig,
  controls,
  spatialHud,
  store,
  onDeviceActivate,
  onNotify,
}) {
  const stereoEffect = new StereoEffect(renderer);
  stereoEffect.setEyeSeparation(0.064);

  const overlay = document.getElementById('cardboard-overlay');
  const btnExit = document.getElementById('btn-exit-cardboard');
  const btnGyroPerm = document.getElementById('btn-gyro-permission');
  const statusEl = document.getElementById('cardboard-status');
  const progressCircles = Array.from(document.querySelectorAll('.reticle-progress'));

  let active = false;
  let gyroListening = false;
  const savedCameraPos = new THREE.Vector3();
  const savedTarget = new THREE.Vector3();
  const savedCameraQuat = new THREE.Quaternion();

  // Gyroscope orientation math
  const zee = new THREE.Vector3(0, 0, 1);
  const euler = new THREE.Euler();
  const q0 = new THREE.Quaternion();
  const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  let latestOrientation = null;

  // Fallback drag-to-look when gyroscope isn't available (e.g. Desktop preview)
  let dragging = false;
  let dragYaw = 0;
  let dragPitch = 0;
  let lastPointer = { x: 0, y: 0 };

  // Gaze dwell state
  const raycaster = new THREE.Raycaster();
  const centerNDC = new THREE.Vector2(0, 0);
  let gazeTargetKey = null;
  let gazeElapsed = 0;
  let gazeCooldown = 0;

  function onDeviceOrientation(event) {
    if (event.alpha === null && event.beta === null && event.gamma === null) return;
    latestOrientation = {
      alpha: THREE.MathUtils.degToRad(event.alpha || 0),
      beta: THREE.MathUtils.degToRad(event.beta || 0),
      gamma: THREE.MathUtils.degToRad(event.gamma || 0),
    };
  }

  function startGyroListener() {
    if (gyroListening) return;
    window.addEventListener('deviceorientation', onDeviceOrientation, true);
    gyroListening = true;
    if (btnGyroPerm) btnGyroPerm.hidden = true;
  }

  async function requestIosGyroPermission() {
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res === 'granted') {
          startGyroListener();
          onNotify?.('เปิดใช้งานเซ็นเซอร์ Gyroscope แล้ว', 'info');
        } else {
          onNotify?.('ไม่ได้รับอนุญาตใช้ Gyroscope — สามารถลากหน้าจอเพื่อหันมุมมองแทนได้', 'warn');
        }
      } catch {
        onNotify?.('ไม่สามารถขอสิทธิ์ Gyroscope ได้ — ลากหน้าจอเพื่อหันมุมมองแทนได้', 'warn');
      }
    } else {
      startGyroListener();
    }
  }

  function onPointerDown(e) {
    if (!active) return;
    if (e.target.closest('.cardboard-topbar')) return;
    dragging = true;
    lastPointer = { x: e.clientX, y: e.clientY };
  }

  function onPointerMove(e) {
    if (!active || !dragging || latestOrientation) return;
    const dx = e.clientX - lastPointer.x;
    const dy = e.clientY - lastPointer.y;
    lastPointer = { x: e.clientX, y: e.clientY };
    dragYaw -= dx * 0.0045;
    dragPitch = Math.max(-1.25, Math.min(1.25, dragPitch - dy * 0.0045));
  }

  function onPointerUp() {
    dragging = false;
  }

  function setReticleProgress(ratio) {
    const offset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, ratio)));
    for (const circle of progressCircles) {
      circle.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
      circle.style.strokeDashoffset = `${offset}`;
    }
  }

  function enter() {
    if (active) return;
    active = true;

    savedCameraPos.copy(camera.position);
    savedTarget.copy(controls.target);
    savedCameraQuat.copy(camera.quaternion);

    controls.enabled = false;
    cameraRig.position.set(0.02, 0, 0.85);
    camera.position.set(0, 1.48, 0);
    dragYaw = 0;
    dragPitch = -0.05;
    latestOrientation = null;

    spatialHud.setVisible(true);
    stereoEffect.setSize(window.innerWidth, window.innerHeight);

    document.body.classList.add('is-cardboard-mode');
    if (overlay) overlay.hidden = false;
    setReticleProgress(0);

    // Check if mobile iOS requires explicit gesture permission
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (
      isTouchDevice &&
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      if (btnGyroPerm) btnGyroPerm.hidden = false;
    } else {
      if (btnGyroPerm) btnGyroPerm.hidden = true;
      startGyroListener();
    }

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    store.setVrMode('cardboard');
  }

  function exit() {
    if (!active) return;
    active = false;

    window.removeEventListener('deviceorientation', onDeviceOrientation, true);
    gyroListening = false;
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);

    document.body.classList.remove('is-cardboard-mode');
    if (overlay) overlay.hidden = true;

    cameraRig.position.set(0, 0, 0);
    camera.position.copy(savedCameraPos);
    camera.quaternion.copy(savedCameraQuat);
    controls.target.copy(savedTarget);
    controls.enabled = true;
    controls.update();

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    renderer.setSize(window.innerWidth, window.innerHeight);

    spatialHud.setHovered(null);
    spatialHud.setVisible(store.getState().ui.showSpatialHud);
    store.setVrMode('none');
  }

  function resize(w, h) {
    if (active) {
      stereoEffect.setSize(w, h);
    }
  }

  function updateAndRender(dt) {
    if (!active) return false;

    // Update head orientation from Gyroscope or Drag fallback
    if (latestOrientation) {
      const orientAngle = THREE.MathUtils.degToRad(window.screen?.orientation?.angle || 0);
      euler.set(latestOrientation.beta, latestOrientation.alpha, -latestOrientation.gamma, 'YXZ');
      camera.quaternion.setFromEuler(euler);
      camera.quaternion.multiply(q1);
      camera.quaternion.multiply(q0.setFromAxisAngle(zee, -orientAngle));
    } else {
      euler.set(dragPitch, dragYaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);
    }

    // Gaze Dwell Raycasting
    if (gazeCooldown > 0) {
      gazeCooldown = Math.max(0, gazeCooldown - dt);
    }

    raycaster.setFromCamera(centerNDC, camera);
    const hits = raycaster.intersectObjects(scene.children, true);

    let hitKey = null;
    let hitLabel = null;
    let onTrigger = null;

    for (const hit of hits) {
      if (hit.object === spatialHud.screenMesh && spatialHud.group.visible) {
        const btn = spatialHud.hitTestUV(hit.uv);
        if (btn) {
          hitKey = `hud:${btn.id}`;
          hitLabel = btn.label;
          onTrigger = () => spatialHud.triggerAction(btn.id);
          spatialHud.setHovered(btn.id);
        } else {
          spatialHud.setHovered(null);
        }
        break;
      }
      if (hit.object.userData?.interactiveDevice) {
        const dev = hit.object.userData.interactiveDevice;
        hitKey = `dev:${dev}`;
        hitLabel = hit.object.userData.deviceLabel || dev;
        onTrigger = () => onDeviceActivate(dev);
        spatialHud.setHovered(null);
        break;
      }
    }

    if (!hitKey) {
      spatialHud.setHovered(null);
      gazeTargetKey = null;
      gazeElapsed = 0;
      setReticleProgress(0);
      if (statusEl) statusEl.textContent = 'โหมด Cardboard VR • จ้องปุ่มหรืออุปกรณ์ 1.2 วิ เพื่อสั่งงาน';
    } else if (gazeCooldown === 0) {
      if (hitKey === gazeTargetKey) {
        gazeElapsed += dt;
        const ratio = Math.min(1, gazeElapsed / DWELL_DURATION);
        setReticleProgress(ratio);
        if (statusEl) statusEl.textContent = `กำลังเลือก: ${hitLabel} (${Math.round(ratio * 100)}%)`;
        if (gazeElapsed >= DWELL_DURATION) {
          onTrigger?.();
          gazeElapsed = 0;
          gazeCooldown = 0.85;
          setReticleProgress(0);
        }
      } else {
        gazeTargetKey = hitKey;
        gazeElapsed = 0;
        setReticleProgress(0);
      }
    }

    stereoEffect.render(scene, camera);
    return true;
  }

  btnExit?.addEventListener('click', exit);
  btnGyroPerm?.addEventListener('click', requestIosGyroPermission);

  return {
    enter,
    exit,
    toggle() {
      if (active) exit();
      else enter();
    },
    isActive: () => active,
    resize,
    updateAndRender,
  };
}
