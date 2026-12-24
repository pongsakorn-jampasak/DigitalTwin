import * as THREE from 'three';
import {
  createFloorTileTexture,
  createNoticePaperTexture,
  createWoodTexture,
} from './textures.js';

export const ROOM = Object.freeze({
  width: 3.6, // X: -1.8 .. +1.8
  length: 4.2, // Z: -2.1 .. +2.1
  height: 2.8, // Y: 0 .. 2.8
});

/**
 * Builds the architectural shell of the user's studio room:
 * - Tiled floor & cream painted walls (inward-facing FrontSide so Dollhouse Overview
 *   stays unobstructed while inside/VR views are 100% solid)
 * - Perimeter concrete ceiling beams
 * - Corner windows with pleated light-blue curtains & dynamic sky window panes
 * - Sliding aluminum balcony door with mesh screen
 * - 6-panel entrance door, electrical breaker box, switches, yellow notice sheet, AC remote holder
 */
export function buildRoomArchitecture(scene) {
  const group = new THREE.Group();
  group.name = 'RoomArchitecture';

  const halfW = ROOM.width / 2;
  const halfL = ROOM.length / 2;
  const H = ROOM.height;

  // Materials
  const floorTex = createFloorTileTexture();
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.42,
    metalness: 0.05,
  });

  // Inward-facing wall material allows unobstructed exterior overview orbiting
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf1efe7,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.FrontSide,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xf6f6f2,
    roughness: 0.92,
    side: THREE.FrontSide,
  });

  const beamMat = new THREE.MeshStandardMaterial({
    color: 0xeae8df,
    roughness: 0.85,
  });

  // Floor (tagged for VR teleport)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.width, ROOM.length), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.name = 'RoomFloor';
  floor.userData.isTeleportFloor = true;
  group.add(floor);

  // Ceiling (faces downward)
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.width, ROOM.length), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  group.add(ceiling);

  // 4 Walls (all oriented inward so exterior cameras see cleanly into the room)
  // North wall (Z = -halfL, faces +Z)
  const northWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.width, H), wallMat);
  northWall.position.set(0, H / 2, -halfL);
  northWall.receiveShadow = true;
  group.add(northWall);

  // South wall (Z = +halfL, faces -Z)
  const southWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.width, H), wallMat);
  southWall.position.set(0, H / 2, halfL);
  southWall.rotation.y = Math.PI;
  southWall.receiveShadow = true;
  group.add(southWall);

  // West wall (X = -halfW, faces +X) — Desk & Kitchenette wall
  const westWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.length, H), wallMat);
  westWall.position.set(-halfW, H / 2, 0);
  westWall.rotation.y = Math.PI / 2;
  westWall.receiveShadow = true;
  group.add(westWall);

  // East wall (X = +halfW, faces -X) — Entrance door & Bed corner window
  const eastWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.length, H), wallMat);
  eastWall.position.set(halfW, H / 2, 0);
  eastWall.rotation.y = -Math.PI / 2;
  eastWall.receiveShadow = true;
  group.add(eastWall);

  // Concrete perimeter ceiling beams (visible in frames 10, 12, 14)
  const beamH = 0.22;
  const beamD = 0.16;
  const northBeam = new THREE.Mesh(new THREE.BoxGeometry(ROOM.width, beamH, beamD), beamMat);
  northBeam.position.set(0, H - beamH / 2, -halfL + beamD / 2);
  group.add(northBeam);

  const westBeam = new THREE.Mesh(new THREE.BoxGeometry(beamD, beamH, ROOM.length), beamMat);
  westBeam.position.set(-halfW + beamD / 2, H - beamH / 2, 0);
  group.add(westBeam);

  // Baseboards along floor perimeter
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cb, roughness: 0.7 });
  const baseNorth = new THREE.Mesh(new THREE.BoxGeometry(ROOM.width, 0.08, 0.02), baseboardMat);
  baseNorth.position.set(0, 0.04, -halfL + 0.01);
  group.add(baseNorth);

  const baseWest = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, ROOM.length), baseboardMat);
  baseWest.position.set(-halfW + 0.01, 0.04, 0);
  group.add(baseWest);

  // Dynamic Sky Panes (updated with time-of-day lighting)
  const skyPaneMat = new THREE.MeshBasicMaterial({ color: 0x9ed2ff });

  // 1. Sliding Balcony Door on North-West (frames 2, 8, 12)
  const balconyGroup = buildBalconyDoor(skyPaneMat);
  balconyGroup.position.set(-0.98, 0, -halfL + 0.03);
  group.add(balconyGroup);

  // 2. Window #1 with Light-Blue Pleated Curtain on North-East (under AC, frames 1, 9, 13)
  const northCurtain = buildCurtainWindow(1.45, 1.38, skyPaneMat);
  northCurtain.position.set(0.88, 1.48, -halfL + 0.04);
  group.add(northCurtain);

  // 3. Window #2 with Light-Blue Pleated Curtain on East-North (beside bed, frames 9, 14)
  const eastCurtain = buildCurtainWindow(1.5, 1.38, skyPaneMat);
  eastCurtain.rotation.y = -Math.PI / 2;
  eastCurtain.position.set(halfW - 0.04, 1.48, -1.05);
  group.add(eastCurtain);

  // 4. Entrance Door on East-South wall (frames 4, 14)
  const doorGroup = buildEntranceDoor();
  doorGroup.rotation.y = -Math.PI / 2;
  doorGroup.position.set(halfW - 0.02, 0, 1.38);
  group.add(doorGroup);

  // 5. Electrical Switches, Breaker Box, Yellow Notice Paper & AC Remote Holder (frame 4)
  const wallDetails = buildElectricalWallDetails();
  wallDetails.rotation.y = -Math.PI / 2;
  wallDetails.position.set(halfW - 0.015, 0, 0.56);
  group.add(wallDetails);

  // Wire conduit molding on West wall behind desk (frame 5)
  const conduitMat = new THREE.MeshStandardMaterial({ color: 0xe9e9e5, roughness: 0.6 });
  const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.65, 0.03), conduitMat);
  conduit.position.set(-halfW + 0.012, 1.55, 0.45);
  group.add(conduit);

  scene.add(group);
  return { group, skyPaneMat };
}

