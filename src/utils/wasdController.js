import * as THREE from 'three';
import { computeHeadDirectedDelta } from '../vr/vrLocomotion.js';

/**
 * Smooth Desktop WASD / Arrow / Q-E Free-Walk Controller integrated with OrbitControls.
 * Moves both camera.position and controls.target along the camera's horizontal gaze
 * so OrbitControls rotation and WASD navigation work together effortlessly.
 */

export const DESKTOP_BOUNDS = Object.freeze({
  minX: -2.6,
  maxX: 2.6,
  minY: 0.45,
  maxY: 2.65,
  minZ: -2.9,
  maxZ: 3.3,
});

export function createWasdController({ camera, controls, cameraAnimator, isDisabled }) {
  const pressed = new Set();
  const pendingTap = new Set();
  const forward = new THREE.Vector3();

  function normalizeKey(e) {
    // Use physical key code first so Thai keyboard layout still works seamlessly with WASD!
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        return 'forward';
      case 'KeyS':
      case 'ArrowDown':
        return 'backward';
      case 'KeyA':
      case 'ArrowLeft':
        return 'left';
      case 'KeyD':
      case 'ArrowRight':
        return 'right';
      case 'KeyE':
        return 'up';
      case 'KeyQ':
        return 'down';
      case 'ShiftLeft':
      case 'ShiftRight':
        return 'sprint';
      default:
        return null;
    }
  }

  function isEditableTarget(target) {
    if (!target) return false;
    return Boolean(target.matches?.('input, textarea, select') || target.isContentEditable);
  }

  function onKeyDown(e) {
    if (isEditableTarget(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const action = normalizeKey(e);
    if (!action) return;
    pressed.add(action);
    pendingTap.add(action);
    if (e.code.startsWith('Arrow')) {
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    const action = normalizeKey(e);
    if (action) pressed.delete(action);
  }

  function onBlur() {
    pressed.clear();
    pendingTap.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function hasAction(name) {
    return pressed.has(name) || pendingTap.has(name);
  }

  function getMovementInput({ consumeTaps = false } = {}) {
    const moveForward = (hasAction('forward') ? 1 : 0) - (hasAction('backward') ? 1 : 0);
    const moveRight = (hasAction('right') ? 1 : 0) - (hasAction('left') ? 1 : 0);
    const moveUp = (hasAction('up') ? 1 : 0) - (hasAction('down') ? 1 : 0);
    const sprint = hasAction('sprint');
    if (consumeTaps) {
      pendingTap.clear();
    }
    return { moveForward, moveRight, moveUp, sprint };
  }

  function update(dt) {
    if (isDisabled?.()) return false;
    const { moveForward, moveRight, moveUp, sprint } = getMovementInput({ consumeTaps: true });
    if (moveForward === 0 && moveRight === 0 && moveUp === 0) return false;

    cameraAnimator?.cancel();

    const speed = sprint ? 2.8 : 1.75;
    camera.getWorldDirection(forward);
    const { dx, dz } = computeHeadDirectedDelta(forward, { moveForward, moveRight }, speed, dt);
    const dy = moveUp * speed * 0.75 * dt;

    // Clamp camera within comfortable architectural exploration bounds
    const clampedX = Math.max(DESKTOP_BOUNDS.minX, Math.min(DESKTOP_BOUNDS.maxX, camera.position.x + dx));
    const clampedY = Math.max(DESKTOP_BOUNDS.minY, Math.min(DESKTOP_BOUNDS.maxY, camera.position.y + dy));
    const clampedZ = Math.max(DESKTOP_BOUNDS.minZ, Math.min(DESKTOP_BOUNDS.maxZ, camera.position.z + dz));

    const appliedDx = clampedX - camera.position.x;
    const appliedDy = clampedY - camera.position.y;
    const appliedDz = clampedZ - camera.position.z;

    camera.position.set(clampedX, clampedY, clampedZ);
    controls.target.x += appliedDx;
    controls.target.y = Math.max(0.2, Math.min(2.5, controls.target.y + appliedDy));
    controls.target.z += appliedDz;

    return true;
  }

  return {
    getMovementInput,
    update,
    isMoving: () => pressed.size > 0,
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
