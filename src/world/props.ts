import { tiedOpenSpots, leafRoutes, fieldLeafLength, FIELD_GATE } from './fieldPlan.ts';
import { STOCK_FIELDS } from './layout.ts';
import { timed } from '../core/loadSteps.ts';
import * as THREE from 'three';
import { swayMaterials } from '../effects/windSway.ts';
import { inPlace, isJobPlace } from './jobFields.ts';
import { enableShadows, instanceModel, modelBounds } from './assets.ts';
import { tiledInstances } from './tiledInstances.ts';
import { scatterStubble, stubbleShares } from './stubbleScatter.ts';
import { cropMargins } from './fieldLandmarks.ts';
import { buildBarnShed, isBarnBuildLayout } from './barnBuild.ts';
import { underRoof, isBarnLayout } from './barn.ts';
import { buildGardenWall, buildHomeRails } from './farmsteadProps.ts';
import { buildYardGates, buildYardFurniture, buildStackyardKit, restingHeight } from './yardKit.ts';
import { gatePosts, gapAt, yardTieBack, YARD_POST, YARD_GATE_HALF } from './yardPlaces.ts';
import { paletteMaterial } from './kits/palette.ts';
import { silveredTimberMaterial, plank } from './kits/timber.ts';
import { buildYardLights } from './yardLights.ts';
import { buildWeatherVane } from './weatherVane.ts';
import { buildJumpRamp } from './jumpRamp.ts';
import { buildHill } from './hillProps.ts';
import { buildWoods } from './woodsProps.ts';
import { buildQuarry, buildPitEntrance } from './quarryProps.ts';
import { buildFieldLandmarks } from './landmarkProps.ts';
import { buildOutbuildings } from './outbuildingProps.ts';
import { buildNeighbourFarm } from './neighbourFarmProps.ts';
import { buildNeighbourLand } from './neighbourLandProps.ts';
import { buildBackLaneProps } from './backLaneProps.ts';
import { buildMoorProps } from './moorProps.ts';
import { buildUpperThornby } from './upperThornby.ts';
import { buildVillage, mergeInto } from './villageProps.ts';
import { buildBrookCulvert } from './brookProps.ts';
import { buildBrookPipe } from './brookPipe.ts';
import { buildFarmBridge } from './farmBridge.ts';
import { buildHardcoreTracks, type Pothole } from './hardcoreTrack.ts';
import { buildTarmacTracks } from './tarmacTracks.ts';
import { tarmacTexture, plainTarmacTexture, onRoad } from './kits/roads.ts';
import { wearOf } from './roadWear.ts';
import { Scatter } from './scatter.ts';
import { oakSeason } from './fieldOaks.ts';
import { layHedge, endGaps, postBoards, postLeaves, bypassPostFace, BOARD_THICK } from './hedgeLay.ts';
import { farmWaterAt } from './waterAt.ts';
import { SLUNG_COAT } from '../items/slungCoat.ts';
import { leafReach } from './hedgeSolid.ts';
import { buildFarHedges, HedgeSwap, leafTint, FAR_HEDGE_TOP, FAR_HEDGE_WIDTH, FAR_HEDGE_END } from './hedgeFar.ts';
import { Gate, DEFAULT_GATE_PARAMS } from './gates.ts';
import { gatePost, gateLeaf, gateCatchPieces, gateHookPieces, addPieces, slackRound } from './kits/gates.ts';
import { chainAlong } from './entranceKit.ts';
import { Parts } from './parts.ts';
import { layTarmacOn } from './farLandView.ts';
import { roadOn } from './farLand.ts';
import { roadNetwork } from './roads.ts';
import { junctionBreaks, junctionMouths, layByOf, A_ROAD_PATCH } from './aRoadFittings.ts';
import { buildARoadProps } from './aRoadProps.ts';
import { buildLaneFittings } from './laneFittingsProps.ts';
import { fordBed, laneSlows } from './laneSigns.ts';
import { GRID_SILL, gridWidth, moorGrids, MOOR_GRID_LENGTH } from './moorPlaces.ts';
import { buildRoadMesh, cutHoles, grassStripTexture, inStretches, joiningGiveWays } from './roadMesh.ts';
import { laneDrains } from './lanePlaces.ts';
import { drainHole } from './kits/ground.ts';
import { fieldGatepost, laneGateMaterials } from './laneGateProps.ts';
import { buildCattleGrid, buildReflectorPosts, buildDriveVerge } from './driveProps.ts';
import { streamFor } from './propStreams.ts';
import { hedgeOakSpots, distantTreeSpots, OAK_TRUNK } from './treeSpots.ts';
import { placementContext } from './farmPlacement.ts';
import { context2d } from '../core/pageElement.ts';
import type { BuildContext, FixedBox } from './buildContext.ts';
import type { GateParams } from './gates.ts';
import type { FarPiece } from './hedgeFar.ts';
import type { LoadedModels } from './assets.ts';

/** A model the props can't do without: JavaScript threw reading its scene, and this throws the same. */
function model(models: LoadedModels, name: string): NonNullable<LoadedModels[string]> {
  const m = models[name];
  if (!m) throw new TypeError(`no ${name} model`);
  return m;
}

/** What the world hands `buildProps`: the builders' context without what the props add to it. */
export type PropsInput = Omit<BuildContext, 'random' | 'streamFor' | 'later' | 'scatter' | 'anchors' | 'fixedBox'>;

/** The builders' context as the props make it, with the gates' shared params once they are set. */
type PropsContext = BuildContext & { gateParams?: GateParams };

/** A gateway in a hedge or a wall: the gap a gate shuts. */
type GateGap = ConstructorParameters<typeof Gate>[0]['gap'];

/** A silage bale the spike can lift: its mesh, its collider and where it stands. */
export interface PropBale { mesh: THREE.Mesh; collider: ReturnType<FixedBox>; x: number; y: number; z: number; yaw: number }

/** What `buildProps` hands back to the world. */
export interface BuiltProps {
  hedgeSwaps: HedgeSwap[]; treeSwaps: HedgeSwap[]; barn: ReturnType<typeof buildBarnShed>; yardLights: ReturnType<typeof buildYardLights>;
  vane: ReturnType<typeof buildWeatherVane>; jumpRamp: ReturnType<typeof buildJumpRamp> | null; silage: Array<PropBale & { id: string }>; puddles: PuddleMesh[]; potholes: Pothole[];
  yard: ReturnType<typeof buildYardFurniture>; pitEntrance: THREE.Group | null; gates: Gate[]; neighbourFarm: ReturnType<typeof buildNeighbourFarm>;
  neighbourLand: ReturnType<typeof buildNeighbourLand>; village: ReturnType<typeof buildVillage>; gateParams: GateParams | undefined; moor: ReturnType<typeof buildMoorProps>;
  stream: ReturnType<typeof buildHill>['stream'] | null; hut: ReturnType<typeof buildHill>['hut']; anchors: BuildContext['anchors']; later: BuildContext['later'];
}

const UP = new THREE.Vector3(0, 1, 0);
/** m out from the middle of the yard's concrete that the farmstead's tufts of grass grow to, either way along x and z. */
const TUFT_REACH = 78.5;

function matrixAt(x: number, y: number, z: number, yaw: number, sx: number, sy = sx, sz = sx): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(UP, yaw),
    new THREE.Vector3(sx, sy, sz),
  );
}

export { streamFor }; // each builder's own random stream (propStreams.js), here for the tests that already read it from props.ts

/**
 * Builds every static prop on the farm and its colliders. What is only drawn near you and isn't needed for the first view (the grass, the stubble,
 * the Moor's plants) goes on `later`: [{ name, build }], which the World builds behind the start screen (#1107).
 */
