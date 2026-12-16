// What the start card finishes before it says "Ready" (#1429). Clicking in the moment "Ready" showed used to start play with all of this
// still to do, so the first seconds froze, the car's wear and mirrors came in late and the lane's first vehicle was built whole in play.
// Now each is done behind the card and the card says which it is on; "Ready" means every one is done, and the card takes the click only
// then. (The engines' recorded sounds are loaded before this, with the start's sounds: bankWant.js.)

/** In the order they finish: each `say` is the card's line while it is the one being done. */
export const FINISHING = [
  { key: 'cover', say: 'Growing the grass…' }, // the ground cover (World.buildLater, #1107)
  { key: 'shaders', say: 'Preparing shaders…' }, // every program linked (core/shaderPrep.ts, #372)
  { key: 'ground', say: 'Laying the ground in view…' }, // the first view's ground tiles and painting (Game.primeView, #1817)
  { key: 'wear', say: 'Wearing in the vehicles…' }, // every vehicle's wear baked (Game.bakeWear)
  { key: 'belts', say: 'Doing up seat belts…' }, // the girls' belts laid (layBeltsAhead, #1818)
  { key: 'merge', say: 'Settling the yard…' }, // what stands still merged (FarDetail.mergeAhead, #1819)
  { key: 'traffic', say: "Getting the lane's traffic ready…" }, // the lane's vehicles and riders built and copied (TrafficView.stockUp, #532, #1783)
  { key: 'ahead', say: 'Getting the deliveries ready…' }, // what arrives in play built before it: what the mover may bring today, her trailer, the rolling road (start/buildAhead.ts, #1801)
  { key: 'mirrors', say: 'Setting the mirrors…' }, // your car's mirrors drawn once each (StartCardHost.drawMirrors)
];

/** The card's line for what is `done` (a Set of keys): the first step not done, or "Ready" once all are. */
export function finishingStatus(done: ReadonlySet<string>): string {
  const next = FINISHING.find((f) => !done.has(f.key));
  return next ? next.say : 'Ready';
}
