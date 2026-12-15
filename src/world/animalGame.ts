// What the animals' features (#1890, from game.js) read of the girls, the vehicles and you: the flock, the wildlife, the cat, the dog, the hens
// and the pig, and the electric fence. One set of shapes for them all, each only what those features read, so the stand-in games in
// tests/animalFeatures.test.js need no more.

/** A point in the world: a THREE.Vector3, as far as the animals read one. */
export interface Point { x: number; y: number; z: number; distanceTo(p: Point): number }

/** A girl, as the animals see her. */
export interface AnimalGirl {
  character: { id: string };
  fsm: { is(...states: string[]): boolean };
  root: { position: Point; rotation: { y: number } };
  voice: { say(key: string, o?: object): unknown };
  availability(): { free?: boolean, canRemark?: boolean };
  quad: unknown;
}

/** A vehicle, as the animals see it. */
export interface AnimalQuad {
  position: Point;
  speed: number;
  yaw: number;
  headlightLevel?: number;
}

/** A vehicle and what the animals read of the rest of its unit. */
export interface AnimalUnit<Q = AnimalQuad> {
  id: string;
  quad: Q;
  engine: { isRunning: boolean };
}

/** You, as the animals see you. */
export interface AnimalPlayer { position: Point; isRiding: boolean }

/** Where a sound plays: on the ground, `lift` metres up. */
export const groundPoint = (world: { groundHeightAt(x: number, z: number): number }, x: number, z: number, lift: number): { x: number, y: number, z: number } =>
  ({ x, y: world.groundHeightAt(x, z) + lift, z });

/**
 * A girl who is free to remark (the one with `id`, if given; otherwise the nearest to you) says a line about one of the farm's animals: `key`
 * is the line set's key (catLines.js, dogLines.js). Nothing from more than 40 m away.
 */
export function animalSay(game: { player: AnimalPlayer, companions: AnimalGirl[] }, key: string, id: string | null = null): void {
  const p = game.player.position;
  const c = id
    ? game.companions.find((o) => o.character.id === id)
    : game.companions.filter((o) => o.availability().canRemark).sort((a, b) => a.root.position.distanceTo(p) - b.root.position.distanceTo(p))[0];
  if (!c || !c.availability().canRemark || c.root.position.distanceTo(p) > 40) return;
  c.voice.say(key);
}
