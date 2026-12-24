import * as THREE from 'three';
import {
  createLaptopScreenTexture,
  createSpaceBedsheetTexture,
  createWoodTexture,
} from './textures.js';
import { ROOM } from './roomGeometry.js';

/**
 * Builds all room furniture faithfully matching the user's 46s room tour video:
 * 1. Black wrought-iron bed with navy space-print sheet, blue pillow & dark blanket
 * 2. Metal clothes drying rack with draped grey hoodie & shirts in front of balcony door
 * 3. Green 4-tier slotted-angle metal shelf
 * 4. Wooden study desk with orange mat, black gaming laptop (glowing code), & black chair
 * 5. Wooden microwave cabinet with white microwave, mini rice cooker & condiment bottles
 * 6. Dark grey-blue mini fridge with clear-domed white dish rack
 * 7. Light wood 2-door wardrobe + stacked pink-capped water packs & cleaning supplies
 */
export function buildRoomFurniture(scene) {
  const group = new THREE.Group();
  group.name = 'RoomFurniture';

  const halfW = ROOM.width / 2;
  const halfL = ROOM.length / 2;

  const warmWoodMat = new THREE.MeshStandardMaterial({
    map: createWoodTexture('#c2915c', '#9c6e3b'),
    roughness: 0.68,
  });
  const lightWoodMat = new THREE.MeshStandardMaterial({
    map: createWoodTexture('#cfa36e', '#b18450'),
    roughness: 0.62,
  });

  // 1. Bed tucked into the North-East corner (frames 1, 9)
  const bed = buildBed();
  bed.position.set(halfW - 0.68, 0, -halfL + 1.08);
  group.add(bed);

  // 2. Clothes drying rack in front of balcony door (frames 2, 8)
  const clothesRack = buildClothesRack();
  clothesRack.position.set(-0.78, 0, -halfL + 0.68);
  group.add(clothesRack);

  // 3. Green 4-tier slotted metal shelf on West-South wall (frames 5, 15)
  const greenShelf = buildGreenMetalShelf();
  greenShelf.position.set(-halfW + 0.34, 0, 1.48);
  group.add(greenShelf);

  // 4. Study Desk + Laptop + Office Chair on West wall (frames 5, 15)
  const deskSetup = buildStudyDesk(warmWoodMat);
  deskSetup.position.set(-halfW + 0.36, 0, 0.38);
  group.add(deskSetup);

  // 5. Microwave Cabinet + White Microwave + Mini Rice Cooker (frames 3, 6, 15)
  const microwaveStation = buildMicrowaveStation(warmWoodMat);
  microwaveStation.position.set(-halfW + 0.34, 0, -0.58);
  group.add(microwaveStation);

  // 6. Mini Fridge + Clear-Domed White Dish Rack (frames 3, 6, 15)
  const fridgeStation = buildMiniFridgeStation();
  fridgeStation.position.set(-halfW + 0.32, 0, -1.24);
  group.add(fridgeStation);

  // 7. Tall 2-Door Light-Wood Wardrobe on South wall (frames 7, 15)
  const wardrobe = buildWardrobe(lightWoodMat);
  wardrobe.position.set(-0.75, 0, halfL - 0.32);
  group.add(wardrobe);

  // 8. Stacked Pink-Capped Water Packs + Tote Bag + Cleaning Supplies beside wardrobe (frame 7)
  const waterCorner = buildWaterBottleCorner();
  waterCorner.position.set(0.32, 0, halfL - 0.32);
  group.add(waterCorner);

  scene.add(group);
  return { group };
}