export function buildProps(ctx: PropsInput): BuiltProps {
  const c: PropsContext = {
    ...ctx,
    random: () => {
      throw new TypeError('A builder\'s random stream is set as it runs'); // it was null until the first builder ran
    },
    streamFor,
    later: [],
    scatter: new Scatter(oakSeason(ctx)), // the oaks and bushes every builder places, scattered once at the end (scatter.ts, #837)
    anchors: [], // every trunk the green's winch can hook (items/winchAnchor.ts): { x, y, z, r }
    fixedBox: (x, y, z, hx, hy, hz, rotY = 0) => {
      const q = new THREE.Quaternion().setFromAxisAngle(UP, rotY);
      return ctx.physics.createCollider(
        ctx.RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(q),
      );
    },
  };
  const run = <T>(name: string, build: () => T): T => {
    c.random = streamFor(name);
    return timed(`props · ${name}`, build);
  };

  const barn = run('buildBarn', () => buildBarn(c));
  const hedgeSwap = run('buildHedges', () => buildHedges(c));
  c.gateParams = { ...DEFAULT_GATE_PARAMS }; // shared by the gates, tuned in the panel
  const gates = run('gates', () => [buildGate(c), buildQuarryGate(c), buildBypassGate(c), buildMoorGate(c), ...buildFieldGates(c)].filter((g): g is Gate => !!g));
  const pitEntrance = run('buildPitLaneGate', () => buildPitLaneGate(c)); // the pit's shut lane gate and its entrance (#685, #1002)
  run('buildCattleGrid', () => buildCattleGrid(c));
  run('buildReflectorPosts', () => buildReflectorPosts(c));
  run('buildDriveVerge', () => buildDriveVerge(c));
  run('buildPublicLane', () => buildPublicLane(c));
  run('buildBackLane', () => buildBackLane(c));
  run('buildPaddock', () => buildPaddock(c));
  run('buildGardenWall', () => buildGardenWall(c)); // the garden plot and Home Ground's rail (#682)
  run('buildHomeRails', () => buildHomeRails(c));
  run('buildYardGates', () => buildYardGates(c)); // the yard's dressing on the new farm (#817): its steel gates, the barn wall's gear, the heaps and the stackyard's bales
  const yard = run('buildYardFurniture', () => buildYardFurniture(c));
  run('buildStackyardKit', () => buildStackyardKit(c));
  const yardLights = run('buildYardLights', () => buildYardLights(c)); // the floodlights on the barn's gable and on a pole behind the tanks, dimmed up after dark (#817)
  const vane = run('buildWeatherVane', () => buildWeatherVane(c)); // on the barn's ridge, turning into the wind (#169)
  const bale = run('buildBales', () => buildBales(c));
  run('buildOutbuildings', () => buildOutbuildings({ ...c, bale }));
  const neighbourFarm = run('buildNeighbourFarm', () => buildNeighbourFarm(c));
  run('buildUpperThornby', () => buildUpperThornby(c)); // the far hamlet on the hill to the west, seen from Back Lane (#686)
  const backLane = run('buildBackLaneProps', () => buildBackLaneProps(c)); // Back Lane's hedges and gates (#686)
  const moor = run('buildMoorProps', () => buildMoorProps(c)); // the Moor beyond it: ridge wall, stile, trig pillar, grids and plants (#713)
  const neighbourLand = run('buildNeighbourLand', () => buildNeighbourLand(c)); // her fields across the lane (#569), with their trees, gates, troughs and feeders (#1490)
  const aRoad = run('buildARoadProps', () => buildARoadProps(c)); // the A-road's hedges and the junctions' furniture (#687)
  const laneFittings = run('buildLaneFittings', () => buildLaneFittings(c)); // the lane's cottages, gateways, bin and postbox (#687)
  const village = run('buildVillage', () => buildVillage({ ...c, laneTexture }));
  run('buildBrookCulvert', () => buildBrookCulvert(c));
  run('buildBrookPipe', () => buildBrookPipe(c)); // where the brook goes under the A-road (#1534)
  run('buildFarmBridge', () => buildFarmBridge(c)); // where the stone track south crosses the river's head (#689)
  const hardcore = run('buildHardcoreTracks', () => buildHardcoreTracks(c)); // the stone tracks' hardcore, their loose stones and their potholes' water (#1447)
  run('buildTarmacTracks', () => buildTarmacTracks(c)); // the tarmac of the drive, her track and farmTrack, with the drive's seams, straw and potholes (#1471)
  if (neighbourFarm) gates.push(neighbourFarm.gate); // the yard's own gate opens and shuts like the farm's
  if (neighbourLand) gates.push(neighbourLand.gate); // and so does her north field gate
  if (laneFittings) gates.push(...laneFittings.gates); // and the lane's gate into her yard field (#1492)
  gates.push(...run('buildYardLeaves', () => buildYardLeaves(c))); // the yard's own three, hung on its posts and tied back open (#1419)
  const silage = bale.silage;
  run('buildTrees', () => buildTrees(c));
  run('buildDistantTrees', () => buildDistantTrees(c));
  c.later.push({ name: 'grass', build: () => run('buildGrass', () => buildGrass(c)) }, { name: 'stubble', build: () => run('buildStubble', () => buildStubble(c)) });
  const puddles = [...run('buildPuddles', () => buildPuddles(c)), ...hardcore.water]; // the potholes' after the track's, in the ice's order (world.ts)
  run('buildBogs', () => buildBogs(c));
  const hillProps = ctx.fields.hill ? run('buildHill', () => buildHill(c)) : null;
  if (ctx.fields.woods) run('buildWoods', () => buildWoods(c));
  const quarrySite = ctx.fields.quarry ? run('buildQuarry', () => buildQuarry(c)) : null; // its scrub's own near and far swap (#1004)
  run('buildFieldLandmarks', () => buildFieldLandmarks(c)); // the landmark in each field (#815)
  const jumpRamp = ctx.layout.jumpRamp ? run('buildJumpRamp', () => buildJumpRamp(c)) : null;
  const treeSwap = run('scatter', () => c.scatter.build(c.scene)); // every builder's oaks and bushes, the far ones swapped in beyond treeFullDistance
  const isSwap = (s: unknown): s is HedgeSwap => s instanceof HedgeSwap;
  return { hedgeSwaps: [hedgeSwap, hillProps?.wallSwap, neighbourLand?.hedgeSwap, backLane?.hedgeSwap, moor?.hedgeSwap, aRoad?.hedgeSwap, pitEntrance?.userData.hedgeSwap].filter(isSwap), treeSwaps: [treeSwap, quarrySite?.userData.treeSwap].filter(isSwap), barn, yardLights, vane, jumpRamp, silage, puddles, potholes: hardcore.potholes, yard, pitEntrance, gates, neighbourFarm, neighbourLand, village, gateParams: c.gateParams, moor, stream: hillProps?.stream ?? null, hut: hillProps?.hut ?? null, anchors: c.anchors, later: c.later };
}

function buildBarn(c: BuildContext): ReturnType<typeof buildBarnShed> {
  const { layout } = c;
  if (!isBarnBuildLayout(layout)) throw new TypeError('the layout has no barn'); // as the builder's reading it threw
  return buildBarnShed({ ...c, layout });
}

