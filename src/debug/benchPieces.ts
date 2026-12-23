// The pieces the look bench builds alone (bench.html, src/debug/bench.ts, #2155), and that tests/helpers/worldModels.js builds for the bare-block
// test: one list, so a piece is named the same on both and a builder added for one is on the other. Every piece here is built from nothing of the
// farm (a random stream, a colour, a kind). The set pieces that stand on the farm's layout and ground (the village, the yards, the riverside) need
// the farm's plan and a stand-in physics world, so they stay in the helper alone and are shot in place with tools/shot.mjs.
//
// A module whose piece can be posed (a hen walking or pecking, a lid open) exports `BENCH_POSES`, and its entry here names them as `poses`, so the
// bench takes `?pose=<name>` (tests/lookBench.test.js fails a module that exports them with no entry taking them).

import * as THREE from 'three';
import { buildExcavator, excavatorMaterials } from '../world/excavatorModel.ts';
import { buildContainer, containerMaterials } from '../world/containerModel.ts';
import { buildCabin, cabinMaterials } from '../world/siteCabinModel.ts';
import { buildScreeningPlant, plantMaterials } from '../world/screeningPlantModel.ts';
import { buildHenHouse, buildPigArk } from '../world/orchardKit.ts';
import { buildFarmQuad } from '../vehicle/neighbourVehicles.ts';
import { buildLoaderTractorModel } from '../vehicle/loaderTractorModel.ts';
import { buildTransporter } from '../vehicle/transporterModel.ts';
import { buildRollingRoadModel } from '../visitors/rollingRoadModel.ts';
import { buildBundle } from '../items/brushwood.ts';
import { buildTrigPillar, buildCairn } from '../world/moorProps.ts';
import { buildBridleGate } from '../world/kits/gates.ts';
import * as signs from '../world/roadSigns.ts';
import * as furniture from '../world/roadFurniture.ts';
import { buildLorryModel } from '../world/lorryModel.ts';
import { buildDrainGrate } from '../world/kits/ground.ts';
import { buildCow } from '../world/cattleModel.ts';
import { buildTyreRackModel } from '../workshop/tyreRackModel.ts';
import { buildSparesModel } from '../workshop/sparesModel.ts';
import { buildBottleShelfModel } from '../world/bottleShelfModel.ts';
import { buildKeyBoardModel, buildHungKey } from '../workshop/keyBoardModel.ts';
import { buildToolBoardModel } from '../workshop/toolBoardModel.ts';
import { buildToolModel, buildToolModels } from '../items/toolModels.ts';
import { buildChargerModel } from '../workshop/chargerModel.ts';
import { buildJack, buildAxleStand } from '../workshop/jackModel.ts';
import { buildDesk } from '../workshop/deskModel.ts';
import { buildTin } from '../world/moneyTin.ts';
import { buildBiscuitTin, buildPlankShelf, BENCH_POSES as TIN_POSES } from '../world/biscuitTin.ts';
import { buildRosette } from '../world/trophyShelf.ts';
import { buildBoosterModel } from '../items/boosterPack.ts';
import { buildBatteryModel } from '../items/battery.ts';
import { buildLunchBag } from '../items/lunchBag.ts';
import { buildGeneratorModel } from '../items/generatorModel.ts';
import { buildSlungCoat } from '../items/slungCoat.ts';
import { buildRackStrap } from '../items/rackStrap.ts';
import { buildRound, buildLog } from '../items/woodPieces.ts';
import { buildNotebookModel } from '../workshop/notebookModel.ts';
import { buildManualModel } from '../workshop/manualModel.ts';
import * as shed from '../workshop/shedModels.ts';
import * as parts from '../workshop/partModels.ts';
import * as dips from '../items/dipModels.ts';

/** What a piece is built with: the helper hands its own streams and a tracer, the bench its own streams and the builder as it is. */
export interface BenchKit {
  /** The builder to call: the helper's records that it ran (bareBlocks.test.js compares those with what the source exports); the bench's is the builder itself. */
  trace<F extends object>(builder: F): F;
  /** The stream most pieces draw their variety from. */
  random: () => number;
  /** The pit relics' weathering. */
  wear: () => number;
  /** A stream of a piece's own, by number, for a piece the helper has always built from its own seed. */
  seeded: (seed: number) => () => number;
}

/** One way to pose a built piece, from its module's `BENCH_POSES`: a hen pecking, a lid open. */
export interface BenchPose { name: string; pose(model: THREE.Object3D): void }

/** Which of the bare-block test's lists the piece is held to: a set piece, a barn prop, another world model or an item. */
export type PieceKind = 'world' | 'setPiece' | 'barnProp' | 'item';

/** A piece of the shared list: its name (the helper's), its kind and how it is built. */
export interface BenchPiece { kind: PieceKind; name: string; build(k: BenchKit): THREE.Object3D; poses?: readonly BenchPose[] }

