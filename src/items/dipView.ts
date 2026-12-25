// Shows the oil and tank checks in front of you (#224): the dipstick and the rag at their steps, the tank's neck with the fuel slopping in
// it and the stick with its wet line, from the pure checks in vehicle/dipCheck.ts. Everything else you carry is out of the way while you
// look, as at the bench. The torch is a glow on what you're looking at rather than a light of its own: a new light in the scene would
// make every material in the farm recompile and cost every frame.

import * as THREE from 'three';
import { buildDipstick, buildDipRag, buildTankNeck, buildTankStick, fitTankNeck } from './dipModels.ts';
import { holdInView } from './heldView.ts';
import { STICK, oilTint } from '../vehicle/dipCheck.ts';

/** Where the tank's neck sits in the camera's space: below the middle of the view, close, its axis turned nearly to your eye. */
// Not quite square on: turned 0.3 rad up from your eye, so the bright inside of the neck shows on its near side, going down to the fuel.
export const NECK_VIEW: { at: [number, number, number], rot: [number, number, number] } = { at: [0, -0.06, -0.17], rot: [Math.atan2(0.17, 0.06) - 0.3, 0, 0] };

/** An oil check (vehicle/dipCheck.ts OilCheck), as the view shows it. */
interface OilLook {
  age: number;
  film: number;
  step: string;
  out: number;
  t: number;
}

/** A tank check (vehicle/dipCheck.ts TankCheck), as the view shows it. */
interface TankLook {
  diesel: boolean;
  step: string;
  wet: number;
  t: number;
  surface: { below: number, tilt: number, dry: boolean };
}

/** A material the torch can light: one with an emissive colour (the rest, like the glint, are skipped). */
type Glowing = THREE.Material & { emissive: THREE.Color, color: THREE.Color };
const glows = (m: THREE.Material): m is Glowing => 'emissive' in m && m.emissive instanceof THREE.Color;

export class DipView {
  declare camera: THREE.Object3D;
  declare built: { stick: THREE.Group, rag: THREE.Mesh, neck: [THREE.Group, THREE.Group], tankStick: [THREE.Group, THREE.Group] };
  declare models: THREE.Object3D[];
  declare hidden: THREE.Object3D[];
  declare kind: 'oil' | 'tank' | null;
  declare stick: THREE.Object3D | null;
  declare rag: THREE.Object3D | null;
  declare neck: THREE.Object3D | null;
  declare tankStick: THREE.Object3D | null;
  declare lit: THREE.Material[] | undefined;

  constructor(camera: THREE.Object3D) {
    this.camera = camera;
    // Built once, with the game, and shown again for each check (#1806): the dipstick and rag, and the neck and stick of a petrol tank and of a diesel one.
    this.built = {
      stick: buildDipstick(),
      rag: buildDipRag(),
      neck: [buildTankNeck(), buildTankNeck({ diesel: true })],
      tankStick: [buildTankStick(), buildTankStick({ diesel: true })],
    };
    this.models = [];
    this.hidden = [];
    this.kind = null;
  }

  get showing(): boolean {
    return this.kind !== null;
  }

  /** Puts the dipstick in front of you, with the rag ready, for `check` (an OilCheck). */
  showOil(check: OilLook): void {
    this.open('oil');
    const stick = this.place(this.built.stick, 'dipstick');
    const rag = this.place(this.built.rag, 'dipRag');
    this.stick = stick;
    this.rag = rag;
    const [r, g, b] = oilTint(check.age);
    stick.userData.film.material.color.setRGB(r, g, b);
    this.lit = [...this.materialsOf(stick), ...this.materialsOf(rag)];
  }

  /** Takes the tank's cap off for `check` (a TankCheck): its neck and the fuel, then the stick once it is dipped. */
  showTank(check: TankLook, { depth, neck: neckDepth }: { depth?: number, neck?: number } = {}): void {
    this.open('tank');
    const neck = this.built.neck[check.diesel ? 1 : 0];
    this.neck = neck;
    fitTankNeck(neck, { depth, neck: neckDepth });
    neck.visible = true;
    neck.position.set(...NECK_VIEW.at);
    neck.rotation.set(...NECK_VIEW.rot);
    this.add(neck);
    const tankStick = this.place(this.built.tankStick[check.diesel ? 1 : 0], 'tankStick');
    this.tankStick = tankStick;
    this.lit = [...neck.userData.lit, ...tankStick.userData.lit];
  }

