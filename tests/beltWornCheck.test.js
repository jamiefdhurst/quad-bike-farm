import { describe, it, expect, beforeAll } from 'vitest';
import { cars, sit, herSurfaces, inside } from './helpers/beltWorn.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { dress } from './helpers/clothesThrough.js';

// The test for the girls' worn belts (#305) itself: it fails the belt as the car builds it and one laid over her then pushed into her;
// and a belt is laid over a girl again only when she or what she has on changes.

describe('the worn belt test', () => {
  let rig;
  let belt;
  beforeAll(async () => {
    const [{ model }] = await cars();
    const { OUTFITS } = await import('../src/npc/outfit.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    [{ rig }] = await buildAllGirls({ paint: true, only: 'amy' });
    await dress(rig, OUTFITS[CHARACTERS.find((c) => c.id === 'amy').params.outfit], 'polo');
    await sit(rig, model, 'left');
    belt = model.getObjectByName('belt_left');
  }, 60000);

  it('fails the belt as the car builds it, run through her, and passes it laid over her', async () => {
    const { fitBeltTo } = await import('../src/npc/beltSurface.js');
    const surfs = await herSurfaces(rig, belt);
    expect(inside(belt, surfs.solid).length).toBeGreaterThan(20);
    belt.userData.fittedTo = null;
    fitBeltTo(belt, rig, {});
    expect(inside(belt, surfs.solid)).toEqual([]);
  }, 60000);

  it('fails a laid belt pushed 2 cm back into her', async () => {
    const { fitBeltTo } = await import('../src/npc/beltSurface.js');
    belt.userData.fittedTo = null;
    fitBeltTo(belt, rig, {});
    const web = belt.getObjectByName('beltWorn');
    web.geometry.translate(0, 0, -0.02);
    const deep = inside(belt, (await herSurfaces(rig, belt)).solid);
    web.geometry.translate(0, 0, 0.02);
    expect(deep.length).toBeGreaterThan(0);
  }, 60000);

  it('lays it again only for someone else, other clothes or her hood', async () => {
    const { fitBeltTo } = await import('../src/npc/beltSurface.js');
    const outfit = {};
    belt.userData.fittedTo = null;
    expect(fitBeltTo(belt, rig, outfit)).toBe(true);
    expect(fitBeltTo(belt, rig, outfit)).toBe(false);
    expect(fitBeltTo(belt, rig, {})).toBe(true); // a layer on or off makes her outfit a new one
    rig.hoodIsUp = true;
    expect(fitBeltTo(belt, rig, belt.userData.fittedTo.outfit)).toBe(true);
    rig.hoodIsUp = false;
    expect(fitBeltTo({ userData: {} }, rig, outfit)).toBe(false); // a belt with no seat's run (the UTV's) is left as it is
  }, 60000);
});

describe('a belt a girl wore, once she has gone', () => {
  it('goes back to the seat\'s own shape, for you or nobody', async () => {
    const [{ model }] = await cars();
    const { fitBeltTo, fitGirlsBelts } = await import('../src/npc/beltSurface.js');
    const { poseUtvBelts } = await import('../src/vehicle/utvModel.js');
    const [{ rig }] = await buildAllGirls({ paint: true, only: 'jess' });
    const stand = await sit(rig, model, 'rearRight');
    const belt = model.getObjectByName('belt_rearRight');
    const asBuilt = [...belt.getObjectByName('beltWorn').geometry.attributes.position.array];
    belt.userData.fittedTo = null;
    fitBeltTo(belt, rig, {});
    expect([...belt.getObjectByName('beltWorn').geometry.attributes.position.array]).not.toEqual(asBuilt);
    stand();
    poseUtvBelts(model, { rearRight: true }); // you, belted in where she sat
    fitGirlsBelts({ model, belts: { worn: () => ({ rearRight: true }) } }, {});
    expect([...belt.getObjectByName('beltWorn').geometry.attributes.position.array]).toEqual(asBuilt);
    expect(belt.userData.fittedTo).toBeNull();
  }, 60000);
});

describe('who is sat where, and laying their belts', () => {
  const girl = (state, extra) => ({ fsm: { is: (s) => s === state }, rig: {}, outfit: {}, ...extra });

  it('finds a girl at the wheel driving it and one sat in a seat of its mount, only in belted seats', async () => {
    const { girlsSeated } = await import('../src/npc/beltSurface.js');
    const q = {};
    const mount = {};
    const amy = girl('driving', { quad: q });
    const jess = girl('onTrailer', { trailer: mount, traSlot: { name: 'rearLeft' } });
    const away = girl('onTrailer', { trailer: {}, traSlot: { name: 'left' } }); // in another vehicle's seat
    const bed = girl('onTrailer', { trailer: mount, traSlot: { name: 'bed' } }); // no belt there
    expect(girlsSeated(q, mount, [amy, jess, away, bed], { driver: null, left: null, rearLeft: null })).toEqual({ driver: amy, rearLeft: jess });
  });

  it('lays only the belts that are on, of seats with a girl in them', async () => {
    const { fitGirlsBelts } = await import('../src/npc/beltSurface.js');
    const asked = [];
    const belt = (seat) => ({ userData: { beltRun: null, seat }, getObjectByName: () => null });
    const groups = { driver: belt('driver'), left: belt('left') };
    const q = {
      belts: { worn: () => ({ driver: true, left: false }) },
      model: { userData: { belts: Object.fromEntries(Object.entries(groups).map(([s, g]) => [s, { worn: { parent: g } }])) } },
    };
    // A belt with no seat's run is left alone, so watch which are looked at through their userData.
    for (const g of Object.values(groups)) Object.defineProperty(g.userData, 'beltRun', { get: () => (asked.push(g.userData.seat), null) });
    fitGirlsBelts(q, { driver: girl('driving'), left: girl('onTrailer') });
    expect(asked).toEqual(['driver']);
  });
});
