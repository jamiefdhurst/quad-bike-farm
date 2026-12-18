// The wardrobe scene's looks: every outfit the girls can be dealt (npc/outfits.ts), each with every layer the barn's rack adds
// (a jumper, a wax jacket with its hood down or up, both, and a gilet: #184; and the boiler suit for the bench: #185), and in turn what they wear for the weather (npc/accessories.ts). One look at
// a time, in a fixed order, so running the scene again shows the next. Each look also brings the next of their bottoms and what is on their
// feet (npc/bottoms.ts). Pure: the scene (sceneSetups.ts) does the dressing.

import { HAT_COLOURS, GLOVE_COLOURS, HAIR_BAND_COLOURS } from '../npc/accessories.ts';
import { SOCK_COLOURS, DUNGAREE_COLOURS } from '../npc/bottoms.ts';
import { GILET_COLOURS, NO_GILET } from '../npc/gilet.ts';
import { RUGBY_COLOURS } from '../npc/outfits.ts';
import type { AccessoryStyle } from '../npc/accessories.ts';

/** A patch on her style: `kind` an OUTFIT_KINDS key, and whatever else the outfit sets. */
export interface LookStyle { kind: string, dungarees?: boolean, [key: string]: unknown }
/** An outfit the wardrobe shows. */
export interface OutfitLook { name: string, style: LookStyle, only?: string[], rugbyPairs?: number[], dungareesCloths?: number[] }
/** What goes over it from the rack. */
export interface LayerLook {
  name: string;
  jumper: boolean;
  coat: boolean;
  hood: boolean;
  gilet?: { quilt: string, giletChest: boolean };
  overalls?: boolean;
  sleevesUp?: boolean;
  tied?: boolean;
  leftCoat?: boolean;
}
/** Their bottoms and feet. */
interface BottomPatch { bottoms: string, socks: string | null, trainers: boolean }
/** A set of things for the weather, or of bottoms, each girl's by her index (0 Amy, 1 Jess). */
export interface PatchLook<P> { name: string, patch: (i: number) => P }
/** One look of the scene. */
export interface WardrobeLook {
  number: number;
  outfit: OutfitLook;
  layer: LayerLook;
  accessories: PatchLook<AccessoryStyle>;
  bottoms: PatchLook<BottomPatch>;
}

/** What she wears on top, as a patch on her style (`completeStyle`). `kind` is an OUTFIT_KINDS key. */
export const OUTFIT_LOOKS: OutfitLook[] = [
  { name: 'her polo', style: { kind: 'polo', popped: false } },
  { name: 'her polo, collar popped', style: { kind: 'polo', popped: true } },
  { name: 'a plaid shirt buttoned over her polo', style: { kind: 'plaid', plaidOpen: false, popped: false } },
  { name: 'a plaid shirt worn open', style: { kind: 'plaid', plaidOpen: true, popped: false } },
  { name: 'two polos', style: { kind: 'doublePolo', popped: false } },
  { name: 'a shirt and tie, done up', style: { kind: 'shirtTie', tieLoose: false, shirtOverPolo: false, popped: false } },
  { name: 'a shirt and tie, loosened', style: { kind: 'shirtTie', tieLoose: true, shirtOverPolo: false, popped: false } },
  { name: 'a shirt and tie over her polo', style: { kind: 'shirtTie', tieLoose: false, shirtOverPolo: true, popped: false } },
  { name: 'the crop-top (Jess only; Amy keeps her polo)', style: { kind: 'cropTop', popped: false }, only: ['jess'] },
  // A cardigan on a cool day (#868): buttoned to the second button over her polo, open over a shirt, buttoned over a plaid with two
  // undone, and open with its sleeves pushed up, as Jess wears hers.
  { name: 'a cardigan buttoned over her polo', style: { kind: 'cardigan', cardiganOver: 'polo', cardiganOpen: false, cardiganButtons: 1, cardiganPushed: false, popped: false } },
  { name: 'a cardigan worn open over a shirt', style: { kind: 'cardigan', cardiganOver: 'shirt', cardiganOpen: true, cardiganPushed: false, shirtButtons: 1, popped: false } },
  { name: 'a cardigan buttoned over a plaid', style: { kind: 'cardigan', cardiganOver: 'plaid', cardiganOpen: false, cardiganButtons: 2, cardiganPushed: false, shirtButtons: 0, popped: false } },
  { name: 'a cardigan worn open, its sleeves pushed up', style: { kind: 'cardigan', cardiganOver: 'polo', cardiganOpen: true, cardiganPushed: true, popped: false } },
  // A rugby shirt in place of her polo (#869): done up, as Amy wears hers, and both buttons undone, as Jess does; each girl in her own
  // pair of colours (`rugbyPairs`, RUGBY_COLOURS by girl), all four across the two looks.
  { name: 'a rugby shirt done up', style: { kind: 'rugby', rugbyButtons: 0, popped: false }, rugbyPairs: [1, 0] },
  { name: 'a rugby shirt, both buttons undone', style: { kind: 'rugby', rugbyButtons: 2, popped: false }, rugbyPairs: [2, 3] },
  // Dungarees in place of her bottoms (#870): over her polo with both straps up and the sides done, and over an open plaid with a strap
  // down behind her and her left side undone; each girl in her own cloth (`dungareesCloths`, DUNGAREE_COLOURS by girl).
  { name: 'dungarees over her polo, both straps up', style: { kind: 'polo', popped: false, bottoms: 'dungarees', dungarees: true, strapDown: false, sideOpen: false }, dungareesCloths: [0, 1] },
  { name: 'dungarees over an open plaid, a strap down and a side undone', style: { kind: 'plaid', plaidOpen: true, popped: false, bottoms: 'dungarees', dungarees: true, strapDown: true, sideOpen: true }, dungareesCloths: [1, 0] },
];

