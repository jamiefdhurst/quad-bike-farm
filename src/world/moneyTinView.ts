import './classifieds.css';
import * as THREE from 'three';
import { buildTin, TIN } from './moneyTin.ts';
import { tinLevel, ledgerText, type LedgerEntry } from '../farm/classifieds.ts';
import { moneyFacts } from '../farm/classifieds.ts';
import { barnFrame, barnLocal, placeInBarn } from './barn.ts';
import { elementIn } from '../core/pageElement.ts';
import type { BarnData } from './barn.ts';
import type { MoneyTin } from './moneyTin.ts';
import type { BoardInput } from './jobBoard.ts';
import { keysIn } from '../input/keysNow.ts';

/** Where the tin stands in the barn's frame: along the wall, its shelf's height, and the wall. */
interface TinSpot { x: number; y: number; z: number }

/** The farm's layout as the tin reads it: the barn, and the tin's spot in it (in the barn's own frame on a layout that has one). */
interface TinLayout { barn?: BarnData | null; moneyTin?: TinSpot | null; barnLocal?: { barn?: BarnData | null, moneyTin?: TinSpot | null } | null }

/** The game, as the tin reads it. */
export interface MoneyTinGame {
  world: { layout: TinLayout, heightAt(x: number, z: number): number };
  scene: THREE.Object3D;
  player: { moveEnabled: boolean };
}

/** The money as the tin shows it: what is in it, what moved today and the deals. */
export interface TinMarket { purse: number; today: { earned?: number, spent?: number, sold?: number }; ledger: LedgerEntry[] }

const SHELF = { long: 0.5, deep: 0.25, thick: 0.03 }; // metres
const SPEED = 3.2; // lid openness per second
const STAND_OFF = 0.55; // metres in front of the tin that you stand to look down into it

/** Where you stand to look into the tin: the world's x and z, and the heading (degrees, as `tp` takes it) that faces it. */
export interface TinStand { x: number, z: number, heading: number }

/**
 * The money tin on its shelf in the barn's north-west corner, on the north wall (`layout.moneyTin`), out of the way of the bench: a tin with the farm's money in it
 * (world/moneyTin.ts). Look at it and press E: the lid comes up and a card says what is in it, what moved today and the last few deals. What shows in the tin grows
 * with the balance.
 */
export class MoneyTinView {
  declare game: MoneyTinGame;
  declare market: TinMarket;
  declare tin: MoneyTin;
  declare proxy: THREE.Mesh;
  declare position: THREE.Vector3;
  declare standAt: TinStand;
  declare target: number;
  declare el: HTMLDivElement;
  declare balanceEl: HTMLElement;
  declare bodyEl: HTMLElement;

