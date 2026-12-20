// Old saves keep loading (#219, was TODO 328): a fixture save from each SAVE_VERSION in tests/fixtures/saves/, loaded into today's code
// without losing anything. Raising SAVE_VERSION fails the first test until the new version's fixture (a real save, copied with `save copy`) is added.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { SAVE_KEY, SAVE_VERSION, readSave, openFarm, validSave, fleetFromSave, migrateSave } from '../src/farm/farmSave.ts';
import { captureVehicle, restoreVehicle, overnight, captureGirls, restoreGirls } from '../src/farm/farmState.ts';
import { MotWear } from '../src/farm/mot.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { FuelSystem } from '../src/vehicle/fuelSystem.ts';
import { Sump } from '../src/vehicle/sump.ts';
import { TyreSet, newTyres } from '../src/vehicle/tyres.ts';
import { AirFilter } from '../src/vehicle/airFilter.ts';
import { QuirkSet } from '../src/vehicle/quirks.ts';
import { Favour } from '../src/npc/favour.ts';
import { QuadCare } from '../src/npc/quadCare.ts';
import { FallingOut } from '../src/npc/fallingOut.ts';
import { Skills } from '../src/npc/skills.ts';
import { Romance } from '../src/npc/romance.ts';
import { Lessons } from '../src/npc/lessons.ts';
import { Achievements } from '../src/achievements/achievements.ts';
import { Discoveries } from '../src/achievements/discoveries.ts';
import { Records } from '../src/world/records.ts';
import { Challenges } from '../src/world/challenges.ts';
import { Shed } from '../src/farm/shed.ts';
import { Market } from '../src/farm/classifieds.ts';
import { Spares } from '../src/workshop/spares.ts';
import { Generator } from '../src/items/generator.ts';
import { LostThings } from '../src/items/lostThings.ts';
import { Logbook } from '../src/workshop/logbook.ts';
import { PhotoWall } from '../src/photos/photos.ts';
import { ShowKeeper } from '../src/farm/showDay.ts';
import { RoadLog } from '../src/farm/rollingRoad.ts';
import { MotLog } from '../src/farm/mot.ts';
import { readSource } from '../tools/sourceFiles.mjs';
import { stream } from '../src/core/random.ts';

const DIR = new URL('./fixtures/saves/', import.meta.url);
const fixtures = readdirSync(DIR)
  .filter((f) => /^v\d+\.json$/.test(f))
  .map((f) => ({ version: Number(f.slice(1, -5)), save: JSON.parse(readFileSync(new URL(f, DIR), 'utf8')) }));

/** A stand-in for localStorage holding one save. */
function storageWith(save) {
  return { getItem: (k) => (k === SAVE_KEY ? JSON.stringify(save) : null), setItem() {}, removeItem() {} };
}

function unit() {
  return {
    dealtIdle: 1450,
    engine: new EngineModel({ strokes: 2 }, { random: stream(1, 'test') }),
    quad: {
      usage: { hours: 0, odoMiles: 0 },
      faults: new Faults(undefined, stream(1, 'test')),
      fuel: new FuelSystem({ tankCapacity: 10, bowlCapacity: 0.1, startLitres: 1, reserveLitres: 1, startOil: 0 }),
      sump: new Sump({ level: 0.5 }),
      tyres: new TyreSet(newTyres(4)),
      filter: new AirFilter(),
      quirks: new QuirkSet([], undefined, stream(1, 'test')),
      motWear: new MotWear(),
    },
    mud: { state: { body: 0, wheels: 0, wet: 0, washed: 0 } },
  };
}

/** The top-level keys the game's captureFarm writes (farm/farmKeeper.ts, #1890), read from the source so a new one can't be added without a fixture to show it. */
function capturedKeys() {
  const src = readSource('src/farm/farmKeeper.ts');
  const body = src.slice(src.indexOf('  captureFarm() {'));
  const ret = body.slice(body.indexOf('    return {'), body.indexOf('\n    };'));
  return [...ret.matchAll(/^ {6}(\w+):/gm)].map((m) => m[1]);
}