function buildBalconyDoor(skyPaneMat) {
  const g = new THREE.Group();
  const aluMat = new THREE.MeshStandardMaterial({
    color: 0xb9bec5,
    metalness: 0.55,
    roughness: 0.38,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x3b3430,
    roughness: 0.9,
    transparent: true,
    opacity: 0.72,
  });

  // Outer aluminum frame (1.28m W x 2.15m H)
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.06), aluMat);
  frameTop.position.set(0, 2.15, 0);
  g.add(frameTop);

  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.15, 0.06), aluMat);
  frameLeft.position.set(-0.635, 1.075, 0);
  g.add(frameLeft);

  const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.15, 0.06), aluMat);
  frameRight.position.set(0.635, 1.075, 0);
  g.add(frameRight);

  const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.12, 0.05), aluMat);
  mullion.position.set(0, 1.06, 0.01);
  g.add(mullion);

  // Left frosted/translucent aluminum panel
  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 2.08),
    new THREE.MeshStandardMaterial({ color: 0xd0d4d9, roughness: 0.5, metalness: 0.1 })
  );
  leftPanel.position.set(-0.32, 1.06, -0.01);
  g.add(leftPanel);

  // Right sky glass + dark mesh screen
  const rightSky = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 2.08), skyPaneMat);
  rightSky.position.set(0.32, 1.06, -0.015);
  g.add(rightSky);

  const rightScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 2.08), screenMat);
  rightScreen.position.set(0.32, 1.06, 0.005);
  g.add(rightScreen);

  // Horizontal mid-bar
  const midBar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.03, 0.05), aluMat);
  midBar.position.set(0, 1.08, 0.015);
  g.add(midBar);

  return g;
}

function buildCurtainWindow(width, height, skyPaneMat) {
  const g = new THREE.Group();

  // Window sky glow backdrop
  const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.08, height - 0.06), skyPaneMat);
  windowPane.position.set(0, 0, -0.02);
  g.add(windowPane);

  // Curtain rail
  const railMat = new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 0.5, roughness: 0.4 });
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, width + 0.12, 10), railMat);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, height / 2 + 0.04, 0.05);
  g.add(rail);

  // Pleated light-blue curtains matching frames 1, 9, 13, 14
  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0x9ab4dc,
    roughness: 0.88,
    metalness: 0.0,
  });

  const pleatCount = 12;
  const pleatWidth = width / pleatCount;
  for (let i = 0; i < pleatCount; i++) {
    // Slight parting gap in the very center so sky light peeks through
    const offset = i < pleatCount / 2 ? -0.025 : 0.025;
    const x = -width / 2 + (i + 0.5) * pleatWidth + offset;
    const pleat = new THREE.Mesh(
      new THREE.CylinderGeometry(pleatWidth * 0.46, pleatWidth * 0.52, height, 8),
      curtainMat
    );
    pleat.scale.set(1, 1, 0.48);
    pleat.position.set(x, 0, 0.045 + (i % 2) * 0.01);
    pleat.castShadow = true;
    pleat.receiveShadow = true;
    g.add(pleat);
  }

  return g;
}

