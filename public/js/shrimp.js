import * as THREE from 'three';
import { createShrimpShellTexture } from './textures.js';

export const SPECIES = {
  su: {
    name: 'Tôm sú',
    latin: 'Penaeus monodon',
    massRange: [28, 58],
    lenRange: [135, 185], // mm
    shelfLife: '8–9 ngày (ướp đá)'
  },
  the: {
    name: 'Tôm thẻ chân trắng',
    latin: 'Litopenaeus vannamei',
    massRange: [14, 28],
    lenRange: [105, 145],
    shelfLife: '9 ngày (ướp đá ngay)'
  },
  cang: {
    name: 'Tôm càng xanh',
    latin: 'Macrobrachium rosenbergii',
    massRange: [38, 95],
    lenRange: [145, 220],
    shelfLife: 'Tối đa 5 ngày ở 0°C (nên ≤ 3 ngày)'
  }
};

// Shared material & geometry cache for 60 FPS even with 100+ shrimp in crates
const matCache = {};
const sharedGeo = {};

function getMaterials(key, dead) {
  const id = dead ? 'dead' : key;
  if (matCache[id]) return matCache[id];

  const shellTex = createShrimpShellTexture(key, dead);
  const shell = new THREE.MeshPhysicalMaterial({
    map: shellTex,
    roughness: dead ? 0.55 : 0.18,
    metalness: 0.04,
    clearcoat: dead ? 0.2 : 1.0,
    clearcoatRoughness: 0.12,
    transmission: dead ? 0.0 : key === 'the' ? 0.18 : 0.05,
    thickness: 0.015
  });

  const tailColor = dead ? 0xa57a6f : key === 'su' ? 0x6b2f24 : key === 'the' ? 0xc29e96 : 0x265a73;
  const tail = new THREE.MeshPhysicalMaterial({
    color: tailColor,
    roughness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.18
  });

  const legColor = dead ? 0x9b796e : key === 'su' ? 0x5c4738 : key === 'the' ? 0xd9cfc4 : 0x256b8e;
  const leg = new THREE.MeshStandardMaterial({ color: legColor, roughness: 0.4 });

  const claw = new THREE.MeshPhysicalMaterial({
    color: dead ? 0x7b6a64 : 0x1b6399,
    roughness: 0.22,
    clearcoat: 0.85
  });

  const eye = new THREE.MeshStandardMaterial({ color: 0x090b0d, roughness: 0.1, metalness: 0.2 });

  matCache[id] = { shell, tail, leg, claw, eye };
  return matCache[id];
}

function getSharedGeos() {
  if (sharedGeo.ready) return sharedGeo;
  // Smooth continuous tapered body geometry built along a natural shrimp spine curve
  function buildTaperedBodyGeo(curl) {
    const pts = [];
    const segs = 18;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs; // 0 = head tip, 1 = tail base
      const x = 0.036 - t * 0.112;
      const y = 0.011 + Math.sin(t * Math.PI) * 0.0085 - (curl > 1 ? t * t * 0.007 : 0);
      const z = Math.sin(Math.pow(t, 1.35) * Math.PI * 0.9) * 0.016 * curl;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const radialSegs = 12;
    const tubularSegs = 22;
    const frames = curve.computeFrenetFrames(tubularSegs, false);
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= tubularSegs; i++) {
      const u = i / tubularSegs;
      const p = curve.getPointAt(u);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      // Tapered anatomical cross-section: slightly taller vertically, smoothly tapering to tail
      let rad;
      if (u < 0.12) rad = 0.004 + (u / 0.12) * 0.0085;        // rostrum -> carapace front
      else if (u < 0.35) rad = 0.0125;                        // full cephalothorax
      else rad = 0.0125 * (1 - ((u - 0.35) / 0.65) * 0.76);   // smooth tapered abdomen

      for (let j = 0; j <= radialSegs; j++) {
        const v = (j / radialSegs) * Math.PI * 2;
        const cos = Math.cos(v);
        const sin = Math.sin(v);
        // Slightly laterally compressed (shrimp are taller than wide)
        const rx = rad * 1.08;
        const rz = rad * 0.84;
        const vx = p.x + (cos * rx) * N.x + (sin * rz) * B.x;
        const vy = p.y + (cos * rx) * N.y + (sin * rz) * B.y;
        const vz = p.z + (cos * rx) * N.z + (sin * rz) * B.z;
        positions.push(vx, vy, vz);
        uvs.push(u * 2.2, j / radialSegs);
      }
    }

    const row = radialSegs + 1;
    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * row + j;
        const b = (i + 1) * row + j;
        const c = (i + 1) * row + (j + 1);
        const d = i * row + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  sharedGeo.bodyLive = buildTaperedBodyGeo(0.75);
  sharedGeo.bodyDead = buildTaperedBodyGeo(1.55);
  sharedGeo.eye = new THREE.SphereGeometry(0.0028, 8, 8);
  sharedGeo.rostrum = new THREE.ConeGeometry(0.0026, 0.022, 6);
  sharedGeo.leg = new THREE.CylinderGeometry(0.0007, 0.0004, 0.016, 4);
  sharedGeo.uropod = new THREE.SphereGeometry(0.005, 8, 6);
  sharedGeo.clawSeg = new THREE.CylinderGeometry(0.0022, 0.0032, 0.052, 7);
  sharedGeo.clawHand = new THREE.SphereGeometry(0.0046, 8, 6);

  // Curved antenna tubes (left and right)
  const curveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.028, 0.009, 0.005),
    new THREE.Vector3(0.056, 0.013, 0.015),
    new THREE.Vector3(0.095, 0.007, 0.032)
  ]);
  const curveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.028, 0.009, -0.005),
    new THREE.Vector3(0.056, 0.013, -0.015),
    new THREE.Vector3(0.095, 0.007, -0.032)
  ]);
  sharedGeo.antL = new THREE.TubeGeometry(curveL, 10, 0.0006, 4, false);
  sharedGeo.antR = new THREE.TubeGeometry(curveR, 10, 0.0006, 4, false);
  sharedGeo.ready = true;
  return sharedGeo;
}