describe('old saves keep loading', () => {
  it('has a fixture for every save version, and the oldest is 1', () => {
    expect(fixtures.map((f) => f.version).sort((a, b) => a - b)).toEqual(Array.from({ length: SAVE_VERSION }, (_, i) => i + 1));
    for (const f of fixtures) expect(f.save.version).toBe(f.version);
  });

  for (const { version, save: raw } of fixtures) {
    const save = migrateSave(raw); // what the game reads it as: a version 1 save under the ids of today, a later one as it is
    describe(`a version ${version} save`, () => {
      it('is accepted and continues on the day after', () => {
        expect(validSave(raw)).toBe(true);
        expect(readSave(storageWith(raw))).toEqual(save);
        const farm = openFarm({ storage: storageWith(raw) });
        expect(farm).toMatchObject({ continuing: true, day: raw.day + 1, farmSeed: raw.farmSeed });
      });

      it('has every key the game saves today (so the fixture is a whole save)', () => {
        for (const key of capturedKeys()) expect(save, `${key} is missing from the fixture`).toHaveProperty(key);
      });

      it('still deals the saved fleet', () => {
        const specs = save.fleet.map((id) => ({ id }));
        expect(fleetFromSave(save.fleet, specs)?.map((s) => s.id)).toEqual(save.fleet);
      });

      it('loads a fault added since the save was made as none (the exhaust blow, #211)', () => {
        for (const saved of Object.values(save.vehicles)) {
          const u = unit();
          restoreVehicle(u, overnight(saved));
          expect(u.quad.faults.has('exhaustBlow')).toBe(false);
          expect(u.quad.faults.exhaustBlow).toBe(0);
        }
      });

      it('loads a quad saved before plastics cracked with none cracked and none tied (#144)', () => {
        for (const saved of Object.values(save.vehicles)) {
          const u = unit();
          restoreVehicle(u, overnight(saved));
          expect([u.quad.faults.has('plastic'), u.quad.faults.plasticPiece, u.quad.faults.kept.tied]).toEqual([false, -1, 0]);
        }
      });

      it('keeps what each vehicle kept', () => {
        for (const saved of Object.values(save.vehicles)) {
          const u = unit();
          restoreVehicle(u, overnight(saved));
          const back = captureVehicle(u, {});
          expect(back.hours).toBe(saved.hours);
          expect(back.odo).toBe(saved.odo);
          expect(back.fuel.litres).toBe(saved.fuel.litres);
          // Exactly what was saved, bar the faults added since (the exhaust blow and the cracked plastic load at none: see the test above).
          const was = JSON.parse(JSON.stringify(back.faults));
          for (const kind of ['exhaustBlow', 'plastic']) for (const field of ['levels', 'started', 'caps']) if (!(field in saved.faults) || !(kind in saved.faults[field])) delete was[field]?.[kind];
          if (!('plasticPiece' in saved.faults)) delete was.plasticPiece; // (#144: which plastic is cracked, and the ties in `kept`, load as none)
          if (saved.faults.kept && !('tied' in saved.faults.kept)) delete was.kept.tied;
          expect(was).toEqual(saved.faults);
          expect(back.tyres).toEqual(saved.tyres);
          expect(back.engine.wear).toBe(saved.engine.wear);
        }
      });

      it('keeps what the girls kept', () => {
        const ids = ['amy', 'jess'];
        const host = { favour: new Favour(ids), fallingOut: new FallingOut(ids), skills: new Skills(ids), romance: new Romance(ids), lessons: new Lessons(), quadCare: new QuadCare(ids) };
        restoreGirls(host, save.girls, { favourKept: 1, memoryKept: 1, frictionKept: 1, frictionFallenOut: 6 });
        const back = captureGirls(host);
        expect(back.favour).toEqual(save.girls.favour);
        expect(back.skills).toEqual(save.girls.skills);
        expect(back.romance).toEqual(save.girls.romance);
      });

      it('keeps the lists, records and stock', () => {
        const ach = new Achievements();
        ach.restore(save.bucket);
        expect(ach.toJSON()).toEqual(save.bucket);

        const disc = new Discoveries();
        disc.restore(save.learnt);
        expect(disc.toJSON()).toEqual(save.learnt);

        const rec = new Records();
        rec.restore(save.records);
        expect(rec.toJSON()).toEqual(save.records);

        const ch = new Challenges();
        ch.restore(save.challenges);
        expect(ch.toJSON()).toEqual(save.challenges);

        const shed = new Shed();
        shed.restore(save.shed);
        expect(shed.toJSON()).toEqual(save.shed);

        const market = new Market();
        market.restore(save.market);
        expect(market.toJSON()).toEqual(save.market);

        const spares = new Spares(undefined, stream(1, 'test'));
        spares.restore(save.spares);
        for (const [kind, n] of Object.entries(save.spares.counts)) expect(spares.count(kind)).toBe(n);
        expect(spares.toJSON().ordered).toMatchObject(save.spares.ordered);

        const gen = new Generator(undefined, stream(1, 'test'));
        gen.restore(save.generator);
        expect(gen.toJSON()).toEqual(save.generator);

        const lost = new LostThings(undefined, stream(1, 'test'));
        lost.restore(save.lostThings);
        expect(lost.toJSON()).toEqual(save.lostThings);

        const book = new Logbook();
        book.restore(save.logbook);
        expect(book.toJSON().map((e) => e.text)).toEqual(save.logbook.map((e) => e.text));

        const shows = new ShowKeeper();
        shows.restore(save.shows);
        expect(shows.toJSON()).toEqual(save.shows);

        const road = new RoadLog();
        road.restore(save.road);
        expect(road.toJSON()).toEqual(save.road);

        const mot = new MotLog();
        mot.restore(save.mot);
        expect(mot.toJSON()).toMatchObject({ last: save.mot.last, certificate: save.mot.certificate });

        const wall = new PhotoWall();
        wall.restore(save.photos);
        expect(wall.toJSON()).toMatchObject(save.photos);
      });
    });
  }
});
