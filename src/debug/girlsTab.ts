// The debug panel's Girls tab: one folder per girl, then one for the two of them and the farm. Inside a girl's folder: what she is
// doing now (four lines), "Why" (open), "Make her do", then closed folders for her other state, her clothes and mud, her favour and
// romance and her skills, so both girls fit on the screen at once. The shared folder is a set of closed subfolders by subject
// (the games, the day, the workshop, the jobs, the animals and the lane, the farm's memory, getting about), never a flat list.
import type GUI from 'lil-gui';
import type { Controller } from 'lil-gui';
import type { ConsoleGame } from '../console/gameConsole.ts';
import type { GameCall } from './girlActions.ts';
import type { SceneGirl } from './sceneSetups.ts';
import type { SceneShell } from './scenes.ts';
import type * as calling from '../npc/callingBack.ts';
import type * as askingHer from '../npc/askingHer.ts';
import type { World } from '../world/world.ts';
import type { Convoy } from '../npc/convoy.ts';
import type { LPlates } from '../npc/lPlates.ts';
import type { ShowKeeper } from '../farm/showDay.ts';
import type { TrophyShelf } from '../world/trophyShelf.ts';
import type { Ownership } from '../npc/ownership.ts';
import type { Favour } from '../npc/favour.ts';
import type { SparesShelf } from '../workshop/sparesShelf.ts';
import type { Tea } from '../npc/tea.ts';
import type { Briefing } from '../npc/briefing.ts';
import type { Records } from '../world/records.ts';
import type { Challenges } from '../world/challenges.ts';
import type { Discoveries } from '../achievements/discoveries.ts';
import type { BaleSpikeRig } from '../items/baleSpikeRig.ts';
import type { JumpWatch } from '../npc/jumps.ts';
import type { Gate } from '../npc/hillClimb.ts';
import type { TimedRunsHost } from '../npc/timedRunsHost.ts';
import type { NumbGirl } from '../npc/companionNumb.ts';
import type { HerDrive } from '../npc/herDriving.ts';
import type { Thunderstorm } from '../world/thunder.ts';
import type { TrafficHost } from '../visitors/trafficHost.ts';
import { courseOrder, describeYourRun, type ConeField } from '../npc/coneCourse.ts';
import type { FarmKeeper } from '../farm/farmKeeper.ts';
import type { SceneGame } from './sceneSetups.ts';
import type { CompleteStyle } from '../npc/outfits.ts';
import type { NamedColour } from '../npc/accessories.ts';
import { buttonText } from './buttonText.ts';
import { needs } from '../core/needs.ts';
import { SPECS_KIND } from '../workshop/manual.ts';
import { debugBuy } from '../farm/secondBigs.ts';
import { DAIRY_SOUNDS, DAIRY_SOUND_NAMES } from '../world/dairySound.ts';
import { SEASONS } from '../world/seasons.ts';
import { describeQuarry, reloadAsSeason, seasonText } from '../world/dayReads.ts';
import { describeFieldNames } from '../world/fieldNames.ts';
import { girlActions } from './girlActions.ts';
import { jobActions } from './jobActions.ts';
import { SCENES, runScene } from './scenes.ts';
import { LOSABLE } from '../items/lostThings.ts';
import { NEEDS, NEED_LABELS } from '../npc/needs.ts';
import { describeMind, OFFER_KINDS } from '../npc/chooser.ts';
import { describeLift } from '../npc/farWalk.ts';
import { REMEMBERED_KINDS } from '../npc/memory.ts';
import { DRILLS } from '../npc/lessons.ts';
import { rampPoint } from '../npc/jumps.ts';
import { FACE_PICKS, pickFace } from '../npc/faceExpression.ts';
import { GAZE_HOLDS, describeGaze } from '../npc/eyeGaze.ts';
import { describeStance } from '../npc/ridingStance.ts';
import { describeGait } from '../npc/groundGait.ts';
import { describeWalkProgress } from '../npc/walkStuck.ts';
import { ridingNow } from '../npc/ridingPose.ts';
import { describeShoulderLook } from '../npc/shoulderLook.ts';
import { describeArmSignal } from '../npc/girlControls.ts';
import { describeRoadUnder } from '../world/roads.ts';
import { OUTFIT_KINDS, CARDIGAN_COLOURS, CARDIGAN_UNDER, RUGBY_PICKS, rugbyPick, describeOutfit, completeStyle, outfitsFor, shirtButtonsUndone, withShirtButtons } from '../npc/outfits.ts';
import { describeFitting } from '../npc/outfit.ts';
import { HAT_COLOURS, GLOVE_COLOURS, HAIR_BAND_COLOURS, picks, pickName } from '../npc/accessories.ts';
import { BOTTOM_KINDS, SOCK_COLOURS, DUNGAREE_COLOURS, bottomsOf, withDungarees } from '../npc/bottoms.ts';
import { GILET_COLOURS, QUILTS } from '../npc/gilet.ts';
import { suitColour } from '../npc/overalls.ts';
import { clothWindText } from '../npc/clothWind.ts';
import { debugCat, debugDog, debugZapFence } from '../world/animalsHost.ts';
import { debugAnimals } from '../items/feedingHost.ts';
import { stream } from '../core/random.ts';
import { HAND_SOUNDS } from '../audio/workshopAudio.ts';

/** The game as the Girls tab reads it: as the console does, and what only the panel reads. */
export type PanelGame = Omit<ConsoleGame, keyof PanelOwnGame> & PanelOwnGame;

interface PanelOwnGame {
  companions: PanelGirl[];
  world: SceneGame['world'] & World;
  thunder: Thunderstorm;
  trafficHost: TrafficHost;
  coneField: ConeField;
  saveFarm: FarmKeeper['save'];
  console: { shell: SceneShell };
  convoy: Convoy;
  lPlates: LPlates;
  showKeeper: ShowKeeper;
  trophyShelf: TrophyShelf;
  ownership: Ownership;
  favour: Favour;
  sparesShelf: SparesShelf;
  tea: Tea;
  briefing: Briefing;
  briefingParams: Briefing['p'];
  records: Records;
  challenges: Challenges;
  discoveries: Discoveries;
  baleRig: BaleSpikeRig;
  jumpWatch: JumpWatch;
  climbGates: Gate[];
  coneGates: Gate[];
  asking: { kind: string, age: number } | null;
  lastAsk: string | null;
  // The game's own methods, as play calls them.
  recallGirls: GameCall<typeof calling.recallGirls>;
  askNow: GameCall<typeof askingHer.askNow>;
  askGirls: GameCall<typeof askingHer.askGirls>;
  standCones: TimedRunsHost['standCones'];
  lineUpNow: TimedRunsHost['lineUpNow'];
  judgeLineUp: TimedRunsHost['judgeLineUp'];
  startColdStart: TimedRunsHost['startColdStart'];
  describeChallenges: TimedRunsHost['describeChallenges'];
  saySomethingAboutShed(situation: string, o?: { force?: boolean, within?: number }): unknown;
}

/** A girl as the tab reads her: as the console and the scenes do, and how numb she is walking it off (npc/companionNumb.ts). */
type PanelGirl = ConsoleGame['companions'][number] & SceneGirl & Partial<Pick<NumbGirl, 'numbPlan'>> & { drive: Partial<Pick<HerDrive, 'trip' | 'jump'>> | null }; // her own go at the front has both

/** Her style as the tab sets it: every field filled in (npc/outfits.ts), and what she has on for the weather (npc/accessories.ts). */
type PanelStyle = CompleteStyle & { hat?: string | null, gloves?: string | null, hairBand?: string | null, sunglasses?: boolean, bobble?: boolean };

/**
 * What a debug call says, as the toast shows it. The HUD sets it as the element's text (hud.ts), which shows null or undefined as nothing
 * and anything else as its string, as the JavaScript did.
 */
export function toastText(m: unknown): string {
  return m == null ? '' : String(m);
}