function buildHedges({ scene, models, layout, heights, fields, fixedBox, random }: BuildContext): HedgeSwap {
  const { hedgeThickness: T } = layout;
  const hedgeModel = model(models, 'hedge').scene;
  const hedgeSize = modelBounds(hedgeModel).getSize(new THREE.Vector3());
  const hedgeTop = modelBounds(hedgeModel).max.y; // its leaves' top above its origin
  const blockReach = leafReach(hedgeModel, hedgeSize); // how far its leaves reach, so none hangs past the solid part (hedgeSolid.js, #829)
  const hedgeMatrices: THREE.Matrix4[] = [];
  const farPieces: FarPiece[] = []; // the far version's strips (hedgeFar.ts), one for each block, from the same numbers
  const waterAt = farmWaterAt(layout, heights); // a hedge stops on the bank where its line runs into a stream or a pond (#1216)

  // Overlapping, randomly turned blocks of varying height read as an irregular hedgerow rather than a row of cubes. Each hedge line
  // (fields.js) runs a metre past its ends so the corners close. The lane's hedges are taller than the rest.
  for (const h of fields.hedges) {
    const own = h.height; // a hedge's own height, where it is taller than the rest
    const H = own === null || own === undefined ? layout.hedgeHeight : Number(own);
    const lay = layHedge(h, { T, H, heightAt: heights.heightAt, random, blockReach, waterAt, ends: endGaps(h, fields.hedges) }); // no bushes in them (#1124)
    const blocks: Array<{ s: number, x: number, z: number, top: number, width: number, gap: boolean }> = []; // { s, x, z, top, width, gap } for the far version: gap where a stretch starts (a gateway before it)
    let prevS: number | null = null;
    for (const b of lay.blocks) {
      hedgeMatrices.push(matrixAt(b.x, b.y, b.z, b.spin, b.width / hedgeSize.x, (H / hedgeSize.y) * b.tall, b.width / hedgeSize.z));
      // A stretch starts where the last block was a gateway away, or across water whose blocks were left out (more than a coarse block's step).
      const last = prevS;
      const gap = last === null || h.gaps.some((g) => last < g.at && b.s > g.at) || b.s - last > 3.5;
      blocks.push({ s: b.s, x: b.x, z: b.z, top: b.y + H * b.tall * FAR_HEDGE_TOP, width: b.width * FAR_HEDGE_WIDTH, gap });
      prevS = b.s;
    }
    const pointAt = lay.pointAt;

    // The far version: a strip for each block, from the middle between it and the last to the middle between it and the next, so a stretch of
    // hedge is one unbroken line with the blocks' heights, and closed with half a block's length at each end of a stretch.
    blocks.forEach((b, i) => {
      const prev = b.gap ? null : blocks[i - 1];
      const after = blocks[i + 1];
      const next = after && !after.gap ? after : null;
      const from = prev ? (prev.s + b.s) / 2 : b.s - FAR_HEDGE_END;
      const to = next ? (next.s + b.s) / 2 : b.s + FAR_HEDGE_END;
      const mid = pointAt((from + to) / 2);
      const a = pointAt(from);
      const e = pointAt(to);
      farPieces.push({
        x: b.x, z: b.z, cx: mid.x, cz: mid.z, along: [h.dx, h.dz], length: to - from, width: b.width, top: b.top, gap: b.gap, kind: 'hedge',
        groundA: heights.heightAt(a.x, a.z), groundB: heights.heightAt(e.x, e.z),
      });
    });
    for (const k of lay.colliders) fixedBox(k.x, k.y, k.z, k.hx, k.hy, k.hz, k.turn);
  }
  // The hedge's leaves carried over the cattle grid field gate's boards to its far post's top (#1476): one more block in the same draw.
  const post = layout.road ? bypassPostFace(layout.road, heights.heightAt) : null;
  if (post) {
    const v = postLeaves(post.face, post.into, blockReach, T);
    const base = heights.heightAt(v.x, v.z) - 0.2; // sunk as the hedge's blocks are
    hedgeMatrices.push(matrixAt(v.x, base, v.z, v.spin, v.width / hedgeSize.x, (post.ground + v.top - base) / hedgeTop, v.deep / hedgeSize.z));
  }
  // Hedges don't cast shadows: there are hundreds of instances and the shadow pass would double their cost.
  swayMaterials(hedgeModel, 'hedge', layout.hedgeHeight);
  const near = instanceModel(hedgeModel, hedgeMatrices, { castShadow: false });
  const far = buildFarHedges(farPieces, { tint: leafTint(hedgeModel) });
  scene.add(near, far);
  return new HedgeSwap(near, far);
}

function buildGate(c: PropsContext): Gate {
  const { layout } = c;
  return buildFiveBarGate(c, { id: 'south', gate: layout.gate, z: layout.gate.z, dir: 1, gap: c.fields.gates.south });
}

/** The pit's farm gate (#685, `layout.quarry.gates`, the open one) in the pit's west fence: a field gate tied open into the field. */
function buildQuarryGate(c: PropsContext): Gate | null {
  const { layout } = c;
  if (!layout.quarry) return null;
  const way = layout.quarry.gates.find((g) => g.open);
  if (!way) throw new TypeError('The pit has no open gate'); // reading its place threw
  return buildFiveBarGate(c, { id: 'quarry', gate: { x: way.x, width: way.width, open: true }, z: way.z, dir: -1, yaw: Math.atan2(way.inward[0] ?? NaN, way.inward[1] ?? NaN), gap: c.fields.gates.quarry });
}

/**
 * The pit's lane gate on the new farm (#685): the way the lorries came in, now shut and chained for good (Jamie, 15 November 2026). Solid and
 * never a `Gate`, so nothing opens it: the haul road ends in it, and you and the girls come in by the farm gate. Dressed with its entrance (#1002):
 * quarryProps.ts `buildPitEntrance`, which keeps this gate's collider as it was. Returns the entrance's group, or null.
 */
function buildPitLaneGate(c: BuildContext): THREE.Group | null {
  return buildPitEntrance(c);
}

/**
 * A five-bar field gate at (gate.x, z) in a hedge along x. `dir` is the way it swings back into its field: 1 towards -z (the south hedge), -1 towards +z.
 * `yaw` turns the whole gate about its middle, for a fence along z (the pit's west side): then +z in the gate's own frame points along `yaw` into the field.
 * `ground` stands each post, the stake and the leaf's closing stile on their own ground rather than the gateway's middle (#1448's, on falling
 * ground), the leaf hung at its post and falling with the ground to its free end, its stiles upright; `restsOpen` keeps the girls from shutting it (#1419).
 */
export function buildFiveBarGate(
  { scene, heights, fixedBox, gateParams, drawDistance }: Pick<PropsContext, 'scene' | 'fixedBox' | 'gateParams'> & { heights: Pick<PropsContext['heights'], 'heightAt'>, drawDistance?: Pick<PropsContext['drawDistance'], 'add'> },
  { id, gate, z: F, dir, gap, yaw = 0, ground = false, restsOpen = false }: {
    id: string, gate: { x: number, width: number, open?: boolean }, z: number, dir: number, gap: GateGap, yaw?: number, ground?: boolean, restsOpen?: boolean,
  },
): Gate {
  const y = heights.heightAt(gate.x, F);
  /** The ground at (lx, lz) in the gate's own frame, above the group's middle: 0 for a gate stood whole at its middle. */
  const groundAt = (lx: number, lz: number): number => ground ? heights.heightAt(gate.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), F - lx * Math.sin(yaw) + lz * Math.cos(yaw)) - y : 0;
  // The field gates in silvered timber, the posts darker and more weathered (#1448); the older two keep their plain colours, and their drawn hashes.
  const wood = ground ? silveredTimberMaterial('leaf') : new THREE.MeshStandardMaterial({ color: 0x8b7d66, roughness: 0.9 });
  const postMat = ground ? silveredTimberMaterial('post') : new THREE.MeshStandardMaterial({ color: 0x6b5a45, roughness: 0.95 });
  const g = new THREE.Group();
  if (ground) g.name = `gate:${id}`; // the field gates' own name, for the test models (the older two keep theirs, and their drawn hashes)
  g.position.set(gate.x, y, F);
  g.rotation.y = yaw;
  const w = gate.width;

  const posts = new THREE.Group();
  posts.name = 'gatePosts';
  g.add(posts);
  for (const sx of [-1, 1]) {
    const post = gatePost('square', { post: postMat });
    post.position.set((sx * w) / 2, groundAt((sx * w) / 2, 0), 0);
    posts.add(post);
  }
  // The field leaf (kits/gates.ts), hung on the west post and latched to the east (#1492), the latch on the side it swings away from. Open (layout.gate.open), it's swung back into the field and tied to a stake.
  const leafW = fieldLeafLength(w);
  const iron = paletteMaterial('castIron', { wear: 0.5 });
  const leaf = gateLeaf('field', leafW, { wood, iron }, { latch: dir });
  leaf.name = 'gateLeaf';
  leaf.position.set(-w / 2 + FIELD_GATE.hinge, groundAt(-w / 2, 0), 0);
  const swing = dir * (Math.PI / 2 + 0.08); // swung right open
  // Its bars run up or down to where the closing stile meets the ground under it, shut against the far post or swung open (no more than 0.8 m either way, a
  // steep gateway): a fall along its length, not a lean about its hinge, which ran its top into the shutting post or off it (#1492).
  const fall = (lx: number, lz: number): number => Math.max(-0.8, Math.min(0.8, groundAt(lx, lz) - leaf.position.y)) / leafW;
  const openEnd = new THREE.Vector3(leafW, 0, 0).applyAxisAngle(UP, swing).add(leaf.position);
  const shutFall = fall(w / 2 - 0.15, 0), openFall = fall(openEnd.x, openEnd.z);
  leaf.matrixAutoUpdate = false;
  const hangAt = (a: number): void => {
    const slope = new THREE.Matrix4().makeShear(shutFall + (openFall - shutFall) * a, 0, 0, 0, 0, 0); // y by x
    leaf.matrix.makeRotationY(a * swing).multiply(slope).setPosition(leaf.position);
    leaf.matrixWorldNeedsUpdate = true;
  };
  hangAt(gate.open ? 1 : 0);
  posts.add(addPieces(new Parts(), { iron }, gateHookPieces('field', FIELD_GATE.hinge - FIELD_GATE.post), leaf.position.x, leaf.position.y).build());
  posts.add(gateCatch(iron, w / 2, leaf.position.y + shutFall * leafW, dir));
  g.add(leaf);
  const hang = coatHook(leaf, leafW * 0.3, 0.22 + 4 * 0.235 + 0.045); // over the top bar near the hinge, swinging with the leaf (#186)
  const tie = new THREE.Group(); // the stake it's tied to, shown when it is swung right open
  g.add(tie);
  {
    // The stake it's tied to, by the closing end, and a loop of orange baler twine round the two.
    const end = new THREE.Vector3(leafW, 0, 0).applyAxisAngle(UP, swing).add(leaf.position);
    const stake = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), postMat);
    stake.position.set(end.x - 0.12, groundAt(end.x - 0.12, end.z) + 0.5, end.z);
    (ground ? posts : tie).add(stake); // a field gate's stake stands while it is shut too, one mesh with its posts (#1448)
    const twine = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 5, 10),
      ground ? paletteMaterial('plastic', { colour: 0xe0782a }) : new THREE.MeshStandardMaterial({ color: 0xe0782a, roughness: 0.8 }));
    twine.position.set(end.x - 0.06, leaf.position.y + openFall * leafW + 0.92, end.z);
    twine.rotation.x = Math.PI / 2;
    tie.add(twine);
  }
  // Each gate's posts, stake and catch, leaf and latch, and twine one mesh a material (#1448): nine gates of 13 meshes put the hill's spots over their draw calls.
  for (const part of [posts, leaf, tie]) mergeInto(part);
  enableShadows(g);
  // Its latch, catch and hinges cast no shadow and are cut off with the ground cover: too small to see from there, and a draw call each (#1492).
  const near = { minX: gate.x, maxX: gate.x, minZ: F, maxZ: F };
  for (const part of [posts, leaf]) {
    const irons = new THREE.Group();
    irons.name = 'ironwork';
    irons.add(...part.children.filter((o) => o instanceof THREE.Mesh && o.material === iron));
    for (const o of irons.children) {
      o.castShadow = false;
      o.userData.tile = near;
    }
    part.add(irons);
    drawDistance?.add(irons, 'coverDistance');
  }
  if (ground) tie.traverse((o) => { o.castShadow = false; }); // a 1 cm loop of twine casts no shadow worth a draw call in the shadow pass
  scene.add(g);
  // Shut, the whole gap is solid; swung open, only the leaf standing out into the field.
  const mid = new THREE.Vector3(leafW / 2, 0, 0).applyAxisAngle(UP, swing).add(leaf.position).applyAxisAngle(UP, yaw);
  // Each box stands on the mean of the ground at its two ends and reaches down to the lower (#1448): no change for a gate stood whole at its middle.
  const span = (a: number, b: number): { mid: number, drop: number } => ({ mid: (a + b) / 2, drop: Math.abs(a - b) });
  const shutGround = span(groundAt(-w / 2, 0), groundAt(w / 2, 0)), openGround = span(groundAt(-w / 2, 0), groundAt(openEnd.x, openEnd.z));
  return new Gate({
    id,
    params: gateParams,
    x: gate.x,
    z: F,
    open: !!gate.open,
    pose: (a: number) => {
      hangAt(a);
      tie.visible = a > 0.99;
    },
    solid: fixedBox(gate.x, y + shutGround.mid + 0.8, F, w / 2 + 0.2, 0.9 + shutGround.drop / 2, 0.2, yaw) ?? null,
    swungSolid: fixedBox(gate.x + mid.x, y + openGround.mid + 0.7, F + mid.z, leafW / 2, 0.7 + openGround.drop / 2, 0.08, swing + yaw) ?? null,
    gap,
    hang,
    restsOpen,
  });
}

