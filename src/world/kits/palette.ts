// The palette (#2028): the farm's stuff by name, each made once and shared, so a place takes its painted steel, its timber or its glass from here
// rather than making its own. The lint fails a material made anywhere but a kit module or here (`farm/material-from-kit`, eslint.config.js).
//
// Colour and wear are settings, and each is only uniforms on the stuff's material (its colour, roughness and metalness), never a define, so a
// setting never asks for a shader program of its own: every opaque stuff is a MeshStandardMaterial with a map or without one, and glass is the
// only one drawn see-through. A material per distinct look, kept and handed out again: wear is taken in steps of 0.1, so near asks share one.
// A palette material is shared by every place that takes it, so nothing disposes of it or changes it after taking it.

import * as THREE from 'three';
import { streamFor } from '../propStreams.ts';
import { rustTexture } from '../quarryTextures.ts';
import { brickTexture } from '../villageTextures.ts';
import { concreteTexture } from './concrete.ts';
import { galvanisedTexture } from './metal.ts';
import { stoneTexture } from './stone.ts';
import { timberTexture } from './timber.ts';
import { materialBall, type Kit } from './catalogue.ts';

/** The farm's stuff, by name. */
export const STUFFS = [
  'paintedSteel', 'galvanised', 'rust', 'castIron', 'timber', 'paintedTimber', 'stone', 'rubble', 'dressedStone', 'gravel', 'brick', 'slate', 'concrete', 'rubber', 'glass', 'plastic',
] as const;
export type Stuff = typeof STUFFS[number];

/** What one stuff is made of: its colour (a tint over its texture, if it has one), how rough and how metal it is, and its texture. */
interface StuffLook {
  about: string;
  colour: number;
  roughness: number;
  metalness: number;
  /** Its texture from its kit, drawn once from its own stream and shared by every setting of it. */
  texture?: (random: () => number) => THREE.Texture;
  /** See-through, as glass is. */
  glass?: boolean;
}

const LOOKS: Record<Stuff, StuffLook> = {
  paintedSteel: { about: 'Painted steel, a faded machine green unless a colour is given', colour: 0x56704f, roughness: 0.55, metalness: 0.3 },
  galvanised: {
    about: 'Galvanised steel', colour: 0xffffff, roughness: 0.5, metalness: 0.55, texture: (random) => galvanisedTexture(random, 'plain'),
  },
  rust: { about: 'Steel gone to rust', colour: 0xffffff, roughness: 0.9, metalness: 0.2, texture: (random) => rustTexture(random) },
  castIron: { about: 'Cast iron, black and dull', colour: 0x2b2e30, roughness: 0.6, metalness: 0.55 },
  timber: { about: 'Bare timber, weathered brown', colour: 0xffffff, roughness: 0.9, metalness: 0, texture: (random) => timberTexture(random, 'bare') },
  paintedTimber: {
    about: 'Painted timber, white unless a colour is given', colour: 0xffffff, roughness: 0.8, metalness: 0,
    texture: (random) => timberTexture(random, 'painted', '#ffffff'),
  },
  stone: { about: 'Rubble stone', colour: 0xffffff, roughness: 0.95, metalness: 0, texture: (random) => stoneTexture(random, 'rubble') },
  rubble: {
    about: 'Rubble stone with no damp in it, in a tile 4 m along and 2 m up that joins itself, for a long wall', colour: 0xffffff, roughness: 0.95, metalness: 0,
    texture: (random) => stoneTexture(random, 'rubble', { damp: false, long: true }),
  },
  dressedStone: { about: 'A dressed block of stone, tooled, with no joints in it', colour: 0xffffff, roughness: 0.95, metalness: 0, texture: (random) => stoneTexture(random, 'tooled') },
  gravel: { about: 'Loose gravel on the ground, a metre to a tile', colour: 0xffffff, roughness: 0.97, metalness: 0, texture: (random) => stoneTexture(random, 'gravel') },
  brick: { about: 'Brick', colour: 0xffffff, roughness: 0.92, metalness: 0, texture: (random) => brickTexture(random) },
  slate: { about: 'Slate', colour: 0xffffff, roughness: 0.8, metalness: 0, texture: (random) => stoneTexture(random, 'slate') },
  concrete: { about: 'Poured concrete', colour: 0xffffff, roughness: 0.9, metalness: 0, texture: (random) => concreteTexture(random, 'poured') },
  rubber: { about: 'Black rubber', colour: 0x1d1d1c, roughness: 0.92, metalness: 0 },
  glass: { about: 'Clear glass, see-through', colour: 0xa9bcc0, roughness: 0.05, metalness: 0.1, glass: true },
  plastic: { about: 'Plastic, farm black unless a colour is given', colour: 0x2f302e, roughness: 0.55, metalness: 0 },
};

