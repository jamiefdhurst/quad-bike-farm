import './classifieds.css';
import * as THREE from 'three';
import { barnShape, placeInBarn } from './barn.ts';
import { boardFont } from './boardFont.ts';
import { AdPictures, adKey, unitKey } from './adPictures.ts';
import { bodyWearOf } from '../vehicle/bodyAge.ts';
import { adSpec, type PictureSpec } from '../vehicle/vehiclePictures.ts';
import { context2d } from '../core/pageElement.ts';
import type { BarnLayout } from './barn.ts';
import { keysIn } from '../input/keysNow.ts';

/** An ad on the board (farm/classifieds.ts), as the board shows it. */
export interface BoardAd { id: string, specId: string, colour: number, price: number, wear: number, bodyWear?: number, text: string }
/** A vehicle of yours a buyer wants (farm/farmMarket.ts), as the Wanted page shows it. */
export interface BoardSaleItem {
  unit: { id: string, name: string, spec: PictureSpec & { bodyColor?: number }, bodyAge?: { wear: number } | null };
  offer: { price: number, notes: string[] } | null;
  why: string | null;
}

/** What the board reads and calls on the game. */
export interface ClassifiedsGame {
  world: { layout: BarnLayout, heightAt(x: number, z: number): number };
  scene: THREE.Object3D;
  player: { moveEnabled: boolean };
  hud: { toast(text: string, seconds?: number): void };
  isPaused?: () => boolean;
  specsById?: Partial<Record<string, Parameters<typeof adSpec>[0]>>;
  buyAd(ad: BoardAd): void;
  sellable(): BoardSaleItem[];
  sellUnit(item: BoardSaleItem): void;
}
/** The market as the board shows it. */
export interface ClassifiedsMarket { ads: BoardAd[], purse: number, bought: unknown[], whyNot(ad: BoardAd): string | null }
/** The keys, as the board reads them. */
export interface BoardInput { takeWheelSteps(): unknown; wasPressed(code: string): boolean }

const BOARD_W = 1.2; // metres
const BOARD_H = 1.15;
const PX_W = 480;
const PX_H = 460; // the same scrap-per-metre as the width
const SLIP_H = 118; // a pinned slip, in pixels
const SLIPS = 3;
export const HEADING = 'SMALL ADS'; // lettered across the top of the cork
const HEADING_H = 62; // the room for the heading, in pixels; the slips start under it

/** Where slip `i` is pinned on the cork, untilted: the one footprint the slip, its shadow and the faded patch a gone slip leaves all share. */
export function slipRect(i: number): { x: number, y: number, w: number, h: number } {
  return { x: 24, y: HEADING_H + 8 + i * (SLIP_H + 8), w: PX_W - 48, h: SLIP_H };
}
const SELL_ROWS = 9; // the number keys
const PRINT = 88; // the photo pinned to a slip's corner, white border and all, in pixels (22 cm)
const PRINT_BORDER = 6;
const PRINT_GROUND = '#e9e6dd'; // the pale ground the vehicle stands on in its photo
// The print is pinned to the slip's left corner, as the board's right edge stands behind a post in the barn, and the ad's words start after it
// whether or not its photo is up yet, so they don't move when it comes. They stop where they always did, clear of the post.
const PRINT_X = -(PX_W - 48) / 2 + PRINT / 2 + 6; // the print's middle, from the slip's
const TEXT_X = PRINT_X + PRINT / 2 + 14;
const TEXT_W = PX_W / 2 - 60 - TEXT_X;

/**
 * The cork board of classified ads at the back of the barn (farm/classifieds.ts Market): a card for sale from the neighbours, pinned up on the
 * odd day. Most days it is bare. Look at it and press E for a close view, where 1 to 3 buy the ad (it turns up tomorrow); → turns to the page for
 * selling what is on the farm (a number, then the same number again, and a buyer collects it in the morning), ← back to the ads. Drawn on a canvas,
 * redrawn when an ad goes or the purse changes.
 */
export class ClassifiedsView {
  declare game: ClassifiedsGame;
  declare market: ClassifiedsMarket;
  declare canvas: HTMLCanvasElement;
  declare texture: THREE.CanvasTexture;
  declare group: THREE.Group;
  declare proxy: THREE.Mesh;
  declare page: string;
  declare armed: number | null;
  declare pictures: AdPictures;
  declare el: HTMLDivElement;
  declare titleEl: HTMLElement;
  declare purseEl: HTMLElement;
  declare bodyEl: HTMLElement;
  declare keysEl: HTMLElement;

