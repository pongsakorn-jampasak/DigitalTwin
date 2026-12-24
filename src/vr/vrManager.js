import * as THREE from 'three';
import {
  applyClampedRigStep,
  computeEyeHeightOffset,
  computeHeadDirectedDelta,
  computeTeleportRigPosition,
  readThumbstickAxes,
  STANDING_EYE_HEIGHT,
} from './vrLocomotion.js';

/**
 * WebXR VR Manager (Meta Quest / PCVR / WebXR Emulators).
 * Features:
 * - True standing eye height calibration (~1.62m) even when runtime falls back to 'local' space
 * - Head-directed smooth walking via Left Thumbstick + 30° Snap Turn via Right Thumbstick
 * - Offset-compensated floor teleport preserving eye height
 * - Dynamic controller laser pointers + glowing 3D hit cursor + haptics + appliance hover highlight
 * - Grip/Squeeze button summons the floating Spatial HUD directly in front of the user
 */
export function createVrManager({
  renderer,
  scene,
  camera,
  cameraRig,
  controls,
  spatialHud,
  store,
  onDeviceActivate,
  onDeviceHover,
  onNotify,
}) {
  let currentSession = null;
  let xrSupported = false;
  let heightCalibrated = false;
  let manualHeightTrim = 0;
  let snapTurnCooldown = 0;
  let lastHoveredDevice = null;

  const raycaster = new THREE.Raycaster();
  const tempMatrix = new THREE.Matrix4();
  const headWorldPos = new THREE.Vector3();
  const headWorldDir = new THREE.Vector3();
  const headLocalOffset = new THREE.Vector3();

  // Floor teleport ring indicator (marked ignoreRaycast so lasers pass cleanly through it)
  const teleportMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.21, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    })
  );
  teleportMarker.rotation.x = -Math.PI / 2;
  teleportMarker.position.y = 0.018;
  teleportMarker.visible = false;
  teleportMarker.userData.ignoreRaycast = true;
  scene.add(teleportMarker);

  // Saved desktop camera transform so exiting VR restores desktop cleanly
  const savedCameraPos = new THREE.Vector3();
  const savedTarget = new THREE.Vector3();

  function pulseHaptic(inputSource, intensity = 0.35, durationMs = 35) {
    try {
      const actuator = inputSource?.gamepad?.hapticActuators?.[0];
      if (actuator && typeof actuator.pulse === 'function') {
        actuator.pulse(intensity, durationMs);
      }
    } catch {
      // Haptics optional
    }
  }

  // Setup 2 XR Controllers with dynamic laser beams + glowing hit cursor dots
  const controllers = [0, 1].map((idx) => {
    const controller = renderer.xr.getController(idx);
    controller.userData.inputSource = null;

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -1),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    const laser = new THREE.Line(lineGeo, lineMat);
    laser.name = `ControllerLaser-${idx}`;
    laser.scale.z = 3.5;
    laser.visible = false;
    laser.userData.ignoreRaycast = true;
    controller.add(laser);

    const hitDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.016, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    hitDot.visible = false;
    hitDot.userData.ignoreRaycast = true;
    scene.add(hitDot);

    // Simple ergonomic grip handle so user sees where their hand is in VR
    const grip = renderer.xr.getControllerGrip(idx);
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.022, 0.11, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.45, metalness: 0.3 })
    );
    handle.rotation.x = Math.PI / 2;
    handle.userData.ignoreRaycast = true;
    grip.add(handle);
    grip.visible = false;
    cameraRig.add(grip);

    controller.addEventListener('connected', (event) => {
      controller.userData.inputSource = event.data;
    });
    controller.addEventListener('disconnected', () => {
      controller.userData.inputSource = null;
    });

    controller.addEventListener('selectstart', () => handleControllerSelect(controller));
    controller.addEventListener('squeezestart', () => {
      if (!currentSession) return;
      const xrCam = renderer.xr.getCamera();
      spatialHud.setVisible(true);
      spatialHud.placeInFrontOf(xrCam, 1.12);
      pulseHaptic(controller.userData.inputSource, 0.25, 25);
    });

    cameraRig.add(controller);
    return { controller, grip, laser, lineMat, hitDot, lastHoverKey: null };
  });

  /**
   * Filter out helper geometries (lasers, hit dots, teleport ring, AC mist particles)
   * and return the FIRST meaningful surface hit so clicks never bleed through walls or HUD bezels.
   */
  function raycastClean(controller) {
    tempMatrix.identity().extractRotation(controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);

    const rawHits = raycaster.intersectObjects(scene.children, true);
    for (const hit of rawHits) {
      const obj = hit.object;
      if (!obj.visible) continue;
      if (obj.userData?.ignoreRaycast) continue;
      if (obj.isPoints || obj.isLine) continue;
      // Ignore invisible ancestor groups (e.g. hidden Spatial HUD)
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

  function getHeadWorldXZOffsetFromRig() {
    const xrCam = renderer.xr.getCamera();
    xrCam.getWorldPosition(headWorldPos);
    headLocalOffset.set(
      headWorldPos.x - cameraRig.position.x,
      0,
      headWorldPos.z - cameraRig.position.z
    );
    return headLocalOffset;
  }

  function handleControllerSelect(controller) {
    if (!currentSession) return;
    const hit = raycastClean(controller);
    if (!hit) return;

    const inputSource = controller.userData.inputSource;

    if (hit.object === spatialHud.screenMesh && spatialHud.group.visible) {
      const btn = spatialHud.hitTestUV(hit.uv);
      if (btn) {
        spatialHud.triggerAction(btn.id);
        pulseHaptic(inputSource, 0.4, 40);
      }
      return;
    }

    // Never bleed through Spatial HUD bezel onto the floor behind it
    if (hit.object.userData?.isSpatialHudBlocker) {
      return;
    }

    if (hit.object.userData?.interactiveDevice) {
      onDeviceActivate(hit.object.userData.interactiveDevice);
      pulseHaptic(inputSource, 0.4, 40);
      return;
    }

    if (hit.object.userData?.isTeleportFloor) {
      const offset = getHeadWorldXZOffsetFromRig();
      const nextRig = computeTeleportRigPosition(hit.point, offset, cameraRig.position.y);
      cameraRig.position.set(nextRig.x, nextRig.y, nextRig.z);
      pulseHaptic(inputSource, 0.25, 25);
    }
  }

  function adjustHeight(deltaMeters) {
    manualHeightTrim = Math.max(-0.55, Math.min(0.65, manualHeightTrim + deltaMeters));
    cameraRig.position.y = Math.max(0, Math.min(2.1, cameraRig.position.y + deltaMeters));
  }

  async function checkSupport() {
    if (!('xr' in navigator) || !navigator.xr) {
      xrSupported = false;
      return false;
    }
    try {
      xrSupported = await navigator.xr.isSessionSupported('immersive-vr');
    } catch {
      xrSupported = false;
    }
    return xrSupported;
  }

  async function enterVR() {
    if (!xrSupported) {
      onNotify?.(
        'เบราว์เซอร์หรืออุปกรณ์นี้ไม่รองรับ WebXR — แนะนำใช้โหมด Cardboard VR หรือเปิดบน Meta Quest Browser',
        'warn'
      );
      return false;
    }
    if (currentSession) {
      await currentSession.end();
      return true;
    }

    try {
      // Request true floor-relative reference space so standing height matches reality
      renderer.xr.setReferenceSpaceType('local-floor');

      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });

      savedCameraPos.copy(camera.position);
      savedTarget.copy(controls.target);

      controls.enabled = false;
      heightCalibrated = false;
      manualHeightTrim = 0;

      // Start centered in open floor area facing the room/bed/desk
      cameraRig.position.set(0.05, 0, 0.85);
      cameraRig.rotation.set(0, 0, 0);
      camera.position.set(0, 0, 0);

      spatialHud.setVisible(true);
      spatialHud.group.position.set(0.05, 1.48, -0.3);
      spatialHud.group.rotation.set(-0.05, 0, 0);

      controllers.forEach(({ laser, grip }) => {
        laser.visible = true;
        grip.visible = true;
      });

      session.addEventListener('end', () => {
        currentSession = null;
        teleportMarker.visible = false;
        onDeviceHover?.(null);
        controllers.forEach(({ laser, grip, hitDot }) => {
          laser.visible = false;
          grip.visible = false;
          hitDot.visible = false;
        });
        cameraRig.position.set(0, 0, 0);
        cameraRig.rotation.set(0, 0, 0);
        camera.position.copy(savedCameraPos);
        controls.target.copy(savedTarget);
        controls.enabled = true;
        controls.update();
        spatialHud.setVisible(store.getState().ui.showSpatialHud);
        store.setVrMode('none');
      });

      await renderer.xr.setSession(session);
      currentSession = session;
      store.setVrMode('webxr');
      onNotify?.(
        'เข้าสู่โหมด WebXR VR แล้ว — จอยซ้ายเดินตามทิศมอง, จอยขวาหมุน, Trigger กด/Teleport, Grip เรียกแผงควบคุม',
        'info'
      );
      return true;
    } catch (err) {
      onNotify?.(`ไม่สามารถเริ่ม WebXR ได้: ${err.message}`, 'error');
      return false;
    }
  }

  function updateLocomotion(dt) {
    const xrCam = renderer.xr.getCamera();

    // Auto-calibrate standing eye height once live XR pose arrives
    if (!heightCalibrated) {
      const localEyeY = xrCam.position.y;
      const offsetY = computeEyeHeightOffset(localEyeY, STANDING_EYE_HEIGHT);
      cameraRig.position.y = offsetY + manualHeightTrim;
      // Place Spatial HUD neatly at calibrated eye height
      spatialHud.group.position.y = Math.max(1.25, Math.min(1.75, STANDING_EYE_HEIGHT - 0.14));
      heightCalibrated = true;
    }

    if (snapTurnCooldown > 0) {
      snapTurnCooldown = Math.max(0, snapTurnCooldown - dt);
    }

    let moveForward = 0;
    let moveRight = 0;
    let snapTurnDir = 0;

    for (const source of currentSession.inputSources) {
      if (!source.gamepad) continue;
      const stick = readThumbstickAxes(source.gamepad, 0.18);
      if (source.handedness === 'left' || source.handedness === 'none') {
        moveRight += stick.x;
        moveForward += -stick.y; // Pushing thumbstick UP gives negative Y in WebXR Gamepad API
      } else if (source.handedness === 'right') {
        if (Math.abs(stick.x) > 0.65) {
          snapTurnDir = stick.x > 0 ? -1 : 1; // Right stick right -> turn right (-Y rotation)
        }
        // Also allow right stick Y to walk if user only has 1 controller
        if (currentSession.inputSources.length === 1) {
          moveForward += -stick.y;
        }
      }
    }

    // Smooth head-directed walking strictly along HMD horizontal gaze
    if (Math.abs(moveForward) > 0.01 || Math.abs(moveRight) > 0.01) {
      xrCam.getWorldPosition(headWorldPos);
      xrCam.getWorldDirection(headWorldDir);
      const { dx, dz } = computeHeadDirectedDelta(headWorldDir, { moveForward, moveRight }, 1.55, dt);
      applyClampedRigStep(cameraRig, headWorldPos, dx, dz);
    }

    // 30-degree Snap Turn around the user's ACTUAL world head XZ position
    if (snapTurnDir !== 0 && snapTurnCooldown === 0) {
      xrCam.getWorldPosition(headWorldPos);
      const beforeX = headWorldPos.x;
      const beforeZ = headWorldPos.z;

      cameraRig.rotation.y += snapTurnDir * THREE.MathUtils.degToRad(30);
      cameraRig.updateMatrixWorld(true);

      xrCam.getWorldPosition(headWorldPos);
      cameraRig.position.x += beforeX - headWorldPos.x;
      cameraRig.position.z += beforeZ - headWorldPos.z;
      snapTurnCooldown = 0.28;
    }
  }

  function update(dt = 0.016) {
    if (!currentSession) return;

    updateLocomotion(dt);

    teleportMarker.visible = false;
    let hoveredHudBtn = null;
    let hoveredDevice = null;

    for (const entry of controllers) {
      const { controller, laser, lineMat, hitDot } = entry;
      const hit = raycastClean(controller);

      if (!hit) {
        laser.scale.z = 3.2;
        lineMat.color.setHex(0x94a3b8);
        hitDot.visible = false;
        entry.lastHoverKey = null;
        continue;
      }

      laser.scale.z = Math.max(0.08, hit.distance);
      hitDot.position.copy(hit.point);
      hitDot.visible = true;

      let currentHoverKey = null;

      if (hit.object === spatialHud.screenMesh && spatialHud.group.visible) {
        const btn = spatialHud.hitTestUV(hit.uv);
        if (btn) {
          hoveredHudBtn = btn.id;
          currentHoverKey = `hud:${btn.id}`;
          lineMat.color.setHex(0x10b981);
          hitDot.material.color.setHex(0x10b981);
        } else {
          lineMat.color.setHex(0x94a3b8);
          hitDot.material.color.setHex(0xe2e8f0);
        }
      } else if (hit.object.userData?.interactiveDevice) {
        hoveredDevice = hit.object.userData.interactiveDevice;
        currentHoverKey = `dev:${hoveredDevice}`;
        lineMat.color.setHex(0x10b981);
        hitDot.material.color.setHex(0x10b981);
      } else if (hit.object.userData?.isTeleportFloor) {
        teleportMarker.position.set(
          Math.max(-1.35, Math.min(1.35, hit.point.x)),
          0.018,
          Math.max(-1.55, Math.min(1.65, hit.point.z))
        );
        teleportMarker.visible = true;
        currentHoverKey = 'floor';
        lineMat.color.setHex(0x38bdf8);
        hitDot.material.color.setHex(0x38bdf8);
      } else {
        lineMat.color.setHex(0x64748b);
        hitDot.material.color.setHex(0x94a3b8);
      }

      if (currentHoverKey && currentHoverKey !== 'floor' && currentHoverKey !== entry.lastHoverKey) {
        pulseHaptic(controller.userData.inputSource, 0.12, 16);
      }
      entry.lastHoverKey = currentHoverKey;
    }

    spatialHud.setHovered(hoveredHudBtn);
    if (hoveredDevice !== lastHoveredDevice) {
      lastHoveredDevice = hoveredDevice;
      onDeviceHover?.(hoveredDevice);
    }
  }

  return {
    checkSupport,
    isSupported: () => xrSupported,
    isActive: () => Boolean(currentSession),
    enterVR,
    adjustHeight,
    update,
  };
}
