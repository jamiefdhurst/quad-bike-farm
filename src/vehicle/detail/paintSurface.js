import * as THREE from 'three';

// A worn paint, a worn painted steel and an oily engine's paint (#920) for a vehicle's big panels (#926, moved here for the transporter, #1345): small tiling canvases drawn once and shared,
// multiplied by each material's own colour, so a panel is never one flat colour (tests/bareBlocks.test.js). The paint has rain runs, grit and a film of dirt
// low down; the steel has scratches, rust flecks and clay. Both need UVs on the geometry they go on.

const rnd = (seed) => {
  let n = (seed * 2654435761) % 2147483647 || 1;
  return () => ((n = (n * 16807) % 2147483647) / 2147483647);
};

// The paint's and the steel's surfaces, drawn on small tiling canvases once and shared: the paint with rain runs and a film of dirt, the steel with scratches and rust flecks. Both are
// multiplied by the material's colour, so every part keeps its own, and both ride on UVs (a box has them, the bonnet and the wings are given planar ones).
const textures = new Map();
export function paintSurface(kind) {
  if (textures.has(kind)) return textures.get(kind);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const random = rnd({ paint: 11, steel: 23, engine: 37 }[kind] ?? 23);
  g.fillStyle = { paint: '#f4f4f2', steel: '#d8d8d6', engine: '#e2e2de' }[kind] ?? '#d8d8d6';
  g.fillRect(0, 0, 128, 128);
  if (kind === 'paint') {
    for (let i = 0; i < 26; i++) { // rain runs, down the panel
      g.fillStyle = `rgba(120,105,85,${0.05 + random() * 0.1})`;
      g.fillRect(random() * 128, random() * 60, 1 + random() * 2, 30 + random() * 60);
    }
    for (let i = 0; i < 90; i++) { // chips and grit
      g.fillStyle = `rgba(${random() < 0.5 ? '80,70,60' : '255,255,255'},${0.08 + random() * 0.15})`;
      g.fillRect(random() * 128, random() * 128, 1 + random() * 2, 1 + random() * 2);
    }
    const dirt = g.createLinearGradient(0, 0, 0, 128);
    dirt.addColorStop(0, 'rgba(90,75,55,0)');
    dirt.addColorStop(1, 'rgba(90,75,55,0.22)');
    g.fillStyle = dirt;
    g.fillRect(0, 0, 128, 128);
  } else if (kind === 'engine') {
    // An engine's paint (#920): oil weeping from the joints and running down, a film of grime, and the odd rust fleck where it's chipped.
    for (let i = 0; i < 18; i++) { // oil runs, dark and down from a seam
      g.fillStyle = `rgba(20,16,10,${0.18 + random() * 0.25})`;
      g.fillRect(random() * 128, random() * 40, 1 + random() * 3, 20 + random() * 70);
    }
    for (let i = 0; i < 12; i++) { // stains where it pooled
      g.fillStyle = `rgba(30,24,14,${0.1 + random() * 0.15})`;
      g.beginPath();
      g.ellipse(random() * 128, 70 + random() * 58, 4 + random() * 10, 3 + random() * 6, 0, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 30; i++) { // rust flecks and chips
      g.fillStyle = `rgba(${random() < 0.6 ? '130,65,28' : '90,78,60'},${0.15 + random() * 0.25})`;
      g.fillRect(random() * 128, random() * 128, 1 + random() * 2, 1 + random() * 2);
    }
  } else {
    for (let i = 0; i < 70; i++) { // scratches
      g.strokeStyle = `rgba(${random() < 0.5 ? '255,255,255' : '40,40,40'},${0.1 + random() * 0.2})`;
      g.lineWidth = 0.5 + random();
      g.beginPath();
      const x = random() * 128;
      const y = random() * 128;
      g.moveTo(x, y);
      g.lineTo(x + (random() - 0.3) * 40, y + (random() - 0.5) * 8);
      g.stroke();
    }
    for (let i = 0; i < 40; i++) { // rust flecks and clay
      g.fillStyle = `rgba(${random() < 0.6 ? '140,70,30' : '95,80,55'},${0.12 + random() * 0.2})`;
      g.fillRect(random() * 128, random() * 128, 1 + random() * 3, 1 + random() * 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  textures.set(kind, tex);
  return tex;
}
