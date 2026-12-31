// What the rolling road's tuner looks like, in one place (#1507), as the neighbour's is (neighbourLook.js): her height, her hair and her uniform, the
// Hargreave Rolling Road's in the slate and cream of the signboard on the trailer (rollingRoadModel.ts `signMaterial`). Her hair is a colour and a
// style no other woman on the farm has (Amy fair, Jess black, Bev copper in a high ponytail, the neighbour grey and loose), and she stands taller than
// any of them, so she is never taken for Amy.

/** The tuner: her height in metres, her hair and its band. */
// Her hair's paint is written dark, as the body's bands are (outfit.js `recolourTexture`): this reads as a mid chestnut brown, browner than Bev's copper.
export const TUNER = { height: 1.74, hair: '#9a7f6c', band: '#151515' };

/** The firm's colours, from the trailer's signboard. */
export const HARGREAVE = { slate: '#26333d', cream: '#e6dfc6', name: 'HARGREAVE' };

/** When she puts her softshell on over the polo: below this many °C, or in rain. */
export const SOFTSHELL_BELOW = 10;

// Her work trousers' paint on the body (its bands are written dark: this reads as a dark grey, outfit.js `recolourTexture`), and the cloth of their knee
// pockets as it is seen, to match it.
const TROUSERS_PAINT = '#7e8186';
const TROUSERS_CLOTH = '#464a50'; // a shade lighter than the legs, so the pockets' edges show
const BOOTS = '#161616';

/** A work polo's short placket with three buttons (the girls' runs past the bust with five, polo.js POLO): the top one on the collar's stand. */
export const WORK_POLO = { placketLength: 0.125, placketPastBust: null, buttons: [-0.005, 0.048, 0.1] };

/**
 * What she has on today, for the weather ({ temperature, rain }): the firm's slate polo with HARGREAVE on the chest in cream, dark grey work trousers with
 * knee pockets and black safety boots, and the slate softshell zipped up over the polo, the name on it too, when it is cold or wet. Her hair always tied
 * back low at the nape for work. `wears` names the layers for the panel and the tests.
 */
function outfitFor({ temperature = 12, rain = 0 }: { temperature?: number, rain?: number }) {
  const softshell = temperature < SOFTSHELL_BELOW || rain > 0.1;
  const outfit = {
    colors: { hair: TUNER.hair, shirt: HARGREAVE.slate, shoes: '#1d1d1f', trousers: TROUSERS_PAINT },
    polo: HARGREAVE.slate,
    logo: { text: HARGREAVE.name, thread: HARGREAVE.cream },
    poloCut: WORK_POLO,
    style: { kind: 'polo', ponytail: true, low: true, band: TUNER.band },
    kneePockets: TROUSERS_CLOTH,
    boots: BOOTS,
    ...(softshell ? { softshell: HARGREAVE.slate } : {}),
  };
  return { outfit, wears: ['polo', ...(softshell ? ['softshell'] : []), 'trousers', 'boots'] };
}

/** What she has on, and the names of its layers: see `tunerOutfit`. */
export type TunerOutfit = ReturnType<typeof outfitFor>;

/** What she has on today for the weather, as `outfitFor` above says. */
export function tunerOutfit(weather: { temperature?: number, rain?: number } = {}): TunerOutfit {
  return outfitFor(weather);
}

/** Weather for each uniform she has, one of each (#1557): she is dressed in both behind the start card, so neither is fitted as she sets off. */
export function tunerWeathers(): { temperature: number, rain: number }[] {
  return [SOFTSHELL_BELOW, SOFTSHELL_BELOW - 1].map((temperature) => ({ temperature, rain: 0 }));
}
