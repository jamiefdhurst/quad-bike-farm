import * as THREE from 'three';
import { rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { plate, turned } from './barPieces.ts';
import { agedSteel, blackMat, changeGate, drum, LAMP, lamp, mmPanel, text } from './dashParts.ts';
import type { DashState } from './dash.ts';

// The old bike's speedo and its key (#2340), off photos of two real ones: a black instrument with a half-round top, sat on the top yoke between the fork's two
// nuts and looking up at you, 5 to 55 round the arc over the figures of the miles; and the switch in the back of the headlamp, with the key in it. The
// group stands over the lamp, where the key's bow is: the speedo is behind and below it.

/** How far round the needle stands, in degrees up from straight right, at each speed on the dial: closer together at the bottom end, as the real one's are. */
const DIAL: readonly (readonly [mph: number, deg: number])[] = [[0, 189], [5, 176], [10, 157], [20, 122], [30, 90], [40, 57], [50, 18], [55, 0], [58, -8]];

export function ploverNeedleAngle(mph: number): number {
  const v = Math.max(0, mph);
  const i = DIAL.findIndex(([at]) => v <= at);
  if (i < 0) return DIAL[DIAL.length - 1][1]; // on its stop
  if (i === 0) return DIAL[0][1];
  const [[v0, a0], [v1, a1]] = [DIAL[i - 1], DIAL[i]];
  return a0 + ((a1 - a0) * (v - v0)) / (v1 - v0);
}

/** The instrument's outline, in metres about its middle: flat below with its corners rounded, half round above; `k` smaller all round. */
function halfRound(k: number): [number, number][] {
  const [w, top, foot, r] = [0.0465 - k, 0.0405 - k, -0.0270 + k, 0.0120 - k * 0.6];
  const arc = Array.from({ length: 11 }, (_, i): [number, number] => { const a = (i / 10) * Math.PI; return [Math.cos(a) * w, -0.008 + Math.sin(a) * (top + 0.008)]; });
  const corner = (s: number): [number, number][] => [0, 90].map((d) => (d * Math.PI) / 180).map((a): [number, number] => [s * (w - r + Math.cos(a) * r), foot + r - Math.sin(a) * r]);
  return [...arc, ...corner(-1), ...corner(1).reverse()];
}

/** How far the key is turned at OFF and at ON: a quarter of a turn between them. */
const KEY_TURN = { off: Math.PI / 4, on: -Math.PI / 4 } as const;

/** The speedo behind the lamp and the key in the lamp's back. */
export function buildPloverDash(): { group: THREE.Group; mount: { at: readonly [number, number, number]; tilt: number }; update: (s: DashState, counter: { digits: { pos: readonly number[] }; key: string }) => void } {
  const group = new THREE.Group();
  group.name = 'dash';
  const dial = new THREE.Group();
  dial.position.set(0, -0.0440, -0.1660); // down behind the lamp, on the yoke
  dial.rotation.x = 0.80;
  dial.userData.keep = true;
  group.add(dial);
  // The body stands forward and down from its face; its rim stands a little proud of the glass, broad and rounded.
  const ring = new THREE.Shape(halfRound(0).map(([x, y]) => new THREE.Vector2(x, y)));
  ring.holes.push(new THREE.Path(halfRound(0.0060).map(([x, y]) => new THREE.Vector2(x, y))));
  const bezel = new THREE.ExtrudeGeometry(ring, { depth: 0.0060, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0020, bevelOffset: -0.0020, bevelSegments: 1, curveSegments: 4 }).translate(0, 0, -0.0055);
  const face = mmPanel({ x: 0, y: 0, w: 84, h: 64, ox: 42, oy: 36, z: -0.0003, pxPerMm: 8 });
  dial.add(face.mesh);
  const [cx, cy] = [42, 48];

  // The switch let into the lamp's back: a black ring, its steel barrel and the key, which turns.
  const lock = new THREE.Group();
  lock.position.set(0, -0.0430, -0.0580);
  lock.rotation.x = 1.02;
  lock.userData.keep = true;
  group.add(lock);
  dial.updateMatrix();
  lock.updateMatrix();
  const ringOfIt = turned([0, 0, 0.014], [0, 0, -1], [[0.0001, 0], [0.0225, 0], [0.0225, 0.0110], [0.0205, 0.0150], [0.0150, 0.0170], [0.0100, 0.0170], [0.0092, 0.0155]], 16).applyMatrix4(dial.matrix.clone().invert().multiply(lock.matrix)); // in the one mesh with the speedo, a draw call less
  put(merged([bezel, plate(halfRound(0.0012), 0.0015, 0.0400, 0.004), ringOfIt]), blackMat, dial, 'dashHousing');
  const key = new THREE.Group();
  key.name = 'ignitionKey';
  key.userData.keep = true;
  key.position.z = -0.0020;
  lock.add(key);
  const bow: [number, number][] = [[-0.0050, 0], [-0.0092, 0.0050], [-0.0098, 0.0130], [-0.0060, 0.0175], [0.0060, 0.0175], [0.0098, 0.0130], [0.0092, 0.0050], [0.0050, 0]];
  put(merged([rod([0, 0, 0.004], [0, 0, -0.0015], 0.0090, 16), box(0.0022, 0.0076, 0.0120, 0, 0, -0.0065, 0.0005), plate(bow, -0.0011, 0.0022, 0.0004).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, -0.0110)]), agedSteel, key);

  const gate = changeGate();
  let shownMph = 0;
  const at = (deg: number, r: number): [number, number] => [cx + Math.cos((deg * Math.PI) / 180) * r, cy - Math.sin((deg * Math.PI) / 180) * r * 0.98];

  function draw(ctx: CanvasRenderingContext2D, miles: { pos: readonly number[] }, lit: boolean): void {
    ctx.fillStyle = '#15171c';
    ctx.beginPath();
    halfRound(0.0050).forEach(([x, y], i) => (i ? ctx.lineTo(42 + x * 1000, 36 - y * 1000) : ctx.moveTo(42 + x * 1000, 36 - y * 1000)));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d6d6cf';
    for (let mph = 5; mph <= 55; mph++) {
      const a = ploverNeedleAngle(mph);
      const [p, q] = [at(a, mph % 5 ? 36.2 : 34.6), at(a, 38.4)];
      ctx.lineWidth = mph % 5 ? 0.28 : 0.6;
      ctx.beginPath();
      ctx.moveTo(...p);
      ctx.lineTo(...q);
      ctx.stroke();
    }
    for (const mph of [5, 10, 20, 30, 40, 50, 55]) {
      const [x, y] = at(ploverNeedleAngle(mph), 30.4);
      text(ctx, String(mph), x, y + (mph === 5 || mph === 55 ? -0.6 : 0), 5.4, '#e4e3da', { align: 'center' });
    }
    drum(ctx, cx - 10.2, cy - 23.8, miles, 4.5);
    ctx.fillStyle = '#e4e3da';
    ctx.fillRect(cx - 0.8, cy - 16.0, 1.6, 5.6);
    text(ctx, 'ASHBY', cx, cy - 7.4, 2.8, '#d6d6cf', { align: 'center', spacing: 0.3 });
    text(ctx, 'M.P.H.', cx, cy + 6.2, 2.3, '#c2c2ba', { align: 'center', spacing: 0.2 });
    lamp(ctx, cx + 22, cy + 7.2, LAMP.red, '', lit, { r: 1.7 }); // our own, lit with the key
    // The needle, with its round tail across the pin.
    const a = ploverNeedleAngle(shownMph);
    ctx.strokeStyle = ctx.fillStyle = '#ece8d4';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(...at(a + 180, 6));
    ctx.lineTo(...at(a, 34));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(...at(a + 180, 6.6), 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a08a5a';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    group,
    mount: { at: [0, 0.002, -0.112], tilt: 0.85 },
    update(s, { digits, key: miles }) {
      key.rotation.z = s.keyOn ? KEY_TURN.on : KEY_TURN.off;
      // The needle follows the road speed with a little lag, like a cable.
      shownMph += ((s.ignition ? s.speedMph : 0) - shownMph) * 0.5;
      if (gate(`${Math.round(shownMph * 4)} ${miles} ${s.ignition ? 1 : 0}`)) face.redraw((ctx) => draw(ctx, digits, !!s.ignition));
    },
  };
}
