import * as THREE from 'three';
import { barnShape, barnFrame, barnLocal, placeInBarn } from './barn.ts';
import { buildBiscuitTin, buildPlankShelf, BISCUIT_TIN, type BiscuitTin } from './biscuitTin.ts';
import type { BarnLayout, WallSpot } from './barn.ts';

/** What the tin reads of the world: the barn in the layout, and the ground's height. */
export interface TinWorld { layout: BarnLayout & { snackTin: WallSpot }; heightAt(x: number, z: number): number }

const SPEED = 3; // lid openness per second

/**
 * The snack tin on a plank of its own on the barn's back wall, under the records (barnPlan.ts `snackTin`). The girls
 * help themselves (npc/lunch.ts); `want(true)` lifts the lid and `update` swings it. `front` is where a girl stands to reach it.
 */
export class BiscuitTinView {
  declare tin: BiscuitTin;
  declare position: THREE.Vector3;
  declare front: THREE.Vector3;
  declare target: number;

  constructor({ scene, world }: { scene: THREE.Object3D, world: TinWorld }) {
    const shape = barnShape(world.layout);
    const floorY = world.heightAt(shape.x, shape.z);
    const { x, y, z } = barnLocal(world.layout).snackTin; // the shelf's back against the wall, and its top
    // One named group, so it is drawn only close to the barn (BARN_PROP_NAMES in world/farDetail.ts).
    const set = new THREE.Group();
    set.name = 'snackTin';
    scene.add(set);
    // Built in the barn's own frame, the shelf at the group's origin, and the whole group put where that is in the world, turned with the barn.
    const frame = barnFrame(world.layout);
    placeInBarn(world.layout, set, x, floorY + y, z);
    const shelf = buildPlankShelf();
    set.add(shelf);
    this.tin = buildBiscuitTin();
    // Set off the wall so the lid, standing open, clears it: the hinge is the back edge.
    this.tin.group.position.set(0.03 + BISCUIT_TIN.radius * 1.0, 0, 0);
    set.add(this.tin.group);
    const tinAt = frame.toWorld(x + 0.03 + BISCUIT_TIN.radius * 1.0, z);
    this.position = new THREE.Vector3(tinAt.x, floorY + y, tinAt.z); // the tin, in the world
    const frontAt = frame.toWorld(shape.inner.minX + 0.8, z);
    this.front = new THREE.Vector3(frontAt.x, world.heightAt(frontAt.x, frontAt.z), frontAt.z);
    this.target = 0;
  }

  /** Lid up (true) or down. */
  want(open: boolean): void {
    this.target = open ? 1 : 0;
  }

  update(dt: number): void {
    const o = this.tin.openness;
    if (o === this.target) return;
    this.tin.setOpen(o < this.target ? Math.min(this.target, o + dt * SPEED) : Math.max(this.target, o - dt * SPEED));
  }
}
