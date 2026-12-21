// The hose and the kit for getting a quad out of trouble (#1890, from Game.load and game.ts's setUpKitSpots): the hosepipe, the green quad's
// winch, each tractor's tow chain and the tow rope on the red and blue quads' racks, and where the hook, the chain and the rope are kept, each
// a small box to look at: E takes it, G puts it back (the hook worked from the seat stays X, a vehicle control). What it makes goes on the
// game, where the tow host (items/towHost.ts), the features and the save read it. Tested on a stand-in game in tests/jobsLoadParts.test.js.

import * as THREE from 'three';
import { Hose } from './hose.ts';
import { stream } from '../core/random.ts';
import { TowHost, type TowGame, type TowUnit } from './towHost.ts';
import { Winch } from './winch.ts';
import { Chain, DEFAULT_CHAIN_PARAMS, type ChainParams } from './chain.ts';
import { TowRope } from './towRope.ts';
import type { Anchor } from './winchAnchor.ts';
import type { ItemWorld, ItemInteraction, ItemInteractable } from './itemShapes.ts';
import { WinchAudio } from '../audio/winchAudio.ts';
import type { SoundHub } from '../audio/soundHub.ts';
import { TRACTOR_GROUND_OFFSET } from '../vehicle/tractorModel.ts';

/** A quad, as the kit sees it: its model to hang the kit's places on, and what the chain, the rope and the winch pull. */
type KitQuad = TowUnit['quad'];
interface KitUnit extends TowUnit { spec: TowUnit['spec'] & { winch?: unknown } }
type KitChain = Chain<KitQuad>;

/**
 * The game, as the kit reads it, and as the tow host it makes reads it. The fields it makes are optional, as they are not there until it
 * has made them; the rope is made before anything reads it.
 */
interface KitGame extends TowGame {
  seed: number;
  scene: THREE.Object3D;
  world: ItemWorld & { layout: { hose: { x: number, z: number, yaw: number } }, props: { anchors?: Anchor[] } };
  units: KitUnit[];
  bigs: { all(kind: string): { chain?: KitChain, unit: { quad: KitQuad } }[], chains(): KitChain[] };
  audioHub: SoundHub;
  interaction: ItemInteraction;
  handsFull: boolean;
  trailer: { hitched: boolean, tractor: unknown };
  tipTrailer: { hitched: boolean, puller: unknown };
  hose?: Hose;
  towing?: TowHost;
  winchAudio?: { creak(strength: number, at: THREE.Vector3): void };
  chainParams?: ChainParams;
}
const ASKS = ['scene', 'world', 'units', 'bigs', 'audioHub', 'interaction', 'camera', 'handsFull', 'player', 'trailer', 'tipTrailer', 'seed'];
const isKitGame = (g: object): g is KitGame => ASKS.every((n) => n in g);

