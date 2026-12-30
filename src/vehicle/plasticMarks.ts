import * as THREE from 'three';
import { atRest, bodyMeshes, rayHit, type RayHit } from './rustyDamage.ts';
import { cableTies, TIE_MATERIAL } from './detail/cableTies.ts';
import { PLASTIC_PIECES } from './faults.ts';
import { WHEELS } from './quadPhysics.ts';

// A cracked plastic drawn on any quad (#144): a jagged dark crack down the flare of the mudguard (or across the front plastics), pale stress
// whitening along it and mud packed in, the piece past the crack sitting a few millimetres lower than the rest, and once it has been bodged
// at the bench, three or four black cable ties through drilled holes either side, one tail left long. The pieces are found by ray on
// whatever body there is, as the rusty quad's damage is, so every quad takes it without a hand-placed point. The ties are the detail kit's,
// the same as the RB300's own tied mudguard.

const W = 0.12; // metres the crack's patch spans across the crack
const H = 0.09; // and along it
const DROP = 0.006; // metres the piece past the crack has dropped
const N = 8; // grid steps across a patch
const NOSE = /^(frontPanel|nose|shroud|frontBody)$/; // what each quad calls its front plastics
const NOT_PLASTIC = /grille|lamp|light|winch|bumper|rack|cage|tank|column|dome|pod|switch|hitch|plate|bar/i; // parts at the front that aren't its plastics

/** A small seeded random, so a piece always cracks the same way. */
function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The ties a piece gets: 3 or 4, spread along the crack, the last one's tail left long. As fractions of the patch's length. */
export function tiePlan(piece: number): { at: number; tail: number }[] {
  const count = piece % 2 === 0 ? 3 : 4;
  return Array.from({ length: count }, (_, i) => ({ at: (i / (count - 1) - 0.5) * 0.62, tail: i === count - 1 ? 0.03 : 0 }));
}

