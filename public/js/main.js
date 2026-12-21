import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MACHINE, buildWorkshopEnvironment, buildMachine } from './hardware.js';
import { SPECIES, createShrimpMesh } from './shrimp.js';
import { createCrateLabelTexture } from './textures.js';

const $ = id => document.getElementById(id);

// ============================================================================
// 1. RENDERER, SCENE, LIGHTING & CAMERAS
// ============================================================================
const canvas = $('viewport');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdbe2e7);
scene.fog = new THREE.Fog(0xdbe2e7, 4.5, 11.5);

// Realistic studio/lab environment map for metallic stainless & wet chitin highlights
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.72;

// Main interactive camera
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 30);
camera.position.set(0.34, 1.05, 1.92);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.24;
controls.maxDistance = 3.6;
controls.maxPolarAngle = Math.PI * 0.49;
controls.target.set(0.08, 0.16, -0.06);
controls.update();

// Crisp workshop lighting
const hemi = new THREE.HemisphereLight(0xf8fbff, 0x7b8792, 0.65);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xfffcf5, 1.45);
keyLight.position.set(1.6, 2.8, 1.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.008;
Object.assign(keyLight.shadow.camera, {
  left: -1.4, right: 1.4, top: 1.2, bottom: -1.2, near: 0.5, far: 7.0
});
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xcfe4ff, 0.45);
fillLight.position.set(-1.8, 1.4, -1.2);
scene.add(fillLight);

// Build physical environment & machine
buildWorkshopEnvironment(scene);
const machine = buildMachine(scene);

// Secondary virtual NC900 4K camera looking straight down inside the AI booth
const camNC900 = new THREE.PerspectiveCamera(58, 16 / 10, 0.02, 1.2);
camNC900.position.set(MACHINE.CAM_X, MACHINE.BELT_Y + 0.165, 0);
camNC900.lookAt(MACHINE.CAM_X, MACHINE.BELT_Y, 0);

// Offscreen render target for the live NC900 camera feed
const pipW = 280, pipH = 175;
const pipTarget = new THREE.WebGLRenderTarget(pipW, pipH);
const pipPixels = new Uint8Array(pipW * pipH * 4);
const pipCanvas = $('camFeed');
pipCanvas.width = pipW;
pipCanvas.height = pipH;
const pipCtx = pipCanvas.getContext('2d');
const pipImgData = pipCtx.createImageData(pipW, pipH);

// ============================================================================
// 2. SIMULATION STATE & PARAMETERS (CALIBRATED TO REPORT)
// ============================================================================
const STATE = {
  running: true,
  pausedByLowConf: false,
  spawnTimer: 0.9,
  items: [],
  seqId: 0,
  processed: 0,
  correct: 0,
  cmdTotal: 0,
  cmdOk: 0,
  totalMassKg: 0,
  runSeconds: 0,
  txBlink: 0,
  lastDetect: null,
  fpsAccum: 0,
  fpsFrames: 0,
  fps: 60
};

const PARAMS = {
  mode: 'species',     // 'species' | 'size'
  speedMps: 0.16,      // m/s (160 mm/s)
  ratePerMin: 30,      // 30 con/phút (Bảng 3.2)
  aiAccuracy: 0.92,    // 92% (Bảng 3.3)
  cmdSuccess: 0.95,    // 95% (Bảng 3.4)
  latencyMs: 500,      // 500 ms (Bảng 3.4)
  deadRate: 0.08,      // 8% tôm lỗi/chết
  autoPauseLowConf: false // optional safety stop when conf < 60%
};

const BIN_NAMES = ['L1', 'R1', 'L2', 'R2'];
const PIPE_STEPS = ['nc900', 'yolo', 'usb', 'uno', 'servo', 'hx711'];

function pulsePipe(stepKey) {
  const el = document.querySelector(`[data-pipe="${stepKey}"]`);
  if (!el) return;
  el.classList.add('active');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('active'), 420);
}

function addLog(text, level = 'info') {
  const logBox = $('serialLog');
  const row = document.createElement('div');
  row.className = `log-row log-${level}`;
  const ts = new Date().toLocaleTimeString('vi-VN', { hour12: false });
  row.innerHTML = `<span class="log-ts">${ts}</span><span>${text}</span>`;
  logBox.prepend(row);
  while (logBox.children.length > 50) logBox.lastChild.remove();
}

function truthBinIndex(item) {
  if (item.dead) return 3; // R2
  if (PARAMS.mode === 'species') {
    return item.species === 'su' ? 0 : item.species === 'the' ? 1 : 2;
  }
  // Size mode by mass
  return item.massG < 25 ? 0 : item.massG < 50 ? 1 : 2;
}

function spawnShrimp() {
  const keys = ['su', 'the', 'cang'];
  const species = keys[Math.floor(Math.random() * keys.length)];
  const sp = SPECIES[species];
  const massG = sp.massRange[0] + Math.random() * (sp.massRange[1] - sp.massRange[0]);
  const lengthMm = sp.lenRange[0] + Math.random() * (sp.lenRange[1] - sp.lenRange[0]);
  const dead = Math.random() < PARAMS.deadRate;

  const mesh = createShrimpMesh(species, massG, dead);
  mesh.position.set(
    MACHINE.HOPPER_X + (Math.random() - 0.5) * 0.025,
    MACHINE.BELT_Y + 0.085,
    (Math.random() - 0.5) * 0.036
  );
  mesh.rotation.y = (Math.random() - 0.5) * 0.45;
  scene.add(mesh);

  const item = {
    id: ++STATE.seqId,
    mesh,
    species,
    massG,
    lengthMm,
    dead,
    phase: 'drop', // 'drop' | 'belt' | 'chute' | 'reject'
    vy: 0,
    vz: 0,
    scanned: false,
    truthBin: 0,
    predBin: null,
    conf: 0,
    aiOk: true,
    cmdWillOk: true,
    triggered: false,
    pushDelay: 0,
    targetBin: null
  };
  item.truthBin = truthBinIndex(item);
  STATE.items.push(item);
}

