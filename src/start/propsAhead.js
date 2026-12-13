// Effects, items and props that play used to make the first time it wanted them, made behind the start or pause card instead (#1806): the
// shed catalogue's pictures, the girls' lunch bags and phones, the coolant puddles' look, a tractor's tow chain for one delivered, every vehicle's
// battery, and the rain and the mist on each cab's glass. Each was a few things built in a frame of play; together, many frames. What is made
// at load with its host instead: the job by hand's plug, proxies and copies (workshop/handJobHost.js), the bench's parts (workshop/partModels.js
// PartShelf), the dipstick's view (items/dipView.js), the key board's hooks (workshop/keyBoardModel.js), the rack straps' and the mugs' pieces.

import * as THREE from 'three';
import { hasBattery } from '../items/battery.js';
import { buildLunchBag } from '../items/lunchBag.js';
import { tractorChain } from '../farm/deliveryJoin.js';
import { buildRackStrap, STRAP_FITS } from '../items/rackStrap.js';

/** A coolant puddle's shape and look, [geometry, material]: one of each, shared by every puddle (game.js updateCoolantLeak). */
export const coolantLook = () => [
  new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x4f7a4a, roughness: 0.1, transparent: true, opacity: 0.4, depthWrite: false }),
];

/** A girl's lunch bag, made once and brought out each lunchtime (game.js handleLunchEvent); `fresh` stands it upright, as it is fetched. */
export function lunchBag(g, id, fresh = false) {
  const bag = ((g.lunchBags ??= {})[id] ??= buildLunchBag(id === 'amy' ? 0xd9cfae : 0xb9c6d4));
  if (fresh) bag.rotation.set(0, 0, 0);
  return bag;
}

/**
 * Makes what is not made yet, quickly, each paused frame (start/buildAhead.js), on vehicles whose wear is baked: a cab's glass is copied for its
 * mist, and a copy made before the bake would miss it. Returns nothing; `propsAheadRoots` lists what it made out of the scene, for their programs.
 */
export function propsAhead(g) {
  if (!g.scene) return; // a stand-in game in a test, with none of it
  g.coolantLook ??= coolantLook();
  for (const c of g.companions) {
    lunchBag(g, c.character.id);
    c.readyPhone?.();
  }
  g.shedView?.picturesNow();
  g.spareChain ??= tractorChain(g, null);
  for (const u of g.units) {
    const q = u.quad;
    if (q.wipers && u.screenRain === undefined) u.screenRain = g.makeScreenRain(q); // null for a model with no rain glass, asked once
    if (q.model.userData.cabin && u.cabMist === undefined) u.cabMist = g.makeCabMist(q);
    if (hasBattery(u)) g.power.batteryOf(u);
  }
  // And for each vehicle the mover may bring today, on its look (vehicle/looksAhead.js), once its wear is baked as the farm's are.
  for (const [key, look] of g.looksAhead?.looks ?? []) {
    if (!g.looksAhead.ready(key)) continue;
    if (look.screen && look.screenRain === undefined) look.screenRain = g.makeScreenRain(look.quad);
    if (look.quad.model.userData.cabin && look.cabMist === undefined) look.cabMist = g.makeCabMist(look.quad);
  }
}

let straps = null;

/** What propsAhead and the hosts made that is kept out of the scene or hidden in it, for gameShaders.js prepareAheadShaders to prepare. */
export function propsAheadRoots(g) {
  straps ??= Object.keys(STRAP_FITS).map((kind) => buildRackStrap(kind)); // a strap of each kind: its pieces are made with the rack host
  return [
    ...Object.values(g.lunchBags ?? {}),
    ...(g.companions ?? []).map((c) => c.phone),
    ...[...(g.batteries?.values() ?? [])].map((b) => b.model),
    ...[...(g.units ?? []), ...(g.looksAhead?.looks.values() ?? [])].flatMap((u) => [u.cabMist?.view.screen, u.screenRain?.view.drops, u.screenRain?.view.streaks]),
    ...Object.values(g.tools?.view.built ?? {}).flat(),
    ...(g.bench?.parts.models.values() ?? []),
    g.bench?.hand.plug,
    ...(g.mugs?.spareWisps ?? []),
    ...straps,
  ];
}