/** The crack's picture: whitening, the crack, mud in it, the step's shadow on the dropped side, and (tied) the drilled holes. */
function crackTexture(piece: number, tied: boolean) {
  const r = rng(piece * 7 + 3);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  // A new canvas always gives a 2D context; the JavaScript threw on a missing one at the next line, and this throws the same, naming it.
  if (!g) throw new TypeError('plasticMarks: no 2D context to draw the crack on');
  const S = 256;
  g.clearRect(0, 0, S, S);
  // The crack's path, top to bottom down the middle, wandering.
  const pts: [number, number][] = [];
  let x = S * 0.5;
  for (let i = 0; i <= 16; i++) {
    x += (r() - 0.5) * 14;
    x = Math.min(S * 0.6, Math.max(S * 0.4, x));
    pts.push([x, (i / 16) * S]);
  }
  const path = (w: number, style: string) => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.strokeStyle = style;
    g.lineWidth = w;
    g.lineJoin = 'miter';
    g.stroke();
  };
  // Stress whitening: a pale haze along it, with fine pale crazing out to each side.
  path(30, 'rgba(232,228,218,0.3)');
  path(16, 'rgba(240,237,228,0.6)');
  for (let k = 0; k < 46; k++) {
    const [px, py] = pts[1 + Math.floor(r() * 15)];
    const s = r() < 0.5 ? -1 : 1;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + s * (6 + r() * 16), py + (r() - 0.5) * 10);
    g.strokeStyle = `rgba(242,240,234,${0.45 + r() * 0.35})`;
    g.lineWidth = 1 + r();
    g.stroke();
  }
  // The step: the dropped side (to the right) in the shadow of the edge above it.
  g.save();
  g.translate(4, 0);
  path(9, 'rgba(14,11,8,0.6)');
  g.restore();
  // The crack itself, and mud packed into it in places.
  path(4.5, 'rgba(10,8,6,0.95)');
  for (let k = 0; k < 7; k++) {
    const i = 2 + Math.floor(r() * 13);
    const [px, py] = pts[i];
    g.fillStyle = `rgba(${62 + r() * 16},${44 + r() * 10},${26 + r() * 8},0.95)`; // wet and dark, packed in deeper than the dried mud round it
    g.beginPath();
    g.ellipse(px, py, 4 + r() * 3, 8 + r() * 12, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = 'rgba(92,70,46,0.35)'; // a smear of it off the bottom
  g.beginPath();
  g.ellipse(pts[15][0], S * 0.92, 18, 12, 0, 0, Math.PI * 2);
  g.fill();
  if (tied) {
    // Holes drilled either side for each tie, a few millimetres off the strap's ends (the strap is half the patch wide).
    for (const t of tiePlan(piece)) {
      const py = S - (t.at + 0.5) * S; // (v runs up the patch, the canvas down it)
      for (const px of [S * 0.23, S * 0.77]) {
        g.fillStyle = 'rgba(6,5,4,0.95)';
        g.beginPath();
        g.arc(px, py, 4.2, 0, Math.PI * 2);
        g.fill();
        g.beginPath(); // the pale ring of swarf the drill leaves
        g.arc(px, py, 6, 0, Math.PI * 2);
        g.lineWidth = 1.5;
        g.strokeStyle = 'rgba(232,229,220,0.5)';
        g.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const decalMat = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

/** Of `meshes`, the ones whose box (world, as the model stands) comes within `r` of `p` (bodyRoot's frame): the only ones a ray there can hit. */
function nearby(root: THREE.Object3D, meshes: THREE.Mesh[], p: THREE.Vector3, r: number) {
  const at = root.localToWorld(p.clone());
  const box = new THREE.Box3();
  return meshes.filter((m) => box.setFromObject(m).distanceToPoint(at) < r);
}

/** A wheel of a layout, as findPieces reads it. */
interface PieceWheel { x: number; z: number; front?: boolean; outrigger?: boolean }
/** A point on the body, in bodyRoot's frame, and the mesh it is on. */
interface SurfacePoint { point: THREE.Vector3; normal: THREE.Vector3; object: THREE.Object3D }
/** Where a piece cracks: the point, and its own axes down the crack and across it. */
export interface PieceSite extends SurfacePoint { along: THREE.Vector3; across: THREE.Vector3 }

/**
 * Where each piece is on a model, found by ray with the model at rest: { piece: { point, normal, across, along, object } } in bodyRoot's
 * frame. `along` runs down the crack (down the flare), `across` along the surface towards the piece's outer end (the side that drops).
 * `wheels` are the layout's ({ x, z, front } in the body's frame, +Z forward). A piece with nothing there (no mudguard) is left out.
 */
export function findPieces(model: THREE.Object3D, wheels: readonly PieceWheel[] = WHEELS): Record<number, PieceSite> {
  const root = model.getObjectByName('bodyRoot');
  if (!root) return {};
  return atRest(model, root, () => {
    const all = bodyMeshes(root).filter((m) => !m.userData.plasticMarks);
    const out: Record<number, PieceSite> = {};
    const inv = root.matrixWorld.clone().invert();
    const toLocal = (hit: RayHit): SurfacePoint => ({ point: root.worldToLocal(hit.point.clone()), normal: hit.normal.clone().transformDirection(inv).normalize(), object: hit.object });
    const box = new THREE.Box3();
    for (const m of all) box.expandByObject(m);
    const lo = root.worldToLocal(box.min.clone());
    const hi = root.worldToLocal(box.max.clone());
    const reach = Math.max(Math.abs(hi.x), Math.abs(lo.x)) + 0.3;
    wheels.slice(0, 4).forEach((w, i) => {
      if (w.outrigger) return;
      const side = Math.sign(w.x) || (i % 2 === 0 ? 1 : -1);
      const front = w.front ?? i < 2;
      const z = w.z + (front ? 0.12 : -0.12); // towards the fender's outer end, past the axle
      // The corner's own plastics by name (every quad's are flare_, fender_ or skirt_ and the corner), so the rack or a bar in front never takes it.
      const corner = ['fl', 'fr', 'rl', 'rr'][i];
      const own = all.filter((m) => new RegExp(`^(flare|fender|skirt)_${corner}$`).test(m.name));
      const column = own.length ? own : nearby(root, all, new THREE.Vector3(w.x, 0.75, z), 0.45).filter((m) => !NOT_PLASTIC.test(m.name));
      const sideways = new THREE.Vector3(-side, 0, 0).transformDirection(root.matrixWorld);
      const cast = (y: number) => {
        const hit = rayHit(column, root.localToWorld(new THREE.Vector3(side * reach, y, z)), sideways, reach + 0.2);
        return hit && toLocal(hit);
      };
      const fits = (h: SurfacePoint | null): h is SurfacePoint => !!h && Math.abs(h.normal.x) > 0.55 && Math.abs(h.point.x) > Math.abs(w.x) - 0.16;
      // Down the outside of the arch from the top: the first face that looks out sideways, over the wheel rather than in on the body.
      let found: SurfacePoint | null = null;
      for (let y = 1.1; y > 0.42 && !found; y -= 0.015) {
        const h = cast(y);
        if (fits(h)) found = h;
      }
      if (found && !fits(cast(found.point.y - 0.015)) && !fits(cast(found.point.y - 0.030))) found = null; // only its rim: too thin to show a crack
      const onTop = own.map((m) => m.userData.crackOnTop).find((x) => typeof x === 'number'); // (or a body says its side is, and how far out on top it cracks: the loan quad's front ones, #2337)
      if (onTop !== undefined) found = null;
      // A flat extension, standing straight out over the wheel (the RB300's, #2333): the crack is across the top of it, out to its edge.
      if (!found && own.length) {
        const down = (x: number, dz: number) => rayHit(own, root.localToWorld(new THREE.Vector3(side * x, 1.1, dz)), new THREE.Vector3(0, -1, 0).transformDirection(root.matrixWorld), 0.7);
        let hit = down(onTop ?? Math.abs(w.x) + 0.02, z);
        if (!hit) { // a sports quad's stops short of the tyre's edge and of its end (the Hornet's, #2334): on its crown, a hand in from its corner
          const size = new THREE.Box3();
          for (const m of own) size.expandByObject(m);
          size.applyMatrix4(inv);
          hit = down(Math.max(-size.min.x, size.max.x) - 0.07, front ? Math.min(z, size.max.z - 0.10) : Math.max(z, size.min.z + 0.10));
        }
        const top = hit && toLocal(hit);
        if (top && top.normal.y > 0.7 && Math.sign(top.normal.x) === side) out[i] = frame(top, new THREE.Vector3(0, 0, front ? 1 : -1), new THREE.Vector3(side, 0, 0));
      }
      if (!found) return;
      // The crack's middle a little below the flare's top edge, if the face carries on down there.
      const below = cast(found.point.y - 0.03);
      if (fits(below) && Math.abs(below.point.x - found.point.x) < 0.03) found = below;
      out[i] = frame(found, new THREE.Vector3(0, 0, front ? 1 : -1));
    });
    // The front plastics: the nose, a little off the middle, looking forward and ahead of the front wheels, from the top down; not the
    // grille, the lamps, the rack, the bumper or the winch in front of it.
    const ahead = Math.max(...wheels.slice(0, 4).map((w) => w.z));
    const named = all.filter((m) => NOSE.test(m.name));
    const nose = named.length ? named : nearby(root, all, new THREE.Vector3(0.13, 0.75, ahead + 0.3), 0.6).filter((m) => !NOT_PLASTIC.test(m.name));
    const off = nose.reduce((x, m) => (typeof m.userData.crackAt === 'number' ? m.userData.crackAt : x), 0.13); // (or where its body says, clear of a bumper's posts: the loan quad's, #2337)
    for (let y = 1.1; y > 0.4 && out[4] === undefined; y -= 0.015) {
      const hit = rayHit(nose, root.localToWorld(new THREE.Vector3(off, y, ahead + 1)), new THREE.Vector3(0, 0, -1).transformDirection(root.matrixWorld), 1.2); // (not the body's box: a headlamp's beam reaches metres ahead)
      if (!hit) continue;
      const h = toLocal(hit);
      if (h.normal.z > 0.45 && h.point.z > ahead - 0.05) out[4] = frame(h, new THREE.Vector3(1, 0, 0));
    }
    // A nose drawn back between the wheels, a mesh in the middle of it (the Hornet's, #2334): on the slope beside the mesh.
    for (let y = 1.1; y > 0.4 && out[4] === undefined; y -= 0.015) {
      const hit = rayHit(nose, root.localToWorld(new THREE.Vector3(0.1, y, ahead + 1)), new THREE.Vector3(0, 0, -1).transformDirection(root.matrixWorld), 1.2);
      const h = hit && toLocal(hit);
      if (h && h.normal.z > 0.45) out[4] = frame(h, new THREE.Vector3(1, 0, 0));
    }
    return out;
  });
}

/** A site's own axes: `along` the crack, straight down the surface or `way` over it, and `across` it towards `outward`. */
function frame(h: SurfacePoint, outward: THREE.Vector3, way = new THREE.Vector3(0, -1, 0)): PieceSite {
  const along = way.clone().addScaledVector(h.normal, -way.dot(h.normal)).normalize();
  const across = new THREE.Vector3().crossVectors(along, h.normal).normalize();
  if (across.dot(outward) < 0) across.negate();
  return { ...h, along, across };
}

/**
 * A patch that follows the surface over [u0, u1] across the crack and [v0, v1] along it (metres from the site), dropped onto the body along
 * the normal, each corner kept only if it lands close and facing the same way. Returns a mesh in `root`'s frame, or null.
 */
function patch(
  root: THREE.Object3D,
  meshes: THREE.Mesh[],
  site: PieceSite,
  { u0, u1, v0, v1, lift, material, name, shift = null, least = 0.35 }: {
    u0: number; u1: number; v0: number; v1: number; lift: number; material: THREE.Material | THREE.Material[]; name: string;
    shift?: THREE.Vector3 | null; least?: number;
  },
) {
  const grid: (THREE.Vector3 | null)[] = [];
  let found = 0;
  const dir = site.normal.clone().negate().transformDirection(root.matrixWorld);
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const u = u0 + ((u1 - u0) * i) / N;
      const v = v0 + ((v1 - v0) * j) / N;
      const local = site.point.clone().addScaledVector(site.across, u).addScaledVector(site.along, -v).addScaledVector(site.normal, 0.04);
      const hit = rayHit(meshes, root.localToWorld(local.clone()), dir, 0.1); // (a copy: localToWorld moves the vector itself)
      const p = hit && root.worldToLocal(hit.point.clone());
      const n = hit && hit.normal.clone().transformDirection(root.matrixWorld.clone().invert());
      const ok = p && n && n.dot(site.normal) > 0.6 && p.distanceTo(local) < 0.08;
      if (ok) found++;
      grid.push(ok ? p.addScaledVector(n, lift).add(shift ?? new THREE.Vector3()) : null);
    }
  }
  if (found < (N + 1) * (N + 1) * least) return null;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const slot = new Map<number, number>();
  const vert = (k: number, at: THREE.Vector3) => {
    let v = slot.get(k);
    if (v === undefined) {
      v = pos.length / 3;
      slot.set(k, v);
      pos.push(at.x, at.y, at.z);
      const i = k % (N + 1);
      const j = Math.floor(k / (N + 1));
      uv.push((u0 + ((u1 - u0) * i) / N) / W + 0.5, (v0 + ((v1 - v0) * j) / N) / H + 0.5);
    }
    return v;
  };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i;
      const [a, b, c, d] = [grid[k], grid[k + 1], grid[k + N + 1], grid[k + N + 2]];
      if (!a || !b || !c || !d) continue;
      index.push(vert(k, a), vert(k + 1, b), vert(k + N + 1, c), vert(k + 1, b), vert(k + N + 2, d), vert(k + N + 1, c));
    }
  }
  if (!index.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  m.name = name;
  return m;
}

/**
 * The cracks and ties on one vehicle's model. `sync({ cracked, tied })` draws what there is: `cracked` the piece cracked now (or -1),
 * `tied` a bitmask of the pieces held with cable ties (a tied piece is still cracked underneath, so it keeps its crack and its drop).
 */
export class PlasticMarks {
  declare model: THREE.Object3D;
  declare wheels: readonly PieceWheel[];
  declare root: THREE.Object3D | undefined;
  declare found: Record<number, PieceSite> | null;
  declare group: THREE.Group;
  declare key: number;
  declare textures: Record<string, THREE.MeshStandardMaterial>;
  declare made: Record<string, THREE.Group>;
  declare tieMat: THREE.Material;

  constructor(model: THREE.Object3D, wheels: readonly PieceWheel[] = WHEELS) {
    this.model = model;
    this.wheels = wheels;
    this.root = model.getObjectByName('bodyRoot');
    this.found = null; // where each piece is, found by ray the first time it is needed (a crash, or a crack to draw), not at load
    this.group = new THREE.Group();
    this.group.name = 'plasticMarks';
    this.group.userData.plasticMarks = true;
    this.group.userData.rustyDamage = true; // so the rusty quad's rays (and these) never land on the marks themselves
    this.root?.add(this.group);
    this.key = 64; // nothing cracked or tied (see sync)
    this.textures = {};
    this.made = {}; // 'piece|tied' -> its marks, made once and shown or hidden by sync
    this.tieMat = TIE_MATERIAL();
  }

  get sites(): Record<number, PieceSite> {
    return (this.found ??= findPieces(this.model, this.wheels));
  }

  /** The pieces this vehicle has, by index into PLASTIC_PIECES. */
  get pieces(): number[] {
    return Object.keys(this.sites).map(Number);
  }

  /**
   * Shows the marks for `cracked` (a piece's index, or -1) and `tied` (a bit for each piece tied up). Each piece's two marks (cracked, and cracked and
   * tied) are made ahead behind a card (`prepareSteps`, #1801), so a crack in play only shows one; one not yet made is made here (a test, or a crash
   * before the card was up long enough).
   */
  sync({ cracked = -1, tied = 0 } = {}): boolean {
    const key = (cracked + 2) * 64 + tied;
    if (key === this.key) return false;
    this.key = key;
    for (const g of Object.values(this.made)) g.visible = false;
    if (!this.root || (cracked < 0 && !tied)) return true;
    for (const piece of this.pieces) {
      const isTied = !!(tied & (1 << piece));
      if (piece !== cracked && !isTied) continue;
      this.mark(piece, isTied).visible = true;
    }
    return true;
  }

  /** The marks for `piece`, `tied` or not, made the first time they are wanted and kept (hidden) after. */
  mark(piece: number, tied: boolean): THREE.Group {
    const k = `${piece}|${tied ? 1 : 0}`;
    let made = this.made[k];
    if (!made) {
      const root = this.need();
      made = this.made[k] = atRest(this.model, root, () => {
        const all = bodyMeshes(root).filter((m) => !m.userData.plasticMarks);
        return this.draw(piece, tied, nearby(root, all, this.sites[piece].point, 0.15));
      });
      made.visible = false;
    }
    return made;
  }

  /** The body the marks go on: sync and prepareSteps only reach `mark` with one; the JavaScript threw without it, as this does, naming it. */
  need(): THREE.Object3D {
    if (!this.root) throw new TypeError('plasticMarks: the model has no bodyRoot to mark');
    return this.root;
  }

  /** Makes every piece's marks ahead, hidden, one a step: behind a card, so a crack in play builds nothing (#1801). */
  *prepareSteps(): Generator<undefined, void, unknown> {
    if (!this.root) return;
    for (const piece of this.pieces) {
      for (const tied of [false, true]) {
        this.mark(piece, tied);
        yield;
      }
    }
  }

  draw(piece: number, tied: boolean, meshes: THREE.Mesh[]): THREE.Group {
    const site = this.sites[piece];
    const root = this.need();
    const g = new THREE.Group();
    g.name = `plastic_${PLASTIC_PIECES[piece]}`;
    // The piece past the crack, dropped: its own plastic a few millimetres lower and a hair proud, so the edges no longer line up.
    const body = site.object;
    // (a site is only ever found on one of bodyMeshes, so always a mesh; the JavaScript read its material all the same)
    if (!(body instanceof THREE.Mesh)) throw new TypeError(`plasticMarks: piece ${piece} is not on a mesh`);
    const mat: THREE.Material | THREE.Material[] = body.material;
    const own = Array.isArray(mat) ? mat[0] : mat;
    const lip = patch(root, meshes, site, { u0: 0.004, u1: W * 0.62, v0: -H * 0.62, v1: H * 0.62, lift: 0.0012, material: own, name: 'plasticDrop', shift: new THREE.Vector3(0, -DROP, 0), least: 0.15 });
    if (lip) g.add(lip);
    const texKey = `${piece}|${tied}`;
    const tex = (this.textures[texKey] ??= decalMat(crackTexture(piece, tied)));
    const crack = patch(root, meshes, site, { u0: -W / 2, u1: W / 2, v0: -H / 2, v1: H / 2, lift: 0.0026, material: tex, name: 'plasticCrack', least: 0.25 });
    if (crack) g.add(crack);
    if (tied) {
      const ties = [];
      for (const t of tiePlan(piece)) {
        const local = site.point.clone().addScaledVector(site.along, -t.at * H).addScaledVector(site.normal, 0.04);
        const hit = rayHit(meshes, root.localToWorld(local), site.normal.clone().negate().transformDirection(root.matrixWorld), 0.1);
        // On the surface where there is one there, else on the flare's plane at the crack (a curve falls away from it by a millimetre or two).
        const on = hit ? root.worldToLocal(hit.point.clone()) : site.point.clone().addScaledVector(site.along, -t.at * H);
        const at = on.addScaledVector(site.normal, 0.0034);
        ties.push({ at, along: site.across.clone(), normal: site.normal.clone(), length: W / 2, tail: t.tail });
      }
      cableTies(g, ties, { material: this.tieMat, name: 'plasticTies' });
    }
    this.group.add(g);
    return g;
  }
}
