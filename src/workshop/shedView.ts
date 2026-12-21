import '../world/classifieds.css';
import * as THREE from 'three';
import { SHED_PIECES, SHED_PIECE_IDS } from '../farm/shed.ts';
import { SHED_KINDS, SHED_PIECE_OF } from '../vehicle/shedFaults.ts';
import { buildCatalogue, buildCompressor, buildWasher, buildPit, type ShedPieceModel } from './shedModels.ts';
import { pitHoleRect, NO_HOLE } from './pitHole.ts';
import { PitHost, type PitGame } from './pitHost.ts';
import { makePictures } from './shedPictures.ts';
import type { Pit } from './pitShape.ts';
import { needs } from '../core/needs.ts';
import { elementIn } from '../core/pageElement.ts';
import type { Input } from '../core/input.ts';
import type { Shed } from '../farm/shed.ts';
import { keysIn } from '../input/keysNow.ts';

const FLOOR_TOP = 0.011;
const PIT_LAMP_GLOW = 0.7; // the pit lamps' emissive intensity while the generator runs

/** The shed kit's pieces and which piece puts each fault right, looked up by id. */
const PIECES: Record<string, { name: string, blurb: string } | undefined> = SHED_PIECES;
const PIECE_OF: Record<string, string | undefined> = SHED_PIECE_OF;

/** A piece of the shed kit standing in the barn: its model, the pit's lamp, and its collider once it has one. */
interface ShedPiece extends ShedPieceModel {
  lamp?: THREE.MeshStandardMaterial;
  collider: unknown;
}

/** Where the shed kit goes in the barn (world/layout.ts `shed`). */
type ShedPlaces = { catalogue: { x: number, z: number, yaw: number }, pit: Pit } & Record<string, { x: number, z: number, yaw?: number } | undefined>;

/** The game, as the shed kit reads it: the pit's, and the catalogue's. */
export interface ShedGame extends PitGame {
  world: PitGame['world'] & {
    layout: PitGame['world']['layout'] & { shed: ShedPlaces, bench: { height: number } };
    props?: { barn?: { pitPlug?: THREE.Object3D | null } | null } | null;
    terrain?: { pitHole?: { set(x0: number, z0: number, x1: number, z1: number): void } | null } | null;
  };
  farm: { day: number };
  player: PitGame['player'] & { moveEnabled: boolean };
  hud: { toast(text: string, seconds?: number): void };
  buyShedPiece(id: string): void;
}

/**
 * The barn's shed kit (farm/shed.ts): the catalogue lying on the workbench, and the compressor, the parts washer and the pit that
 * stand in the barn the morning after they are paid for. Look at the catalogue and press E for the card: 1 to 3 buy a piece from the tin.
 * What stands in the barn is decided when the day loads, since a piece turns up overnight.
 */
export class ShedView {
  declare game: ShedGame;
  declare shed: Shed;
  declare market: { purse: number };
  declare catalogue: THREE.Group;
  declare proxy: THREE.Mesh;
  declare pieces: Record<string, ShedPiece | undefined>;
  declare pitHost: PitHost;
  declare armed: string | null;
  declare pictures: Record<string, string> | null;
  declare el: HTMLElement;
  declare purseEl: HTMLElement;
  declare bodyEl: HTMLElement;
  declare keysEl: HTMLElement;

