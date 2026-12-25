import * as THREE from 'three';
import { BOTTLE_SHELF, SHELF_PLACES, PLACE_OUT } from './bottleShelf.ts';
import { timberTexture } from './kits/timber.ts';
import { canvasTexture } from './outbuildingProps.ts';
import { ragMesh } from './kits/workshop.ts';

// The bottle shelf's model (#246): a sturdy homemade shelf of sawn timber against the barn's bench wall. Five 75 by 50 posts (none at the front in the middle, where it would stand in front of a can), a bearer across under
// each board at each pair, three boards of four planks with a gap between them and a batten along the front as a lip, a diagonal brace at each end,
// steel angle brackets holding it to the wall, screw heads at the joints. On the boards, a painted outline for each of the seven places and the
// name in marker on a strip of white paint along the lip under it; on the top board, a funnel, a rag and a tin of paint. Built in the shelf's own
// frame: x along the wall from its middle, z out from the wall (0 at the wall), y up from the floor.

const POST = { w: 0.075, d: 0.05 };
const BEARER = { w: 0.05, h: 0.06 };
const LIP = { d: 0.02, h: 0.04 };

/** Bare timber, oil-stained and darker where the cans and bottles have stood. */
function shelfWood(random: () => number): THREE.Texture {
  const tex = timberTexture(random, 'bare', [128, 98, 64]);
  const ctx = tex.image?.getContext?.('2d');
  if (ctx) {
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `rgba(38,28,16,${0.12 + random() * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(random() * 256, random() * 256, 6 + random() * 16, 4 + random() * 10, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    tex.needsUpdate = true;
  }
  return tex;
}

/** A place's name in black marker on a strip of white paint, the paint's edge rough where the brush stopped. */
function nameTexture(text: string, random: () => number): THREE.Texture {
  return canvasTexture(256, 48, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#e9e5d8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(120,96,64,0.35)';
    for (let i = 0; i < 20; i++) ctx.fillRect(random() * w, random() < 0.5 ? 0 : h - 3, 4 + random() * 10, 3);
    ctx.fillStyle = '#1c1a18';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

/** The shelf, named `bottleShelf`. `random` deals the grain, the stains and the paint's edges. */
export function buildBottleShelfModel(random: () => number): THREE.Group {
  const S = BOTTLE_SHELF;
  const g = new THREE.Group();
  g.name = 'bottleShelf';
  const wood = new THREE.MeshStandardMaterial({ map: shelfWood(random), roughness: 0.85 });
  const darkWood = new THREE.MeshStandardMaterial({ map: shelfWood(random), color: '#d8c8b0', roughness: 0.9 }); // the posts a shade older than the boards
  const paint = new THREE.MeshStandardMaterial({ color: '#e6e2d4', roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: '#55595c', roughness: 0.5, metalness: 0.6 });
  const half = S.length / 2;
  const postXs = [-half + POST.w / 2 + 0.01, 0, half - POST.w / 2 - 0.01]; // the boards run 1 cm past the end posts
  const postZs = [0.04, S.depth - 0.04]; // their faces 15 mm in from the boards' back and front edges, so no face lies on a board's

  // The posts, floor to top, and their screw heads on the front.
  for (const x of postXs) {
    for (const z of postZs) if (x !== 0 || z === postZs[0]) g.add(box(POST.w, S.height, POST.d, darkWood, x, S.height / 2, z)); // no front post in the middle, where the pre-mix can goes
    if (x === 0) continue;
    for (const top of S.boards) {
      for (const dx of [-0.018, 0.018]) {
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 8), steel);
        head.rotation.x = Math.PI / 2;
        head.position.set(x + dx, top - S.board - BEARER.h / 2, postZs[1] + POST.d / 2 + 0.0015);
        g.add(head);
      }
    }
  }

  // Each board: a bearer across at each pair of posts, four planks along with a gap between them, and the lip along the front.
  const planks = 4;
  const pitch = S.depth / planks;
  for (const top of S.boards) {
    for (const x of postXs) g.add(box(BEARER.w, BEARER.h, S.depth - 0.04, darkWood, x, top - S.board - BEARER.h / 2, S.depth / 2));
    for (let i = 0; i < planks; i++) g.add(box(S.length, S.board, pitch - 0.008, wood, 0, top - S.board / 2, pitch * (i + 0.5)));
    g.add(box(S.length - 0.006, LIP.h, LIP.d, darkWood, 0, top + LIP.h / 2, S.depth - LIP.d / 2 + 0.005));
  }

  // A diagonal brace on the outside of each end, from low at the front to the bottles' board at the back.
  for (const side of [-1, 1]) {
    const y0 = S.boards[0] + 0.05;
    const y1 = S.boards[1] - 0.1;
    const run = S.depth - 0.1;
    const len = Math.hypot(run, y1 - y0);
    const brace = box(0.018, len, 0.06, darkWood, side * (half + 0.005), (y0 + y1) / 2, S.depth / 2); // into the boards' ends a few mm
    brace.rotation.x = -Math.atan2(run, y1 - y0); // its top leans back to the wall
    g.add(brace);
  }

  // Steel angle brackets holding the back posts to the wall, just under the top board.
  for (const x of postXs) {
    const y = S.boards[2] - S.board - BEARER.h - 0.06;
    g.add(box(0.045, 0.06, 0.004, steel, x + POST.w / 2 + 0.024, y, 0.003));
    g.add(box(0.004, 0.06, 0.045, steel, x + POST.w / 2 + 0.002, y, 0.0275)); // the leg along the post, from the plate's face
  }

  // The seven places: an outline in white paint on the board, and the name on a strip of paint along the lip in front of it.
  const line = 0.008;
  for (const p of SHELF_PLACES) {
    const top = S.boards[p.board] + 0.0035; // just over 3 mm up, so the paint never flickers into the board
    const zc = PLACE_OUT;
    for (const [w, d, dx, dz] of [
      [p.w, line, 0, -p.d / 2],
      [p.w, line, 0, p.d / 2],
      [line, p.d - line, -p.w / 2, 0],
      [line, p.d - line, p.w / 2, 0],
    ]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, d), paint);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(p.x + dx, top, zc + dz);
      g.add(strip);
    }
    const lw = Math.max(0.15, p.w);
    const name = new THREE.Mesh(new THREE.PlaneGeometry(lw, LIP.h * 0.75), new THREE.MeshStandardMaterial({ map: nameTexture(p.label, random), roughness: 0.8 }));
    name.position.set(p.x, S.boards[p.board] + LIP.h / 2, S.depth + 0.005 + 0.0035);
    name.name = `shelfName-${p.key}`;
    g.add(name);
  }

  // Odds on the top board: a funnel on its side, an oily rag and a tin of paint with a drip down it.
  const odds = S.boards[2];
  const funnelMat = new THREE.MeshStandardMaterial({ color: '#2f6f3a', roughness: 0.55, side: THREE.DoubleSide });
  const funnel = new THREE.Group();
  funnel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.014, 0.1, 18, 1, true), funnelMat));
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.08, 10, 1, true), funnelMat);
  spout.position.y = -0.09;
  funnel.add(spout);
  funnel.rotation.z = Math.PI / 2 - 0.25;
  funnel.position.set(-0.55, odds + 0.07, 0.2);
  g.add(funnel);
  // The workshop kit's rag (#2238), crumpled by the 38 numbers the box it was drew from the shelf's stream, so nothing dealt after it moves.
  const lumps = Array.from({ length: 38 }, () => random());
  const rag = ragMesh((u, s, out) => {
    const lump = lumps[(Math.round((u + 0.5) * 8) + Math.round(s * 6) * 9) % lumps.length];
    out.set(u * 0.2, 0.006 + lump * 0.008 + 0.006 * Math.max(0, Math.sin(u * 20 + s * 4)), (s - 0.5) * 0.15);
  }, { across: 8, along: 6 });
  rag.position.set(-0.1, odds, 0.2);
  rag.rotation.y = 0.4;
  g.add(rag);
  const tinMat = new THREE.MeshStandardMaterial({ color: '#8c9196', roughness: 0.45, metalness: 0.6 });
  const tin = new THREE.Group();
  tin.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 20), tinMat));
  for (const y of [0.05, -0.05]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.004, 6, 20), tinMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = y;
    tin.add(rim);
  }
  const tinLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.0765, 0.0765, 0.06, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#3a6f9c', roughness: 0.6 }));
  tin.add(tinLabel);
  const drip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.004), new THREE.MeshStandardMaterial({ color: '#c33a22', roughness: 0.5 }));
  drip.position.set(0.02, 0.028, 0.0775);
  tin.add(drip);
  tin.position.set(0.45, odds + 0.05, 0.19);
  g.add(tin);

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}
