import * as THREE from 'three';

/**
 * Pure & reusable VR locomotion, height calibration, and room boundary helpers.
 * Keeps WebXR and Cardboard walking aligned 1:1 with the user's real head gaze
 * and realistic standing eye height (~1.62m).
 */

export const STANDING_EYE_HEIGHT = 1.62;
export const VR_WALK_BOUNDS = Object.freeze({
  minX: -1.35,
  maxX: 1.35,
  minZ: -1.55,
  maxZ: 1.65,
});

export function clampToRoomWalkBounds(x, z, bounds = VR_WALK_BOUNDS) {
  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, x)),
    z: Math.max(bounds.minZ, Math.min(bounds.maxZ, z)),
  };
}

/**
 * Compute rig Y offset so user eyes sit at realistic standing height (~1.62m)
 * even if the XR runtime falls back to 'local' space (poseY ~ 0) or seated mode.
 * If the headset already reports a realistic standing floor-tracked height (>= 1.15m),
 * returns 0 to honor the user's exact physical height.
 *
 * @param {number} headsetLocalY - HMD local Y inside cameraRig (meters)
 * @param {number} targetEyeHeight - Desired standing eye height (default 1.62m)
 * @returns {number} Offset to apply to cameraRig.position.y
 */
export function computeEyeHeightOffset(headsetLocalY, targetEyeHeight = STANDING_EYE_HEIGHT) {
  if (!Number.isFinite(headsetLocalY)) return targetEyeHeight;
  // Headset already reports real standing height from local-floor tracking
  if (headsetLocalY >= 1.15 && headsetLocalY <= 2.1) {
    return 0;
  }
  // Seated or 'local' space fallback (0.0m .. 1.14m): lift rig to realistic standing eye height
  return Number(Math.max(0, targetEyeHeight - Math.max(0, headsetLocalY)).toFixed(3));
}

/**
 * Compute world-space XZ movement delta from head forward vector + thumbstick/WASD input.
 * - moveForward > 0 moves toward where the user is looking (W / stick up)
 * - moveRight > 0 moves to the user's right (D / stick right)
 *
 * @param {THREE.Vector3} worldForward - Camera/HMD world forward direction
 * @param {{ moveForward: number, moveRight: number }} input
 * @param {number} speed - Speed in meters/second
 * @param {number} dt - Frame delta seconds
 * @returns {{ dx: number, dz: number }}
 */
export function computeHeadDirectedDelta(worldForward, { moveForward = 0, moveRight = 0 }, speed, dt) {
  if (Math.abs(moveForward) < 0.001 && Math.abs(moveRight) < 0.001) {
    return { dx: 0, dz: 0 };
  }

  // Project HMD forward onto horizontal XZ plane so looking up/down doesn't slow or invert walk
  let fx = worldForward.x;
  let fz = worldForward.z;
  const len = Math.hypot(fx, fz);
  if (len < 1e-5) {
    fx = 0;
    fz = -1;
  } else {
    fx /= len;
    fz /= len;
  }

  // Right vector = forward × up(0,1,0) = (-fz, 0, fx) in Three.js right-handed coords?
  // Check: forward = (0, 0, -1), up = (0, 1, 0) -> forward × up = (0*0 - (-1)*1, (-1)*0 - 0*0, 0*1 - 0*0) = (+1, 0, 0)!
  // So right = (-fz, 0, fx). Let's verify for forward = (1, 0, 0) (+X): right = (0, 0, +1) (+Z). Correct!
  const rx = -fz;
  const rz = fx;

  let dirX = fx * moveForward + rx * moveRight;
  let dirZ = fz * moveForward + rz * moveRight;

  const mag = Math.hypot(dirX, dirZ);
  if (mag > 1) {
    dirX /= mag;
    dirZ /= mag;
  }

  return {
    dx: dirX * speed * dt,
    dz: dirZ * speed * dt,
  };
}

/**
 * Compute exact cameraRig XZ position so the user's WORLD head position lands
 * directly on the teleport target point (compensating for any local HMD offset inside cameraRig)
 * while preserving the current calibrated rig Y height.
 *
 * @param {{ x: number, z: number }} targetPoint - World hit point on floor
 * @param {{ x: number, z: number }} headLocalOffset - HMD offset relative to cameraRig in world XZ
 * @param {number} currentRigY - Preserved vertical height offset
 * @returns {{ x: number, y: number, z: number }}
 */
