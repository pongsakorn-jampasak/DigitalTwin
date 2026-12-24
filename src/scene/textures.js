import * as THREE from 'three';

/**
 * Procedural CanvasTextures so the Digital Twin runs 100% self-contained
 * on GitHub Pages with zero external asset loading failures.
 */

export function createFloorTileTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Light warm ceramic tile base
  ctx.fillStyle = '#e7e6e1';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle marble-like mineral speckles
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 3.5;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(205, 204, 198, 0.25)' : 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tile grout lines (2x2 grid per repeat)
  ctx.strokeStyle = '#c8c6be';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.strokeRect(258, 2, 252, 252);
  ctx.strokeRect(2, 258, 252, 252);
  ctx.strokeRect(258, 258, 252, 252);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4.5, 5.25);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWoodTexture(baseColor = '#b98957', grainColor = '#9b6c3d') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = grainColor;
  for (let i = 0; i < 42; i++) {
    ctx.globalAlpha = 0.14 + Math.random() * 0.18;
    ctx.lineWidth = 1 + Math.random() * 2;
    const y = (i / 42) * 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + (Math.random() - 0.5) * 6, 170, y + (Math.random() - 0.5) * 6, 256, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSpaceBedsheetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Deep royal/space blue matching the video's bedsheet
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#17236e');
  grad.addColorStop(1, '#0f184d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Tiny stars & subtle planets
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = `rgba(225, 238, 255, ${0.35 + Math.random() * 0.6})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const planets = [
    [95, 120, 18, '#38bdf8'],
    [340, 220, 22, '#60a5fa'],
    [190, 390, 15, '#93c5fd'],
    [420, 410, 14, '#e2e8f0'],
  ];
  for (const [x, y, r, color] of planets) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.5, r * 0.4, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLaptopScreenTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // Dark IDE/terminal look matching the video's laptop screen
  ctx.fillStyle = '#0d111a';
  ctx.fillRect(0, 0, 512, 320);

  // Sidebar
  ctx.fillStyle = '#131926';
  ctx.fillRect(0, 0, 96, 320);

  // Top bar
  ctx.fillStyle = '#182030';
  ctx.fillRect(0, 0, 512, 24);
  ['#f43f5e', '#f59e0b', '#10b981'].forEach((c, idx) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(14 + idx * 14, 12, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Simulated syntax-highlighted code lines
  const colors = ['#38bdf8', '#2dd4bf', '#e2e8f0', '#94a3b8', '#f59e0b'];
  for (let row = 0; row < 15; row++) {
    const y = 42 + row * 17;
    const indent = (row % 4) * 14;
    ctx.fillStyle = '#475569';
    ctx.fillRect(16, y, 56 - (row % 3) * 10, 6);
    ctx.fillStyle = colors[row % colors.length];
    ctx.fillRect(114 + indent, y, 70 + ((row * 37) % 160), 7);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(114 + indent + 80 + ((row * 29) % 120), y, 48, 7);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNoticePaperTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 340;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f2eb8d';
  ctx.fillRect(0, 0, 256, 340);

  ctx.fillStyle = '#4a4728';
  ctx.fillRect(54, 24, 148, 10);
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = 'rgba(74, 71, 40, 0.55)';
    ctx.fillRect(24, 52 + i * 16, 175 + ((i * 23) % 35), 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEnergyLabelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 128, 160);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 152);

  ctx.fillStyle = '#dc2626';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('5', 64, 102);

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('EGAT', 64, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dynamic CanvasTexture for the wall-mounted DHT/IoT temperature & humidity display.
 */
export function createWallSensorDisplay() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  function update({ temperature, humidity, mode }) {
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(0, 0, 256, 160);

    // Subtle border
    ctx.strokeStyle = mode === 'auto' ? '#10b981' : '#f59e0b';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 152);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('IOT SENSOR', 18, 30);

    ctx.fillStyle = mode === 'auto' ? '#10b981' : '#f59e0b';
    ctx.textAlign = 'right';
    ctx.fillText(mode.toUpperCase(), 238, 30);

    // Main Temperature Readout
    const tempColor =
      temperature > 30 ? '#f43f5e' : temperature > 27 ? '#f59e0b' : '#38bdf8';
    ctx.fillStyle = tempColor;
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${temperature.toFixed(1)}°C`, 18, 100);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 22px monospace';
    ctx.fillText(`RH ${Math.round(humidity)}%`, 18, 138);

    texture.needsUpdate = true;
  }

  return { texture, update };
}