function classifyShrimp(item) {
  const ok = Math.random() < PARAMS.aiAccuracy;
  let pred = item.truthBin;
  if (!ok) {
    do { pred = Math.floor(Math.random() * 4); } while (pred === item.truthBin);
  }
  const conf = ok ? (0.81 + Math.random() * 0.18) : (0.50 + Math.random() * 0.24);
  item.predBin = pred;
  item.aiOk = ok;
  item.conf = conf;

  STATE.cmdTotal++;
  item.cmdWillOk = Math.random() < PARAMS.cmdSuccess;
  STATE.txBlink = 0.28;

  const labelName = item.dead ? 'Lỗi / Chết' : SPECIES[item.species].name;
  STATE.lastDetect = {
    id: item.id,
    label: labelName,
    bin: BIN_NAMES[pred],
    conf,
    lengthMm: item.lengthMm,
    ok,
    ts: performance.now()
  };

  pulsePipe('nc900');
  setTimeout(() => pulsePipe('yolo'), 90);
  setTimeout(() => pulsePipe('usb'), 170);
  setTimeout(() => pulsePipe('uno'), 250);

  addLog(
    `#${String(item.id).padStart(3, '0')} ${labelName} (${item.lengthMm.toFixed(0)}mm) -> ${BIN_NAMES[pred]} [${(conf * 100).toFixed(0)}%]`,
    ok ? 'ok' : 'warn'
  );

  if (conf < 0.60 && PARAMS.autoPauseLowConf) {
    STATE.running = false;
    STATE.pausedByLowConf = true;
    addLog(`Cảnh báo: Độ tin cậy ${(conf * 100).toFixed(0)}% < 60% — Tạm dừng cấp liệu`, 'err');
    syncRunBadge();
  }
}

function depositIntoBin(bin, item) {
  bin.weightKg += item.massG / 1000;
  bin.count++;

  // Keep realistic physical shrimp models resting well inside the HDPE crate walls (zero clipping)
  if (bin.count <= 55) {
    const settled = item.mesh;
    scene.remove(settled);
    const layer = Math.floor((bin.count - 1) / 8);
    settled.scale.multiplyScalar(0.56);
    settled.position.set(
      (Math.random() - 0.5) * 0.042,
      0.016 + Math.min(layer * 0.009, 0.062),
      (Math.random() - 0.5) * 0.032
    );
    settled.rotation.set(
      0.75 * (Math.random() > 0.5 ? 1 : -1),
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.22
    );
    bin.crateGroup.add(settled);
  } else {
    scene.remove(item.mesh);
  }

  STATE.processed++;
  if (item.predBin === item.truthBin) STATE.correct++;
  STATE.totalMassKg += item.massG / 1000;
  pulsePipe('hx711');
  updateTelemetryUI();
}

// ============================================================================
// 3. PHYSICS & KINEMATICS LOOP
// ============================================================================
function stepSimulation(dt) {
  const sp = PARAMS.speedMps;

  if (STATE.running) {
    // Scroll PVC belt texture & rotate stainless rollers proportionally
    machine.beltTex.map.offset.y -= sp * dt * 1.0;
    machine.beltTex.bumpMap.offset.y -= sp * dt * 1.0;
    const angularVel = sp / 0.024;
    for (const r of machine.rollers) r.rotation.z -= angularVel * dt;

    STATE.runSeconds += dt;
    STATE.spawnTimer += dt;
    const interval = 60 / PARAMS.ratePerMin;
    if (STATE.spawnTimer >= interval) {
      STATE.spawnTimer = 0;
      spawnShrimp();
    }
  }

  // Arduino TX LED blink decay
  if (STATE.txBlink > 0) {
    STATE.txBlink = Math.max(0, STATE.txBlink - dt);
    machine.txLed.material.emissiveIntensity = STATE.txBlink > 0 ? 4.0 : 0.15;
  }

  // Andon status tower lamps
  machine.statusLamps.green.material.emissiveIntensity = STATE.running ? 2.6 : 0.12;
  machine.statusLamps.amber.material.emissiveIntensity = STATE.pausedByLowConf ? 2.8 : 0.12;
  machine.statusLamps.red.material.emissiveIntensity = (!STATE.running && !STATE.pausedByLowConf) ? 2.4 : 0.12;

  // Update rotating MG996R servo sweeping arms
  for (const b of machine.bins) {
    if (b.sweepTimer >= 0) {
      // MG996R 0.15s/60 deg -> full sweep-and-return cycle ~0.38s
      b.sweepTimer += dt / 0.38;
      if (b.sweepTimer >= 1) {
        b.sweepTimer = -1;
        b.pivot.rotation.y = b.restAngle;
      } else {
        // Smooth sine sweep outward then retract
        const swing = Math.sin(b.sweepTimer * Math.PI);
        b.pivot.rotation.y = b.restAngle + b.sweepDir * swing * 1.18;
      }
    }
  }

  // Update each shrimp on belt / chute / reject
  for (let i = STATE.items.length - 1; i >= 0; i--) {
    const it = STATE.items[i];
    const m = it.mesh;

    if (it.phase === 'drop') {
      it.vy -= 4.8 * dt;
      m.position.y += it.vy * dt;
      if (m.position.y <= MACHINE.BELT_Y + 0.008) {
        m.position.y = MACHINE.BELT_Y + 0.008;
        it.vy = 0;
        it.phase = 'belt';
      }
    } else if (it.phase === 'belt') {
      if (STATE.running) m.position.x += sp * dt;

      // Vision trigger at NC900 optical axis
      if (!it.scanned && m.position.x >= MACHINE.CAM_X) {
        it.scanned = true;
        classifyShrimp(it);
      }

      // Station servo trigger (compensated for belt travel)
      if (it.predBin !== null && !it.triggered) {
        const b = machine.bins[it.predBin];
        if (m.position.x >= b.x - 0.025) {
          it.triggered = true;
          if (it.cmdWillOk) {
            STATE.cmdOk++;
            b.sweepTimer = 0;
            pulsePipe('servo');
            it.targetBin = b;
            it.pushDelay = 0.08;
          } else {
            addLog(`#${String(it.id).padStart(3, '0')} Servo ${b.id} bỏ lỡ lệnh gạt`, 'err');
          }
        }
      }

      if (it.targetBin && it.pushDelay > 0) {
        it.pushDelay -= dt;
        if (it.pushDelay <= 0) {
          it.phase = 'chute';
          it.vz = it.targetBin.side * 0.62;
          it.vy = 0.06;
        }
      }

      // Reached end of belt (missed servo command)
      if (m.position.x > MACHINE.BELT_X1 + 0.03) {
        it.phase = 'reject';
        it.vy = 0;
      }
    } else if (it.phase === 'chute') {
      const b = it.targetBin;
      m.position.z += it.vz * dt;
      m.position.x += (b.x - m.position.x) * Math.min(1, dt * 6);
      // Slide down inclined stainless chute then drop into crate
      const distZ = Math.abs(m.position.z);
      if (distZ < 0.19) {
        // On stainless chute
        const tChute = Math.max(0, (distZ - 0.075) / 0.115);
        m.position.y = MACHINE.BELT_Y - 0.01 - tChute * 0.065;
      } else {
        it.vy -= 4.8 * dt;
        m.position.y += it.vy * dt;
      }
      m.rotation.y += dt * 3.5 * b.side;

      if (distZ >= 0.22 && m.position.y <= 0.11) {
        STATE.items.splice(i, 1);
        depositIntoBin(b, it);
      }
    } else if (it.phase === 'reject') {
      it.vy -= 4.8 * dt;
      m.position.y += it.vy * dt;
      m.position.x += 0.18 * dt;
      if (m.position.y <= 0.015) {
        scene.remove(m);
        STATE.items.splice(i, 1);
        STATE.processed++;
        updateTelemetryUI();
      }
    }
  }
}