/** What goes over it from the rack. */
export const LAYERS: LayerLook[] = [
  { name: 'nothing over it', jumper: false, coat: false, hood: false },
  { name: 'a jumper', jumper: true, coat: false, hood: false },
  { name: 'a wax jacket, hood down', jumper: false, coat: true, hood: false },
  { name: 'a wax jacket, hood up', jumper: false, coat: true, hood: true },
  { name: 'a jumper under a wax jacket, hood up', jumper: true, coat: true, hood: true },
  // A gilet (#184), dealt for a cool day rather than from the rack: alone, diamond-quilted with a chest pocket; over a jumper,
  // channel-quilted; and under a wax jacket.
  { name: 'a gilet', jumper: false, coat: false, hood: false, gilet: { quilt: 'diamond', giletChest: true } },
  { name: 'a gilet over a jumper', jumper: true, coat: false, hood: false, gilet: { quilt: 'channel', giletChest: false } },
  { name: 'a gilet under a wax jacket', jumper: false, coat: true, hood: false, gilet: { quilt: 'channel', giletChest: true } },
  // Her boiler suit for the bench (#185), over whatever she has on top, its legs over her wellies.
  { name: 'a boiler suit', jumper: false, coat: false, hood: false, overalls: true },
  // Layers that come off (#186): a jumper's sleeves pushed up, her own sleeves rolled (a shirt and tie done up), and a jumper tied round her
  // waist by its sleeves, with her wax jacket left over the nearest quad's front rack or gate (turn round to find it).
  { name: 'a jumper, its sleeves pushed up', jumper: true, coat: false, hood: false, sleevesUp: true },
  { name: 'her sleeves rolled up (a shirt and tie done up rolls them; a polo has none)', jumper: false, coat: false, hood: false, sleevesUp: true },
  { name: "a jumper tied round her waist, her wax jacket left over the nearest quad's rack or gate", jumper: false, coat: false, hood: false, tied: true, leftCoat: true },
];

/** What they wear for the weather, one set a look in turn: each girl a colour of her own, and Jess's hat with its bobble. */
export const ACCESSORY_LOOKS: PatchLook<AccessoryStyle>[] = [
  { name: 'a woolly hat and gloves (a frosty day)', patch: (i) => ({ hat: HAT_COLOURS[i + 1].colour, bobble: i === 1, gloves: GLOVE_COLOURS[i + 1].colour }) },
  { name: 'sunglasses pushed up (a bright day)', patch: () => ({ sunglasses: true }) },
  { name: 'a hair band (a windy day)', patch: (i) => ({ hairBand: HAIR_BAND_COLOURS[i + 1].colour }) },
  { name: 'nothing for the weather', patch: () => ({}) },
];

