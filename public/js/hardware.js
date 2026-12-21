import * as THREE from 'three';
import {
  createBrushedMetalTexture,
  createAluminumExtrusionTexture,
  createConveyorBeltTextures,
  createWorkshopFloorTexture,
  createArduinoTexture,
  createHX711Texture,
  createCrateLabelTexture,
  createHoneycombTexture
} from './textures.js';

// Real metric dimensions from the report (1 unit = 1 meter):
// Overall prototype: 1.20m (L) x 0.40m (W) x 0.45m (H)
// Main conveyor belt: 1.00m (L) x 0.15m (W), top surface at y = 0.24m
export const MACHINE = {
  BELT_X0: -0.50,
  BELT_X1: 0.50,
  BELT_LEN: 1.00,
  BELT_W: 0.15,
  BELT_Y: 0.24,
  CAM_X: -0.22,
  HOPPER_X: -0.45,
  STATIONS: [
    { id: 'L1', x: 0.10, side: -1, color: '#0284c7', label: 'Tôm sú' },
    { id: 'R1', x: 0.10, side: 1,  color: '#059669', label: 'Tôm thẻ' },
    { id: 'L2', x: 0.34, side: -1, color: '#d97706', label: 'Tôm càng xanh' },
    { id: 'R2', x: 0.34, side: 1,  color: '#dc2626', label: 'Lỗi / Chết' }
  ]
};

function tagPart(obj, info) {
  obj.traverse(child => {
    if (child.isMesh) child.userData.partInfo = info;
  });
  return obj;
}

function addCable(parent, points, radius, color) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 24, radius, 8, false);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.08 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildWorkshopEnvironment(scene) {
  const floorTex = createWorkshopFloorTexture();
  const brushedTex = createBrushedMetalTexture();

  // Workshop tiled concrete floor at y = -0.82m (under the stainless workbench)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62, metalness: 0.06 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.82;
  floor.receiveShadow = true;
  scene.add(floor);

  // Subtle backdrop studio walls (clean seafood-lab room)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6ebef, roughness: 0.88, metalness: 0.0 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 6), wallMat);
  backWall.position.set(0, 2.18, -3.2);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Hygiene ceramic wainscoting lower wall band
  const dado = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 1.35),
    new THREE.MeshStandardMaterial({ color: 0xd4dde3, roughness: 0.45, metalness: 0.05 })
  );
  dado.position.set(0, -0.145, -3.19);
  dado.receiveShadow = true;
  scene.add(dado);

  // Stainless steel processing workbench (top surface at y = 0.0)
  const bench = new THREE.Group();
  const ssMat = new THREE.MeshStandardMaterial({
    map: brushedTex,
    color: 0xd9e0e5,
    metalness: 0.82,
    roughness: 0.28
  });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xbac4cc, metalness: 0.85, roughness: 0.26 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.85 });

  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.045, 1.18), ssMat);
  tableTop.position.set(-0.08, -0.0225, -0.05);
  tableTop.receiveShadow = true;
  tableTop.castShadow = true;
  bench.add(tableTop);

  // Lower stainless shelf
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.025, 1.04), ssMat);
  shelf.position.set(-0.08, -0.58, -0.05);
  shelf.receiveShadow = true;
  bench.add(shelf);

  // 4 tubular stainless legs + leveling rubber feet
  for (const lx of [-1.06, 0.90]) {
    for (const lz of [-0.56, 0.46]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 16), legMat);
      leg.position.set(lx, -0.42, lz);
      leg.castShadow = true;
      bench.add(leg);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.022, 16), rubberMat);
      foot.position.set(lx, -0.809, lz);
      bench.add(foot);
    }
  }
  scene.add(bench);
}