  open(kind: 'oil' | 'tank'): void {
    this.hide();
    this.kind = kind;
    this.hidden = this.camera.children.filter((o) => o.visible);
    for (const o of this.hidden) o.visible = false;
  }

  add<T extends THREE.Object3D>(model: T): T {
    this.camera.add(model);
    this.models.push(model);
    return model;
  }

  place<T extends THREE.Object3D>(model: T, kind: string): T {
    this.add(model);
    holdInView(model, kind);
    model.userData.home = model.position.clone();
    return model;
  }

  materialsOf(model: THREE.Object3D): THREE.Material[] {
    const out = new Set<THREE.Material>();
    model.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) out.add(o.material);
    });
    return [...out];
  }

  /** Each frame while a check is open: what it shows at its step, and the torch's glow (0 off to 1 full). */
  update(check: OilLook | TankLook, torch = 0): void {
    // The check is the one shown (toolsHost.ts opens both together): an oil check has its film, a tank check its surface.
    if (this.kind === 'oil' && 'film' in check) this.updateOil(check);
    else if (this.kind === 'tank' && 'surface' in check) this.updateTank(check);
    for (const m of this.lit ?? []) if (glows(m)) m.emissive.copy(m.userData.glow ?? m.color).multiplyScalar(torch * 0.55);
  }

  updateOil(check: OilLook): void {
    const s = this.stick;
    const rag = this.rag;
    if (!s || !rag) throw new TypeError('the oil check is not showing');
    const film = check.film;
    s.userData.film.scale.y = Math.max(0.0001, film);
    s.userData.film.visible = film > 0;
    s.userData.bead.visible = film > 0;
    s.userData.film.material.opacity = check.step === 'pulled' ? 0.6 : 0.88; // the smear is streaky, the second pull a clean film
    // Pushed home and pulled again: it slides down its own length out of the view and back.
    const along = (1 - check.out) * (STICK.length + 0.05);
    s.position.copy(s.userData.home);
    s.translateY(along);
    // The rag comes up while you wipe it, rubbing along the blade a little, and is lowered out of the way otherwise.
    const wiping = check.step === 'wiped' && check.t < 1.2;
    rag.visible = wiping;
    if (wiping) {
      rag.position.copy(rag.userData.home);
      rag.position.x += Math.sin(check.t * 9) * 0.012;
    }
  }

  updateTank(check: TankLook): void {
    const n = this.neck;
    const tankStick = this.tankStick;
    if (!n || !tankStick) throw new TypeError('the tank check is not showing');
    const dipped = check.step === 'stick';
    n.visible = !dipped;
    tankStick.visible = dipped;
    if (dipped) {
      const wet = check.wet;
      tankStick.userData.wet.scale.y = Math.max(0.0001, wet);
      tankStick.userData.wet.visible = wet > 0.001;
      tankStick.userData.drip.visible = wet > 0.001 && check.t < 2.5; // the last drop falls off
      return;
    }
    const { below, tilt, dry } = check.surface;
    const f = n.userData.fuel;
    f.visible = !dry;
    f.position.y = -below;
    f.rotation.set(tilt, 0, tilt * 0.6);
    n.userData.glint.position.x = 0.006 + tilt * 0.15; // the glint slides as the surface tips
  }

  /** Puts it all away and gives back what you carry. */
  hide(): void {
    for (const m of this.models) {
      m.removeFromParent();
      m.visible = true; // as each was built: the check hides one part or another as it goes
    }
    this.models = [];
    for (const o of this.hidden) o.visible = true;
    this.hidden = [];
    this.kind = null;
    this.stick = this.rag = this.neck = this.tankStick = null;
    for (const m of this.lit ?? []) if (glows(m)) m.emissive.setScalar(0); // the rag's is the kit's material: leave it unlit for whatever shares it
    this.lit = [];
  }
}
