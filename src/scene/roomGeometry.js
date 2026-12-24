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

function tagInteractiveGroup(root, deviceId, label) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.userData.interactiveDevice = deviceId;
      obj.userData.deviceLabel = label;
    }
  });
}

/**
 * Builds the architectural shell of the user's studio room (v2):
 * - Interactive animated pleated curtains (North + East windows)
 * - Interactive animated sliding balcony door
 * - Clickable physical wall light switch & wall AC remote holder
 */
export function buildRoomArchitecture(scene) {
  const group = new THREE.Group();
  group.name = 'RoomArchitecture';

  const halfW = ROOM.width / 2;
  const halfL = ROOM.length / 2;
  const H = ROOM.height;

  const floorTex = createFloorTileTexture();
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.42,
    metalness: 0.05,
  });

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

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.width, ROOM.length), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  group.add(ceiling);

  const northWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.width, H), wallMat);
  northWall.position.set(0, H / 2, -halfL);
  northWall.receiveShadow = true;
  group.add(northWall);

  const southWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.width, H), wallMat);
  southWall.position.set(0, H / 2, halfL);
  southWall.rotation.y = Math.PI;
  southWall.receiveShadow = true;
  group.add(southWall);

  const westWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.length, H), wallMat);
  westWall.position.set(-halfW, H / 2, 0);
  westWall.rotation.y = Math.PI / 2;
  westWall.receiveShadow = true;
  group.add(westWall);

  const eastWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.length, H), wallMat);
  eastWall.position.set(halfW, H / 2, 0);
  eastWall.rotation.y = -Math.PI / 2;
  eastWall.receiveShadow = true;
  group.add(eastWall);

  // Perimeter ceiling beams
  const beamH = 0.22;
  const beamD = 0.16;
  const northBeam = new THREE.Mesh(new THREE.BoxGeometry(ROOM.width, beamH, beamD), beamMat);
  northBeam.position.set(0, H - beamH / 2, -halfL + beamD / 2);
  group.add(northBeam);

  const westBeam = new THREE.Mesh(new THREE.BoxGeometry(beamD, beamH, ROOM.length), beamMat);
  westBeam.position.set(-halfW + beamD / 2, H - beamH / 2, 0);
  group.add(westBeam);

  // Baseboards
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cb, roughness: 0.7 });
  const baseNorth = new THREE.Mesh(new THREE.BoxGeometry(ROOM.width, 0.08, 0.02), baseboardMat);
  baseNorth.position.set(0, 0.04, -halfL + 0.01);
  group.add(baseNorth);

  const baseWest = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, ROOM.length), baseboardMat);
  baseWest.position.set(-halfW + 0.01, 0.04, 0);
  group.add(baseWest);

  // Dynamic Sky Panes (updated with time-of-day lighting)
  const skyPaneMat = new THREE.MeshBasicMaterial({ color: 0x9ed2ff });

  // 1. Interactive Sliding Balcony Door on North-West
  const balcony = buildBalconyDoor(skyPaneMat);
  balcony.group.position.set(-0.98, 0, -halfL + 0.03);
  group.add(balcony.group);

  // 2. Interactive Corner Windows + Animated Light-Blue Curtains
  const curtainsGroup = new THREE.Group();
  curtainsGroup.name = 'InteractiveCurtains';

  const northCurtain = buildCurtainWindow(1.45, 1.38, skyPaneMat);
  northCurtain.group.position.set(0.88, 1.48, -halfL + 0.04);
  curtainsGroup.add(northCurtain.group);

  const eastCurtain = buildCurtainWindow(1.5, 1.38, skyPaneMat);
  eastCurtain.group.rotation.y = -Math.PI / 2;
  eastCurtain.group.position.set(halfW - 0.04, 1.48, -1.05);
  curtainsGroup.add(eastCurtain.group);

  group.add(curtainsGroup);

  // 3. Entrance Door on East-South wall
  const doorGroup = buildEntranceDoor();
  doorGroup.rotation.y = -Math.PI / 2;
  doorGroup.position.set(halfW - 0.02, 0, 1.38);
  group.add(doorGroup);

  // 4. Electrical Wall Details with Interactive Light Switch & AC Remote
  const wallDetails = buildElectricalWallDetails();
  wallDetails.group.rotation.y = -Math.PI / 2;
  wallDetails.group.position.set(halfW - 0.015, 0, 0.56);
  group.add(wallDetails.group);

  // Wire conduit molding on West wall behind desk
  const conduitMat = new THREE.MeshStandardMaterial({ color: 0xe9e9e5, roughness: 0.6 });
  const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.65, 0.03), conduitMat);
  conduit.position.set(-halfW + 0.012, 1.55, 0.45);
  group.add(conduit);

  scene.add(group);

  // Smooth animation state for curtains & balcony door
  let curtainProgress = 0; // 0 = closed, 1 = open
  let balconyProgress = 0; // 0 = closed, 1 = open

  function updateEnvironment(state, dt) {
    const targetCurtain = state.environment.curtainsOpen ? 1 : 0;
    const targetBalcony = state.environment.balconyDoorOpen ? 1 : 0;
    const k = Math.min(1, dt * 5.5);

    curtainProgress += (targetCurtain - curtainProgress) * k;
    balconyProgress += (targetBalcony - balconyProgress) * k;

    northCurtain.setOpenAmount(curtainProgress);
    eastCurtain.setOpenAmount(curtainProgress);
    balcony.setOpenAmount(balconyProgress);

    // Update tiny indicator LED on the physical wall switch plate
    wallDetails.switchLedMat.emissiveIntensity = state.devices.lights.on ? 1.8 : 0.1;
  }

  return {
    group,
    skyPaneMat,
    interactiveEnvironmentGroups: {
      curtains: curtainsGroup,
      balconyDoor: balcony.slidingLeaf,
    },
    updateEnvironment,
  };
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

  // Outer aluminum frame
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.06), aluMat);
  frameTop.position.set(0, 2.15, 0);
  g.add(frameTop);

  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.15, 0.06), aluMat);
  frameLeft.position.set(-0.635, 1.075, 0);
  g.add(frameLeft);

  const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.15, 0.06), aluMat);
  frameRight.position.set(0.635, 1.075, 0);
  g.add(frameRight);

  // Full sky backdrop visible when sliding door opens!
  const skyBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 2.08), skyPaneMat);
  skyBackdrop.position.set(0, 1.06, -0.02);
  g.add(skyBackdrop);

  // Fixed left aluminum/frosted panel
  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 2.08),
    new THREE.MeshStandardMaterial({ color: 0xd0d4d9, roughness: 0.5, metalness: 0.1 })
  );
  leftPanel.position.set(-0.31, 1.06, -0.008);
  g.add(leftPanel);

  // Interactive Sliding Right Door Leaf (slides left over fixed panel when opened!)
  const slidingLeaf = new THREE.Group();
  slidingLeaf.position.set(0.31, 1.06, 0.015);

  const leafScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 2.06), screenMat);
  slidingLeaf.add(leafScreen);

  const leafStileL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.08, 0.03), aluMat);
  leafStileL.position.x = -0.29;
  slidingLeaf.add(leafStileL);

  const leafStileR = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.08, 0.03), aluMat);
  leafStileR.position.x = 0.29;
  slidingLeaf.add(leafStileR);

  const leafMidBar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.032), aluMat);
  slidingLeaf.add(leafMidBar);

  // Silver door handle on sliding leaf
  const doorHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.16, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 })
  );
  doorHandle.position.set(-0.23, 0.04, 0.024);
  slidingLeaf.add(doorHandle);

  tagInteractiveGroup(slidingLeaf, 'balconyDoor', 'ประตูระเบียง');
  g.add(slidingLeaf);

  function setOpenAmount(t) {
    // Closed: x = +0.31, Open: slides left to x = -0.25 (revealing 0.56m wide opening)
    slidingLeaf.position.x = 0.31 - t * 0.56;
  }

  return { group: g, slidingLeaf, setOpenAmount };
}