/** Builds the hose, the winch, the chains and the rope onto the game, then the places each is kept. */
export function setUpTowKit(game: object): void {
  if (!isKitGame(game)) throw new Error('the tow kit needs the quads, the tractors and the interaction');
  const g = game;
  const L = g.world.layout;
  // A hosepipe for washing the mud off.
  g.hose = new Hose({ scene: g.scene, world: g.world, position: L.hose, yaw: L.hose.yaw, random: stream(g.seed, 'hoseSpray') });
  const towing = new TowHost(g); // the winch, the tow rope and the chain (items/towHost.ts)
  g.towing = towing;
  // The green quad's winch, for pulling a stuck quad out of a bog.
  const winchUnit = g.units.find((u) => u.spec.winch);
  const winch: Winch | null = winchUnit ? new Winch({ scene: g.scene, unit: winchUnit, random: stream(g.seed, 'winchCreak') }) : null;
  g.winch = winch;
  g.winchReel = false;
  if (winch) {
    winch.anchors = g.world.props.anchors ?? [];
    const audio: { creak(strength: number, at: THREE.Vector3): void } = new WinchAudio(g.audioHub, stream(g.seed, 'winchSound'));
    g.winchAudio = audio;
    winch.onCreak = (strength) => audio.creak(strength, winch.leadPosition(new THREE.Vector3()));
  }
  // The tractor's tow chain (items/chain.ts), for a quad sunk too deep for the winch or a dead one to tow home.
  // Each tractor has its own, sharing one set of tunings; no tractor, no chain.
  const chainParams = { ...DEFAULT_CHAIN_PARAMS };
  g.chainParams = chainParams;
  for (const b of g.bigs.all('tractor')) b.chain = new Chain<KitQuad>({ scene: g.scene, tractor: b.unit.quad, anchor: (q) => q.localToWorld(0, TRACTOR_GROUND_OFFSET + 0.52, -1.5), params: chainParams });
  // The tow rope on the red and blue quads' racks (items/towRope.ts): a quad towing a quad, with a girl steering the dead one.
  const rope = new TowRope({ scene: g.scene });
  g.towRope = rope;
  addKitSpots(g, winch, rope, towing);
}

/** Where the winch hook, the tow chain and the tow rope are kept. The rope is on every red and blue quad's rack. */
function addKitSpots(g: KitGame, w: Winch | null, r: TowRope, towing: TowHost): void {
  const spot = (parent: THREE.Object3D, at: [number, number, number], size: [number, number, number], item: Omit<ItemInteractable, 'target' | 'priority'>): void => {
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(...at);
    parent.add(proxy);
    g.interaction.add({ target: proxy, priority: 1, ...item });
  };
  if (w) {
    const model = w.unit.quad.model;
    model.updateMatrixWorld(true);
    const mark = w.hookMesh ?? w.fairlead;
    if (!mark) throw new TypeError('the winch\'s quad has no hook or fairlead');
    const hook = model.worldToLocal(mark.getWorldPosition(new THREE.Vector3()));
    spot(model, [hook.x, hook.y, hook.z], [0.5, 0.4, 0.4], {
      isAvailable: () => w.state === 'stowed' && !g.handsFull && !g.player.isRiding,
      prompt: () => 'Take the winch hook',
      feedback: 'pickUp',
      interact: () => w.take(g.camera),
    });
  }
  for (const c of g.bigs.chains()) {
    const onBar = (): boolean => g.trailer.hitched && g.trailer.tractor === c.tractor; // the bale trailer is on this tractor's drawbar
    const tractor = c.tractor;
    if (!tractor) throw new TypeError('a tractor\'s chain with no tractor'); // chains() lists only the tractors' own
    spot(tractor.model, [0, TRACTOR_GROUND_OFFSET + 0.52, -1.5], [0.6, 0.4, 0.5], {
      isAvailable: () => c.state === 'stowed' && !g.handsFull && !g.player.isRiding,
      prompt: () => (onBar() ? { info: 'The trailer is on the drawbar: unhitch it before taking the chain' } : 'Take the tow chain'),
      feedback: 'pickUp',
      interact: () => {
        if (!onBar()) c.take(g.camera);
      },
    });
  }
  for (const unit of g.units.filter((u) => towing.ropeQuadFor(u))) {
    const quad = unit.quad;
    const p = r.params;
    const onHitch = (): boolean => g.tipTrailer.hitched && g.tipTrailer.puller === quad;
    spot(quad.model, [0, p.hitchHeight, -p.hitchBack], [0.4, 0.3, 0.3], {
      isAvailable: () => r.state === 'stowed' && !g.handsFull && !g.player.isRiding,
      prompt: () => (onHitch() ? { info: `The trailer is on the ${unit.label}'s hitch: unhitch it before taking the rope` } : 'Take the tow rope'),
      feedback: 'pickUp',
      interact: () => {
        if (!onHitch()) r.take(g.camera, quad);
      },
    });
  }
}
