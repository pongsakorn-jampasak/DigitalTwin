import * as THREE from 'three';
import {
  clampToRoomWalkBounds,
  computeHeadDirectedDelta,
  STANDING_EYE_HEIGHT,
} from '../vr/vrLocomotion.js';

/**
 * Desktop First-Person Mouse-Look + WASD Walk Mode at true standing eye height (1.62m).
 * Supports PointerLock for game-like free look AND falls back smoothly to drag-look
 * when PointerLock isn't active or unavailable. Press ESC or click Exit to return to OrbitControls.
 */
export function createFirstPersonController({
  camera,
  controls,
  domElement,
  wasdController,
  onStateChange,
}) {
  let active = false;
  let yaw = 0;
  let pitch = -0.04;
  let eyeHeight = STANDING_EYE_HEIGHT;
  let dragging = false;
  let lastPointer = { x: 0, y: 0 };

  const savedPos = new THREE.Vector3();
  const savedTarget = new THREE.Vector3();
  const savedQuat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const forward = new THREE.Vector3();

  function onMouseMove(e) {
    if (!active) return;
    if (document.pointerLockElement === domElement) {
      yaw -= e.movementX * 0.0022;
      pitch = Math.max(-1.35, Math.min(1.35, pitch - e.movementY * 0.0022));
    } else if (dragging) {
      const dx = e.clientX - lastPointer.x;
      const dy = e.clientY - lastPointer.y;
      lastPointer = { x: e.clientX, y: e.clientY };
      yaw -= dx * 0.0038;
      pitch = Math.max(-1.35, Math.min(1.35, pitch - dy * 0.0038));
    }
  }

  function onMouseDown(e) {
    if (!active) return;
    if (e.target !== domElement) return;
    dragging = true;
    lastPointer = { x: e.clientX, y: e.clientY };
    if (document.pointerLockElement !== domElement && domElement.requestPointerLock) {
      try {
        const maybePromise = domElement.requestPointerLock();
        if (maybePromise?.catch) maybePromise.catch(() => {});
      } catch {
        // Fallback drag-look works cleanly
      }
    }
  }

  function onMouseUp() {
    dragging = false;
  }

  function onKeyDown(e) {
    if (!active) return;
    if (e.key === 'Escape') {
      exit();
    }
  }

  function enter() {
    if (active) return;
    active = true;

    savedPos.copy(camera.position);
    savedTarget.copy(controls.target);
    savedQuat.copy(camera.quaternion);

    controls.enabled = false;
    eyeHeight = STANDING_EYE_HEIGHT;
    camera.position.set(0.1, eyeHeight, 1.05);
    yaw = 0.08;
    pitch = -0.05;
    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);

    window.addEventListener('mousemove', onMouseMove);
    domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown);

    onStateChange?.(true);
  }

  function exit() {
    if (!active) return;
    active = false;
    dragging = false;

    if (document.pointerLockElement === domElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {}
    }

    window.removeEventListener('mousemove', onMouseMove);
    domElement.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('keydown', onKeyDown);

    camera.position.copy(savedPos);
    camera.quaternion.copy(savedQuat);
    controls.target.copy(savedTarget);
    controls.enabled = true;
    controls.update();

    onStateChange?.(false);
  }

  function update(dt) {
    if (!active) return false;

    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);

    if (wasdController) {
      const input = wasdController.getMovementInput({ consumeTaps: true });
      if (input.moveForward !== 0 || input.moveRight !== 0) {
        camera.getWorldDirection(forward);
        const speed = input.sprint ? 2.5 : 1.65;
        const { dx, dz } = computeHeadDirectedDelta(forward, input, speed, dt);
        const clamped = clampToRoomWalkBounds(camera.position.x + dx, camera.position.z + dz);
        camera.position.x = clamped.x;
        camera.position.z = clamped.z;
      }
      if (input.moveUp !== 0) {
        eyeHeight = Math.max(0.85, Math.min(2.2, eyeHeight + input.moveUp * 0.9 * dt));
        camera.position.y = eyeHeight;
      }
    }

    return true;
  }

  return {
    enter,
    exit,
    toggle() {
      if (active) exit();
      else enter();
    },
    isActive: () => active,
    update,
  };
}