  constructor({ game, shed, market }: { game: ShedGame, shed: Shed, market: { purse: number } }) {
    this.game = game;
    this.shed = shed;
    this.market = market;
    const L = game.world.layout;
    const heightAt = (x: number, z: number): number => game.world.heightAt(x, z);
    // The catalogue lying on the workbench's front edge, cover up with its top to the wall, where you stand to work.
    const cat = buildCatalogue();
    const spot = L.shed.catalogue;
    cat.group.position.set(spot.x, heightAt(spot.x, spot.z) + L.bench.height + 0.004, spot.z);
    cat.group.rotation.y = spot.yaw;
    game.scene.add(cat.group);
    this.catalogue = cat.group;
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(cat.size.x, 0.1, cat.size.z), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.copy(cat.group.position);
    this.proxy.position.y += 0.03;
    this.proxy.rotation.y = spot.yaw;
    game.scene.add(this.proxy);
    // The pieces, built once and shown only if they have been delivered.
    this.pieces = {};
    const day = game.farm.day;
    const builds: [string, () => ShedPieceModel & { lamp?: THREE.MeshStandardMaterial }][] = [['compressor', buildCompressor], ['washer', buildWasher], ['pit', () => buildPit(L.shed.pit)]];
    for (const [id, build] of builds) {
      const at = needs(L.shed[id], `the ${id}'s place in the barn`);
      const built = build();
      const y = heightAt(at.x, at.z) + FLOOR_TOP; // the barn's slab stands this far above the ground (barnBuild.ts), which the pit's flat parts must clear
      built.group.position.set(at.x, y, at.z);
      built.group.rotation.y = at.yaw ?? 0;
      built.group.visible = shed.has(id, day);
      game.scene.add(built.group);
      this.pieces[id] = { ...built, collider: null };
    }
    this.pitHost = new PitHost(game, this, L.shed.pit); // its colliders, its cover and working from down in it (#329)
    this.cutPit(this.standing('pit'));
    this.armed = null;
    this.pictures = null; // each piece's picture, shot the first time the card opens (shedPictures.js)
    this.buildCard();
  }

  /** The pieces' pictures as image addresses, shot once and kept. A browser without WebGL gets none, and the card shows text alone. */
  picturesNow(): Record<string, string> {
    if (this.pictures) return this.pictures;
    try {
      const shot = makePictures(SHED_PIECE_IDS);
      this.pictures = Object.fromEntries(Object.entries(shot).map(([id, c]) => [id, c.toDataURL('image/png')]));
    } catch (err) {
      console.warn('Shed catalogue pictures failed', err);
      this.pictures = {};
    }
    return this.pictures;
  }

  /** The pit is a hole in the floor while it stands: the barn's slab has the opening, so the plug that fills it goes, the drawn ground under it is cut away and its colliders open (pitHost.js). */
  cutPit(on: boolean): void {
    this.pitHost?.setStanding(on);
    const plug = this.game.world.props?.barn?.pitPlug;
    if (plug) plug.visible = !on;
    this.game.world.terrain?.pitHole?.set(...(on ? pitHoleRect(this.game.world.layout.shed.pit) : NO_HOLE));
  }

  /** The pit's lamps burn off the generator, like the barn's bulbs (game.ts). */
  setLamps(lit: boolean): void {
    const lamp = this.pieces.pit?.lamp;
    if (lamp) lamp.emissiveIntensity = lit ? PIT_LAMP_GLOW : 0;
  }

  /** Is this piece standing in the barn now (it was shown when the day loaded)? */
  standing(id: string): boolean {
    return this.pieces[id]?.group.visible ?? false;
  }

  /** Shows (or hides) a piece at once: the debug panel and the console hand them over without waiting for the morning. */
  setStanding(id: string, on: boolean): void {
    const p = this.pieces[id];
    if (!p) return;
    p.group.visible = on;
    if (id === 'pit') this.cutPit(on);
    if (on && !p.collider && id !== 'pit') this.addCollider(id, p);
  }