// ============================================================================
// 4. LIVE NC900 PIP & 3D LAPTOP SCREEN RENDERER
// ============================================================================
let pipFrameTick = 0;
function renderNC900Feed() {
  // Update every 2nd frame (~30 FPS) like a real USB 4K industrial camera
  if (++pipFrameTick % 2 !== 0) return;

  renderer.setRenderTarget(pipTarget);
  renderer.render(scene, camNC900);
  renderer.readRenderTargetPixels(pipTarget, 0, 0, pipW, pipH, pipPixels);
  renderer.setRenderTarget(null);

  // Flip Y from WebGL bottom-up to Canvas top-down
  const dst = pipImgData.data;
  for (let y = 0; y < pipH; y++) {
    const srcRow = (pipH - 1 - y) * pipW * 4;
    const dstRow = y * pipW * 4;
    dst.set(pipPixels.subarray(srcRow, srcRow + pipW * 4), dstRow);
  }
  pipCtx.putImageData(pipImgData, 0, 0);

  // Draw crisp YOLO detection overlay if a shrimp is currently inside the camera FOV
  const inFov = STATE.items.find(
    it => it.phase === 'belt' && Math.abs(it.mesh.position.x - MACHINE.CAM_X) < 0.09
  );
  if (inFov && inFov.predBin !== null) {
    const relX = (inFov.mesh.position.x - MACHINE.CAM_X) / 0.12;
    const relZ = inFov.mesh.position.z / 0.085;
    const cx = pipW * (0.5 + relX * 0.45);
    const cy = pipH * (0.5 + relZ * 0.45);
    const bw = 96, bh = 54;
    const col = inFov.aiOk ? '#22c55e' : '#f59e0b';

    pipCtx.strokeStyle = col;
    pipCtx.lineWidth = 2;
    pipCtx.strokeRect(cx - bw / 2, cy - bh / 2, bw, bh);

    // Label tag above bounding box
    const tag = `${inFov.dead ? 'defect' : inFov.species} ${inFov.conf.toFixed(2)} | ${inFov.lengthMm.toFixed(0)}mm`;
    pipCtx.font = 'bold 11px monospace';
    const tw = pipCtx.measureText(tag).width + 8;
    pipCtx.fillStyle = col;
    pipCtx.fillRect(cx - bw / 2, cy - bh / 2 - 16, tw, 16);
    pipCtx.fillStyle = '#0b0e11';
    pipCtx.fillText(tag, cx - bw / 2 + 4, cy - bh / 2 - 4);
  }

  // Subtle calibration crosshair & HUD stamp
  pipCtx.strokeStyle = 'rgba(255,255,255,0.22)';
  pipCtx.lineWidth = 1;
  pipCtx.beginPath();
  pipCtx.moveTo(pipW / 2 - 10, pipH / 2); pipCtx.lineTo(pipW / 2 + 10, pipH / 2);
  pipCtx.moveTo(pipW / 2, pipH / 2 - 10); pipCtx.lineTo(pipW / 2, pipH / 2 + 10);
  pipCtx.stroke();

  pipCtx.fillStyle = 'rgba(15, 20, 25, 0.72)';
  pipCtx.fillRect(6, 6, 134, 18);
  pipCtx.fillStyle = '#e2e8f0';
  pipCtx.font = '10px monospace';
  pipCtx.fillText(`NC900 · YOLO · ${Math.min(30, Math.round(STATE.fps / 2))} FPS`, 11, 18);

  // Mirror the live feed + counts onto the 3D laptop screen on the workbench!
  const sctx = machine.screenCtx;
  sctx.fillStyle = '#11161c';
  sctx.fillRect(0, 0, 512, 320);
  sctx.drawImage(pipCanvas, 14, 48, 310, 194);
  sctx.fillStyle = '#0ea5e9';
  sctx.font = 'bold 16px monospace';
  sctx.fillText('SHRIMP-SORT VISION // YOLOv8-SEG', 14, 28);
  sctx.fillStyle = '#94a3b8';
  sctx.font = '13px monospace';
  sctx.fillText(`TOTAL : ${STATE.processed}`, 340, 74);
  sctx.fillText(`ACC   : ${STATE.processed ? (STATE.correct / STATE.processed * 100).toFixed(1) : '--'}%`, 340, 102);
  sctx.fillText(`COM3  : CONNECTED`, 340, 130);
  machine.bins.forEach((b, idx) => {
    sctx.fillStyle = b.color;
    sctx.fillRect(340, 152 + idx * 24, 8, 14);
    sctx.fillStyle = '#e2e8f0';
    sctx.fillText(`${b.id}: ${b.weightKg.toFixed(3)} kg`, 356, 164 + idx * 24);
  });
  machine.screenTex.needsUpdate = true;
}

// ============================================================================
// 5. CAMERA PRESET SMOOTH TRANSITIONS & 3D PART INSPECTOR (RAYCAST)
// ============================================================================
const CAM_PRESETS = {
  overview: { pos: [0.34, 1.05, 1.92],   target: [0.08, 0.16, -0.06] },
  vision:   { pos: [-0.22, 0.54, 0.48],  target: [-0.22, 0.28, 0.0] },
  servos:   { pos: [0.22, 0.54, 0.54],   target: [0.22, 0.22, 0.0] },
  scales:   { pos: [0.24, 0.30, 0.68],   target: [0.22, 0.09, 0.25] },
  control:  { pos: [-0.42, 0.46, -0.14], target: [-0.24, 0.05, -0.42] }
};