  constructor({ game, market }: { game: MoneyTinGame, market: TinMarket }) {
    this.game = game;
    this.market = market;
    const layout = game.world.layout;
    const spot = barnLocal(layout).moneyTin; // in the barn's own frame: the whole set is put in the world turned with the barn
    if (!spot) throw new TypeError('The layout has no money tin');
    if (!layout.barn) throw new TypeError('The money tin needs the barn');
    const floorY = game.world.heightAt(layout.barn.x, layout.barn.z); // the barn's floor is level
    const top = floorY + spot.y;
    const wallZ = spot.z + 0.005; // the plank's back, against the plaster
    const set = new THREE.Group();
    set.name = 'tin-set';
    placeInBarn(layout, set, spot.x, top, wallZ);
    game.scene.add(set);
    // The shelf and the tin are built with their backs to a wall along z and their fronts to +x; turned a quarter, they stand on the north wall with their fronts to +z.
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.85 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6, metalness: 0.5 });
    const shelf = new THREE.Group();
    shelf.name = 'tin-shelf';
    shelf.add(this.box(SHELF.deep, SHELF.thick, SHELF.long, wood, SHELF.deep / 2, -SHELF.thick / 2, 0));
    for (const dz of [-SHELF.long * 0.35, SHELF.long * 0.35]) {
      shelf.add(this.box(0.02, 0.17, 0.02, iron, 0.012, -SHELF.thick - 0.085 + 0.02, dz)); // upright against the wall
      shelf.add(this.box(0.17, 0.02, 0.02, iron, 0.09, -SHELF.thick - 0.0, dz)); // arm under the plank
    }
    shelf.rotation.y = -Math.PI / 2;
    set.add(shelf);
    this.tin = buildTin();
    // The tin sits a little off the wall so its lid, standing open, clears it; the lid hinge is the back edge.
    const off = 0.09 + TIN.deep / 2;
    this.tin.group.position.set(0, 0, off);
    this.tin.group.rotation.y = -Math.PI / 2;
    set.add(this.tin.group);
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.36), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.set(0, 0.12, off);
    set.add(this.proxy);
    const tinAt = barnFrame(layout).toWorld(spot.x, wallZ + off);
    this.position = new THREE.Vector3(tinAt.x, top, tinAt.z); // the tin in the world: the coins' sound and how far you are from it
    const stand = barnFrame(layout).toWorld(spot.x, wallZ + off + STAND_OFF);
    this.standAt = { x: stand.x, z: stand.z, heading: (Math.atan2(tinAt.x - stand.x, tinAt.z - stand.z) * 180) / Math.PI };
    this.target = 0;
    this.buildCard();
    this.refresh();
  }

  box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, zz: number): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, zz);
    return m;
  }

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  prompt(): string {
    return 'Look in the tin';
  }

  open(): void {
    const keys = this.el.querySelector('.cl-keys');
    if (keys) keys.textContent = keysIn('[B] to put the lid back', 'notebook'); // the key that closes it now, or the pad's (#1898)
    this.render();
    this.el.style.display = 'block';
    document.body.classList.add('classifieds-open');
    this.game.player.moveEnabled = false;
    this.target = 1;
  }

  close(): void {
    this.el.style.display = 'none';
    document.body.classList.remove('classifieds-open');
    this.game.player.moveEnabled = true;
    this.target = 0;
  }

  handleInput(input: BoardInput): void {
    this.game.player.moveEnabled = false;
    input.takeWheelSteps();
    if (input.wasPressed('KeyB') || input.wasPressed('Escape')) this.close();
  }

  /** Lifts the lid with no card over it, for a look at what is in it (`scene moneytin`, #1390); it eases shut again when the card next closes. */
  lidUp(): TinStand {
    this.target = 1;
    return this.standAt;
  }

  /** The lid eases open and shut. */
  update(dt: number): void {
    const now = this.tin.openness;
    if (now === this.target) return;
    this.tin.setOpen(now + Math.sign(this.target - now) * Math.min(Math.abs(this.target - now), SPEED * dt));
  }

  /** The balance or a deal changed: what shows in the tin, and the card if it is up. */
  refresh(): void {
    this.tin.setLevel(tinLevel(this.market.purse));
    if (this.isOpen) this.render();
  }

  buildCard(): void {
    const el = document.createElement('div');
    el.className = 'classifieds money-tin';
    el.style.display = 'none';
    el.innerHTML = '<div class="cl-card"><div class="cl-title">The tin</div><div class="cl-purse tin-balance"></div><div class="cl-body"></div><div class="cl-keys"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    this.balanceEl = elementIn(el, '.tin-balance');
    this.bodyEl = elementIn(el, '.cl-body');
  }

  render(): void {
    const m = this.market;
    this.balanceEl.textContent = `£${m.purse.toLocaleString('en-GB')} in the tin`;
    const today = moneyFacts(m.today, m.purse).replace(/^£[\d,]+ in the tin ?/, '').replace(/^\(|\)$/g, '');
    const rows: HTMLDivElement[] = [];
    rows.push(Object.assign(document.createElement('div'), { className: 'cl-ad', textContent: today ? `Today: ${today}` : 'Nothing has moved today.' }));
    const deals = m.ledger.slice().reverse();
    rows.push(Object.assign(document.createElement('div'), { className: 'cl-hint', textContent: deals.length ? 'The last few deals:' : 'No deals yet.' }));
    for (const d of deals) rows.push(Object.assign(document.createElement('div'), { className: 'cl-ad', textContent: ledgerText(d) }));
    this.bodyEl.replaceChildren(...rows);
  }
}