/** The catch on a field gate's shutting post at `x`, at the height its latch comes to (kits/gates.ts, #1492). */
function gateCatch(iron: THREE.Material, x: number, y: number, side: number): THREE.Group {
  return addPieces(new Parts(), { iron }, gateCatchPieces('field', { post: FIELD_GATE.post, side }), x, y, 0).build();
}

/**
 * Where a girl can sling her wax jacket over a gate's top bar (#186, items/slungCoat.ts): an empty on the leaf at `x` along it, its origin
 * the fold's middle, `top` being the bar's top, so the coat swings with the leaf.
 */
function coatHook(leaf: THREE.Object3D, x: number, top: number): THREE.Object3D {
  const hook = new THREE.Object3D();
  hook.name = 'coatHook';
  hook.position.set(x, top - SLUNG_COAT.wrap - 0.004, 0);
  leaf.add(hook);
  return hook;
}

/**
 * The field gate beside the drive's cattle grid (layout.road.bypass), in the boundary on the lane: for stock and horses, which can't cross the grid, on its own
 * posts so it stands clear of the grid's wing, shut and chained. The same steel gates as the big one, swung back into the drive. Only the new farm has it.
 */
function buildBypassGate({ layout, fields, ...c }: PropsContext): Gate | undefined {
  const b = layout.road?.bypass;
  if (!b) return;
  const post = layout.road ? bypassPostFace(layout.road, c.heights.heightAt) : null;
  const boards = post ? postBoards(post.face, post.into) : [];
  const first = boards[0];
  if (post && first) {
    // All one size, so one plank with its grain to scale (kits/timber.ts), instanced unscaled.
    const mesh = new THREE.InstancedMesh(plank(BOARD_THICK, first.tall, first.run), silveredTimberMaterial('post'), boards.length);
    boards.forEach((p, i) => mesh.setMatrixAt(i, matrixAt(p.x, post.ground + p.y, p.z, 0, 1)));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    c.scene.add(mesh);
  }
  return buildSteelGate({ ...c, layout, id: 'bypass', x: b.x, z: b.z, w: b.width, swing: -1, gap: fields.gates.bypass });
}

/**
 * A five-bar field gate tied back open in every gateway with stock on a side (#1448, layout.ts `stockGates`, fieldPlan.ts `tiedOpenSpots`): the
 * same gate as the pit's farm gate, on its own posts across the gap, swung back into the field where stock graze. Shut with E like the rest.
 */
export function buildFieldGates(c: PropsContext): Gate[] {
  return tiedOpenSpots(c.fields.gateways, STOCK_FIELDS, leafRoutes(c.layout.reserved)).map((g) =>
    buildFiveBarGate(c, { id: g.id, gate: { x: g.x, width: g.width, open: true }, z: g.z, dir: g.dir, yaw: g.yaw, gap: g.gap, ground: true, restsOpen: true }));
}

/** The moor gate in Hill Pasture's wall onto Back Lane and the common (layout.moor.gate, #713): the same steel gates as the bypass, hung across the wall and swung out onto the lane. */
function buildMoorGate({ layout, fields, ...c }: PropsContext): Gate {
  const m = layout.moor.gate;
  return buildSteelGate({ ...c, layout, id: 'moor', x: m.x, z: m.z, w: m.width, swing: -1, gap: fields.gates.moor, turn: m.yaw });
}

let oldTimber: THREE.Material | null = null; // one for every post of theirs
const PAIR_GAP = 0.02; // m between the two leaves' closing ends, shut (#1492)

/**
 * Two steel leaves hung from timber posts across the road at (x, z), `w` m between the posts; `swing` -1 opens them west, 1 east. `posts` false hangs
 * them on posts already there, their faces `w` apart (the yard's, #1419); `y` sets the height they hang at, `open` starts them open, `steel` is
 * their steel, `hangs` each leaf's own height (west or north first), `wide` how far open it swings, `out` how far its hinges sit off the line on the side it swings to, and `tie` stands a stake by each leaf's free end
 * with a loop of baler twine round both while it is swung right open.
 */