function buildBed() {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1c1e24,
    metalness: 0.65,
    roughness: 0.38,
  });
  const sheetMat = new THREE.MeshStandardMaterial({
    map: createSpaceBedsheetTexture(),
    roughness: 0.9,
  });
  const blanketMat = new THREE.MeshStandardMaterial({
    color: 0x111a3b,
    roughness: 0.94,
  });
  const pillowMat = new THREE.MeshStandardMaterial({
    color: 0x2b5ab8,
    roughness: 0.88,
  });

  // Mattress & frame (1.22m W x 1.96m L)
  const frameBase = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 2.02), metalMat);
  frameBase.position.set(0, 0.28, 0);
  frameBase.castShadow = true;
  frameBase.receiveShadow = true;
  g.add(frameBase);

  // 4 Legs
  [
    [-0.59, -0.97],
    [0.59, -0.97],
    [-0.59, 0.97],
    [0.59, 0.97],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.35, 10), metalMat);
    leg.position.set(lx, 0.175, lz);
    g.add(leg);
  });

  // Curved iron headboard at Z = -0.98 (matching frames 1 & 9)
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.92, 10), metalMat);
  postL.position.set(-0.6, 0.56, -0.99);
  g.add(postL);
  const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.92, 10), metalMat);
  postR.position.set(0.6, 0.56, -0.99);
  g.add(postR);

  // Arched headboard rail
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.6, 0.86, -0.99),
    new THREE.Vector3(0, 1.04, -0.99),
    new THREE.Vector3(0.6, 0.86, -0.99),
  ]);
  const archMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 20, 0.018, 8, false), metalMat);
  g.add(archMesh);

  const lowerArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.6, 0.72, -0.99),
    new THREE.Vector3(0, 0.88, -0.99),
    new THREE.Vector3(0.6, 0.72, -0.99),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(lowerArchCurve, 20, 0.012, 8, false), metalMat));

  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.55, 8), metalMat);
    bar.position.set(i * 0.22, 0.62, -0.99);
    g.add(bar);
  }

  // Mattress
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 1.94), sheetMat);
  mattress.position.set(0, 0.44, 0);
  mattress.castShadow = true;
  mattress.receiveShadow = true;
  g.add(mattress);

  // Dark navy crumpled blanket over lower two-thirds
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 1.24), blanketMat);
  blanket.position.set(0, 0.56, 0.24);
  blanket.castShadow = true;
  g.add(blanket);

  // Blue pillow at headboard
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.34), pillowMat);
  pillow.position.set(0.08, 0.59, -0.7);
  pillow.rotation.y = 0.08;
  pillow.castShadow = true;
  g.add(pillow);

  return g;
}

function buildClothesRack() {
  const g = new THREE.Group();
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.82,
    roughness: 0.24,
  });

  // Base rails
  const baseL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.54, 8), chromeMat);
  baseL.rotation.x = Math.PI / 2;
  baseL.position.set(-0.46, 0.03, 0);
  g.add(baseL);

  const baseR = baseL.clone();
  baseR.position.x = 0.46;
  g.add(baseR);

  // Vertical posts
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.38, 8), chromeMat);
  postL.position.set(-0.46, 0.72, 0);
  g.add(postL);
  const postR = postL.clone();
  postR.position.x = 0.46;
  g.add(postR);

  // Top hanging bar
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.96, 8), chromeMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, 1.4, 0);
  g.add(topBar);

  // Hanging shirts/hoodie (matching grey hoodie + black + white shirts in frames 2 & 8)
  const clothes = [
    { x: -0.26, w: 0.34, h: 0.68, d: 0.14, color: 0xcfd4dc },
    { x: -0.02, w: 0.12, h: 0.62, d: 0.42, color: 0x1e222a },
    { x: 0.14, w: 0.1, h: 0.58, d: 0.4, color: 0xf1f5f9 },
    { x: 0.28, w: 0.11, h: 0.6, d: 0.4, color: 0x334155 },
  ];
  for (const item of clothes) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(item.w, item.h, item.d),
      new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.9 })
    );
    mesh.position.set(item.x, 1.05, 0);
    mesh.castShadow = true;
    g.add(mesh);
  }

  return g;
}

