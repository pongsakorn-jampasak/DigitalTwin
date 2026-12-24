import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyClampedRigStep,
  computeEyeHeightOffset,
  computeHeadDirectedDelta,
  computeParabolicArc,
  computeTeleportRigPosition,
  readThumbstickAxes,
  STANDING_EYE_HEIGHT,
  VR_WALK_BOUNDS,
} from '../../src/vr/vrLocomotion.js';

describe('vrLocomotion', () => {
  it('lifts rig to standing eye height (1.62m) when XR falls back to local space (y=0) or seated pose', () => {
    expect(computeEyeHeightOffset(0)).toBeCloseTo(STANDING_EYE_HEIGHT, 2);
    expect(computeEyeHeightOffset(0.82)).toBeCloseTo(0.8, 2);
  });

  it('preserves real standing height (offset 0) when headset reports valid floor-tracked height', () => {
    expect(computeEyeHeightOffset(1.65)).toBe(0);
    expect(computeEyeHeightOffset(1.42)).toBe(0);
  });

  it('walks strictly in horizontal gaze direction and strafes perpendicular to look direction', () => {
    // Looking toward -Z while pitched down 45 degrees
    const lookingNorthDown = new THREE.Vector3(0, -1, -1).normalize();
    const fwd = computeHeadDirectedDelta(lookingNorthDown, { moveForward: 1, moveRight: 0 }, 2, 0.5);
    expect(fwd.dx).toBeCloseTo(0, 4);
    expect(fwd.dz).toBeCloseTo(-1.0, 4);

    // Strafing right when looking -Z should move +X
    const right = computeHeadDirectedDelta(lookingNorthDown, { moveForward: 0, moveRight: 1 }, 2, 0.5);
    expect(right.dx).toBeCloseTo(1.0, 4);
    expect(right.dz).toBeCloseTo(0, 4);

    // Looking +X (east): forward -> +X, right -> +Z
    const lookingEast = new THREE.Vector3(1, 0, 0);
    const eastFwd = computeHeadDirectedDelta(lookingEast, { moveForward: 1, moveRight: 0 }, 1.5, 1);
    expect(eastFwd.dx).toBeCloseTo(1.5, 4);
    expect(eastFwd.dz).toBeCloseTo(0, 4);

    const eastRight = computeHeadDirectedDelta(lookingEast, { moveForward: 0, moveRight: 1 }, 1.5, 1);
    expect(eastRight.dx).toBeCloseTo(0, 4);
    expect(eastRight.dz).toBeCloseTo(1.5, 4);
  });

  it('compensates HMD local XZ offset and preserves rig Y height on teleport', () => {
    const nextRig = computeTeleportRigPosition(
      { x: 0.6, z: -0.8 },
      { x: 0.25, z: -0.15 },
      1.62
    );
    expect(nextRig.x).toBeCloseTo(0.35, 4);
    expect(nextRig.y).toBeCloseTo(1.62, 4);
    expect(nextRig.z).toBeCloseTo(-0.65, 4);

    // Out-of-bounds target gets clamped safely inside room walls
    const clamped = computeTeleportRigPosition({ x: 9.0, z: -9.0 }, { x: 0, z: 0 }, 1.2);
    expect(clamped.x).toBe(VR_WALK_BOUNDS.maxX);
    expect(clamped.z).toBe(VR_WALK_BOUNDS.minZ);
    expect(clamped.y).toBe(1.2);
  });

  it('clamps continuous walking inside room bounds based on actual head world position', () => {
    const rig = { position: new THREE.Vector3(0.8, 1.62, 0) };
    const headWorld = new THREE.Vector3(1.2, 1.62, 0);
    applyClampedRigStep(rig, headWorld, 0.8, 0);
    // Max head X is VR_WALK_BOUNDS.maxX (1.35), so rig should only advance by 0.15
    expect(rig.position.x).toBeCloseTo(0.95, 4);
    expect(rig.position.y).toBe(1.62);
  });

  it('reads xr-standard thumbstick axes with deadzone filtering', () => {
    expect(readThumbstickAxes({ axes: [0, 0, 0.05, -0.1] })).toEqual({ x: 0, y: 0 });
    expect(readThumbstickAxes({ axes: [0, 0, 0.75, -0.9] })).toEqual({ x: 0.75, y: -0.9 });
  });

  it('computes parabolic teleport arc landing inside room bounds over furniture', () => {
    const origin = new THREE.Vector3(0, 1.1, 0.8);
    const dir = new THREE.Vector3(0, -0.25, -1).normalize();
    const arc = computeParabolicArc(origin, dir);

    expect(arc.hitFloor).toBe(true);
    expect(arc.landingPoint).not.toBeNull();
    expect(arc.landingPoint.z).toBeLessThan(origin.z);
    expect(arc.landingPoint.z).toBeGreaterThanOrEqual(VR_WALK_BOUNDS.minZ);
    expect(arc.points.length).toBeGreaterThan(3);
  });
});