export function computeTeleportRigPosition(targetPoint, headLocalOffset, currentRigY) {
  const clamped = clampToRoomWalkBounds(targetPoint.x, targetPoint.z);
  return {
    x: clamped.x - (headLocalOffset?.x || 0),
    y: currentRigY,
    z: clamped.z - (headLocalOffset?.z || 0),
  };
}

/**
 * Apply a world-space XZ step to cameraRig while clamping the user's ACTUAL world head position
 * inside the room bounds (so you cannot walk through walls even if offset inside the rig).
 */
export function applyClampedRigStep(cameraRig, headWorldPos, dx, dz, bounds = VR_WALK_BOUNDS) {
  const nextHeadX = headWorldPos.x + dx;
  const nextHeadZ = headWorldPos.z + dz;
  const clamped = clampToRoomWalkBounds(nextHeadX, nextHeadZ, bounds);
  cameraRig.position.x += clamped.x - headWorldPos.x;
  cameraRig.position.z += clamped.z - headWorldPos.z;
}

/**
 * Extract primary stick movement (X, Y) from a WebXR gamepad supporting both
 * standard 'xr-standard' mapping (axes[2], axes[3]) and legacy (axes[0], axes[1]).
 */
export function readThumbstickAxes(gamepad, deadzone = 0.18) {
  if (!gamepad || !gamepad.axes || gamepad.axes.length === 0) {
    return { x: 0, y: 0 };
  }
  const hasXrAxes = gamepad.axes.length >= 4;
  const rawX = hasXrAxes ? gamepad.axes[2] : gamepad.axes[0] || 0;
  const rawY = hasXrAxes ? gamepad.axes[3] : gamepad.axes[1] || 0;

  const x = Math.abs(rawX) > deadzone ? rawX : 0;
  const y = Math.abs(rawY) > deadzone ? rawY : 0;
  return { x, y };
}

/**
 * Compute a ballistic parabolic teleport arc from a VR controller pose
 * until it intersects the room floor (y <= floorY).
 * Makes aiming over furniture (bed/desk/chair) effortless in VR.
 *
 * @param {THREE.Vector3} origin
 * @param {THREE.Vector3} direction - Normalized ray direction
 * @param {object} [options]
 * @returns {{ points: THREE.Vector3[], hitFloor: boolean, landingPoint: { x: number, y: number, z: number } | null }}
 */
export function computeParabolicArc(
  origin,
  direction,
  {
    initialSpeed = 4.5,
    gravity = -9.8,
    steps = 24,
    stepTime = 0.045,
    floorY = 0,
    bounds = VR_WALK_BOUNDS,
  } = {}
) {
  const points = [origin.clone()];
  const vx = direction.x * initialSpeed;
  const vy = direction.y * initialSpeed;
  const vz = direction.z * initialSpeed;

  let prev = origin.clone();
  for (let i = 1; i <= steps; i++) {
    const t = i * stepTime;
    const x = origin.x + vx * t;
    const y = origin.y + vy * t + 0.5 * gravity * t * t;
    const z = origin.z + vz * t;

    if (y <= floorY) {
      // Linearly interpolate exact floor crossing between prev and current sample
      const frac = Math.max(0, Math.min(1, (prev.y - floorY) / Math.max(1e-5, prev.y - y)));
      const lx = prev.x + (x - prev.x) * frac;
      const lz = prev.z + (z - prev.z) * frac;
      const insideBounds =
        lx >= bounds.minX - 0.35 &&
        lx <= bounds.maxX + 0.35 &&
        lz >= bounds.minZ - 0.35 &&
        lz <= bounds.maxZ + 0.35;

      const clamped = clampToRoomWalkBounds(lx, lz, bounds);
      const hitPt = new THREE.Vector3(clamped.x, floorY + 0.02, clamped.z);
      points.push(hitPt);
      return {
        points,
        hitFloor: insideBounds,
        landingPoint: insideBounds ? { x: clamped.x, y: floorY, z: clamped.z } : null,
      };
    }

    const pt = new THREE.Vector3(x, y, z);
    points.push(pt);
    prev = pt;
  }

  return { points, hitFloor: false, landingPoint: null };
}
