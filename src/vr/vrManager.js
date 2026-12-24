import * as THREE from 'three';

/**
 * WebXR VR Manager (Meta Quest / PCVR / WebXR Emulators).
 * Handles session lifecycle, dual controller laser pointers, direct appliance clicking,
 * Spatial HUD interaction, and floor teleportation.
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
  onNotify,
}) {
  let currentSession = null;
  let xrSupported = false;

  const raycaster = new THREE.Raycaster();
  const tempMatrix = new THREE.Matrix4();

  // Floor teleport ring indicator
  const teleportMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.2, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  teleportMarker.rotation.x = -Math.PI / 2;
  teleportMarker.position.y = 0.015;
  teleportMarker.visible = false;
  scene.add(teleportMarker);

  // Saved desktop camera transform so exiting VR restores desktop cleanly
  const savedCameraPos = new THREE.Vector3();
  const savedTarget = new THREE.Vector3();

  // Setup 2 XR Controllers with visible laser pointers
  const controllers = [0, 1].map((idx) => {
    const controller = renderer.xr.getController(idx);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -4),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
    });
    const laser = new THREE.Line(lineGeo, lineMat);
    laser.name = `ControllerLaser-${idx}`;
    laser.visible = false;
    controller.add(laser);

    controller.addEventListener('selectstart', () => handleControllerSelect(controller));
    cameraRig.add(controller);
    return { controller, laser };
  });

  function raycastFromController(controller) {
    tempMatrix.identity().extractRotation(controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
    return raycaster.intersectObjects(scene.children, true);
  }

  function handleControllerSelect(controller) {
    if (!currentSession) return;
    const hits = raycastFromController(controller);
    for (const hit of hits) {
      if (hit.object === spatialHud.screenMesh && spatialHud.group.visible) {
        const btn = spatialHud.hitTestUV(hit.uv);
        if (btn) {
          spatialHud.triggerAction(btn.id);
          return;
        }
      }
      if (hit.object.userData?.interactiveDevice) {
        onDeviceActivate(hit.object.userData.interactiveDevice);
        return;
      }
      if (hit.object.userData?.isTeleportFloor) {
        // Keep teleport inside safe room bounds
        const clampedX = Math.max(-1.25, Math.min(1.25, hit.point.x));
        const clampedZ = Math.max(-1.45, Math.min(1.55, hit.point.z));
        cameraRig.position.set(clampedX, 0, clampedZ);
        return;
      }
    }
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
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });

      savedCameraPos.copy(camera.position);
      savedTarget.copy(controls.target);

      controls.enabled = false;
      cameraRig.position.set(0.05, 0, 0.85);
      camera.position.set(0, 0, 0);

      spatialHud.setVisible(true);
      controllers.forEach(({ laser }) => {
        laser.visible = true;
      });

      session.addEventListener('end', () => {
        currentSession = null;
        teleportMarker.visible = false;
        controllers.forEach(({ laser }) => {
          laser.visible = false;
        });
        cameraRig.position.set(0, 0, 0);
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
      onNotify?.('เข้าสู่โหมด WebXR VR แล้ว — ใช้เลเซอร์กดแผงควบคุมหรือชี้ที่พื้นเพื่อเดิน', 'info');
      return true;
    } catch (err) {
      onNotify?.(`ไม่สามารถเริ่ม WebXR ได้: ${err.message}`, 'error');
      return false;
    }
  }

  function update() {
    if (!currentSession) return;
    teleportMarker.visible = false;
    let hoveredHudBtn = null;

    for (const { controller } of controllers) {
      const hits = raycastFromController(controller);
      for (const hit of hits) {
        if (hit.object === spatialHud.screenMesh && spatialHud.group.visible) {
          const btn = spatialHud.hitTestUV(hit.uv);
          if (btn) hoveredHudBtn = btn.id;
          break;
        }
        if (hit.object.userData?.interactiveDevice) {
          break;
        }
        if (hit.object.userData?.isTeleportFloor) {
          teleportMarker.position.set(
            Math.max(-1.25, Math.min(1.25, hit.point.x)),
            0.015,
            Math.max(-1.45, Math.min(1.55, hit.point.z))
          );
          teleportMarker.visible = true;
          break;
        }
      }
    }

    spatialHud.setHovered(hoveredHudBtn);
  }

  return {
    checkSupport,
    isSupported: () => xrSupported,
    isActive: () => Boolean(currentSession),
    enterVR,
    update,
  };
}