let camTween = null;
function flyTo(presetKey) {
  const p = CAM_PRESETS[presetKey];
  if (!p) return;
  camTween = {
    t: 0,
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(...p.pos),
    startTgt: controls.target.clone(),
    endTgt: new THREE.Vector3(...p.target)
  };
  document.querySelectorAll('[data-cam]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.cam === presetKey);
  });
}

// Raycast click to inspect any hardware part
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', e => {
  downPos = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('pointerup', e => {
  if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(machine.root.children, true);
  const hit = hits.find(h => h.object.userData.partInfo);
  const card = $('inspector');
  if (hit) {
    const info = hit.object.userData.partInfo;
    $('inspTitle').textContent = info.title;
    $('inspSpec').textContent = info.spec;
    $('inspDesc').textContent = info.desc;
    card.classList.add('open');
  } else {
    card.classList.remove('open');
  }
});

// ============================================================================
// 6. TELEMETRY, ROUTE LOGISTICS, OXYGEN & FAO ICE PRESERVATION MODEL
// ============================================================================
const LOCATIONS = [
  { id: 'cm',  code: 'CM',  name: 'TP. Cà Mau (Cà Mau)',          lat: 9.1769,  lon: 105.1524 },
  { id: 'nc',  code: 'NC',  name: 'Năm Căn (Cà Mau)',             lat: 8.7581,  lon: 105.0022 },
  { id: 'dd',  code: 'DD',  name: 'Đầm Dơi (Cà Mau)',             lat: 8.9830,  lon: 105.1972 },
  { id: 'bl',  code: 'BL',  name: 'TP. Bạc Liêu (Bạc Liêu)',      lat: 9.2940,  lon: 105.7216 },
  { id: 'st',  code: 'ST',  name: 'TP. Sóc Trăng (Sóc Trăng)',    lat: 9.6025,  lon: 105.9739 },
  { id: 'ct',  code: 'CT',  name: 'TP. Cần Thơ (Cần Thơ)',        lat: 10.0452, lon: 105.7469 },
  { id: 'rg',  code: 'RG',  name: 'Rạch Giá (Kiên Giang)',        lat: 10.0125, lon: 105.0809 },
  { id: 'lx',  code: 'LX',  name: 'Long Xuyên (An Giang)',        lat: 10.3864, lon: 105.4352 },
  { id: 'mt',  code: 'MT',  name: 'Mỹ Tho (Tiền Giang)',          lat: 10.3600, lon: 106.3600 },
  { id: 'hcm', code: 'HCM', name: 'TP. Hồ Chí Minh (Bình Điền)',  lat: 10.7068, lon: 106.6054 },
  { id: 'bh',  code: 'BH',  name: 'Biên Hòa (Đồng Nai)',          lat: 10.9574, lon: 106.8427 },
  { id: 'vt',  code: 'VT',  name: 'TP. Vũng Tàu (BR-VT)',         lat: 10.3460, lon: 107.0843 },
  { id: 'nt',  code: 'NT',  name: 'Nha Trang (Khánh Hòa)',        lat: 12.2388, lon: 109.1967 },
  { id: 'dn',  code: 'DN',  name: 'TP. Đà Nẵng',                  lat: 16.0544, lon: 108.2022 },
  { id: 'hn',  code: 'HN',  name: 'TP. Hà Nội',                   lat: 21.0285, lon: 105.8542 }
];

// Oxygen consumption rate at 25°C (g O2 / kg shrimp / hour)
const O2_BASE_RATE = {
  mix: 0.42,
  su: 0.38,
  the: 0.42,
  cang: 0.48
};

// Extended local Vietnamese aquaculture & logistics hubs for instant offline/fast search
const EXTRA_PLACES = [
  { name: 'Cảng cá Sông Đốc, Trần Văn Thời, Cà Mau', lat: 9.0355, lon: 104.8286 },
  { name: 'Chợ đầu mối Bình Điền, Quận 8, TP. HCM', lat: 10.7068, lon: 106.6054 },
  { name: 'Chợ đầu mối Thủ Đức, TP. Thủ Đức, TP. HCM', lat: 10.8712, lon: 106.7276 },
  { name: 'Khu công nghiệp Khánh An, U Minh, Cà Mau', lat: 9.2611, lon: 105.0528 },
  { name: 'Cảng cá Gành Hào, Đông Hải, Bạc Liêu', lat: 9.0342, lon: 105.4214 },
  { name: 'Cảng cá Trần Đề, Sóc Trăng', lat: 9.4852, lon: 106.1972 },
  { name: 'Cảng Cát Lái, TP. Thủ Đức, TP. HCM', lat: 10.7618, lon: 106.7916 },
  { name: 'Sân bay Tân Sơn Nhất, TP. HCM', lat: 10.8185, lon: 106.6588 },
  { name: 'TP. Phú Quốc, Kiên Giang', lat: 10.2270, lon: 103.9632 },
  { name: 'TP. Phan Thiết, Bình Thuận', lat: 10.9289, lon: 108.1021 },
  { name: 'TP. Quy Nhơn, Bình Định', lat: 13.7820, lon: 109.2197 },
  { name: 'TP. Huế, Thừa Thiên Huế', lat: 16.4637, lon: 107.5909 },
  { name: 'TP. Hải Phòng', lat: 20.8449, lon: 106.6881 }
];