function buildSteelGate({ scene, heights, fixedBox, gateParams, id, x, z, w, swing, gap, turn = 0, posts = true, y = heights.heightAt(x, z), open = false,
  steel = new THREE.MeshStandardMaterial({ color: 0xa8adaf, metalness: 0.6, roughness: 0.45 }), tie = null, restsOpen = false, reach = null, wide = Math.PI / 2 - 0.05,
  hangs = [y, y], out = 0 }:
  Pick<PropsContext, 'scene' | 'fixedBox' | 'gateParams'> & {
    heights: Pick<PropsContext['heights'], 'heightAt'>, layout?: unknown, id: string, x: number, z: number, w: number, swing: number, gap: GateGap, turn?: number, posts?: boolean, y?: number, open?: boolean,
    steel?: THREE.Material, tie?: { stake: THREE.Material, twine: THREE.Material } | null, restsOpen?: boolean, reach?: { x: number, z: number } | null,
    wide?: number, hangs?: readonly number[], out?: number,
  }): Gate {
  const g = new THREE.Group();
  g.name = `gate:${id}`;
  g.position.set(x, y, z);
  g.rotation.y = Math.PI / 2 + turn; // the gate's length (its local x) along the hedge, or along `turn` (a yaw, 0 north to south) where the wall runs aslant

  if (posts) {
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(fieldGatepost(), (oldTimber ??= laneGateMaterials().timber)); // as big as its collider, 1.8 m out of the ground and 0.3 m in it
      post.name = 'gatepost';
      post.position.x = sx * (w / 2 + 0.15);
      g.add(post);
    }
  }
  // The steel leaves (kits/gates.ts), each hung from its post and running towards the middle.
  const leafW = w / 2 - PAIR_GAP / 2; // the two meet in the middle (#1492)
  const leaves: Array<{ leaf: THREE.Object3D, side: number }> = [];
  for (const side of [-1, 1]) {
    const leaf = gateLeaf('steel', leafW, { steel }, { dir: -side });
    leaf.name = 'gateLeaf';
    leaf.position.set(side * (w / 2), (hangs[side < 0 ? 0 : 1] ?? y) - y, swing * out); // hung from its post
    g.add(leaf);
    leaves.push({ leaf, side });
  }
  // Tied back (#1419): a stake beside each leaf's closing stile as it stands swung open, a hand's width out from it, and a loop of twine round the two.
  const twines: THREE.Object3D[] = [];
  if (tie) {
    g.updateMatrixWorld(true);
    for (const side of [-1, 1]) {
      const u = [-side * Math.cos(wide), swing * Math.sin(wide)]; // along the open leaf, hinge to end
      const n = [side * Math.sin(wide), swing * Math.cos(wide)]; // across it, away from the gateway's middle (into the yard while it is shut)
      const ex = side * (w / 2) + u[0] * (leafW - 0.04);
      const ez = swing * out + u[1] * (leafW - 0.04);
      const lift = (hangs[side < 0 ? 0 : 1] ?? y) - y;
      const at = g.localToWorld(new THREE.Vector3(ex + n[0] * 0.11, 0, ez + n[1] * 0.11));
      const foot = heights.heightAt(at.x, at.z) - y;
      const tieY = lift + 0.95;
      const top = Math.max(foot + 1, tieY + 0.12); // a metre out of the ground, and over the twine
      const stake = new THREE.Mesh(new THREE.BoxGeometry(0.06, top - foot + 0.3, 0.06), tie.stake);
      stake.position.set(ex + n[0] * 0.11, (top + foot - 0.3) / 2, ez + n[1] * 0.11); // 0.3 m driven in
      stake.rotation.y = 0.3 * side;
      g.add(stake);
      const loop = new THREE.Group();
      loop.name = 'twine';
      loop.position.set(ex + n[0] * 0.055, tieY, ez + n[1] * 0.055);
      loop.rotation.y = Math.atan2(-n[1], n[0]); // its long way across the stile and the stake
      // Two turns round the stile and the stake, a few centimetres apart, and the knot on the stake's far side.
      for (const dy of [-0.02, 0.02]) {
        const turn = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.0035, 4, 18), tie.twine);
        turn.rotation.x = Math.PI / 2;
        turn.position.y = dy - Math.abs(dy) * 0.5; // the upper turn sagging a centimetre on to the lower
        turn.scale.set(1, 0.6, 1); // round the two, with a little slack
        loop.add(turn);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), tie.twine);
      knot.position.set(0.1, 0, 0);
      loop.add(knot);
      g.add(loop);
      twines.push(loop);
    }
  }
  // Over the first leaf's top rail (1.18 m up, 3 cm thick), a third of the way out from its hinge (#186).
  const first = leaves[0];
  if (!first) throw new TypeError('A steel gate with no leaves'); // never: it hangs two
  const hang = coatHook(first.leaf, leafW * 0.35, 1.18 + 0.03);
  // The chain round the two closing stiles.
  const links = new Parts();
  chainAlong(links, paletteMaterial('castIron', { wear: 0.5 }), (t) => slackRound(t, 0, 0, swing * out, PAIR_GAP + 0.13, 0.07), 0.42);
  const chain = links.build();
  chain.name = 'chain';
  chain.position.y = Math.min(...hangs) - y + 1.06; // between the top two rails, on both stiles where the two leaves hang at their posts' own heights (the yard's, #1419)
  g.add(chain);
  enableShadows(g);
  scene.add(g);
  const solid = fixedBox(x, y + 0.8, z, 0.2, 0.9, w / 2 + 0.3, turn) ?? null;
  return new Gate({
    id,
    params: gateParams,
    x,
    z,
    open,
    pose: (a: number) => {
      for (const { leaf, side } of leaves) leaf.rotation.y = swing * side * a * wide; // inwards for the big gate, out for the grid's
      chain.visible = a < 0.05;
      for (const t of twines) t.visible = a > 0.98;
    },
    solid,
    gap,
    hang,
    restsOpen,
    reach,
  });
}

/**
 * The yard's three gates (#1419, `layout.farmstead.yard.gates`: Home Ground's rail, the south hedge onto Hay Meadow, the stone track's way north) as
 * working gates: the steel gate's two leaves hung on the yard's own posts (yardKit.ts `buildYardGates`), their hinges on the posts' faces, tied back
 * open into the yard, shut with E across the gap in the hedge or rail they fill.
 */
export function buildYardLeaves({ layout, fields, heights, ...c }: PropsContext): Gate[] {
  const yard = layout.farmstead?.yard;
  if (!yard?.gates.length) return [];
  const steel = paletteMaterial('galvanised');
  const tie = { stake: paletteMaterial('timber', { wear: 0.6 }), twine: paletteMaterial('plastic', { colour: 0x2f6fb0 }) }; // blue baler twine, as on the barn wall's nail
  const ids = ['yardHome', 'yardHay', 'yardTop'];
  const yardSwing = (gate: { along?: string }): { wide: number, out: number } => {
    const { angle, out } = yardTieBack(gate);
    return { wide: angle, out };
  };
  return yard.gates.map((gate, i) => {
    const alongZ = gate.along === 'z';
    const ys = gatePosts([gate]).map((p) => restingHeight((px, pz) => heights.heightAt(px, pz), p.x, p.z, YARD_POST.cap / 2, YARD_POST.cap / 2));
    const face = 2 * (YARD_GATE_HALF - YARD_POST.w / 2); // between the posts' faces
    return buildSteelGate({
      ...yardSwing(gate), ...c, heights, id: ids[i] ?? `yard${i}`, x: gate.x, z: gate.z, w: face, turn: alongZ ? 0 : -Math.PI / 2, swing: alongZ ? 1 : Math.sign(gate.inward),
      gap: gapAt(fields.boundaries, gate.x, gate.z), posts: false, y: Math.max(...ys), hangs: ys, open: true, steel, tie, restsOpen: true,
      reach: alongZ ? { x: 1.4, z: face + 0.6 } : { x: face + 0.6, z: 1.4 },
    });
  });
}

/** The pit's two gates on the new farm, and the field gate by the grid, for the tests that walk at them or measure them (the game builds them in `buildProps`). */
export { buildBypassGate as bypassGate, buildQuarryGate as pitFarmGate, buildPitLaneGate as pitLaneGate };

export const LANE_TARMAC_LIFT = 0.07; // m the lane's tarmac is laid above the ground, so things standing on it are lifted by this

let plainRoad: THREE.Texture | null = null;
/** The one picture of tarmac every road laid as a mesh but the village's shares (#1758). */
const roadTarmac = (): THREE.Texture => (plainRoad ??= plainTarmacTexture(streamFor('roadTarmac')));