function buildGreenMetalShelf() {
  const g = new THREE.Group();
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x7ea689,
    roughness: 0.52,
    metalness: 0.28,
  });

  const w = 0.56;
  const d = 0.76;
  const h = 1.42;

  // 4 corner angle posts
  [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [-w / 2, d / 2],
    [w / 2, d / 2],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, h, 0.03), greenMat);
    post.position.set(px, h / 2, pz);
    post.castShadow = true;
    g.add(post);
  });

  // 4 shelves
  [0.12, 0.54, 0.96, 1.36].forEach((sy) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(w, 0.028, d), greenMat);
    shelf.position.set(0, sy, 0);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    g.add(shelf);
  });

  // Clutter props matching frame 5 (red snack pack, blue tissue box, hanging white pouch)
  const redPack = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.22, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6 })
  );
  redPack.position.set(0, 1.48, 0.16);
  g.add(redPack);

  const tissueBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.08, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.5 })
  );
  tissueBox.position.set(0.05, 1.41, -0.18);
  g.add(tissueBox);

  const hangingBag = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xd8dce6, roughness: 0.85 })
  );
  hangingBag.scale.set(0.85, 1.35, 0.85);
  hangingBag.position.set(0.3, 1.06, -0.34);
  g.add(hangingBag);

  return g;
}

function buildStudyDesk(woodMat) {
  const g = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e222b, metalness: 0.4, roughness: 0.5 });

  // Desk top (0.64m D x 1.18m L along Z, height 0.74m)
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.036, 1.18), woodMat);
  top.position.set(0, 0.74, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Side panels
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.72, 0.035), woodMat);
  sideL.position.set(0, 0.36, -0.55);
  sideL.castShadow = true;
  g.add(sideL);

  const sideR = sideL.clone();
  sideR.position.z = 0.55;
  g.add(sideR);

  // Orange desk mat (visible in frames 5 & 15)
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.005, 0.56),
    new THREE.MeshStandardMaterial({ color: 0xd96831, roughness: 0.85 })
  );
  mat.position.set(0.05, 0.76, -0.12);
  g.add(mat);

  // Black Gaming Laptop with glowing code screen (frame 5)
  const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.016, 0.36), darkMetal);
  laptopBase.position.set(-0.02, 0.77, 0.16);
  laptopBase.rotation.y = 0.14;
  laptopBase.castShadow = true;
  g.add(laptopBase);

  const screenGroup = new THREE.Group();
  screenGroup.position.set(-0.14, 0.775, 0.16);
  screenGroup.rotation.y = 0.14;
  screenGroup.rotation.z = 0.22;

  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.24, 0.36), darkMetal);
  lid.position.set(0, 0.12, 0);
  screenGroup.add(lid);

  const screenTex = createLaptopScreenTexture();
  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(0.33, 0.21),
    new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.75,
      roughness: 0.25,
    })
  );
  display.rotation.y = Math.PI / 2;
  display.position.set(0.008, 0.12, 0);
  screenGroup.add(display);
  g.add(screenGroup);

  // Black Office Chair in front of desk (facing West / -X)
  const chair = new THREE.Group();
  chair.position.set(0.56, 0, 0.08);

  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.82 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.46), seatMat);
  seat.position.set(0, 0.46, 0);
  seat.castShadow = true;
  chair.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.44), seatMat);
  backrest.position.set(0.21, 0.76, 0);
  backrest.rotation.z = -0.1;
  backrest.castShadow = true;
  chair.add(backrest);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.36, 10), darkMetal);
  stem.position.set(0, 0.25, 0);
  chair.add(stem);

  // 5-star caster base
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.03), darkMetal);
    leg.position.set(Math.cos(angle) * 0.13, 0.06, Math.sin(angle) * 0.13);
    leg.rotation.y = -angle;
    chair.add(leg);
  }
  g.add(chair);

  return g;
}

function buildMicrowaveStation(woodMat) {
  const g = new THREE.Group();

  // Wooden cabinet (0.56m D x 0.62m W x 0.72m H)
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.62), woodMat);
  cab.position.set(0, 0.36, 0);
  cab.castShadow = true;
  cab.receiveShadow = true;
  g.add(cab);

  // White Microwave (frames 3, 6)
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f2f5, roughness: 0.38 });
  const mw = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.46), whiteMat);
  mw.position.set(-0.06, 0.86, -0.05);
  mw.castShadow = true;
  g.add(mw);

  // Dark glass microwave door facing +X
  const mwDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.2, metalness: 0.3 })
  );
  mwDoor.rotation.y = Math.PI / 2;
  mwDoor.position.set(0.122, 0.86, -0.09);
  g.add(mwDoor);

  // Blue cloth mat on top of microwave + condiment bottles
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.01, 0.44),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.9 })
  );
  cloth.position.set(-0.06, 1.005, -0.05);
  g.add(cloth);

  const bottleColors = [0xd97706, 0xdc2626, 0x38bdf8];
  bottleColors.forEach((c, i) => {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.028, 0.18 + (i % 2) * 0.05, 10),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, transparent: true, opacity: 0.88 })
    );
    bottle.position.set(-0.1, 1.1, -0.16 + i * 0.075);
    g.add(bottle);
  });

  // White Mini Rice Cooker in front (frames 3, 6)
  const cooker = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.09, 0.16, 16), whiteMat);
  cooker.position.set(0.14, 0.8, 0.15);
  cooker.castShadow = true;
  g.add(cooker);

  return g;
}