/** Their bottoms and feet, one a look in turn (#183): each girl her own sock colour. */
export const BOTTOM_LOOKS: PatchLook<BottomPatch>[] = [
  { name: 'shorts and wellies', patch: () => ({ bottoms: 'shorts', socks: null, trainers: false }) },
  { name: 'jeans tucked into wellies', patch: () => ({ bottoms: 'jeans', socks: null, trainers: false }) },
  { name: 'leggings, socks over the wellies', patch: (i) => ({ bottoms: 'leggings', socks: SOCK_COLOURS[i].colour, trainers: false }) },
  { name: 'joggers, socks over the wellies', patch: (i) => ({ bottoms: 'joggers', socks: SOCK_COLOURS[i + 2].colour, trainers: false }) },
  { name: 'jeans and trainers', patch: () => ({ bottoms: 'jeans', socks: null, trainers: true }) },
  { name: 'joggers and trainers', patch: () => ({ bottoms: 'joggers', socks: null, trainers: true }) },
  { name: 'leggings and trainers', patch: () => ({ bottoms: 'leggings', socks: null, trainers: true }) },
  { name: 'shorts, socks over the wellies', patch: (i) => ({ bottoms: 'shorts', socks: SOCK_COLOURS[i + 1].colour, trainers: false }) },
];

/** Every look's accessories off, so the next look's go on clean. */
export const NO_WEATHER_THINGS: AccessoryStyle = { hat: null, bobble: false, gloves: null, sunglasses: false, hairBand: null };

export const LOOK_COUNT: number = OUTFIT_LOOKS.length * LAYERS.length;

/** Look number `n` (it wraps): every layer for an outfit, then the next outfit. */
export function wardrobeLook(n: number): WardrobeLook {
  const i = ((Math.floor(n) % LOOK_COUNT) + LOOK_COUNT) % LOOK_COUNT;
  return {
    number: i + 1,
    outfit: OUTFIT_LOOKS[Math.floor(i / LAYERS.length)],
    layer: LAYERS[i % LAYERS.length],
    accessories: ACCESSORY_LOOKS[i % ACCESSORY_LOOKS.length],
    bottoms: BOTTOM_LOOKS[i % BOTTOM_LOOKS.length],
  };
}

/**
 * The style patch a girl wears for a look: an outfit she can't wear (Amy's crop-top) falls back to her polo; with the look's things for
 * the weather (`girlIndex` 0 Amy, 1 Jess, for her own colours).
 */
export function styleFor(
  look: Pick<WardrobeLook, 'outfit'> & Partial<Pick<WardrobeLook, 'layer' | 'accessories' | 'bottoms'>>, girlId: string, canWear: (kind: string) => boolean, girlIndex = 0,
): Record<string, unknown> {
  const o = look.outfit;
  const ok = (!o.only || o.only.includes(girlId)) && canWear(o.style.kind);
  // A look with a gilet gives each girl her own colour of it.
  const gilet = look.layer?.gilet ? { ...look.layer.gilet, gilet: GILET_COLOURS[girlIndex % GILET_COLOURS.length].colour } : NO_GILET;
  const rugby = ok && o.rugbyPairs ? { rugby: RUGBY_COLOURS[o.rugbyPairs[girlIndex % o.rugbyPairs.length]].colours } : {};
  // A look in dungarees keeps them, tucked into her wellies, whatever the next of the bottoms looks would have been (#870).
  const dungarees = ok && o.style.dungarees ? { bottoms: 'dungarees', socks: null, trainers: false, dungareesColour: DUNGAREE_COLOURS[o.dungareesCloths?.[girlIndex % 2] ?? 0].colour } : {};
  return { ...NO_DUNGAREES, ...(ok ? o.style : OUTFIT_LOOKS[0].style), ...rugby, ...NO_WEATHER_THINGS, ...(look.accessories?.patch(girlIndex) ?? {}), ...(look.bottoms?.patch(girlIndex) ?? {}), ...gilet, ...dungarees };
}

/** Out of dungarees for every look not in them, so the next look after one is in the bottoms it says. */
const NO_DUNGAREES = { dungarees: false, strapDown: false, sideOpen: false };

export function describeLook(look: Pick<WardrobeLook, 'number' | 'outfit' | 'layer'> & Partial<Pick<WardrobeLook, 'accessories' | 'bottoms'>>): string {
  return `look ${look.number} of ${LOOK_COUNT}: ${look.outfit.name}, ${look.layer.name}${look.accessories ? `, ${look.accessories.name}` : ''}${look.bottoms ? `, ${look.bottoms.name}` : ''}`;
}
