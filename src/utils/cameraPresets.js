import * as THREE from 'three';

/**
 * Curated architectural camera presets aligned to the 3.6m x 4.2m x 2.8m studio room.
 */
export const CAMERA_PRESETS = Object.freeze({
  overview: {
    label: 'ทั้งห้อง',
    position: new THREE.Vector3(1.38, 2.22, 1.88),
    target: new THREE.Vector3(-0.32, 0.96, -0.45),
  },
  desk: {
    label: 'โต๊ะทำงาน',
    position: new THREE.Vector3(0.65, 1.48, 0.85),
    target: new THREE.Vector3(-1.45, 0.92, -0.15),
  },
  bed: {
    label: 'เตียง/แอร์',
    position: new THREE.Vector3(-0.75, 1.55, 0.75),
    target: new THREE.Vector3(0.85, 1.15, -1.45),
  },
  door: {
    label: 'ประตู',
    position: new THREE.Vector3(-0.7, 1.45, -0.45),
    target: new THREE.Vector3(1.55, 1.12, 0.98),
  },
});

export function createCameraAnimator(camera, controls) {
  let active = false;
  let elapsed = 0;
  const duration = 0.65;
  const startPos = new THREE.Vector3();
  const startTarget = new THREE.Vector3();
  const endPos = new THREE.Vector3();
  const endTarget = new THREE.Vector3();

  return {
    flyTo(presetKey) {
      const preset = CAMERA_PRESETS[presetKey];
      if (!preset) return;
      startPos.copy(camera.position);
      startTarget.copy(controls.target);
      endPos.copy(preset.position);
      endTarget.copy(preset.target);
      elapsed = 0;
      active = true;
    },

    cancel() {
      active = false;
    },

    update(dt) {
      if (!active) return;
      elapsed += dt;
      const t = Math.min(1, elapsed / duration);
      // Smooth cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(startPos, endPos, ease);
      controls.target.lerpVectors(startTarget, endTarget, ease);
      if (t >= 1) {
        active = false;
      }
    },
  };
}
