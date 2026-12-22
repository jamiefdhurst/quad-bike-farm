// The mirrors as a feature (#1890, from game.ts): those of the vehicle you drive show the world behind it (vehicle/mirrorView.ts), one picture
// a turn, after the frame is drawn and on its matrices (#1811), as `budgetMs` allows, while you look ahead; every other vehicle keeps its dull
// glass. The vehicle, anyone sat in it and anyone too far off to see are left out. Each vehicle's MirrorView and the mirrors' tuning stay on
// the game (`mirrorViewOf`, `mirrorParams`), as the start card and the perf tool read them. Tested on a stand-in game in tests/kitFeatures.test.js.

import * as THREE from 'three';
import { defineFeature } from '../core/feature.ts';
import { MirrorPace, lookingForward, mirrorHidden } from './mirrorView.ts';

interface MirrorParams {
  enabled: boolean | number;
  lookAngle: number;
  every: number;
  stillEvery: number;
  budgetMs: number;
  drawDistance: number;
}
interface MirrorViewLike {
  live: boolean;
  count: number;
  setLive(on: boolean): void;
  moving(ahead: THREE.Vector3, visit: (add: (o: THREE.Object3D) => void) => void): boolean;
  render(renderer: object, scene: object, index: number, hidden: unknown): void;
}
interface MirrorUnit { quad: { model: THREE.Object3D } }
interface MirrorsGame {
  riddenUnit: MirrorUnit | null;
  mirrorParams: MirrorParams;
  mirrorViews: Map<MirrorUnit, MirrorViewLike>;
  mirrorViewOf(unit: MirrorUnit): MirrorViewLike;
  camera: THREE.Camera;
  renderer: object;
  scene: object;
  companions: { root: THREE.Object3D }[];
  units: MirrorUnit[];
  /** the lane's traffic, a feature's host (visitors/trafficHost.ts) */
  trafficHost?: { view?: { shown: Map<unknown, { object: THREE.Object3D }>, kidBikes: Map<unknown, { object: THREE.Object3D }> } | null } | null;
}
const NEEDS = ['camera', 'companions', 'mirrorParams', 'mirrorViewOf', 'mirrorViews', 'renderer', 'riddenUnit', 'scene', 'trafficHost', 'units'];
const isMirrorsGame = (g: object): g is MirrorsGame => NEEDS.every((n) => n in g);

export class Mirrors {
  game: MirrorsGame;
  /** when a picture is drawn, and which, within the mirrors' time a frame (#1811) */
  pace: MirrorPace;
  /** what could move in a mirror, besides the vehicle itself: the girls, other vehicles, the lane's traffic and kids */
  movers: (add: (o: THREE.Object3D) => void) => void;

  constructor(game: MirrorsGame) {
    this.game = game;
    this.pace = new MirrorPace();
    this.movers = (add) => {
      for (const c of this.game.companions) add(c.root);
      for (const u of this.game.units) add(u.quad.model);
      const tv = this.game.trafficHost?.view;
      if (tv) for (const map of [tv.shown, tv.kidBikes]) for (const body of map.values()) add(body.object);
    };
  }

  update(): void {
    const g = this.game;
    const unit = g.riddenUnit;
    const p = g.mirrorParams;
    for (const [u, v] of g.mirrorViews) if (v.live && (u !== unit || !p.enabled)) v.setLive(false);
    if (!unit || !p.enabled) return;
    const view = g.mirrorViewOf(unit);
    if (!view.count) return;
    if (!view.live) view.setLive(true);
    const model = unit.quad.model;
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion()));
    if (!lookingForward(g.camera.getWorldDirection(new THREE.Vector3()), ahead, p.lookAngle)) return;
    const turn = this.pace.next(view.count, view.moving(ahead, this.movers) ? p.every : p.stillEvery, p.budgetMs);
    if (turn === null) return;
    this.pace.timed(p.budgetMs, () => view.render(g.renderer, g.scene, turn, mirrorHidden(model, g.companions, p.drawDistance > 0 ? p.drawDistance : Infinity)));
  }
}

// On the feature list (src/features.ts): every frame, after the frame is drawn, so what it shows is seen from the next, which no one can tell.
export const mirrorsFeature = defineFeature({
  name: 'updateMirrors',
  stage: 'drawing: mirrors',
  tier: 'every',
  why: 'drawing',
  needs: NEEDS,
  setup: (game) => {
    if (!isMirrorsGame(game)) throw new Error('updateMirrors needs the mirrors, the camera and what is drawn');
    return new Mirrors(game);
  },
  update: (host) => host.update(),
});
