// The console tree's branches for Amy and Jess, each by name, and what the two do together. A file for each area (#1886); gameTree.ts puts
// them together.

import type { Companion } from '../../npc/companion.ts';
import { describeGait } from '../../npc/groundGait.ts';
import { describeWalkProgress } from '../../npc/walkStuck.ts';
import { NEEDS, NEED_LABELS, type NeedName } from '../../npc/needs.ts';
import { describeMind, OFFER_KINDS } from '../../npc/chooser.ts';
import { describeLift } from '../../npc/farWalk.ts';
import { REMEMBERED_KINDS } from '../../npc/memory.ts';
import { describeStance, type RidingStance } from '../../npc/ridingStance.ts';
import { ridingNow } from '../../npc/ridingPose.ts';
import { describeShoulderLook, type ShoulderLook } from '../../npc/shoulderLook.ts';
import type { TruthOf } from '../../npc/quadOpinion.ts';
import { describeArmSignal } from '../../npc/girlControls.ts';
import { AGENDA_IDS } from '../../npc/agenda.ts';
import { FACE_PICKS, pickFace } from '../../npc/faceExpression.ts';
import { GAZE_HOLDS, describeGaze } from '../../npc/eyeGaze.ts';
import { group, type Tree, type GroupNode } from '../shell.ts';
import { getTuningGroups } from '../../core/tuning.ts';
import type { TreeContext } from './context.ts';
import { completeStyle, outfitsFor, shirtButtonsUndone, withShirtButtons, CARDIGAN_COLOURS, CARDIGAN_UNDER, RUGBY_PICKS, rugbyPick } from '../../npc/outfits.ts';
import { describeFitting } from '../../npc/outfit.ts';
import { HAT_COLOURS, GLOVE_COLOURS, HAIR_BAND_COLOURS, picks, pickName } from '../../npc/accessories.ts';
import { BOTTOM_KINDS, SOCK_COLOURS, DUNGAREE_COLOURS, bottomsOf, withDungarees } from '../../npc/bottoms.ts';
import { GILET_COLOURS, QUILTS } from '../../npc/gilet.ts';
import { suitColour } from '../../npc/overalls.ts';
import { clothWindText } from '../../npc/clothWind.ts';
import { num, ro, flag, text, choice } from './values.ts';
import { needs } from '../../core/needs.ts';

type Describes = { describe(): unknown };
type DescribesGirl = { describe(id: string): unknown };

/** A girl as her branch reads her: the companion, and what the game and her hosts put on her from outside the class. */
export type TreeGirl = Companion & {
  character: { id: string, outfitOdds?: object };
  needs: Record<NeedName, number>;
  memory: { feel: Record<string, number> };
  lift?: unknown;
  reactingText: unknown;
  controlsText(): unknown;
  gestureText(): unknown;
  lowLookText(): unknown;
  donText(): unknown;
  waitingText(): unknown;
  ridingStance?: RidingStance | null;
  shoulderLook?: ShoulderLook;
  shiverNow?: number;
  rig: { bodyShake: { bustCm: number }, clothWind: unknown };
};

// The npc modules' lists, read by a name the console was given.
const NEED_LABEL: Record<string, string> = NEED_LABELS;
const OFFER: Record<string, { label: string } | undefined> = OFFER_KINDS;
const offerLabel = (k: string): string => OFFER[k]?.label ?? k;
/** The colour a pick's name stands for, from `picks` of its list (`none` is null). */
const colourOf = (list: Parameters<typeof picks>[0], name: string): string | null | undefined => {
  const all: Record<string, string | null | undefined> = picks(list);
  return all[name];
};