/** The village street's own tarmac, which its end at the A-road carries on. */
function streetTarmac(): THREE.Texture {
  const texture = new THREE.CanvasTexture(laneTexture());
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * The public lane (layout.publicLane) outside the farm's east hedge: its road (world/roads.ts) laid over the ground by the one road mesh builder
 * (world/roadMesh.ts), a worn dashed line down its middle. The only solid things are the invisible walls that shut it in: the ground under it is the terrain's.
 */
export function buildPublicLane({ scene, layout, heights }: Pick<BuildContext, 'scene' | 'layout' | 'heights'>): void {
  const lane = layout.publicLane;
  if (!lane) return;
  // No invisible walls (#568, #687): the roads end at the A-road's junctions and the lane's southern line, where you are turned round (world/turnRound.ts).
  const net = roadNetwork(layout);
  const road = net.road('lane');
  const tarmac = roadTarmac();
  // One point a metre, as fine as the terrain's own grid, or its bumps show through.
  const points = net.pointsAlong('lane', { step: 1 });
  // Its edge is patched across the village street's mouth as the A-road's is across its side roads' (#2299).
  const opens = road ? junctionMouths(net, road).map((m) => ({ ...m, reach: A_ROAD_PATCH })) : [];
  const heightAt = (x: number, z: number): number => heights.heightAt(x, z);
  const own = onRoad(tarmac, road?.halfWidth ?? lane.halfWidth);
  const [carriageway] = buildRoadMesh({ scene, road, points, heights, texture: own, joining: joiningGiveWays(net, 'lane'), mouths: opens, wear: wearOf(net, 'lane', heightAt) });
  inStretches(carriageway);
  layTarmacOn(scene.getObjectByName('farLand'), 'lane', own); // you are turned round 15 m short of where the far land carries it on
  // The A-road and the village street's end, on the new farm (#687): the same builder, the A-road with its edge lines
  // broken where a side road opens onto it.
  const a = net.road('aRoad');
  if (a) {
    const mouths = junctionMouths(net, a).map((m) => ({ ...m, reach: A_ROAD_PATCH }));
    // Only the side a road opens on breaks its edge line there: the far one runs on past, as on a real road (#1532).
    const edgeBreaks = junctionBreaks(net, a).map((b) => ({ ...b, across: mouths.find((m) => m.from < b.s && m.to > b.s)?.side }));
    const layBy = layByOf(a, layout.aRoadFittings.layBy);
    // Each end is square to the way the far land carries it on and the far road starts in the same tarmac, or there is a wedge of ground and a step between them.
    const points = net.pointsAlong('aRoad', { step: 1 });
    for (const [i, way] of [[0, -1], [points.length - 1, 1]] as const) {
      const [from, to] = roadOn(points[i].x, points[i].z) ?? [];
      if (!from || !to) continue;
      const l = Math.hypot(to[0] - from[0], to[1] - from[1]) * way;
      points[i] = { ...points[i], tx: (to[0] - from[0]) / l, tz: (to[1] - from[1]) / l };
    }
    const surface = onRoad(tarmac, a.halfWidth);
    for (const id of ['aRoadNorth', 'aRoadSouth']) layTarmacOn(scene.getObjectByName('farLand'), id, surface);
    const [main] = buildRoadMesh({
      scene, road: { ...a, edgeBreaks, layBys: layBy ? [layBy] : [] }, points, heights, texture: surface, mouths, wear: wearOf(net, 'aRoad', heightAt, layBy),
    });
    inStretches(main);
  }
  const stub = net.road('streetEnd');
  if (stub) {
    // It starts square to the street's last point, not to its own line, which turns a fifth of a degree there and left a sliver of ground between them (#1531).
    const [first, ...rest] = net.pointsAlong('streetEnd', { step: 1 });
    const last = net.road('street')?.samples.at(-1);
    buildRoadMesh({ scene, road: stub, points: [last ? { ...first, tx: last.tx, tz: last.tz } : first, ...rest], heights, texture: streetTarmac() });
  }
}

/** Back Lane (#686): the single-track loop, its tarmac patched, cracked and eaten at its edges (roadWear.ts), and the grass down its middle. */
export function buildBackLane({ scene, layout, heights }: Pick<BuildContext, 'scene' | 'layout' | 'heights'>): void {
  const net = roadNetwork(layout);
  const road = net.road('backLane');
  if (!road) return;
  const grass = new THREE.CanvasTexture(grassStripTexture());
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.colorSpace = THREE.SRGBColorSpace;
  const bare = laneSlows(road).map(({ s, facing }) => ({ from: Math.min(s, s + 3 * facing) - 1, to: Math.max(s, s + 3 * facing) + 1 })); // scraped off where SLOW is painted
  const grids = moorGrids(road, layout); // the tarmac stops just under the outer edges of the sills of the Moor's cattle grids, which stand over their pits (#1760)
  for (const g of grids) bare.push({ from: g.s - MOOR_GRID_LENGTH / 2 - GRID_SILL, to: g.s + MOOR_GRID_LENGTH / 2 + GRID_SILL });
  const [carriageway] = buildRoadMesh({ scene, road: { ...road, strip: { ...road.strip, texture: grass, bare }, gap: fordBed(road) }, points: net.pointsAlong('backLane', { step: 1 }), heights, texture: onRoad(roadTarmac(), road.halfWidth), wear: wearOf(net, 'backLane', (x, z) => heights.heightAt(x, z)) });
  const [along, across] = [MOOR_GRID_LENGTH / 2 + GRID_SILL - 0.01, gridWidth(road) / 2];
  const pits = grids.map((g) => ({ x: g.x, z: g.z, yaw: Math.atan2(-g.tz, g.tx), minX: -along, maxX: along, minZ: -across, maxZ: across }));
  cutHoles(carriageway.geometry, [...laneDrains(road).map((d) => ({ x: d.x, z: d.z, yaw: d.yaw, ...drainHole(-d.side) })), ...pits]);
  inStretches(carriageway);
}

/** Worn grey tarmac: speckle, a darker band down each wheel track and a pale, crumbling edge (world/roadMesh.ts). */
export function laneTexture(): HTMLCanvasElement {
  return tarmacTexture(null, 'lane').image;
}

/** Whether (x, z) is on the concrete yard `slab` (a rectangle), if the farm has one. */
const onSlab = (slab: { minX: number, maxX: number, minZ: number, maxZ: number } | null | undefined, x: number, z: number): boolean => !!slab && x > slab.minX && x < slab.maxX && z > slab.minZ && z < slab.maxZ;

function buildPaddock({ scene, models, layout, heights, fixedBox }: Pick<BuildContext, 'scene' | 'models' | 'layout' | 'heights' | 'fixedBox'>): void {
  if (!layout.paddock) return; // the new farm has none: its fences are Home Ground's rails
  const { x: px, z: pz, half } = layout.paddock;
  const fenceModel = model(models, 'fence').scene;
  const fenceLen = modelBounds(fenceModel).getSize(new THREE.Vector3()).x;
  const segLen = half;
  const sx = segLen / fenceLen;
  const runs: Array<{ x: number, z: number, yaw: number }> = [];
  // Two segments per side, leaving the side facing the yard half open.
  for (const i of [-0.5, 0.5]) {
    runs.push({ x: px + i * segLen, z: pz - half, yaw: 0 });
    runs.push({ x: px + i * segLen, z: pz + half, yaw: 0 });
    runs.push({ x: px - half, z: pz + i * segLen, yaw: Math.PI / 2 });
  }
  runs.push({ x: px + half, z: pz - 0.5 * segLen, yaw: Math.PI / 2 });
  for (const r of runs) {
    const f = fenceModel.clone();
    const y = heights.heightAt(r.x, r.z) - 0.05;
    f.position.set(r.x, y, r.z);
    f.rotation.y = r.yaw;
    f.scale.set(sx, 1, 1);
    enableShadows(f);
    scene.add(f);
    fixedBox(r.x, y + 0.55, r.z, segLen / 2, 0.55, 0.1, r.yaw);
  }
}

// Round bales ---------------------------------------------------------------

function strawCanvas(random: () => number, ends: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = context2d(c, 'A straw bale');
  ctx.fillStyle = '#c9a94f';
  ctx.fillRect(0, 0, 256, 256);
  if (!ends) {
    // Baler twine: loops round the middle of the bale in a few turns, a darker line with a lighter edge.
    for (const y of [64, 78, 178, 192]) {
      ctx.fillStyle = 'rgba(70,45,15,0.55)';
      ctx.fillRect(0, y, 256, 3);
      ctx.fillStyle = 'rgba(250,225,150,0.35)';
      ctx.fillRect(0, y + 3, 256, 1);
    }
  }
  if (ends) {
    for (let r = 4; r < 128; r += 3 + random() * 3) {
      ctx.strokeStyle = random() < 0.5 ? 'rgba(120,90,30,0.45)' : 'rgba(240,215,130,0.4)';
      ctx.lineWidth = 1 + random() * 1.5;
      ctx.beginPath();
      ctx.arc(128, 128, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 1400; i++) {
    const x = random() * 256;
    const y = random() * 256;
    const len = 6 + random() * 18;
    const a = ends ? random() * Math.PI : (random() - 0.5) * 0.3;
    ctx.strokeStyle = random() < 0.5 ? 'rgba(130,95,35,0.35)' : 'rgba(245,220,140,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Silage wrap: bands of film overlapping round the bale, a little lighter where one layer lies over the next. */
function wrapCanvas(random: () => number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = context2d(c, 'A silage bale');
  ctx.fillStyle = '#16181a';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = `rgba(255,255,255,${0.04 + random() * 0.05})`;
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, y + 4, 256, 2);
  }
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    const x = random() * 256;
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (random() - 0.5) * 30, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A round bale body: a cylinder with a rounded rim and a slight belly, so it stops looking like a tin. Axis along y, three material groups. */
export function roundBaleGeometry(R: number, W: number): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(R, R, W, 32, 14);
  const pos = geo.getAttribute('position');
  const half = W / 2;
  const rim = 0.2; // how much of each end is rounded off
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ay = Math.abs(y);
    let k = 1 + 0.025 * (1 - (y / half) ** 2); // belly
    if (ay > half - rim) {
      const t = (ay - (half - rim)) / rim;
      k *= 1 - 0.12 * t * t; // the end ring is 12% narrower, eased in over the rim
    }
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** The straw bales' spots in the barn, as [x, z, yaw], where the layout has them (the barn's plan is untyped by key, so they are checked here). */
function barnBaleSpots(layout: object): number[][] {
  const spots = 'barnBaleSpots' in layout ? layout.barnBaleSpots : null;
  if (spots === null || spots === undefined) return [];
  if (!Array.isArray(spots) || !spots.every((s) => Array.isArray(s) && s.every((n) => typeof n === 'number'))) throw new TypeError('the barn\'s bale spots are not spots');
  return spots;
}

function buildBales({ scene, layout, heights, track, physics, RAPIER, random }: BuildContext): {
  geo: THREE.CylinderGeometry, straw: THREE.MeshStandardMaterial[], silage: Array<PropBale & { id: string }>,
} {
  const R = 0.75;
  const W = 1.2;
  const geo = roundBaleGeometry(R, W);
  const strawSide = new THREE.MeshStandardMaterial({ map: strawCanvas(random, false), roughness: 1 });
  const strawEnd = new THREE.MeshStandardMaterial({ map: strawCanvas(random, true), roughness: 1 });
  const straw = [strawSide, strawEnd, strawEnd];
  const wrapSide = new THREE.MeshStandardMaterial({ color: 0xffffff, map: wrapCanvas(random), roughness: 0.32, metalness: 0.0 });
  const wrapEnd = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.4 });
  const wrap = [wrapSide, wrapEnd, wrapEnd];

  const place = (x: number, z: number, { wrapped = false, upright = false, stackLevel = 0, yaw = 0 }): PropBale => {
    const mesh = new THREE.Mesh(geo, wrapped ? wrap : straw);
    const ground = heights.heightAt(x, z);
    const y = upright ? ground + W / 2 + stackLevel * W - 0.03 : ground + R - 0.06;
    mesh.position.set(x, y, z);
    const q = new THREE.Quaternion();
    if (!upright) q.setFromEuler(new THREE.Euler(0, yaw, Math.PI / 2, 'YXZ'));
    else q.setFromAxisAngle(UP, yaw);
    mesh.quaternion.copy(q);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    const collider = physics.createCollider(
      RAPIER.ColliderDesc.cylinder(W / 2, R).setTranslation(x, y, z).setRotation(q).setFriction(0.8),
    );
    return { mesh, collider, x, y, z, yaw };
  };

  // The wrapped silage stands on its end, so the tractor's spike can lift it (items/baleSpike.ts): the game moves these meshes and their colliders.
  const silage: Array<PropBale & { id: string }> = [];
  const placeSilage = (x: number, z: number, opts?: { stackLevel?: number }): number => silage.push({ id: `silage${silage.length}`, ...place(x, z, { wrapped: true, upright: true, ...opts }) });

  // Wrapped silage stacked two high beside the barn (layout.silage).
  const barn = (): { x: number, z: number } => {
    if (!isBarnLayout(layout) || !layout.barn) throw new TypeError('no silage spot and no barn'); // reading the barn's place threw
    return layout.barn;
  };
  const sx = layout.silage?.x ?? barn().x - 3;
  const sz = layout.silage?.z ?? barn().z + 9;
  for (let i = 0; i < 4; i++) placeSilage(sx + i * 1.55, sz);
  for (let i = 0; i < 3; i++) placeSilage(sx + 0.78 + i * 1.55, sz, { stackLevel: 1 });
  for (let i = 0; i < 3; i++) placeSilage(sx + i * 1.55 + 0.3, sz + 1.6);

  // Straw bales in the barn, to sit on out of the rain.
  for (const [x = NaN, z = NaN, yaw] of barnBaleSpots(layout)) place(x, z, { yaw });

  // Straw bales out in the field, away from the track.
  for (const [x = NaN, z = NaN, yaw] of layout.strawBaleSpots) {
    if (track.distanceTo(x, z, 10) < layout.trackHalfWidth + 3) continue;
    place(x, z, { yaw });
  }
  return { geo, straw, silage }; // for the Dutch barn's stack (outbuildingProps.ts), and the silage the spike moves (game.ts)
}

// Trees ---------------------------------------------------------------------

/** The farm's hedgerow oaks, each with a trunk you can't ride through (exported for tests/farmOaks.test.js, which holds them to where they stood). */
export function buildTrees({ layout, heights, fields, physics, RAPIER, random, anchors, scatter }: BuildContext): void {
  const mats: [THREE.Matrix4[], THREE.Matrix4[]] = [[], []];
  const ctx = placementContext(layout, { fields, heights }); // the placement rules each oak is asked against (#1217)
  for (const { x, z, ox, oz, v, s, yaw } of hedgeOakSpots(layout, fields, random, ctx)) { // along the farm's hedges (treeSpots.ts)
    mats[v]?.push(matrixAt(ox, heights.heightAt(x, z) - 0.15, oz, yaw, s)); // the model stood at its origin, so its trunk is at (x, z)
    physics.createCollider(
      RAPIER.ColliderDesc.cylinder(2.5 * s, OAK_TRUNK * s).setTranslation(x, heights.heightAt(x, z) + 2.5 * s, z),
    );
    anchors.push({ x, y: heights.heightAt(x, z), z, r: OAK_TRUNK * s });
  }
  scatter.oaks(mats);
}

/** Cheap low-poly tree clumps along the distant hedgerows for depth on the horizon. */
function buildDistantTrees({ scene, layout, heights, fields, random }: Pick<BuildContext, 'scene' | 'layout' | 'heights' | 'fields' | 'random'>): void {
  const trunks: THREE.Matrix4[] = [];
  const crowns: THREE.Matrix4[] = [];
  for (const { x, z, s, crown } of distantTreeSpots(layout, fields, roadNetwork(layout), random)) { // where they stand (treeSpots.ts)
    const y = heights.heightAt(x, z);
    trunks.push(matrixAt(x, y, z, 0, s));
    const [yaw = NaN, sx = NaN, sy, sz] = crown;
    crowns.push(matrixAt(x, y + 5 * s, z, yaw, sx, sy, sz));
  }
  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.25, 0.4, 5, 5).translate(0, 2.5, 0),
    new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 1 }),
    trunks.length,
  );
  const crownMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
    crowns.length,
  );
  const col = new THREE.Color();
  trunks.forEach((m, i) => trunkMesh.setMatrixAt(i, m));
  crowns.forEach((m, i) => {
    crownMesh.setMatrixAt(i, m);
    col.setHSL(0.24 + random() * 0.06, 0.35 + random() * 0.15, 0.2 + random() * 0.08);
    crownMesh.setColorAt(i, col);
  });
  scene.add(trunkMesh, crownMesh);
}

