import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { HandJob, HAND, DEFAULT_HAND_JOB_PARAMS, HAND_JOB_PARAM_RANGES, WHEEL_JOB_KINDS, BRAKE_JOB_KINDS, airByHand, jobSpec, jobWheel, wheelWords, handedTool, isSpanner, isSpot, yardFilter } from './handJob.ts';
import type { HandJobParams, HandJobSpec, HandPart, HandStep } from './handJob.ts';
import { PARTS as SHELF_PARTS, fetchText, newParts, type Spares } from './spares.ts';
import { BenchJob, JOBS, offFirst, withEngineRunning, type BenchParams, type JobShelf } from './benchJobs.ts';
import { type JobEvent, type StepDef, type Turner } from './jobShapes.ts';
import { needs } from '../core/needs.ts';
import { TOOL_BY_ID, type ToolKit } from '../items/toolKit.ts';
import { buildPlugPart } from './partModels.ts';
import { DEFAULT_COOLANT_BOTTLE_PARAMS } from '../items/coolantBottle.ts';
import { fittingSpotlamps } from '../vehicle/spotlampModel.ts';
import { fittingSnowBlade } from '../vehicle/snowBladeModel.ts';
import { TUNE_WAYS, STOCK_KIND, VALVE_WHEELS, isTuneKind, stockKey } from './tuneSteps.ts';
import { bleedTurner } from './fuelAirSteps.ts';
import { MaterialPool } from '../core/materialPool.ts';
import { isRecord } from '../core/saveData.ts';
import { POD_OF_JOB, showSilencer, isKitYardKind, kitWhyNot, type PodRackLike } from './kitYardSteps.ts';
import type { ItemInteraction, ItemPrompt } from '../items/itemShapes.ts';
import type { Interactable } from '../interaction/interaction.ts';
import type { KeyChip } from '../interaction/prompt.ts';
import { partReport, reportText, middleOf, lookFrom, drawsSomething, shownMiddle, nodeMiddle, type PartAim, type PartReach, type ReachWorld } from './partReach.ts';
import { PartFlash } from './partFlash.ts';
import { DEFAULT_HOLD_METER_PARAMS, HOLD_METER_PARAM_RANGES, holdMeter, meterWords, screenOpen, turnMeter, type HoldMeter, type HoldMeterParams, type MeterWords } from './holdMeter.ts';
import { GLOW, glowPulse } from './yardGlow.ts';
import { WorkshopAudio, WORKSHOP_SOUND_PARAM_RANGES, HAND_SOUNDS, HOLD_SOUNDS, isHandSound, type HandSoundKind, type WorkshopHub } from '../audio/workshopAudio.ts';
import { stepSound, laidSound, type StepSound } from './handSound.ts';
import { stream } from '../core/random.ts';
import { buildingBlocks } from '../npc/sight.ts';
import type { Building } from '../npc/detour.ts';
import type { ToolGirl, WheelOption } from './toolBoard.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';
import type { QuadPod } from '../vehicle/quad.ts';

/** A vehicle, as a job by hand finds its parts on its model and watches it while the job is on. */
export type HandUnit = QuadUnit; // the real one the game hands in (#1891)

/** The bench, as a job by hand works through it: its menu's job, the old part held up, and what it says. */
export interface HandBench {
  manual?: { guide: boolean } | null;
  held: unknown;
  params: BenchParams;
  asIfOpen(unit: HandUnit | null, job: BenchJob, run: () => unknown): BenchJob | null; // the job as `run` left it
  putPart(choice: string, pocket?: boolean): void; // `pocket`: in the yard an old part goes in your pocket (#2190)
  clearPart(): void;
  say(key: string, kind?: string): void;
  handle(events: JobEvent[], look?: boolean): void;
  unitAtBench(): HandUnit | null;
  startByHand(unit: HandUnit, kind: string, spec: HandJobSpec): void;
  readonly isOpen?: boolean; // the bench's menu is open
}

/** The game, as a job by hand reads it. */
export interface HandJobGame {
  scene: THREE.Object3D;
  camera: THREE.Camera;
  interaction: ItemInteraction & { items?: Interactable[], focused?: Interactable | null }; // everything you can look at, for the report's looks (#2117), and what you look at now (#2118)
  hud: { toast(text: string, seconds?: number): void, setMeter?(meter: HoldMeter | null, look: HoldMeterParams): void, readonly bucketOpen?: boolean, readonly helpOpen?: boolean };
  // The screens that open over the game without a page class or taking the look, which the hold meter hides under (#2187).
  farmMap?: { isOpen: boolean } | null;
  console?: { visible: boolean } | null;
  debugGui?: { visible: boolean } | null;
  photos?: { modeActive: boolean } | null;
  audioHub?: (WorkshopHub & { useCue?: (name: string) => void }) | null; // the workshop's own sounds play through it too (#2191)
  seed?: number; // the day's, for the workshop sounds' stream
  // Which way you look and how far you reach, for `byhand aim` and the report (#2117): a stand-in may have neither.
  player: { isRiding: boolean, position: THREE.Vector3, yaw?: number, pitch?: number, params?: { interactRange: number, eyeHeight: number }, lookEnabled?: boolean };
  // The open toolbox's parts on the vehicle by it, for the report and the flash with no job on (yardPick.ts, #2117).
  // And their glow, taken off as a job starts (#1870).
  yardPick?: { unit: { label: string, quad: { model: THREE.Object3D } } | null, groups: { part: string, name: string, node: THREE.Object3D, at: HandPart | null }[], proxies: THREE.Mesh[], unglow?(): void } | null;
  input?: { wasPressed?: (code: string) => boolean, isDown?: (code: string) => boolean } | null;
  units: HandUnit[];
  spares: (JobShelf & Partial<Pick<Spares, 'inHand' | 'fit' | 'move' | 'unlay'>>) | null; // the new part in your hands, and fitting it (#2189)
  world?: { groundHeightAt?: (x: number, z: number) => number, farDetail?: { wake?(root: THREE.Object3D): void } | null, sightBuildings?: Building[] } | null;
  shed?: { has(id: string, day: number | undefined): boolean } | null;
  farm?: { day: number } | null;
  toolBoard?: { kit: ToolKit, models: Record<string, THREE.Object3D>, sync(): void } | null;
  workshop?: {
    offStock(unit: HandUnit | null): string[];
    turnerFor(unit: HandUnit, kind: string): Turner | null;
    resetOne(unit: HandUnit | null, key: string): void;
    pressureWhyNot?(unit: HandUnit): string | null; // why the compressor's line doesn't reach it: then the tyres are aired by hand (#2121)
    turnWays?(kind: string): string | null; // what each way of a setting does, short, for the prompt while it waits (#2211)
  } | null;
  pods?: Record<string, QuadPod> | null;
  podRack?: PodRackLike | null;
  power?: { batteryIn?: (unit: HandUnit) => unknown } | null;
  coolantBottle?: { params: { capSafeHeat: number } } | null;
}

/** A wheel's size in its own frame (HandJobHost.wheelSize), kept on its node's userData once measured. */
interface WheelSize {
  r: number;
  w: number;
  cx: number;
}

function isWheelSize(x: unknown): x is WheelSize {
  return isRecord(x) && typeof x.r === 'number' && typeof x.w === 'number' && typeof x.cx === 'number';
}

/** A mesh's emissive colour, where its material has one (a lit material: the standard one, Lambert's, Phong's). */
function emissiveOf(m: THREE.Material): THREE.Color | null {
  return 'emissive' in m && m.emissive instanceof THREE.Color ? m.emissive : null;
}

const LEAVE_AT = new THREE.Vector3(); // where the vehicle stands, for walking away from it (#2186)

/** The chip on a turned part that says a tap of E is "done" (#2186), as the rack's says a tap takes a load off: the play by hand looks for it. */
export const TAP_DONE = 'Tap when it is right: done';
/** The chip that says Shift held with E turns the setting the other way (#2186). */
export const OTHER_WAY_CHIP = 'Hold it as well to turn the other way';

/** What a turning step's setting reads now: every turner a turn step has says (workshop.ts turnerFor, fuelAirSteps.ts bleedTurner). */
function readingOf(turner: Turner, stepId: string): string {
  if (!turner.reading) throw new TypeError('The turner has no reading');
  return turner.reading(stepId);
}

/** A mesh's one material, or null where it has several. */
function oneMaterial(o: THREE.Mesh): THREE.Material | null {
  return Array.isArray(o.material) ? null : o.material;
}

/**
 * A job done by hand in the running game (#220): the bench starts it, its menu goes, and you do each step on the vehicle itself with what is
 * in your hands (handJob.js says what happens). Each part the job works on gets something to look at (a proxy on its node on the model); the
 * part the guide is on glows softly; the tool you turn a fixing with sits on it, its working end on the part and turning, your hand out of
 * shot as ever (#201). The old part comes out in your fingers and is held up as the bench's look step does (bench.js holdUp); E lays it on
 * the bench, B puts it back in. A girl near you hands you the tool the step wants if you ask (her wheel). The bench builds this as `hand`.
 */
/** A job's kind from the console's lower-case words (plugtyre is plugTyre). */
const kindOf = (kind: string): string => Object.keys(JOBS).find((k) => k.toLowerCase() === String(kind).toLowerCase()) ?? kind;

/** What a slip not held on says (#1466): a screwdriver cams out of screws, a spanner is the wrong size, the socket set's sockets won't go on. */
export function slipText(tool: string, part: string): string {
  if (tool === 'socketSet') return `The socket set won't get on the ${part}: it wants a spanner`;
  if (isSpanner(tool)) return `The ${TOOL_BY_ID[tool].name} is the wrong size for the ${part}`;
  return `The ${TOOL_BY_ID[tool].name} cams out of the ${part}'s screws`;
}

/** The parts the report and the flash are on (#2117): a job by hand's, or the open toolbox's, with the vehicle they are on. */
interface TargetSet {
  title: string;
  model: THREE.Object3D;
  parts: PartAim[];
}

const REACH = 1.6; // m from the part: you have to be stood at it
const WHOLE_REACH = 3.2; // m to a whole part (a tarp, #2120): as far as you reach anything (player/playerParams.ts), so the far end of the cloth is on it, not on the vehicle under it

// The plug spanner's hex end over the plug's hex (partModels.js plug: hex 16 mm, its washer 56.5 mm up from the terminal; toolModels.ts
// plugSpanner: its hex from 105 to 135 mm up the tube), in the plug seat's frame, whose +y is out of the head along the plug.
const PLUG_AT = 0.0565; // the plug's terminal end, so its washer sits on the head's face at the seat
/**
 * How each tool sits on the plug, in the seat's frame: the plug spanner's tube down over it, its hex over the plug's; a ring spanner flat
 * across the top of the hex it's too small to go round (toolModels.ts: the ring's middle `size / 1000 + 0.007` up the tool, round its z). Anything else
 * that slips (the socket set's case) isn't put on the plug at all.
 */
const ON_PLUG: Record<string, { at: [number, number, number], turn: [number, number, number] } | undefined> = {
  plugSpanner: { at: [0, PLUG_AT + 0.0765, 0], turn: [Math.PI, 0, 0] },
  spanner10: { at: [0, PLUG_AT - 0.045 + 0.003, 0.017], turn: [-Math.PI / 2, 0, 0] }, // too small to go round a 16 mm hex: on top of it, skidding
  spanner13: { at: [0, PLUG_AT - 0.045 + 0.003, 0.02], turn: [-Math.PI / 2, 0, 0] },
};

/** The new plug as it sits in the head: no feeler gauge in its gap, and its thread and nose down out of sight. Made once, at load. */
function headPlug(): THREE.Group {
  const plug = buildPlugPart({ part: 'plug', kind: 'healthy', gap: 0.7 });
  for (const c of plug.children) c.visible = c === plug.userData.spin;
  for (const c of plug.userData.spin.children) if (c.position.y > 0.057) c.visible = false;
  return plug;
}

/** The sound of a turn step's click (useAudio.ts): a foot pump's stroke, air let out by a thumb on the valve (#2121), or a tool's tap. */
export function clickCue(act: HandStep | null | undefined): string {
  return act?.pumped ? 'pump' : act?.vented ? 'hiss' : 'tap';
}

