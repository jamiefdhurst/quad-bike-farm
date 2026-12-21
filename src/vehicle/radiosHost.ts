// The radios in the Tor and the Crag and the girls' cars (#1890, from game.ts): their sound and tuning made in Game.load, and what the panel and
// the console do with them (every set on or off, what a set is playing, music added from a folder). What the girls do about the one they are
// sat by is npc/radiosFeature.ts; the set itself is vehicle/radio.ts. Tested on a stand-in game in tests/animalsLoadParts.test.js.

import { registerTuning, TUNE } from '../core/tuning.ts';
import { RadioAudio, type RadioHub } from '../audio/radioAudio.ts';
import { stream } from '../core/random.ts';
import { STATION_PARAMS, STATION_PARAM_RANGES, stationById } from '../audio/radioStation.ts';
import { pickMusicFiles } from '../audio/pickMusic.ts';
import { RADIO_PARAMS, RADIO_PARAM_RANGES } from './radio.ts';

/** A vehicle with a radio, as these read it (null on one without, which none of these is asked about). */
interface RadioUnit { quad: { radio: { station: string, set(on: boolean): void } | null } }

/** The set a vehicle asked about has: the JavaScript threw reading one without, as this does, naming it. */
function radioOf(unit: RadioUnit): { station: string, set(on: boolean): void } {
  if (!unit.quad.radio) throw new TypeError('a vehicle with no radio');
  return unit.quad.radio;
}
/** What is on a station now (audio/radioAudio.ts nowPlaying). */
interface NowPlaying { kind: string; title: string; left: number }

/** The game as its radios are made and switched. */
export interface RadiosGame {
  audioHub: RadioHub;
  seed: number;
  radioAudio?: { p: object, nowPlaying(station: string): NowPlaying | null, addMusic(station: string, files: File[]): Promise<number> };
  hud: { toast(text: string, seconds?: number): void };
  radioUnits(): RadioUnit[];
}

/** The radios' sound and their three groups in the Tune tab. */
export function setUpRadios(game: RadiosGame): void {
  const audio = new RadioAudio(game.audioHub, stream(game.seed, 'radioCrackle'));
  game.radioAudio = audio;
  registerTuning(TUNE.world, 'Radio', RADIO_PARAMS, RADIO_PARAM_RANGES);
  registerTuning(TUNE.world, 'Radio: stations', STATION_PARAMS, STATION_PARAM_RANGES);
  registerTuning(TUNE.world, 'Radio: sound', audio.p, { volume: [0, 1.5, 0.01], crackleRate: [0, 30, 0.5] });
}

/** Switches every radio on or off together (the debug panel and the console). */
export function setAllRadios(game: RadiosGame, on: boolean): void {
  for (const u of game.radioUnits()) radioOf(u).set(on);
}

/** What a set is playing, for the debug panel and the console: its station, and what is on it. */
export function describeRadioStation(game: RadiosGame, unit: RadioUnit): string {
  const radio = radioOf(unit);
  const now = game.radioAudio?.nowPlaying(radio.station) ?? null;
  const what = !now ? 'nothing yet' : now.kind === 'music' ? `a song, ${now.title}` : now.kind === 'silence' ? 'nothing yet' : `${now.kind}, ${now.title}`;
  return `${stationById(radio.station).name}: ${what}${now ? ` (${Math.round(now.left)} s left)` : ''}`;
}

/** Asks for a folder of music and adds it to the station this set is tuned to, for the rest of the session. Resolves to what happened. */
export async function addRadioMusic(game: RadiosGame, unit: RadioUnit): Promise<string> {
  const station = radioOf(unit).station;
  const files = await pickMusicFiles();
  if (!files.length) return 'no music chosen';
  const added = (await game.radioAudio?.addMusic(station, files)) ?? 0;
  const text = added ? `${added} song${added === 1 ? '' : 's'} added to ${stationById(station).name}` : 'none of those could be played';
  game.hud.toast(text, 3);
  return text;
}