/** Whether (x, z) is in the hay meadow or the ragged margin of it (world/hayMask.js), where no other ground cover grows. */
export function inHayMeadow(layout: object, x: number, z: number): boolean {
  const m = 'hayMeadow' in layout ? layout.hayMeadow : null;
  if (!m || !isJobPlace(m)) return false; // no meadow, or one that is not a place, has nothing in it
  return inPlace(m, x, z, 4);
}

/** Instanced grass tufts across the field, kept off the track, the yard and the hay meadow. */
function buildGrass({ scene, layout, heights, random, drawDistance, fields }: BuildContext): void {
  const blades = 7;
  const pos: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + random();
    const r = random() * 0.08;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const lean = 0.05 + random() * 0.08;
    const w = 0.012;
    const h = 0.1 + random() * 0.12;
    const px = -Math.sin(a) * w;
    const pz = Math.cos(a) * w;
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + Math.cos(a) * lean, h, bz + Math.sin(a) * lean);
    colors.push(0.26, 0.36, 0.15, 0.26, 0.36, 0.15, 0.46, 0.56, 0.26);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  // Point normals up so the blades light like the ground under them.
  const normals = geo.getAttribute('normal');
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);

  const count = 90000;
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const matrices: THREE.Matrix4[] = [];
  const tints: THREE.Color[] = [];
  // Out to 78.5 m round the middle of the yard's concrete, where the farmstead's grass is (the slab itself is skipped below).
  const { yard } = layout;
  const slab = layout.farmstead.slab;
  const midX = (slab.minX + slab.maxX) / 2;
  const midZ = (slab.minZ + slab.maxZ) / 2;
  const F = TUFT_REACH;
  let tries = 0;
  while (matrices.length < count && tries++ < count * 3) {
    const x = midX + (random() * 2 - 1) * F;
    const z = midZ + (random() * 2 - 1) * F;
    if (heights.mudAt(x, z) > 0.02) continue;
    if (Math.hypot(x - yard.x, z - yard.z) < yard.radius * 0.75) continue;
    if (onSlab(layout.farmstead?.slab, x, z)) continue; // the new farm's yard is concrete: nothing grows through it
    if (isBarnLayout(layout) && underRoof(layout, x, z)) continue; // none growing up through the barn floor, in either span
    if (inHayMeadow(layout, x, z)) continue; // the meadow has its own long grass, and cut hay has none standing in it
    if (fields?.stoneAt?.(x, z) > 0.2 || fields?.grassTrackAt?.(x, z) > 0.5) continue; // none on the farm's stone tracks, nor in the wheel lines of the grass one (#689)
    const s = 0.6 + random() * 0.8;
    matrices.push(matrixAt(x, heights.heightAt(x, z) - 0.02, z, random() * 6.28, s, s * (0.7 + random() * 0.6), s));
    tints.push(new THREE.Color().setHSL(0.2 + random() * 0.05, 0.3 + random() * 0.15, 0.55 + random() * 0.2));
  }
  scene.add(drawDistance.add(tiledInstances(geo, material, matrices, { colors: tints, name: 'grass' }), 'coverDistance'));
}