/** The game as the girls' branches read it. */
export interface GirlsTreeGame {
  companions: TreeGirl[];
  strengthIds(): string[];
  strengthTruth: TruthOf;
  headgear: DescribesGirl;
  coats: DescribesGirl;
  layers: { describeJumper(id: string): unknown, setSleeves(id: string, up: boolean): unknown };
  practising: DescribesGirl;
  pairState(id: string): unknown;
  askAlongState(id: string): unknown;
  quadCare: { care: Record<string, number> };
  favour: { scores: Record<string, number>, standing(id: string): number, mood(id: string): unknown, lock(id: string, score: number): unknown, unlock(id: string): unknown };
  romance: { girls: Record<string, { visits: number, locked: boolean }>, p: { lockScore: number } };
  skills: { levels: Record<string, object>, level(id: string, skill: string): number, set(id: string, skill: string, v: number): unknown };
  drivingTest: { describe(day: number): unknown };
  farm: { day: number };
  lessons: { passed: Record<string, Iterable<string> | undefined> }; // one for each girl
  girlsAuto: boolean;
  setGirlsAuto(on: boolean): unknown;
  dares: Describes;
  girlBench: Describes;
  mindsHost: { girlShed: { shed: Describes }, moverWatch: { watch: Describes } };
  phoneCalls: Describes;
  describeCars(): unknown;
  describeArrival(): unknown;
  workLight: Describes;
  trailerGuide: Describes;
}

