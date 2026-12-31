import * as THREE from 'three';
import { rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { plate, turned } from './barPieces.ts';
import { agedSteel, blackMat, changeGate, drum, LAMP, labels, lamp, mmPanel, needle, text, ticks } from './dashParts.ts';
import type { DashState } from './dash.ts';

// The farm bike's speedo and its key (#2339), off a photo of a real one from the seat: a round black clock to the left of the middle with a yellow ring just
// inside its rim, white figures and the miles in the top of its face; and beside it the switch marked IGNITION, with
// the key in it. Ours reads in miles an hour, and its lamp is the ignition's where the real one's is neutral's.

/** Round from the lower left to the lower right, 0 to 70 mph, in degrees up from straight right. */
export const SHEPHERD_DIAL = { from: 210, to: -30, maxMph: 70 } as const;
export function shepherdNeedleAngle(mph: number): number {
  const { from, to, maxMph } = SHEPHERD_DIAL;
  return from + ((to - from) * Math.min(maxMph, Math.max(0, mph))) / maxMph;
}

/** How far the key is turned at OFF and at ON: a quarter of a turn between them. */
const KEY_TURN = { off: 0, on: -Math.PI / 2 } as const;
const DIAL = { x: 0.024, y: -0.004 } as const;
const LOCK = { x: -0.048, y: -0.014 } as const;

export function buildShepherdDash(): { group: THREE.Group; update: (s: DashState, counter: { digits: { pos: readonly number[] }; key: string }) => void } {
  const group = new THREE.Group();
  group.name = 'dash';
  const face = mmPanel({ x: 0, y: 0, w: 84, h: 84, ox: 42 + DIAL.x * 1000, oy: 42 + DIAL.y * 1000, z: -0.0180, pxPerMm: 6 });
  put(merged([
    turned([DIAL.x, DIAL.y, 0.034], [DIAL.x, DIAL.y, -1], [[0.0001, 0], [0.0300, 0], [0.0420, 0.006], [0.0450, 0.018], [0.0450, 0.0560], [0.0435, 0.0590], [0.0405, 0.0590], [0.0390, 0.0535], [0.0385, 0.0505]], 26),
    turned([LOCK.x, LOCK.y, 0.030], [LOCK.x, LOCK.y, -1], [[0.0001, 0], [0.0200, 0], [0.0200, 0.0300], [0.0225, 0.0330], [0.0225, 0.0420], [0.0205, 0.0440], [0.0110, 0.0440], [0.0100, 0.0425]], 14),
    box(0.110, 0.014, 0.020, -0.012, -0.034, 0.016, 0.003), box(0.030, 0.090, 0.012, 0, -0.066, 0.026, 0.003), // the bracket the two stand on, down to the yoke
  ]), blackMat, group, 'dashHousing');
  group.add(face.mesh);
  const key = new THREE.Group();
  key.name = 'ignitionKey';
  key.userData.keep = true;
  key.position.set(LOCK.x, LOCK.y, -0.0125);
  group.add(key);
  const bow: [number, number][] = [[-0.0050, 0], [-0.0100, 0.0050], [-0.0110, 0.0140], [-0.0070, 0.0200], [0.0070, 0.0200], [0.0110, 0.0140], [0.0100, 0.0050], [0.0050, 0]];
  put(merged([rod([0, 0, 0.004], [0, 0, -0.0010], 0.0095, 14), box(0.0022, 0.0078, 0.0130, 0, 0, -0.0060, 0.0005), plate(bow, -0.0012, 0.0024, 0.0005).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, -0.0110)]), agedSteel, key);

  const gate = changeGate();
  let shownMph = 0;
  const [cx, cy] = [42, 42]; // the panel's own middle, in millimetres

  function draw(ctx: CanvasRenderingContext2D, miles: { pos: readonly number[] }, lit: boolean): void {
    const { from, to } = SHEPHERD_DIAL;
    ctx.fillStyle = '#17191b';
    ctx.beginPath();
    ctx.arc(cx, cy, 39.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d6cf2a';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, 37.6, 0, Math.PI * 2);
    ctx.stroke();
    ticks(ctx, cx, cy, 32.6, 35.4, from, to, 14, '#eceae2', 0.7);
    ticks(ctx, cx, cy, 30.6, 35.4, from, to, 7, '#f4f2ea', 1.2);
    labels(ctx, cx, cy, 25.0, from, to, ['0', '10', '20', '30', '40', '50', '60', '70'], '#f4f2ea', 5.8);
    drum(ctx, cx - 11.5, cy - 13.6, miles, 5.0);
    text(ctx, 'mph', cx, cy + 14.6, 4.4, '#eceae2', { align: 'center' });
    lamp(ctx, cx, cy + 26.5, LAMP.red, '', lit, { r: 2.0 });
    text(ctx, 'IGNITION', cx, cy + 22.0, 3.0, '#eceae2', { align: 'center' });
    needle(ctx, cx, cy, 31, shepherdNeedleAngle(shownMph), '#f0b010', 2.0);
    ctx.fillStyle = '#0a0a0a';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.6, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    group,
    update(s, { digits, key: miles }) {
      key.rotation.z = s.keyOn ? KEY_TURN.on : KEY_TURN.off;
      shownMph += ((s.ignition ? s.speedMph : 0) - shownMph) * 0.5; // with a little lag, like a cable
      if (gate(`${Math.round(shownMph * 4)} ${miles} ${s.ignition ? 1 : 0}`)) face.redraw((ctx) => draw(ctx, digits, !!s.ignition));
    },
  };
}
