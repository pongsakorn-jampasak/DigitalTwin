import * as THREE from 'three';
import {
  applyClampedRigStep,
  computeEyeHeightOffset,
  computeHeadDirectedDelta,
  computeParabolicArc,
  computeTeleportRigPosition,
  readThumbstickAxes,
  STANDING_EYE_HEIGHT,
} from './vrLocomotion.js';

/**
 * WebXR VR Manager v2 (Meta Quest / PCVR / WebXR Emulators).
 * Features:
 * - True standing eye height calibration (~1.62m) + manual height trim
 * - Head-directed smooth walking (Left Stick) + 30° Snap Turn (Right Stick)
 * - Parabolic Teleport Arc (aim easily over bed/desk/chair) + offset-compensated landing
 * - Comfort Vignette Shader during continuous walking to prevent VR motion sickness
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
  let vignetteAmount = 0;

  const raycaster = new THREE.Raycaster();
  const tempMatrix = new THREE.Matrix4();
  const rayOrigin = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  const headWorldPos = new THREE.Vector3();
  const headWorldDir = new THREE.Vector3();
  const headLocalOffset = new THREE.Vector3();

  // Floor teleport ring indicator
  const teleportMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.21, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    })
  );
  teleportMarker.rotation.x = -Math.PI / 2;
  teleportMarker.position.y = 0.02;
  teleportMarker.visible = false;
  teleportMarker.userData.ignoreRaycast = true;
  scene.add(teleportMarker);

  // Parabolic Teleport Arc curve
  const MAX_ARC_PTS = 26;
  const arcPositions = new Float32Array(MAX_ARC_PTS * 3);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
  const arcLine = new THREE.Line(
    arcGeo,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
  );
  arcLine.visible = false;
  arcLine.frustumCulled = false;
  arcLine.userData.ignoreRaycast = true;
  scene.add(arcLine);

  // Subtle VR Comfort Vignette attached to camera (fades in ONLY while walking continuously)
  const vignetteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uIntensity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float dist = distance(vUv, vec2(0.5, 0.5));
        float edge = smoothstep(0.28, 0.62, dist);
        gl_FragColor = vec4(0.03, 0.04, 0.07, edge * uIntensity * 0.82);
      }
    `,
  });
  const vignetteMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), vignetteMat);
  vignetteMesh.position.set(0, 0, -0.16);
  vignetteMesh.renderOrder = 999;
  vignetteMesh.visible = false;
  vignetteMesh.userData.ignoreRaycast = true;
  camera.add(vignetteMesh);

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
    return { controller, grip, laser, lineMat, hitDot, lastHoverKey: null, arcLanding: null };
  });

  function extractControllerRay(controller) {
    tempMatrix.identity().extractRotation(controller.matrixWorld);
    rayOrigin.setFromMatrixPosition(controller.matrixWorld);
    rayDir.set(0, 0, -1).applyMatrix4(tempMatrix).normalize();
    raycaster.ray.origin.copy(rayOrigin);
    raycaster.ray.direction.copy(rayDir);
  }

  function raycastClean(controller) {
    extractControllerRay(controller);
    const rawHits = raycaster.intersectObjects(scene.children, true);
    for (const hit of rawHits) {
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
    const inputSource = controller.userData.inputSource;

    if (hit) {
      if (hit.object === spatialHud.screenMesh && spatialHud.group.visible) {
        const btn = spatialHud.hitTestUV(hit.uv);
        if (btn) {
          spatialHud.triggerAction(btn.id);
          pulseHaptic(inputSource, 0.4, 40);
        }
        return;
      }
      if (hit.object.userData?.isSpatialHudBlocker) {
        return;
      }
      if (hit.object.userData?.interactiveDevice) {
        onDeviceActivate(hit.object.userData.interactiveDevice);
        pulseHaptic(inputSource, 0.4, 40);
        return;
      }
    }

    // Parabolic arc teleport (lets you arc over furniture onto open floor!)
    extractControllerRay(controller);
    if (rayDir.y < 0.35) {
      const arc = computeParabolicArc(rayOrigin, rayDir);
      if (arc.hitFloor && arc.landingPoint) {
        const offset = getHeadWorldXZOffsetFromRig();
        const nextRig = computeTeleportRigPosition(arc.landingPoint, offset, cameraRig.position.y);
        cameraRig.position.set(nextRig.x, nextRig.y, nextRig.z);
        pulseHaptic(inputSource, 0.25, 25);
      }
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
      renderer.xr.setReferenceSpaceType('local-floor');

      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });

      savedCameraPos.copy(camera.position);
      savedTarget.copy(controls.target);

      controls.enabled = false;
      heightCalibrated = false;
      manualHeightTrim = 0;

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
        arcLine.visible = false;
        vignetteMesh.visible = false;
        vignetteAmount = 0;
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
        'เข้าสู่โหมด WebXR VR แล้ว — จอยซ้ายเดิน, จอยขวาหมุน, Trigger กด/วาร์ปโค้ง, Grip เรียกแผงควบคุม',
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

    if (!heightCalibrated) {
      const localEyeY = xrCam.position.y;
      const offsetY = computeEyeHeightOffset(localEyeY, STANDING_EYE_HEIGHT);
      cameraRig.position.y = offsetY + manualHeightTrim;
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
        moveForward += -stick.y;
      } else if (source.handedness === 'right') {
        if (Math.abs(stick.x) > 0.65) {
          snapTurnDir = stick.x > 0 ? -1 : 1;
        }
        if (currentSession.inputSources.length === 1) {
          moveForward += -stick.y;
        }
      }
    }

    const isWalking = Math.abs(moveForward) > 0.05 || Math.abs(moveRight) > 0.05;
    if (isWalking) {
      xrCam.getWorldPosition(headWorldPos);
      xrCam.getWorldDirection(headWorldDir);
      const { dx, dz } = computeHeadDirectedDelta(headWorldDir, { moveForward, moveRight }, 1.55, dt);
      applyClampedRigStep(cameraRig, headWorldPos, dx, dz);
    }

    // Comfort Vignette gently engages only while walking smoothly
    const useVignette = store.getState().ui.vrComfortVignette;
    const targetVignette = isWalking && useVignette ? 1 : 0;
    vignetteAmount += (targetVignette - vignetteAmount) * Math.min(1, dt * 8);
    vignetteMat.uniforms.uIntensity.value = vignetteAmount;
    vignetteMesh.visible = vignetteAmount > 0.02;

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

  function renderArcLine(points) {
    const count = Math.min(MAX_ARC_PTS, points.length);
    for (let i = 0; i < count; i++) {
      arcPositions[i * 3] = points[i].x;
      arcPositions[i * 3 + 1] = points[i].y;
      arcPositions[i * 3 + 2] = points[i].z;
    }
    arcGeo.setDrawRange(0, count);
    arcGeo.attributes.position.needsUpdate = true;
    arcLine.visible = true;
  }

  function update(dt = 0.016) {
    if (!currentSession) return;

    updateLocomotion(dt);

    teleportMarker.visible = false;
    arcLine.visible = false;
    let hoveredHudBtn = null;
    let hoveredDevice = null;

    for (const entry of controllers) {
      const { controller, laser, lineMat, hitDot } = entry;
      const hit = raycastClean(controller);

      let currentHoverKey = null;
      let handledInteractive = false;

      if (hit) {
        if (hit.object === spatialHud.screenMesh && spatialHud.group.visible) {
          handledInteractive = true;
          laser.visible = true;
          laser.scale.z = Math.max(0.08, hit.distance);
          hitDot.position.copy(hit.point);
          hitDot.visible = true;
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
          handledInteractive = true;
          laser.visible = true;
          laser.scale.z = Math.max(0.08, hit.distance);
          hitDot.position.copy(hit.point);
          hitDot.visible = true;
          hoveredDevice = hit.object.userData.interactiveDevice;
          currentHoverKey = `dev:${hoveredDevice}`;
          lineMat.color.setHex(0x10b981);
          hitDot.material.color.setHex(0x10b981);
        }
      }

      if (!handledInteractive) {
        // Check parabolic teleport arc when pointing downward/forward
        extractControllerRay(controller);
        const arc = rayDir.y < 0.3 ? computeParabolicArc(rayOrigin, rayDir) : null;
        if (arc?.hitFloor && arc.landingPoint) {
          laser.visible = false;
          hitDot.visible = false;
          renderArcLine(arc.points);
          teleportMarker.position.set(arc.landingPoint.x, 0.02, arc.landingPoint.z);
          teleportMarker.visible = true;
          currentHoverKey = 'floor';
        } else {
          laser.visible = true;
          laser.scale.z = hit ? Math.max(0.08, hit.distance) : 3.0;
          lineMat.color.setHex(0x64748b);
          hitDot.visible = Boolean(hit);
          if (hit) {
            hitDot.position.copy(hit.point);
            hitDot.material.color.setHex(0x94a3b8);
          }
        }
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