function buildMiniFridgeStation() {
  const g = new THREE.Group();

  // Dark grey-blue mini fridge (frames 3, 6, 15)
  const fridgeMat = new THREE.MeshStandardMaterial({
    color: 0x455061,
    roughness: 0.35,
    metalness: 0.35,
  });
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.86, 0.52), fridgeMat);
  fridge.position.set(0, 0.43, 0);
  fridge.castShadow = true;
  fridge.receiveShadow = true;
  g.add(fridge);

  // White Dish Rack with Clear Dome Cover on top (frames 3, 6)
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.08, 0.46),
    new THREE.MeshStandardMaterial({ color: 0xeff2f6, roughness: 0.5 })
  );
  tray.position.set(0, 0.9, 0);
  g.add(tray);

  const dome = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.24, 0.44),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.18,
      transmission: 0.65,
      transparent: true,
      opacity: 0.45,
    })
  );
  dome.position.set(0, 1.06, 0);
  g.add(dome);

  return g;
}

function buildWardrobe(lightWoodMat) {
  const g = new THREE.Group();
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.82,
    roughness: 0.25,
  });

  // Main carcass (1.12m W x 2.02m H x 0.54m D)
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.02, 0.54), lightWoodMat);
  body.position.set(0, 1.01, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Center door seam (faces -Z into room)
  const seam = new THREE.Mesh(
    new THREE.BoxGeometry(0.008, 1.62, 0.01),
    new THREE.MeshStandardMaterial({ color: 0x6b4c2e })
  );
  seam.position.set(0, 1.2, -0.272);
  g.add(seam);

  // Drawer seam at bottom
  const drawerSeam = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.008, 0.01),
    new THREE.MeshStandardMaterial({ color: 0x6b4c2e })
  );
  drawerSeam.position.set(0, 0.36, -0.272);
  g.add(drawerSeam);

  // Two vertical silver handles on doors
  [-0.06, 0.06].forEach((hx) => {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.22, 0.025), handleMat);
    handle.position.set(hx, 1.15, -0.285);
    g.add(handle);
  });

  // Bottom drawer handle
  const bottomHandle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.025), handleMat);
  bottomHandle.position.set(0, 0.2, -0.285);
  g.add(bottomHandle);

  return g;
}

function buildWaterBottleCorner() {
  const g = new THREE.Group();
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.25,
    transparent: true,
    opacity: 0.65,
  });
  const pinkCapMat = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.4 });

  // 2x2 stacked packs of pink-capped bottled water (frame 7)
  const packs = [
    [-0.18, 0.16],
    [0.24, 0.16],
    [-0.18, 0.48],
    [0.24, 0.48],
  ];
  for (const [px, py] of packs) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.26), wrapMat);
    pack.position.set(px, py, 0);
    pack.castShadow = true;
    g.add(pack);

    // Pink caps row on top
    for (let cx = -0.11; cx <= 0.12; cx += 0.11) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.025, 8), pinkCapMat);
      cap.position.set(px + cx, py + 0.155, 0);
      g.add(cap);
    }
  }

  // White canvas tote bag resting on water packs (frame 7)
  const tote = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.26, 0.09),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 })
  );
  tote.position.set(0.02, 0.64, -0.14);
  tote.rotation.x = -0.15;
  g.add(tote);

  // Pink detergent jug on floor
  const jug = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.24, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.4 })
  );
  jug.position.set(-0.34, 0.12, -0.28);
  g.add(jug);

  return g;
}