/** The entry for a key of one of the game's tables; one it doesn't have throws, naming it, where the JavaScript threw reading it. */
export function entryOf<T>(table: Record<string, T | undefined>, key: string, what: string): T {
  return needs(table[key], `${what} "${key}"`);
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const round = (v: number, n = 2): number => Math.round(v * 10 ** n) / 10 ** n;

/** A read-only line over a getter. */
/** The yard's three working gates' ids (world/props.ts `buildYardLeaves`, #1419). */
const HER_GATES = ['northField', 'laneField', 'laneField1'];
const YARD_GATES = ['yardHome', 'yardHay', 'yardTop'];
/** The field gates tied open in the stock gateways (world/props.ts `buildFieldGates`, #1448), by their ids' start. */
const isFieldGate = (gate: { id: string }): boolean => gate.id.startsWith('field-');
const show = (f: GUI, label: string, get: () => unknown): Controller => {
  // The value sits in a narrow input, so a long one is cut off; the whole of it is the tooltip.
  let c: Controller | undefined;
  const read = (): unknown => {
    const v = get();
    if (c) c.domElement.title = String(v);
    return v;
  };
  c = f.add({ get v() { return read(); } }, 'v').name(label).listen().disable();
  return c;
};
/** A slider that writes back. */
const slider = (f: GUI, label: string, get: () => number, put: (v: number) => unknown, min: number, max: number, step = 0.01): Controller => f.add({ get v() { return get(); }, set v(x) { put(x); } }, 'v', min, max, step).name(label).listen();
const tick = (f: GUI, label: string, get: () => boolean, put: (v: boolean) => unknown): Controller => f.add({ get v() { return get(); }, set v(x) { put(x); } }, 'v').name(label).listen();
/** A button; text past the first bracket or colon is its tooltip, so the label stays on one line (buttonText.ts). */
const button = (f: GUI, label: string, fn: () => unknown): Controller => {
  const { text, hint } = buttonText(label);
  const c = f.add({ fn }, 'fn').name(text);
  if (hint !== text) c.domElement.title = hint;
  return c;
};

/** The panel, as the Girls tab is added to it (debugGui.ts). */
export interface GirlsPanel { game: PanelGame, addFolder(tab: string, title: string): GUI, unit(): PanelGame['units'][number] }

export function buildGirlsTab(d: GirlsPanel): void {
  const g = d.game;
  const actions = girlActions(g);

  for (const c of g.companions) {
    const id = c.character.id;
    const name = cap(id);
    const f = d.addFolder('Girls', name);

    const romance = g.romance;

    // --- What she is doing now: only what you glance at.
    show(f, 'doing', () => c.state + (c.quad && c.fsm.is('seated', 'mounting', 'driving', 'starting') ? ` (${c.quad.label})` : ''));
    show(f, 'free', () => { const a = c.availability(); return a.free ? 'yes' : `no: ${a.why}`; });
    show(f, 'looking at', () => c.attention.describe());
    show(f, 'hearing', () => `${Math.round((c.hearingK ?? 1) * 100)}% (rain, the barn and engines dull it)`);
    show(f, 'reacting', () => c.reactingText);
    show(f, 'hands', () => c.gestureText());
    show(f, 'down to look', () => c.lowLookText());
    show(f, 'on the controls', () => c.controlsText());
    show(f, 'underfoot', () => describeGait(c.gait));
    show(f, 'getting there', () => describeWalkProgress(c.walkStuck, c.fsm.is('walking')));
    show(f, 'riding', () => describeStance(c.ridingStance, ridingNow(c)));
    show(f, 'reversing', () => describeShoulderLook(c.shoulderLook, c.fsm.is('driving')));
    show(f, 'arm signal', () => (c.fsm.is('driving') ? describeArmSignal(c.drive?.armSignal) : 'not driving'));
    show(f, 'bust moved', () => `${c.rig.bodyShake.bustCm.toFixed(1)} cm`);
    show(f, 'shirt in the wind', () => clothWindText(c.rig.clothWind));
    show(f, 'eyes', () => (c.blink.lid > 1 ? 'squeezed shut' : c.blink.lid > 0.98 ? 'shut' : c.blink.lid > 0.02 ? `${Math.round(c.blink.lid * 100)}% shut` : 'open'));
    slider(f, 'blink rate', () => c.blink.rate, (v) => (c.blink.rate = v), 0.1, 5, 0.1);
    tick(f, 'eyes held shut', () => c.blink.hold, (v) => (c.blink.hold = v));
    show(f, 'eyes looking', () => describeGaze(c.gaze));
    f.add(c.gaze, 'held', Object.keys(GAZE_HOLDS)).name('hold her eyes').listen();
    show(f, 'face', () => c.expression.describe());
    show(f, 'mouth talking', () => (c.talk.open > 0.01 ? `open ${c.talk.open.toFixed(2)}` : 'shut'));
    f.add({ get v() { return c.talk.held ?? 0; }, set v(x) { c.talk.held = x > 0 ? x : null; } }, 'v', 0, 1, 0.01).name('hold mouth open').listen();
    f.add({ get v() { return c.expression.held ?? 'auto'; }, set v(x) { pickFace(c.expression, x); } }, 'v', FACE_PICKS).name('pull a face').listen();

    // --- Why she does what she does: what she wants (settable) and what she chose for it (npc/needs.ts, npc/chooser.ts).
    const why = f.addFolder('Why');
    for (const n of NEEDS) slider(why, `wants ${NEED_LABELS[n]}`, () => c.needs[n], (v) => (c.needs[n] = v), 0, 1, 0.01);
    slider(why, 'mood', () => c.mood.value, (v) => (c.mood.value = v), -1, 1, 0.01);
    show(why, 'feeling', () => c.mood.describe());
    show(why, 'chose', () => describeMind(c.mind).chose);
    show(why, 'nearly chose', () => describeMind(c.mind).nearly);
    show(why, 'next', () => describeMind(c.mind).next);
    show(why, 'lift', () => describeLift(c.lift, c.root.position, (k) => OFFER_KINDS[k]?.label ?? k)); // a far place she is getting to (npc/farWalk.ts)
    show(why, 'set on', () => c.intent.describe((k) => OFFER_KINDS[k]?.label ?? k));
    show(why, 'pace', () => `${c.paceMul.toFixed(2)} times her walk${c.pace ? ` (${c.pace})` : ''}`);
    show(why, 'has in mind today', () => c.agenda.describe());
    show(why, 'remembers', () => c.memory.describe());
    const mem = why.addFolder('Feelings from what went well or badly');
    for (const k of REMEMBERED_KINDS) slider(mem, OFFER_KINDS[k]?.label ?? k, () => c.memory.weight(k), (v) => (c.memory.feel[k] = v), 0.1, 3, 0.05);
    mem.close();
    show(why, 'thinks of the quads', () => c.opinion.describe(g.strengthIds(), g.strengthTruth));
    button(why, 'Stop her on her way (as if asked)', () => c.interrupt());
    button(why, 'Think now', () => (c.mind.thinkIn = 0));

    // --- Things to make her do (girlActions.ts, which the console uses too), folded away so her details stay in view.
    const act = f.addFolder('Make her do');
    for (const a of actions.forGirl(id)) button(act, a.label.replace('%', name), () => a.run(id, a.vehicle ? d.unit() : undefined));
    act.close();

    // --- The rest of what she is up to, and what she keeps.
    const st = f.addFolder('Her state');
    show(st, 'with her friend', () => g.pairState(id));
    show(st, 'asking you along', () => g.askAlongState(id));
    show(st, 'practising the clutch', () => g.practising.describe(id));
    show(st, 'waiting about', () => c.waitingText());
    show(st, 'numbness', () => (c.numbPlan ? `walking it off (${c.numbPlan.phase})` : `${round(c.numbness.value)} of 1`));
    show(st, 'drive somewhere', () => (c.drive?.trip ? `${c.drive.trip.name} (${c.drive.trip.stage === 'there' ? 'on the way' : 'on the way back'})` : 'no'));
    show(st, 'her quad', () => g.ownership.claims[id] ?? 'none');
    show(st, 'how much she cares about it', () => `${round(g.quadCare.care[id])} of 1`);
    show(st, 'tidying', () => c.lineUpStatus);
    show(st, 'race score', () => `${g.race.tally[id]?.wins ?? 0} won, ${g.race.tally[id]?.losses ?? 0} lost`);
    show(st, 'jump score', () => { const s = g.jumpWatch.score[id]; return s ? JSON.stringify(s) : 'none yet'; });
    st.close();

    // --- What she has on (dealt each day, npc/outfits.ts), and how mucky she is.
    const wear = f.addFolder('Clothes and mud');
    const style = (): PanelStyle => completeStyle(c.outfit.style);
    const kinds = Object.fromEntries(outfitsFor(c.character.outfitOdds).map((k) => [entryOf(OUTFIT_KINDS, k, 'outfit').label, k]));
    show(wear, 'wearing', () => describeOutfit(style()));
    show(wear, 'her helmet', () => g.headgear.describe(id));
    show(wear, 'putting it on', () => c.donText());
    show(wear, 'her coat', () => g.coats.describe(id));
    show(wear, 'her jumper', () => g.layers.describeJumper(id));
    tick(wear, 'sleeves up', () => !!c.outfit.sleevesUp, (v) => g.layers.setSleeves(id, v));
    show(wear, 'last fitting', () => describeFitting(c.rig));
    wear.add({ get v() { return style().kind; }, set v(x) { c.setStyle({ ...style(), kind: x }); } }, 'v', kinds).name('outfit').listen();
    tick(wear, 'plaid worn open', () => style().plaidOpen, (v) => c.setStyle({ ...style(), plaidOpen: v }));
    // A cardigan on a cool day (npc/outfits.ts, #868): open or buttoned, what is under it, its wool and its sleeves.
    tick(wear, 'cardigan worn open', () => style().cardiganOpen, (v) => c.setStyle({ ...style(), cardiganOpen: v }));
    wear.add({ get v() { return style().cardiganOver; }, set v(x) { c.setStyle({ ...style(), cardiganOver: x }); } }, 'v', CARDIGAN_UNDER.map(([k]) => k)).name('under the cardigan').listen();
    wear.add({ get v() { return pickName(CARDIGAN_COLOURS, style().cardigan); }, set v(x) { c.setStyle({ ...style(), cardigan: picks(CARDIGAN_COLOURS)[x] ?? undefined }); } }, 'v', Object.keys(picks(CARDIGAN_COLOURS)).filter((k) => k !== 'none')).name('cardigan wool').listen();
    tick(wear, 'cardigan sleeves pushed up', () => style().cardiganPushed, (v) => c.setStyle({ ...style(), cardiganPushed: v }));
    // A rugby shirt in place of her polo (npc/outfits.ts, #869): its hoops' colours.
    wear.add({ get v() { return rugbyPick(style().rugby); }, set v(x) { c.setStyle({ ...style(), rugby: RUGBY_PICKS[x] }); } }, 'v', Object.keys(RUGBY_PICKS)).name('rugby shirt hoops').listen();
    tick(wear, 'collar popped', () => style().popped, (v) => c.setStyle({ ...style(), popped: v }));
    tick(wear, 'tie loosened', () => style().tieLoose, (v) => c.setStyle({ ...style(), tieLoose: v }));
    tick(wear, 'over the polo', () => style().shirtOverPolo, (v) => c.setStyle({ ...style(), shirtOverPolo: v }));
    tick(wear, 'ponytail', () => style().ponytail, (v) => c.setStyle({ ...style(), ponytail: v }));
    // What she has on for the weather (npc/accessories.ts): one thing on her head at a time, a hat before sunglasses before a band.
    const colourPick = (label: string, list: NamedColour[], key: 'hat' | 'gloves' | 'hairBand' | 'socks' | 'gilet'): Controller =>
      wear.add({ get v() { return pickName(list, style()[key]); }, set v(x) { c.setStyle({ ...style(), [key]: picks(list)[x] }); } }, 'v', Object.keys(picks(list))).name(label).listen();
    colourPick('woolly hat', HAT_COLOURS, 'hat');
    tick(wear, 'bobble on her hat', () => !!style().bobble, (v) => c.setStyle({ ...style(), bobble: v }));
    colourPick('gloves', GLOVE_COLOURS, 'gloves');
    tick(wear, 'sunglasses on her head', () => !!style().sunglasses, (v) => c.setStyle({ ...style(), sunglasses: v }));
    colourPick('hair band', HAIR_BAND_COLOURS, 'hairBand');
    // Her bottoms and feet for the weather (npc/bottoms.ts).
    wear.add({ get v() { return style().bottoms ?? 'shorts'; }, set v(x) { c.setStyle({ ...style(), bottoms: x }); } }, 'v', Object.keys(BOTTOM_KINDS).filter((k) => k !== 'dungarees')).name('bottoms').listen();
    colourPick('socks over her wellies', SOCK_COLOURS, 'socks');
    tick(wear, 'trainers', () => !!style().trainers, (v) => c.setStyle({ ...style(), trainers: v }));
    // Dungarees in place of her long bottoms (npc/outfits.ts, #870): one strap let down, her left hip's button undone, and their cloth.
    tick(wear, 'dungarees', () => bottomsOf(style()) === 'dungarees', (v) => c.setStyle(withDungarees(style(), v)));
    tick(wear, 'strap down', () => !!style().strapDown, (v) => c.setStyle({ ...style(), strapDown: v }));
    tick(wear, 'side undone', () => !!style().sideOpen, (v) => c.setStyle({ ...style(), sideOpen: v }));
    wear.add({ get v() { return pickName(DUNGAREE_COLOURS, style().dungareesColour); }, set v(x) { c.setStyle({ ...style(), dungareesColour: picks(DUNGAREE_COLOURS)[x] ?? undefined }); } }, 'v', Object.keys(picks(DUNGAREE_COLOURS)).filter((k) => k !== 'none')).name('dungarees cloth').listen();
    // A gilet on a cool day (npc/gilet.ts, #184): its colour, its quilting and whether it has a chest pocket.
    colourPick('gilet', GILET_COLOURS, 'gilet');
    wear.add({ get v() { return style().quilt; }, set v(x) { c.setStyle({ ...style(), quilt: x }); } }, 'v', QUILTS).name('gilet quilting').listen();
    tick(wear, 'gilet chest pocket', () => !!style().giletChest, (v) => c.setStyle({ ...style(), giletChest: v }));
    // Her boiler suit for the bench (npc/overalls.ts, #185), on or off by hand.
    tick(wear, 'boiler suit', () => !!c.outfit.overalls, (v) => c.setOveralls(v ? suitColour(c.character.id) : null));
    slider(wear, 'polo buttons undone', () => c.outfit.poloOpen ?? 0, (v) => c.setPoloOpen(v), 0, 5, 1);
    slider(wear, 'shirt buttons undone', () => shirtButtonsUndone(style()), (v) => c.setStyle(withShirtButtons(style(), Math.round(v))), 0, 8, 1);
    slider(wear, 'under polo buttons undone', () => style().underOpen, (v) => c.setStyle({ ...style(), underOpen: Math.round(v) }), 0, 5, 1);
    slider(wear, 'cardigan buttons undone', () => style().cardiganButtons, (v) => c.setStyle({ ...style(), cardiganButtons: Math.round(v) }), 0, 4, 1); // buttoned; open undoes all five
    slider(wear, 'rugby shirt buttons undone', () => style().rugbyButtons, (v) => c.setStyle({ ...style(), rugbyButtons: Math.round(v) }), 0, 2, 1);
    show(wear, 'mud and dust', () => `${round(c.mucky.mud)} mud (${round(c.mucky.wet)} wet), ${round(c.mucky.dust)} dust, ${round(c.mucky.grease ?? 0)} grease, ${round(c.mucky.hands ?? 0)} on her hands, ${round(c.mucky.smear ?? 0)} smear`);
    slider(wear, 'mud on her', () => c.mucky.mud, (v) => (c.mucky.mud = v), 0, 1, 0.01);
    slider(wear, 'dust on her', () => c.mucky.dust, (v) => (c.mucky.dust = v), 0, 1, 0.01);
    slider(wear, 'grease on her clothes', () => c.mucky.grease ?? 0, (v) => (c.mucky.grease = v), 0, 1, 0.01); // from the bench without her suit (#185)
    slider(wear, 'grease on her hands', () => c.mucky.hands ?? 0, (v) => (c.mucky.hands = v), 0, 1, 0.01); // the bench or the dipstick (#187)
    slider(wear, 'smear on her shorts', () => c.mucky.smear ?? 0, (v) => (c.mucky.smear = v), 0, 1, 0.01); // from wiping them
    show(wear, 'rain on her', () => `${round(c.soaked.soak)} soaked (hair ${round(c.soaked.hair)}), ${round(c.soaked.cold)} cold, ${round(c.shiverNow ?? 0)} shivering on the move`);
    slider(wear, 'soaked', () => c.soaked.soak, (v) => (c.soaked.soak = c.soaked.hair = v), 0, 1, 0.01);
    show(wear, 'colour in her face', () => `${round(c.complexion.flush)} pink, ${round(c.complexion.pale)} pale, ${round(c.complexion.warm)} warm, ${round(c.complexion.freckles)} freckles`);
    wear.close();

    // --- How she rates you, and the romance.
    const fav = f.addFolder('Favour and romance');
    show(fav, 'favour score', () => round(g.favour.scores[id]));
    show(fav, 'standing', () => `${round(g.favour.standing(id))} (${g.favour.mood(id)})`);
    button(fav, 'Favour her +5', () => g.favour.add(id, 5));
    button(fav, 'Neglect her -5', () => g.favour.add(id, -5));
    button(fav, 'Reset her favour', () => (g.favour.scores[id] = 0));
    show(fav, 'invitation open', () => { const p = romance.pendingFor(id); return p ? `${p.kind}, ${Number.isFinite(p.until) ? Math.max(0, Math.round(p.until - romance.clock)) + ' s left' : 'accepted'}` : 'none'; });
    show(fav, 'next she would ask', () => `${romance.nextKind(id)}, ${Math.max(0, Math.round(romance.girls[id].nextInvite - romance.clock))} s of cooldown`);
    slider(fav, 'trips round the back', () => romance.girls[id].visits, (v) => (romance.girls[id].visits = Math.round(v)), 0, 6, 1);
    tick(fav, 'locked in (yours for the game)', () => romance.girls[id].locked, (v) => {
      romance.girls[id].locked = v;
      if (v) g.favour.lock(id, romance.p.lockScore);
      else g.favour.unlock(id);
    });
    button(fav, 'Throw her off a quad (betray)', () => {
      if (romance.betray(id)) g.favour.unlock(id, romance.p.betrayScore);
      c.voice.say('betrayed', { force: true });
    });
    fav.close();

    // --- What she is good at.
    const sk = f.addFolder('Skills');
    for (const skill of Object.keys(g.skills.levels[id])) slider(sk, skill, () => round(g.skills.level(id, skill)), (v) => g.skills.set(id, skill, v), 0, 1);
    sk.close();

    // --- What she has taught you to drive (npc/lessons.ts).
    const ls = f.addFolder('Lessons');
    const passed = (): Set<string> => needs(g.lessons.passed[id], `what ${id} has taught you`);
    show(ls, 'passed', () => [...passed()].map((k) => entryOf(DRILLS, k, 'drill').label).join(', ') || 'nothing yet');
    show(ls, 'left to teach', () => g.lessons.remaining(id).map((k) => entryOf(DRILLS, k, 'drill').label).join(', ') || 'nothing');
    show(ls, 'now', () => { const a = g.lessons.active; return g.lessons.teaching === id ? `${entryOf(DRILLS, needs(a, 'the lesson').drill, 'drill').label} (${needs(a, 'the lesson').streak} clean in a row)` : 'not teaching'; });
    button(ls, 'Forget what she has taught you', () => {
      passed().clear();
      g.lessons.graduated[id] = false;
    });
    ls.close();
    if (id === 'amy') {
      // --- Her own driving test (npc/drivingTest.ts).
      const dt = f.addFolder('Driving test');
      show(dt, 'where she is', () => g.drivingTest.describe(g.farm.day));
      button(dt, 'Forget it and start learning again', () => g.drivingTest.reset('learning'));
      button(dt, 'Say she has passed', () => {
        g.drivingTest.reset('passed');
      });
      dt.close();
    }
  }

  // --- The two of them, and the farm: closed subfolders by subject, each with its readouts first and its buttons after.
  const both = d.addFolder('Girls', 'Both girls and the farm');
  const sub = (title: string): GUI => { const s = both.addFolder(title); s.close(); return s; };
  const toast = (m: unknown): void => g.hud.toast(toastText(m));
  const goTo = (at: { x: number, y: number, z: number }): unknown => {
    if (g.riddenUnit) return toast('Get off first');
    g.player.moveTo(at);
  };

  // The girls as a pair, and the day's goings on between them.
  const day = sub('The girls together');
  button(day, 'Call the girls back (as the bell does)', () => g.recallGirls());
  const fo = g.fallingOut;
  show(day, 'fallen out', () => (fo.active ? `yes, ${fo.cause?.kind} (${fo.fault} at fault), ${Math.round(fo.remaining)} s left` : `no, friction ${round(fo.friction, 1)}`));
  button(day, 'They fall out now', () => !g.fallingOut.active && g.handleFallingOut(g.fallingOut.begin('digs')));
  button(day, 'They make up now', () => g.fallingOut.active && g.handleFallingOut(g.fallingOut.end()));
  show(day, 'comparing notes', () => (g.comparing.busy ? `${g.comparing.last?.first} and ${g.comparing.last?.second}, ${g.comparing.steps.length} steps to go` : 'no'));
  show(day, 'follow the leader', () => (g.convoy.active ? `${g.convoy.phase}: ${g.convoy.leader} leads, ${g.convoy.swapsDone} swaps` : 'idle'));
  button(day, 'Start follow the leader now', () => {
    if (g.convoy.active) return toast('They are already out');
    g.convoy.forced = true;
    toast('Follow the leader will start as soon as both girls are stood about');
  });
  show(day, 'asleep on the back', () => g.companions.map((c) => `${c.character.id} ${c.nap.asleep ? 'asleep' : c.nap.drowse > 0.01 ? `drowsy ${c.nap.drowse.toFixed(2)}` : 'awake'}`).join(', '));
  show(day, 'throttle grab', () => (g.throttleGrab.grab?.girl ? `${g.throttleGrab.grab.girl} (${g.throttleGrab.grab.phase})` : g.throttleGrab.forced ? `${g.throttleGrab.forced} waiting` : 'none'));
  show(day, 'Jess\'s dare', () => g.dares.describe());
  show(day, 'a phone call', () => `${g.phoneCalls.describe()}${g.companions.map((c) => (g.favour.moodLeft(c.character.id) > 0 ? `; ${c.name} in a mood for ${Math.round(g.favour.moodLeft(c.character.id))} s` : '')).join('')}`);
  show(day, 'the briefing', () => (g.briefing.active ? `${g.briefing.steps?.length} parts to go` : g.briefing.done ? 'given' : `in ${Math.max(0, Math.round(g.briefingParams.briefingAfter - g.briefing.clock))} s`));
  button(day, 'Give the briefing of the day now', () => g.startBriefing());
  show(day, 'lights to work by', () => g.workLight.describe());
  show(day, 'guiding a trailer back', () => g.trailerGuide.describe());
  show(day, 'watching the mover', () => g.mindsHost.moverWatch.watch.describe());
  button(day, 'A girl leaves her tea on a rack', () => {
    g.tea.forced = true;
    toast('A free girl will put her tea on a rack');
  });
  for (const u of g.girlUnits) {
    const names = g.quadNames.names[u.id];
    show(day, `${u.name} is`, () => `${g.ownership.ownerOf(u.id) ?? 'nobody'}'s${names ? ` (${names}${g.quadNames.announced.has(u.id) ? '' : ', not said yet'})` : ''}`);
  }
  show(day, 'L plates are on', () => g.lPlates.where);
  button(day, 'Put the L plates on Amy\'s quad', () => g.lPlates.put('quad'));
  button(day, 'Put the L plates on the tractor', () => g.lPlates.put('tractor'));
  button(day, 'Take the L plates off', () => g.lPlates.put('none'));
  button(day, 'Helmet on or hung up (you)', () => g.toggleYourGear('you'));
  button(day, 'Goggles on or hung up (you)', () => g.toggleYourGear('goggles'));

  // Races and runs, and the records they keep. Asking for one is as Enter does: they leave what they are doing, and if they can't,
  // it says why (npc/asking.ts).
  const games = sub('Races, runs and records');
  show(games, 'race', () => g.race.phase);
  show(games, 'hill climb', () => (g.hillClimb.active ? `${g.hillClimb.girl} (${g.hillClimb.phase})` : g.hillClimb.youArmed ? 'you are asked for' : 'idle'));
  show(games, 'cone course', () => (g.coneCourse.active ? `${g.coneCourse.girl} (${g.coneCourse.phase})` : g.coneCourse.youArmed ? 'you are asked for' : 'idle'));
  show(games, 'cones down', () => `${g.coneField.downCount} of ${g.coneField.cones.length}`);
  show(games, 'your cone course run', () => describeYourRun(g.coneCourse.runs.you, g.coneCourse.youArmed));
  show(games, 'cone course order', () => courseOrder(g.coneCourse.gates, g.coneCourse.runs.you));
  button(games, 'Ask to be timed round the cone course', () => g.askForCones());
  show(games, 'jump now', () => {
    const c = g.companions.find((o) => o.fsm.is('driving') && o.drive?.jump);
    const run = c?.drive?.jump?.run; // the one found has both
    return c && run ? `${c.character.id}: ${run.phase}, go ${run.went + 1} of ${run.goes}` : 'nobody';
  });
  show(games, 'records', () => g.records.lines().map((l) => `${l.label}: ${l.text}`).join('; '));
  show(games, 'last ask', () => g.lastAsk ?? (g.asking ? `asking for the ${g.asking.kind}, ${Math.round(g.asking.age)} s` : 'none'));
  for (const [kind, label] of [['race', 'lap race'], ['drag', 'drag race'], ['climb', 'hill climb'], ['cones', 'cone course']]) {
    show(games, `${label}: what is in the way`, () => { const p = g.askNow(kind); return p.length ? p.join('; ') : 'nothing'; });
    button(games, `Ask the girls for the ${label} now`, () => g.askGirls(kind));
  }
  button(games, 'Knock all the cones down', () => g.coneField.cones.forEach((c) => Object.assign(c, { down: true, dx: 0, dz: 1 })));
  button(games, 'Stand the cones up', () => g.standCones());
  show(games, 'challenges', () => g.describeChallenges());
  show(games, 'line-up now', () => { const r = g.lineUpNow(); return `${r.score} / 100, ${r.inBays} in the bays`; });
  button(games, 'Start (or call off) the cold start', () => g.startColdStart());
  button(games, 'Judge the line-up', () => g.judgeLineUp());
  button(games, 'Clear the challenges', () => {
    g.challenges.bests = {};
    g.jobBoardView.refresh();
  });
  button(games, 'Clear the records', () => {
    g.records.bests = {};
    g.records.byQuad = {};
    g.jobBoardView.refresh();
  });

  // The weather and the light, which change over a game.
  const sky = sub('The day and the weather');
  show(sky, 'the clock', () => `${g.daylight.text()}, ${Math.round(g.daylight.darkness * 100)}% dark, falling ${g.daylight.drop.toFixed(1)} °C into the night`);
  slider(sky, 'time of day (hours)', () => g.daylight.hour, (v) => g.weatherHost.setTime(v), 0, 30, 0.05);
  show(sky, 'the day', () => `${g.weather.temperature} °C (${g.weather.band}), chill ${g.weather.chill.toFixed(2)}, frost ${g.weather.frost.toFixed(2)}`);
  show(sky, 'the forecast', () => g.forecast.describe(g.daylight.hour));
  button(sky, 'Turn the weather now (as forecast)', () => toast(g.weatherHost.turnNow() ? `The weather is turning to ${g.weather.name}` : 'This weather has nowhere to turn'));
  button(sky, 'Lightning, close', () => g.thunder.strike(150));
  button(sky, 'Lightning, far off', () => g.thunder.strike(2400));
  show(sky, 'the yard cleared of snow', () => `${Math.round(g.weatherHost.yardCleared() * 100)}% by the snow blade, under a cover of ${g.weather.cover.toFixed(2)}`);
  button(sky, 'Clear the snow off the yard', () => g.weatherHost.clearYard());
  button(sky, 'Fill in the snow the blade cleared', () => g.weatherHost.fillCleared());
  show(sky, 'the stream', () => `${Math.round(g.world.streamLevel.level * 100)}% up, ${(g.world.streamLevel.rise * 100).toFixed(0)} cm above usual, running ${g.world.streamLevel.flow.toFixed(1)}x`);
  slider(sky, 'stream level (0 low, 1 full)', () => g.world.streamLevel.level, (v) => g.setStreamLevel(v), 0, 1, 0.05);
  show(sky, 'the puddles', () => g.world.puddleIce.describe());
  slider(sky, 'wet tarmac (shine)', () => g.world.roadWet.value, (v) => g.world.roadWet.set(v), 0, 1, 0.05);
  slider(sky, 'ice on the puddles (0 open water)', () => g.world.puddleIce.thickness[0] ?? 0, (v) => g.world.puddleIce.setAll(v), 0, 1, 0.05);
  button(sky, 'Break the ice on the puddles', () => g.world.puddleIce.breakAll());
  show(sky, 'the ponds', () => g.world.pondIce.describe());
  slider(sky, 'ice on the ponds (0 open water)', () => Math.max(0, ...g.world.pondIce.thickness), (v) => g.world.pondIce.setAll(v), 0, 1, 0.05);
  button(sky, 'Break the ice on the ponds', () => g.world.pondIce.breakAll());
  show(sky, 'the river\'s edges', () => g.world.riverIce.describe());
  slider(sky, 'ice on the river\'s edges (0 none)', () => Math.max(0, ...g.world.riverIce.thickness), (v) => g.world.riverIce.setAll(v), 0, 1, 0.05);

  // The workshop and the barn's kit: the bench, charger, generator and the spares.
  const shop = sub('Workshop, generator and spares');
  show(shop, 'a girl at the bench', () => g.girlBench.describe());
  show(shop, 'a girl at the compressor or washer', () => g.mindsHost.girlShed.shed.describe());
  show(shop, 'their cars', () => g.describeCars());
  show(shop, 'this morning', () => g.describeArrival());
  show(shop, 'the battery charger', () => g.power.describeCharger());
  show(shop, 'the booster pack', () => g.power.describeBoosterPack());
  slider(shop, 'booster pack charge', () => g.boosterPack.engine.battery, (v) => g.power.debugBoosterCharge(v), 0, 1, 0.05);
  button(shop, 'Take the battery off the charger', () => g.power.debugChargerClear());
  show(shop, 'the generator', () => g.power.describeGenerator());
  show(shop, 'starting the generator', () => g.generatorStart.describe());
  show(shop, 'loading a Tor or Crag', () => g.tidyLoad.describe());
  show(shop, 'tidying up after you', () => g.tidyUp.describe());
  show(shop, 'things left lying', () => g.lost.describe());
  for (const [kind, { name }] of Object.entries(LOSABLE)) button(shop, `Leave the ${name} lying in the grass`, () => g.debugLoseThing(kind));
  button(shop, 'Pull the generator\'s cord', () => g.power.debugGeneratorPull());
  button(shop, 'Switch the generator off', () => g.power.switchGeneratorOff());
  button(shop, 'Fill the generator\'s tank', () => g.power.debugGeneratorFuel(g.generator.params.tank));
  button(shop, 'Empty the generator\'s tank', () => g.power.debugGeneratorFuel(0));
  show(shop, 'the keys', () => g.keyBoard.describe());
  button(shop, 'Drop a key in the grass (the one for the vehicle you are on, or the first on the board, 2 m ahead of you)', () => {
    const u = g.keyBoard.debugUnit();
    toast(u ? g.keyBoard.debugPut(u.id, 'grass') : 'There is no farm vehicle with a key');
  });
  button(shop, 'Hang every key back on the key board', () => toast(g.keyBoard.debugHangAll()));
  show(shop, 'the scrap bin and the old parts', () => needs(g.bench.scrap, 'the scrap bin').describe()); // #2190
  slider(shop, 'old parts shown on the bench', () => g.bench.old.params.benchShown, (v) => ((g.bench.old.params.benchShown = v), g.bench.scrap?.sync()), 1, 6, 1);
  slider(shop, 'old parts shown in the bin', () => g.bench.old.params.binShown, (v) => ((g.bench.old.params.binShown = v), g.bench.scrap?.sync()), 1, 6, 1);
  button(shop, 'Lay an old plug on the bench', () => toast(needs(g.bench.scrap, 'the scrap bin').debugOld('bench')));
  button(shop, 'Throw an old plug in the scrap bin', () => toast(needs(g.bench.scrap, 'the scrap bin').debugOld('bin')));
  button(shop, 'Take every old part away', () => toast(needs(g.bench.scrap, 'the scrap bin').debugOld('clear')));
  show(shop, 'the tools', () => g.toolBoard.describe());
  button(shop, 'Leave the 13 mm spanner lying 2 m ahead of you', () => toast(g.toolBoard.debugPut('spanner13', 'here')));
  button(shop, 'Put every tool back where it lives', () => toast(g.toolBoard.debugPut('all')));
  button(shop, 'Stand the toolbox open where it is', () => toast(g.toolBoard.debugOpen(true)));
  show(shop, "the toolbox's jobs on the parts", () => g.yardPick.describe());
  tick(shop, 'the parts the open toolbox has a job on glow', () => g.yardPick.glowOn, (v) => (g.yardPick.glowOn = v)); // how strongly: Tune, Toolbox in the yard (#1870)
  const manual = () => needs(g.bench.manual, 'the workshop manual'); // made with the bench
  show(shop, 'the workshop manual', () => manual().describe());
  button(shop, 'Turn the workshop manual to the plug change on the vehicle at the bench, as Amy does', () => toast(manual().debugOpen('bench', 'plug', { by: 'amy' })));
  button(shop, "Open the workshop manual's close-up at an old copy's page (the Plover's points)", () => toast(manual().debugOpen('plover', 'points', { read: true })));
  button(shop, "Open the workshop manual's close-up at the Farm 300's specifications", () => toast(manual().debugOpen('farm300', SPECS_KIND, { read: true })));
  button(shop, 'Turn the steps on the bench card off, or on again', () => (manual().setGuide(!manual().guide), toast(`Steps on the card ${manual().guide ? 'on' : 'off'}`)));
  show(shop, 'the job by hand', () => g.bench.hand.describe());
  // The workshop's sounds of a job by hand by name (#2191), as `byhand sound <name>` plays them: a hold's through its window.
  for (const name of HAND_SOUNDS) button(shop, `Play the "${name}" sound of a job by hand or a hold on E`, () => toast(g.bench.hand.debugSound(name)));
  // Whether a look reaches each part (#2117): the job's own parts in the toast, every part it names with byhand targets in the console.
  button(shop, "Say whether a look reaches each part of the job by hand (or the open toolbox's)", () => toast(g.bench.hand.debugTargets(null, { short: true })));
  button(shop, "Flash each part of the job by hand (or the open toolbox's) in turn, or stop it", () => toast(g.bench.hand.debugFlash(g.bench.hand.flash.on)));
  button(shop, 'Start the plug job by hand on the vehicle at the bench (any with a spark plug)', () => toast(g.bench.hand.debugStart('plug')));
  button(shop, "Start the points job by hand on the old bike at the bench (while it is a barn find)", () => toast(g.bench.hand.debugStart('points')));
  button(shop, 'Change the spark plug by hand on the nearest vehicle, as the toolbox does in the yard', () => toast(g.bench.hand.debugYard()));
  for (const [kind, what] of [['tyre', 'Fix a tyre'], ['newTyres', 'Fit new tyres'], ['bead', 'Seal a leaking tyre bead'], ['valveCore', 'Change the valve core']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1459)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  button(shop, 'Plug a puncture by hand on the nearest vehicle, as the toolbox does in the field', () => toast(g.bench.hand.debugYard(null, 'plugTyre')));
  for (const [kind, what] of [['carb', 'Clean the carb'], ['degum', 'Strip and dip the gummed carb (the parts washer in the barn)'], ['tap', 'Flush the fuel tap and filter (the parts washer in the barn)'], ['fuel', "Drain a barn find's varnished fuel"]]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1460)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['oil', "Top up a two-stroke's oil"], ['sump', 'Top up the engine oil'], ['coolant', 'Top up the coolant, mend the leak and change the thermostat']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1461)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['filter', 'Wash and oil the air filter (the parts washer in the barn)'], ['boot', 'Renew the intake boot'], ['snorkel', 'Fit a snorkel (a Tor or a Crag)']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1462)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['packing', 'Repack the silencer (a two-stroke)'], ['exhaust', 'Patch the holed silencer (as from the pit)'], ['exhaustJoint', 'Seal the exhaust joint']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1463)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['topEnd', 'Rebuild the top end (a two-stroke)'], ['bore', 'Fit the big-bore kit (the Hornet)'], ['valves', 'Set the valve clearances (a four-stroke)']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1464)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['mounts', 'Renew the engine mounts'], ['gasket', 'Renew the sump gasket (from the pit)'], ['pull', 'Take the engine out (the barn find)'], ['swap', 'Fit the spare engine']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1465)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['chain', 'Adjust and oil the chain'], ['chainWash', 'Wash and oil the chain (the parts washer in the barn)'], ['belt', 'Check the drive belt'], ['newBelt', 'Change the drive belt'], ['cable', 'Free and oil the throttle cable'], ['clutch', 'Fit a new clutch plate']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1466)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['brake', 'Free the seized brake (a barn find)'], ['brakeWash', 'Wash the caked brakes (the parts washer in the barn)'], ['caliper', 'Free the dragging caliper (from the pit)'], ['bearing', 'Replace the worn wheel bearing (from the pit)']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1467)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['electrics', 'Fit new bulbs, blades and horn (a Tor or a Crag)'], ['chargeOn', 'Take the battery out'], ['chargeOff', 'Fit the battery you are carrying'], ['spotlamps', 'Fit a pair of spotlamps']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1468)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['crash', 'Mend the crash damage'], ['plasticTie', 'Cable-tie the cracked plastic (a quad)'], ['tarp', 'Take the tarp off (a barn find)'], ['snowBlade', 'Fit the snow blade (the RB300)'], ['snowBladeOff', 'Take the snow blade off (the RB300)'], ['kick', 'Free the seized kickstart (the old bike)']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1469)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['idleUp', 'Set the idle'], ['leaner', 'Set the mixture (a carb)'], ['jetBigger', 'Change the main jet (a two-stroke)'], ['stopOut', 'Set the throttle stop (petrol)'], ['revsUp', 'Set the rev limiter (petrol)'], ['clutchStiffer', 'Change the clutch springs (a manual clutch)'], ['pulleyStiffer', 'Change the clutch springs (a CVT)'], ['tyresUp', 'Set the tyre pressures (the compressor)'], ['stock', 'Put it back to stock']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1470)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  button(shop, 'Set the idle by hand on the nearest vehicle, as the toolbox does in the yard (#1470)', () => toast(g.bench.hand.debugYard(null, 'idleUp')));
  for (const [kind, what] of [['bleed', 'Bleed the fuel at the lift pump (a diesel)'], ['pumpOut', 'Pump out the tank and carb'], ['water', 'Drain the water at the tap (petrol, with a tap)']]) {
    button(shop, `${what} by hand on the vehicle at the bench (#1613)`, () => toast(g.bench.hand.debugStart(kind)));
  }
  for (const [kind, what] of [['filter', 'Knock the air filter out'], ['pumpOut', 'Pump out the tank'], ['water', 'Drain the water at the tap'], ['bleed', 'Bleed the fuel at the lift pump']]) {
    button(shop, `${what} by hand on the nearest vehicle, as the toolbox does in the yard (#1613)`, () => toast(g.bench.hand.debugYard(null, kind)));
  }
  for (const [kind, what] of [['yardService', 'Service it'], ['nipMounts', 'Nip up the engine mounts'], ['cleanTerminals', 'Clean the battery terminals'], ['tapStarter', 'Tap the starter'], ['stripDown', 'Strip a nipped-up engine down']]) {
    button(shop, `${what} by hand on the nearest vehicle, as the toolbox does in the yard (#1614)`, () => toast(g.bench.hand.debugYard(null, kind)));
  }
  for (const [kind, what] of [['silencerOff', 'Take the silencer off'], ['silencerOn', 'Put the silencer back on'], ['podAnalogue', 'Fit the analogue pod'], ['podDigital', 'Fit the digital pod'], ['podOff', 'Take the pod off']]) {
    button(shop, `${what} by hand on the nearest vehicle, as the toolbox does in the yard (#1615)`, () => toast(g.bench.hand.debugYard(null, kind)));
  }
  for (const [part, kind, what] of [['plug', 'rich', 'a sooty plug'], ['filter', 'caked', 'a caked air filter'], ['piston', 'deep', 'a scored piston'], ['chain', 'drooping', 'a stretched chain']]) {
    button(shop, `Hold up ${what} as the bench hands it you (part ${part} <reading> in the console for the others)`, () => toast(g.bench.debugHoldPart(part, kind)));
  }
  button(shop, 'Put the part you are holding up away', () => toast(g.bench.debugHoldPart('down')));
  show(shop, 'the spares shelf', () => g.sparesShelf.describe());
  button(shop, 'Fill the spares shelf', () => g.sparesShelf.debugSetAll(g.sparesShelf.params.maxOnShelf));
  button(shop, 'Empty the spares shelf', () => g.sparesShelf.debugSetAll(0));
  button(shop, 'Order a pack of each spare', () => g.sparesShelf.debugOrderAll());
  button(shop, 'Open the parcel', () => (g.spares.hasParcel ? g.sparesShelf.collect() : toast('There is no parcel at the barn door')));

  // The second-hand market: the purse and the classified ads in the barn (farm/classifieds.ts).
  const market = sub('Second-hand market');
  const buyLuck = stream(g.seed, 'panelBuy'); // the ad each buy is made from
  show(market, 'the market', () => g.farmMarket.describeMarket());
  slider(market, 'Money in the tin (£)', () => g.market.purse, (v) => g.farmMarket.debugSetPurse(v), 0, 5000, 10);
  button(market, 'Put ads up now', () => toast(`${g.farmMarket.debugDealAds()} ad(s) on the board`));
  button(market, 'Take the ads down', () => g.farmMarket.debugClearAds());
  for (const [model, what] of [['bruin', 'a second Bruin'], ['hartley', 'a second tractor'], ['finch', 'a Finch for nobody'], ['vauclair', 'a Vauclair for nobody'], ['ursa', 'an Ursa of our own'], ['plover', 'a running Plover']]) { // #1343, #1438
    button(market, `Buy ${what}`, () => toast(debugBuy(g, model, buyLuck) ? `Bought ${what}: ${g.trafficHost.mover.status}` : (g.farm.seeded ? 'A seeded game keeps nothing, so it would never arrive' : `You can't take on more than ${g.marketParams.maxBought} bought vehicles`)));
  }
  // The vehicle mover who brings what you bought (visitors/deliveryHost.ts, #1347).
  show(market, 'the mover', () => g.trafficHost.mover.status);
  button(market, 'Bring the bought vehicle now', () => toast(g.trafficHost.mover.bring()));
  show(market, 'the collection', () => g.trafficHost.collector.status); // ...and the one who takes away what you sold (visitors/collectionHost.ts, #1348)
  button(market, 'Collect the sold vehicle now', () => toast(g.trafficHost.collector.collectNow()));

  // The shed kit: the compressor, the parts washer and the pit bought from the catalogue on the workbench (farm/shed.ts).
  const shedKit = sub('Shed kit: compressor, parts washer and pit');
  show(shedKit, 'the shed', () => g.farmMarket.describeShed());
  for (const [id, name] of [['compressor', 'compressor'], ['washer', 'parts washer'], ['pit', 'pit']]) {
    button(shedKit, `Stand the ${name} in the barn now`, () => g.farmMarket.giveShedPiece(id, true));
    button(shedKit, `Take the ${name} away`, () => g.farmMarket.giveShedPiece(id, false));
  }
  show(shedKit, 'the pit', () => g.shedView.pitHost.describe()); // its cover, who is down in it and what is over it (#329)
  button(shedKit, 'Wind the pit cover right over', () => g.shedView.pitHost.setCovered(Infinity));
  button(shedKit, 'Wind the pit cover half back', () => g.shedView.pitHost.setCovered(g.shedView.pitHost.cover.length / 2));
  button(shedKit, 'Wind the pit cover right back', () => g.shedView.pitHost.setCovered(0));
  for (const [verb, situation] of [['A girl remarks on a purchase', 'shedBought'], ['A girl remarks on a delivery', 'shedArrived']]) {
    button(shedKit, verb, () => (g.saySomethingAboutShed(situation, { force: true, within: 1000 }) ? undefined : toast('Nobody has anything to say')));
  }

  // The farm's jobs: the board, the muck, the bales and the bonfire.
  const jobs = sub('Jobs: the board, muck, bales and bonfire');
  show(jobs, 'the board', () => g.jobBoard.lines().map((l) => `${l.done ? '[x]' : '[ ]'} ${l.text}`).join('; ') || 'nothing on');
  // One row and its buttons per job, from src/debug/jobActions.ts (the console's `job` command uses the same list). The feeding job's
  // buttons sit with the animals below.
  for (const job of jobActions(g).jobs) {
    if (job.id === 'feed') continue;
    show(jobs, job.name, job.describe);
    for (const act of job.actions) button(jobs, act.label, () => { const said = act.run(); if (said) toast(said); });
    if (job.id === 'silage') slider(jobs, 'Bale spike arms (0 down, 1 up)', () => g.baleRig.lift.lift, (v) => (g.baleRig.lift.lift = v), 0, 1, 0.01);
  }
  button(jobs, 'Put the bale on the spike down', () => g.baleRig.putDown());

  // Scenes: a feature set up in one go (src/debug/scenes.ts; the console's `scene` runs the same lines).
  const scenes = sub('Scenes: set a feature up to look at it');
  for (const sc of SCENES) button(scenes, sc.label, () => { const out = runScene(sc, g.console.shell, g); toast(out.find((l) => l.includes('stopped')) ?? out[out.length - 1] ?? sc.label); });

  // Animals, the fence, the gates and what comes along the lane.
  const out = sub('Animals, gates and the lane');
  show(out, 'the road under you', () => describeRoadUnder(g));
  show(out, 'wildlife', () => `${g.rabbits.rabbits.filter((r) => r.mode !== 'down').length} rabbits about (${g.rabbits.rabbits.filter((r) => r.mode === 'caught').length} in a beam), pheasants ${g.pheasants.birds.map((b) => b.mode).join('/')}`);
  button(out, 'Flush the nearest pheasant', () => g.farmBirdsHost.flushPheasant());
  show(out, 'the farm\'s birds', () => g.farmBirdsHost?.describe() ?? 'none');
  button(out, 'Start the dawn chorus round you', () => g.farmBirdsHost.force('chorus'));
  button(out, 'Send a flock of rooks over', () => g.farmBirdsHost.force('rooks'));
  button(out, 'Send swallows round the barn', () => g.farmBirdsHost.force('swallows'));
  button(out, 'Send bats round the barn', () => g.farmBirdsHost.force('bats'));
  button(out, 'Start the owls calling round you', () => g.farmBirdsHost.force('owls'));
  button(out, 'Make a vixen scream from a hedge near you', () => g.farmBirdsHost.force('fox'));
  show(out, 'heard from beyond the farm', () => g.farmBirdsHost?.describeFar() ?? 'none');
  button(out, 'Send a far tractor out to work', () => g.farmBirdsHost.forceFar('tractor'));
  button(out, 'Send an aeroplane over', () => g.farmBirdsHost.forceFar('plane'));
  show(out, 'the cat', () => `${g.cat.mode}${g.cat.perchId != null ? ` on ${g.cat.perchId}` : ''}${g.cat.purring ? ', purring' : ''}`);
  button(out, 'Call the cat over to you', () => debugCat(g, 'call'));
  button(out, 'Put the cat asleep on the nearest vehicle', () => debugCat(g, 'perch') || toast('No open vehicle to put it on'));
  button(out, 'Shoo the cat', () => debugCat(g, 'shoo') || toast('The cat is not near enough, or is already off'));
  button(out, 'Keep the cat in the barn / let it out', () => debugCat(g, 'shelter'));
  show(out, 'hens and pig', () => `hens ${Math.round(g.farmAnimals.hunger.hens * 100)}% hungry (${g.farmAnimals.hens.map((h) => h.mode).join('/')}), pig ${Math.round(g.farmAnimals.hunger.pig * 100)}% hungry (${g.farmAnimals.pig.mode}), her trough ${Math.round(g.farmAnimals.troughFeed * 100)}% full; bucket ${Math.round(g.feedBucket.feed * 100)}%; feed job ${g.jobBoard.has('feed') ? (g.jobBoard.finished.has('feed') ? 'done' : 'on the board') : 'not today'}`);
  button(out, 'Make the hens and the pig hungry', () => debugAnimals(g, 'hungry'));
  button(out, 'Fill the feed bucket', () => debugAnimals(g, 'bucket'));
  button(out, 'Scatter the hens', () => debugAnimals(g, 'scatter'));
  button(out, 'Make the pig squeal', () => debugAnimals(g, 'squeal'));
  button(out, 'Wake the pig', () => debugAnimals(g, 'wake'));
  button(out, 'Fill the pig\'s trough', () => debugAnimals(g, 'trough'));
  button(out, 'Put the feeding job on the board', () => debugAnimals(g, 'job'));
  button(out, 'Feed them both now', () => debugAnimals(g, 'fed'));
  button(out, 'A fresh day for the animals', () => debugAnimals(g, 'day'));
  show(out, 'the dog', () => `${g.dog.mode}${g.dog.riding ? ` on ${g.dog.rackId}` : ''}${g.dog.target ? ` after ${g.dog.target}` : ''}`);
  button(out, 'Call the dog over to you', () => debugDog(g, 'call'));
  button(out, 'Put the dog on your rack', () => debugDog(g, 'ride') || toast('You need to be on a quad with a rear rack'));
  button(out, 'Get the dog down off the rack', () => debugDog(g, 'down') || toast('She is not on a rack'));
  button(out, 'Send the dog after the nearest moving vehicle', () => debugDog(g, 'chase') || toast('Nothing else is moving'));
  button(out, 'Make the dog bark', () => debugDog(g, 'bark'));
  show(out, 'electric fence', () => `${g.fence.live ? 'on' : 'off'}; last zapped: ${g.fence.lastZap ? `${g.fence.lastZap.id} (${g.fence.lastZap.kind})` : 'nobody yet'}`);
  button(out, 'Zap you on the fence', () => debugZapFence(g));
  show(out, 'the lane and the gates', () => `${g.trafficHost.describe()}; south gate ${needs(g.trafficHost.gate('south'), 'the south gate').isOpen ? 'open' : 'shut'}, bypass gate ${g.trafficHost.gate('bypass')?.isOpen ? 'open' : 'shut'}; yard gates ${YARD_GATES.map((id) => (g.trafficHost.gate(id)?.isOpen ? 'open' : 'shut')).join(', ')}; field gates ${g.trafficHost.gates.filter(isFieldGate).filter((gt) => gt.isOpen).length} of ${g.trafficHost.gates.filter(isFieldGate).length} open`);
  show(out, 'passing drivers', () => g.trafficHost.view.drivers?.describe() ?? 'none'); // at the wheel, near enough to be whole, and in what (#1740)
  show(out, 'the lane\'s spares', () => g.trafficHost.view.describeSpares()); // made behind the card, the most of one out at once, any copied in play (#1827)
  button(out, 'Swing the south gate', () => g.trafficHost.toggle(needs(g.trafficHost.gate('south'), 'the south gate')));
  // The drive has no gate across it, only the field gate beside its cattle grid (the bypass).
  button(out, 'Swing the bypass gate', () => { const gate = g.trafficHost.gate('bypass'); return gate ? g.trafficHost.toggle(gate) : toast('Only the new farm has a gate beside its grid'); });
  button(out, 'Swing the yard\'s three gates', () => YARD_GATES.forEach((id) => { const gate = g.trafficHost.gate(id); if (gate) g.trafficHost.toggle(gate); })); // Home Ground's, Hay Meadow's, the stone track's (#1419)
  button(out, 'Swing the field gates tied open in the stock gateways', () => g.trafficHost.gates.filter(isFieldGate).forEach((gate) => g.trafficHost.toggle(gate))); // #1448
  button(out, 'Swing the neighbour\'s three field gates on the lane', () => HER_GATES.forEach((id) => { const gate = g.trafficHost.gate(id); if (gate) g.trafficHost.toggle(gate); })); // into her north field, her yard field and her south one (#1492, #1520)
  button(out, 'Swing the moor gate', () => { const gate = g.trafficHost.gate('moor'); return gate ? g.trafficHost.toggle(gate) : toast('Only the new farm has a moor gate'); });
  show(out, 'the moor', () => g.world.props.moor?.describe() ?? 'none on this farm');
  slider(out, 'moor month (0 January)', () => g.world.props.moor?.month ?? 0, (v) => g.world.props.moor?.setDate({ month: Math.round(v), dom: 15 }), 0, 11, 1);
  button(out, 'Call them with a whistle', () => g.mindsHost.callThem());
  button(out, 'Send a vehicle along the lane', () => g.trafficHost.debugPass());
  button(out, 'Send a vehicle round Back Lane', () => g.trafficHost.debugBackLane() || toast('This farm has no Back Lane'));
  button(out, 'Send a vehicle down the A-road', () => g.trafficHost.debugARoad() || toast('This farm has no A-road'));
  button(out, 'Turn you round', () => g.trafficHost.turnRound.debugStart() || toast('Nothing turns you round here'));
  show(out, 'being turned round', () => g.trafficHost.turnRound.describe());
  button(out, 'Send the kids along the lane', () => g.trafficHost.debugKids() || toast('The kids are already out'));
  // Everyone else dressed from the girls' wardrobe (#867): each role and what it is dealt today (npc/roles.ts).
  show(out, 'what everyone else has on today', () => g.roles.describe().join('; '));
  button(out, 'Send the post van', () => g.trafficHost.debugVisit('post') || toast('A visitor is already about'));
  button(out, 'Bring the post van to the barn door', () => g.trafficHost.debugVisit('post', undefined, { parked: true }) || toast('A visitor is already about'));
  show(out, 'the post', () => g.trafficHost.describePost());
  slider(out, 'wellies joke step (Bev and Jess)', () => g.trafficHost.joke.step, (v) => (g.trafficHost.joke.step = Math.round(v)), 0, 7, 1);
  button(out, 'Send a neighbour', () => g.trafficHost.debugVisit('neighbour') || toast('A visitor is already about'));
  show(out, 'the rolling road', () => g.trafficHost.road.describe());
  button(out, 'Send the tuner with the rolling road', () => g.trafficHost.road.debugCall() || toast('She is already here or on her way'));
  show(out, 'the tuner', () => g.trafficHost.road.describeTuner());
  button(out, 'Park the tuner at the barn', () => g.trafficHost.road.debugPark() || toast('She is already here'));
  button(out, 'Send the tuner home', () => g.trafficHost.road.debugSendHome() || toast('She is not set up yet'));
  button(out, 'Run the quad on the rollers (free)', () => g.trafficHost.road.debugRun() || toast(g.trafficHost.road.why() ?? 'Nothing to run'));
  button(out, 'Take the results sheet down', () => g.trafficHost.road.debugClearSheet());
  show(out, 'the neighbour over the lane', () => g.neighbourHost.describe());
  button(out, 'Take you to the neighbour\'s gate', () => g.neighbourHost.debugGoTo() || toast('Get off your vehicle first'));
  button(out, 'Make the neighbour say hello', () => g.neighbourHost.debugGreet() || toast('She is indoors, or out calling at the farm'));
  show(out, 'the neighbour\'s dairy sounds', () => g.neighbourHost.describeDairy());
  button(out, 'Start every sound of the neighbour\'s yard', () => g.neighbourHost.debugDairy('all') || toast('This farm\'s neighbour has no dairy'));
  for (const name of DAIRY_SOUND_NAMES) button(out, `Start ${entryOf(DAIRY_SOUNDS, name, 'dairy sound').label} at the neighbour's`, () => g.neighbourHost.debugDairy(name) || toast('This farm\'s neighbour has nowhere for that'));
  show(out, 'the river', () => g.describeRiver());
  show(out, 'the river\'s sound', () => g.describeRiverSound());
  show(out, 'the warning at the river\'s crossing', () => g.riverRemarks.describe());
  show(out, 'the gravel pit', () => describeQuarry(g));
  button(out, 'Ask to be timed up the pit climb', () => g.askForPit());
  show(out, 'the village down the lane', () => g.villageHost.describe());
  show(out, 'the village\'s sound', () => g.villageHost.describeSound());
  slider(out, 'the pub\'s board (0 Monday)', () => g.world.props.village?.pubDay ?? 0, (v) => g.world.props.village?.setDate({ weekday: Math.round(v) }), 0, 6, 1);
  show(out, 'what they would bring up from earlier', () => g.earlier.describe(g.dayEvents.list));
  show(out, 'time at the pub with them', () => `${g.pubVisit.stayed.toFixed(0)} s (goodbye after ${g.pubParams.pubStay} s)`);
  for (const [where, label] of [['pub', 'the pub car park'], ['shop', 'the shop'], ['garage', 'the garage pumps'], ['parts', 'the garage parts rack']]) button(out, `Take you to ${label}`, () => g.villageHost.debugGoTo(where) || toast('Get off your vehicle first'));

  // The farm's memory and the end of the day.
  const mem = sub('The farm that remembers');
  show(mem, 'the farm that remembers', () => g.farmText());
  show(mem, 'the calendar says', () => g.dayEnd.now().text);
  show(mem, 'going home', () => g.describeGoingHome());
  show(mem, "the day's story so far", () => g.dayEnd.storyNow().join(' '));
  show(mem, 'the date', () => seasonText(g));
  show(mem, 'the show', () => g.dayEnd.describeShow());
  button(mem, 'Make today show day (judge the last quad ridden)', () => {
    g.showForced = true;
    toast('Today is show day: call it a day at the calendar');
  });
  button(mem, 'Clear the rosettes', () => {
    g.showKeeper.restore([]);
    g.trophyShelf.show([]);
    g.records.extra = [g.showKeeper.recordLine()];
    g.jobBoardView.refresh();
  });
  for (const season of SEASONS) button(mem, `Load it as ${season}`, () => reloadAsSeason(season));
  show(mem, 'field names', () => describeFieldNames(g.world.layout));
  show(mem, 'the notebook', () => `${g.discoveries.score().count} of ${g.discoveries.score().totalCount} things learnt`);
  button(mem, 'Write down everything in the notebook', () => g.discoveries.list.forEach((d) => g.discoveries.learn(d.id)));
  button(mem, 'Rub out the notebook\'s learnt page', () => (g.discoveries.forget(), g.hud.bucketOpen && g.showBucketList()));
  button(mem, 'Save the farm now', () => toast(g.saveFarm() ? 'Farm saved' : 'Not saved (a seeded game, wiped, or not started)'));
  button(mem, 'Send the girls home in their cars (then the card)', () => toast(g.sendGirlsHome() ? 'The girls are going home' : 'Nobody has a car here to go home in'));
  button(mem, 'Call it a day now (fade, save)', () => g.dayEnd.callItADay({ force: true }));
  button(mem, 'Rut the green lane and the boundary track to a bog', () => g.world.wear.setLane(1));
  button(mem, 'Dry the green lane and the boundary track out', () => g.world.wear.setLane(0));
  button(mem, 'Wipe the farm (new one next load)', () => {
    g.farmKeeper.wipe();
    toast('Farm wiped: the next load deals a new one');
  });

  // Moving you about the farm.
  const go = sub('Take me to...');
  button(go, 'the hill climb start', () => {
    const s = g.climbGates[0];
    goTo({ x: s.x - s.tx * 4, y: g.world.heightAt(s.x, s.z) + 0.5, z: s.z - s.tz * 4 });
  });
  button(go, 'the cone course start', () => {
    const s = g.coneGates[0];
    goTo({ x: s.x - s.tx * 4, y: g.world.heightAt(s.x, s.z) + 0.5, z: s.z - s.tz * 4 });
  });
  button(go, 'the rock at the top of the hill', () => {
    const v = g.flaskSpot;
    if (v) goTo({ x: v.x, y: g.world.heightAt(v.x, v.z) + 0.5, z: v.z + 2.5 });
  });
  button(go, 'the jump', () => {
    const r = g.world.layout.jumpRamp;
    if (!r) return;
    const at = rampPoint(r, r.length * 0.6, 3.5);
    goTo({ x: at.x, y: g.world.heightAt(at.x, at.z) + 0.5, z: at.z });
  });
  button(go, 'the bonfire', () => {
    const b = g.world.layout.bonfire;
    goTo({ x: b.x, y: g.world.heightAt(b.x, b.z) + 0.5, z: b.z + 5 });
  });
}