/** What a weathered stuff fades towards. */
const WEATHERED = new THREE.Color(0x8a8780);

/** How a stuff is set: its colour and its wear. */
export interface StuffSettings {
  /** The paint's colour for a painted or plain stuff, a tint over the texture for a textured one: any colour three reads. */
  colour?: THREE.ColorRepresentation;
  /** How weathered, 0 (as made) to 1 (years out in the weather): duller, less shiny and faded towards grey. Taken in steps of 0.1. */
  wear?: number;
}

const made = new Map<string, THREE.MeshStandardMaterial>();
const textures = new Map<Stuff, THREE.Texture | null>();

/** A stuff's texture, drawn the first time it is wanted; none without a page to draw on (a test that doesn't stand one in). */
function textureOf(stuff: Stuff): THREE.Texture | null {
  if (!textures.has(stuff)) {
    const draw = LOOKS[stuff].texture;
    textures.set(stuff, draw && typeof document !== 'undefined' ? draw(streamFor(`palette ${stuff}`)) : null);
  }
  return textures.get(stuff) ?? null;
}

/**
 * The shared material of `stuff` with `settings`: the same one for the same stuff and settings, made the first time it is asked for. Never
 * dispose of it or change it: every place that takes it shares it.
 */
export function paletteMaterial(stuff: Stuff, { colour, wear = 0 }: StuffSettings = {}): THREE.MeshStandardMaterial {
  const look = LOOKS[stuff];
  if (!look) throw new Error(`no stuff "${String(stuff)}" in the palette: ${STUFFS.join(', ')}`);
  const w = Math.round(Math.min(1, Math.max(0, wear)) * 10) / 10;
  const base = new THREE.Color(colour ?? look.colour);
  const key = `${stuff} ${base.getHexString()} ${w}`;
  const old = made.get(key);
  if (old) return old;
  const m = new THREE.MeshStandardMaterial({
    color: base.lerp(WEATHERED, w * 0.35),
    roughness: look.roughness + (1 - look.roughness) * w * 0.6,
    metalness: look.metalness * (1 - w * 0.5),
    map: textureOf(stuff),
    transparent: look.glass ?? false,
    opacity: look.glass ? 0.3 : 1,
    depthWrite: !look.glass,
  });
  m.name = `palette ${key}`;
  m.userData.palette = stuff;
  made.set(key, m);
  return m;
}

/** Whether a name is one of the palette's stuffs. */
const isStuff = (name: string): name is Stuff => STUFFS.some((s) => s === name);

/** What gives light seen from afar (a window, a strip of lamps), each vertex its own colour and none of the scene's light on it: `color` turns the lot up with the dark (#1518). */
export const farGlowMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

export const KIT: Kit = {
  name: 'Palette',
  about: 'The farm\'s stuff by name, each one shared material with its colour and wear as settings: take a material from here, never make one',
  pieces: [
    {
      name: 'paletteMaterial', about: 'One stuff\'s shared material, the same one for the same settings', takes: 'stuff, { colour, wear }', kinds: STUFFS,
      sample: (kind = 'paintedSteel') => materialBall(paletteMaterial(isStuff(kind) ? kind : 'paintedSteel')),
    },
  ],
  helpers: { farGlowMaterial: 'What is lit in a far version after dark (#1518): light, not stuff, and never seen close up' },
};