export class HandJobHost {
  declare game: HandJobGame;
  declare bench: HandBench;
  declare params: HandJobParams;
  declare hand: HandJob | null;
  declare unit: HandUnit | null;
  declare proxies: Record<string, THREE.Mesh>;
  declare off: Record<string, boolean | undefined>;
  declare plug: THREE.Group;
  declare spin: THREE.Group;
  declare pose: THREE.Group;
  declare holder: THREE.Group;
  declare xrayed: Map<THREE.Mesh, THREE.Material>;
  declare faded: Map<THREE.Mesh, THREE.Material>;
  declare materials: MaterialPool;
  declare proxyShape: THREE.SphereGeometry;
  declare proxyLook: THREE.MeshBasicMaterial;
  declare wholeBounds: THREE.Box3;
  declare eyeAt: THREE.Vector3;
  declare partAt: THREE.Vector3;
  declare ray: THREE.Raycaster;
  declare lookIn: number;
  declare cutFor: { node: THREE.Object3D, model: THREE.Object3D, step: unknown, own: Set<THREE.Object3D>, meshes: THREE.Mesh[] } | null;
  declare angle: number;
  declare pulse: number;
  declare sounds: WorkshopAudio;
  declare soundAt: THREE.Vector3;
  declare holdSound: HandSoundKind | null;
  declare holdFresh: boolean;
  declare eHeld: boolean;
  declare yard: boolean;
  declare nodes: Record<string, THREE.Object3D | undefined>;
  declare hidden: THREE.Object3D[];
  declare findIn: number;
  declare lookedAt: string | null | undefined;
  declare lying: THREE.Object3D | null | undefined;
  declare wheelSide: number | undefined;
  declare snug: boolean;
  declare podTried: unknown;
  declare capWas: THREE.Object3D | null | undefined;
  declare coversWere: THREE.Object3D[] | undefined;
  declare onPart: string | null | undefined;
  declare flash: PartFlash;
  declare meterParams: HoldMeterParams;
  declare meterShown: boolean;
  declare overMeter: HoldMeter | null;
  declare overFor: number;