export function girlsBranches({ g, where, valuesOf }: Pick<TreeContext<GirlsTreeGame>, 'g' | 'where' | 'valuesOf'>): { girls: GroupNode, gAll: GroupNode } {
  const girl = (id: string): GroupNode => {
    const c = (): TreeGirl => {
      const found = g.companions.find((o) => o.character.id === id);
      if (!found) throw new TypeError(`no girl "${id}" on this farm`);
      return found;
    };
    return group(() => ({
      state: text(() => c().state),
      free: text(() => { const a = c().availability(); return a.free ? 'yes' : `no: ${a.why}`; }),
      lookingAt: text(() => c().attention.describe()),
      hearing: text(() => `${Math.round((c().hearingK ?? 1) * 100)}%`),
      needs: group(() => Object.fromEntries(NEEDS.map((n) => [n, num(() => c().needs[n], (v) => (c().needs[n] = v), 0, 1, '', `how much she wants ${NEED_LABEL[n]} (0 met, 1 pressing)`)]))),
      mood: num(() => c().mood.value, (v) => (c().mood.value = v), -1, 1, '', 'how she has been feeling lately (-1 low, 1 high); it eases towards how her needs have been'),
      chose: text(() => describeMind(c().mind).chose),
      nearlyChose: text(() => describeMind(c().mind).nearly),
      thinking: text(() => describeMind(c().mind).next),
      lift: text(() => describeLift(c().lift, c().root.position, offerLabel), 'a lift to a far place she is on: what for, how, and how far off it is (the verb lift sends her up to the hut)'),
      agenda: choice(['none', ...AGENDA_IDS], () => c().agenda.id ?? 'none', (v) => c().agenda.set(v, c().params), 'what she has in mind for the day, which she is keener on all game and says early on'),
      remembers: text(() => c().memory.describe(), 'what has gone well or badly for her lately, and so what she is keener or warier of'),
      quadViews: text(() => c().opinion.describe(g.strengthIds(), g.strengthTruth), 'which quad she thinks best on a hill, in mud and on tarmac, from riding them'),
      memory: group(() => Object.fromEntries(REMEMBERED_KINDS.map((k) => [k, num(() => c().memory.weight(k), (v) => (c().memory.feel[k] = v), 0.1, 3, '', `how keen (over 1) or wary (under 1) she is of: ${offerLabel(k)}`)]))),
      setOn: text(() => c().intent.describe(offerLabel)),
      reacting: text(() => c().reactingText),
      controls: text(() => c().controlsText(), 'what her hands and feet are on at a quad\'s controls: the key, the starter, the choke, the cord or the kickstart, her toe on the gear lever, a glance at the dash (npc/controlHands.ts)'),
      gesture: text(() => c().gestureText(), 'what her hands are doing with what she says: pointing at what it is about, talking with them, or still (npc/talkGestures.ts)'),
      low: text(() => c().lowLookText(), 'whether she is down to look: kneeling by a wheel, ducked under the engine, crouched down, or stood (npc/lookingLow.ts)'),
      ground: text(() => describeGait(c().gait), 'how the ground and the wind are taking her walk: rough, slippery, a strong wind, picking round a puddle, a slip (npc/groundGait.ts)'),
      gettingThere: text(() => describeWalkProgress(c().walkStuck, c().fsm.is('walking')), 'whether her walk is getting her anywhere: seconds getting nowhere, seconds no nearer than her best, and how many re-routes and given-up walks this game (the verb reroute sends her round the other way; npc/walkStuck.ts)'),
      riding: text(() => describeStance(c().ridingStance, ridingNow(c())), 'how she sits the quad she is driving: leaning into a turn, up on the footboards over the rough (Jess for fun), sat back downhill (npc/ridingStance.ts)'),
      reversing: text(() => describeShoulderLook(c().shoulderLook, c().fsm.is('driving')), 'whether she is looking over her shoulder backing up, and which (npc/shoulderLook.ts)'),
      armSignal: text(() => (c().fsm.is('driving') ? describeArmSignal(c().drive?.armSignal) : 'not driving'), 'whether she has an arm out for a turn off the lane, on a quad with no indicators, and which (npc/girlControls.ts)'),
      shake: text(() => `${c().rig.bodyShake.bustCm.toFixed(1)} cm`, 'how far her bust is moved from where it would be, by a bump, the seat\'s buzz or running (npc/bodyShake.ts)'),
      flap: text(() => clothWindText(c().rig.clothWind), 'how far the wind blows her open shirt\'s fronts out, left and right (npc/clothWind.ts)'),
      eyes: text(() => { const l = c().blink.lid; return l > 1 ? 'squeezed shut' : l > 0.98 ? 'shut' : l > 0.02 ? `${Math.round(l * 100)}% shut` : 'open'; }, 'how far her eyelids are down'),
      blinkRate: num(() => c().blink.rate, (v) => (c().blink.rate = v), 0.1, 5, '', 'how often she blinks, times the usual (about every 2 to 6 seconds)'),
      eyesShut: flag(() => c().blink.hold, (v) => (c().blink.hold = v), 'her eyes held shut, as if asleep'),
      gaze: text(() => describeGaze(c().gaze), 'where her eyes look from where her head faces: they go to what catches her eye before her head does (npc/eyeGaze.ts)'),
      gazeHeld: choice(Object.keys(GAZE_HOLDS), () => c().gaze.held, (v) => (c().gaze.held = v), 'hold her eyes looking one way, to look at them; auto lets them follow what catches her eye'),
      face: text(() => c().expression.describe(), 'the expression she is wearing: her mood, a reaction or a laugh'),
      talkOpen: text(() => c().talk.open.toFixed(2), 'how far her mouth is open with her voice this moment, 0 shut (npc/mouthTalk.ts); never under a helmet'),
      talkHeld: num(() => c().talk.held ?? 0, (v) => (c().talk.held = v > 0 ? v : null), 0, 1, '', 'hold her mouth open this far as if talking, to look at it (up to talkMost); 0 lets her voice open it'),
      faceHeld: choice(FACE_PICKS, () => c().expression.held ?? 'auto', (v) => pickFace(c().expression, v), 'hold her face in one expression; auto lets it follow what is going on'),
      helmet: text(() => g.headgear.describe(id), 'where her helmet is: on the hooks, on her head, on a seat or on the ground'),
      donning: text(() => c().donText(), 'what she is doing as she puts her helmet on: lifting it over her head, the strap, her goggles (npc/helmetDon.ts)'),
      coat: text(() => g.coats.describe(id), 'whether she has a wax jacket on, and her hood up or down, or left it over a quad\'s rack or a gate'),
      jumper: text(() => g.layers.describeJumper(id), 'whether she has a jumper from the barn on, or tied round her waist (#186)'),
      sleeves: flag(() => !!c().outfit.sleevesUp, (v) => g.layers.setSleeves(id, v), 'her sleeves pushed or rolled up, as when she is working or hot: on a jumper or a shirt and tie done up (#186)'),
      outfit: choice(outfitsFor(c().character.outfitOdds), () => completeStyle(c().outfit.style).kind, (v) => c().setStyle({ ...completeStyle(c().outfit.style), kind: v }), 'what she has on top today'),
      plaidOpen: flag(() => completeStyle(c().outfit.style).plaidOpen, (v) => c().setStyle({ ...completeStyle(c().outfit.style), plaidOpen: v }), 'a plaid shirt worn open over her polo'),
      cardiganOpen: flag(() => completeStyle(c().outfit.style).cardiganOpen, (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardiganOpen: v }), 'a cardigan worn open rather than buttoned (#868)'),
      cardiganOver: choice(CARDIGAN_UNDER.map(([k]) => String(k)), () => completeStyle(c().outfit.style).cardiganOver, (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardiganOver: v }), 'what she has on under a cardigan: her polo, a shirt, or a plaid buttoned over her polo'),
      cardigan: choice(Object.keys(picks(CARDIGAN_COLOURS)).filter((k) => k !== 'none'), () => pickName(CARDIGAN_COLOURS, completeStyle(c().outfit.style).cardigan), (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardigan: colourOf(CARDIGAN_COLOURS, v) ?? undefined }), "her cardigan's wool: oatmeal, bottle green, navy or mustard"),
      cardiganButtons: num(() => completeStyle(c().outfit.style).cardiganButtons, (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardiganButtons: Math.round(v) }), 0, 4, '', "buttons undone from the top on a buttoned cardigan (0 to 4; worn open, all five are)"),
      cardiganPushed: flag(() => completeStyle(c().outfit.style).cardiganPushed, (v) => c().setStyle({ ...completeStyle(c().outfit.style), cardiganPushed: v }), "her cardigan's sleeves pushed up her forearms, as Jess wears hers"),
      rugby: choice(Object.keys(RUGBY_PICKS), () => rugbyPick(completeStyle(c().outfit.style).rugby), (v) => c().setStyle({ ...completeStyle(c().outfit.style), rugby: RUGBY_PICKS[v] }), "her rugby shirt's hoops: navy and gold, bottle green and white, red and navy, or burgundy and sky blue (#869)"),
      rugbyButtons: num(() => completeStyle(c().outfit.style).rugbyButtons, (v) => c().setStyle({ ...completeStyle(c().outfit.style), rugbyButtons: Math.round(v) }), 0, 2, '', "her rugby shirt's two buttons, how many undone from the top"),
      popped: flag(() => completeStyle(c().outfit.style).popped, (v) => c().setStyle({ ...completeStyle(c().outfit.style), popped: v }), 'her collar popped'),
      tieLoose: flag(() => completeStyle(c().outfit.style).tieLoose, (v) => c().setStyle({ ...completeStyle(c().outfit.style), tieLoose: v }), 'a shirt and tie loosened rather than done right up'),
      ponytail: flag(() => completeStyle(c().outfit.style).ponytail, (v) => c().setStyle({ ...completeStyle(c().outfit.style), ponytail: v }), 'her hair tied back in a ponytail today'),
      shirtOverPolo: flag(() => completeStyle(c().outfit.style).shirtOverPolo, (v) => c().setStyle({ ...completeStyle(c().outfit.style), shirtOverPolo: v }), 'a shirt and tie worn over her polo'),
      shirtButtons: num(() => shirtButtonsUndone(completeStyle(c().outfit.style)), (v) => c().setStyle(withShirtButtons(completeStyle(c().outfit.style), Math.round(v))), 0, 8, '', 'buttons undone on a buttoned plaid or a shirt and tie (0: done right up, to all of them: a shirt has 7, a plaid 8; on a shirt and tie, any loosens the tie)'),
      underOpen: num(() => completeStyle(c().outfit.style).underOpen, (v) => c().setStyle({ ...completeStyle(c().outfit.style), underOpen: Math.round(v) }), 0, 5, '', 'in two polos, buttons undone on hers under the other'),
      hat: choice(Object.keys(picks(HAT_COLOURS)), () => pickName(HAT_COLOURS, c().outfit.style?.hat), (v) => c().setStyle({ ...completeStyle(c().outfit.style), hat: colourOf(HAT_COLOURS, v) }), 'her woolly hat today, dealt on a frosty day (none takes it off); off under her helmet or her hood'),
      bobble: flag(() => !!c().outfit.style?.bobble, (v) => c().setStyle({ ...completeStyle(c().outfit.style), bobble: v }), 'a bobble on her woolly hat'),
      gloves: choice(Object.keys(picks(GLOVE_COLOURS)), () => pickName(GLOVE_COLOURS, c().outfit.style?.gloves), (v) => c().setStyle({ ...completeStyle(c().outfit.style), gloves: colourOf(GLOVE_COLOURS, v) }), 'her gloves today, dealt on a frosty day (none takes them off)'),
      sunglasses: flag(() => !!c().outfit.style?.sunglasses, (v) => c().setStyle({ ...completeStyle(c().outfit.style), sunglasses: v }), 'sunglasses pushed up on her head, dealt on a bright day (not with a hat on); off under her helmet'),
      hairBand: choice(Object.keys(picks(HAIR_BAND_COLOURS)), () => pickName(HAIR_BAND_COLOURS, c().outfit.style?.hairBand), (v) => c().setStyle({ ...completeStyle(c().outfit.style), hairBand: colourOf(HAIR_BAND_COLOURS, v) }), 'a hair band holding her hair back, dealt on a windy day (not with a hat or sunglasses on); off under her helmet'),
      bottoms: choice(Object.keys(BOTTOM_KINDS).filter((k) => k !== 'dungarees'),() => completeStyle(c().outfit.style).bottoms ?? 'shorts', (v) => c().setStyle({ ...completeStyle(c().outfit.style), bottoms: v }), 'her bottoms today, dealt by the day\'s warmest (never shorts in the cold or the snow): shorts, jeans (tucked into her wellies), leggings or joggers'),
      socks: choice(Object.keys(picks(SOCK_COLOURS)), () => pickName(SOCK_COLOURS, c().outfit.style?.socks), (v) => c().setStyle({ ...completeStyle(c().outfit.style), socks: colourOf(SOCK_COLOURS, v) }), 'thick socks folded over her welly tops (none takes them off; not shown in trainers)'),
      dungarees: flag(() => bottomsOf(completeStyle(c().outfit.style)) === 'dungarees', (v) => c().setStyle(withDungarees(completeStyle(c().outfit.style), v)), 'dungarees in place of her long bottoms, tucked into her wellies (#870); into them from her shorts puts her in jeans\' weather'),
      strapDown: flag(() => !!completeStyle(c().outfit.style).strapDown, (v) => c().setStyle({ ...completeStyle(c().outfit.style), strapDown: v }), 'one of her dungarees\' straps let down, hanging behind her, as Jess often wears them'),
      sideOpen: flag(() => !!completeStyle(c().outfit.style).sideOpen, (v) => c().setStyle({ ...completeStyle(c().outfit.style), sideOpen: v }), 'the upper button at her dungarees\' left hip undone, her top showing through'),
      dungareesColour: choice(Object.keys(picks(DUNGAREE_COLOURS)).filter((k) => k !== 'none'), () => pickName(DUNGAREE_COLOURS, completeStyle(c().outfit.style).dungareesColour), (v) => c().setStyle({ ...completeStyle(c().outfit.style), dungareesColour: colourOf(DUNGAREE_COLOURS, v) ?? undefined }), 'her dungarees\' cloth: mid-blue denim or faded navy drill'),
      gilet: choice(Object.keys(picks(GILET_COLOURS)), () => pickName(GILET_COLOURS, c().outfit.style?.gilet), (v) => c().setStyle({ ...completeStyle(c().outfit.style), gilet: colourOf(GILET_COLOURS, v) }), 'her quilted gilet today, dealt on a cool day (none takes it off): over her top, under a jumper she fetches and a wax jacket'),
      quilt: choice(QUILTS, () => completeStyle(c().outfit.style).quilt, (v) => c().setStyle({ ...completeStyle(c().outfit.style), quilt: v }), 'how her gilet is quilted: in diamonds or in channels across her'),
      giletChest: flag(() => !!c().outfit.style?.giletChest, (v) => c().setStyle({ ...completeStyle(c().outfit.style), giletChest: v }), 'a chest pocket on her gilet as well as the two hip pockets'),
      trainers: flag(() => !!c().outfit.style?.trainers, (v) => c().setStyle({ ...completeStyle(c().outfit.style), trainers: v }), 'white trainers in place of her wellies, dealt on a dry warm day'),
      mud: num(() => c().mucky.mud, (v) => (c().mucky.mud = v), 0, 1, '', 'how muddy her jeans are'),
      dust: num(() => c().mucky.dust, (v) => (c().mucky.dust = v), 0, 1, '', 'how dusty her hair and face are'),
      grease: num(() => c().mucky.grease ?? 0, (v) => (c().mucky.grease = v), 0, 1, '', 'grease on her clothes from working at the bench without her boiler suit; the hose shifts it slowly'),
      hands: num(() => c().mucky.hands ?? 0, (v) => (c().mucky.hands = v), 0, 1, '', 'grease on her hands from the bench or the dipstick; she wipes them on her shorts, and the hose clears them'),
      smear: num(() => c().mucky.smear ?? 0, (v) => (c().mucky.smear = v), 0, 1, '', 'the smear down the fronts of her thighs from wiping her hands; the hose shifts it slowly'),
      overalls: flag(() => !!c().outfit.overalls, (v) => c().setOveralls(v ? suitColour(id) : null), 'her boiler suit on over everything, as for a job at the bench'),
      soaked: num(() => c().soaked.soak, (v) => (c().soaked.soak = c().soaked.hair = v), 0, 1, '', 'how soaked through she is from the rain (her hair, shorts and top go dark; once soaked she gets cold and shivers)'),
      cold: ro(() => c().soaked.cold, '', 'how cold the rain has made her: it follows how soaked she is and the day, and eases by a fire, a heater or in a jumper'),
      shiver: ro(() => c().shiverNow ?? 0, '', 'how much she is shivering walking, sat or driving (hunched, shoulders up, shaking), from how cold she is: stood about she wraps her arms round herself instead'),
      flush: num(() => c().complexion.flush, (v) => (c().complexion.flush = v), 0, 1, '', 'the pink the cold, the wind and a fast ride bring to her cheeks, nose and ears (it eases back to what the weather gives)'),
      pale: num(() => c().complexion.pale, (v) => (c().complexion.pale = v), 0, 1, '', 'how pale the cold makes the rest of her face'),
      warm: num(() => c().complexion.warm, (v) => (c().complexion.warm = v), 0, 1, '', 'the warm flush the heat brings to her face and the back of her neck'),
      freckles: num(() => c().complexion.base, (v) => (c().complexion.base = v), 0, 1, '', 'how freckled she is (Jess 1, Amy 0); the season sets how many show, most in summer'),
      poloOpen: num(() => c().outfit.poloOpen ?? 0, (v) => c().setPoloOpen(v), 0, 5, '', "how many of her polo's buttons are undone (0 to 5)"),
      fitted: text(() => describeFitting(c().rig), 'her last change of clothes: what was built again, what was kept and how long it took'),
      pairedWith: text(() => g.pairState(id)),
      askingAlong: text(() => g.askAlongState(id)),
      practising: text(() => g.practising.describe(id)),
      waiting: text(() => c().waitingText()),
      ...where(id),
      quadCare: num(() => g.quadCare.care[id], (v) => (g.quadCare.care[id] = v), 0, 1, '', 'how much she cares about her quad'),
      favour: num(() => g.favour.scores[id], (v) => (g.favour.scores[id] = v), -30, 30, '', 'how she rates you'),
      standing: ro(() => g.favour.standing(id)),
      favoured: text(() => g.favour.mood(id), 'favoured, neglected or even, from how you have treated her beside the other'),
      autonomy: flag(() => c().params.ownMind, (v) => (c().params.ownMind = v), 'does things on her own when left standing about'),
      speech: flag(() => c().params.voice, (v) => (c().params.voice = v), 'talks at all'),
      tripsRoundTheBack: num(() => g.romance.girls[id].visits, (v) => (g.romance.girls[id].visits = Math.round(v)), 0, 6),
      lockedIn: flag(() => g.romance.girls[id].locked, (v) => {
        g.romance.girls[id].locked = v;
        if (v) g.favour.lock(id, g.romance.p.lockScore);
        else g.favour.unlock(id);
      }),
      skills: group(() => Object.fromEntries(Object.keys(g.skills.levels[id]).map((s) => [s, num(() => g.skills.level(id, s), (v) => g.skills.set(id, s, v), 0, 1)]))),
      ...(id === 'amy' && { drivingTest: text(() => g.drivingTest.describe(g.farm.day), 'where she is with her driving test') }),
      lessonsPassed: text(() => [...needs(g.lessons.passed[id], `${id}'s lessons`)].join(', ') || 'none', 'the driving lessons she has passed you on'),
      tune: girlTune(c().name),
    }), id);
  };
  /** Her own build and her pillion riding, side by side: "Amy" straight in, "Amy pillion" in a folder. */
  const girlTune = (name: string): GroupNode => {
    const own = getTuningGroups().find((x) => x.name === name);
    const pillion = getTuningGroups().find((x) => x.name === `${name} pillion`);
    return group((): Tree => ({ ...(own ? valuesOf(own) : {}), ...(pillion ? { pillion: group(() => valuesOf(pillion)) } : {}) }));
  };
  const girls = group(() => Object.fromEntries(g.companions.map((c) => [c.character.id, girl(c.character.id)])), 'Amy and Jess');
  const gAll = group(() => ({
    autonomy: flag(() => g.girlsAuto, (v) => g.setGirlsAuto(v), 'off: they start nothing on their own, but follow and answer you'),
    speech: flag(() => g.companions.every((c) => c.params.voice), (v) => g.companions.forEach((c) => (c.params.voice = v)), 'off: they say nothing out loud'),
    dares: text(() => g.dares.describe()),
    girlBench: text(() => g.girlBench.describe()),
    girlShed: text(() => g.mindsHost.girlShed.shed.describe(), 'a girl at the compressor or the parts washer'),
    phoneCall: text(() => g.phoneCalls.describe()),
    cars: text(() => g.describeCars(), "the girls' cars: who's in them, who has them, when each girl next takes hers out"),
    arrival: text(() => g.describeArrival(), 'this morning: who came in your car, who is still sat in hers and when she gets out'),
    workLight: text(() => g.workLight.describe()),
    trailerGuide: text(() => g.trailerGuide.describe()),
    moverWatch: text(() => g.mindsHost.moverWatch.watch.describe(), 'a girl watching the vehicle mover load or unload'),
  }), 'both girls');

  return { girls, gAll };
}