function buildEntranceDoor() {
  const g = new THREE.Group();
  const darkFrameMat = new THREE.MeshStandardMaterial({ color: 0x3f2a1d, roughness: 0.72 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xe9e4d9, roughness: 0.65 });
  const panelBorderMat = new THREE.MeshStandardMaterial({ color: 0xdcd5c6, roughness: 0.7 });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.8,
    roughness: 0.25,
  });

  // Door frame (0.90m W x 2.04m H)
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.055, 0.06), darkFrameMat);
  frameTop.position.set(0, 2.04, 0);
  g.add(frameTop);

  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.05, 0.06), darkFrameMat);
  frameL.position.set(-0.46, 1.025, 0);
  g.add(frameL);

  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.05, 0.06), darkFrameMat);
  frameR.position.set(0.46, 1.025, 0);
  g.add(frameR);

  // Door leaf
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.86, 2.0, 0.04), doorMat);
  leaf.position.set(0, 1.0, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  g.add(leaf);

  // 6 Classic recessed/raised panels (matching frame 4)
  const rows = [1.76, 1.18, 0.48];
  const rowHeights = [0.24, 0.56, 0.52];
  rows.forEach((y, rIdx) => {
    [-0.2, 0.2].forEach((x) => {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, rowHeights[rIdx], 0.015),
        panelBorderMat
      );
      panel.position.set(x, y, 0.022);
      g.add(panel);
    });
  });

  // Silver knob & deadbolt on left side (facing inside)
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 16), metalMat);
  knob.position.set(-0.34, 0.96, 0.055);
  g.add(knob);

  const deadbolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16), metalMat);
  deadbolt.rotation.x = Math.PI / 2;
  deadbolt.position.set(-0.34, 0.85, 0.03);
  g.add(deadbolt);

  // Peephole
  const peephole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 0.015, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
  );
  peephole.rotation.x = Math.PI / 2;
  peephole.position.set(0, 1.52, 0.025);
  g.add(peephole);

  return g;
}

function buildElectricalWallDetails() {
  const g = new THREE.Group();
  const plasticWhite = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5 });
  const breakerWood = new THREE.MeshStandardMaterial({
    map: createWoodTexture('#d7d2c8', '#b8b2a6'),
    roughness: 0.8,
  });

  // Breaker box top (frame 4)
  const breakerBoard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.02), breakerWood);
  breakerBoard.position.set(-0.08, 1.95, 0.01);
  g.add(breakerBoard);

  const breakerUnit = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.045), plasticWhite);
  breakerUnit.position.set(-0.14, 1.96, 0.03);
  g.add(breakerUnit);

  const breakerUnit2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.12, 0.045),
    new THREE.MeshStandardMaterial({ color: 0xe3dc9b, roughness: 0.6 })
  );
  breakerUnit2.position.set(-0.01, 1.96, 0.03);
  g.add(breakerUnit2);

  // Yellow notice paper (frame 4)
  const noticeMat = new THREE.MeshStandardMaterial({
    map: createNoticePaperTexture(),
    roughness: 0.9,
  });
  const notice = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.33), noticeMat);
  notice.position.set(0.08, 1.56, 0.012);
  g.add(notice);

  // Light switch plate & power outlet
  const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.018), plasticWhite);
  switchPlate.position.set(-0.05, 1.24, 0.01);
  g.add(switchPlate);

  const outletPlate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.018), plasticWhite);
  outletPlate.position.set(-0.05, 1.12, 0.01);
  g.add(outletPlate);

  // Wall-mounted AC Remote Holder
  const remote = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.16, 0.025), plasticWhite);
  remote.position.set(0.09, 1.18, 0.018);
  g.add(remote);

  const remoteLcd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.036, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x9aa89b, roughness: 0.4 })
  );
  remoteLcd.position.set(0.09, 1.22, 0.032);
  g.add(remoteLcd);

  // Cute yellow key hook
  const keyHook = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.07, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 })
  );
  keyHook.position.set(-0.2, 1.23, 0.012);
  g.add(keyHook);

  return g;
}