function buildCurtainWindow(width, height, skyPaneMat) {
  const g = new THREE.Group();

  // Window sky glow backdrop
  const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.06, height - 0.06), skyPaneMat);
  windowPane.position.set(0, 0, -0.02);
  g.add(windowPane);

  // Window frame trim
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.45, metalness: 0.3 });
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width, 0.035, 0.06), trimMat);
  sill.position.set(0, -height / 2 - 0.01, 0);
  g.add(sill);

  // Curtain rail
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, width + 0.12, 10), trimMat);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, height / 2 + 0.04, 0.05);
  g.add(rail);

  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0x9ab4dc,
    roughness: 0.88,
    metalness: 0.0,
  });

  // Left and right curtain halves pivoted at their outer edges so they slide/bunch smoothly!
  const halfWidth = width / 2;
  const pleatsPerSide = 6;
  const pleatWidth = halfWidth / pleatsPerSide;

  const leftHalf = new THREE.Group();
  leftHalf.position.set(-halfWidth, 0, 0);

  const rightHalf = new THREE.Group();
  rightHalf.position.set(halfWidth, 0, 0);

  for (let i = 0; i < pleatsPerSide; i++) {
    const pleatL = new THREE.Mesh(
      new THREE.CylinderGeometry(pleatWidth * 0.46, pleatWidth * 0.52, height, 8),
      curtainMat
    );
    pleatL.scale.set(1, 1, 0.48);
    pleatL.position.set((i + 0.5) * pleatWidth, 0, 0.045 + (i % 2) * 0.01);
    pleatL.castShadow = true;
    pleatL.receiveShadow = true;
    leftHalf.add(pleatL);

    const pleatR = pleatL.clone();
    pleatR.position.set(-(i + 0.5) * pleatWidth, 0, 0.045 + (i % 2) * 0.01);
    rightHalf.add(pleatR);
  }

  tagInteractiveGroup(leftHalf, 'curtains', 'ผ้าม่านหน้าต่าง');
  tagInteractiveGroup(rightHalf, 'curtains', 'ผ้าม่านหน้าต่าง');

  g.add(leftHalf, rightHalf);

  function setOpenAmount(t) {
    // Closed: scale.x = 0.98, Open: gathered tightly at sides (scale.x = 0.25)
    const sx = 0.98 - t * 0.73;
    leftHalf.scale.x = sx;
    rightHalf.scale.x = sx;
  }

  return { group: g, setOpenAmount };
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

  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.055, 0.06), darkFrameMat);
  frameTop.position.set(0, 2.04, 0);
  g.add(frameTop);

  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.05, 0.06), darkFrameMat);
  frameL.position.set(-0.46, 1.025, 0);
  g.add(frameL);

  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.05, 0.06), darkFrameMat);
  frameR.position.set(0.46, 1.025, 0);
  g.add(frameR);

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.86, 2.0, 0.04), doorMat);
  leaf.position.set(0, 1.0, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  g.add(leaf);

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

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 16), metalMat);
  knob.position.set(-0.34, 0.96, 0.055);
  g.add(knob);

  const deadbolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16), metalMat);
  deadbolt.rotation.x = Math.PI / 2;
  deadbolt.position.set(-0.34, 0.85, 0.03);
  g.add(deadbolt);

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

  const noticeMat = new THREE.MeshStandardMaterial({
    map: createNoticePaperTexture(),
    roughness: 0.9,
  });
  const notice = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.33), noticeMat);
  notice.position.set(0.08, 1.56, 0.012);
  g.add(notice);

  // Interactive Wall Light Switch Plate (toggles room lights!)
  const switchGroup = new THREE.Group();
  switchGroup.position.set(-0.05, 1.24, 0.01);
  const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.02), plasticWhite);
  switchGroup.add(switchPlate);

  const switchLedMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color(0xf59e0b),
    emissiveIntensity: 0.2,
  });
  const switchLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.012), switchLedMat);
  switchLed.position.set(0, 0.022, 0.01);
  switchGroup.add(switchLed);

  tagInteractiveGroup(switchGroup, 'lights', 'สวิตช์ไฟผนัง');
  g.add(switchGroup);

  const outletPlate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.018), plasticWhite);
  outletPlate.position.set(-0.05, 1.12, 0.01);
  g.add(outletPlate);

  // Interactive Wall-Mounted AC Remote Holder (toggles AC!)
  const remoteGroup = new THREE.Group();
  remoteGroup.position.set(0.09, 1.18, 0.018);
  const remote = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.17, 0.028), plasticWhite);
  remoteGroup.add(remote);

  const remoteLcd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.038, 0.044),
    new THREE.MeshStandardMaterial({ color: 0x9aa89b, roughness: 0.4 })
  );
  remoteLcd.position.set(0, 0.04, 0.016);
  remoteGroup.add(remoteLcd);

  tagInteractiveGroup(remoteGroup, 'ac', 'รีโมตแอร์ติดผนัง');
  g.add(remoteGroup);

  const keyHook = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.07, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 })
  );
  keyHook.position.set(-0.2, 1.23, 0.012);
  g.add(keyHook);

  return { group: g, switchLedMat };
}
