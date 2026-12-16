// Every sound, loaded behind the loading screen at the end of Game.load (#1890, from game.js) so the game never starts silent: the engine worklet
// and its recorded banks, the ride sounds and both girls' voices. The context starts suspended (no click yet); clicking to play only switches it
// on (AudioHub.unlock). Tested on a stand-in game in tests/animalsLoadParts.test.js.

import { startBanks } from './bankWant.ts';
import { rideBuffers, type RideHub } from './rideAudio.ts';

interface At { x: number; y: number; z: number }

/** The game as its sounds are loaded: the hub, where you sit, the vehicles and the girls. */
export interface SoundsGame {
  audioHub: RideHub & { prepare(onBank: () => void, names: string[]): Promise<unknown> | null | undefined };
  player: { position: At, vehicle?: { unit?: { quad: { position: At } } } | null };
  units: { spec: { audio?: { recBank?: string } }, quad: { position: At, engine: { state: string } } }[];
  companions: { sounds: { ensure(): void, loading: unknown } }[];
}

/** Loads them all, saying how far it has got with `report`. Resolves at once with no Web Audio in the browser. */
export async function loadSounds(game: SoundsGame, report: (text: string) => void): Promise<void> {
  const hub = game.audioHub;
  const jobs: unknown[] = [];
  let done = 0;
  // Only the banks of the running engines and the vehicles near where you start load now, measured from your seat (you start sat in your
  // car, not at the spawn); the rest load when their engines are used or you come near (bankWant.js, #1429).
  const from = game.player.vehicle?.unit?.quad.position ?? game.player.position;
  const names: string[] = startBanks(game.units.map((u) => ({ audioBank: u.spec.audio?.recBank ?? 'engine-bank', at: u.quad.position, running: u.quad.engine.state !== 'off' })), from);
  const total = names.length + game.companions.length + 1; // the engine banks, each girl's voice, the ride sounds
  const tick = (): void => report(`Loading sounds… ${done}/${total}`);
  const engine = hub.prepare(() => {
    done++;
    tick();
  }, names);
  if (!engine) return; // no Web Audio in this browser
  await engine;
  for (const c of game.companions) {
    c.sounds.ensure();
    jobs.push(c.sounds.loading);
  }
  const ride: { loading?: unknown } = rideBuffers(hub);
  jobs.push(ride.loading);
  tick();
  await Promise.all(jobs.map((job) => Promise.resolve(job).then(() => {
    done++;
    tick();
  })));
}