/**
 * Cut straw stalks standing in the stubble fields, in the drill rows (half a metre apart, the way each field was drilled), inside each field's
 * own outline, off the tarmac and clear of the hedges: each field's own crop (layout.stubbleFields), the barley shorter, greyer and thicker
 * than the wheat. `layout.stubbleClumps` clumps are shared out by the fields' areas: today's two fields (1.8 ha) get 60,000 and the new farm's
 * six (25.5 ha) 150,000, a sixth as thick, which is what the load and the memory stand (#813).
 */
function buildStubble({ scene, layout, fields, heights, random, drawDistance }: BuildContext): void {
  const areas = fields.stubbleFields ?? ['north', 'south'].filter((k) => fields.areas[k]);
  if (!areas.length) return;
  const fieldsList = areas.map((k) => ({ polygon: fields.polygons[k], f: fields.stubbleField(k) ?? {} }));
  const shares = stubbleShares(fieldsList.map(({ polygon, f }) => ({ polygon, density: f.density })), layout.stubbleClumps ?? 60000);
  for (let n = 0; n < fieldsList.length; n++) {
    const field = fieldsList[n];
    if (!field) continue; // never: n is in the list
    const { polygon, f } = field;
    const [lowH = NaN, highH = NaN] = f.stalkHeight ?? [0.08, 0.16];
    const [tip = [], base = []] = f.stalk ?? [[0.8, 0.66, 0.38], [0.5, 0.4, 0.22]];
    const stalks = 6;
    const pos: number[] = [];
    const colors: number[] = [];
    for (let i = 0; i < stalks; i++) {
      // Along the row, a hand's width of stalks, cut square and leaning a little.
      const bx = (random() - 0.5) * 0.14;
      const bz = (random() - 0.5) * 0.03;
      const w = 0.006;
      const h = lowH + random() * (highH - lowH);
      const lx = (random() - 0.5) * 0.04;
      const lz = (random() - 0.5) * 0.04;
      const a = [bx - w, 0, bz];
      const b = [bx + w, 0, bz];
      const c = [bx + lx + w, h, bz + lz];
      const d = [bx + lx - w, h, bz + lz];
      // Each face twice, once each way round, drawn front side only: lit the same from either side (a double-sided material would flip the
      // up-pointing normal on the back and draw it dark).
      for (const tri of [[a, b, c], [a, c, d], [a, c, b], [a, d, c]]) {
        for (const v of tri) {
          pos.push(...v);
          colors.push(...(v[1] > 0 ? tip : base));
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const normals = geo.getAttribute('normal');
    for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);

    const matrices: THREE.Matrix4[] = [];
    const tints: THREE.Color[] = [];
    const alongX = f.rows !== 'z';
    const margins = cropMargins(layout.fieldLandmarks ?? []); // round the pond and the rest (#1686): a clump there is dealt and not stood, so all the others are where they were
    scatterStubble({
      polygon,
      alongX,
      count: shares[n],
      random,
      accept: (x, z) => fields.stubbleAt(x, z) >= 0.99 && fields.hedgeDistance(x, z) >= 1.5,
      make(x, z) {
        const sc = 0.8 + random() * 0.5;
        const yaw = (alongX ? 0 : Math.PI / 2) + (random() - 0.5) * 0.3;
        const clump = matrixAt(x, heights.heightAt(x, z) - 0.01, z, yaw, sc, sc * (0.7 + random() * 0.6), sc);
        const tint = new THREE.Color().setHSL(0.11 + random() * 0.03, (f.crop === 'barley' ? 0.25 : 0.45) + random() * 0.15, 0.5 + random() * 0.12);
        if (margins.some((m) => m.at(x, z) > 0)) return;
        matrices.push(clump);
        tints.push(tint);
      },
    });
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    scene.add(drawDistance.add(tiledInstances(geo, material, matrices, { colors: tints, name: `stubble-${areas[n]}` }), 'coverDistance'));
  }
}

/** A bog's surface: wet, shiny, nearly black mud with a ragged edge, sitting in its dip. */
function buildBogs({ scene, heights }: Pick<BuildContext, 'scene' | 'heights'>): void {
  const mat = new THREE.MeshStandardMaterial({ color: 0x2e2416, roughness: 0.22, metalness: 0.05, transparent: true, opacity: 0.85, depthWrite: false });
  for (const b of heights.bogs ?? []) {
    const n = 36;
    const shape = new THREE.Shape();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = b.radius * (0.62 + 0.1 * Math.sin(a * 3 + b.x) + 0.06 * Math.sin(a * 7 + b.z));
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const geo = new THREE.ShapeGeometry(shape, 1).rotateX(-Math.PI / 2);
    // Drape it over the ground so it follows the dip.
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setY(i, heights.heightAt(b.x + pos.getX(i), b.z + pos.getZ(i)) + 0.03);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, 0, b.z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

/** A puddle's disc of water, with a material of its own (the ice on it, puddleIceView.ts). */
type PuddleMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

function buildPuddles({ scene, layout, heights }: Pick<BuildContext, 'scene' | 'layout' | 'heights'>): PuddleMesh[] {
  const meshes: PuddleMesh[] = [];
  for (const p of heights.puddles) {
    // Each has its own material: the ice on one is cracked or gone while the next is sound.
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a4236, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.88 });
    const bottom = heights.heightAt(p.x, p.z);
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(layout.puddleRadius * 0.8, 28).rotateX(-Math.PI / 2), mat);
    mesh.position.set(p.x, bottom + layout.puddleDepth * 0.6, p.z);
    mesh.scale.set(1, 1, 0.75);
    mesh.rotation.y = Math.atan2(p.tx, p.tz);
    mesh.receiveShadow = true;
    scene.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}