function stripVN(str) {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

function setPlaceText(which, text) {
  if (which === 'a') {
    $('inPlaceA').value = text;
    $('inPlaceAModal').value = text;
  } else {
    $('inPlaceB').value = text;
    $('inPlaceBModal').value = text;
  }
}

function reverseGeocodePoint(which, lat, lon) {
  setPlaceText(which, `${lat.toFixed(4)}, ${lon.toFixed(4)}`);
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=12&accept-language=vi`;
  fetch(url).then(r => r.ok ? r.json() : null).then(data => {
    if (!data || !data.address) return;
    const a = data.address;
    const parts = [a.suburb || a.town || a.village || a.city_district || a.county, a.city || a.state].filter(Boolean);
    const shortName = parts.length ? parts.join(', ') : (data.display_name || '').split(',').slice(0, 3).join(',');
    if (shortName) setPlaceText(which, shortName);
  }).catch(() => {});
}

async function searchPlaceNames(query) {
  const q = (query || '').trim();
  if (!q) return [];
  const qNorm = stripVN(q);

  // 1) Instant local matches (works even offline)
  const localPool = [
    ...LOCATIONS.map(l => ({ name: l.name, lat: l.lat, lon: l.lon, src: 'Gợi ý nhanh' })),
    ...EXTRA_PLACES.map(l => ({ name: l.name, lat: l.lat, lon: l.lon, src: 'Cảng / Đầu mối' }))
  ];
  const localHits = localPool.filter(p => stripVN(p.name).includes(qNorm)).slice(0, 4);

  // 2) Live OpenStreetMap Nominatim search across Vietnam
  let remoteHits = [];
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=vn&limit=5&accept-language=vi&q=${encodeURIComponent(q)}`;
    const res = await fetch(url);
    if (res.ok) {
      const items = await res.json();
      remoteHits = items.map(it => ({
        name: it.display_name.split(',').slice(0, 3).join(', '),
        lat: Number(it.lat),
        lon: Number(it.lon),
        src: 'Bản đồ OSM'
      }));
    }
  } catch { /* fallback to localHits */ }

  // Deduplicate by approximate proximity
  const combined = [...localHits];
  for (const r of remoteHits) {
    if (!combined.some(c => Math.hypot(c.lat - r.lat, c.lon - r.lon) < 0.02)) {
      combined.push(r);
    }
  }
  return combined.slice(0, 6);
}

function renderSuggestions(which, listEl, results) {
  if (!results.length) {
    listEl.innerHTML = '<div class="suggest-item" style="color:var(--muted)">Không tìm thấy địa danh phù hợp</div>';
    listEl.classList.add('open');
    return;
  }
  listEl.innerHTML = results.map((r, i) => `
    <div class="suggest-item" data-idx="${i}">
      ${r.name}
      <small>${r.lat.toFixed(4)}, ${r.lon.toFixed(4)} · ${r.src}</small>
    </div>
  `).join('');
  listEl.classList.add('open');
  listEl.querySelectorAll('.suggest-item').forEach(el => {
    el.onclick = () => {
      const pick = results[Number(el.dataset.idx)];
      if (!pick) return;
      if (which === 'a') {
        ROUTE_GPS.a = { lat: pick.lat, lon: pick.lon };
        $('routeOrigin').value = 'custom';
      } else {
        ROUTE_GPS.b = { lat: pick.lat, lon: pick.lon };
        $('routeDest').value = 'custom';
      }
      setPlaceText(which, pick.name);
      listEl.classList.remove('open');
      updateGpsRoute(true);
    };
  });
}

function bindPlaceSearch(which, inputId, btnId, sugId) {
  const input = $(inputId);
  const btn = $(btnId);
  const sug = $(sugId);
  let timer = null;

  const runSearch = async (autoSelectFirst = false) => {
    const q = input.value.trim();
    if (!q) { sug.classList.remove('open'); return; }
    const results = await searchPlaceNames(q);
    if (autoSelectFirst && results.length > 0) {
      const pick = results[0];
      if (which === 'a') {
        ROUTE_GPS.a = { lat: pick.lat, lon: pick.lon };
        $('routeOrigin').value = 'custom';
      } else {
        ROUTE_GPS.b = { lat: pick.lat, lon: pick.lon };
        $('routeDest').value = 'custom';
      }
      setPlaceText(which, pick.name);
      sug.classList.remove('open');
      updateGpsRoute(true);
      return;
    }
    renderSuggestions(which, sug, results);
  };

  input.addEventListener('input', () => {
    // Keep drawer & modal inputs synced
    const otherId = inputId.endsWith('Modal') ? inputId.replace('Modal', '') : `${inputId}Modal`;
    if ($(otherId)) $(otherId).value = input.value;
    clearTimeout(timer);
    if (input.value.trim().length < 2) { sug.classList.remove('open'); return; }
    timer = setTimeout(() => runSearch(false), 320);
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(timer);
      runSearch(true);
    } else if (e.key === 'Escape') {
      sug.classList.remove('open');
    }
  });

  btn.addEventListener('click', () => {
    clearTimeout(timer);
    runSearch(true);
  });

  document.addEventListener('click', e => {
    if (!sug.contains(e.target) && e.target !== input && e.target !== btn) {
      sug.classList.remove('open');
    }
  });
}

function swapOriginDest() {
  const tmpGps = ROUTE_GPS.a;
  ROUTE_GPS.a = ROUTE_GPS.b;
  ROUTE_GPS.b = tmpGps;
  const tmpTxt = $('inPlaceA').value;
  setPlaceText('a', $('inPlaceB').value);
  setPlaceText('b', tmpTxt);
  const tmpSel = $('routeOrigin').value;
  $('routeOrigin').value = $('routeDest').value;
  $('routeDest').value = tmpSel;
  updateGpsRoute(true);
}

// GPS Route State (Origin A & Destination B)
const ROUTE_GPS = {
  a: { lat: 9.1769, lon: 105.1524 },  // TP. Cà Mau
  b: { lat: 10.7068, lon: 106.6054 }, // TP. HCM (Bình Điền)
  pickTarget: 'a',                    // 'a' | 'b'
  map: null,
  markerA: null,
  markerB: null,
  routeLine: null,
  expanded: false
};

function haversineRoadKm(a, b) {
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  const straightKm = 2 * R * Math.asin(Math.sqrt(h));
  if (straightKm < 0.5) return 1;
  return Math.round(straightKm * 1.28);
}

function setPickTarget(target) {
  ROUTE_GPS.pickTarget = target;
  ['btnPickA', 'btnPickAModal'].forEach(id => $(id).classList.toggle('active-a', target === 'a'));
  ['btnPickB', 'btnPickBModal'].forEach(id => $(id).classList.toggle('active-b', target === 'b'));
}

