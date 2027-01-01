import { describe, it, expect } from 'vitest';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { LAYOUT } from '../src/world/layout.ts';
import { createQuarry, dealtLayout } from '../src/world/quarry.ts';
import { pitHeard } from '../src/world/pitBed.ts';
import { createWoods } from '../src/world/woods.ts';
import { woodsHeard } from '../src/world/woodsBed.ts';
import { createBrook } from '../src/world/brook.ts';
import { villageSpots, villageHeard } from '../src/world/villageBed.ts';
import { villageSoundPlaces } from '../src/console/gameHost.ts';
import { PitAudio } from '../src/audio/pitAudio.ts';
import { WoodsAudio } from '../src/audio/woodsAudio.ts';
import { VillageAudio } from '../src/audio/villageAudio.ts';
import { stream } from '../src/core/random.ts';
import { recordingHub } from './helpers/fakeAudioHub.js';

// Each place's sound is heard as it was before it became settings for the sound kit (#1896): the pit, the wood and the village are played at
// six times of day and weathers, from spots across each, through a stand-in hub that writes down every node, value and connection. The gain
// targets of the first frame are held as numbers, and the whole run (frames a few seconds apart, so the calls come due) as one number for its
// graph of nodes, whatever order they were made in.
// The expected file was written from the code before the move (RECORD_PLACE_LEVELS=1), so a change of sound shows as a change of number.

const EXPECTED = resolve(import.meta.dirname, 'fixtures/placeLevels.json');

const TIMES = {
  dawn: { hour: 6, darkness: 0.5, wind: 0.1, month: 3, rain: 0 },
  noon: { hour: 12, darkness: 0, wind: 0.3, month: 6, rain: 0 },
  autumnDusk: { hour: 18, darkness: 0.6, wind: 0.8, month: 9, rain: 0, autumn: true, speed: 4 },
  wetNight: { hour: 23, darkness: 1, wind: 0.5, month: 0, rain: 1 },
  showers: { hour: 14, darkness: 0.1, wind: 0.4, month: 4, rain: 0.6, speed: 8 },
  gale: { hour: 16, darkness: 0.2, wind: 1, month: 11, rain: 0.2 },
};

// The pit's plant where it was first dealt (`was`), as the levels were recorded: one in the climb's way is moved now (after #1591), and its tin and the
// cabin's door with it, which is a change of place and not of sound.
const asFirstDealt = (q) => createQuarry({ ...LAYOUT, quarry: { ...LAYOUT.quarry, pit: { ...q.was.pit, was: undefined } } });
const quarry = [1, 3, 77, 1234, 9001].map((seed) => asFirstDealt(createQuarry(dealtLayout(LAYOUT, seed)))).find((q) => q.pit.plant);
const woods = createWoods(LAYOUT);
const spots = villageSpots(LAYOUT, createBrook(LAYOUT));
const places = villageSoundPlaces(spots);

const pit = quarry.pit;
const PLACES = {
  pit: {
    make: (hub) => new PitAudio(hub, stream(1, 'placeLevels')),
    spots: [{ x: pit.x, z: pit.z }, { x: pit.pond.x, z: pit.pond.z }, pit.plant, { x: quarry.gate.x + quarry.gate.inward[0] * 6, z: quarry.gate.z + quarry.gate.inward[1] * 6 }],
    heard: (p, s) => pitHeard(quarry, p.x, p.z, s),
    volume: 0.07,
  },
  wood: {
    make: (hub) => new WoodsAudio(hub, stream(1, 'placeLevels')),
    spots: [{ x: woods.pond.x + woods.pond.rx + 20, z: woods.pond.z }, { x: woods.pond.x + woods.pond.rx + 1, z: woods.pond.z }, { x: woods.gate.x, z: woods.gate.z ?? woods.rect.maxZ }],
    heard: (p, s) => woodsHeard(woods, p.x, p.z, s),
    volume: 0.06,
  },
  village: {
    make: (hub) => new VillageAudio(hub, stream(1, 'placeLevels')),
    spots: Object.values(places),
    heard: (p, s) => villageHeard(spots, p.x, p.z, s),
    volume: 0.06,
  },
};

/** One place at one time: the first frame's gain targets at each spot, and the graph a minute's frames walking its spots makes. */
function play(place, state) {
  const { hub, ctx, targets, nodes, graph } = recordingHub();
  const a = place.make(hub);
  const first = {};
  place.spots.forEach((p, i) => {
    targets.length = 0;
    a.update(place.heard(p, state), place.volume);
    first[i] = targets.map(([v, tau]) => [v, tau]);
  });
  for (let frame = 0; frame < 60; frame++) {
    ctx.currentTime += 2.5 + (frame % 7) * 1.3;
    a.update(place.heard(place.spots[frame % place.spots.length], state), place.volume);
  }
  return { first, run: graph(), nodes: nodes.length };
}

const now = () => Object.fromEntries(Object.entries(PLACES).map(([name, place]) => [name, Object.fromEntries(Object.entries(TIMES).map(([t, s]) => [t, play(place, s)]))]));

describe('each place sounds as it did before the sound kit (#1896)', () => {
  const got = now();
  if (process.env.RECORD_PLACE_LEVELS) writeFileSync(EXPECTED, `${JSON.stringify(got, null, 1)}\n`);
  const want = existsSync(EXPECTED) ? JSON.parse(readFileSync(EXPECTED, 'utf8')) : {};

  it.each(Object.keys(PLACES).flatMap((p) => Object.keys(TIMES).map((t) => [p, t])))('%s at %s', (p, t) => {
    expect(want[p]?.[t], `no levels recorded for ${p} at ${t}`).toBeTruthy();
    const g = got[p][t];
    const w = want[p][t];
    for (const [i, levels] of Object.entries(w.first)) {
      expect(g.first[i].length, `${p} ${t} spot ${i}: how many levels`).toBe(levels.length);
      levels.forEach(([v, tau], k) => {
        expect(g.first[i][k][0], `${p} ${t} spot ${i} level ${k}`).toBeCloseTo(v, 9);
        expect(g.first[i][k][1], `${p} ${t} spot ${i} level ${k}'s smoothing`).toBeCloseTo(tau, 9);
      });
    }
    // Some level is heard at each time, so the place is played and not left silent by a mistake both runs share.
    expect(Object.values(w.first).flat().some(([v]) => v > 0), `${p} at ${t} is silent`).toBe(true);
    expect(g.nodes, `${p} at ${t}: how many nodes a minute's play makes`).toBe(w.nodes);
    expect(g.run, `${p} at ${t}: every node, value and connection of a minute's play`).toBe(w.run);
  });
});
