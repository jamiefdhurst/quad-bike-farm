// The hose and the kit for getting a quad out of trouble (#1890, from Game.load and game.js's setUpKitSpots): the hosepipe, the green quad's
// winch, each tractor's tow chain and the tow rope on the red and blue quads' racks, and where the hook, the chain and the rope are kept, each
// a small box to look at: E takes it, G puts it back (the hook worked from the seat stays X, a vehicle control). What it makes goes on the
// game, where the tow host (items/towHost.js), the features and the save read it. Tested on a stand-in game in tests/jobsLoadParts.test.js.

import * as THREE from 'three';
import { Hose } from './hose.js';
import { TowHost } from './towHost.js';
import { Winch } from './winch.js';
import { Chain, DEFAULT_CHAIN_PARAMS } from './chain.js';
import { TowRope } from './towRope.js';
import { WinchAudio } from '../audio/winchAudio.js';
import { TRACTOR_GROUND_OFFSET } from '../vehicle/tractorModel.js';

/** A quad, as the kit sees it. */
interface KitQuad { model: THREE.Object3D; localToWorld(x: number, y: number, z: number): unknown }
interface KitUnit { spec: { winch?: unknown }; label: string; quad: KitQuad }

/** The winch (items/winch.js). */
interface KitWinch {
  unit: { quad: KitQuad };
  state: string;
  hookMesh?: THREE.Object3D | null;
  fairlead: THREE.Object3D;
  anchors?: unknown[];
  onCreak?: (strength: number) => void;
  take(camera: object): void;
  leadPosition(out: THREE.Vector3): THREE.Vector3;
}
interface KitChain { state: string; tractor: KitQuad; take(camera: object): void }
interface KitRope { state: string; params: { hitchHeight: number, hitchBack: number }; take(camera: object, quad: KitQuad): void }

/** The game, as the kit reads it. The fields it makes are optional, as they are not there until it has made them. */
interface KitGame {
  scene: object;
  world: { layout: { hose: { x: number, z: number, yaw: number } }, props: { anchors?: unknown[] } };
  units: KitUnit[];
  bigs: { all(kind: string): { chain?: KitChain, unit: { quad: KitQuad } }[], chains(): KitChain[] };
  audioHub: object;
  interaction: { add(o: object): void };
  camera: object;
  handsFull: boolean;
  player: { isRiding: boolean };
  trailer: { hitched: boolean, tractor: unknown };
  tipTrailer: { hitched: boolean, puller: unknown };
  hose?: object;
  towing?: { ropeQuadFor(unit: KitUnit): unknown };
  winch?: KitWinch | null;
  winchReel?: boolean;
  winchAudio?: { creak(strength: number, at: THREE.Vector3): void };
  chainParams?: object;
  towRope?: KitRope;
}
const ASKS = ['scene', 'world', 'units', 'bigs', 'audioHub', 'interaction', 'camera', 'handsFull', 'player', 'trailer', 'tipTrailer'];
const isKitGame = (g: object): g is KitGame => ASKS.every((n) => n in g);

/** Builds the hose, the winch, the chains and the rope onto the game, then the places each is kept. */
export function setUpTowKit(target: object): void {
  if (!isKitGame(target)) throw new Error('the tow kit needs the quads, the tractors and the interaction');
  const g = target;
  const L = g.world.layout;
  // A hosepipe for washing the mud off.
  g.hose = new Hose({ scene: g.scene, world: g.world, position: L.hose, yaw: L.hose.yaw });
  const towing: { ropeQuadFor(unit: KitUnit): unknown } = new TowHost(g); // the winch, the tow rope and the chain (items/towHost.js)
  g.towing = towing;
  // The green quad's winch, for pulling a stuck quad out of a bog.
  const winchUnit = g.units.find((u) => u.spec.winch);
  const winch: KitWinch | null = winchUnit ? new Winch({ scene: g.scene, unit: winchUnit }) : null;
  g.winch = winch;
  g.winchReel = false;
  if (winch) {
    winch.anchors = g.world.props.anchors ?? [];
    const audio: { creak(strength: number, at: THREE.Vector3): void } = new WinchAudio(g.audioHub);
    g.winchAudio = audio;
    winch.onCreak = (strength) => audio.creak(strength, winch.leadPosition(new THREE.Vector3()));
  }
  // The tractor's tow chain (items/chain.js), for a quad sunk too deep for the winch or a dead one to tow home.
  // Each tractor has its own, sharing one set of tunings; no tractor, no chain.
  const chainParams = { ...DEFAULT_CHAIN_PARAMS };
  g.chainParams = chainParams;
  for (const b of g.bigs.all('tractor')) b.chain = new Chain({ scene: g.scene, tractor: b.unit.quad, anchor: (q: KitQuad) => q.localToWorld(0, TRACTOR_GROUND_OFFSET + 0.52, -1.5), params: chainParams });
  // The tow rope on the red and blue quads' racks (items/towRope.js): a quad towing a quad, with a girl steering the dead one.
  const rope: KitRope = new TowRope({ scene: g.scene });
  g.towRope = rope;
  addKitSpots(g, winch, rope, towing);
}

/** Where the winch hook, the tow chain and the tow rope are kept. The rope is on every red and blue quad's rack. */
function addKitSpots(g: KitGame, w: KitWinch | null, r: KitRope, towing: { ropeQuadFor(unit: KitUnit): unknown }): void {
  const spot = (parent: THREE.Object3D, at: [number, number, number], size: [number, number, number], item: object): void => {
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(...at);
    parent.add(proxy);
    g.interaction.add({ target: proxy, priority: 1, ...item });
  };
  if (w) {
    const model = w.unit.quad.model;
    model.updateMatrixWorld(true);
    const hook = model.worldToLocal((w.hookMesh ?? w.fairlead).getWorldPosition(new THREE.Vector3()));
    spot(model, [hook.x, hook.y, hook.z], [0.5, 0.4, 0.4], {
      isAvailable: () => w.state === 'stowed' && !g.handsFull && !g.player.isRiding,
      prompt: () => 'Take the winch hook',
      feedback: 'pickUp',
      interact: () => w.take(g.camera),
    });
  }
  for (const c of g.bigs.chains()) {
    const onBar = (): boolean => g.trailer.hitched && g.trailer.tractor === c.tractor; // the bale trailer is on this tractor's drawbar
    spot(c.tractor.model, [0, TRACTOR_GROUND_OFFSET + 0.52, -1.5], [0.6, 0.4, 0.5], {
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