  constructor(game: HandJobGame, bench: HandBench) {
    this.game = game;
    this.bench = bench;
    this.params = { ...DEFAULT_HAND_JOB_PARAMS };
    registerTuning(TUNE.items, 'Jobs by hand', this.params, HAND_JOB_PARAM_RANGES);
    this.meterParams = { ...DEFAULT_HOLD_METER_PARAMS }; // the meter by the prompt while E is held on a step (#2187): its size and place
    registerTuning(TUNE.items, 'Hold meter', this.meterParams, HOLD_METER_PARAM_RANGES);
    this.meterShown = false;
    this.overMeter = null; // the meter as a hold ran past its window, kept up `overShow` seconds while E stays down
    this.overFor = 0;
    this.hand = null; // the HandJob under way
    this.unit = null;
    this.proxies = {}; // part key -> its proxy, made the first time a job needs it and moved to each vehicle's node
    this.off = {}; // parts taken off (the cap): moved aside until the job is done
    this.plug = headPlug(); // the plug model in the head while the cap is off, in the scene only then
    this.spin = new THREE.Group(); // the tool on the part: turned about the plug's axis while you hold E
    this.pose = new THREE.Group(); // and set on it as that tool sits (ON_PLUG)
    this.holder = new THREE.Group();
    this.holder.add(this.spin);
    this.spin.add(this.pose);
    this.xrayed = new Map(); // mesh -> its own material, for what the job works with while it draws over the bodywork (glow)
    this.faded = new Map(); // mesh -> its own material, while it is see-through between you and the part
    // The copies the glow and the see-through bodywork draw with, made at load, and what every part's proxy is: none is made in a job (#1806).
    // (two more of the plain kind than the glow wants, for the flash's two looks below)
    this.materials = new MaterialPool([[THREE.MeshStandardMaterial, 48], [THREE.MeshBasicMaterial, 10]]);
    this.materials.top();
    this.proxyShape = new THREE.SphereGeometry(0.045, 8, 6);
    this.proxyLook = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }); // two-sided for a whole part's own shape, met from either side (#2120)
    // The flash's ball and its two looks (#2117), made here beside the unseen ones so a flash builds nothing in play (#1806): copies of the
    // unseen look from the pool, shown, unlit and drawn over everything, as a debug marker is, so a target buried in the bodywork shows.
    const flashLook = (colour: number): THREE.MeshBasicMaterial => {
      const m = this.materials.take(this.proxyLook);
      Object.assign(m, { visible: true, depthTest: false, depthWrite: false, transparent: true, opacity: 0.85, toneMapped: false });
      m.color.setHex(colour);
      return m;
    };
    const bright = flashLook(0xffe14d);
    this.flash = new PartFlash(new THREE.Mesh(this.proxyShape, bright), bright, flashLook(0xff2a1a));
    this.wholeBounds = new THREE.Box3(); // and where it is, to tell whether you are stood at it (near)
    this.eyeAt = new THREE.Vector3(); // your eye and the step's part, for whether a wall is between (inSight)
    this.partAt = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
    this.lookIn = 0;
    this.cutFor = null; // the step's part and the vehicle's drawn meshes, gathered once for the step rather than every look (seeThrough)
    this.angle = 0;
    this.pulse = 0;
    // The workshop's own sounds (#2191), each step's from what it is done with and on, heard at the step's part; their levels in the Tune tab.
    this.sounds = new WorkshopAudio(game.audioHub ?? null, stream(game.seed ?? 0, 'workshopSound'));
    registerTuning(TUNE.items, 'Workshop sounds', this.sounds.params, WORKSHOP_SOUND_PARAM_RANGES);
    this.soundAt = new THREE.Vector3();
    this.holdSound = null; // the sound of the hold under way, let go when a frame passes without E held on it
    this.holdFresh = false;
    this.eHeld = false;
  }

  get active(): boolean {
    return !!this.hand;
  }

  /** The job by hand under way, where the code here takes one as on. */
  get handNow(): HandJob {
    return needs(this.hand, 'the job by hand');
  }

  /** The vehicle the job by hand is on, where the code here takes one as on. */
  get unitNow(): HandUnit {
    return needs(this.unit, 'the vehicle the job by hand is on');
  }

  /** The spec to do `kind` on `unit` by hand, or null when the menu does it (no spec for it, or a step of a full service). */
  specFor(unit: HandUnit, kind: string, service = false): HandJobSpec | null {
    if (service) return null;
    if (isTuneKind(kind)) return this.tuneSpec(unit, kind);
    // The filter by hand is washed at the parts washer (#1462), shed kit you may not have bought: without one it runs in the menu as before.
    if (kind === 'filter' && this.game.shed && !this.game.shed.has('washer', this.game.farm?.day)) return null;
    if (!WHEEL_JOB_KINDS.includes(kind) && !BRAKE_JOB_KINDS.includes(kind) && kind !== 'crash') return jobSpec(unit?.model, kind); // by its model: a second Farm 300 has the same spec
    // A wheel job is on the wheel it is for (#1459): the punctured one, the leaking bead's, the worn end's; a brake or bearing job's, the
    // hot one's or the grumbling one's (#1467).
    const wheels = unit?.quad?.layout?.wheels;
    const i = jobWheel(kind, unit?.quad?.faults, unit?.quad?.tyres);
    return wheels?.[i] ? jobSpec(unit.model, kind, { wheel: wheels[i].name, where: wheelWords(wheels, i) }) : jobSpec(unit?.model, kind);
  }

  /**
   * A tuning job's spec on `unit` (#1470): a tyre job goes round the valves of the wheels it really has (a bike's two), and back to stock
   * has a step only for each setting that is off stock (workshop.js offStock). Null when there is nothing for it to do.
   */
  tuneSpec(unit: HandUnit | null, kind: string, { wheel = null, byHand = null }: { wheel?: string | null, byHand?: boolean | null } = {}): HandJobSpec | null {
    const wheels = new Set((unit?.quad?.tyres?.realWheels ?? []).map((w) => unit?.quad.layout?.wheels?.[w.i]?.name?.replace(/^wheel_/, '')).filter(Boolean));
    // The tyres with no compressor's line in reach (#2121), or at a tyre valve with no job on (`byHand`): the foot pump, or a thumb.
    const air = (spec: HandJobSpec | null): HandJobSpec | null => {
      const hand = byHand ?? (!!unit && !!this.game.workshop?.pressureWhyNot?.(unit));
      return spec && hand ? airByHand(spec, kind) : spec;
    };
    if (kind === STOCK_KIND) {
      // Only the settings off stock that this vehicle has a part for (a CVT's springs are its pulley step); a car's or the tractor's
      // clutch row has none, and is put back as the job starts (start). Nothing with a part to do: no job, the panel puts it back at once.
      const all = jobSpec(unit?.model, kind);
      const only = (this.game.workshop?.offStock(unit) ?? []).flatMap((k) => (k === 'clutch' ? ['clutch', 'pulley'] : [k])).filter((id) => all?.steps[id]);
      return only.length ? air(jobSpec(unit?.model, kind, { only })) : null; // (none without a vehicle: offStock has nothing for it)
    }
    // A tyre job goes round the valves of the wheels the vehicle has, or just the one at a valve with no job on (tyreValves.ts).
    const only = TUNE_WAYS[kind]?.key === 'tyres' ? VALVE_WHEELS.filter((w) => (!wheels.size || wheels.has(w)) && (!wheel || w === wheel)) : null;
    if (only && !only.length) return null;
    return air(jobSpec(unit?.model, kind, { only }));
  }

  get kit(): ToolKit | null {
    return this.game.toolBoard?.kit ?? null;
  }

  /** Whether the guide names the step and picks out its part: off when you have turned the steps on the card off, so the workshop manual is the only place they are (#221). */
  get guiding(): boolean {
    return this.bench.manual?.guide ?? true;
  }

  // Starting and stopping -------------------------------------------------------------------------------------------

  /**
   * Starts `job` (a BenchJob) on `unit` by hand, with its spec. `yard` is a job started from the toolbox away from the bench (#1458): only
   * the box's tools are to hand, and the old part goes in your pocket rather than on the bench.
   */
  start(unit: HandUnit, job: BenchJob, spec: HandJobSpec, { yard = false }: { yard?: boolean } = {}): boolean {
    this.stop();
    this.game.yardPick?.unglow?.(); // the open toolbox's parts off their glow first, so this job's own glow takes each from its own material (#1870)
    this.unit = unit;
    this.yard = yard;
    this.hand = new HandJob(job, spec, this.params);
    // A tuning job's setting moves as its turn step clicks round (#1470): the toolbox keeps the vehicle's settings and stock.
    if (isTuneKind(job.kind)) job.turner = this.game.workshop?.turnerFor(unit, job.kind) ?? null;
    // The lift pump's lever (#1613): a stroke each click while E is held, until the fuel runs through with no air in it.
    if (job.kind === 'bleed') job.turner = bleedTurner(unit.quad, needs(job.def.steps.find((s) => s.kind === 'turn')?.each, "the bleed's stroke"), () => this.game.hud.toast('Nothing in the tank to push through: put some red diesel in first', 3));
    // Back to stock: a setting off stock with no part on this vehicle to do it by (a car's or the tractor's clutch row) goes back now.
    if (job.kind === STOCK_KIND) for (const k of this.game.workshop?.offStock(unit) ?? []) if (!Object.entries(spec.steps).some(([id, a]) => a && stockKey(id) === k)) this.game.workshop?.resetOne(unit, k);
    this.nodes = {};
    this.hidden = (spec.hides ?? []).map((n) => unit.quad.model.getObjectByName(n)).filter((o): o is THREE.Object3D => !!o?.visible);
    for (const o of this.hidden) o.visible = false; // lifted off while the job is on (the Griffin's engine cover)
    this.findIn = 0.5;
    this.findParts();
    this.sync();
    return true;
  }

  /** The job is over (done, put back, or the vehicle moved): everything back as it was. */
  stop(): void {
    if (!this.hand) return;
    if (this.bench.held) this.bench.asIfOpen(this.unit, this.hand.job, () => this.bench.putPart('back')); // the old part held up goes back in
    this.game.spares?.unlay?.(); // a new part laid ready by its part goes back on the shelf; one in your hands stays there (#2189)
    this.hand = null;
    this.showMeter();
    this.lookedAt = null;
    this.off = {};
    this.layWheel(false);
    for (const o of this.hidden ?? []) o.visible = true;
    this.hidden = [];
    if (this.unit?.quad.model) fittingSpotlamps(this.unit.quad.model, null); // a pair not finished comes off again (#1468)
    if (this.unit?.quad.model) fittingSnowBlade(this.unit.quad.model, null); // a blade half on or half off is as it was (#1469)
    this.unglow();
    this.unfade();
    this.cutFor = null; // nothing of this vehicle's kept for the next job
    this.sync();
    this.bench.clearPart();
    for (const p of Object.values(this.proxies)) p.removeFromParent();
    for (const n of Object.values(this.nodes ?? {})) if (n?.userData.handMarker) n.removeFromParent(); // the brake's and bearing's markers (#1467)
    this.unit = null;
  }

  // The parts ------------------------------------------------------------------------------------------------------

  /**
   * Finds each part the spec names on the vehicle's model and puts something to point at on it (#222). One under the seat is only built
   * the first time the seat comes off (underSeat.js), so those not there yet are looked for again now and then while the job is on.
   */
  findParts(): void {
    const model = this.unitNow.quad.model;
    for (const [key, p] of Object.entries(this.handNow.parts)) {
      const from = p.fixture ? this.game.scene : model; // the parts washer stands in the barn, not on the vehicle (#1460)
      // A wheel's tyre and valve go with it to the floor; a brake or a bearing behind it stays on its mounting (#1467).
      const node = p.inboard ? this.behindWheel(model, p) : p.crack ? this.crackMark() : p.near ? this.nearMark(model, p) : p.spot ? this.spotMark(model, p) : p.loose && this.lying ? this.lying : this.nodes[key]?.name === p.node ? this.nodes[key] : from?.getObjectByName(p.node);
      if (!node || this.nodes[key] === node) continue;
      this.nodes[key] = node;
      this.proxyFor(key);
    }
  }

  /**
   * A marker for a part behind wheel `p.node` (#1467): the caliper or brake drum behind it and up a little, or the bearing at its axle,
   * on the wheel's mounting rather than the wheel, so it is still there when the wheel is off. No model draws them on every vehicle, so it
   * is made the first time a job wants it and taken away when the job ends.
   */
  behindWheel(model: THREE.Object3D | null | undefined, p: HandPart): THREE.Object3D | null {
    const wheel = model?.getObjectByName(p.node);
    if (!model || !wheel?.parent) return null;
    const name = `${p.at}Of:${p.node}`; // not starting wheel_, which is how the wheel itself is found
    let marker = wheel.parent.children.find((o) => o.name === name);
    if (marker) return marker;
    const { r, w, cx } = this.wheelSize(wheel);
    // Outboard, by where the wheel is on the vehicle and the middle of its width: a wheel is only put at its place once the vehicle has run a frame.
    model.updateWorldMatrix(true, true);
    const s = Math.sign(model.worldToLocal(wheel.localToWorld(new THREE.Vector3(cx, 0, 0))).x) || 1;
    marker = new THREE.Object3D();
    marker.name = name;
    marker.userData.handMarker = true;
    // The track rod (#1469): in from the wheel at its axle's height, a little behind it, where the rod meets the hub's steering arm.
    const rod = new THREE.Vector3(cx - s * (w + 0.1), 0, -r * 0.25);
    marker.position.copy(wheel.position).add(p.at === 'axle' ? new THREE.Vector3(cx - s * w * 0.3, 0, 0) : p.at === 'rod' ? rod : new THREE.Vector3(cx - s * w * 0.7, r * 0.45, -r * 0.3));
    wheel.parent.add(marker);
    return marker;
  }

  /**
   * A marker at the cracked plastic (#1469): the middle of the crack on whichever piece has cracked (plasticMarks.js finds where each piece
   * is), on the body so it goes where the vehicle goes, made the first time the job wants it and taken away when it ends. Null with nothing
   * cracked, so the job's steps have nowhere to go.
   */
  crackMark(unit: HandUnit | null = this.unit): THREE.Object3D | null {
    const quad = needs(unit, 'the vehicle with the crack').quad;
    const site = quad.plasticMarks?.sites?.[quad.faults.plasticPiece];
    const root = quad.model.getObjectByName('bodyRoot');
    if (!site || !root) return null;
    let marker = root.children.find((o) => o.name === 'plasticCrack');
    if (marker) return marker;
    marker = new THREE.Object3D();
    marker.name = 'plasticCrack';
    marker.userData.handMarker = true;
    marker.position.copy(site.point).addScaledVector(site.normal, 0.01);
    root.add(marker);
    return marker;
  }

  /**
   * A marker for a part no model draws, beside the first of `p.near` the model has (#1470): the rev limiter's plug in the loom by the plug
   * lead, `p.offset` from the lead's cap in its parent's frame. Made the first time a job wants it and taken away when the job ends.
   */
  nearMark(model: THREE.Object3D | null | undefined, p: HandPart): THREE.Object3D | null {
    const by = (p.near ?? []).map((n) => model?.getObjectByName(n)).find(Boolean);
    if (!by?.parent) return null;
    let marker = by.parent.children.find((o) => o.name === p.node);
    if (marker) return marker;
    marker = new THREE.Object3D();
    marker.name = p.node;
    marker.userData.handMarker = true;
    marker.position.copy(by.position).add(new THREE.Vector3(...(p.offset ?? [0, 0, 0])));
    by.parent.add(marker);
    return marker;
  }

  /**
   * A marker at `p.spot` on the vehicle's model, in its own frame (#1613): a tank cap where the model draws none to name. Made the first
   * time a job wants it and taken away when the job ends, as the others are.
   */
  spotMark(model: THREE.Object3D | null | undefined, p: HandPart): THREE.Object3D | null {
    if (!model) return null;
    let marker = model.children.find((o) => o.name === p.node);
    if (marker) return marker;
    marker = new THREE.Object3D();
    marker.name = p.node;
    marker.userData.handMarker = true;
    const [x, y, z] = needs(p.spot, `where the ${p.name} is marked`);
    marker.position.set(x, y, z);
    model.add(marker);
    return marker;
  }

  /**
   * Something to look at on part `key`: a small ball round its node's middle, carried on the node so it goes where the vehicle goes. A
   * `whole` part (a tarp, #2120) is the node's own shape instead, its geometry shared, so a look anywhere on it is on the part.
   */
  proxyFor(key: string): THREE.Mesh {
    let proxy = this.proxies[key];
    if (!proxy) {
      proxy = new THREE.Mesh(this.proxyShape, this.proxyLook);
      this.proxies[key] = proxy;
      this.game.interaction.add({
        target: proxy,
        priority: 2,
        isAvailable: () => this.available(key),
        range: () => (this.hand?.parts[key]?.whole ? WHOLE_REACH : REACH + 0.6),
        // A look near the part is enough (#2118): within its cone it beats the vehicle it is on. Only the parts the job works on reach out;
        // a part it only names (#222) and a whole part (a tarp, its own shape) take only a look dead on, which the step's part still beats.
        cone: () => (this.hand?.uses(key) && !this.hand.parts[key]?.whole ? this.params.coneDegrees : 0),
        coneFirst: () => this.hand?.act?.on === key, // the step's part, over another whose cone takes the look too
        prompt: () => this.prompt(key),
        feedback: 'own', // a step's own sound (latch, the spanner turning or slipping) and the part moving
        interact: () => this.use(key),
        hold: (dt) => this.holdOn(dt),
        holdSound: 'own', // each step's own (handSound.ts, #2191)
      });
    }
    const node = needs(this.nodes[key], `the ${key}'s node`);
    node.add(proxy);
    const whole = !!this.hand?.parts[key]?.whole && node instanceof THREE.Mesh;
    proxy.geometry = whole ? node.geometry : this.proxyShape;
    if (whole) proxy.position.set(0, 0, 0);
    else proxy.position.copy(this.proxySpot(node, this.hand?.parts[key]));
    return proxy;
  }

  /**
   * The node part `p` is on, on `unit`'s model, a marker made where no model draws it (findParts's way without a job on): the toolbox's
   * parts in the yard (#1616, yardPick.js). Null when the model hasn't it.
   */
  partNode(unit: HandUnit | null | undefined, p: HandPart): THREE.Object3D | null {
    const model = unit?.quad?.model;
    if (!model) return null;
    if (p.fixture) return this.game.scene?.getObjectByName(p.node) ?? null;
    return p.inboard ? this.behindWheel(model, p) : p.crack ? this.crackMark(unit) : p.near ? this.nearMark(model, p) : p.spot ? this.spotMark(model, p) : model.getObjectByName(p.node) ?? null;
  }

  /**
   * Where on `node` to point at part `part`, in its frame. `model`, given only outside a job (#1616), puts a wheel's parts on its outer face
   * by which side of `model` it is on; in a job they are where the job has the wheel.
   */
  proxySpot(node: THREE.Object3D, part: HandPart | null | undefined, model: THREE.Object3D | null = null): THREE.Vector3 {
    const v = new THREE.Vector3();
    const at = part?.at;
    const offset = part?.near ? null : part?.offset; // a marker by another part is at its own spot (nearMark)
    const side = model ? this.sideOf(node, model) : null;
    // A marker behind the wheel is the spot itself (#1467); where the model draws the part by its name, it is that (#1878: the Yak's bay
    // draws its oil filler and dipstick, built in the bay's frame, whose origin was at the ground under the middle of the bed).
    if ((part?.inboard || part?.near || part?.spot) && !(node instanceof THREE.Mesh)) v.set(0, 0, 0);
    // On a wheel in place its outer face is by which side of the vehicle it is on: left to the last wheel laid down, a right-hand wheel's nuts were on its
    // inside until one had been (#2329). The wheel lying on the floor has the side it was laid with.
    else if (at) v.copy(this.onWheel(node, at, side ?? (node === this.lying && !part.onHub ? null : this.sideOf(node))));
    else if (offset) v.fromArray(offset); // a fixture's: up from its foot to where you work it (the washer's sink)
    else nodeMiddle(node, v);
    if (part?.nudge) v.add(new THREE.Vector3().fromArray(part.nudge)); // the carb's screws and jet, apart from each other (#1470)
    return v;
  }

  // A wheel (#1459) -----------------------------------------------------------------------------------------------

  /** A wheel node's size in its own frame: its radius, half its width and the middle of its width, measured once. */
  wheelSize(node: THREE.Object3D): WheelSize {
    const kept: unknown = node.userData.wheelSize;
    if (isWheelSize(kept)) return kept;
    node.updateWorldMatrix(true, true);
    const inv = node.matrixWorld.clone().invert();
    const box = new THREE.Box3();
    const b = new THREE.Box3();
    const m = new THREE.Matrix4();
    node.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.geometry || o.material?.visible === false) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
    });
    const size = box.isEmpty() ? { r: 0.25, w: 0.1, cx: 0 } : { r: Math.max(box.max.y - box.min.y, box.max.z - box.min.z) / 2, w: (box.max.x - box.min.x) / 2, cx: (box.max.x + box.min.x) / 2 };
    node.userData.wheelSize = size;
    return size;
  }

  /** Where on a wheel (or the wheel lying on the floor) part position `at` is, in its frame: its outer face is the side away from the vehicle. */
  onWheel(node: THREE.Object3D, at: string, side: number | null = null): THREE.Vector3 {
    const { r, w, cx } = this.wheelSize(node);
    const s = side ?? this.wheelSide ?? 1;
    const out: unknown = node.userData.hubOut; // a deep-dished wheel's hub is well in from its rim (the Farm 300's back ones)
    if (at === 'hub') return new THREE.Vector3(typeof out === 'number' ? s * out : cx + s * w, 0, 0);
    if (at === 'tread') return new THREE.Vector3(cx + s * w, r * 0.82, 0);
    if (at === 'rim') return new THREE.Vector3(cx + s * w, -r * 0.35, r * 0.35);
    return new THREE.Vector3(cx - s * (w + 0.12), -r * 0.55, 0); // 'under': the jack under the frame, inboard of it
  }

  /** Which side of the vehicle a wheel on it is, by where it is and the middle of its width (+1 or -1): its outer face is that way. */
  sideOf(wheel: THREE.Object3D, model: THREE.Object3D | null | undefined = this.unit?.quad.model): number {
    if (!model || !wheel.parent) return Math.sign(wheel.position.x) || 1;
    const { cx } = this.wheelSize(wheel);
    model.updateWorldMatrix(true, true);
    return Math.sign(model.worldToLocal(wheel.localToWorld(new THREE.Vector3(cx, 0, 0))).x) || 1;
  }

  /**
   * The wheel off: a copy of it lies flat on the floor beside the vehicle, its outer face up, and its tyre and valve are worked there
   * while the one on the hub is hidden (sync's covers). `on` false puts it away and the parts go back on the wheel on the hub.
   */
  layWheel(on: boolean): void {
    const wheel = on ? Object.values(this.nodes ?? {}).find((n) => /^wheel_/.test(n?.name ?? '')) : null;
    if (!wheel) {
      if (!this.lying) return;
      this.lying.removeFromParent();
      this.lying = null;
      if (this.hand) this.findParts();
      return;
    }
    if (this.lying) return;
    const mount = needs(wheel.parent, "the wheel's mounting");
    const wheelSide = Math.sign(wheel.position.x) || 1;
    this.wheelSide = wheelSide;
    this.unglow(); // the wheel's meshes back on their own materials, so the copy doesn't share the hub's glow (the next frame's glow sets it again)
    const scale = wheel.getWorldScale(new THREE.Vector3()); // a model scaled down (the Asp's 0.65) has its wheels scaled with it
    const { r: r0, w: w0 } = this.wheelSize(wheel);
    const r = r0 * scale.y;
    const w = w0 * scale.x;
    const carried = Object.values(this.proxies).filter((p) => p.parent === wheel); // not copied with it: they move to the copy themselves
    for (const p of carried) wheel.remove(p);
    const copy = wheel.clone(true);
    for (const p of carried) wheel.add(p);
    copy.name = `${wheel.name}Off`;
    copy.userData = { wheelSize: wheel.userData.wheelSize };
    copy.visible = true;
    copy.scale.copy(scale); // at the scene's root, the model's own scale has to be its own
    wheel.updateWorldMatrix(true, false);
    const hub = wheel.getWorldPosition(new THREE.Vector3());
    const turn = mount.getWorldQuaternion(new THREE.Quaternion());
    const side = new THREE.Vector3(wheelSide, 0, 0).applyQuaternion(turn);
    // Beside the vehicle, level with its middle rather than its corner: the bays' kerbs stand at their corners (world/bayKit.ts).
    const middle = mount.localToWorld(new THREE.Vector3(wheel.position.x, wheel.position.y, 0));
    copy.position.copy(middle).addScaledVector(side, w + r + 0.25);
    const floor = hub.y - r; // the floor the vehicle stands on, or the ground where the wheel lies if that is near it (a slope)
    const ground = this.game.world?.groundHeightAt?.(copy.position.x, copy.position.z);
    copy.position.y = (ground !== undefined && Number.isFinite(ground) && Math.abs(ground - floor) < 0.15 ? ground : floor) + w;
    copy.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (wheelSide * Math.PI) / 2));
    (this.game.scene ?? mount).add(copy);
    copy.updateMatrixWorld(true);
    this.lying = copy;
    this.findParts();
  }

  /** Whether part `key` can be looked at: a job is on, on foot, it is in sight (not under a seat that is on), and a part taken off (the cap) is out of the way of what was under it. */
  available(key: string): boolean {
    const node = this.nodes[key];
    if (!this.hand || this.game.player.isRiding || !node) return false; // a proxy from an earlier job, whose part this vehicle hasn't shown yet
    // A cover taken off, its step to put it back, or a part put back that is off the vehicle (the silencer, #1878): you point where it goes.
    const back = this.hand.act?.on === key && (!!this.off[key] || !!this.hand.act.back);
    for (let o = back ? node.parent : node; o && o !== this.unitNow.quad.model; o = o.parent) if (!o.visible) return false;
    if (this.bench.held) return key === this.hand.act?.on; // the old part held up: E on where it came from lays it on the bench
    return !this.off[key] || back;
  }

  /** What looking at part `key` says, with what is in your hands; nothing with no job on. */
  prompt(key: string): ItemPrompt {
    // The job can end inside the hold on the part (its last step held past its window), and the HUD asks the same part that frame (#2202).
    const hand = this.hand;
    if (!hand) return null;
    const part = needs(hand.parts[key], `the ${key}`);
    // A part this job doesn't touch: it is named, and nothing is offered (#222). Without the guide, only its name.
    if (!hand.uses(key)) return { info: this.guiding ? `The ${part.name}: not part of this job` : `The ${part.name}`, keys: [] };
    // The part held up at a fixture (the air filter at the parts washer, #1462) goes into it, named for itself, not for the washer.
    if (this.bench.held && part.fixture) return { action: `Put the ${hand.parts[String(this.lookedAt)]?.name ?? 'part'} in the ${part.name}`, keys: [['B', 'Put it back in']] };
    if (this.bench.held) return { action: this.yard ? `Put the old ${part.name} in your pocket` : `Lay the old ${part.name} on the bench`, keys: [['B', 'Put it back in']] };
    // A part this job uses has a step still to come, so the guide has one.
    const g = needs(hand.guide(), 'the guide');
    const tool = this.kit?.held() ?? null;
    const toolName = tool && TOOL_BY_ID[tool].name;
    const hold = needs(hand.step, 'the step now').kind !== 'press'; // a hold, or a turn step held to move a setting (#1470)
    // Without the guide the prompt says only what E does with what you hold, never which step it is or what it wants: that is in the manual.
    if (!this.guiding) return tool ? { action: `Put the ${toolName} on the ${part.name}`, hold: hold && key === g.part && tool === g.with, keys: [['G', 'Put it down']] } : { action: `Take hold of the ${part.name}`, hold: hold && key === g.part && g.with === HAND };
    const says = this.names(g.text, part.name);
    const turn = key === g.part && hand.job.waiting ? this.turnChips() : []; // done, and the other way, on the part a setting is turned at (#2186)
    // And what each way does, under the words while it waits (#2211); not while E is held, as the meter has that place (#2187).
    const ways = turn.length && !hand.holding ? (this.game.workshop?.turnWays?.(hand.job.kind) ?? null) : null;
    const note = ways ? { note: ways } : {};
    // The step's new part (#2189): with it in your hands a step by hand fits it and one done with a tool has it laid ready by its part;
    // without, it says to fetch one off the shelf, or that the shelf is bare and where to order one.
    const fits = key === g.part && (!tool || tool === g.with) ? hand.fits : null;
    if (fits) {
      const held = this.carrying();
      const have = !tool && held?.id === fits.id && held.n >= fits.n;
      if (!have) return { info: this.shelf ? fetchText(this.shelf, fits.id, fits.n) : `Fetch ${newParts(fits.id, fits.n)}`, keys: tool ? [['G', 'Put it down']] : [] };
      if (g.with !== HAND) return { action: `Lay ${fits.n === 1 ? `the new ${SHELF_PARTS[fits.id].one}` : `the ${fits.n} new ${SHELF_PARTS[fits.id].many}`} ready by the ${part.name}` };
    }
    if (tool) return { action: tool === g.with && key === g.part ? says : `Put the ${toolName} on the ${part.name}`, hold: hold && key === g.part, keys: [['G', 'Put it down'], ...(tool === g.with ? turn : [])], ...(tool === g.with ? note : {}) };
    if (key === g.part && g.with === HAND) return turn.length ? { action: says, hold, keys: turn, ...note } : { action: says, hold };
    if (key === g.part) return { info: `${says}: it wants the ${g.tool}`, keys: [] };
    return { action: `Take hold of the ${part.name}` };
  }

  /**
   * The chips on a part whose setting is being turned, while the job waits for you (#2186): a tap of E says it is done, and Shift held with E
   * turns it the other way (the prompt's words turn round while Shift is down).
   */
  turnChips(): KeyChip[] {
    return [['E', TAP_DONE], ['Shift', OTHER_WAY_CHIP]];
  }

  /** A step's words, with the part it is on after them when they don't name it ("Nip it up ...: snug, not tight (the spark plug)"), so the prompt always names what you point at (#222). */
  names(text: string, name: string): string {
    const last = String(name.split(' ').pop()).replace(/s$/, '');
    return text.toLowerCase().includes(last) ? text : `${text} (the ${name})`;
  }

  /** The new parts in your hands off the shelf (#2189), or null. */
  carrying(): { id: string, n: number } | null {
    const lot = this.game.spares?.inHand;
    return lot ? { id: lot.id, n: lot.n } : null;
  }

  /** The shelf, for what a step's new part says: the game's own (a stand-in's may count nothing). */
  get shelf(): Pick<Spares, 'count'> | null {
    return this.game.spares ?? null;
  }

  /** E on part `key`. */
  use(key: string): void {
    if (!this.hand) return;
    if (this.bench.held) return this.putPart('bench', !!this.hand.parts[key]?.fixture);
    this.snug = false;
    const hand = this.hand;
    const step = hand.step;
    const before = hand.stepKey;
    const laid = hand.laid === before;
    const fits = step ? hand.partOf(step) : null;
    const events = hand.use(this.kit?.held() ?? null, key, this.carrying());
    // The new part (#2189): laid ready by its part, it leaves your hands; the step done, it is fitted, from your hands or from where it was laid.
    const sp = this.game.spares;
    const inHand = sp?.inHand;
    for (const e of events) if (e.type === 'laid' && inHand) sp?.move?.(inHand, 'job', e.n);
    if (fits && step?.kind === 'press' && (hand.done || hand.stepKey !== before)) sp?.fit?.(fits.id, fits.n, laid ? 'job' : 'hand');
    this.handle(events);
    this.eHeld = this.hand?.holding ?? false;
  }

  /**
   * The meter by the prompt (#2187), while E is held on a step: a hold's bar with its window from the job's own need and limit, or a turn
   * step's setting along its travel (none for one with no setting, the lift pump's strokes). Null with nothing held or a screen open.
   */
  meter(): HoldMeter | null {
    if (this.screenUp()) return null;
    if (this.overFor > 0 && this.overMeter) return this.overMeter;
    return this.holdReading();
  }

  /** The hold's reading as it is, screens or not: what the meter shows (meter) and what the hold's sound follows (holdSounds, #2191). */
  holdReading(): HoldMeter | null {
    const job = this.hand?.job;
    if (!job?.holding || !job.step) return null;
    if (job.step.kind === 'turn') {
      const travel = job.turner?.travel?.(job.step.id);
      return travel ? turnMeter(travel) : null;
    }
    return holdMeter(job.held, job.needSeconds, job.limitSeconds, this.meterWordsNow(), this.meterParams);
  }

  /** The words beside a hold's bar for the step under way: its own words for too far, or a fixing's, or a pour's (holdMeter.ts meterWords). */
  meterWordsNow(): MeterWords {
    const act = this.hand?.act;
    return meterWords({ over: act?.over, tool: !!act && act.with !== HAND });
  }

  /** Whether a screen is open over the game: the bench's menu, one that takes the look (a wheel, the tool board), or a page's close-up (the manual). */
  screenUp(): boolean {
    const g = this.game;
    if (this.bench.isOpen || g.player.lookEnabled === false) return true;
    // The map, the bucket list, the controls help, the debug panel, the console and photo mode open over the game with neither.
    if (g.farmMap?.isOpen || g.hud.bucketOpen || g.hud.helpOpen || g.debugGui?.visible || g.console?.visible || g.photos?.modeActive) return true;
    return typeof document !== 'undefined' && screenOpen(String(document.body?.className ?? ''));
  }

  /** Gives the HUD the meter as it is now, or takes it away; nothing to do while it is away and stays away. */
  showMeter(): void {
    const m = this.meter();
    if (!m && !this.meterShown) return;
    this.meterShown = !!m;
    this.game.hud.setMeter?.(m, this.meterParams);
  }

  /** E held on the part. True while something is turning. */
  holdOn(dt: number): boolean {
    if (!this.hand?.holding) return false;
    this.eHeld = true;
    const job = this.hand.job;
    // A hold with a window, as it is before this frame: if this frame takes it past the limit (the job's own flaw for too far, stripped
    // or forced), the meter stays a moment just past the window, striped with the too-far words (#2187).
    const was = job.holding && job.limitSeconds && job.step?.kind === 'hold' ? { id: job.step.id, need: job.needSeconds, limit: job.limitSeconds, words: this.meterWordsNow(), flaws: job.flaws.length } : null;
    this.handle(this.hand.update(dt));
    if (was && job.flaws.slice(was.flaws).some((f) => f.step === was.id && (f.how === 'over' || f.how === 'stripped'))) {
      const past = holdMeter(was.limit, was.need, was.limit, was.words, this.meterParams);
      this.overMeter = { ...past, fill: past.fill + (1 - past.fill) * 0.35 }; // a little into too far, so the fill shows it went past
      this.overFor = this.meterParams.overShow;
      this.showMeter();
    }
    const now = this.hand?.job;
    if (now?.holding && now.limitSeconds && now.held >= now.needSeconds && !this.snug) {
      this.snug = true; // snug: a click to say let go now, before it strips
      this.game.audioHub?.useCue?.('latch');
    }
    this.holdSounds(dt);
    return !!this.hand?.holding;
  }

  /**
   * The hold's own sound this frame (#2191): a fixing worked towards tight, a pour, or work by hand, told the meter's reading as the HUD is
   * given it, so the sound comes up to "good" as the bar does. A turn step's sound is its clicks (handle).
   */
  holdSounds(dt: number): void {
    const hand = this.hand;
    const step = hand?.step;
    const act = hand?.act;
    if (!hand?.holding || !step || !act || step.kind !== 'hold') return;
    const kind = this.soundOf(step, act);
    const reading = this.holdReading();
    if (!reading || !isHandSound(kind) || !HOLD_SOUNDS.includes(kind)) return;
    this.holdSound = kind;
    this.holdFresh = true;
    this.sounds.hold(kind, reading, dt, this.partWhere(act.on));
  }

  /**
   * A turn step's click (#1470): the tool's tap as ever, with an adjuster's detent or a burst of air on the compressor's line at the part
   * under it (#2191); the foot pump's stroke and a thumb's hiss as they were (#2121).
   */
  clickSound(): void {
    const hand = this.hand;
    const step = hand?.step;
    const act = hand?.act;
    this.game.audioHub?.useCue?.(clickCue(act));
    const sound = step && act ? this.soundOf(step, act) : null;
    if (sound && sound !== 'pump' && sound !== 'hiss') this.sounds.play(sound, this.partWhere(act?.on));
  }

  /** `byhand sound <name>` (#2191): plays one of the workshop's sounds by name, a hold's as a fixing done up through its window, at the step's part or at you. */
  debugSound(name: string | undefined): string {
    if (!name || !isHandSound(name)) return `byhand sound wants one of: ${HAND_SOUNDS.join(', ')}`;
    this.sounds.attach();
    const grains = this.sounds.playThrough(name, this.partWhere(this.hand?.act?.on));
    return this.sounds.live() ? `played ${name}: ${grains} grains${HOLD_SOUNDS.includes(name) ? ', as a hold through its window' : ''}` : `${name} is silent: the sound isn't on yet (click into the game), or it is muted`;
  }

  /** The sound step `step` makes done as `act` says (handSound.ts). */
  soundOf(step: StepDef, act: HandStep): StepSound {
    return stepSound(step, act);
  }

  /** Where part `key` of the job is, for its sound to come from; null (at you) where it has no node. */
  partWhere(key: string | null | undefined): THREE.Vector3 | null {
    const node = key ? this.nodes[key] : null;
    return node ? node.getWorldPosition(this.soundAt) : null;
  }

  /** A sound of the workshop's own, or a cue a step already had (the foot pump's and the thumb's, #2121), at part `key`. */
  playSound(sound: StepSound, key: string | null | undefined): void {
    if (sound === 'pump' || sound === 'hiss') this.game.audioHub?.useCue?.(sound);
    else this.sounds.play(sound, this.partWhere(key));
  }

  /** The old part held up: E lays it on the bench (in the yard, puts it in your pocket) and the job carries on, B puts it back and the job stops. */
  putPart(choice: string, into = false): void {
    if (choice === 'bench' && !this.yard && !into && this.lookedAt) this.sounds.play(laidSound(this.lookedAt), null); // laid on the bench: a knock for what it is (#2191)
    const left = this.bench.asIfOpen(this.unit, this.handNow.job, () => this.bench.putPart(choice, this.yard && !into));
    if (this.yard || into) this.bench.clearPart(); // no bench out here: it went in your pocket; or it went into the parts washer (#1462)
    if (!left) this.stop();
    else this.sync();
  }

  /** Reacts to what a press, a hold or letting go did. */
  handle(events: JobEvent[]): void {
    const hud = this.game.hud;
    const name = (part: string | undefined): string | undefined => this.handNow.parts[String(part)]?.name ?? part;
    const toolName = (tool: string | null | undefined): string => TOOL_BY_ID[String(tool)].name;
    const benchEvents: JobEvent[] = [];
    let look = false;
    for (const e of events) {
      if (e.type === 'early') hud.toast(String(e.text));
      else if (e.type === 'cover') this.coverTo(!!e.open);
      else if (e.type === 'slip') {
        this.game.audioHub?.useCue?.('slip');
        // Not held on: a screwdriver camming out of screws, or a spanner slipping off a bolt undone in one go (#1466). Nothing to see turn.
        if (!this.handNow.slipping) hud.toast(slipText(String(e.tool), String(name(e.part))));
      }
      else if (e.type === 'rounded') {
        this.game.audioHub?.useCue?.('slip');
        this.sounds.play('rounded', this.partWhere(e.part)); // the spanner skidding round the hex's corners (#2191)
        hud.toast(this.handNow.job.limitSeconds ? `You've rounded the new ${name(e.part)}'s hex off` : `You've rounded the ${name(e.part)}'s hex off: it'll be a fight to shift now`, 3);
        this.bench.say('flaw');
      } else if (e.type === 'needsTool') hud.toast(`It wants the ${toolName(e.tool)}`);
      else if (e.type === 'wrongTool') hud.toast(`The ${TOOL_BY_ID[String(e.tool)]?.name ?? e.tool} is no good for that`);
      else if (e.type === 'handsFull') hud.toast(`Put the ${toolName(e.tool)} down first`);
      else if (e.type === 'notHere') hud.toast(`The ${name(e.part)} is done with`);
      else if (e.type === 'fetch') hud.toast(this.shelf ? fetchText(this.shelf, String(e.part), e.n ?? 1) : `Fetch ${newParts(String(e.part), e.n ?? 1)}`); // no new part in your hands (#2189)
      else if (e.type === 'laid') {
        this.game.audioHub?.useCue?.('putDown');
        this.sounds.play(laidSound(String(e.part)), this.partWhere(this.hand?.act?.on)); // the new part laid by where it goes, a knock for what it is (#2191)
      }
      else if (e.type === 'look') {
        look = true;
        this.lookedAt = e.part; // what is held up, to name it at the parts washer (#1462)
      }
      else if (e.type === 'stripped') {
        this.game.audioHub?.useCue?.('slip');
        this.sounds.play('stripped', this.partWhere(this.hand?.act?.on)); // the thread tearing out (#2191)
      }
      else if (e.type === 'click') this.clickSound(); // a setting a click on (#1470): the guide reads it out
      else if (e.type === 'against') this.game.audioHub?.useCue?.('slip'); // at the end of its travel: held on, it is forced
      else if (e.type === 'forced') {
        hud.toast(String(e.text), 3);
        benchEvents.push({ type: 'flaw', step: e.step, how: 'over' }); // a girl winces, as at a flaw in the menu
      } else if (e.type === 'round') {
        this.nextRound();
        benchEvents.push({ type: 'step', index: 0 }); // the plug done: said and clicked as a step, and on to the next
      }
      else benchEvents.push(e);
    }
    if (!benchEvents.length && !look) return;
    const hand = this.handNow;
    // A step done: the part it was on moves (the cap off), and the bench says and finishes as it does for a job in the menu.
    for (const e of benchEvents) if (e.type === 'step' || e.type === 'done') this.stepDone(hand.job.def.steps[e.type === 'done' ? hand.job.def.steps.length - 1 : (e.index ?? NaN) - 1], true);
    if (benchEvents.some((e) => e.type === 'step' || e.type === 'done')) this.game.audioHub?.useCue?.('latch');
    const unit = this.unit;
    this.bench.asIfOpen(unit, hand.job, () => this.bench.handle(benchEvents, look));
    if (hand.done) {
      if (hand.stripped) hud.toast(needs(hand.strippedText, 'what the stripped thread says'), 4);
      this.stop();
    } else this.sync();
  }

  /**
   * The kit by hand (#1615): the silencer goes once lifted off and is back once offered up, and otherwise is shown as the engine has it;
   * a pod shows on its mount once sat there, and comes off again if the job stops before it is clamped (once done, the rack has it).
   */
  syncKit(i: number): void {
    const unit = this.unit;
    if (!unit?.quad?.model) return;
    const hand = this.hand;
    const kind = hand?.kind;
    const off = hand && kind === 'silencerOff' ? i > 0 && hand.done : hand && kind === 'silencerOn' ? i < 1 && !hand.done : !!unit.engine?.silencerOff;
    showSilencer(unit.quad.model, !off, this.game.world?.farDetail);
    const podKind = POD_OF_JOB[String(kind)];
    const pod = hand && podKind && i > 0 && !hand.done ? this.game.pods?.[podKind] : null;
    if (pod && !unit.quad.pod && unit.quad.fitPod(pod)) this.podTried = pod;
    else if (!pod && this.podTried) {
      if (unit.quad.pod === this.podTried && !this.game.podRack?.podOn(unit.id)) unit.quad.removePod(); // stopped before it was clamped
      this.podTried = null;
    }
  }

  /** What the step that was just done leaves: a part taken off (the cap, the magneto cover) is moved aside, and one put back is back. */
  stepDone(step: StepDef | undefined, sound = false): void {
    if (!step) return;
    const hand = this.handNow;
    const act = hand.spec.steps[step.id];
    if (sound && act && step.kind === 'press') this.playSound(this.soundOf(step, act), act.on); // a press's own sound: a cap's pop, a part seated (#2191)
    if (act?.off) this.off[act.on] = true;
    if (act?.back) delete this.off[act.on];
    if (hand.kind === STOCK_KIND && act) this.game.workshop?.resetOne(this.unit, stockKey(step.id)); // a step done, not one gone past // back to stock, a setting at a time (#1470)
    if (act?.fits) this.game.power?.batteryIn?.(this.unitNow); // the battery lowered into its tray leaves your hands, for the spanner (#1468)
    if (act?.off && /^wheel_/.test(this.nodes[act.on]?.name ?? '')) this.layWheel(true); // the wheel off, on the floor (#1459)
    if (act?.back && this.lying) this.layWheel(false);
  }

  /** What the job has taken off (a cover) or lifted off (the Griffin's engine cover) stays out of sight while it is off. */
  keepOff(): void {
    for (const o of this.hidden ?? []) o.visible = false;
    for (const [key, node] of Object.entries(this.nodes ?? {})) if (node && this.coversWere?.includes(node)) node.visible = !this.off[key];
  }

  /** A car's plug done and the next to do: the last one's cap goes back on, and the parts are this plug's (#1458). */
  nextRound(): void {
    this.off = {};
    this.unglow(); // the glow and the x-ray move to the next plug's parts
    this.findParts();
  }

  // What you see ----------------------------------------------------------------------------------------------------

  /** Puts the cap, the plug and the tool where the job has them. */
  sync(): void {
    // A pair of spotlamps by hand (#1468): the stalks show once bolted on and the lamps once mounted.
    // The snow blade by hand (#1469): going on, the frame shows once slid on its hinge and the strap once the pin is in; coming off, the
    // strap goes once unhooked and the frame once its hinge pin is out.
    const hand = this.hand;
    const i = hand?.job.index ?? 0;
    if (hand?.kind === 'snowBlade') fittingSnowBlade(this.unitNow.quad.model, { frame: i > 1 || hand.done, strap: i > 2 || hand.done });
    if (hand?.kind === 'snowBladeOff') fittingSnowBlade(this.unitNow.quad.model, { frame: i < 2, strap: i < 1 });
    if (hand?.kind === 'spotlamps') fittingSpotlamps(this.unitNow.quad.model, { stalks: hand.job.index > 0, lamps: hand.job.index > 1 || hand.done });
    this.syncKit(i);
    const cap = hand ? this.nodes?.plugCap : null;
    if (this.capWas && this.capWas !== cap) this.putCap(this.capWas, false);
    this.capWas = cap;
    if (cap) this.putCap(cap, !!this.off.plugCap);
    // A cover taken off (the magneto cover) is out of sight until it goes back; whatever was hidden is shown again once the job is over.
    const covers: [string, THREE.Object3D][] = [];
    if (hand) for (const a of Object.values(hand.spec.steps)) {
      const n = a?.off && a.on !== 'plugCap' ? this.nodes[a.on] : undefined;
      if (a && n) covers.push([a.on, n]);
    }
    for (const n of this.coversWere ?? []) if (!covers.some(([, c]) => c === n)) n.visible = true;
    for (const [k, n] of covers) n.visible = !this.off[k];
    this.coversWere = covers.map(([, n]) => n);
    // The plug in the head: there while the cap is off, except while the old one is out (held up, or the new one not yet in).
    const showPlug = !!hand && !!this.off.plugCap && !this.bench.held; // at the fit step, a ghost of the new one (glow)
    const seat = this.nodes?.plug;
    if (showPlug && seat) {
      seat.add(this.plug);
      this.plug.position.set(0, PLUG_AT, 0);
      this.plug.rotation.set(Math.PI, 0, 0); // its terminal out of the head, its nose in
    } else this.plug.removeFromParent();
    this.placeTool();
  }

  /**
   * A plug cap on its plug, or pulled off: a car's swings about its lead's joint (engineBay.js plugAndCap); a quad's or the old bike's is
   * stood on the head beside the hole, clear of the spanner, by its part's `pull` (or the quads' own).
   */
  putCap(cap: THREE.Object3D, off: boolean): void {
    const turn: unknown = cap.userData.offQuaternion;
    if (turn) {
      if (off) cap.quaternion.copy(needs(turn instanceof THREE.Quaternion ? turn : null, "the cap's turn off"));
      else cap.quaternion.identity();
      return;
    }
    const pull = off ? (this.hand?.parts.plugCap?.pull ?? [0.05, -0.015, -0.02]) : [0, 0, 0];
    cap.position.fromArray(pull);
  }

  /** The tool you are turning (or slipping on) sits on the part, its working end on it; otherwise it is back in your hands. */
  placeTool(): void {
    const id = this.hand?.turning ?? this.hand?.slipTool ?? null;
    const tb = this.game.toolBoard;
    if (!tb) return;
    const plug = this.nodes?.plug;
    if (!id || !plug) {
      if (this.onPart) {
        this.onPart = null;
        this.holder.removeFromParent();
        tb.sync();
      }
      return;
    }
    const on = ON_PLUG[id];
    if (this.onPart === id || !on) return;
    this.onPart = id;
    const m = tb.models[id];
    plug.add(this.holder);
    this.pose.position.fromArray(on.at);
    this.pose.rotation.set(...on.turn); // its working end on to the plug
    this.pose.add(m);
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    m.scale.setScalar(1);
    m.visible = true;
  }

  /**
   * What the job works with (the cap, the plug, the tool on it) draws over the bodywork, and the guide's part glows, gently pulsing, so
   * you can find it. The Farm 300's plug sits under its tank, where you'd reach it by feel, so without this you would never see the cap
   * come off or the spanner on the plug; the bodywork between your eye and it goes see-through as well (seeThrough). From further off,
   * up to `glowFrom` (#2118), only the step's part glows, drawn over the bodywork it sits under but with nothing cut away (and never through a
   * building's wall: from the yard it glows where it is), so you can see where to go from across the bay; what it sits on, the other parts
   * and the cutaway wait until you are stood at it.
   */
  glow(dt: number): void {
    const hand = this.handNow;
    const g = this.guiding ? hand.guide() : null; // without the guide nothing glows but what the job works with
    const proxies = new Set<THREE.Object3D>(Object.values(this.proxies));
    const want = new Set<THREE.Mesh>();
    const shown = hand.spec.shows.map((n) => this.unitNow.quad.model.getObjectByName(n));
    const order = new Map<THREE.Object3D, number>(); // drawn without the depth test, so in order: what they sit on, then the parts, then the tool on top
    shown.forEach((n, i) => n?.traverse((o) => order.set(o, 9 - i))); // the first named (the head) over the next (the barrel under it)
    this.holder.traverse((o) => order.set(o, 11));
    const worked = Object.entries(this.nodes ?? {}).filter(([k]) => hand.uses(k));
    const fixtures = new Set<THREE.Object3D>(); // the parts washer (#1460): it glows where it stands, wherever you are, and never draws through anything
    for (const [k, n] of worked) if (hand.parts[k]?.fixture) n?.traverse((o) => fixtures.add(o));
    const node = g && !this.bench.held ? (g.part === 'plug' && this.plug?.parent ? this.plug : this.nodes[g.part]) : null; // the step's part
    // Stood at it, every part the job is on and what they sit on; from across the bay (#2118), only the step's part, so you can find it.
    const far = this.stepDistance();
    const fixed = worked.filter(([k]) => hand.parts[k]?.fixture).map(([, n]) => n);
    const atIt = far < REACH + 1;
    const near = atIt ? [...worked.map(([, n]) => n), ...shown] : far < this.params.glowFrom ? [...fixed, node] : fixed; // only the parts the job is on
    for (const n of near) n?.traverse((o) => o instanceof THREE.Mesh && o.visible && !proxies.has(o) && !Array.isArray(o.material) && want.add(o));
    for (const [m, mat] of this.xrayed) {
      if (want.has(m)) continue;
      this.giveBack(m, mat);
      m.renderOrder = 0;
      this.xrayed.delete(m);
    }
    // From afar the step's part draws over the bodywork only with no wall between you and it (the barn's, from the yard).
    const through = this.xray && (atIt || (!!node && this.inSight(node)));
    for (const m of want) {
      const own = oneMaterial(m);
      if (!own) continue; // (only meshes with one material are wanted)
      if (!this.xrayed.has(m)) {
        this.xrayed.set(m, own);
        const copy = this.materials.take(own); // the quad's rubber is shared with every other quad: only this one's cap is changed
        if (this.xray && !fixtures.has(m)) copy.transparent = true; // drawn with the faded bodywork, which three draws after everything opaque
        m.material = copy;
      }
      // In the open (the old bike, a car's bay, the washer), or behind a wall, only the glow, drawn where it is; else over the bodywork, in order.
      const over = through && !fixtures.has(m);
      const copy = oneMaterial(m);
      if (copy) copy.depthTest = !over;
      m.renderOrder = over ? order.get(m) ?? 10 : 0;
    }
    const lit = new Set<THREE.Object3D>();
    node?.traverse((o) => lit.add(o));
    this.pulse += dt;
    const k = glowPulse(this.pulse); // the open toolbox's parts pulse the same (yardGlow.ts, #1870)
    const ghost = g?.part === 'plug' && hand.step?.id === 'fit'; // the new plug, where it goes, before it is in
    for (const [m] of this.xrayed) {
      const now = oneMaterial(m);
      if (now && this.plug?.getObjectById(m.id)) now.opacity = ghost ? 0.35 : 1;
    }
    for (const [m, mat] of this.xrayed) {
      const now = oneMaterial(m);
      const glowing = now && emissiveOf(now);
      if (!glowing) continue;
      if (lit.has(m) && !this.holder.getObjectById(m.id)) glowing.copy(GLOW).multiplyScalar(k);
      else glowing.copy(needs(emissiveOf(mat), 'its own emissive'));
    }
  }

  /** Whether the job's parts are under bodywork (a quad's, with what they sit on named in `shows`): drawn over it, and what is in the way faded. */
  get xray(): boolean {
    return (this.hand?.spec.shows.length ?? 0) > 0;
  }

  /** Whether you are stood at the part: the x-ray and the cutaway are only for while you work on it, not through the barn's walls. */
  near(): boolean {
    return this.stepDistance() < REACH + 1;
  }

  /** Whether no building's wall stands between your eye and `node` (npc/sight.ts): the far glow is not drawn through the barn from the yard (#2118). */
  inSight(node: THREE.Object3D): boolean {
    const cam = this.game.camera;
    if (!cam) return false;
    cam.getWorldPosition(this.eyeAt);
    node.getWorldPosition(this.partAt);
    return !buildingBlocks(this.game.world?.sightBuildings ?? [], this.eyeAt, this.partAt);
  }

  /** How far your eye is from the part the job is at (Infinity with none): stood at it within REACH + 1, and it glows from `glowFrom` (#2118). */
  stepDistance(): number {
    // The step's own part first (the Yak's thermostat is 2 m from its radiator cap, #1461), else the plug or the first part on the vehicle, not the washer.
    const on = this.hand?.act?.on;
    const node = (on && !this.hand?.parts[on]?.fixture ? this.nodes?.[on] : null) ?? this.nodes?.plug ?? Object.entries(this.nodes ?? {}).find(([k]) => !this.hand?.parts[k]?.fixture)?.[1];
    const cam = this.game.camera;
    if (!node || !cam) return Infinity;
    const eye = cam.getWorldPosition(new THREE.Vector3());
    // A whole part (a tarp, #2120) is as near as the nearest of it: stood at a tarp's end you are well off its middle.
    if (on && this.hand?.parts[on]?.whole && node instanceof THREE.Mesh) {
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      this.wholeBounds.copy(needs(node.geometry.boundingBox, "the part's bounds")).applyMatrix4(node.matrixWorld);
      return this.wholeBounds.distanceToPoint(eye);
    }
    return eye.distanceTo(node.getWorldPosition(new THREE.Vector3()));
  }

  /** The meshes glowing now, for the tests. */
  get glowing(): THREE.Mesh[] {
    return [...this.xrayed].filter(([m, mat]) => {
      const now = oneMaterial(m);
      const glow = now && emissiveOf(now);
      return glow && !glow.equals(needs(emissiveOf(mat), 'its own emissive'));
    }).map(([m]) => m);
  }

  /** Everything back as the model has it. */
  unglow(): void {
    for (const [m, mat] of this.xrayed) {
      this.giveBack(m, mat);
      m.renderOrder = 0;
    }
    this.xrayed.clear();
  }

  /** Mesh `m` back on its own material `mat`, and the copy it drew with (one, from the pool) given back. */
  giveBack(m: THREE.Mesh, mat: THREE.Material): void {
    this.materials.give(needs(oneMaterial(m), 'the copy it drew with'));
    m.material = mat;
  }

  /** The bodywork between your eye and the part goes see-through while you work, as a cutaway. Checked a few times a second, against only the vehicle you are working on. */
  seeThrough(dt: number): void {
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = 0.1;
    // The step's part (#1878: it was the plug on every job that names one), at its target, where you look at it: a node's origin is not
    // always on it (a mesh built in its parent's frame). On every job, not only one whose parts are drawn over the bodywork: a bike's plug
    // under its tank or a car's battery behind the air cleaner is as hidden from where you stand.
    const g = this.hand?.guide();
    const key = g?.part ?? null;
    const node = key ? this.nodes[key] : null; // a step whose part isn't on the model yet cuts nothing away
    const cam = this.game.camera;
    const part = key ? this.handNow.parts[key] : null;
    if (!node || !cam || !this.unit || part?.fixture || part?.whole) return this.unfade(); // nothing to cut away at the washer, or round a tarp
    const target = key ? this.proxies[key] : null;
    // What you look at on it: its drawn middle (the plug in its seat), as the reach report has it (partReach.ts middleOf); a spot's ball.
    const at = (part && !isSpot(part) ? shownMiddle(node) : null) ?? (target?.parent ? target : node).getWorldPosition(new THREE.Vector3());
    const eye = cam.getWorldPosition(new THREE.Vector3());
    const far = eye.distanceTo(at);
    const hits = new Set<THREE.Mesh>();
    if (far < REACH + 1) {
      this.ray.set(eye, at.clone().sub(eye).normalize());
      this.ray.far = far + 0.06;
      this.ray.camera = cam;
      const { own, meshes: all } = this.cutMeshes(node, this.unit.quad.model);
      // The part's own meshes even drawn over the bodywork, to find its face by; shown ones only, as a step shows and hides covers.
      const meshes = all.filter((m) => m.visible && (own.has(m) || !this.xrayed.has(m)));
      const found = this.ray.intersectObjects(meshes, false);
      // Up to the part's own face (#1878: a seat's edge 1 cm in front of a bike's plug cap stayed solid); a marker in a head, short of the
      // head, which must stay solid.
      const cut = found.find((h) => own.has(h.object))?.distance ?? far - 0.09;
      for (const h of found) if (h.distance < cut && !own.has(h.object) && h.object instanceof THREE.Mesh) hits.add(h.object);
    }
    for (const [m, mat] of this.faded) {
      if (hits.has(m)) continue;
      this.giveBack(m, mat);
      this.faded.delete(m);
    }
    for (const m of hits) {
      const own = oneMaterial(m);
      if (this.faded.has(m) || !own) continue;
      this.faded.set(m, own);
      const copy = this.materials.take(own);
      m.material = copy;
      copy.transparent = true;
      copy.opacity = 0.18;
      copy.depthWrite = false;
    }
  }

  /**
   * What the see-through looks among for part `node` on `model`: the part's own objects (the plug in its seat is under it) and every mesh of
   * the vehicle with a material that draws something (a sprite is no mesh, a headlamp's beam draws nothing), gathered when the step's part
   * changes rather than on every look (#1878: a car's whole model walked ten times a second took a millisecond).
   */
  cutMeshes(node: THREE.Object3D, model: THREE.Object3D): { own: Set<THREE.Object3D>, meshes: THREE.Mesh[] } {
    const step = this.hand?.step ?? null; // a step can fit something (a pod, the blade), so each step gathers afresh
    if (this.cutFor?.node === node && this.cutFor.model === model && this.cutFor.step === step) return this.cutFor;
    const own = new Set<THREE.Object3D>();
    node.traverse((o) => own.add(o));
    const meshes: THREE.Mesh[] = [];
    const drawn = (m: THREE.Mesh): boolean => (Array.isArray(m.material) ? m.material : [m.material]).some(drawsSomething);
    model.traverse((o) => o instanceof THREE.Mesh && drawn(o) && meshes.push(o));
    this.cutFor = { node, model, step, own, meshes };
    return this.cutFor;
  }

  unfade(): void {
    for (const [m, mat] of this.faded) this.giveBack(m, mat);
    this.faded.clear();
  }

  /**
   * Stand-ins behind the start card (core/gameShaders.ts) for the copies the cutaway draws with: each mesh under `root` with one material is
   * given its pool copy made see-through as `xray` makes it, so the card asks for its program and none is linked as a job starts (#2185:
   * a quad's pillion seat, faded between you and its plug, linked one in play). The pool lends at most its spares, so `done` keeps what has
   * had one, and `more` says the pool ran short and the card is to ask again for this root. `back` puts them back (none with nothing to stand in for).
   */
  seeThroughStandIns(root: THREE.Object3D, done: Set<THREE.Material>): { back: (() => void) | undefined, more: boolean } {
    const swaps: { mesh: THREE.Mesh, was: THREE.Material }[] = [];
    const copies = new Map<THREE.Material, THREE.Material>();
    let more = false;
    root.traverse((o) => {
      const own = o instanceof THREE.Mesh ? oneMaterial(o) : null;
      if (!(o instanceof THREE.Mesh) || !own || !drawsSomething(own)) return;
      let copy = copies.get(own);
      if (!copy) {
        if (done.has(own) || !this.materials.keeps(own)) return; // a kind the pool keeps no spares of `take` clones in play: no vehicle has one
        if (!this.materials.left(own)) return void (more = true);
        copy = this.materials.take(own);
        Object.assign(copy, { transparent: true, depthWrite: false });
        copies.set(own, copy);
        done.add(own);
      }
      swaps.push({ mesh: o, was: own });
      o.material = copy;
    });
    if (!swaps.length) return { back: undefined, more };
    const back = (): void => {
      for (const { mesh, was } of swaps) mesh.material = was;
      for (const copy of copies.values()) this.materials.give(copy);
    };
    return { back, more };
  }


  /** Each frame (from the bench's update): letting go of E, the tool turning, the glow, and the job stopping if the vehicle goes. */
  update(dt: number): void {
    this.flash.tick(dt, this.params.flashSeconds); // `byhand flash` (#2117), with a job on or the toolbox's parts in the yard
    this.sounds.attach(); // every buffer and voice the workshop's sounds need, made once the sound is (#2191): a check after that
    // A frame gone by with no hold sounding (E let go, or the step ended under it): a pour stops and drips, the rest stop.
    if (this.holdSound && !this.holdFresh) {
      this.sounds.release(this.partWhere(this.hand?.act?.on));
      this.holdSound = null;
    }
    this.holdFresh = false;
    // Past its window the step ends at once: the meter stays a moment, striped with what it did, while E stays down; let go, it goes (#2187).
    if (this.overFor > 0) this.overFor = this.game.input?.isDown?.('KeyE') ? this.overFor - dt : 0;
    if (!this.hand) {
      if (this.meterShown) this.showMeter(); // the job ended in the hold (done, or past its window): the meter goes with it
      return;
    }
    const unit = this.unitNow;
    // The engine running stops only a job without the mark (#2122): the idle, the mixture, the stop and the tyres are set with it running.
    const runningStops = unit.engine.isRunning && !withEngineRunning(this.hand.job.kind);
    if (runningStops || unit.quad.speed > 1 || this.game.player.isRiding) {
      this.stop();
      this.game.hud.toast('Bench work stopped');
      return;
    }
    const input = this.game.input;
    // Shift held with E turns a setting the other way (#2186): read as each hold begins, and by the prompt to say which way it goes.
    this.hand.job.reverse = !!(input?.isDown?.('ShiftLeft') || input?.isDown?.('ShiftRight'));
    if (this.walkedAway(unit)) {
      this.handle(this.hand.job.sayDone(true)); // walked off from an adjustment: it is done where it is (#2186)
      return;
    }
    if (this.bench.held && input?.wasPressed?.('KeyB')) return this.putPart('back');
    // B looking at the vehicle stops the job (#2118): getting on it no longer does, so a look that misses a part can't.
    if (input?.wasPressed?.('KeyB') && this.game.player.lookEnabled !== false && this.game.interaction.focused?.unit === unit) {
      this.stop();
      this.game.audioHub?.useCue?.('putDown');
      this.game.hud.toast('Bench work stopped');
      return;
    }
    if (this.hand.holding && (!this.eHeld || !input?.isDown?.('KeyE'))) this.handle(this.hand.release());
    this.eHeld = false; // holdOn sets it again next frame while E stays down on the part
    this.showMeter(); // after the let-go, so it goes the frame E is let go (#2187)
    if (!this.hand) return;
    this.hand.tick(dt); // the oil settling before you dip it again (#1461)
    this.hand.hot = this.capHot(unit.engine); // the cooling's cap stays on while it would scald (#1461)
    if (this.hand.act?.opens !== undefined) {
      this.handle(this.hand.cover(this.coverOpen(unit))); // the seat off or the bonnet up, by its own E or this job's (#1468)
      if (!this.hand) return;
    }
    this.findIn = (this.findIn ?? 0) - dt;
    if (this.findIn <= 0) {
      this.findIn = 0.5;
      this.findParts(); // the battery and the air box, built when the seat first comes off mid-job
    }
    this.keepOff(); // the far-detail pass shows a vehicle's small parts again as you come near (world/farDetail.ts): a cover off stays off
    if (this.hand.turning) this.angle += dt * 2.2;
    else if (this.hand.slipTool) this.angle = Math.sin(this.pulse * 30) * 0.25; // slipping: it jumps about on the hex
    this.spin.rotation.y = this.angle;
    this.placeTool();
    this.glow(dt);
    this.seeThrough(dt);
  }

  /**
   * Whether you have walked away from `unit` while its adjustment waits on its turn step, turned at least a click (#2186): further than
   * `leaveDistance` from where its model stands, ignoring height (you may be down in the pit). Fetching the step's tool first doesn't count.
   */
  walkedAway(unit: HandUnit): boolean {
    const me = this.game.player.position;
    const job = this.hand?.job;
    if (!job?.waiting || !job.turned || job.holding || !me) return false;
    const at = unit.quad.model.getWorldPosition(LEAVE_AT);
    return Math.hypot(me.x - at.x, me.z - at.z) > this.params.leaveDistance;
  }

  /**
   * Whether `unit`'s seat is off or its bonnet up (#1468): true all the way off or up, false all the way on or shut, null on its way, so a
   * step waiting on it is done only once it is there.
   */
  coverOpen(unit: HandUnit): boolean | null {
    const seat = unit.quad.liftSeat;
    if (seat) return seat.isOff ? true : seat.seated ? false : null;
    const bonnet = unit.quad.bonnet;
    if (bonnet) return bonnet.up ? true : !bonnet.open && bonnet.lift <= 0.001 ? false : null;
    return null;
  }

  /** E on the seat or the bonnet while a battery job is on (#1468): it comes off or goes back, as its own E does, with its own sound. */
  coverTo(open: boolean): void {
    const seat = this.unitNow.quad.liftSeat;
    const bonnet = this.unitNow.quad.bonnet;
    const cover = seat ?? bonnet;
    if (!cover || (seat ? seat.off : bonnet?.open) === open) return;
    cover.toggle();
    this.game.audioHub?.useCue?.('latch');
  }

  /** Whether the engine is too hot to take the cooling's cap off (#1461): the coolant bottle's own rule, so the two agree. */
  capHot(engine: HandUnit['engine']): boolean {
    const safe = this.game.coolantBottle?.params.capSafeHeat ?? DEFAULT_COOLANT_BOTTLE_PARAMS.capSafeHeat;
    return Math.max(engine.heat ?? 0, engine.soak ?? 0) > safe;
  }

  /** The line under the crosshair: the flash's part while `byhand flash` is on (#2117), then the job's guide (jobStatus). */
  status(): string | null {
    const flash = this.flash.line();
    const job = this.jobStatus();
    return flash && job ? `${flash}\n${job}` : flash ?? job;
  }

  /** The line under the crosshair while a job by hand is on: the step, where its part is, and what it wants. */
  jobStatus(): string | null {
    const g = this.hand?.guide();
    if (!g) return null;
    const job = this.handNow.job;
    if (!this.guiding) return `${job.def.name}\nStep ${job.index + 1} of ${job.def.steps.length}: it is in the workshop manual`;
    const enough = g.with === HAND ? 'That is enough: let go now' : 'Snug: let go now'; // a pour to the line by hand isn't done up snug (#1461)
    const snug = job.holding && job.limitSeconds && job.held >= job.needSeconds ? `\n${enough}` : '';
    const kit = g.kit && !g.tool ? `, with the ${g.kit}` : ''; // a fixture (the jack, the reamer, the compressor) worked with empty hands (#1459)
    const reading = job.turner && job.step?.kind === 'turn' ? `\n${readingOf(job.turner, job.step.id)}` : ''; // the setting as it is now (#1470)
    return `${job.def.name}\n${g.text}: the ${g.name}, ${g.where}${kit}${g.tool ? `, with the ${g.tool}\nA girl will pass it you, on her wheel` : ''}${snug}${reading}`;
  }

  /** A girl's wheel: ask her to pass you the tool the step wants, while your hands are empty and it is to hand. */
  wheelOptions(c: ToolGirl): WheelOption[] {
    const g = this.hand?.guide();
    const kit = this.kit;
    if (!g || g.with === HAND || !kit || kit.held() || this.carrying()) return []; // a new part in your hands fills them (#2189)
    const toHand = [...kit.toHand(!this.yard)]; // out in the yard only the box is to hand
    if (!toHand.includes(g.with)) return [];
    return [{
      label: `Pass me the ${g.tool}`,
      run: () => {
        const id = handedTool(c.character.id, g.with, toHand, c.chance('handTool'), this.params); // Jess's joke, from her own stream
        if (!id || !kit.takeOut(id)) return;
        needs(this.game.toolBoard, 'the tool board').sync();
        this.game.audioHub?.useCue?.('pickUp');
        if (id !== g.with) c.voice.say('prankGiggle', { force: true }); // Jess, handing you the wrong one for the laugh
      },
    }];
  }

  // The debug panel and the console ---------------------------------------------------------------------------------

  describe(): string {
    if (!this.hand) return 'no job by hand under way';
    const g = this.hand.guide();
    return `${this.hand.job.def.name} on the ${this.unitNow.label}: ${g ? `${g.text} (${g.name}${g.tool ? `, ${g.tool}` : ''})` : 'done'}${this.hand.job.botched ? ', botched' : ''}`;
  }

  /** Does the step now, done right, as if with the right thing in your hands; the old part held up goes on the bench. */
  debugStep(): string {
    if (!this.hand) return 'no job by hand under way';
    if (this.bench.held) {
      this.putPart('bench');
      return 'laid the old part on the bench';
    }
    const step = needs(this.hand.step, 'the step now');
    const part = this.hand.partOf(step);
    const fetched = !!part && !!(this.game.spares?.fit?.(part.id, part.n, 'hand') || this.game.spares?.fit?.(part.id, part.n, 'job')); // a part fetched is the one fitted (#2189)
    if (step.kind === 'press') this.handle(this.hand.job.press(fetched));
    else {
      this.hand.job.startHold();
      // A turn step (#1470) goes one click on; any other hold is held as long as it needs.
      this.handle(this.hand.update(step.kind === 'turn' ? (step.each ?? 0.35) * this.bench.params.holdScale + 1e-3 : this.hand.job.needSeconds));
      if (this.hand?.job.holding) this.handle(this.hand.release());
      // A setting by hand stays on after the let-go (#2186): the console's step says it is done, as a tap of E would.
      if (this.hand?.job.waiting && this.hand.step === step) this.handle(this.hand.job.sayDone());
    }
    return `done: ${step.text}`;
  }

  /** Puts the step's tool (or `tool`, a wrong spanner) on its part as if you were turning it, to look at (the next real E puts it back in your hands). */
  debugShow(tool: string | null = null): string {
    const hand = this.hand;
    const act = hand?.act;
    if (!hand || !act || act.with === HAND) return 'the step now is done by hand: no tool to put on the part';
    const id = tool ?? act.with;
    if (!ON_PLUG[id]) return `the ${TOOL_BY_ID[id]?.name ?? id} doesn't go on the plug: ${Object.keys(ON_PLUG).join(', ')}`;
    hand.turning = id;
    this.placeTool();
    return `the ${TOOL_BY_ID[id].name} is on the ${hand.parts[act.on].name}`;
  }

  /**
   * The toolbox's plug change in the yard (#1458), on vehicle `id` (or the nearest one switched off that has a plug), as its button does,
   * whatever is in the box and on the shelf.
   */
  debugYard(id: string | null = null, kindWord = 'plug'): string {
    const kind = kindOf(kindWord);
    const me = this.game.player.position;
    // The air filter in the yard is knocked out with no parts washer (#1613): the bench's spec, without the washer's steps.
    const yardSpec = (u: HandUnit): HandJobSpec | null => {
      if (kind !== 'filter') return this.specFor(u, kind);
      const filter = jobSpec(u.model, 'filter');
      return filter ? yardFilter(filter) : null;
    };
    const running = withEngineRunning(kind); // the idle, the mixture, the throttle stop and the tyres go on running ones too (#2122)
    const units = this.game.units.filter((u) => (running || !u.engine.isRunning) && yardSpec(u) && (!id || u.id === id || u.model === id));
    const unit = units.sort((a, b) => a.quad.position.distanceTo(me) - b.quad.position.distanceTo(me))[0];
    const what = kind === 'plug' ? 'a spark plug to change' : 'that job';
    const off = running ? '' : ' switched off';
    if (!unit) return id ? `no ${id}${off} with ${what}` : `no vehicle${off} with ${what}`;
    const kit = isKitYardKind(kind) && kitWhyNot(kind, unit, this.game.podRack); // the silencer already off, the pod on another vehicle (#1615)
    if (kit) return `${kit} (the ${unit.label})`;
    const job = new BenchJob(kind, this.bench.params, this.game.spares);
    if (['tyre', 'carb', 'chain', 'newBelt', 'cable', 'filter'].includes(kind)) job.rough = true; // left rough until the bench in the yard, as the toolbox's (#1459, #1460, #1466, #1613)
    this.start(unit, job, needs(yardSpec(unit), 'the job in the yard'), { yard: true });
    this.bench.say('jobStart', kind);
    return `started ${job.def.name.toLowerCase()} by hand on the ${unit.label}, as the toolbox does in the yard${kind === 'plug' && unit.quad.model.getObjectByName('bonnet') ? ': lift the bonnet to get at it' : ''}`;
  }

  /** The job on now moved on to its step `stepId` as if the steps before were done (#2189: the debug scene at a part's fetch). */
  debugSkipTo(stepId: string): string {
    const job = this.hand?.job;
    const i = job ? job.def.steps.findIndex((s) => s.id === stepId) : -1;
    if (!job || i < 0) return `no job by hand on with a step "${stepId}"`;
    job.index = i;
    return `on to "${job.def.steps[i].text}"`;
  }

  /** Starts job `kind` by hand on the vehicle at the bench, as its menu row does, whatever is to hand. */
  debugStart(kindWord = 'plug'): string {
    const kind = kindOf(kindWord);
    const unit = this.bench.unitAtBench();
    if (!unit) return 'no vehicle at the bench';
    if (unit.engine.isRunning && !withEngineRunning(kind)) return offFirst(unit.label); // the bench opens on a running one (#2122)
    const spec = this.specFor(unit, kind);
    if (!spec) return `the ${kind} job on the ${unit.label} is done in the menu: there is no job by hand for it`;
    this.bench.startByHand(unit, kind, spec);
    return `started the ${kind} job by hand on the ${unit.label}`;
  }

  // Whether a look reaches each part (#2117) ------------------------------------------------------------------------

  /** The interactable whose target is `target`, as the game's Interaction has it, or null. */
  itemOf(target: THREE.Object3D | undefined): Interactable | null {
    return (target && this.game.interaction.items?.find((i) => i.target === target)) || null;
  }

  /**
   * The parts the report, the flash and `byhand aim` are on: the job by hand's, every part its spec names (#222), or with none on, the parts
   * the toolbox standing open by a vehicle offers (yardPick.ts). Null with neither.
   */
  targetSet(): TargetSet | null {
    const hand = this.hand;
    if (hand && this.unit) {
      const parts = Object.entries(hand.parts).map(([key, p]): PartAim => ({
        key, name: p.name, node: this.nodes[key] ?? null, item: this.nodes[key] ? this.itemOf(this.proxies[key]) : null, spot: isSpot(p), uses: hand.uses(key),
      }));
      return { title: `${hand.job.def.name} on the ${this.unit.label}`, model: this.unit.quad.model, parts };
    }
    const yard = this.game.yardPick;
    if (!yard?.unit) return null;
    const parts = yard.groups.map((g, i): PartAim => ({ key: g.part, name: g.name, node: g.node, item: this.itemOf(yard.proxies[i]), spot: !!g.at && isSpot(g.at) }));
    return { title: `The open toolbox's parts on the ${yard.unit.label}`, model: yard.unit.quad.model, parts };
  }

  /** Where the report's looks are cast from: the vehicle `model`, everything you can look at, your reach and your eye's height. */
  reachWorld(model: THREE.Object3D): ReachWorld {
    const p = this.game.player.params;
    return { model, items: this.game.interaction.items ?? [], range: p?.interactRange ?? 3.2, eyeHeight: p?.eyeHeight ?? 1.62 };
  }

  /** The report on the parts now (partReach.ts): empty with no job on and no toolbox open by a vehicle. */
  targets(set: TargetSet | null = this.targetSet()): PartReach[] {
    return set ? partReport(set.parts, this.reachWorld(set.model)) : [];
  }

  /**
   * `byhand targets [<job>]`: the report on the job on, or on job `kindWord` started on the vehicle at the bench as `byhand <job>` starts it,
   * or on the open toolbox's parts. `short` (the panel's toast) leaves out the lines of the parts the job names but doesn't work on.
   */
  debugTargets(kindWord: string | null = null, { short = false }: { short?: boolean } = {}): string {
    if (kindWord && (!this.hand || this.hand.kind !== kindOf(kindWord))) {
      const said = this.debugStart(kindWord);
      if (!this.hand) return said;
    }
    const set = this.targetSet();
    if (!set) return 'no job by hand under way, and no vehicle by the open toolbox';
    return reportText(set.title, this.targets(set), { short });
  }

  /**
   * `byhand flash`: the target of each part the job works on (or the open toolbox offers) drawn in turn, a `flashSeconds` each, red where
   * the report says a look can't reach it; `off` stops it.
   */
  debugFlash(off = false): string {
    if (off) {
      this.flash.stop();
      return 'the flash is off';
    }
    const set = this.targetSet();
    if (!set) return 'no job by hand under way, and no vehicle by the open toolbox';
    const report = this.targets(set);
    const parts = set.parts.flatMap((p, i) => (p.item && report[i].onModel && report[i].uses ? [{ name: p.name, target: p.item.target, reached: report[i].focused, landsOn: report[i].landsOn }] : []));
    if (!this.flash.start(parts, this.game.scene, this.params.flashSeconds)) return `nothing to flash (${set.title}): none of its parts is on the model`;
    const red = parts.filter((p) => !p.reached).length;
    return `flashing ${parts.length} part${parts.length === 1 ? '' : 's'} in turn (${set.title}), ${red} of them red where a look can't reach them: byhand flash off stops it`;
  }

  /** `byhand aim <part>`: the view turned from where you stand to the part (by its key or its name), and what that look focuses. */
  debugAim(name: string | null | undefined): string {
    const set = this.targetSet();
    if (!set) return 'no job by hand under way, and no vehicle by the open toolbox';
    const squash = (s: string): string => s.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, ''); // plugCap, "plug cap" or "the plug cap"
    const part = name ? set.parts.find((p) => squash(p.key) === squash(name) || squash(p.name) === squash(name)) : null;
    if (!part) return `aim at which part? ${set.parts.map((p) => p.key).join(', ')}`;
    const to = part.node ? middleOf(part, set.parts) : null;
    if (!to) return `the ${part.name} isn't on the model`;
    const eye = this.game.camera.getWorldPosition(new THREE.Vector3());
    const d = to.clone().sub(eye);
    const player = this.game.player;
    player.yaw = Math.atan2(-d.x, -d.z); // the camera looks down -z at yaw 0 (player/player.ts)
    player.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    const { item, says } = lookFrom(eye, to, set.parts, this.reachWorld(set.model));
    const reach = part.item?.range?.() ?? this.reachWorld(set.model).range;
    const far = `${d.length().toFixed(2)} m off, its reach ${reach.toFixed(1)} m`;
    return `looking at the ${part.name}, ${far}: ${item && item === part.item ? 'the look focuses it' : `the look lands on ${says}`}`;
  }
}
