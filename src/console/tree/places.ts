// The console tree's branches for the places: the hill fence, the lane and its visitors, the rolling road, the neighbour, the river, the
// pit, the village and its MOT. A file for each area (#1886); gameTree.ts puts them together.

import { group, type GroupNode } from '../shell.ts';
import { describeQuarry } from '../../world/dayReads.ts';
import { num, flag, text } from './values.ts';
import { debugZapFence, type AnimalButtonsGame } from '../../world/animalsHost.ts';
import type { ElectricFence } from '../../world/electricFence.ts';
import type { TreeContext } from './context.ts';

type Describes = { describe(): unknown };
/** A gate the lane's traffic host keeps: open or shut, and the console's way to swing it. */
interface LaneGate { isOpen: boolean, set(open: boolean): unknown }
/** The village's MOT, where this farm has one. */
interface Mot { describe(): unknown, params: { price: number }, debugTest(): unknown, debugForget(): unknown }

/** The game as the places' branches read it. */
export interface PlacesTreeGame extends AnimalButtonsGame {
  fence: ElectricFence;
  fenceParams: { live: number };
  trafficHost: {
    describe(): unknown;
    view: { describeSpares(): unknown, drivers: { describe(): string } | null };
    debugPass(): unknown;
    debugBackLane(): unknown;
    debugARoad(): unknown;
    gate(id: string): LaneGate | null | undefined;
    gates: ReadonlyArray<LaneGate & { id: string }>;
    turnRound: Describes & { debugStart(): unknown };
    debugKids(): unknown;
    traffic: { visit?: { kind: string } | null };
    debugVisit(kind: string, at?: unknown, how?: { parked: boolean }): unknown;
    describePost(): unknown;
    joke: { step: number };
    road: Describes & {
      params: { price: number }, debugCall(): unknown, debugPark(): unknown, describeTuner(): unknown, debugSendHome(): unknown, debugRun(): unknown,
      debugClearSheet(): unknown,
    };
  };
  world: { props: { moor?: { describe(): unknown, month: number, setDate(d: { month: number, dom: number }): unknown } | null, village?: { pubDay: number, setDate(d: { weekday: number }): void } | null }, fields: { quarry?: { pond: { rx: number, rz: number, water: number } } | null } };
  roles: { describe(): string[] };
  neighbourHost: Describes & { describeWear(): unknown, debugGreet(): unknown, debugGoTo(): unknown };
  describeRiver(): unknown;
  describeRiverSound(): unknown;
  riverRemarks: Describes;
  pitClimb?: { youArmed: boolean } | null;
  askForPit(): unknown;
  villageHost: Describes & { mot?: Mot | null, describeSound(): unknown, debugGoTo(place: string): unknown };
  hud: { toast(text: string): unknown };
  pubVisit: { stayed: number };
  pubParams: { pubStay: number };
}

type PlacesBranches = Record<'fence' | 'lane' | 'road' | 'neighbour' | 'river' | 'pit' | 'mot' | 'village', GroupNode>;

