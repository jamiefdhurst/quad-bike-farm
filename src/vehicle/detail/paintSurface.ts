import * as THREE from 'three';
import { texturePanel, type Kit } from '../../world/kits/catalogue.ts';

// A worn paint, a worn painted steel and an oily engine's paint (#920) for a vehicle's big panels (#926, moved here for the transporter, #1345): small tiling canvases drawn once and shared,
// multiplied by each material's own colour, so a panel is never one flat colour (tests/bareBlocks.test.js). The paint has rain runs, grit and a film of dirt
// low down; the steel has scratches, rust flecks and clay. Both need UVs on the geometry they go on.

const rnd = (seed: number) => {
  let n = (seed * 2654435761) % 2147483647 || 1;
  return () => ((n = (n * 16807) % 2147483647) / 2147483647);
};

// The paint's and the steel's surfaces, drawn on small tiling canvases once and shared: the paint with rain runs and a film of dirt, the steel with scratches and rust flecks. Both are
// multiplied by the material's colour, so every part keeps its own, and both ride on UVs (a box has them, the bonnet and the wings are given planar ones).
const SEEDS: Partial<Record<string, number>> = { paint: 11, steel: 23, engine: 37, grime: 41 };
const GROUNDS: Partial<Record<string, string>> = { paint: '#f4f4f2', steel: '#d8d8d6', engine: '#e2e2de', grime: '#3c3b39' };
const textures = new Map<string, THREE.CanvasTexture>();
export function paintSurface(kind: string): THREE.CanvasTexture {
  const made = textures.get(kind);
  if (made) return made;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) throw new TypeError('paintSurface: no 2D context');
  const random = rnd(SEEDS[kind] ?? 23);
  g.fillStyle = GROUNDS[kind] ?? '#d8d8d6';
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
  } else if (kind === 'grime') {
    // The grime under a quad's seat (#922): black plastic gone grey with dust, dried mud packed into the corners and along the edges, where
    // a hand never wipes, and grit over the middle. Dark itself, with the mud lighter than it, so it reads on black parts (their materials
    // are near white and only tint it). On a box each face has the whole texture, so the corners of the canvas are the corners of the face.
    for (const [cx, cy] of [[0, 0], [128, 0], [0, 128], [128, 128]]) {
      const r = 30 + random() * 18;
      const mud = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      mud.addColorStop(0, 'rgba(150,122,84,0.95)');
      mud.addColorStop(0.55, 'rgba(140,115,80,0.5)');
      mud.addColorStop(1, 'rgba(140,115,80,0)');
      g.fillStyle = mud;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    for (const [x, y, w, h] of [[0, 0, 128, 7], [0, 121, 128, 7], [0, 0, 7, 128], [121, 0, 7, 128]]) { // a line of dust along each edge
      g.fillStyle = 'rgba(135,112,78,0.45)';
      g.fillRect(x, y, w, h);
    }
    for (let i = 0; i < 140; i++) { // grit and flecks of dried mud
      g.fillStyle = `rgba(${random() < 0.7 ? '150,126,92' : '205,195,175'},${0.25 + random() * 0.4})`;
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

/** What the paint surface kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Paint surface',
  about: 'The worn paint, painted steel, engine paint and grime textures for a vehicle\'s big panels',
  pieces: [
    {
      name: 'paintSurface', about: 'A small tiling canvas texture of a worn surface, multiplied by the material\'s colour (needs UVs): paint, steel, engine or grime',
      takes: 'kind (paint, steel, engine, grime)', sample: () => texturePanel(paintSurface('paint')),
    },
  ],
};