  /** Compressor and washer cannot be walked or driven through. The pit's colliders are its own (pitBody.js). */
  addCollider(id: string, p: ShedPiece): void {
    const game = this.game;
    if (!game.RAPIER || !game.physics?.createCollider) return;
    const { x, y, z } = p.group.position;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.group.rotation.y);
    const half = id === 'compressor' ? { x: p.size.x / 2, z: p.size.z / 2 } : { x: p.size.x / 2, z: p.size.z / 2 };
    p.collider = game.physics.createCollider(
      game.RAPIER.ColliderDesc.cuboid(half.x, p.size.y / 2, half.z).setTranslation(x, y + p.size.y / 2, z).setRotation(q),
    );
  }

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  prompt(): string {
    return 'Look through the shed catalogue';
  }

  open(): void {
    this.armed = null;
    this.render();
    this.el.style.display = 'block';
    document.body.classList.add('classifieds-open');
    this.game.player.moveEnabled = false;
  }

  close(): void {
    this.el.style.display = 'none';
    document.body.classList.remove('classifieds-open');
    this.game.player.moveEnabled = true;
  }

  handleInput(input: Pick<Input, 'takeWheelSteps' | 'wasPressed'>): void {
    this.game.player.moveEnabled = false;
    input.takeWheelSteps();
    if (input.wasPressed('KeyB') || input.wasPressed('Escape')) return this.close();
    SHED_PIECE_IDS.forEach((id, i) => {
      if (!input.wasPressed(`Digit${i + 1}`)) return;
      if (this.armed === id && !this.shed.whyNot(id, this.market.purse)) {
        this.armed = null;
        this.game.buyShedPiece(id);
      } else {
        const why = this.shed.whyNot(id, this.market.purse);
        this.armed = why ? null : id; // a first press only asks; the same number again buys
        if (why) this.game.hud.toast(why, 2.5);
        this.render();
      }
    });
  }

  refresh(): void {
    if (this.isOpen) this.render();
  }

  buildCard(): void {
    const el = document.createElement('div');
    el.className = 'classifieds';
    el.style.display = 'none';
    el.innerHTML = '<div class="cl-card"><div class="cl-title">Ashby Workshop Supplies: shed kit</div><div class="cl-purse"></div><div class="cl-body"></div><div class="cl-keys"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    this.purseEl = elementIn(el, '.cl-purse');
    this.bodyEl = elementIn(el, '.cl-body');
    this.keysEl = elementIn(el, '.cl-keys');
  }

  /** What each piece puts right, as a short list for the card. */
  static faultNames(id: string): string {
    return SHED_KINDS.filter((k: string) => PIECE_OF[k] === id).map((k: string) => FAULT_WORDS[k]).join(', ');
  }

  render(): void {
    const day = this.game.farm.day;
    const pictures = this.picturesNow();
    this.purseEl.textContent = `In the tin: £${this.market.purse.toLocaleString('en-GB')}`;
    const rows = SHED_PIECE_IDS.map((id, i) => {
      const piece = needs(PIECES[id], `the shed piece ${id}`);
      const price = this.shed.price(id);
      const have = this.shed.has(id, day);
      const coming = this.shed.onTheWay(id, day);
      const why = this.shed.whyNot(id, this.market.purse);
      const row = Object.assign(document.createElement('div'), { className: have || coming || why ? 'cl-ad cl-no' : 'cl-ad' });
      const status = have ? 'In the barn' : coming ? 'Turns up tomorrow morning' : `£${price.toLocaleString('en-GB')}`;
      const text = document.createElement('div');
      text.className = 'cl-ad-text';
      if (pictures[id]) row.append(Object.assign(document.createElement('img'), { className: 'cl-pic', src: pictures[id], alt: piece.name }));
      row.append(text);
      row.classList.add('cl-ad-pic');
      text.append(
        Object.assign(document.createElement('div'), { textContent: `${i + 1}. ${piece.name}: ${status}` }),
        Object.assign(document.createElement('div'), { className: 'cl-hint', textContent: `${piece.blurb} Fixes: ${ShedView.faultNames(id)}.` }),
        Object.assign(document.createElement('div'), {
          className: 'cl-hint',
          textContent: have || coming ? '' : why ?? (this.armed === id ? `Press ${i + 1} again to buy it. It turns up tomorrow morning.` : ''),
        }),
      );
      return row;
    });
    this.bodyEl.replaceChildren(...rows);
    this.keysEl.textContent = keysIn('A number twice to buy that piece: it turns up tomorrow morning   ·   [B] to step back', 'notebook');
  }
}

const FAULT_WORDS: Record<string, string | undefined> = {
  tyreLeak: 'a leaking bead',
  tyreCold: 'tyres shrunk by the cold',
  tyreUneven: 'an uneven tyre',
  valveCore: 'a dud valve core',
  carbGum: 'a gummed carb',
  tapClog: 'a clogged fuel tap',
  chainGrit: 'a gritty chain',
  brakeMud: 'caked brakes',
  exhaustHole: 'a holed silencer',
  gasket: 'a weeping sump gasket',
  caliper: 'a dragging caliper',
  bearing: 'a worn wheel bearing',
};
