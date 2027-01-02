import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { letteredCanvas, letteredFaces, letteredTwice } from './helpers/signFaces.js';

vi.mock('./helpers/vehicleModels.js', async (original) => ({ ...(await original()), fakeCanvas: letteredCanvas }));

// Jamie, 25 December 2026: "on Amy's come course the sign has the writing on in both directions [...] This needs to only be one sided, should be like
// this for all signs" (#2253). A sign is painted on its face; its back is bare timber, steel or what it is screwed to. Anything else that can be read
// from two sides has to be on one of these lists, by its words, with why.

/** The signs meant to read both ways, each with a face of its own on each side, the right way round on both. */
const TWO_FACED = [
  [/^(THE PLOUGH &|HARROW|Ales & Good Food|Est\. 1743)$/, "the pub's hanging and post signs, seen by both ways of the street"],
  [/^(Monday|Soup of the Day|leek & potato|Real Ales|Sunday|Sunday Roast|all the trimmings)$/, "the pub's pavement board: two leaves, each chalked on its outside"],
  [/^(Thornby Herald|VILLAGE SHOW|PRIZE|MARROW|HOLDS|UP BUS)$/, "the shop's newspaper board: two leaves, a bill on each"],
  [/^(Bus Stop|Plough & Harrow|Thornby Turn)$/, "the bus stop's flag, lettered on both faces as diagram 970 is"],
  [/^(Kelby 4|Ashwell 3)$/, "a finger post's arms, read from either side of the road"],
  [/^(HOLLIS|MOTORS|UNLEADED|DIESEL|PENCE PER LITRE)$/, "Hollis Motors' price board, one face for each way in, and its pumps, which are served from both sides"],
  [/^(£|LITRES|PENCE\/L|LIFT NOZZLE · PAY INSIDE|NO SMOKING|ENGINE OFF)$/, "the pumps' faces, one each side"],
  [/^(WARNING|ELECTRIC|FENCE)$/, "the electric fence's plates, one on each side of a post (#1207)"],
  [/^[NSEW]$/, "the weather vane's letters, cut out of sheet and gilded, so they are seen through from behind"],
];

/** Not signs: what is printed on goods and money, on more sides than one. */
const GOODS = [
  [/^(HOUSE|COAL|20 kg|25 kg|AGRI|LIME)$/, 'sacks, printed front and back'],
  [/^(POP|ORANGE|SALT & VINEGAR)$/, 'dropped cans and crisp packets'],
  [/^(THORNSETT|SUMP GASKET|TS 4417|FARMHOUSE|BISCUITS|25 L|20W-50|MULTIGRADE MOTOR OIL|FELLSIDE|1\/4" - 1\/2")$/, 'boxes, tins, cans and a tool case'],
  [/^[A-Z0-9.-]$/, 'the letters moulded round a tyre'],
  [/^(10|HK 52 104876|TEN POUNDS|DR 17 630259|FIVE POUNDS)$/, 'bank notes'],
];
/** The key board's tags turn on their hooks, each written on both sides. */
const TAGS = ['keyBoard'];

/** Lettered in outlines, which say no word: two limit discs back to back on one post, one for each way, and the kiosk's TELEPHONE on each of its four sides. */
const LETTERS = ['speedLimitSigns', 'phoneKiosk', 'village', 'villageNew'];

const word = (found) => /"(.*)" (?:on its|drawn from)/s.exec(found)?.[1] ?? '';

/** What of `group` reads from two sides and is on no list. */
const wrong = (name, group) => (TAGS.includes(name) ? [] : letteredTwice(group).filter((f) => {
  const w = word(f);
  return !(w === 'a letter' && LETTERS.includes(name)) && ![...TWO_FACED, ...GOODS].some(([words]) => words.test(w));
}));

