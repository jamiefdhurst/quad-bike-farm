// The shapes the items share (#1891): the ground they stand on, a spot on it, and the prompt an item writes for the interaction. The items sit
// below the interaction in the layers (eslint.config.js LAYERS), so the prompt's shape is written here as interaction/prompt.ts reads it.

import type * as THREE from 'three';
import type { HoldSound } from '../audio/holdSounds.ts';

/** The ground a thing stands on. */
export interface ItemWorld {
  heightAt(x: number, z: number): number;
}

/** A spot on the ground, facing `yaw` if it says. */
export interface GroundSpot {
  x: number;
  z: number;
  yaw?: number;
}

/** Something you carry and put down: the can, the toolbox, the leads, a bottle, a battery. */
export interface PlacedItem {
  held: boolean;
  model: THREE.Object3D;
  putDown(position: GroundSpot, yaw: number): void;
}

/** A key and what it does, as a chip under a prompt: ['G', 'Put the can down']. */
export type KeyChip = [string, string];

/** A prompt as an item writes it (interaction/prompt.ts): an E action, a line saying why not, or nothing to show. */
export type ItemPrompt =
  | string
  | { action?: string, info?: string, text?: string, hold?: boolean, key?: string, keys?: KeyChip[], note?: string }
  | null
  | undefined
  | false;

/** Something you can look at and use, as an item adds it to the interaction (interaction/interaction.ts Interactable). */
export interface ItemInteractable {
  target: THREE.Object3D;
  isAvailable?: () => boolean;
  prompt: () => ItemPrompt;
  interact?: () => void;
  feedback: string | (() => string);
  hold?: (dt: number) => boolean;
  holdSound?: HoldSound; // with a hold: its sound by name, 'own' or 'none' (#2230)
  range?: () => number;
  priority?: number;
  cone?: () => number; // a near-miss cone of its own, in degrees (interaction/interaction.ts, #2118)
  coneFirst?: () => boolean;
}

/** A Rapier collider's description, as an item builds one. */
export interface ColliderDescLike {
  setTranslation(x: number, y: number, z: number): ColliderDescLike;
  setRotation(q: { x: number, y: number, z: number, w: number }): ColliderDescLike;
}

/** Rapier, as an item makes a fixed box with it. */
export interface ItemRapier {
  ColliderDesc: { cuboid(hx: number, hy: number, hz: number): ColliderDescLike };
}

/** The physics world, as an item adds a collider to it. */
export interface ItemPhysics {
  createCollider(desc: ColliderDescLike): unknown;
}

/** The interaction, as the items add to it. */
export interface ItemInteraction {
  add(o: ItemInteractable): void;
}

/** The keys, as an item reads whether one is held down (core/input.ts). */
export interface ItemKeys {
  isDown(code: string): boolean;
}

/** The frame hands its input over as an object (core/feature.ts): this is the check that it is the keys. */
export function keysOf(input: object): ItemKeys {
  if (!isKeys(input)) throw new TypeError('the input has no keys to read');
  return input;
}
const isKeys = (x: object): x is ItemKeys => 'isDown' in x && typeof x.isDown === 'function';