function updateGpsRoute(fitBounds = false) {
  const { a, b } = ROUTE_GPS;
  $('outGpsA').textContent = `${a.lat.toFixed(4)}, ${a.lon.toFixed(4)}`;
  $('outGpsB').textContent = `${b.lat.toFixed(4)}, ${b.lon.toFixed(4)}`;

  if (ROUTE_GPS.markerA) ROUTE_GPS.markerA.setLatLng([a.lat, a.lon]);
  if (ROUTE_GPS.markerB) ROUTE_GPS.markerB.setLatLng([b.lat, b.lon]);

  // Immediate GPS Haversine estimate + straight dashed preview
  const estKm = haversineRoadKm(a, b);
  $('inDist').value = estKm;
  $('routeSrcLbl').textContent = 'GPS';
  syncEtaFromDistance();

  if (ROUTE_GPS.routeLine) {
    ROUTE_GPS.routeLine.setLatLngs([[a.lat, a.lon], [b.lat, b.lon]]);
    ROUTE_GPS.routeLine.setStyle({ dashArray: '6, 6' });
  }
  if (fitBounds && ROUTE_GPS.map) {
    ROUTE_GPS.map.fitBounds([[a.lat, a.lon], [b.lat, b.lon]], { padding: [26, 26], maxZoom: 12 });
  }

  // Try fetching actual driving road route from OSRM (gracefully falls back to GPS estimate if offline)
  const reqId = (ROUTE_GPS._reqId = (ROUTE_GPS._reqId || 0) + 1);
  const url = `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=simplified&geometries=geojson`;
  fetch(url).then(r => r.ok ? r.json() : null).then(data => {
    if (reqId !== ROUTE_GPS._reqId || !data || !data.routes || !data.routes[0]) return;
    const rt = data.routes[0];
    const roadKm = Math.max(1, Math.round(rt.distance / 1000));
    $('inDist').value = roadKm;
    $('routeSrcLbl').textContent = 'Đường bộ';
    syncEtaFromDistance();
    if (ROUTE_GPS.routeLine && rt.geometry && rt.geometry.coordinates) {
      const latlngs = rt.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
      ROUTE_GPS.routeLine.setLatLngs(latlngs);
      ROUTE_GPS.routeLine.setStyle({ dashArray: null });
    }
  }).catch(() => {});
}

function initGpsMap() {
  if (typeof window.L === 'undefined' || ROUTE_GPS.map) return;
  const L = window.L;
  const map = L.map('mapContainer', { zoomControl: true, attributionControl: false })
    .setView([9.95, 105.85], 7);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18
  }).addTo(map);

  const iconA = L.divIcon({ className: '', html: '<div class="gps-pin pin-a">A</div>', iconSize: [22, 22], iconAnchor: [11, 11] });
  const iconB = L.divIcon({ className: '', html: '<div class="gps-pin pin-b">B</div>', iconSize: [22, 22], iconAnchor: [11, 11] });

  const markerA = L.marker([ROUTE_GPS.a.lat, ROUTE_GPS.a.lon], { icon: iconA, draggable: true }).addTo(map);
  const markerB = L.marker([ROUTE_GPS.b.lat, ROUTE_GPS.b.lon], { icon: iconB, draggable: true }).addTo(map);
  const routeLine = L.polyline([[ROUTE_GPS.a.lat, ROUTE_GPS.a.lon], [ROUTE_GPS.b.lat, ROUTE_GPS.b.lon]], {
    color: '#0ea5e9', weight: 3, opacity: 0.9
  }).addTo(map);

  markerA.on('dragend', () => {
    const p = markerA.getLatLng();
    ROUTE_GPS.a = { lat: p.lat, lon: p.lng };
    $('routeOrigin').value = 'custom';
    reverseGeocodePoint('a', p.lat, p.lng);
    updateGpsRoute(false);
  });
  markerB.on('dragend', () => {
    const p = markerB.getLatLng();
    ROUTE_GPS.b = { lat: p.lat, lon: p.lng };
    $('routeDest').value = 'custom';
    reverseGeocodePoint('b', p.lat, p.lng);
    updateGpsRoute(false);
  });

  map.on('click', e => {
    const { lat, lng } = e.latlng;
    if (ROUTE_GPS.pickTarget === 'a') {
      ROUTE_GPS.a = { lat, lon: lng };
      $('routeOrigin').value = 'custom';
      reverseGeocodePoint('a', lat, lng);
      setPickTarget('b'); // auto-advance to B for fast 2-click picking
    } else {
      ROUTE_GPS.b = { lat, lon: lng };
      $('routeDest').value = 'custom';
      reverseGeocodePoint('b', lat, lng);
    }
    updateGpsRoute(false);
  });

  ROUTE_GPS.map = map;
  ROUTE_GPS.markerA = markerA;
  ROUTE_GPS.markerB = markerB;
  ROUTE_GPS.routeLine = routeLine;
}

function toggleMapExpand(expand) {
  ROUTE_GPS.expanded = expand;
  const modal = $('mapModal');
  const mapEl = $('mapContainer');
  if (expand) {
    modal.classList.add('open');
    $('mapModalBody').appendChild(mapEl);
    mapEl.style.height = '100%';
    mapEl.style.border = '0';
  } else {
    modal.classList.remove('open');
    const toolbar = document.querySelector('#tab-fao .map-toolbar');
    toolbar.insertAdjacentElement('afterend', mapEl);
    mapEl.style.height = '195px';
    mapEl.style.border = '1px solid var(--border)';
  }
  if (ROUTE_GPS.map) {
    setTimeout(() => {
      ROUTE_GPS.map.invalidateSize();
      ROUTE_GPS.map.fitBounds(
        [[ROUTE_GPS.a.lat, ROUTE_GPS.a.lon], [ROUTE_GPS.b.lat, ROUTE_GPS.b.lon]],
        { padding: [30, 30], maxZoom: 12 }
      );
    }, 60);
  }
}

function initRouteSelectors() {
  const opts = '<option value="custom">Tọa độ GPS tùy chọn</option>' +
    LOCATIONS.map(l => `<option value="${l.id}">${l.name}</option>`).join('');
  $('routeOrigin').innerHTML = opts;
  $('routeDest').innerHTML = opts;
  $('routeOrigin').value = 'cm';
  $('routeDest').value = 'hcm';
  initGpsMap();
  syncRouteFromDropdowns();
}

function syncRouteFromDropdowns() {
  const orig = LOCATIONS.find(l => l.id === $('routeOrigin').value);
  const dest = LOCATIONS.find(l => l.id === $('routeDest').value);
  if (orig) {
    ROUTE_GPS.a = { lat: orig.lat, lon: orig.lon };
    setPlaceText('a', orig.name);
  }
  if (dest) {
    ROUTE_GPS.b = { lat: dest.lat, lon: dest.lon };
    setPlaceText('b', dest.name);
  }
  updateGpsRoute(true);
}

