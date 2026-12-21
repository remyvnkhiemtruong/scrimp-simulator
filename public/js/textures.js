import * as THREE from 'three';

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

export function createBrushedMetalTexture() {
  const c = makeCanvas(512, 512, (g, w, h) => {
    g.fillStyle = '#cfd6dc';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const v = 195 + Math.floor(Math.random() * 28);
      g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
      g.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 600; i++) {
      g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(60,70,80,0.08)';
      g.fillRect(Math.random() * w, Math.random() * h, 40 + Math.random() * 140, 1);
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAluminumExtrusionTexture() {
  const c = makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#c8d0d6';
    g.fillRect(0, 0, w, h);
    // Brushed lines
    for (let i = 0; i < 400; i++) {
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(0, Math.random() * h, w, 1);
    }
    // T-slot center groove
    g.fillStyle = '#48525a';
    g.fillRect(0, h * 0.36, w, h * 0.28);
    g.fillStyle = '#242a30';
    g.fillRect(0, h * 0.42, w, h * 0.16);
    // Bevel highlights
    g.fillStyle = '#eef3f7';
    g.fillRect(0, h * 0.34, w, 4);
    g.fillStyle = '#8b96a0';
    g.fillRect(0, h * 0.64, w, 4);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createConveyorBeltTextures() {
  // Food-grade matte slate-blue PU seafood conveyor belt (high contrast for pale Litopenaeus vannamei)
  const diffuse = makeCanvas(256, 512, (g, w, h) => {
    g.fillStyle = '#47657d';
    g.fillRect(0, 0, w, h);
    // Fine diamond/woven food-grade grip texture
    g.fillStyle = '#3d586e';
    for (let y = 0; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        if (((x + y) / 8) % 2 === 0) g.fillRect(x, y, 4, 4);
      }
    }
    // Subtle transverse tracking seams
    g.fillStyle = '#334a5d';
    for (let y = 0; y < h; y += 64) {
      g.fillRect(0, y, w, 3);
    }
    // Edge guide bands
    g.fillStyle = '#56758f';
    g.fillRect(0, 0, 12, h);
    g.fillRect(w - 12, 0, 12, h);
    // Subtle wet moisture micro-speckles
    for (let i = 0; i < 800; i++) {
      g.fillStyle = 'rgba(210,235,255,0.08)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });

  const bump = makeCanvas(256, 512, (g, w, h) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#a8a8a8';
    for (let y = 0; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        if (((x + y) / 8) % 2 === 0) g.fillRect(x, y, 4, 4);
      }
    }
    g.fillStyle = '#606060';
    for (let y = 0; y < h; y += 64) {
      g.fillRect(0, y, w, 3);
    }
  });

  const map = new THREE.CanvasTexture(diffuse);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 5);
  map.rotation = Math.PI / 2;
  map.center.set(0.5, 0.5);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 5);
  bumpMap.rotation = Math.PI / 2;
  bumpMap.center.set(0.5, 0.5);

  return { map, bumpMap };
}

export function createWorkshopFloorTexture() {
  const c = makeCanvas(512, 512, (g, w, h) => {
    g.fillStyle = '#c4c9cc';
    g.fillRect(0, 0, w, h);
    // Concrete aggregate noise
    for (let i = 0; i < 14000; i++) {
      const shade = 165 + Math.floor(Math.random() * 48);
      g.fillStyle = `rgba(${shade},${shade + 2},${shade + 3},0.16)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    // Subtle industrial tile joint lines
    g.strokeStyle = 'rgba(90,98,104,0.35)';
    g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, w - 3, h - 3);
    g.beginPath();
    g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
    g.moveTo(0, h / 2); g.lineTo(w, h / 2);
    g.stroke();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createArduinoTexture() {
  const c = makeCanvas(512, 384, (g, w, h) => {
    // Authentic Arduino Uno R3 teal-blue solder mask
    g.fillStyle = '#006f78';
    g.fillRect(0, 0, w, h);
    // Subtle copper traces
    g.strokeStyle = '#0d8590';
    g.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      g.beginPath();
      g.moveTo(90 + i * 14, 38);
      g.lineTo(90 + i * 14, 155);
      g.lineTo(140 + i * 10, 195);
      g.stroke();
    }
    // White silkscreen border & text
    g.strokeStyle = '#eaf6f7';
    g.lineWidth = 3;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#ffffff';
    g.font = 'bold 30px monospace';
    g.fillText('ARDUINO', 190, 96);
    g.font = 'bold 20px monospace';
    g.fillText('UNO R3', 190, 124);
    g.font = '13px monospace';
    g.fillText('ATmega328P · 16MHz', 180, 150);
    // Pin labels
    g.font = 'bold 12px monospace';
    g.fillText('DIGITAL (PWM~)  13 12 11 10 9 8   7 6 5 4 3 2 1 0', 110, 46);
    g.fillText('POWER  3.3V 5V GND Vin    ANALOG IN A0 A1 A2 A3 A4 A5', 110, h - 38);
    // Gold via pads
    g.fillStyle = '#d4af37';
    for (let i = 0; i < 16; i++) {
      g.beginPath(); g.arc(125 + i * 21, 24, 4, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(125 + i * 21, h - 22, 4, 0, Math.PI * 2); g.fill();
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHX711Texture() {
  const c = makeCanvas(256, 160, (g, w, h) => {
    g.fillStyle = '#1b6e3c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d8f3e2';
    g.lineWidth = 3;
    g.strokeRect(6, 6, w - 12, h - 12);
    // IC chip
    g.fillStyle = '#181c20';
    g.fillRect(92, 42, 72, 76);
    g.fillStyle = '#e6f5ec';
    g.font = 'bold 18px monospace';
    g.fillText('HX711', 100, 32);
    g.font = '12px monospace';
    g.fillText('24-BIT ADC', 92, 138);
    g.fillStyle = '#d4af37';
    for (let i = 0; i < 6; i++) {
      g.beginPath(); g.arc(24, 24 + i * 22, 5, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 4; i++) {
      g.beginPath(); g.arc(w - 24, 36 + i * 28, 5, 0, Math.PI * 2); g.fill();
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCrateLabelTexture(code, subtitle, accentHex) {
  const c = makeCanvas(512, 256, (g, w, h) => {
    g.fillStyle = '#f5f7f9';
    g.fillRect(0, 0, w, h);
    g.fillStyle = accentHex;
    g.fillRect(0, 0, 28, h);
    g.strokeStyle = '#cbd4dc';
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#14191f';
    g.font = 'bold 84px monospace';
    g.fillText(code, 52, 110);
    g.fillStyle = '#475461';
    g.font = 'bold 34px sans-serif';
    g.fillText(subtitle, 52, 174);
    g.fillStyle = '#738290';
    g.font = '24px monospace';
    g.fillText('LOAD-CELL 20KG · HX711', 52, 224);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShrimpShellTexture(species, dead) {
  const c = makeCanvas(256, 128, (g, w, h) => {
    if (dead) {
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#c89b8d');
      grad.addColorStop(0.5, '#d8b4a6');
      grad.addColorStop(1, '#b6897b');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      return;
    }
    if (species === 'su') {
      // Penaeus monodon: olive-slate base with bold dark tiger bands & subtle amber highlights
      g.fillStyle = '#4e5447';
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 34) {
        g.fillStyle = '#1d221c';
        g.fillRect(x, 0, 15, h);
        g.fillStyle = 'rgba(182, 156, 108, 0.35)';
        g.fillRect(x + 15, 0, 6, h);
      }
    } else if (species === 'the') {
      // Litopenaeus vannamei: pearlescent translucent grey-ivory with faint dorsal speckles
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#c7c5bc');
      grad.addColorStop(0.5, '#e2dfd5');
      grad.addColorStop(1, '#cfcbc0');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 450; i++) {
        g.fillStyle = 'rgba(95, 92, 85, 0.16)';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      g.fillStyle = 'rgba(155, 146, 134, 0.25)';
      for (let x = 0; x < w; x += 36) g.fillRect(x, 0, 5, h);
    } else {
      // Macrobrachium rosenbergii: blue-green teal carapace with dark olive dorsal stripes
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#325a66');
      grad.addColorStop(0.45, '#4c797f');
      grad.addColorStop(1, '#39626b');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 40) {
        g.fillStyle = 'rgba(26, 46, 56, 0.45)';
        g.fillRect(x, 0, 12, h);
      }
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHoneycombTexture() {
  const c = makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#c4ccd2';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#252a2f';
    for (let y = 12; y < h; y += 22) {
      for (let x = 12; x < w; x += 22) {
        const ox = (Math.floor(y / 22) % 2) * 11;
        g.beginPath();
        g.arc(x + ox, y, 6.5, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
