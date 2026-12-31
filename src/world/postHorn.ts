// The post's horn (#1505): a yellow roundel with a red ring and a post horn of our own, as it is on Bev's Crag's doors (vehicle/postLivery.ts) and on
// the chest of her uniform (npc/outfit.ts). One drawing, so the two never differ.

/** How far the roundel reaches from its middle, in the drawing's own units (the livery's pixels). */
export const HORN_RADIUS = 112;

/** Draws the roundel and its horn about (cx, cy), `scale` of the livery's size. */
export function drawPostHorn(g: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  g.save();
  g.translate(cx, cy);
  g.scale(scale, scale);
  g.fillStyle = '#f2c21b';
  g.beginPath();
  g.arc(0, 0, HORN_RADIUS, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#a80f1d';
  g.lineWidth = 14;
  g.beginPath();
  g.arc(0, 0, 98, 0, Math.PI * 2);
  g.stroke();
  // The post horn: a curled tube with its bell to the right and a mouthpiece to the left, a cord hanging from the curl.
  g.lineWidth = 13;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(-12, -4, 34, Math.PI * 0.15, Math.PI * 1.9);
  g.stroke();
  g.beginPath();
  g.moveTo(20, -18);
  g.quadraticCurveTo(52, -22, 70, -34);
  g.stroke();
  g.fillStyle = '#a80f1d';
  g.beginPath(); // the bell
  g.moveTo(62, -52);
  g.lineTo(84, -20);
  g.lineTo(92, -58);
  g.closePath();
  g.fill();
  g.beginPath(); // the mouthpiece
  g.moveTo(-46, 10);
  g.lineTo(-74, 2);
  g.stroke();
  g.lineWidth = 5;
  g.beginPath(); // the cord
  g.moveTo(-12, 30);
  g.quadraticCurveTo(-4, 62, 18, 58);
  g.stroke();
  g.restore();
}