function syncEtaFromDistance() {
  const distKm = Math.max(1, Number($('inDist').value) || 0);
  const spd = Math.max(15, Number($('inTruckSpd').value) || 55);
  // Transit hours = travel time + 0.5h loading/unloading buffer
  const etaHr = Number((distKm / spd + 0.5).toFixed(1));
  $('outDistKm').textContent = `${distKm} km`;
  $('outEtaHr').textContent = `${etaHr.toFixed(1)} giờ`;
  $('inTime').value = etaHr;
  calculateFAOIce();
}

function updateCrateLabels() {
  const labels = PARAMS.mode === 'species'
    ? ['Tôm sú', 'Tôm thẻ', 'Tôm càng xanh', 'Lỗi / Chết']
    : ['Nhỏ (<25g)', 'Vừa (25–50g)', 'Lớn (>50g)', 'Lỗi / Chết'];
  machine.bins.forEach((b, i) => {
    const tex = createCrateLabelTexture(b.id, labels[i], b.color);
    b.labelPlate.material.map.dispose();
    b.labelPlate.material.map = tex;
    b.labelPlate.material.needsUpdate = true;
    b.modeLabel = labels[i];
  });
}

function updateTelemetryUI() {
  const p = STATE.processed;
  $('kpiCount').textContent = p;
  $('kpiAcc').textContent = p ? `${(STATE.correct / p * 100).toFixed(1)}%` : '—';
  $('kpiCmd').textContent = STATE.cmdTotal ? `${(STATE.cmdOk / STATE.cmdTotal * 100).toFixed(1)}%` : '—';
  const kgh = STATE.runSeconds > 1 ? (STATE.totalMassKg / (STATE.runSeconds / 3600)) : 0;
  $('kpiRate').textContent = `${kgh.toFixed(1)} kg/h`;

  const maxW = Math.max(0.5, ...machine.bins.map(b => b.weightKg));
  $('binScales').innerHTML = machine.bins.map(b => {
    const pct = Math.min(100, (b.weightKg / maxW) * 100);
    return `
      <div class="scale-row">
        <div class="scale-head">
          <span><i class="swatch" style="background:${b.color}"></i><strong>${b.id}</strong> · ${b.modeLabel || ''}</span>
          <span class="mono">${b.weightKg.toFixed(3)} kg <small>(${b.count})</small></span>
        </div>
        <div class="scale-bar"><div style="width:${pct}%;background:${b.color}"></div></div>
      </div>`;
  }).join('');

  calculateFAOIce();
}

function calculateFAOIce() {
  const simKg = machine.bins.reduce((s, b) => s + b.weightKg, 0);
  const m = $('massSource').value === 'sim' ? simKg : Math.max(0, Number($('massManual').value) || 0);
  const T1 = Number($('inT1').value) || 0;
  const Tenv = Number($('inTenv').value) || 0;
  const T2 = Number($('inT2').value) || 0;
  const t = Math.max(0, Number($('inTime').value) || 0);
  const A = Math.max(0, Number($('inArea').value) || 0);
  const U = Math.max(0, Number($('inU').value) || 0);

  // 1) Exact FAO Thermal Ice Balance (Report Section 2.5):
  // Qs = m * c * max(0, T1 - T2), c = 3.35 kJ/(kg·K)
  // Qp = 3.6 * U * A * max(0, Tenv - T2) * t
  // M_ice = (Qs + Qp) / 334.7
  const c = 3.35;
  const Qs = m * c * Math.max(0, T1 - T2);
  const Qp = 3.6 * U * A * Math.max(0, Tenv - T2) * t;
  const Qtotal = Qs + Qp;
  const Mice = Qtotal / 334.7;
  const MiceSafe = Mice * 1.15; // +15% field safety reserve

  $('outMass').textContent = `${m.toFixed(2)} kg`;
  $('outQs').textContent = `${Qs.toFixed(1)} kJ`;
  $('outQp').textContent = `${Qp.toFixed(1)} kJ`;
  $('outQtotal').textContent = `${Qtotal.toFixed(1)} kJ`;
  $('outIce').textContent = `${Mice.toFixed(2)} kg`;
  $('outIceSafe').textContent = `${MiceSafe.toFixed(2)} kg`;

  // 2) Live-Transport Oxygen Prediction (Q10 = 2.0 metabolic respiration model):
  // M_O2 (g) = m * R_base * 2^((T_water - 25) / 10) * t
  // V_O2 (L gas at STP, ~1.31 g/L) = (M_O2 / 1.31) * safetyFactor
  const spKey = $('o2Species').value;
  const rBase = O2_BASE_RATE[spKey] ?? 0.42;
  const waterT = Number($('inWaterT').value) || 20;
  const safety = Math.max(1.0, Number($('inO2Safety').value) || 1.5);
  const q10Factor = Math.pow(2, (waterT - 25) / 10);
  const o2Grams = m * rBase * q10Factor * t;
  const o2Liters = (o2Grams / 1.31) * safety;
  const o2FlowLpm = t > 0 ? o2Liters / (t * 60) : 0;
  const o2Tanks40L = o2Liters / 6000; // 40L cylinder @ 150 bar = 6000 L O2 gas

  $('outO2Gram').textContent = `${o2Grams.toFixed(1)} g`;
  $('outO2Liter').textContent = `${o2Liters.toFixed(1)} L`;
  $('outO2Flow').textContent = `${o2FlowLpm.toFixed(2)} L/phút`;
  $('outO2Tank').textContent = `${o2Tanks40L.toFixed(3)} bình`;
}

function syncRunBadge() {
  const dot = $('statusDot');
  const txt = $('statusText');
  const alertBar = $('lowConfBanner');
  if (STATE.running) {
    dot.className = 'status-dot run';
    txt.textContent = 'ĐANG VẬN HÀNH';
    alertBar.hidden = true;
  } else if (STATE.pausedByLowConf) {
    dot.className = 'status-dot warn';
    txt.textContent = 'TẠM DỪNG · ĐỘ TIN CẬY THẤP';
    alertBar.hidden = false;
  } else {
    dot.className = 'status-dot stop';
    txt.textContent = 'ĐÃ DỪNG';
    alertBar.hidden = true;
  }
}