const piece = (kind: PieceKind, name: string, build: (k: BenchKit) => THREE.Object3D, poses?: readonly BenchPose[]): BenchPiece => ({ kind, name, build, poses });

/** The barn's key board as the game hangs it, with every key the farm can have. */
const KEY_NAMES = ['Farm 300', 'Bruin', 'RB300', 'Hornet', 'Adder', 'Shepherd', 'Asp 50', 'TZ 65', 'T185', 'Clipper 12', 'Ursa 450', 'Plover', 'Hartley 35', 'Yak', 'Tor', 'Crag'];

/** In the helper's order; it builds them by name among its own, so each draws from its streams just where it always did. */
export const BENCH_PIECES: readonly BenchPiece[] = [
  // The pit's relics, weathered as they stand there (#1003).
  piece('world', 'excavator', (k) => k.trace(buildExcavator)(excavatorMaterials(k.random, k.wear)).group),
  piece('world', 'container', (k) => k.trace(buildContainer)(containerMaterials(k.random, k.wear), k.random).group),
  piece('world', 'siteCabin', (k) => k.trace(buildCabin)(cabinMaterials(k.random, k.wear)).group),
  piece('world', 'screeningPlant', (k) => k.trace(buildScreeningPlant)(plantMaterials(k.random, k.wear), { headX: 16, headY: 4.2, ground: () => -0.06, side: 1 }).group),
  // The orchard's houses, the neighbour's vehicles and the rolling road.
  piece('world', 'henHouse', (k) => k.trace(buildHenHouse)(k.seeded(61))),
  piece('world', 'pigArk', (k) => k.trace(buildPigArk)(k.seeded(127))),
  piece('world', 'farmQuad', (k) => k.trace(buildFarmQuad)(0x4c6a3c)), // the neighbour's quad, worn (#925)
  piece('world', 'loaderTractor', (k) => k.trace(buildLoaderTractorModel)({ bodyColor: 0x23548f })), // her newer tractor with its front loader (#926)
  piece('world', 'transporter', (k) => k.trace(buildTransporter)()), // the vehicle mover's pickup and tilt-bed trailer (#1345)
  piece('setPiece', 'rolling-road-trailer', (k) => k.trace(buildRollingRoadModel)(k.seeded(524))),
  piece('setPiece', 'brushwood', (k) => k.trace(buildBundle)(k.random)),
  // The Moor's (#713).
  piece('world', 'trigPillar', (k) => k.trace(buildTrigPillar)(k.random)),
  piece('world', 'cairn', (k) => k.trace(buildCairn)(k.random)),
  piece('world', 'bridleGate', (k) => k.trace(buildBridleGate)(k.random)),
  piece('world', 'ladderStile', (k) => k.trace(signs.buildLadderStile)(k.random)),
  // The lanes' signs and furniture (#687).
  piece('world', 'passingPlaceSign', (k) => k.trace(signs.buildPassingPlaceSign)()),
  piece('world', 'singleTrackSign', (k) => k.trace(signs.buildSingleTrackSign)()),
  piece('world', 'nationalLimitSign', (k) => k.trace(signs.buildNationalLimitSign)()),
  piece('world', 'bendsSign', (k) => k.trace(signs.buildBendsSign)()),
  piece('world', 'fordSign', (k) => k.trace(signs.buildFordSign)()),
  piece('world', 'chevronBoard', (k) => k.trace(signs.buildChevronBoard)()),
  piece('world', 'signPost', (k) => k.trace(signs.buildSignPost)(signs.chevronTexture(), 0.9, 0.56)),
  piece('world', 'depthGauge', (k) => k.trace(signs.buildDepthGauge)(k.random)),
  piece('world', 'fingerpost', (k) => k.trace(signs.buildFingerpost)(k.random)),
  piece('world', 'giveWaySign', (k) => k.trace(signs.buildGiveWaySign)()),
  piece('world', 'fingerpostArms', (k) => k.trace(signs.buildFingerpostArms)(k.random, [{ lines: ['Kelby 4'], yaw: 0 }, { lines: ['Ashwell 3'], yaw: Math.PI }])),
  piece('world', 'gritBin', (k) => k.trace(furniture.buildGritBin)()),
  piece('world', 'gritHeap', (k) => k.trace(furniture.buildGritHeap)()),
  piece('world', 'postbox', (k) => k.trace(furniture.buildPostbox)(k.random)),
  piece('world', 'binStand', (k) => k.trace(furniture.buildBinStand)(k.random)),
  piece('world', 'busStopFlag', (k) => k.trace(furniture.buildBusStopFlag)()),
  piece('world', 'lorry', (k) => k.trace(buildLorryModel)()),
  piece('world', 'drainGrate', (k) => k.trace(buildDrainGrate)()),
  piece('world', 'stile', (k) => k.trace(signs.buildStile)(k.random)),
  piece('world', 'cow', (k) => k.trace(buildCow)(0)),
  // The barn's props and what hangs or lies on them.
  piece('barnProp', 'tyreRack', (k) => k.trace(buildTyreRackModel)()),
  piece('barnProp', 'sparesRack', (k) => k.trace(buildSparesModel)()),
  piece('barnProp', 'bottleShelf', (k) => k.trace(buildBottleShelfModel)(k.random)),
  piece('item', 'lyingKey', (k) => k.trace(buildHungKey)('twine', 0xc8302c, () => 0.5)),
  piece('barnProp', 'toolBoard', (k) => k.trace(buildToolBoardModel)()),
  piece('item', 'toolHammer', (k) => k.trace(buildToolModel)('hammer')),
  piece('item', 'toolKit', (k) => {
    const g = new THREE.Group();
    g.name = 'toolKit';
    Object.values(k.trace(buildToolModels)()).forEach((m, i) => {
      m.position.x = i * 0.35;
      g.add(m);
    });
    return g;
  }),
  piece('barnProp', 'keyBoard', (k) => k.trace(buildKeyBoardModel)(KEY_NAMES, () => 0.5)),
  piece('barnProp', 'batteryCharger', (k) => k.trace(buildChargerModel)().group),
  piece('barnProp', 'trolley-jack', (k) => k.trace(buildJack)()),
  piece('barnProp', 'axle-stand', (k) => k.trace(buildAxleStand)()),
  piece('barnProp', 'barn-desk', (k) => k.trace(buildDesk)(k.random)),
  // The money tin, the biscuit tin and its shelf, a rosette.
  piece('world', 'moneyTin', (k) => k.trace(buildTin)().group),
  piece('world', 'biscuitTin', (k) => k.trace(buildBiscuitTin)().group, TIN_POSES),
  piece('world', 'biscuitShelf', (k) => k.trace(buildPlankShelf)()),
  piece('world', 'rosette', (k) => k.trace(buildRosette)(0xc03030)),
  // Carried items and the workshop's fixtures that need no scene.
  piece('item', 'boosterPack', (k) => k.trace(buildBoosterModel)()),
  piece('item', 'battery small', (k) => k.trace(buildBatteryModel)('small', 'Test')),
  piece('item', 'battery big', (k) => k.trace(buildBatteryModel)('big', 'Test')),
  piece('item', 'lunchBag', (k) => k.trace(buildLunchBag)()),
  piece('item', 'generator', (k) => k.trace(buildGeneratorModel)().group),
  piece('item', 'slungCoat gate', (k) => k.trace(buildSlungCoat)('#4b4a32')),
  piece('item', 'slungCoat rack', (k) => k.trace(buildSlungCoat)('#5a4630', { flat: 0.3, rise: 0.05, back: 0.46, fronts: 0.34 })),
  piece('item', 'rackStrap', (k) => k.trace(buildRackStrap)('can')),
  piece('item', 'woodRound', (k) => k.trace(buildRound)(k.random)),
  piece('item', 'woodLog', (k) => k.trace(buildLog)()),
  piece('item', 'notebook', (k) => k.trace(buildNotebookModel)()),
  piece('item', 'workshop manual', (k) => k.trace(buildManualModel)()),
  piece('item', 'compressor', (k) => k.trace(shed.buildCompressor)().group),
  piece('item', 'washer', (k) => k.trace(shed.buildWasher)().group),
  piece('item', 'pit', (k) => k.trace(shed.buildPit)().group),
  piece('item', 'pitCover', (k) => k.trace(shed.buildPitCover)().group), // the pit's roll-up cover, wound over (#329)
  piece('item', 'catalogue', (k) => k.trace(shed.buildCatalogue)().group),
  piece('item', 'heldPlug', (k) => k.trace(parts.buildPlugPart)({ part: 'plug', kind: 'rich', gap: 0.7 })),
  piece('item', 'heldFilter', (k) => k.trace(parts.buildFilterPart)({ part: 'filter', kind: 'caked', clog: 0.8 })),
  piece('item', 'heldPiston', (k) => k.trace(parts.buildPistonPart)({ part: 'piston', kind: 'seized' })),
  piece('item', 'heldChain', (k) => k.trace(parts.buildChainPart)({ part: 'chain', kind: 'slack', dry: true })),
  piece('item', 'heldDipstick', (k) => k.trace(dips.buildDipstick)()),
  piece('item', 'heldRag', (k) => k.trace(dips.buildDipRag)()),
  piece('item', 'tankNeck', (k) => k.trace(dips.buildTankNeck)({ diesel: true })),
  piece('item', 'heldTankStick', (k) => k.trace(dips.buildTankStick)()),
];