  constructor({ game, market }: { game: ClassifiedsGame, market: ClassifiedsMarket }) {
    this.game = game;
    this.market = market;
    const shape = barnShape(game.world.layout);
    const floorY = game.world.heightAt(shape.x, shape.z);
    // On the back (west) wall beside the chalkboards, the photo board and the calendar, 2 cm clear of the plaster.
    const canvas = document.createElement('canvas');
    canvas.width = PX_W;
    canvas.height = PX_H;
    this.canvas = canvas;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const group = new THREE.Group();
    group.name = 'classifieds-board';
    const face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_W, BOARD_H), new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.95 }));
    face.rotation.y = Math.PI / 2; // the plane's front faces +x, out over the yard
    group.add(face);
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3f28, roughness: 0.85 });
    const bars: Array<[number, number, number, number]> = [[BOARD_W + 0.08, 0.04, 0, BOARD_H / 2 + 0.02], [BOARD_W + 0.08, 0.04, 0, -BOARD_H / 2 - 0.02], [0.04, BOARD_H + 0.08, BOARD_W / 2 + 0.02, 0], [0.04, BOARD_H + 0.08, -BOARD_W / 2 - 0.02, 0]]; // width, height, along and up, each side of the frame
    for (const [w, h, dz, dy] of bars) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, h, w), wood);
      bar.position.set(0.005, dy, dz);
      group.add(bar);
    }
    placeInBarn(game.world.layout, group, shape.inner.minX + 0.06, floorY + 1.7, shape.z + 3.75);
    game.scene.add(group);
    this.group = group;
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.4, BOARD_H + 0.1, BOARD_W + 0.1), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.copy(group.position);
    this.proxy.quaternion.copy(group.quaternion);
    game.scene.add(this.proxy);
    this.page = 'buy';
    this.armed = null; // the sell page's row waiting for a second press
    this.pictures = new AdPictures({ onReady: () => this.refresh(), canShoot: () => !!game.isPaused?.() }); // a photo of each ad's vehicle, and of yours on the Wanted page (adPictures.js)
    this.buildCard();
    this.draw();
  }

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  prompt(): string {
    return this.market.ads.length ? 'Read the ads for sale' : 'Read the ads (nothing today)';
  }

  open(): void {
    this.page = 'buy';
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

  handleInput(input: BoardInput): void {
    this.game.player.moveEnabled = false;
    input.takeWheelSteps();
    if (input.wasPressed('KeyB') || input.wasPressed('Escape')) return this.close();
    if (input.wasPressed('ArrowRight') && this.page !== 'sell') return this.turnTo('sell');
    if (input.wasPressed('ArrowLeft') && this.page !== 'buy') return this.turnTo('buy');
    if (this.page === 'buy') {
      for (let i = 0; i < SLIPS; i++) if (input.wasPressed(`Digit${i + 1}`) && this.market.ads[i]) this.game.buyAd(this.market.ads[i]);
      return;
    }
    const items = this.game.sellable();
    for (let i = 0; i < SELL_ROWS; i++) {
      if (!input.wasPressed(`Digit${i + 1}`)) continue;
      const item = items[i];
      if (!item) break;
      if (this.armed === i && !item.why) {
        this.armed = null;
        this.game.sellUnit(item);
      } else {
        this.armed = item.why ? null : i; // a first press only asks; the same number again sells
        if (item.why) this.game.hud.toast(item.why, 2.5);
        this.render();
      }
      break;
    }
  }

  turnTo(page: string): void {
    this.page = page;
    this.armed = null;
    this.render();
  }

  /** The board changed (an ad bought, a new day dealt, the purse moved): redraw it and the card. */
  refresh(): void {
    this.draw();
    if (this.isOpen) this.render();
  }

  /** The day's ads want their photos: shot in the background once each is dealt, and kept while it is up. */
  wantAdPictures(): void {
    const specs = this.game.specsById ?? {};
    this.pictures.want('ad', this.market.ads.slice(0, SLIPS).map((ad) => ({ key: adKey(ad), spec: adSpec(specs[ad.specId] ?? undefined), look: { colour: ad.colour, wear: ad.bodyWear ?? ad.wear } })));
  }

  draw(): void {
    this.wantAdPictures();
    const ctx = context2d(this.canvas, 'the small ads');
    ctx.fillStyle = '#a9794a'; // cork
    ctx.fillRect(0, 0, PX_W, PX_H);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(90,58,30,0.35)' : 'rgba(210,170,120,0.35)';
      ctx.fillRect((i * 97) % PX_W, (i * 53) % PX_H, 4 + (i % 3), 3);
    }
    // The heading, lettered in marker straight onto the cork across the top.
    ctx.fillStyle = 'rgba(40,25,10,0.7)';
    ctx.font = boardFont('label', 40, 'bold');
    ctx.textAlign = 'center';
    ctx.fillText(HEADING, PX_W / 2, 46);
    ctx.textAlign = 'left';
    const ads = this.market.ads;
    if (!ads.length) {
      // Bare cork with the pins left in it and the faded patch where a slip hung, the size of a slip and where the first one goes.
      const gone = slipRect(0);
      ctx.fillStyle = 'rgba(80,50,25,0.25)';
      ctx.fillRect(gone.x, gone.y, gone.w, gone.h);
      ctx.fillStyle = '#c0392b';
      for (const [x, y] of [[PX_W / 2, gone.y + 8], [330, 300], [60, 400]]) {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ads.slice(0, SLIPS).forEach((ad, i) => {
      const r = slipRect(i);
      const tilt = (i % 2 ? 1 : -1) * 0.012;
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      ctx.rotate(tilt);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; // its shadow on the cork, offset down and right like the photos'
      ctx.fillRect(-r.w / 2 + 4, -r.h / 2 + 5, r.w, r.h);
      ctx.fillStyle = i % 2 ? '#f3efd8' : '#e9eef2';
      ctx.fillRect(-r.w / 2, -r.h / 2, r.w, r.h);
      ctx.fillStyle = '#1d1d1d';
      ctx.font = boardFont('label', 22, 'bold');
      ctx.fillText('FOR SALE', TEXT_X, -SLIP_H / 2 + 30);
      ctx.font = boardFont('label', 19);
      this.wrap(ctx, ad.text, TEXT_X, -SLIP_H / 2 + 56, TEXT_W, 23);
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.arc(0, -SLIP_H / 2 + 8, 6, 0, Math.PI * 2);
      ctx.fill();
      const photo = this.pictures.get(adKey(ad));
      if (photo) this.drawPrint(ctx, photo.canvas, PRINT_X, -r.h / 2 + PRINT / 2 + 4, -tilt * 3);
      ctx.restore();
    });
    this.texture.needsUpdate = true;
  }

  /** A small square print of the vehicle's photo, white border round it, pinned through its top edge at (x, y) on the slip, at its own tilt. */
  drawPrint(ctx: CanvasRenderingContext2D, picture: HTMLCanvasElement, x: number, y: number, tilt: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    const h = PRINT / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; // its shadow on the slip
    ctx.fillRect(-h + 3, -h + 4, PRINT, PRINT);
    ctx.fillStyle = '#fbfbf7';
    ctx.fillRect(-h, -h, PRINT, PRINT);
    const inner = PRINT - PRINT_BORDER * 2;
    ctx.fillStyle = PRINT_GROUND;
    ctx.fillRect(-h + PRINT_BORDER, -h + PRINT_BORDER, inner, inner);
    const ph = (inner * picture.height) / picture.width; // the picture is wider than it is tall: across the square, on its ground
    ctx.drawImage(picture, -h + PRINT_BORDER, -h + PRINT_BORDER + (inner - ph) / 2, inner, ph);
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.arc(0, -h + 3, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number): void {
    let line = '';
    let row = 0;
    for (const word of text.split(' ')) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, y + row * lineHeight);
        line = word;
        row += 1;
      } else line = test;
    }
    ctx.fillText(line, x, y + row * lineHeight);
  }

  buildCard(): void {
    const el = document.createElement('div');
    el.className = 'classifieds';
    el.style.display = 'none';
    el.innerHTML = '<div class="cl-card"><div class="cl-title">For sale</div><div class="cl-purse"></div><div class="cl-body"></div><div class="cl-keys"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    this.titleEl = part(el, '.cl-title');
    this.purseEl = part(el, '.cl-purse');
    this.bodyEl = part(el, '.cl-body');
    this.keysEl = part(el, '.cl-keys');
  }

  render(): void {
    const m = this.market;
    this.purseEl.textContent = `In the tin: £${m.purse.toLocaleString('en-GB')}`;
    this.titleEl.textContent = this.page === 'sell' ? 'Wanted' : 'For sale';
    if (this.page === 'sell') return this.renderSell();
    const rows = m.ads.slice(0, SLIPS).map((ad, i) => {
      const why = m.whyNot(ad);
      return this.pictureRow(why ? 'cl-ad cl-no' : 'cl-ad', this.pictures.get(adKey(ad)), ad.text, [
        Object.assign(document.createElement('div'), { textContent: `${i + 1}. ${ad.text}` }),
        ...(why ? [Object.assign(document.createElement('div'), { className: 'cl-hint', textContent: why })] : []),
      ]);
    });
    const bought = m.bought.length ? `On the way or bought: ${m.bought.length}` : '';
    this.bodyEl.replaceChildren(...(rows.length ? rows : [Object.assign(document.createElement('div'), { textContent: 'Nothing for sale today.' })]));
    this.keysEl.textContent = keysIn(`${bought}${bought ? '   ·   ' : ''}A number to buy it: it turns up tomorrow   ·   → to sell one of yours   ·   [B] to step back`, 'notebook');
  }

  /** A row of the card: the vehicle's photo to the left of its lines (an empty space its size until the photo is shot), as the shed catalogue's. */
  pictureRow(className: string, photo: { url: string } | null, alt: string, lines: HTMLElement[]): HTMLDivElement {
    const row = Object.assign(document.createElement('div'), { className: `${className} cl-ad-pic` });
    const pic = photo ? Object.assign(document.createElement('img'), { className: 'cl-pic cl-photo', src: photo.url, alt }) : Object.assign(document.createElement('div'), { className: 'cl-pic' });
    const text = Object.assign(document.createElement('div'), { className: 'cl-ad-text' });
    text.append(...lines);
    row.append(pic, text);
    return row;
  }

  /** The page for selling: each vehicle on the farm that a buyer would take, with the offer and what pulled it down. */
  renderSell(): void {
    const items = this.game.sellable().slice(0, SELL_ROWS);
    // Each of your vehicles as it is now: its colour and its body's wear, shot again when either has moved.
    const keyOf = ({ unit }: BoardSaleItem): string => unitKey(unit.id, unit.spec.bodyColor, bodyWearOf(unit));
    this.pictures.want('unit', items.map((item) => ({ key: keyOf(item), spec: item.unit.spec, look: { colour: item.unit.spec.bodyColor, wear: bodyWearOf(item.unit) } })));
    const rows = items.map((item, i) => {
      const armed = this.armed === i;
      const name = item.unit.name;
      const offer = item.offer;
      if (!offer) throw new TypeError(`no offer for ${name}`); // a vehicle on the board always has one, as reading it showed
      const notes = offer.notes.length ? ` (${offer.notes.join(', ')})` : '';
      return this.pictureRow(item.why ? 'cl-ad cl-no' : 'cl-ad', this.pictures.get(keyOf(item)), name, [
        Object.assign(document.createElement('div'), { textContent: `${i + 1}. ${name}: £${offer.price.toLocaleString('en-GB')}${notes}` }),
        Object.assign(document.createElement('div'), {
          className: 'cl-hint',
          textContent: item.why ?? (armed ? `Press ${i + 1} again to sell it. A buyer collects it in the morning.` : ''),
        }),
      ]);
    });
    this.bodyEl.replaceChildren(...(rows.length ? rows : [Object.assign(document.createElement('div'), { textContent: 'Nothing here a buyer would take.' })]));
    this.keysEl.textContent = keysIn('A number to sell it   ·   ← the ads for sale   ·   [B] to step back', 'notebook');
  }
}

/** The card's element matching `selector`; the card is built with each, so one missing throws, as setting its text did. */
function part(el: HTMLElement, selector: string): HTMLElement {
  const found = el.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new TypeError(`the small ads' card has no ${selector}`);
  return found;
}