// ============================================================================
// 7. UI EVENT BINDINGS
// ============================================================================
$('btnStart').onclick = () => {
  STATE.running = true;
  STATE.pausedByLowConf = false;
  syncRunBadge();
  addLog('Khởi động băng tải và cấp liệu', 'ok');
};
$('btnStop').onclick = () => {
  STATE.running = false;
  STATE.pausedByLowConf = false;
  syncRunBadge();
  addLog('Dừng băng tải theo lệnh người vận hành', 'warn');
};
$('btnResume').onclick = () => {
  STATE.running = true;
  STATE.pausedByLowConf = false;
  syncRunBadge();
  addLog('Xác nhận kiểm tra mẫu — Tiếp tục cấp liệu', 'ok');
};
$('btnReset').onclick = () => {
  for (const it of STATE.items) scene.remove(it.mesh);
  STATE.items = [];
  Object.assign(STATE, {
    running: false, pausedByLowConf: false, spawnTimer: 0.8,
    seqId: 0, processed: 0, correct: 0, cmdTotal: 0, cmdOk: 0,
    totalMassKg: 0, runSeconds: 0, lastDetect: null
  });
  for (const b of machine.bins) {
    b.weightKg = 0;
    b.count = 0;
    // Remove settled shrimp groups inside crate
    b.crateGroup.children.filter(ch => ch.isGroup).forEach(ch => b.crateGroup.remove(ch));
  }
  syncRunBadge();
  updateTelemetryUI();
  addLog('Đã đặt lại hệ thống và trừ bì 4 cân HX711', 'info');
};

$('modeSelect').onchange = e => {
  PARAMS.mode = e.target.value;
  updateCrateLabels();
  updateTelemetryUI();
  addLog(`Chuyển chế độ phân loại: ${PARAMS.mode === 'species' ? 'Theo loài' : 'Theo kích thước'}`, 'info');
};

function bindRange(id, valId, fmt, setter) {
  const el = $(id);
  const out = $(valId);
  const apply = () => {
    const v = Number(el.value);
    setter(v);
    out.textContent = fmt(v);
  };
  el.addEventListener('input', apply);
  apply();
}

bindRange('rngSpeed', 'valSpeed', v => `${v} mm/s`, v => { PARAMS.speedMps = v / 1000; });
bindRange('rngRate',  'valRate',  v => `${v} con/phút`, v => { PARAMS.ratePerMin = v; });
bindRange('rngAcc',   'valAcc',   v => `${v}%`, v => { PARAMS.aiAccuracy = v / 100; });
bindRange('rngCmd',   'valCmd',   v => `${v}%`, v => { PARAMS.cmdSuccess = v / 100; });
bindRange('rngDead',  'valDead',  v => `${v}%`, v => { PARAMS.deadRate = v / 100; });

$('chkAutoPause').onchange = e => { PARAMS.autoPauseLowConf = e.target.checked; };

// Drawer tabs
document.querySelectorAll('[data-tab]').forEach(btn => {
  btn.onclick = () => {
    const key = btn.dataset.tab;
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === `tab-${key}`));
    if (key === 'fao' && ROUTE_GPS.map) {
      setTimeout(() => {
        ROUTE_GPS.map.invalidateSize();
        ROUTE_GPS.map.fitBounds(
          [[ROUTE_GPS.a.lat, ROUTE_GPS.a.lon], [ROUTE_GPS.b.lat, ROUTE_GPS.b.lon]],
          { padding: [24, 24], maxZoom: 12 }
        );
      }, 50);
    }
  };
});

// GPS Map picker & Place Search bindings
$('btnPickA').onclick = $('btnPickAModal').onclick = () => setPickTarget('a');
$('btnPickB').onclick = $('btnPickBModal').onclick = () => setPickTarget('b');
$('btnSwapAB').onclick = $('btnSwapABModal').onclick = swapOriginDest;
$('btnExpandMap').onclick = () => toggleMapExpand(true);
$('btnCloseMapModal').onclick = () => toggleMapExpand(false);

bindPlaceSearch('a', 'inPlaceA', 'btnFindA', 'sugA');
bindPlaceSearch('b', 'inPlaceB', 'btnFindB', 'sugB');
bindPlaceSearch('a', 'inPlaceAModal', 'btnFindAModal', 'sugAModal');
bindPlaceSearch('b', 'inPlaceBModal', 'btnFindBModal', 'sugBModal');

// Camera preset buttons
document.querySelectorAll('[data-cam]').forEach(btn => {
  btn.onclick = () => flyTo(btn.dataset.cam);
});

// Drawer & PIP toggles
$('btnToggleDrawer').onclick = () => {
  $('drawer').classList.toggle('collapsed');
};
$('btnCloseInsp').onclick = () => $('inspector').classList.remove('open');

// Route, Oxygen & FAO model inputs
$('routeOrigin').addEventListener('change', syncRouteFromDropdowns);
$('routeDest').addEventListener('change', syncRouteFromDropdowns);
$('inDist').addEventListener('input', syncEtaFromDistance);
$('inTruckSpd').addEventListener('input', syncEtaFromDistance);
['massSource', 'massManual', 'o2Species', 'inWaterT', 'inO2Safety', 'inT1', 'inTenv', 'inT2', 'inTime', 'inArea', 'inU'].forEach(id => {
  $(id).addEventListener('input', calculateFAOIce);
  $(id).addEventListener('change', calculateFAOIce);
});
$('massSource').addEventListener('change', () => {
  $('massManual').disabled = $('massSource').value === 'sim';
});

// ============================================================================
// 8. RESIZE & ANIMATION LOOP
// ============================================================================
function onResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
onResize();

initRouteSelectors();
updateCrateLabels();
updateTelemetryUI();
syncRunBadge();
addLog('Hệ thống sẵn sàng · Băng tải 15×100cm · Camera NC900 · Arduino Uno R3', 'ok');

let lastTime = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  STATE.fpsAccum += dt;
  STATE.fpsFrames++;
  if (STATE.fpsAccum >= 0.5) {
    STATE.fps = STATE.fpsFrames / STATE.fpsAccum;
    STATE.fpsAccum = 0;
    STATE.fpsFrames = 0;
  }

  // Smooth camera preset tween
  if (camTween) {
    camTween.t = Math.min(1, camTween.t + dt * 2.2);
    const e = 1 - Math.pow(1 - camTween.t, 3);
    camera.position.lerpVectors(camTween.startPos, camTween.endPos, e);
    controls.target.lerpVectors(camTween.startTgt, camTween.endTgt, e);
    if (camTween.t >= 1) camTween = null;
  }
  controls.update();

  stepSimulation(dt);
  renderNC900Feed();
  renderer.render(scene, camera);
});