export function placesBranches({ g }: Pick<TreeContext<PlacesTreeGame>, 'g'>): PlacesBranches {
  const southGate = (): LaneGate => {
    const gate = g.trafficHost.gate('south');
    if (!gate) throw new TypeError('the lane has no south gate');
    return gate;
  };
  /** The field gates tied open in the stock gateways (world/props.ts `buildFieldGates`, #1448). */
  const fieldGates = (): Array<LaneGate & { id: string }> => (g.trafficHost.gates ?? []).filter((gt) => gt.id.startsWith('field-'));
  /** The neighbour's three field gates on the lane (world/neighbourLandProps.ts `buildLaneFieldGate`, #1492). */
  const herGates = (): LaneGate[] => ['northField', 'laneField', 'laneField1'].flatMap((id) => g.trafficHost.gate(id) ?? []);
  const fence = group(() => ({
    on: flag(() => g.fence.live, (v) => { g.fenceParams.live = v ? 1 : 0; }, 'whether the electric fence on the hill is switched on'),
    last: text(() => (g.fence.lastZap ? `${g.fence.lastZap.id} (${g.fence.lastZap.kind})` : 'nobody yet'), 'who last got a jolt from it'),
    zap: flag(() => false, (v) => v && debugZapFence(g), 'set to true: you (or the quad you are on) catch the wire now'),
  }), 'the electric fence across the hill pasture');
  const lane = group(() => ({
    now: text(() => g.trafficHost.describe(), 'what is on the lane and who is visiting'),
    spares: text(() => g.trafficHost.view.describeSpares(), 'the lane\'s spare bodies (#1827): how many of each are made behind the start card, the most of one body out at once, and how many copies were made in play (a pool that ran short, or more asked for in the tuning)'),
    drivers: text(() => g.trafficHost.view.drivers?.describe() ?? 'no drivers without the girls\' model', 'who is driving what goes by (#1740): how many are at the wheel, how many of the women are near enough to be their whole selves rather than still figures, and what each has on today'),
    pass: flag(() => false, (v) => v && g.trafficHost.debugPass(), 'set to true: a vehicle goes along the lane now'),
    backLane: flag(() => false, (v) => v && g.trafficHost.debugBackLane(), 'set to true: a vehicle sets off round Back Lane now'),
    aRoad: flag(() => false, (v) => v && g.trafficHost.debugARoad(), 'set to true: a car, van or lorry sets off down the A-road now'),
    moor: text(() => g.world.props.moor?.describe() ?? 'no moor on this farm', 'the Moor beyond Back Lane: what is on it, and the month its heather, bracken and cotton grass are dressed for'),
    moorMonth: num(() => g.world.props.moor?.month ?? 0, (v) => g.world.props.moor?.setDate({ month: Math.max(0, Math.min(11, Math.round(v))), dom: 15 }), 0, 11, '', 'the month the moor\'s plants and the hill\'s bracken are dressed for, 0 January to 11 December: 7 and 8 are the purple heather, 5 the white cotton grass, 9 the rust bracken (the new farm only)'),
    moorGate: flag(() => !!g.trafficHost.gate('moor')?.isOpen, (v) => g.trafficHost.gate('moor')?.set(!!v), 'the moor gate in Hill Pasture\'s wall onto Back Lane: true is open'),
    turnRound: text(() => g.trafficHost.turnRound.describe(), 'being turned round at the A-road\'s junctions and the lane\'s southern line: the lines, and the last time it happened'),
    turnYouRound: flag(() => false, (v) => v && g.trafficHost.turnRound.debugStart(), 'set to true: the fade to black, and you are put 25 m back up the lane from the nearest line (or 25 m east of the moor\'s stile), as if you had crossed it'),
    kids: flag(() => false, (v) => v && g.trafficHost.debugKids(), 'set to true: the neighbours\' kids ride along the lane now (they stop at the end of the drive to watch if you or a girl are near it)'),
    wearing: text(() => g.roles.describe().join('; '), 'what everyone else has on today, each dealt from her role as the girls are (#867): the neighbour, Bev, the tuner, the vehicle mover and each lane kid by her place in the line'),
    // Each reads back whether the post is on the farm now, so a refusal (a visitor still here) shows as off rather than looking like a typo (found testing #1204).
    post: flag(() => g.trafficHost.traffic.visit?.kind === 'post', (v) => v && g.trafficHost.debugVisit('post'), 'set to true: the post van comes up the drive over the cattle grid; stays off while a visitor is still on the farm'),
    postParked: flag(() => g.trafficHost.traffic.visit?.kind === 'post', (v) => v && g.trafficHost.debugVisit('post', undefined, { parked: true }), 'set to true: the post van stood at the barn as if just arrived, Bev about to get out with the parcel (#122); stays off while a visitor is still on the farm'),
    postNow: text(() => g.trafficHost.describePost(), 'Bev, the post\'s driver: what she is doing, what she has on, and the wellies joke with Jess'),
    postJoke: num(() => g.trafficHost.joke.step, (v) => (g.trafficHost.joke.step = Math.max(0, Math.min(7, Math.round(v)))), 0, 7, '', 'the step of the wellies joke Bev and Jess are on next, 0 to 7 (kept by the farm)'),
    neighbour: flag(() => false, (v) => v && g.trafficHost.debugVisit('neighbour'), 'set to true: a neighbour calls'),
    southGate: flag(() => southGate().isOpen, (v) => southGate().set(!!v), 'the south gate onto the green lane: true is open'),
    bypassGate: flag(() => !!g.trafficHost.gate('bypass')?.isOpen, (v) => g.trafficHost.gate('bypass')?.set(!!v), 'the field gate beside the drive\'s cattle grid: true is open (the new farm only)'),
    herGates: flag(() => herGates().length > 0 && herGates().every((gt) => gt.isOpen), (v) => herGates().forEach((gt) => gt.set(!!v)),
      'the neighbour\'s three field gates on the lane, into her north field, her yard field and her south one (#1492, #1520): true is all open, false shuts them'),
    yardHomeGate: flag(() => !!g.trafficHost.gate('yardHome')?.isOpen, (v) => g.trafficHost.gate('yardHome')?.set(!!v), 'the yard\'s gate onto Home Ground, in its rail: true is open (tied back)'),
    yardHayGate: flag(() => !!g.trafficHost.gate('yardHay')?.isOpen, (v) => g.trafficHost.gate('yardHay')?.set(!!v), 'the yard\'s gate onto Hay Meadow, in its hedge: true is open (tied back)'),
    yardTopGate: flag(() => !!g.trafficHost.gate('yardTop')?.isOpen, (v) => g.trafficHost.gate('yardTop')?.set(!!v), 'the yard\'s gate on the stone track north: true is open (tied back)'),
    fieldGates: flag(() => fieldGates().length > 0 && fieldGates().every((gt) => gt.isOpen), (v) => fieldGates().forEach((gt) => gt.set(!!v)),
      'the field gates tied open in every gateway where stock graze (#1448): true is all open, false shuts them all'),
  }), 'the public lane, the A-road, the visitors and the gates');
  const road = group(() => ({
    now: text(() => g.trafficHost.road.describe(), 'the tuner and her rolling road: the next road day, where she is and what is on the sheet'),
    price: num(() => g.trafficHost.road.params.price, (v) => (g.trafficHost.road.params.price = Math.round(v)), 0, 100, '£', 'what a run costs from the tin'),
    call: flag(() => false, (v) => v && g.trafficHost.road.debugCall(), 'set to true: the tuner comes in with the rolling road now, whatever the day'),
    parked: flag(() => false, (v) => v && g.trafficHost.road.debugPark(), 'set to true: the tuner is stood at the barn in her Crag as if just arrived, and steps out to set up (#1507)'),
    tuner: text(() => g.trafficHost.road.describeTuner(), 'the tuner herself: what she has on today and what she is doing'),
    sendHome: flag(() => false, (v) => v && g.trafficHost.road.debugSendHome(), 'set to true: she packs up and goes (once nothing is on the rollers)'),
    run: flag(() => false, (v) => v && g.trafficHost.road.debugRun(), 'set to true: a free run for the quad sat on the rollers (engine running, out of gear)'),
    clearSheet: flag(() => false, (v) => v && g.trafficHost.road.debugClearSheet(), 'set to true: take the results sheet down and forget every run'),
  }), 'the rolling road, which comes on certain days');
  const neighbour = group(() => ({
    now: text(() => g.neighbourHost.describe(), 'where the neighbour is and what she did last'),
    wearing: text(() => g.neighbourHost.describeWear(), 'what she has on today, dealt from her role as the girls\' clothes are, so it changes from day to day (#867)'),
    hello: flag(() => false, (v) => v && g.neighbourHost.debugGreet(), 'set to true: she says hello now'),
    go: flag(() => false, (v) => v && g.neighbourHost.debugGoTo(), 'set to true: put you on foot at her gate'),
  }), 'the neighbour over the lane');
  const river = group(() => ({
    now: text(() => g.describeRiver(), 'where you are at the river (on the crossing, on a riffle, in a deep pool, on the bank) and how far up it is'),
    sound: text(() => g.describeRiverSound(), 'how loud the river is where you are: its babble and murmur, the willows and how often a bird calls (#999)'),
    warn: text(() => g.riverRemarks.describe(), 'why a girl did or didn\'t warn you when you last came down to the crossing: how long ago, who said it or what stopped her, and how far off each girl was, what she was at and whether she could (#1684)'),
  }), 'the river past the pasture, and its crossing');
  const pit = group(() => ({
    now: text(() => describeQuarry(g), 'where you are at the gravel pit, how it is dealt on this farm, and the pit climb'),
    ask: flag(() => !!g.pitClimb?.youArmed, (v) => v && g.askForPit(), 'set to true: ask to be timed up the pit climb now (the clock runs when you ride through the start cones)'),
    pond: text(() => { const q = g.world.fields.quarry; return q ? `${q.pond.rx.toFixed(1)} by ${q.pond.rz.toFixed(1)} m, ${q.pond.water} m of water` : 'none'; }, 'the pit\'s pond'),
  }), 'the gravel pit north of the barley field, and its pit climb');
  const mot = group(() => ({
    now: text(() => g.villageHost.mot?.describe() ?? 'no village on this farm', 'each Tor or Crag: when it was last tested and how it went'),
    price: num(() => g.villageHost.mot?.params.price ?? 0, (v) => g.villageHost.mot && (g.villageHost.mot.params.price = Math.round(v)), 0, 200, '£', 'what a test costs from the tin'),
    test: flag(() => false, (v) => v && (g.villageHost.mot?.debugTest() || g.hud.toast('Park a Tor or Crag in the MOT bay first')), 'set to true: a free test of the Tor or Crag in the bay, at once'),
    forget: flag(() => false, (v) => v && g.villageHost.mot?.debugForget(), 'set to true: forget every test and certificate'),
  }), 'the MOT at Hollis Motors (tp to motbay to park, tp me to mot for the clipboard)');
  const village = group(() => ({
    now: text(() => g.villageHost.describe(), 'the village down the lane: its limit, what was last bought and the fuel prices'),
    sound: text(() => g.villageHost.describeSound(), 'how far into Nether Thornby\'s sound you are and how loud each part of it is where you stand (#1027)'),
    stayed: text(() => `${g.pubVisit.stayed.toFixed(0)} s at the pub with both girls (they say goodbye after ${g.pubParams.pubStay} s)`, 'how long you and the girls have been at the pub'),
    pubDay: num(() => g.world.props.village?.pubDay ?? 0, (v) => g.world.props.village?.setDate({ weekday: Math.max(0, Math.min(6, Math.round(v))) }), 0, 6, '', 'the day the board outside the pub is chalked for, 0 Monday to 6 Sunday (#1543); it is the farm\'s own again when the game next loads'),
    pub: flag(() => false, (v) => v && g.villageHost.debugGoTo('pub'), 'set to true: put you on foot in the pub car park'),
    shop: flag(() => false, (v) => v && g.villageHost.debugGoTo('shop'), 'set to true: put you on foot outside the shop'),
    garage: flag(() => false, (v) => v && g.villageHost.debugGoTo('garage'), 'set to true: put you on foot at the garage pumps'),
    parts: flag(() => false, (v) => v && g.villageHost.debugGoTo('parts'), 'set to true: put you on foot at the garage parts rack'),
  }), 'the village down the lane (Nether Thornby): its pub, shop and garage');

  return { fence, lane, road, neighbour, river, pit, mot, village };
}