export function buildMachine(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const brushedTex = createBrushedMetalTexture();
  const extruTex = createAluminumExtrusionTexture();
  const beltTex = createConveyorBeltTextures();

  // Shared industrial materials
  const matAluExtru = new THREE.MeshStandardMaterial({
    map: extruTex,
    color: 0xd6dee4,
    metalness: 0.84,
    roughness: 0.28
  });
  const matSS = new THREE.MeshStandardMaterial({
    map: brushedTex,
    color: 0xdbe2e8,
    metalness: 0.88,
    roughness: 0.22
  });
  const matDarkMetal = new THREE.MeshStandardMaterial({ color: 0x262c33, metalness: 0.75, roughness: 0.35 });
  const mat3DPrint = new THREE.MeshStandardMaterial({ color: 0x2b3138, metalness: 0.05, roughness: 0.72 });
  const mat3DPrintAccent = new THREE.MeshStandardMaterial({ color: 0xc2591a, metalness: 0.05, roughness: 0.65 });
  const matRubber = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.9 });
  const matSilicone = new THREE.MeshStandardMaterial({ color: 0x2f6f8f, roughness: 0.45 });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xc8a951, metalness: 0.9, roughness: 0.25 });

  const { BELT_X0, BELT_X1, BELT_LEN, BELT_W, BELT_Y, CAM_X, HOPPER_X } = MACHINE;

  // =========================================================================
  // 1. ALUMINUM 2020 EXTRUSION FRAME (120 x 40 x 45 cm)
  // =========================================================================
  const frameGroup = new THREE.Group();
  const beamW = 0.022;
  const railZ = BELT_W / 2 + 0.024; // 0.099m

  // Longitudinal upper & lower rails
  for (const zSign of [-1, 1]) {
    const z = zSign * railZ;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(BELT_LEN + 0.14, beamW, beamW), matAluExtru);
    upper.position.set(0, BELT_Y - 0.026, z);
    upper.castShadow = upper.receiveShadow = true;
    frameGroup.add(upper);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(BELT_LEN + 0.14, beamW, beamW), matAluExtru);
    lower.position.set(0, 0.045, z);
    lower.castShadow = lower.receiveShadow = true;
    frameGroup.add(lower);
  }

  // 6 Vertical legs + rubber feet + corner L-brackets
  for (const x of [-0.54, -0.18, 0.22, 0.54]) {
    for (const zSign of [-1, 1]) {
      const z = zSign * railZ;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(beamW, BELT_Y - 0.015, beamW), matAluExtru);
      leg.position.set(x, (BELT_Y - 0.015) / 2 + 0.012, z);
      leg.castShadow = leg.receiveShadow = true;
      frameGroup.add(leg);

      // Rubber vibration-damping foot
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.012, 12), matRubber);
      foot.position.set(x, 0.006, z);
      frameGroup.add(foot);

      // Corner cast L-bracket
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.018), matDarkMetal);
      br.position.set(x + (x < 0 ? 0.018 : -0.018), BELT_Y - 0.045, z);
      frameGroup.add(br);
    }
    // Cross-brace beam
    const cross = new THREE.Mesh(new THREE.BoxGeometry(beamW, beamW, railZ * 2), matAluExtru);
    cross.position.set(x, 0.045, 0);
    frameGroup.add(cross);
  }

  // Stainless steel bed slider plate under the belt
  const bedPlate = new THREE.Mesh(new THREE.BoxGeometry(BELT_LEN, 0.008, BELT_W + 0.02), matSS);
  bedPlate.position.set(0, BELT_Y - 0.012, 0);
  bedPlate.receiveShadow = true;
  frameGroup.add(bedPlate);

  tagPart(frameGroup, {
    title: 'Khung nhôm định hình 2020',
    spec: 'Kích thước tổng thể 120 × 40 × 45 cm · Kết cấu mô-đun',
    desc: 'Khung nhôm định hình chống ăn mòn kết hợp ke góc đúc và chân đế cao su giảm rung, thuận tiện tháo lắp vệ sinh trong môi trường nước mặn.'
  });
  root.add(frameGroup);

  // =========================================================================
  // 2. CONVEYOR BELT (15 x 100 cm), ROLLERS, BEARINGS & 12-24V DC MOTOR
  // =========================================================================
  const convGroup = new THREE.Group();
  const beltMat = new THREE.MeshPhysicalMaterial({
    map: beltTex.map,
    bumpMap: beltTex.bumpMap,
    bumpScale: 0.0015,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.55,
    clearcoatRoughness: 0.25
  });
  const beltMesh = new THREE.Mesh(
    new THREE.BoxGeometry(BELT_LEN, 0.012, BELT_W),
    [matDarkMetal, matDarkMetal, beltMat, matRubber, matDarkMetal, matDarkMetal]
  );
  beltMesh.position.set(0, BELT_Y - 0.006, 0);
  beltMesh.receiveShadow = true;
  convGroup.add(beltMesh);

  // Drive & idler stainless rollers + pillow block bearings
  const rollers = [];
  for (const rx of [BELT_X0, BELT_X1]) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, BELT_W + 0.016, 24), matSS);
    roller.rotation.x = Math.PI / 2;
    roller.position.set(rx, BELT_Y - 0.022, 0);
    roller.castShadow = true;
    convGroup.add(roller);
    rollers.push(roller);

    // Steel shaft
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, BELT_W + 0.08, 12), matDarkMetal);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(rx, BELT_Y - 0.022, 0);
    convGroup.add(shaft);

    // Pillow block bearings on both sides
    for (const zSign of [-1, 1]) {
      const pb = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.018), matDarkMetal);
      pb.position.set(rx, BELT_Y - 0.022, zSign * (railZ + 0.006));
      convGroup.add(pb);
    }
  }

  // 12-24V DC Gearmotor mounted on drive shaft (x = +0.50, z = -0.155)
  const motorGroup = new THREE.Group();
  const gearbox = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 20), matSS);
  gearbox.rotation.x = Math.PI / 2;
  gearbox.position.set(BELT_X1, BELT_Y - 0.022, -railZ - 0.038);
  motorGroup.add(gearbox);

  const motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.072, 20), matDarkMetal);
  motorBody.rotation.x = Math.PI / 2;
  motorBody.position.set(BELT_X1, BELT_Y - 0.022, -railZ - 0.095);
  motorBody.castShadow = true;
  motorGroup.add(motorBody);

  const motorMount = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 0.008), mat3DPrint);
  motorMount.position.set(BELT_X1, BELT_Y - 0.022, -railZ - 0.015);
  motorGroup.add(motorMount);
  convGroup.add(motorGroup);

  // Segmented stainless side guide rails WITH real ejection cut-outs at x = 0.10 & x = 0.34
  // Cut-out zones: [0.04..0.16] and [0.28..0.40]
  const railSegs = [
    [-0.50, 0.035],
    [0.165, 0.275],
    [0.405, 0.50]
  ];
  for (const [x0, x1] of railSegs) {
    const len = x1 - x0;
    const cx = (x0 + x1) / 2;
    for (const zSign of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.026, 0.005), matSS);
      rail.position.set(cx, BELT_Y + 0.012, zSign * (BELT_W / 2 + 0.005));
      rail.castShadow = true;
      convGroup.add(rail);
    }
  }

  tagPart(convGroup, {
    title: 'Băng tải chính & Động cơ DC',
    spec: 'Kích thước 15 × 100 cm · Động cơ giảm tốc 12–24V DC',
    desc: 'Băng tải PVC thực phẩm bề mặt chống trượt, kéo qua trục rulo inox và mạch công suất PWM điều chỉnh tốc độ cấp liệu.'
  });
  root.add(convGroup);

  // =========================================================================
  // 3. STAINLESS FEED HOPPER (PHỄU NẠP INOX 304)
  // =========================================================================
  const hopperGroup = new THREE.Group();
  // Trapezoidal hopper body built from 4 angled stainless walls
  const hopH = 0.13;
  const hopTopY = BELT_Y + 0.17;
  const hopBotY = BELT_Y + 0.04;
  const hopGeo = new THREE.CylinderGeometry(0.095, 0.042, hopH, 4, 1, true);
  const hopMesh = new THREE.Mesh(
    hopGeo,
    new THREE.MeshStandardMaterial({
      map: brushedTex,
      color: 0xdbe2e8,
      metalness: 0.88,
      roughness: 0.24,
      side: THREE.DoubleSide
    })
  );
  hopMesh.position.set(HOPPER_X, (hopTopY + hopBotY) / 2, 0);
  hopMesh.rotation.y = Math.PI / 4;
  hopMesh.castShadow = true;
  hopperGroup.add(hopMesh);

  // Folded top rim flange
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.006, 0.142), matSS);
  rim.position.set(HOPPER_X, hopTopY, 0);
  // Cut hollow feel via 4 rim strips
  for (const s of [-1, 1]) {
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.008, 0.008), matSS);
    r1.position.set(HOPPER_X, hopTopY, s * 0.07);
    hopperGroup.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.146), matSS);
    r2.position.set(HOPPER_X + s * 0.07, hopTopY, 0);
    hopperGroup.add(r2);
  }
  // Hopper support uprights
  for (const zSign of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.018), matAluExtru);
    post.position.set(HOPPER_X, BELT_Y + 0.06, zSign * railZ);
    post.castShadow = true;
    hopperGroup.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.05), mat3DPrint);
    arm.position.set(HOPPER_X, BELT_Y + 0.125, zSign * (railZ - 0.02));
    hopperGroup.add(arm);
  }

  tagPart(hopperGroup, {
    title: 'Phễu nạp nguyên liệu Inox 304',
    spec: 'Thiết kế mô-đun tháo lắp nhanh · An toàn thực phẩm',
    desc: 'Định hướng tôm rơi êm xuống tâm băng tải 15 cm, hạn chế trầy xước vỏ và chồng lấp cá thể trước khi vào buồng camera.'
  });
  root.add(hopperGroup);

  // =========================================================================
  // 4. AI CAMERA BOOTH (CAMERA NC900 4K 120° + DIFFUSED LED TUNNEL)
  // =========================================================================
  const boothGroup = new THREE.Group();
  const boothW = 0.20;
  const boothH = 0.19;
  const boothD = 0.20;

  // 2020 Aluminum gantry legs for the booth
  for (const zSign of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(beamW, boothH + 0.03, beamW), matAluExtru);
    post.position.set(CAM_X, BELT_Y + (boothH + 0.01) / 2, zSign * (railZ + 0.008));
    post.castShadow = true;
    boothGroup.add(post);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(beamW, beamW, (railZ + 0.018) * 2), matAluExtru);
  topBar.position.set(CAM_X, BELT_Y + boothH + 0.02, 0);
  boothGroup.add(topBar);

  // Light-diffuser shroud (matte white anodized hood blocking ambient glare + clear side inspection window)
  const shroudMat = new THREE.MeshStandardMaterial({ color: 0xebeef2, roughness: 0.65, metalness: 0.1 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(boothW, 0.012, boothD), shroudMat);
  roof.position.set(CAM_X, BELT_Y + boothH, 0);
  roof.castShadow = true;
  boothGroup.add(roof);

  // Back solid diffuser wall + front clear acrylic window so user sees shrimp inside
  const backWallBooth = new THREE.Mesh(new THREE.BoxGeometry(boothW, boothH - 0.01, 0.008), shroudMat);
  backWallBooth.position.set(CAM_X, BELT_Y + boothH / 2, -boothD / 2);
  boothGroup.add(backWallBooth);

  const frontGlass = new THREE.Mesh(
    new THREE.BoxGeometry(boothW - 0.016, boothH - 0.03, 0.004),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0
    })
  );
  frontGlass.position.set(CAM_X, BELT_Y + boothH / 2, boothD / 2);
  boothGroup.add(frontGlass);

  // Upper entry/exit light baffles (leaving 7cm tunnel clearance for shrimp)
  for (const xSign of [-1, 1]) {
    const baffle = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.11, boothD), shroudMat);
    baffle.position.set(CAM_X + xSign * (boothW / 2), BELT_Y + boothH - 0.055, 0);
    boothGroup.add(baffle);
  }

  // Dual diffused LED light bars inside the roof (anti-glare on wet shrimp)
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff6e5,
    emissiveIntensity: 1.6,
    roughness: 0.2
  });
  for (const zOff of [-0.065, 0.065]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(boothW - 0.03, 0.006, 0.016), ledStripMat);
    strip.position.set(CAM_X, BELT_Y + boothH - 0.01, zOff);
    boothGroup.add(strip);
  }

  // Real subtle booth PointLight illuminating shrimp under the camera (balanced to prevent whiteout)
  const boothLight = new THREE.PointLight(0xfffaf0, 0.16, 0.50);
  boothLight.position.set(CAM_X, BELT_Y + boothH - 0.03, 0);
  boothGroup.add(boothLight);

  // Camera NC900 (4K, 120 deg FOV) mounted on 3D-printed bracket
  const camMount = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.054), mat3DPrint);
  camMount.position.set(CAM_X, BELT_Y + boothH + 0.012, 0);
  boothGroup.add(camMount);

  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.034, 0.042), matDarkMetal);
  camBody.position.set(CAM_X, BELT_Y + boothH + 0.032, 0);
  camBody.castShadow = true;
  boothGroup.add(camBody);

  // Multi-ring lens barrel protruding down into the booth
  const lensBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 20), matDarkMetal);
  lensBarrel.position.set(CAM_X, BELT_Y + boothH - 0.006, 0);
  boothGroup.add(lensBarrel);

  const lensGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.004, 20),
    new THREE.MeshPhysicalMaterial({ color: 0x102840, roughness: 0.05, metalness: 0.2, clearcoat: 1.0 })
  );
  lensGlass.position.set(CAM_X, BELT_Y + boothH - 0.018, 0);
  boothGroup.add(lensGlass);

  const camLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.0035, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.0 })
  );
  camLed.position.set(CAM_X + 0.022, BELT_Y + boothH + 0.036, 0.022);
  boothGroup.add(camLed);

  tagPart(boothGroup, {
    title: 'Buồng chụp ảnh & Camera NC900',
    spec: 'Độ phân giải 4K · Góc nhìn 120° · Đèn LED tản sáng',
    desc: 'Chụp ảnh thời gian thực bề mặt tôm ướt, kết hợp đèn LED tản sáng chống lóa để mô hình YOLO phân đoạn nhận diện loài, kích thước và ngoại quan.'
  });
  root.add(boothGroup);

  // =========================================================================
  // 5. 2 SORTING STATIONS (4x TOWERPRO MG996R SERVOS + ROTATING ARMS + CHUTES)
  //    & 4x HDPE CRATES ON 20KG LOAD-CELLS + HX711 ADCs
  // =========================================================================
  const bins = [];

  for (const st of MACHINE.STATIONS) {
    const binGroup = new THREE.Group();
    const crateZ = st.side * 0.255;
    binGroup.position.set(st.x, 0, crateZ);
    root.add(binGroup);

    // --- 5A. Inclined stainless steel chute from belt edge into crate ---
    const chuteGroup = new THREE.Group();
    const chuteLen = 0.125;
    const chuteMesh = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.004, chuteLen), matSS);
    chuteMesh.position.set(st.x, BELT_Y - 0.035, st.side * (BELT_W / 2 + 0.055));
    chuteMesh.rotation.x = st.side * 0.44;
    chuteMesh.receiveShadow = chuteMesh.castShadow = true;
    chuteGroup.add(chuteMesh);

    // Chute side lips so shrimp slide cleanly
    for (const xLip of [-0.056, 0.056]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.022, chuteLen), matSS);
      lip.position.set(st.x + xLip, BELT_Y - 0.024, st.side * (BELT_W / 2 + 0.055));
      lip.rotation.x = st.side * 0.44;
      chuteGroup.add(lip);
    }
    root.add(chuteGroup);

    // --- 5B. TowerPro MG996R Servo + 3D-printed mount + Rotating Padded Arm ---
    // Mounted on the OPPOSITE side of the belt so it sweeps shrimp INTO `st.side`
    const servoSide = -st.side;
    const servoZ = servoSide * (BELT_W / 2 + 0.036);
    const servoGroup = new THREE.Group();
    servoGroup.position.set(st.x - 0.052, BELT_Y, servoZ);

    // 3D-printed PETG mounting bracket bolted to 2020 extrusion rail
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.048, 0.044), mat3DPrint);
    bracket.position.set(0, -0.012, -servoSide * 0.008);
    bracket.castShadow = true;
    servoGroup.add(bracket);

    // MG996R main black ABS housing (40.7 x 19.7 x 42.9 mm)
    const servoBody = new THREE.Mesh(new THREE.BoxGeometry(0.041, 0.040, 0.020), matDarkMetal);
    servoBody.position.set(0, 0.010, 0);
    servoBody.castShadow = true;
    servoGroup.add(servoBody);

    // Characteristic aluminum heatsink center band on MG996R
    const heatBand = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.009, 0.021), matSS);
    heatBand.position.set(0, 0.014, 0);
    servoGroup.add(heatBand);

    // Mounting ears + 4 brass screws
    const ears = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.004, 0.020), matDarkMetal);
    ears.position.set(0, 0.022, 0);
    servoGroup.add(ears);

    // Output spline shaft + 25T anodized servo horn
    const shaftX = 0.010;
    const spline = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.012, 12), matBrass);
    spline.position.set(shaftX, 0.035, 0);
    servoGroup.add(spline);

    // Pivot group for the rotating sweeping arm!
    const pivot = new THREE.Group();
    pivot.position.set(shaftX, 0.038, 0);
    servoGroup.add(pivot);

    // Aluminum 25T servo horn + M3 center screw + vertical drop-coupler connecting horn to sweeping arm
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.005, 0.034), mat3DPrintAccent);
    horn.position.set(0, 0, -servoSide * 0.012);
    pivot.add(horn);

    const m3Bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.005, 10), matSS);
    m3Bolt.position.set(0, 0.004, 0);
    pivot.add(m3Bolt);

    // Rigid 3D-printed vertical drop-link joining the servo horn to the lower sweeping paddle
    const dropLink = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.018), mat3DPrint);
    dropLink.position.set(0, -0.008, -servoSide * 0.022);
    pivot.add(dropLink);

    // Sweeping linkage arm reaching from drop-link across belt surface
    const armLen = BELT_W + 0.030;
    const armBar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, armLen), mat3DPrint);
    armBar.position.set(0, -0.014, -servoSide * (armLen / 2 + 0.014));
    armBar.castShadow = true;
    pivot.add(armBar);

    // Soft silicone contact pad on the sweeping face (protects shrimp shell per Table 3.6)
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.018, armLen - 0.022), matSilicone);
    pad.position.set(0.007, -0.014, -servoSide * (armLen / 2 + 0.016));
    pivot.add(pad);

    // Rest angle: tucked neatly parallel to the side rail (outside belt path)
    // When sweeping: swings smoothly across the belt by ~68 degrees!
    const restAngle = servoSide > 0 ? Math.PI * 0.48 : -Math.PI * 0.48;
    const sweepDir = servoSide > 0 ? -1 : 1;
    pivot.rotation.y = restAngle;

    tagPart(servoGroup, {
      title: `Servo MG996R · Trạm gạt ${st.id}`,
      spec: '4.8–6.6V · Mô-men kẹt 11 kgf·cm · Tốc độ 0.15 s/60°',
      desc: 'Cơ cấu gạt xoay tích hợp đệm tiếp xúc mềm giúp đẩy tôm vào máng dẫn mà không gây dập nát vỏ, điều khiển đồng bộ theo thời gian d/v từ Arduino Uno R3.'
    });
    root.add(servoGroup);

    // --- 5C. 20kg Aluminum Bar Load-Cell + HX711 24-bit ADC Module ---
    const scaleGroup = new THREE.Group();
    // Base stainless mounting plate bolted to workbench
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.005, 0.13), matSS);
    basePlate.position.set(0, 0.0025, 0);
    basePlate.receiveShadow = true;
    scaleGroup.add(basePlate);

    // Machined aluminum 20kg load-cell bar (80 x 12.7 x 12.7 mm)
    const lcBar = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.014, 0.014), matSS);
    lcBar.position.set(0, 0.015, 0);
    lcBar.castShadow = true;
    scaleGroup.add(lcBar);

    // Signature figure-8 strain cutouts (dark recessed cylinders) + white silicone potting
    for (const hx of [-0.010, 0.010]) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.015, 12), matRubber);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(hx, 0.015, 0);
      scaleGroup.add(hole);
    }
    const siliconeBlob = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.003, 0.012),
      new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.35 })
    );
    siliconeBlob.position.set(0, 0.023, 0);
    scaleGroup.add(siliconeBlob);

    // Top weighing platform supporting the crate
    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.005, 0.145), matSS);
    topPlate.position.set(0, 0.028, 0);
    topPlate.receiveShadow = true;
    scaleGroup.add(topPlate);

    // HX711 24-bit ADC green PCB mounted on 3D-printed carrier bracket + brass standoffs + wired to load-cell
    const hxTray = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.006, 0.032), mat3DPrint);
    hxTray.position.set(-0.072, 0.003, st.side * 0.088);
    scaleGroup.add(hxTray);

    const hxPcb = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.003, 0.024),
      new THREE.MeshStandardMaterial({ map: createHX711Texture(), roughness: 0.45 })
    );
    hxPcb.position.set(-0.072, 0.010, st.side * 0.088);
    scaleGroup.add(hxPcb);

    for (const sx of [-0.014, 0.014]) {
      for (const sz of [-0.009, 0.009]) {
        const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.005, 6), matBrass);
        standoff.position.set(-0.072 + sx, 0.007, st.side * 0.088 + sz);
        scaleGroup.add(standoff);
      }
    }

    // 4-wire sensor cable from aluminum load-cell bar into HX711 PCB
    addCable(scaleGroup, [
      [0, 0.018, st.side * 0.008],
      [-0.035, 0.014, st.side * 0.055],
      [-0.058, 0.011, st.side * 0.084]
    ], 0.0022, 0x2a323b);

    tagPart(scaleGroup, {
      title: `Cảm biến cân Load-cell 20kg + HX711 (${st.id})`,
      spec: 'ADC 24-bit · Tốc độ 10/80 mẫu/giây · Trừ bì tự động',
      desc: 'Đo khối lượng tích lũy của từng thùng sau phân loại, gửi trực tiếp về Arduino để cấp dữ liệu đầu vào cho mô hình cân bằng nhiệt FAO.'
    });
    binGroup.add(scaleGroup);

    // --- 5D. Ribbed Industrial Food-Grade HDPE Crate ---
    const crateGroup = new THREE.Group();
    crateGroup.position.set(0, 0.031, 0);
    const cw = 0.20, ch = 0.115, cd = 0.175, wallT = 0.007;
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0xe6ecf0, // food-grade industrial HDPE off-white/light grey
      roughness: 0.48,
      metalness: 0.02
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: st.color,
      roughness: 0.42,
      metalness: 0.05
    });

    // Bottom floor of crate
    const cBot = new THREE.Mesh(new THREE.BoxGeometry(cw, wallT, cd), crateMat);
    cBot.position.set(0, wallT / 2, 0);
    cBot.receiveShadow = true;
    crateGroup.add(cBot);

    // 4 Walls
    for (const zS of [-1, 1]) {
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, wallT), crateMat);
      wMesh.position.set(0, ch / 2, zS * (cd / 2 - wallT / 2));
      wMesh.castShadow = wMesh.receiveShadow = true;
      crateGroup.add(wMesh);

      // Vertical stiffening ribs on outer wall
      for (const rx of [-0.06, -0.02, 0.02, 0.06]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.006, ch - 0.012, 0.004), crateMat);
        rib.position.set(rx, ch / 2, zS * (cd / 2 + 0.001));
        crateGroup.add(rib);
      }
    }
    for (const xS of [-1, 1]) {
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(wallT, ch, cd), crateMat);
      wMesh.position.set(xS * (cw / 2 - wallT / 2), ch / 2, 0);
      wMesh.castShadow = wMesh.receiveShadow = true;
      crateGroup.add(wMesh);
    }

    // Color-coded reinforced top rim lip (clean industrial color coding)
    for (const zS of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.01, 0.010, 0.011), rimMat);
      r.position.set(0, ch + 0.002, zS * (cd / 2));
      crateGroup.add(r);
    }
    for (const xS of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.010, cd + 0.01), rimMat);
      r.position.set(xS * (cw / 2), ch + 0.002, 0);
      crateGroup.add(r);
    }

    // Printed specification label plate on the outward-facing crate wall
    const labelTex = createCrateLabelTexture(st.id, st.label, st.color);
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.4 });
    const labelPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.055), labelMat);
    labelPlate.position.set(0, ch * 0.52, st.side * (cd / 2 + 0.004));
    if (st.side < 0) labelPlate.rotation.y = Math.PI;
    crateGroup.add(labelPlate);

    // Subtle crushed ice / chilled water layer at bottom of crate
    const iceBed = new THREE.Mesh(
      new THREE.BoxGeometry(cw - 0.016, 0.008, cd - 0.016),
      new THREE.MeshPhysicalMaterial({ color: 0xe3f1f8, roughness: 0.25, clearcoat: 0.8, transparent: true, opacity: 0.85 })
    );
    iceBed.position.set(0, 0.008, 0);
    crateGroup.add(iceBed);

    binGroup.add(crateGroup);

    bins.push({
      id: st.id,
      x: st.x,
      side: st.side,
      color: st.color,
      weightKg: 0,
      count: 0,
      group: binGroup,
      crateGroup,
      labelPlate,
      pivot,
      restAngle,
      sweepDir,
      sweepTimer: -1
    });
  }

  // =========================================================================
  // 6. IP65 WATERPROOF CONTROL ENCLOSURE (ARDUINO UNO R3 + 6V PSU + DRIVER)
  // =========================================================================
  const ctrlGroup = new THREE.Group();
  ctrlGroup.position.set(-0.24, 0, -0.42);
  root.add(ctrlGroup);

  const boxW = 0.28, boxH = 0.11, boxD = 0.20;
  const enclosureMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.52, metalness: 0.08 });

  // Enclosure base tray + 4 walls (open top covered by clear polycarbonate lid)
  const eBot = new THREE.Mesh(new THREE.BoxGeometry(boxW, 0.01, boxD), enclosureMat);
  eBot.position.set(0, 0.005, 0);
  ctrlGroup.add(eBot);
  for (const zS of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, 0.008), enclosureMat);
    w.position.set(0, boxH / 2, zS * (boxD / 2 - 0.004));
    w.castShadow = true;
    ctrlGroup.add(w);
  }
  for (const xS of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.008, boxH, boxD), enclosureMat);
    w.position.set(xS * (boxW / 2 - 0.004), boxH / 2, 0);
    w.castShadow = true;
    ctrlGroup.add(w);
  }

  // Hollow rubber gasket perimeter frame + crystal-clear IP65 polycarbonate lid
  for (const zS of [-1, 1]) {
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.004, 0.006, 0.008), matRubber);
    gBar.position.set(0, boxH + 0.002, zS * (boxD / 2 - 0.002));
    ctrlGroup.add(gBar);
  }
  for (const xS of [-1, 1]) {
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.006, boxD + 0.004), matRubber);
    gBar.position.set(xS * (boxW / 2 - 0.002), boxH + 0.002, 0);
    ctrlGroup.add(gBar);
  }

  const lidGlass = new THREE.Mesh(
    new THREE.BoxGeometry(boxW - 0.008, 0.004, boxD - 0.008),
    new THREE.MeshPhysicalMaterial({ color: 0xf4f9fc, transparent: true, opacity: 0.14, roughness: 0.06, clearcoat: 1.0, depthWrite: false })
  );
  lidGlass.position.set(0, boxH + 0.006, 0);
  ctrlGroup.add(lidGlass);

  // --- Arduino Uno R3 inside the enclosure ---
  const arduGroup = new THREE.Group();
  arduGroup.position.set(-0.075, 0.016, 0.025);
  const arduPcb = new THREE.Mesh(
    new THREE.BoxGeometry(0.069, 0.003, 0.054),
    new THREE.MeshStandardMaterial({ map: createArduinoTexture(), roughness: 0.42 })
  );
  arduGroup.add(arduPcb);

  // Silver USB-B connector + DC barrel jack + ATmega328P DIP chip + pin headers
  const usbB = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.011, 0.012), matSS);
  usbB.position.set(-0.028, 0.007, -0.012);
  arduGroup.add(usbB);

  const dcJack = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.011, 0.009), matRubber);
  dcJack.position.set(-0.028, 0.007, 0.016);
  arduGroup.add(dcJack);

  const mcu = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.004, 0.008), matRubber);
  mcu.position.set(0.008, 0.004, 0.008);
  arduGroup.add(mcu);

  for (const hz of [-0.022, 0.022]) {
    const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.008, 0.003), matRubber);
    hdr.position.set(0.008, 0.005, hz);
    arduGroup.add(hdr);
  }

  // Blinking TX/RX amber LED on Arduino Uno R3
  const txLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.0022, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.2 })
  );
  txLed.position.set(-0.012, 0.004, -0.002);
  arduGroup.add(txLed);
  ctrlGroup.add(arduGroup);

  // --- 6V Honeycomb Switching Power Supply (dedicated servo PSU) ---
  const psu = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.038, 0.078),
    new THREE.MeshStandardMaterial({ map: createHoneycombTexture(), metalness: 0.78, roughness: 0.35 })
  );
  psu.position.set(0.062, 0.029, -0.035);
  ctrlGroup.add(psu);

  // --- PWM Motor Driver Module with heatsink ---
  const driverPcb = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 0.004, 0.044),
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45 })
  );
  driverPcb.position.set(0.062, 0.016, 0.045);
  ctrlGroup.add(driverPcb);
  const heatsink = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.020, 0.022), matDarkMetal);
  heatsink.position.set(0.062, 0.028, 0.045);
  ctrlGroup.add(heatsink);

  // Front E-Stop & Start pushbuttons + 3-tier Andon status tower light
  const eStopBase = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 16), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4 }));
  eStopBase.rotation.x = Math.PI / 2;
  eStopBase.position.set(-0.08, 0.058, boxD / 2 + 0.004);
  ctrlGroup.add(eStopBase);

  const eStopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.012, 16), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }));
  eStopCap.rotation.x = Math.PI / 2;
  eStopCap.position.set(-0.08, 0.058, boxD / 2 + 0.012);
  ctrlGroup.add(eStopCap);

  const startBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.010, 16), new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.35 }));
  startBtn.rotation.x = Math.PI / 2;
  startBtn.position.set(-0.03, 0.058, boxD / 2 + 0.008);
  ctrlGroup.add(startBtn);

  // Andon status tower pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 12), matSS);
  pole.position.set(0.115, boxH + 0.08, -0.075);
  ctrlGroup.add(pole);

  const statusLamps = {};
  const lampSpec = [
    ['red', 0xdc2626, boxH + 0.205],
    ['amber', 0xf59e0b, boxH + 0.175],
    ['green', 0x16a34a, boxH + 0.145]
  ];
  for (const [k, hex, ly] of lampSpec) {
    const l = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.026, 16),
      new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.15, roughness: 0.25 })
    );
    l.position.set(0.115, ly, -0.075);
    ctrlGroup.add(l);
    statusLamps[k] = l;
  }

  tagPart(ctrlGroup, {
    title: 'Tủ điện chống ẩm IP65 · Arduino Uno R3',
    spec: 'ATmega328P 16MHz · Nguồn tổ ong 6V riêng · Mạch công suất PWM',
    desc: 'Cách ly hoàn toàn phần điện khỏi vùng ẩm ướt. Arduino nhận mã phân loại qua USB nối tiếp, tính thời điểm gạt d/v và đọc 4 mạch cân HX711.'
  });

  // =========================================================================
  // 7. INDUSTRIAL AI LAPTOP / PC STATION (LIVE YOLO DISPLAY)
  // =========================================================================
  const pcGroup = new THREE.Group();
  pcGroup.position.set(-0.82, 0, -0.18);
  pcGroup.rotation.y = 0.42;
  root.add(pcGroup);

  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.65, roughness: 0.35 });
  const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.014, 0.22), chassisMat);
  baseDeck.position.set(0, 0.007, 0);
  baseDeck.castShadow = baseDeck.receiveShadow = true;
  pcGroup.add(baseDeck);

  // Keyboard recess
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.002, 0.11), matRubber);
  kb.position.set(0, 0.015, -0.02);
  pcGroup.add(kb);

  // Tilted screen bezel
  const screenPivot = new THREE.Group();
  screenPivot.position.set(0, 0.014, -0.105);
  screenPivot.rotation.x = -0.22;
  pcGroup.add(screenPivot);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.21, 0.009), chassisMat);
  bezel.position.set(0, 0.105, 0);
  bezel.castShadow = true;
  screenPivot.add(bezel);

  // Dynamic live canvas texture for the laptop screen
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 320;
  const screenCtx = screenCanvas.getContext('2d');
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;

  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(0.296, 0.186),
    new THREE.MeshBasicMaterial({ map: screenTex })
  );
  display.position.set(0, 0.105, 0.0052);
  screenPivot.add(display);

  tagPart(pcGroup, {
    title: 'Máy tính xử lý AI (YOLO Phân đoạn)',
    spec: 'Đầu vào 640×640 px · Nhận diện đa tiêu chí · Giao tiếp USB Serial',
    desc: 'Thu ảnh từ camera NC900, phân đoạn ước tính chiều dài theo tỷ lệ pixel-mm, phân loại loài/ngoại quan và gửi mã thùng xuống Arduino Uno R3.'
  });

  // =========================================================================
  // 8. ROUTED CABLES (CONNECTING CAMERA, PC, ARDUINO, SERVOS, MOTOR)
  // =========================================================================
  // Camera NC900 USB cable -> PC
  addCable(root, [
    [CAM_X - 0.028, BELT_Y + boothH + 0.032, 0],
    [CAM_X - 0.09, BELT_Y + boothH + 0.01, -0.16],
    [-0.48, 0.12, -0.24],
    [-0.68, 0.015, -0.20]
  ], 0.0032, 0x1b1f24);

  // PC USB-B Serial cable -> Arduino Uno R3
  addCable(root, [
    [-0.68, 0.014, -0.26],
    [-0.52, 0.012, -0.38],
    [-0.38, 0.025, -0.40]
  ], 0.0032, 0x1e4e79);

  // Power/Signal conduit from IP65 box to conveyor spine
  addCable(root, [
    [-0.10, 0.025, -0.34],
    [0.02, 0.025, -0.22],
    [0.10, 0.045, -railZ],
    [0.34, 0.045, -railZ],
    [BELT_X1, BELT_Y - 0.04, -railZ - 0.08]
  ], 0.0045, 0x20252b);

  return {
    root,
    beltTex,
    rollers,
    bins,
    txLed,
    statusLamps,
    screenCanvas,
    screenCtx,
    screenTex,
    camWorldPos: new THREE.Vector3(CAM_X, BELT_Y + boothH - 0.02, 0)
  };
}