describe('every sign is lettered on its front only (#2253)', () => {
  let models;
  beforeAll(async () => {
    const { buildWorldModels } = await import('./helpers/worldModels.js');
    ({ models } = await buildWorldModels());
  }, 120000);

  it('sees the lettering on a box painted all round, on one drawn from both sides and on neither side of one painted on its front', () => {
    const canvas = letteredCanvas();
    [canvas.width, canvas.height] = [100, 50];
    const ctx = canvas.getContext('2d');
    [ctx.textAlign, ctx.textBaseline] = ['center', 'middle'];
    ctx.fillText('KEEP OUT', 40, 20);
    const map = new THREE.CanvasTexture(canvas);
    const sign = (geo, side = THREE.FrontSide) => new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, side }));
    const box = letteredTwice(sign(new THREE.BoxGeometry(1, 0.5, 0.02)));
    expect(box).toContain('BoxGeometry: "KEEP OUT" on its back too');
    expect(box).toContain('BoxGeometry: "KEEP OUT" on its edge too');
    expect(letteredTwice(sign(new THREE.PlaneGeometry(1, 0.5), THREE.DoubleSide))).toEqual(['PlaneGeometry: "KEEP OUT" drawn from behind too']);
    expect(letteredFaces(sign(new THREE.PlaneGeometry(1, 0.5)))).toHaveLength(1);
    expect(letteredTwice(sign(new THREE.PlaneGeometry(1, 0.5)))).toEqual([]);
  });

  it('on every piece of the farm and the village, but the two-faced ones and the goods listed with their reasons', () => {
    const lettered = models.filter(({ group }) => letteredFaces(group).length).map((m) => m.name);
    for (const name of ['coneCourse', 'nameBoard', 'villageSign', 'giveWaySign', 'pitEntrance', 'quarrySite', 'slurryStore', 'tankRoom', 'trailSign', 'wayInSign']) expect(lettered, name).toContain(name);
    expect(models.flatMap(({ name, group }) => wrong(name, group).map((f) => `${name}: ${f}`))).toEqual([]);
  });

  it('on the two-faced list only what is still two-faced, so an entry goes when its sign does', () => {
    const words = new Set(models.flatMap(({ group }) => letteredTwice(group).map(word)));
    for (const [which, why] of TWO_FACED) expect([...words].some((w) => which.test(w)), why).toBe(true);
  });

  it("letters Amy's board and her gate plates on their fronts, with timber behind", () => {
    const { group } = models.find((m) => m.name === 'coneCourse');
    const faces = letteredFaces(group).filter((f) => !/^(START|FINISH)$/.test(f.word)); // (the banners are cloth, with a back of their own: coneCourse.test.js)
    expect(new Set(faces.map((f) => f.word))).toEqual(new Set(['1', '2', '3', '4', '5', '6', "Amy's course", 'START, gates 1 to 6 in order, FINISH', 'Cone down 2 s, gate missed 5 s']));
    for (const f of faces) {
      const behind = new THREE.Raycaster(f.centre.clone().addScaledVector(f.normal, -0.2), f.normal.clone(), 0, 0.19);
      const hit = behind.intersectObject(group, true)[0];
      expect(hit?.object.material.name, f.word).toMatch(/timber/);
    }
  });

  it("letters the collection point's board whole, all three of its lines on its front", () => {
    const { group } = models.find((m) => m.name === 'tankRoom');
    expect(new Set(letteredFaces(group).map((f) => f.word))).toEqual(new Set(['MILK', 'COLLECTION', 'POINT']));
  });

  it("on the quads' number plates, whatever the body they are on", async () => {
    const { buildQuadModel, BODY_STYLES } = await import('../src/vehicle/quadModel.ts');
    let plates = 0;
    for (const style of BODY_STYLES) {
      const model = buildQuadModel({ style, plateNumber: '7' });
      const number = (w) => w === '7' || w === '22'; // (the race body's own is 22)
      plates += letteredFaces(model).filter((f) => number(f.word)).length;
      expect(letteredTwice(model).filter((f) => number(word(f))), style).toEqual([]);
    }
    expect(plates).toBeGreaterThan(0);
  });

  it("on Jess's L plates: the L is on the front of the card, and its back and edges are one plain spot of it", async () => {
    const { buildLPlate } = await import('../src/vehicle/lPlateModel.ts');
    const card = buildLPlate().children[0];
    expect(card.material.side).toBe(THREE.FrontSide);
    const { uv, normal } = card.geometry.attributes;
    const spots = (front) => new Set(Array.from({ length: uv.count }, (_, i) => i).filter((i) => (normal.getZ(i) > 0.99) === front).map((i) => `${uv.getX(i).toFixed(3)},${uv.getY(i).toFixed(3)}`));
    expect(spots(true).size).toBe(4);
    expect([...spots(false)]).toEqual(['0.050,0.050']);
  });
});
