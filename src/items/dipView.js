// Shows the oil and tank checks in front of you (#224): the dipstick and the rag at their steps, the tank's neck with the fuel slopping in
// it and the stick with its wet line, from the pure checks in vehicle/dipCheck.js. Everything else you carry is out of the way while you
// look, as at the bench. The torch is a glow on what you're looking at rather than a light of its own: a new light in the scene would
// make every material in the farm recompile and cost every frame.

import { buildDipstick, buildDipRag, buildTankNeck, buildTankStick, fitTankNeck } from './dipModels.js';
import { holdInView } from './heldView.js';
import { STICK, oilTint } from '../vehicle/dipCheck.js';

/** Where the tank's neck sits in the camera's space: below the middle of the view, close, its axis turned nearly to your eye. */
// Not quite square on: turned 0.3 rad up from your eye, so the bright inside of the neck shows on its near side, going down to the fuel.
export const NECK_VIEW = { at: [0, -0.06, -0.17], rot: [Math.atan2(0.17, 0.06) - 0.3, 0, 0] };

export class DipView {
  constructor(camera) {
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

  get showing() {
    return this.kind !== null;
  }

  /** Puts the dipstick in front of you, with the rag ready, for `check` (an OilCheck). */
  showOil(check) {
    this.open('oil');
    this.stick = this.place(this.built.stick, 'dipstick');
    this.rag = this.place(this.built.rag, 'dipRag');
    this.stick.userData.film.material.color.setRGB(...oilTint(check.age));
    this.lit = [...this.materialsOf(this.stick), ...this.materialsOf(this.rag)];
  }

  /** Takes the tank's cap off for `check` (a TankCheck): its neck and the fuel, then the stick once it is dipped. */
  showTank(check, { depth, neck } = {}) {
    this.open('tank');
    this.neck = this.built.neck[check.diesel ? 1 : 0];
    fitTankNeck(this.neck, { depth, neck });
    this.neck.visible = true;
    this.neck.position.set(...NECK_VIEW.at);
    this.neck.rotation.set(...NECK_VIEW.rot);
    this.add(this.neck);
    this.tankStick = this.place(this.built.tankStick[check.diesel ? 1 : 0], 'tankStick');
    this.lit = [...this.neck.userData.lit, ...this.tankStick.userData.lit];
  }

  open(kind) {
    this.hide();
    this.kind = kind;
    this.hidden = this.camera.children.filter((o) => o.visible);
    for (const o of this.hidden) o.visible = false;
  }

  add(model) {
    this.camera.add(model);
    this.models.push(model);
    return model;
  }

  place(model, kind) {
    this.add(model);
    holdInView(model, kind);
    model.userData.home = model.position.clone();
    return model;
  }

  materialsOf(model) {
    const out = new Set();
    model.traverse((o) => o.material && out.add(o.material));
    return [...out];
  }

  /** Each frame while a check is open: what it shows at its step, and the torch's glow (0 off to 1 full). */
  update(check, torch = 0) {
    if (this.kind === 'oil') this.updateOil(check);
    else if (this.kind === 'tank') this.updateTank(check);
    for (const m of this.lit ?? []) m.emissive?.copy(m.userData.glow ?? m.color).multiplyScalar(torch * 0.55);
  }

  updateOil(check) {
    const s = this.stick;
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
    this.rag.visible = wiping;
    if (wiping) {
      this.rag.position.copy(this.rag.userData.home);
      this.rag.position.x += Math.sin(check.t * 9) * 0.012;
    }
  }

  updateTank(check) {
    const n = this.neck;
    const dipped = check.step === 'stick';
    n.visible = !dipped;
    this.tankStick.visible = dipped;
    if (dipped) {
      const wet = check.wet;
      this.tankStick.userData.wet.scale.y = Math.max(0.0001, wet);
      this.tankStick.userData.wet.visible = wet > 0.001;
      this.tankStick.userData.drip.visible = wet > 0.001 && check.t < 2.5; // the last drop falls off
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
  hide() {
    for (const m of this.models) {
      m.removeFromParent();
      m.visible = true; // as each was built: the check hides one part or another as it goes
    }
    this.models = [];
    for (const o of this.hidden) o.visible = true;
    this.hidden = [];
    this.kind = null;
    this.stick = this.rag = this.neck = this.tankStick = null;
    this.lit = [];
  }
}