/**
 * Builds a realistic metric-scale 3D shrimp (approx 11–20 cm long in real-world meters: 0.11–0.20 m).
 */
export function createShrimpMesh(speciesKey, massGrams, dead = false) {
  const g = new THREE.Group();
  const mats = getMaterials(speciesKey, dead);
  const geo = getSharedGeos();

  // Base model length ~0.125m; scale smoothly by mass
  const scale = 0.85 + Math.min(Math.max((massGrams - 14) / 80, 0), 1) * 0.55;

  // Continuous smooth tapered carapace + abdomen mesh
  const body = new THREE.Mesh(dead ? geo.bodyDead : geo.bodyLive, mats.shell);
  body.castShadow = true;
  g.add(body);

  // Rostrum (pointed head spine)
  const rostrum = new THREE.Mesh(geo.rostrum, mats.tail);
  rostrum.rotation.z = -Math.PI * 0.42;
  rostrum.position.set(0.044, 0.015, 0);
  g.add(rostrum);

  // Paired walking legs / pleopods along the underside
  const curl = dead ? 1.55 : 0.75;
  for (let i = 0; i < 5; i++) {
    const t = 0.25 + i * 0.11;
    const x = 0.036 - t * 0.112;
    const y = 0.006 + Math.sin(t * Math.PI) * 0.005;
    const zCurve = Math.sin(Math.pow(t, 1.35) * Math.PI * 0.9) * 0.016 * curl;
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(geo.leg, mats.leg);
      leg.position.set(x, y, zCurve + side * 0.008);
      leg.rotation.x = side * 0.65;
      leg.rotation.z = 0.25;
      g.add(leg);
    }
  }

  // Tail fan (telson + uropods)
  const tailX = -0.074;
  const tailZ = Math.sin(0.85 * Math.PI) * 0.014 * curl;
  for (let k = -1; k <= 1; k++) {
    const fin = new THREE.Mesh(geo.uropod, mats.tail);
    fin.scale.set(2.2, 0.22, 0.9);
    fin.position.set(tailX - 0.008, 0.007, tailZ + k * 0.0065);
    fin.rotation.y = k * 0.45 - 0.2 * curl;
    g.add(fin);
  }

  // Paired black stalked eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(geo.eye, mats.eye);
    eye.position.set(0.036, 0.0155, side * 0.0075);
    g.add(eye);
  }

  // Long sweeping antennae
  g.add(new THREE.Mesh(geo.antL, mats.leg));
  g.add(new THREE.Mesh(geo.antR, mats.leg));

  // Long blue chelipeds for Macrobrachium rosenbergii (tôm càng xanh)
  if (speciesKey === 'cang') {
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(geo.clawSeg, mats.claw);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = -side * 0.22;
      arm.position.set(0.056, 0.008, side * 0.016);
      arm.castShadow = true;
      g.add(arm);

      const pincer = new THREE.Mesh(geo.clawHand, mats.claw);
      pincer.scale.set(2.1, 0.65, 0.7);
      pincer.position.set(0.084, 0.008, side * 0.022);
      pincer.rotation.y = -side * 0.15;
      g.add(pincer);
    }
  }

  // Shrimp naturally lie slightly on their side on a flat conveyor belt
  g.rotation.x = (dead ? 0.95 : 0.55) * (Math.random() > 0.5 ? 1 : -1);
  g.scale.setScalar(scale);
  return g;
}
