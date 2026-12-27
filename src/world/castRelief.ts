// What is cast in relief on a letter box, painted: the way a raised shape catches the light, and the crown the lane's lamp box (#1473) and the village's pillar box (#1546) both have over
// their lettering. A crown, no monarch's initials.

type Ctx = CanvasRenderingContext2D;

/** Draws `shape` as cast in relief, `deep` px of it: a shadow below and right, a catch of light above and left, then the paint over it. */
export function relief(ctx: Ctx, shape: (dx: number, dy: number) => void, fill = '#c41c22', deep = 1): void {
  const paint = (colour: string, by: number): void => {
    ctx.fillStyle = colour;
    ctx.strokeStyle = colour;
    shape(by, by);
  };
  paint('rgba(30,0,0,0.55)', 2.5 * deep);
  paint('rgba(255,190,180,0.45)', -1.5 * deep);
  paint(fill, 0);
}

/** The crown about (cx, cy), 116 px wide and 100 tall at a `scale` of 1: its band, five points with a ball on each and a cross on the top. */
export function crownShape(ctx: Ctx, cx: number, cy: number, scale = 1): (dx: number, dy: number) => void {
  const rise = (i: number): number => (i === 2 ? 22 : i % 2 ? 8 : 0);
  return (dx, dy) => {
    const X = (x: number): number => cx + dx + x * scale;
    const Y = (y: number): number => cy + dy + y * scale;
    ctx.fillRect(X(-58), Y(22), 116 * scale, 16 * scale);
    ctx.beginPath();
    ctx.moveTo(X(-58), Y(24));
    for (let i = 0; i <= 4; i++) {
      const px = -52 + i * 26;
      ctx.lineTo(X(px - 9), Y(12));
      ctx.lineTo(X(px), Y(-10 - rise(i)));
      ctx.lineTo(X(px + 9), Y(12));
    }
    ctx.lineTo(X(58), Y(24));
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(X(-52 + i * 26), Y(-14 - rise(i)), 6 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(X(-3), Y(-62), 6 * scale, 22 * scale); // the cross on top
    ctx.fillRect(X(-10), Y(-55), 20 * scale, 6 * scale);
  };
}
/** The jewels sunk in its band. */
export function crownJewels(ctx: Ctx, cx: number, cy: number, scale = 1): void {
  ctx.fillStyle = 'rgba(40,0,0,0.6)';
  for (let i = 0; i < 5; i++) ctx.fillRect(cx + (-50 + i * 24) * scale, cy + 27 * scale, 8 * scale, 6 * scale);
}
