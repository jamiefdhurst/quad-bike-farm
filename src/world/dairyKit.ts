// A small British dairy farm's yard, built from boxes and tubes (#569): the milking parlour with its row of high windows, extractor fan, roller shutter and
// pressure washer; the collecting yard in front of it with its galvanised rails, backing gate, scraped concrete, muck channel and hosepipe; the bulk milk
// tank's room with the stainless tank seen through its door and the pipe stub for the tanker's hose; and the slurry store with its hooped ladder, its danger sign and its loading pipe.
// Every builder takes the piece's shape (neighbourFarm.js), the ground height `y0` of her levelled yard and the shared materials (`dairyMaterials`), and
// returns a group of meshes placed in game metres, for the yard to merge by material with the house and the barn (neighbourFarmProps.ts `mergeStatic`);
// `fixedBox(x, y, z, hx, hy, hz, yaw)` makes each collider.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { corrugatedTexture, worldBox } from './outbuildingProps.ts';
import { blockTexture } from './kits/walls.ts';
import { doorTexture, barrelTexture } from './neighbourTextures.ts';
import { timberTexture } from './kits/timber.ts';
import { stainlessTexture, slurryCrustTexture, rollerShutterTexture, lettered, dirtyGlassTexture, fanDripTexture } from './dairyTextures.ts';
import { paletteMaterial } from './kits/palette.ts';
import { skipDraws, streamFor } from './propStreams.ts';
import { galvanisedTexture, paintedSteelTexture } from './kits/metal.ts';
import { castConcreteTexture, concreteTexture, CAST_BANDS, PANEL_CELLS } from './kits/concrete.ts';
import { weedMaterial, weedModel } from './kits/nature.ts';
import { hoseGeometry } from './kits/cables.ts';
import { boltCircle, boltsMesh } from './kits/fixings.ts';
import { dangerSignTexture } from './kits/safetySigns.ts';
import { slurrySpillTexture } from './kits/ground.ts';
import { sampleRandom, sampleMaterial, materialBall, sideBySide, type Kit } from './kits/catalogue.ts';
import type { FixedBox } from './buildContext.ts';

/** The materials every piece of the dairy shares: the yard's own slab, and the kit's. */
export type DairyMaterials = { concrete: THREE.Material } & Record<'block' | 'cement' | 'galv' | 'stainless' | 'scraped' | 'white' | 'green' | 'door' | 'glass' | 'dark' | 'rubber' | 'hose' | 'drum' | 'washer' | 'muck' | 'timber' | 'shutter' | 'slurryWall' | 'slurryCrust' | 'danger' | 'collect' | 'label' | 'roof' | 'pane' | 'stain' | 'lamp' | 'body' | 'doorSteel' | 'iron' | 'cast' | 'valve' | 'spill' | 'fibre' | 'soffit' | 'floorIn' | 'galvIn' | 'blockIn' | 'fibreIn' | 'pitMouth' | 'pitIn' | 'coursed', THREE.MeshStandardMaterial>;
/** A building of the dairy: its middle, half sizes, wall height and ridge. */
export interface DairyBuilding { x: number; z: number; halfX: number; halfZ: number; wallHeight: number; ridge: number }
/** What the builders need besides: a collider maker, when there is a physics world. */
type DairyDeps = { fixedBox?: FixedBox };

/** A builder's scratchpad (`piece`): a group and shorthands that place things by height above the yard's ground. */
export interface Piece {
  group: THREE.Group;
  y0: number;
  add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry?: number, rx?: number, rz?: number): THREE.Mesh;
  box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, tile?: number, ry?: number): THREE.Mesh;
  sheet(w: number, d: number, mat: THREE.Material, x: number, y: number, z: number, tileU?: number, tileV?: number): THREE.Mesh;
  tube(r: number, len: number, mat: THREE.Material, x: number, y: number, z: number, axis?: string, r2?: number, seg?: number): THREE.Mesh;
  between(a: number[], b: number[], r: number, mat: THREE.Material, seg?: number): THREE.Mesh;
}

/** The slurry store's panels (#1489), from a stream of their own: the 768 numbers the one repeated panel took are still taken, so what is dealt after it is what it was. */
function storePanels(random: () => number): THREE.Texture {
  skipDraws(random, 768);
  return concreteTexture(streamFor('slurry panels'), 'panel');
}

/** The crust in it, the same way: the old one took 2,260. */
function storeCrust(random: () => number): THREE.Texture {
  skipDraws(random, 2260);
  return slurryCrustTexture(streamFor('slurry crust'));
}

/** How much of the daylight's fill gets to a face under a roof (#1482), of what a wall out in the open takes: under the parlour's eaves, and inside it. */
export const UNDER_COVER = { eaves: 0.9, inside: 0.85 };

// Under a roof the fill comes in from the side, past the eaves and through the doorways, and off pale concrete: not from the whole sky for a floor and from
// the grass for a ceiling, which is all three's hemisphere and sky map know, and which lit a room like the yard and turned every underside olive. So the
// fill is what a face looking level would take, its colour left out, cut to `uUnderCover`, a little less on what looks down. The lamps
// and the headlights are left as they are. The sun
// comes in only on a floor, through the doorways and only as far off as its shadows are drawn (`uCoverSun`): past them nothing would keep it out, and near
// the roof its shadows start a hand's breadth under what casts them, which left the purlins and the tops of the walls in broad daylight.
const SUN_UNDER_COVER = `getDirectionalLightInfo( directionalLight, directLight );
    #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
    {
      vec3 coverAt = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
      directLight.color *= any( lessThan( coverAt, vec3( 0.0 ) ) ) || any( greaterThan( coverAt, vec3( 1.0 ) ) ) ? 0.0 : uCoverSun;
    }
    #else
      directLight.color = vec3( 0.0 );
    #endif`;
const UNDER_COVER_GLSL = `#include <lights_fragment_maps>
  {
    vec3 coverGrey = vec3( 0.2126, 0.7152, 0.0722 );
    float coverShare = uUnderCover * ( 0.85 + 0.15 * transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ).y );
    irradiance = getAmbientLightIrradiance( ambientLightColor );
    #if ( NUM_HEMI_LIGHTS > 0 )
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
        irradiance += 0.5 * ( hemisphereLights[ i ].skyColor + hemisphereLights[ i ].groundColor );
      }
      #pragma unroll_loop_end
    #endif
    irradiance = vec3( dot( irradiance, coverGrey ) ) * coverShare;
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
      iblIrradiance = vec3( dot( getIBLIrradiance( normalize( ( viewMatrix * vec4( 0.0, 0.0, - 1.0, 0.0 ) ).xyz ) ), coverGrey ) ) * coverShare; // the north sky, clear of the sun
    #endif
    radiance = vec3( dot( radiance, coverGrey ) ) * coverShare;
  }`;

/** Lights a material as under a roof: `share` of the fill an open wall takes, and grey (above). With `sun` the sun shines on it too. Only uniforms differ, so every one shares a program. */
function underCover(m: THREE.MeshStandardMaterial, share: number, sun = 0): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uUnderCover = { value: share };
    shader.uniforms.uCoverSun = { value: sun };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uUnderCover;\nuniform float uCoverSun;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', SUN_UNDER_COVER))
      .replace('#include <lights_fragment_maps>', UNDER_COVER_GLSL);
  };
  m.customProgramCacheKey = () => 'underCover';
  return m;
}

/** The pit (#1482): how long, how far from its middle to each wall, how deep, and its steps down at the west end. */
export const PIT = { length: 22, half: 1, depth: 0.95, steps: 4, going: 0.28 };

// The ground can't be dug, so the pit is one flat face over its mouth that draws what the eye would see down through it: from where the line of sight
// crosses the mouth it goes on to the first of the floor, the walls and the steps, and takes that place's texture, darker the deeper it is. The mouth's
// uv is metres along from the west end and across from the middle, so the parlour has to stand square to the world, as it does.
const PIT_GLSL = `{
    vec3 way = transformNormalByInverseViewMatrix( - normalize( vViewPosition ), viewMatrix );
    way.y = min( way.y, - 1e-4 );
    if ( abs( way.z ) < 1e-4 ) way.z = 1e-4; // straight along it, no wall is met
    vec2 at = vMapUv;
    vec2 gx = dFdx( vMapUv );
    vec2 gy = dFdy( vMapUv );
    const float RISE = PIT_DEPTH / float( PIT_STEPS + 1 );
    float t = - PIT_DEPTH / way.y;
    float face = 1.0; // the floor and the treads
    float sideT = ( ( way.z > 0.0 ? PIT_HALF : - PIT_HALF ) - at.y ) / way.z;
    if ( sideT < t ) { t = sideT; face = 2.0; }
    float endT = way.x > 1e-5 ? ( PIT_LENGTH - at.x ) / way.x : way.x < - 1e-5 ? - at.x / way.x : 1e5;
    if ( endT < t ) { t = endT; face = 3.0; }
    for ( int k = 0; k < PIT_STEPS; k ++ ) {
      float down = RISE * float( k + 1 );
      float tread = - down / way.y;
      float x = at.x + way.x * tread;
      if ( tread < t && x >= PIT_GOING * float( k ) && x <= PIT_GOING * float( k + 1 ) ) { t = tread; face = 1.0; }
      float riser = way.x < - 1e-5 ? ( PIT_GOING * float( k + 1 ) - at.x ) / way.x : - 1.0;
      float y = - way.y * riser;
      if ( riser > 0.0 && riser < t && y >= down && y <= down + RISE ) { t = riser; face = 3.0; }
    }
    vec3 hit = vec3( at.x + way.x * t, - way.y * t, at.y + way.z * t ); // metres along, down and across
    if ( face > 2.5 ) gx = gy = vec2( min( length( gx ), length( gy ) ) ); // what faces you square on isn't drawn out as the mouth is
    vec2 tile = vec2( 1.8, 1.35 );
    vec3 seen = face < 1.5 ? textureGrad( map, hit.xz / 3.1, gx / 3.1, gy / 3.1 ).rgb
      : textureGrad( uPitBlocks, vec2( face < 2.5 ? hit.x : hit.z, - hit.y ) / tile, gx / tile, gy / tile ).rgb * 0.8;
    float nose = face < 1.5 && hit.y < PIT_DEPTH - 0.01 ? smoothstep( 0.0, 0.05, PIT_GOING - mod( hit.x, PIT_GOING ) ) : 1.0; // a tread's edge, worn pale
    diffuseColor.rgb *= seen * mix( 1.25, 1.0, nose ) * mix( 1.0, 0.4, hit.y / PIT_DEPTH );
  }`;

/** The pit's mouth, under the roof's light like the rest: `blocks` is what its walls are built of. */
function pitMouth(m: THREE.MeshStandardMaterial, blocks: THREE.Texture): THREE.MeshStandardMaterial {
  underCover(m, UNDER_COVER.inside);
  const cover = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    cover(shader, renderer);
    shader.uniforms.uPitBlocks = { value: blocks };
    const defines = `#define PIT_LENGTH ${PIT.length.toFixed(2)}\n#define PIT_HALF ${PIT.half.toFixed(2)}\n#define PIT_DEPTH ${PIT.depth.toFixed(2)}\n#define PIT_STEPS ${PIT.steps}\n#define PIT_GOING ${PIT.going.toFixed(2)}`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${defines}\nuniform sampler2D uPitBlocks;`)
      .replace('#include <map_fragment>', PIT_GLSL);
  };
  m.customProgramCacheKey = () => 'pitMouth';
  return m;
}

/** The materials every piece shares, so the yard merges them to one mesh each. `concrete` is the yard's own slab, for the slab under the tank room. */
export function dairyMaterials(random: () => number, concrete: THREE.Material): DairyMaterials {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  const cementTop = std({ map: corrugatedTexture(random, '#a6aaa4', 0.08), roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide });
  const block = std({ map: blockTexture(random, 'stained'), roughness: 0.9 });
  const galv = std({ map: galvanisedTexture(random, 'spangle'), metalness: 0.55, roughness: 0.45 });
  const stainless = std({ map: stainlessTexture(random), metalness: 0.85, roughness: 0.28 });
  const scraped = std({ map: concreteTexture(random, 'scraped'), roughness: 0.95 }); // drawn in the order they always were
  const fibre = corrugatedTexture(streamFor('parlour fibre-cement'), '#b7b4a9', 0);
  const coursed = blockTexture(streamFor('parlour blocks'), 'coursed');
  const trodden = concreteTexture(streamFor('parlour floor'), 'floor');
  return {
    concrete,
    block,
    cement: cementTop,
    galv,
    stainless,
    scraped,
    white: std({ map: timberTexture(random, 'painted', '#e6e4da'), roughness: 0.6 }),
    green: std({ map: timberTexture(random, 'painted', '#2f5a3e'), roughness: 0.55 }),
    door: std({ map: doorTexture(random, '#365c44'), roughness: 0.5 }),
    glass: std({ color: 0x1b2429, roughness: 0.15, metalness: 0.3 }),
    dark: std({ color: 0x151412, roughness: 0.95 }),
    rubber: std({ color: 0x202020, roughness: 0.9 }),
    hose: std({ color: 0x2c7a3c, roughness: 0.6 }),
    drum: std({ map: barrelTexture(), color: 0x2a5aa0, roughness: 0.5 }),
    washer: std({ color: 0xc8312c, roughness: 0.5 }),
    muck: std({ color: 0x2b2216, roughness: 0.35 }),
    timber: std({ map: timberTexture(random, 'bare', [128, 120, 108]), roughness: 0.95 }),
    shutter: std({ map: rollerShutterTexture(random), metalness: 0.4, roughness: 0.5 }),
    slurryWall: std({ map: storePanels(random), roughness: 0.95, side: THREE.DoubleSide }),
    slurryCrust: std({ map: storeCrust(random), roughness: 0.8, vertexColors: true }),
    danger: std({ map: dangerSignTexture(streamFor('slurry sign'), 'triangle', 'DANGER: SLURRY', ['Risk of drowning', 'and toxic gas', 'KEEP OUT']), roughness: 0.55 }),
    collect: std({ map: lettered(['MILK', 'COLLECTION', 'POINT'], { ground: '#e9e6dc', sizes: [36, 30, 30], w: 256, h: 160 }), roughness: 0.6 }),
    label: std({ map: lettered(['TEAT', 'DIP'], { ground: '#f4f2ea', ink: '#1d4f8c', sizes: [30, 30], w: 128, h: 96 }), roughness: 0.6 }),
    // The parlour's (#1482), their textures from streams of their own so the draws above are what they were.
    coursed: std({ map: coursed, roughness: 0.9 }), // the parlour's blocks
    fibre: std({ map: fibre, roughness: 0.9 }), // the parlour's walls above the block: pale fibre-cement, which doesn't rust
    roof: std({ map: fibre, roughness: 0.9, shadowSide: THREE.DoubleSide }), // its sheets, casting from their top as well: from the underside alone the shadow began below the eaves and left a bright strip on the wall
    soffit: underCover(std({ map: fibre, roughness: 0.9 }), UNDER_COVER.eaves), // what looks down out of doors: under the eaves, the gutters and the lintels
    pane: std({ map: dirtyGlassTexture(streamFor('parlour glass')), roughness: 0.3, metalness: 0.2 }),
    stain: std({ map: fanDripTexture(streamFor('parlour drip')), color: 0x4a4640, transparent: true, depthWrite: false, roughness: 0.9 }),
    lamp: std({ color: 0xeef0ee, emissive: 0xf0f4ff, emissiveIntensity: 0, roughness: 0.3 }), // the floodlights' panels, lit by the yard after dark
    body: paletteMaterial('paintedSteel', { colour: 0x2e3133, wear: 0.2 }), // the floodlights' grey powder-coat
    doorSteel: paletteMaterial('paintedSteel', { colour: 0x4a5c52, wear: 0.8 }),
    iron: paletteMaterial('castIron'),
    cast: std({ map: castConcreteTexture(streamFor('slurry concrete')), roughness: 0.93 }), // the slurry store's ring beam, plinth and apron (#1489)
    spill: std({ map: slurrySpillTexture(streamFor('slurry spill')), roughness: 0.75, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 }), // under the loading pipe
    valve: std({ map: paintedSteelTexture(streamFor('slurry valve'), '#355f86', 0.45), roughness: 0.55, metalness: 0.15 }), // its valve's blue paint, gone to rust in places
    // The parlour's inside: under its roof's light, the floor wet and mucky, the pit's floor blacker and the blocks grimed (#1482).
    floorIn: underCover(std({ map: trodden, color: 0xd0cec8, roughness: 0.9 }), UNDER_COVER.inside, 1),
    galvIn: underCover(std({ map: galv.map, color: 0xf0ece4, metalness: 0.4, roughness: 0.6 }), UNDER_COVER.inside),
    blockIn: underCover(std({ map: coursed, color: 0xdcdcd8, roughness: 0.95 }), UNDER_COVER.inside),
    pitIn: underCover(std({ map: trodden, color: 0x86847e, roughness: 0.95 }), UNDER_COVER.inside),
    pitMouth: pitMouth(std({ map: trodden, color: 0xb4b0a8, roughness: 0.95 }), coursed),
    fibreIn: underCover(std({ map: fibre, color: 0xdededa, roughness: 0.95 }), UNDER_COVER.inside),
  };
}

/** A builder's scratchpad: a group and shorthands that place things by height above the yard's ground (`y` is a centre, `y0` the ground). */
export function piece(y0: number, name: string): Piece {
  const group = new THREE.Group();
  group.name = name;
  const add: Piece['add'] = (geo, mat, x, y, z, ry = 0, rx = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y0 + y, z);
    o.rotation.order = 'YXZ';
    o.rotation.set(rx, ry, rz);
    group.add(o);
    return o;
  };
  const box: Piece['box'] = (w, h, d, mat, x, y, z, tile = 2, ry = 0) => add(worldBox(w, h, d, tile), mat, x, y, z, ry);
  /** A flat sheet `w` (along x) by `d` (along z), one-sided (a double-sided material shows its underside): for a roof, whose thickness nobody sees. Textured `tileU` by `tileV` m a tile. */
  const sheet: Piece['sheet'] = (w, d, mat, x, y, z, tileU = 1.2, tileV = 3) => {
    const geo = new THREE.PlaneGeometry(w, d, Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(d / 3)));
    geo.rotateX(-Math.PI / 2);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tileU, (uv.getY(i) * d) / tileV);
    return add(geo, mat, x, y, z);
  };
  /** A cylinder along `axis` ('y' up, 'x' or 'z' along the ground), radius `r`, length `len`, `r2` at the far end if it tapers. */
  const tube: Piece['tube'] = (r, len, mat, x, y, z, axis = 'y', r2 = r, seg = 10) => {
    const geo = new THREE.CylinderGeometry(r2, r, len, seg, 1);
    return add(geo, mat, x, y, z, 0, axis === 'z' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0);
  };
  /** A tube from (x0, y0, z0) to (x1, y1, z1) in game metres with `y` above the ground, radius r. */
  const between: Piece['between'] = (a, b, r, mat, seg = 6) => {
    const va = new THREE.Vector3(a[0], y0 + a[1], a[2]);
    const vb = new THREE.Vector3(b[0], y0 + b[1], b[2]);
    const geo = new THREE.CylinderGeometry(r, r, va.distanceTo(vb), seg, 1);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()));
    const mid = va.clone().add(vb).multiplyScalar(0.5);
    const o = new THREE.Mesh(geo, mat);
    o.position.copy(mid);
    group.add(o);
    return o;
  };
  return { group, add, box, sheet, tube, between, y0 };
}

/** A gable's triangle `width` wide and `rise` high, or with `wedge` a lean-to's end: the rise all on the +u side (north, once turned), none on the other. */
const gableShape = (width: number, rise: number, wedge: boolean) => {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(wedge ? width / 2 : 0, rise);
  s.closePath();
  return s;
};

/** A gable end's triangle in `mat` at (x, z), standing on y = `base` above the ground, spanning z by `width`, `rise` high and 0.2 thick, with its texture 1.2 m a tile. */
function gable(P: Piece, mat: THREE.Material, x: number, base: number, z: number, width: number, rise: number, wedge = false): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(gableShape(width, rise, wedge), { depth: 0.2, bevelEnabled: false });
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.2, uv.getY(i) / 3);
  geo.translate(0, 0, -0.1);
  geo.rotateY(Math.PI / 2);
  return P.add(geo, mat, x, base, z);
}

/** A box from x0 to x1, ya to yb above the ground and z0 to z1, its texture laid by where each face is in the world, `tileU` by `tileV` m a tile and up from `from`, so the pieces a wall is cut into carry on each other's courses and ribs. */
function laidBox(P: Piece, mat: THREE.Material, x0: number, x1: number, ya: number, yb: number, z0: number, z1: number, tileU: number, tileV: number, from = 0): THREE.Mesh {
  const geo = new THREE.BoxGeometry(x1 - x0, yb - ya, z1 - z0);
  geo.translate((x0 + x1) / 2, (ya + yb) / 2, (z0 + z1) / 2);
  const pos = geo.getAttribute('position');
  const nrm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const side = Math.abs(nrm.getX(i)) > 0.5;
    const top = Math.abs(nrm.getY(i)) > 0.5;
    uv.setXY(i, (side ? pos.getZ(i) : pos.getX(i)) / tileU, (top ? pos.getZ(i) : pos.getY(i) - from) / tileV);
  }
  return P.add(geo, mat, 0, 0, 0);
}

/** Hands the faces of `o` that look along `way` (in its own frame) over to `mat`, in a mesh of their own in the same place, so a wall's inside or a gutter's
 * underside takes the light it stands in with nothing laid over it. With `plain` the texture runs along the length alone, for a face narrower than its ribs. */
function faceTo(P: Piece, o: THREE.Mesh, way: [number, number, number], mat: THREE.Material, plain = false): THREE.Mesh {
  const geo = o.geometry;
  const nrm = geo.getAttribute('normal');
  const all = geo.index ? [...geo.index.array] : [...Array(nrm.count).keys()];
  const looks = (i: number): boolean => nrm.getX(i) * way[0] + nrm.getY(i) * way[1] + nrm.getZ(i) * way[2] > 0.9;
  geo.setIndex(all.filter((_, k) => !looks(all[k - (k % 3)])));
  const own = geo.clone().setIndex(all.filter((_, k) => looks(all[k - (k % 3)]))).toNonIndexed();
  own.clearGroups();
  if (plain) {
    const pos = own.getAttribute('position');
    const uv = own.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.42, (pos.getX(i) + pos.getZ(i)) / 3);
  }
  const face = new THREE.Mesh(own, mat);
  face.position.copy(o.position);
  face.rotation.copy(o.rotation);
  P.group.add(face);
  return face;
}

/** Hands every flat face of the parlour that looks down out of doors, above head height, to the eaves' light: the sheets, gutters, fascias, barge boards, lintels,
 * cills, frames and louvres, all of which the sky's bounce turned green (#1482). */
function shadeUndersides(P: Piece, m: DairyMaterials): void {
  const open = new Set<THREE.Material>([m.galv, m.white, m.concrete, m.coursed, m.fibre, m.roof, m.shutter, m.doorSteel, m.body]);
  const down = new THREE.Vector3();
  for (const o of [...P.group.children]) {
    if (!(o instanceof THREE.Mesh) || !(o.geometry instanceof THREE.BoxGeometry) || !(o.material instanceof THREE.Material) || !open.has(o.material)) continue;
    if (new THREE.Box3().setFromObject(o).min.y < P.y0 + 1.3) continue;
    down.set(0, -1, 0).applyQuaternion(o.quaternion);
    if (down.y < -0.7) faceTo(P, o, [0, -1, 0], m.soffit, o.material !== m.fibre && o.material !== m.roof);
  }
}

/** One of the parlour's gable ends (#1482): the sheeting's triangle on the end wall's top, in the wall's own planes inside and out (from `inner` to `outer` in x) with
 * its ribs where the wall's are, so the two read as one sheet. */
function parlourGable(P: Piece, m: DairyMaterials, inner: number, outer: number, base: number, z: number, width: number, rise: number): void {
  const out = Math.sign(outer - inner);
  const geo = new THREE.ExtrudeGeometry(gableShape(width, rise, false), { depth: Math.abs(outer - inner), bevelEnabled: false });
  geo.rotateY(Math.PI / 2).translate(Math.min(inner, outer), base, z);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getZ(i) / 1.2, pos.getY(i) / 1.2);
  faceTo(P, P.add(geo, m.fibre, 0, 0, 0), [-out, 0, 0], m.fibreIn);
}

/** How the parlour's roof lies: the top of its sheets `ROOF_LIFT` over the eaves' wall top at the wall's face, `ROOF_THICK` deep (a big-six sheet's corrugation), so the walls' tops and the gables sit inside it. */
export const ROOF_LIFT = 0.05;
export const ROOF_THICK = 0.06;

/**
 * The parlour's roof (#1482): two runs of fibre-cement sheet with the depth of their corrugation, lying on the walls with the walls' tops and the gables
 * inside them (a 2 cm gap under a sheet that cast its shadow on both sides flickered along the eaves), a rolled ridge, galvanised flashing down each verge,
 * a fascia under the sheets' edge, gutters the fascia's length with stop ends, and at each corner a downpipe from the gutter's outlet by a swan neck
 * to the wall, clipped down it to a shoe at the ground.
 */
function parlourRoof(P: Piece, m: DairyMaterials, c: DairyBuilding, t: number): void {
  const { x, z, halfX, halfZ, wallHeight: wh, ridge } = c;
  const rise = ridge - wh;
  const over = halfZ + 0.35;
  const len = halfX * 2 + 0.12; // 6 cm past each gable, the verge's barge board closing the gap under it
  const pitch = Math.atan2(rise, halfZ);
  const topAt = (out: number): number => wh + ROOF_LIFT + rise * (1 - out / halfZ); // the sheets' top, `out` from the ridge's line
  const slope = Math.hypot(over, rise * (over / halfZ));
  for (const side of [-1, 1]) {
    const geo = new THREE.BoxGeometry(len, ROOF_THICK, slope);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / 1.2, (uv.getY(i) * slope) / 3);
    const sheet = P.add(geo, m.roof, x, 0, 0);
    const mid = over / 2;
    sheet.rotation.x = side * pitch;
    // The box's middle, half its depth under the top's line, so its top runs along `topAt`.
    sheet.position.set(x, P.y0 + topAt(mid) - (ROOF_THICK / 2) / Math.cos(pitch), z + side * mid);
    // Inside, between the walls (`t` thick): their underside again, 5 mm lower and dimmer, on galvanised purlins over
    // steel frames 6 m apart, their posts down the walls between the windows.
    const inner = halfZ - t + 0.02;
    const inSlope = inner / Math.cos(pitch);
    const under = (out: number): number => topAt(out) - ROOF_THICK / Math.cos(pitch); // the sheets' underside, `out` from the ridge's line
    const laid = (o: THREE.Mesh, drop: number, out: number): void => { // laid to the pitch, its middle `drop` under the sheets' underside
      o.rotation.x = side * pitch;
      o.position.set(o.position.x, P.y0 + under(out) - drop / Math.cos(pitch), z + side * out);
    };
    laid(P.box((halfX - t) * 2 + 0.02, 0.01, inSlope, m.fibreIn, x, 0, 0, 1.2), 0, inner / 2);
    for (const out of [0.35, 1.9, 3.45, 5]) if (out < inner) laid(P.box((halfX - t) * 2 + 0.02, 0.16, 0.06, m.galvIn, x, 0, 0, 1), 0.075, out);
    for (const at of [-10.5, -4.5, 1.5, 7.5, 13.5]) {
      if (Math.abs(at) > halfX - t) continue;
      laid(P.box(side > 0 ? 0.1 : 0.092, 0.2, inSlope, m.galvIn, x + at, 0, 0, 1), 0.25, inner / 2);
      const head = topAt(inner) - 0.2;
      P.box(0.11, head, 0.16, m.galvIn, x + at, head / 2, z + side * (halfZ - t - 0.07), 1); // its post, 1 cm into the wall and up into the rafter
    }
    const edgeTop = topAt(over);
    P.box(len, 0.19, 0.05, m.white, x, edgeTop - ROOF_THICK - 0.085, z + side * (over - 0.015), 0.6); // the fascia, under the sheets' edge
    const gz = z + side * (over + 0.085); // its back 5 mm into the fascia, so no light shows between them
    const gy = edgeTop - ROOF_THICK - 0.2;
    P.box(len, 0.1, 0.16, m.galv, x, gy, gz, 1); // the gutter
    for (let bx = -len / 2 + 0.6; bx < len / 2 - 0.3; bx += 1.5) { // its brackets, a strap under it from the fascia and up its front
      P.box(0.035, 0.012, 0.168, m.galv, x + bx, gy - 0.054, z + side * (over + 0.084), 0.3);
      P.box(0.027, 0.117, 0.012, m.galv, x + bx, gy - 0.0085, z + side * (over + 0.172), 0.3);
    }
    for (const e of [-1, 1]) P.box(0.02, 0.13, 0.17, m.galv, x + e * (len / 2 + 0.01), gy + 0.01, gz, 0.3); // its stop ends
    for (const e of [-1, 1]) { // the downpipe: down from the outlet, a swan neck back to the wall, clipped down it, a shoe at the foot
      const px = x + e * (halfX - 0.35);
      const wallZ = z + side * (halfZ + 0.015 + 0.06);
      const top = gy - 0.03;
      const neck = top - 0.25;
      const bend = neck - 0.35;
      const r = 0.045;
      P.between([px, top + 0.04, gz], [px, neck - 0.02, gz], r, m.galv, 8);
      P.between([px, neck + 0.02, gz], [px, bend - 0.02, wallZ], r, m.galv, 8);
      P.between([px, bend + 0.02, wallZ], [px, 0.22, wallZ], r, m.galv, 8);
      P.between([px, 0.25, wallZ], [px, 0.06, wallZ + side * 0.12], r, m.galv, 8);
      for (const cy of [0.9, 2.0, bend - 0.25]) {
        P.box(0.12, 0.05, 0.1, m.galv, px, cy, wallZ, 0.3); // the clip round it
        P.box(0.03, 0.04, 0.03, m.galv, px, cy, z + side * (halfZ + 0.015 + 0.008), 0.3); // its lug into the wall
      }
    }
  }
  // The ridge: a rolled cap along the top, sunk on the sheets.
  P.box(len + 0.07, 0.13, 0.36, m.galv, x, ridge + ROOF_LIFT + 0.015, z, 1); // out over the verges' flashing at each end
  for (const e of [-1, 1]) P.box(0.02, 0.26, 0.2, m.galv, x + e * (len / 2 + 0.02), ridge - 0.15, z, 0.5); // the apex plate under it, over the joint of the two verges
  P.tube(0.06, len - 0.02, m.galv, x, ridge + ROOF_LIFT + 0.08, z, 'x', 0.06, 10);
  // The verges' flashing: a galvanised strip down each end of the sheets, over their edge.
  for (const e of [-1, 1]) for (const side of [-1, 1]) {
    const sx = x + e * (len / 2 + (side > 0 ? 0.012 : 0.018)); // the two sides' strips 6 mm apart where they meet at the ridge
    const strip = P.box(0.015, 0.14, slope + 0.04, m.galv, sx, 0, 0, 0.5); // 4 cm on past the ridge's line, so no notch shows where the two meet
    strip.rotation.x = side * pitch;
    strip.position.set(sx, P.y0 + topAt(over / 2 - 0.02) - 0.03, z + side * (over / 2 - 0.02));
    const bw = side > 0 ? 0.087 : 0.091; // the barge board from inside the gable out to the flashing, the two sides' faces 4 mm apart at the ridge
    const bx = x + e * (halfX - 0.015 + bw / 2);
    const board = P.box(bw, 0.2, slope - 0.004, m.white, bx, 0, 0, 0.6); // 2 mm short of the sheets' ends, so its end and theirs don't share a plane
    board.rotation.x = side * pitch;
    board.position.set(bx, P.y0 + topAt(over / 2) - (ROOF_THICK - 0.005 + 0.1) / Math.cos(pitch), z + side * (over / 2));
  }
}

/** One of the parlour's LED floodlights (#1482), built facing +z and then set on a wall at (x, y, z) facing `heading`: a plate on the wall with its cable
 * in conduit up into the roof's sheets at `reach`, an arm, a yoke, and the slim finned head tipped down `tilt` with its lit panel. Returns where the light comes from. */
function ledFlood(P: Piece, m: DairyMaterials, x: number, y: number, z: number, heading: number, tilt: number, reach: number): { at: THREE.Vector3 } {
  const L = piece(0, 'flood');
  L.box(0.11, 0.15, 0.02, m.galv, 0, 0, 0.01, 0.3); // the plate
  const up = reach - y - 0.06; // from inside the plate's top up into the roof's sheets at `reach`
  L.tube(0.012, up, m.dark, 0, 0.06 + up / 2, 0.012, 'y', 0.012, 6); // the conduit up to the roof
  L.box(0.035, 0.035, 0.12, m.body, 0, 0, 0.075, 0.3); // the arm
  L.box(0.33, 0.03, 0.03, m.body, 0, -0.01, 0.13, 0.3); // the yoke's bar
  for (const s of [-1, 1]) L.box(0.015, 0.09, 0.04, m.body, s * 0.172, 0.03, 0.15, 0.3); // its cheeks
  const H = piece(0, 'head');
  H.box(0.3, 0.22, 0.045, m.body, 0, 0, 0, 0.3); // the body
  H.box(0.27, 0.19, 0.008, m.lamp, 0, 0, 0.026, 0.3); // the panel of LEDs, lit at night
  for (let k = 0; k < 6; k++) H.box(0.012, 0.2, 0.03, m.body, -0.125 + k * 0.05, 0, -0.035, 0.3); // the fins on its back
  const tip = new THREE.Matrix4().makeRotationX(tilt).setPosition(0, 0.03, 0.16);
  for (const o of [...H.group.children]) { o.updateMatrix(); o.applyMatrix4(tip); L.group.add(o); }
  const place = new THREE.Matrix4().makeRotationY(heading).setPosition(x, P.y0 + y, z);
  for (const o of [...L.group.children]) { o.updateMatrix(); o.applyMatrix4(place); P.group.add(o); }
  const at = new THREE.Vector3(0, 0.03, 0.2).applyMatrix4(tip).applyMatrix4(place);
  return { at };
}

/** A gap in a wall: `at` along it from its middle, `w` wide, from `lo` to `hi` above the ground. */
type Hole = { at: number; w: number; lo: number; hi: number };

/**
 * The milking parlour (`p`: x, z, halfX, halfZ, wallHeight, ridge): a long low building in block to 2.2 m and fibre-cement sheeting above, a row of small
 * high windows set into both long walls, two cow gates and a steel man's door on the side facing the collecting yard (the south), a roller shutter half up
 * and louvred vents in the west gable, the extractor fan in the east gable, an inside seen through the gates and under the shutter (the pit sunk between
 * the cows' standings, with their herringbone rails), the clusters hung along the pit, two LED floodlights over the yard, and a pressure washer and a stack of teat-dip drums by the man's door.
 * `group.userData.floods` lists the floodlights: where each shines from, the ground it is aimed at and its cone's half angle, for the yard to light (#1482).
 */
export function buildParlour(p: DairyBuilding, y0: number, m: DairyMaterials, { fixedBox }: DairyDeps = {}): THREE.Group {
  const P = piece(y0, 'parlour');
  const { x, z, halfX, halfZ, wallHeight: wh } = p;
  const t = 0.25;
  const low = 2.2;
  const wallTop = wh + 0.04; // into the roof's sheets, so no gap under them
  const lapOut = 0.015;
  // A wall along x (at its outer face z = `face`) or along z (x = `face`), facing `out` (+1 or -1): block to `low`, the sheeting above lapping 1.5 cm over
  // the block, cut round its `holes`, its inside face in the inside's materials and the head over each opening in the eaves'. A long wall's sheeting runs
  // out to the end walls' face, and stops level with their top under the gable that stands on both.
  const wallRun = (alongX: boolean, mid: number, len: number, face: number, out: number, holes: Hole[]): void => {
    const ends = alongX ? [t - len / 2, len / 2 - t] : []; // where a long wall goes in under the gables
    const cuts = [...new Set([-len / 2, len / 2, ...ends, ...holes.flatMap((h) => [h.at - h.w / 2, h.at + h.w / 2])])].sort((a, b) => a - b);
    const slab = (a: number, b: number, ya: number, yb: number, mat: THREE.Material, inside: THREE.Material, lap: number, tileU: number, tileV = 1.2): void => {
      const n0 = Math.min(face - out * t, face + out * lap);
      const n1 = Math.max(face - out * t, face + out * lap);
      const past = (at: number): number => (alongX && Math.abs(at) === len / 2 ? at + Math.sign(at) * lap : at);
      const o = alongX ? laidBox(P, mat, mid + past(a), mid + past(b), ya, yb, n0, n1, tileU, tileV, low) : laidBox(P, mat, n0, n1, ya, yb, mid + a, mid + b, tileU, tileV, low); // whole courses down from the sheeting
      faceTo(P, o, alongX ? [0, 0, -out] : [-out, 0, 0], inside);
    };
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i];
      const b = cuts[i + 1];
      const c = (a + b) / 2;
      let spans = [[-0.4, !alongX || Math.abs(c) > len / 2 - t ? wh : wallTop]];
      for (const h of holes) {
        if (c > h.at - h.w / 2 && c < h.at + h.w / 2) spans = spans.flatMap(([s, e]) => [[s, Math.min(e, h.lo)], [Math.max(s, h.hi), e]]).filter(([s, e]) => e - s > 1e-3);
      }
      for (const [s, e] of spans) {
        if (s < low) slab(a, b, s, Math.min(e, low), m.coursed, m.blockIn, 0, 1.8, 1.35);
        if (e > low) slab(a, b, Math.max(s, low), e, m.fibre, m.fibreIn, lapOut, 1.2);
      }
    }
  };
  const southZ = z + halfZ;
  const northZ = z - halfZ;
  const westX = x - halfX;
  const eastX = x + halfX;
  const gates = [-9, -3];
  const doorAt = 10;
  const win = { w: 0.96, lo: 2.42, hi: 2.98 };
  const windowsOn = (side: number): number[] => [...Array(9).keys()].filter((k) => !(side > 0 && (k === 1 || k === 3))).map((k) => -12 + k * 3); // none over the gates
  wallRun(true, x, halfX * 2, southZ, 1, [...windowsOn(1).map((at) => ({ at, ...win })), ...gates.map((at) => ({ at, w: 2.5, lo: -0.4, hi: 2.3 })), { at: doorAt, w: 1.0, lo: -0.4, hi: 2.25 }]);
  wallRun(true, x, halfX * 2, northZ, -1, windowsOn(-1).map((at) => ({ at, ...win })));
  wallRun(false, z, halfZ * 2 - 2 * t, westX, -1, [{ at: 0, w: 3.2, lo: -0.4, hi: 2.8 }]);
  wallRun(false, z, halfZ * 2 - 2 * t, eastX, 1, []);
  for (const e of [-1, 1]) parlourGable(P, m, x + e * (halfX - t), x + e * (halfX + lapOut), wh, z, halfZ * 2, p.ridge - wh);
  parlourRoof(P, m, p, t);

  // The windows, set into the sheeting 10 cm back from its face: a white frame round the opening, the dirty glass in it with a glazing bar, and a
  // galvanised cill sitting in the opening's foot and standing out over the wall below. From inside, the frame is dim against the daylight on the glass.
  for (const side of [-1, 1]) {
    const face = side > 0 ? southZ : northZ;
    const d = (a: number, b: number): [number, number] => [Math.min(face - side * a, face - side * b), Math.max(face - side * a, face - side * b)];
    for (const at of windowsOn(side)) {
      const x0 = x + at - win.w / 2;
      const x1 = x + at + win.w / 2;
      const set = (mat: THREE.Material, inside: THREE.Material, a: number, b: number, ya: number, yb: number, [n0, n1]: [number, number], tileU = 0.6, tileV = 0.6): void => {
        faceTo(P, laidBox(P, mat, a, b, ya, yb, n0, n1, tileU, tileV), [0, 0, -side], inside, true);
      };
      set(m.white, m.fibreIn, x0, x1, win.hi - 0.05, win.hi, d(0.1, 0.17)); // the head
      set(m.white, m.fibreIn, x0, x1, 2.43, 2.47, d(0.1, 0.17)); // the bottom rail
      for (const e of [0, 1]) set(m.white, m.fibreIn, e ? x1 - 0.05 : x0, e ? x1 : x0 + 0.05, 2.47, win.hi - 0.05, d(0.1, 0.17)); // the jambs
      set(m.pane, m.white, x0 + 0.05, x1 - 0.05, 2.47, win.hi - 0.05, d(0.135, 0.145), win.w - 0.1, win.hi - win.lo - 0.1); // the glass, one pane a tile
      set(m.white, m.fibreIn, x + at - 0.02, x + at + 0.02, 2.47, win.hi - 0.05, d(0.12, 0.16)); // the glazing bar
      const [c0, c1] = d(-0.06, 0.1);
      laidBox(P, m.galv, x0 - 0.06, x1 + 0.06, 2.39, 2.43, c0, c1, 1, 1); // the cill
    }
  }

  // Two cow gates on the collecting yard's side: open doorways under a concrete lintel between galvanised posts, shut with a four-rail gate, the
  // inside seen through them.
  for (const g of gates) {
    const gx = x + g;
    for (const e of [-1, 1]) {
      P.tube(0.06, 2.4, m.galv, gx + e * 1.3, 1.2, southZ + 0.1, 'y', 0.06, 8);
      P.box(0.26, 0.24, 0.24, m.concrete, gx + e * 1.3, 0.02, southZ + 0.11, 1.5); // the concrete its foot is set in, up through the channel
    }
    laidBox(P, m.concrete, gx - 1.45, gx + 1.45, 2.29, 2.51, southZ - 0.02, southZ + 0.18, 3.7, 3.7); // the lintel, its marks its own
    for (const ry of [0.4, 0.75, 1.1, 1.45]) P.tube(0.025, 2.5, m.galv, gx, ry, southZ + 0.16, 'x', 0.025, 8);
    for (const e of [-1, 1]) P.tube(0.03, 1.17, m.galv, gx + e * 1.22, 0.92, southZ + 0.16, 'y', 0.03, 8); // the leaf's stiles, clear of the grating
    for (const y of [0.52, 1.34]) { // its two hinges: a collar round the post and a strap from it to the leaf's stile (the kit's `addHinges` bolts through a square post)
      P.tube(0.067, 0.05, m.iron, gx - 1.3, y, southZ + 0.1, 'y', 0.067, 8);
      P.box(0.1, 0.04, 0.014, m.galv, gx - 1.25, y, southZ + 0.17, 0.3);
    }
    P.box(0.05, 0.2, 0.03, m.galv, gx + 1.21, 1.12, southZ + 0.205, 0.3); // its latch: a plate on the leaf's stile and a bolt across to the other post
    P.tube(0.014, 0.16, m.iron, gx + 1.25, 1.12, southZ + 0.232, 'x', 0.014, 6);
    P.box(0.05, 0.09, 0.05, m.galv, gx + 1.31, 1.12, southZ + 0.184, 0.3); // the keep on the post it slides through
    P.box(0.03, 0.09, 0.03, m.iron, gx + 1.18, 1.075, southZ + 0.234, 0.3); // and the bolt's handle, hanging
  }
  // The man's door: a steel door in a steel frame in its opening, pressed panels, a stainless kick plate, three hinges, a lever and a lock, over a step.
  const dx = x + doorAt;
  const dd = (a: number, b: number): [number, number] => [southZ + a, southZ + b];
  const [fr0, fr1] = dd(-0.12, 0.03);
  for (const e of [-1, 1]) laidBox(P, m.doorSteel, dx + e * 0.5 - (e > 0 ? 0.06 : 0), dx + e * 0.5 + (e < 0 ? 0.06 : 0), 0.19, 2.25, fr0, fr1, 0.5, 0.5); // the jambs
  laidBox(P, m.doorSteel, dx - 0.44, dx + 0.44, 2.19, 2.25, fr0, fr1, 0.5, 0.5); // the head
  const [l0, l1] = dd(-0.06, -0.01);
  faceTo(P, laidBox(P, m.galv, dx - 0.44, dx + 0.44, 0.19, 2.19, l0, l1, 1, 2.1), [0, 0, -1], m.galvIn); // the leaf, galvanised sheet in its painted frame
  const [pn0, pn1] = dd(-0.012, 0.004);
  for (const [ya, yb] of [[0.36, 1.12], [1.26, 2.04]]) laidBox(P, m.galv, dx - 0.33, dx + 0.33, ya, yb, pn0, pn1, 0.7, 0.8); // the pressed panels
  const [k0, k1] = dd(-0.012, -0.004);
  laidBox(P, m.stainless, dx - 0.42, dx + 0.42, 0.2, 0.33, k0, k1, 0.8, 0.2); // the kick plate
  for (const hy of [0.45, 1.2, 1.95]) P.tube(0.018, 0.12, m.galv, dx - 0.44, hy, southZ + 0.005, 'y', 0.018, 8); // the hinges, on the west
  P.tube(0.03, 0.03, m.iron, dx + 0.32, 1.05, southZ + 0.005, 'z', 0.03, 10); // the lever's rose
  P.box(0.13, 0.022, 0.022, m.iron, dx + 0.27, 1.05, southZ + 0.04, 0.3); // the lever
  P.tube(0.018, 0.02, m.iron, dx + 0.32, 0.9, southZ + 0.0, 'z', 0.018, 8); // the lock's cylinder
  P.box(1.4, 0.19, 0.9, m.concrete, dx, 0.085, southZ + 0.4, 1.5); // the step, a hair into the ground, under the door's foot and over the yard's channel onto its slab
  // The roller shutter in the west gable, half up, for the tractor and the scraper: slats between guides that run up into the roller's box, lined up with its ends.
  const back0 = faceTo(P, P.box(0.06, 1.45, 3.32, m.shutter, westX - 0.05, 2.075, z, 1), [1, 0, 0], m.fibreIn).geometry; // its back, the sheeting's ribs turned level for slats
  const [bp, bu] = [back0.getAttribute('position'), back0.getAttribute('uv')];
  for (let i = 0; i < bu.count; i++) bu.setXY(i, bp.getY(i) / 1.2, bp.getZ(i) / 1.2);
  P.box(0.08, 0.06, 3.32, m.galv, westX - 0.05, 1.37, z, 0.5); // its bottom bar
  P.box(0.3, 0.3, 3.46, m.galv, westX - 0.17, 2.95, z, 1); // the roller's box, a hair past the guides each end
  for (const e of [-1, 1]) faceTo(P, P.box(0.1, 2.95, 0.12, m.galv, westX - 0.07, 1.475, z + e * 1.66, 0.5), [1, 0, 0], m.galvIn); // the guides
  // Louvred vents in the gable above it, low enough to sit inside its slope, and the extractor fan in the east gable: a round housing on a plate,
  // its rim with the grille's bars cut to it at its mouth, the fan behind, and the stain run down the wall from under it.
  for (const e of [-1, 1]) { // each a galvanised frame round a dark opening, its blades tipped down and out
    const vy = wh + 0.35;
    const vz = z + e * 1.3;
    P.box(0.038, 0.4, 0.9, m.dark, westX - 0.001, vy, vz, 0.5); // the opening, into the gable
    for (const s of [-1, 1]) P.box(0.075, 0.04, 0.93, m.galv, westX - 0.0325, vy + s * 0.2, vz, 0.3); // the head and sill
    for (const s of [-1, 1]) P.box(0.078, 0.45, 0.04, m.galv, westX - 0.027, vy, vz + s * 0.45, 0.3); // the sides, 5 mm past the head and sill
    for (let k = 0; k < 6; k++) P.box(0.07, 0.01, 0.865, m.fibre, westX - 0.036, vy - 0.15 + k * 0.06, vz, 0.3).rotation.z = 0.7; // the blades, plastic, as galvanised ones caught the moon
    P.box(0.02, 0.4, 0.9, m.pitIn, westX + t, vy, vz, 1); // the opening on the inside
    for (let k = 0; k < 5; k++) P.box(0.012, 0.018, 0.84, m.white, westX + t + 0.008, vy - 0.12 + k * 0.06, vz, 1); // and the daylight between the blades
  }
  const fy = wh + 0.42;
  const fr = 0.36;
  P.box(0.04, 0.86, 0.86, m.galv, eastX + 0.02, fy, z, 0.5); // the plate
  P.add(new THREE.CylinderGeometry(fr, fr, 0.2, 24, 1, true), m.galv, eastX + 0.14, fy, z, 0, 0, Math.PI / 2); // the housing, open at both ends
  const drum = new THREE.CylinderGeometry(fr - 0.004, fr - 0.004, 0.2, 24, 1, true).scale(1, 1, -1); // turned inside out, for its far side seen through the grille
  drum.computeVertexNormals();
  P.add(drum, m.body, eastX + 0.14, fy, z, 0, 0, Math.PI / 2);
  P.box(0.02, fr * 2, fr * 2, m.pitIn, eastX - t, fy, z, 1); // the opening on the inside
  P.add(new THREE.TorusGeometry(fr, 0.022, 6, 24), m.galv, eastX + 0.24, fy, z, Math.PI / 2); // its rim
  P.add(new THREE.CircleGeometry(fr - 0.005, 20), m.dark, eastX + 0.05, fy, z, Math.PI / 2); // the dark of the shaft behind
  for (let k = 0; k < 4; k++) P.box(0.03, 0.3, 0.1, m.body, eastX + 0.11 + k * 0.012, fy, z, 0.3).rotation.x = (k * Math.PI) / 4 + 0.3; // the blades, each a hair behind the last
  for (let k = -5; k <= 5; k++) {
    const by = k * 0.06;
    const chord = 2 * Math.sqrt(fr * fr - by * by) + 0.01; // into the rim each end
    P.box(0.012, 0.012, chord, m.galv, eastX + 0.235, fy + by, z, 0.3); // the grille's bars, flush with the rim
  }
  P.box(0.012, fr * 2 + 0.01, 0.014, m.galv, eastX + 0.222, fy, z, 0.3); // its upright, behind the bars
  const stain = P.add(new THREE.PlaneGeometry(0.7, fy - fr - 2.3 + 0.02), m.stain, eastX + 0.021, (fy - fr + 2.3) / 2, z, Math.PI / 2);
  stain.name = 'drip stain';

  // The inside, under its roof's light (`underCover`), seen through the gates and under the shutter: the cows' standings on the scraped floor they walk in on, the pit sunk down the
  // middle between them (3 cm under the floor and drawn, as the ground can't be dug) with a galvanised kerb on each edge, the milk
  // line over the rail along it with a cluster hung at every other stall, and each standing's herringbone (a breast rail on the pit side, a rump rail at the back and the stall divisions angled between them).
  const ix = halfX - t - 0.01;
  const iz = halfZ - t - 0.01;
  const run = halfX - 4; // half the pit's length
  const back = Math.min(3.4, iz - 0.8); // the rump rail, out from the pit's middle, leaving a way along the wall
  for (const e of [-1, 1]) laidBox(P, m.floorIn, Math.min(x + e * ix, x + e * run), Math.max(x + e * ix, x + e * run), -0.05, 0.05, z - iz, z + iz, 3.1, 3.1); // the floor at each end
  for (const side of [-1, 1]) laidBox(P, m.floorIn, x - run, x + run, -0.05, 0.05, Math.min(z + side, z + side * iz), Math.max(z + side, z + side * iz), 3.1, 3.1); // the standings
  const mouth = P.add(new THREE.PlaneGeometry(run * 2, PIT.half * 2), m.pitMouth, x, 0.032, z, 0, -Math.PI / 2); // the pit, drawn down through its mouth (`PIT_GLSL`)
  mouth.name = 'pit';
  const mouthUv = mouth.geometry.getAttribute('uv');
  for (let i = 0; i < mouthUv.count; i++) mouthUv.setXY(i, mouthUv.getX(i) * PIT.length, (0.5 - mouthUv.getY(i)) * PIT.half * 2);
  P.box(0.07, 0.07, 2.12, m.galvIn, x + run + 0.025, 0.068, z, 1); // the kerb across its far end; the other is open to the steps
  for (const side of [-1, 1]) {
    const [k0, k1] = [z + side * 0.99, z + side * 1.06];
    laidBox(P, m.galvIn, x - run - 0.01, x + run + 0.01, 0.04, 0.11, Math.min(k0, k1), Math.max(k0, k1), 1, 1); // the kerb
    P.tube(0.045, run + ix + 0.02, m.galvIn, x + (ix - run) / 2 + 0.01, 1.32, z + side * 1.25, 'x', 0.045, 8); // the milk line, on the breast rail's posts and on into the east wall, the tank room's side
    P.tube(0.03, run * 2, m.galvIn, x, 1.05, z + side * 1.25, 'x', 0.03, 8); // the breast rail
    P.tube(0.03, run * 2, m.galvIn, x, 1.05, z + side * back, 'x', 0.03, 8); // the rump rail
    const posts = Math.round(run / 1.1);
    for (let k = 0; k <= posts; k++) {
      const px = x - run + (k * run * 2) / posts;
      P.tube(0.03, 1.28, m.galvIn, px, 0.67, z + side * 1.25, 'y', 0.03, 6); // a post up through the breast rail to the milk line
      P.tube(0.03, 1.02, m.galvIn, px, 0.54, z + side * back, 'y', 0.03, 6); // and under the rump rail
    }
    const bays = Math.floor((run * 2 - 2.1) / 1.15) + 1;
    for (let k = 0; k < bays; k++) {
      const px = x - run + 0.6 + k * 1.15;
      P.between([px, 1.04, z + side * 1.25], [px + 1.5, 1.04, z + side * back], 0.025, m.galvIn); // a stall's division, angled as the cows stand
      if (k % 2) continue; // between two stalls, a cluster hung up on the pit's side of the rail, its hose looped down from the milk line
      const loop = [[0.2, 1.3, 1.22], [0.21, 0.85, 1.13], [0.34, 0.5, 1.12], [0.49, 0.56, 1.13], [0.56, 0.62, 1.14]].map(([dx, dy, dz]) => [px + dx, dy, z + side * dz]);
      P.add(hoseGeometry(loop, 0.013, { sag: 0, steps: 2, radial: 3, clamps: false, uvs: true }).hose, m.pitIn, 0, 0, 0);
      P.between([px + 0.56, 1.05, z + side * 1.23], [px + 0.56, 0.62, z + side * 1.14], 0.005, m.galvIn, 3); // the cord it hangs from
      P.tube(0.055, 0.07, m.galvIn, px + 0.56, 0.6, z + side * 1.14, 'y', 0.03, 6); // its claw, and the four cups round it
      for (const [cx, cz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) P.add(new THREE.CylinderGeometry(0.024, 0.018, 0.16, 4, 1, true), m.pitIn, px + 0.56 + cx * 0.05, 0.53, z + side * 1.14 + cz * 0.05, 0, cz * -0.12, cx * 0.12);
    }
  }

  // The floodlights (#1482): one on the west gable over the shutter, lighting the way between her barn and the parlour, and one under the south eaves
  // between the cow gates, tipped down over them, its beam as wide as a real LED flood's (about 120 degrees) so it takes in both gates' feet and the
  // collecting yard out to the middle where the pole stood. Each is a real light the yard sets after dark.
  const floods = [
    { ...ledFlood(P, m, westX - lapOut + 0.005, wh + 0.36, z, -Math.PI / 2, 0.35, p.ridge - 0.006), aim: new THREE.Vector3(x - 27, y0, z + 4), spread: 0.8 },
    { ...ledFlood(P, m, x - 7.05, 2.86, southZ + 0.015, 0, 0.75, wh), aim: new THREE.Vector3(x - 6.8, y0, southZ + 3.4), spread: 1.35 },
  ];
  shadeUndersides(P, m);
  P.group.userData.floods = floods.map((f) => ({ at: f.at, aim: f.aim, spread: f.spread }));

  // By the man's door: a pressure washer on a little frame with its hose coiled and its lance leaning on the wall, and teat-dip drums on a pallet.
  const wx0 = dx - 2.2;
  P.box(0.6, 0.06, 0.45, m.galv, wx0, 0.25, southZ + 0.55, 1);
  for (const e of [-1, 1]) P.tube(0.03, 0.25, m.galv, wx0 + e * 0.26, 0.12, southZ + 0.55, 'y', 0.03, 6);
  P.box(0.5, 0.4, 0.34, m.washer, wx0, 0.5, southZ + 0.55, 0.6); // the body
  P.box(0.52, 0.05, 0.38, m.dark, wx0, 0.72, southZ + 0.55, 0.3); // its lid, a little bigger than the body
  P.add(new THREE.TorusGeometry(0.2, 0.025, 6, 16), m.hose, wx0, 0.6, southZ + 0.34); // the hose, coiled on its front
  P.between([wx0 + 0.28, 0.7, southZ + 0.5], [wx0 + 0.42, 1.55, southZ + 0.1], 0.018, m.dark); // the lance
  const px = dx + 2.3;
  for (const dz of [-0.4, 0, 0.4]) P.box(1.3, 0.04, 0.12, m.timber, px, 0.12, southZ + 0.7 + dz, 0.6); // the pallet's boards
  for (const dxp of [-0.55, 0, 0.55]) P.box(0.1, 0.1, 1.0, m.timber, px + dxp, 0.05, southZ + 0.7, 0.4);
  for (const [ox, oz] of [[-0.33, -0.2], [0.33, -0.2], [0, 0.32]]) {
    P.tube(0.27, 0.8, m.drum, px + ox, 0.56, southZ + 0.7 + oz, 'y', 0.27, 16);
    P.tube(0.285, 0.06, m.dark, px + ox, 0.975, southZ + 0.7 + oz, 'y', 0.285, 16); // its lid, sunk a little into the drum
    P.add(new THREE.BoxGeometry(0.25, 0.18, 0.02), m.label, px + ox, 0.6, southZ + 0.7 + oz + 0.275); // the label (flat, on its front), the whole of it to a face
  }

  fixedBox?.(x, y0 + wh / 2, z, halfX, wh / 2 + 0.5, halfZ);
  return P.group;
}

/**
 * The collecting yard in front of the parlour (`c`: minX, maxX, minZ, maxZ, and `gap`, the opening in the rails on the west side: z and width): a scraped
 * concrete slab a little above the yard's with a kerb round it, galvanised rails on posts round the open sides, a channel along the parlour wall under a
 * grating where the muck is scraped to, a drain, a backing gate hung on overhead rails and parked at the back, and a hosepipe on a reel on the parlour wall.
 */
export function buildCollectingYard(
  c: { minX: number, maxX: number, maxZ: number, gap: { z: number, width: number } }, parlour: { outer: { maxZ: number } }, y0: number, m: DairyMaterials,
  { fixedBox }: DairyDeps = {},
): THREE.Group {
  const P = piece(y0, 'collectingYard');
  const nz = parlour.outer.maxZ; // the yard runs from the parlour's wall (a couple of metres north of the plan's rectangle) to its back
  const w = c.maxX - c.minX;
  const cx = (c.minX + c.maxX) / 2;
  const cz = (nz + c.maxZ) / 2;
  const kerb = 0.25;
  // The slab, a little over the yard's, with a kerb round the three open sides (one box each, meeting at the corners without overlapping), leaving the west gap.
  const channel = 0.75; // the strip along the parlour wall that is the muck channel
  P.box(w - 2 * kerb, 0.06, c.maxZ - kerb - nz - channel, m.scraped, cx, 0.045, (nz + channel + c.maxZ - kerb) / 2, 4);
  const gap0 = c.gap.z - c.gap.width / 2;
  const gap1 = c.gap.z + c.gap.width / 2;
  P.box(w, 0.16, kerb, m.scraped, cx, 0.1, c.maxZ - kerb / 2, 1);
  P.box(kerb, 0.16, c.maxZ - kerb - nz, m.scraped, c.maxX - kerb / 2, 0.1, (nz + c.maxZ - kerb) / 2, 1);
  P.box(kerb, 0.16, gap0 - nz, m.scraped, c.minX + kerb / 2, 0.1, (nz + gap0) / 2, 1);
  P.box(kerb, 0.16, c.maxZ - kerb - gap1, m.scraped, c.minX + kerb / 2, 0.1, (gap1 + c.maxZ - kerb) / 2, 1);
  // The rails: posts every 2.5 m with four rails between, on the east, south and the two stretches of the west side.
  const rails = (x0: number, z0: number, x1: number, z1: number, skipLast = false) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 2.5));
    for (let i = 0; i <= (skipLast ? n - 1 : n); i++) P.tube(0.055, 1.55, m.galv, x0 + ((x1 - x0) * i) / n, 0.78, z0 + ((z1 - z0) * i) / n, 'y', 0.055, 8);
    for (const ry of [0.35, 0.7, 1.05, 1.4]) P.between([x0, ry, z0], [x1, ry, z1], 0.027, m.galv, 8);
    fixedBox?.((x0 + x1) / 2, y0 + 0.8, (z0 + z1) / 2, Math.abs(x1 - x0) / 2 + 0.06, 0.8, Math.abs(z1 - z0) / 2 + 0.06);
  };
  rails(c.maxX - 0.15, nz + 0.2, c.maxX - 0.15, c.maxZ - 0.15, true); // (the corner's post is the south rail's)
  rails(c.minX + 0.15, c.maxZ - 0.15, c.maxX - 0.15, c.maxZ - 0.15);
  rails(c.minX + 0.15, nz + 0.2, c.minX + 0.15, gap0);
  rails(c.minX + 0.15, gap1, c.minX + 0.15, c.maxZ - 0.15, true);
  // The channel along the parlour wall: a dark wet trench the length of the yard, its floor 5 cm under the slab, under a grating of flat bars every 0.3 m.
  P.box(w - 2 * kerb, 0.02, channel, m.muck, cx, 0.02, nz + channel / 2, 1);
  for (let gx = c.minX + 0.5; gx < c.maxX - 0.4; gx += 0.3) P.box(0.04, 0.045, channel - 0.04, m.galv, gx, 0.098, nz + channel / 2, 0.3);
  P.box(w - 2 * kerb, 0.06, 0.05, m.galv, cx, 0.1, nz + 0.025, 0.5); // the grating's edge bars, along, a little taller than its bars
  P.box(w - 2 * kerb, 0.06, 0.05, m.galv, cx, 0.1, nz + channel - 0.025, 0.5);
  // A drain with its grating in the middle of the yard, where the slab falls to it.
  P.box(0.6, 0.03, 0.6, m.dark, cx - 4, 0.085, cz + 2, 1);
  for (let k = 0; k < 5; k++) P.box(0.05, 0.04, 0.64, m.galv, cx - 4.2 + k * 0.1, 0.105, cz + 2, 0.3);
  // The backing gate, hung from overhead rails along both sides on tall posts and parked 2.5 m from the back: a frame of rails with vertical bars.
  for (const [px, pz] of [[c.minX + 0.6, nz + 2], [c.minX + 0.6, c.maxZ - 0.6], [c.maxX - 0.6, nz + 2], [c.maxX - 0.6, c.maxZ - 0.6]]) P.tube(0.07, 2.6, m.galv, px, 1.3, pz, 'y', 0.07, 8);
  for (const px of [c.minX + 0.6, c.maxX - 0.6]) P.between([px, 2.55, nz + 2], [px, 2.55, c.maxZ - 0.6], 0.04, m.galv, 8);
  const gz = c.maxZ - 3;
  P.between([c.minX + 0.6, 1.25, gz], [c.maxX - 0.6, 1.25, gz], 0.035, m.galv, 8); // the top rail
  P.between([c.minX + 0.6, 0.7, gz], [c.maxX - 0.6, 0.7, gz], 0.03, m.galv, 8);
  P.between([c.minX + 0.6, 0.2, gz], [c.maxX - 0.6, 0.2, gz], 0.03, m.galv, 8);
  for (let bx = c.minX + 1.2; bx < c.maxX - 0.8; bx += 1.2) P.tube(0.016, 1.1, m.galv, bx, 0.72, gz, 'y', 0.016, 5);
  for (const px of [c.minX + 0.6, c.maxX - 0.6]) {
    P.between([px, 1.25, gz], [px, 2.55, gz], 0.03, m.galv, 6); // the hanger up to the overhead rail
    P.box(0.18, 0.12, 0.3, m.galv, px, 2.5, gz, 0.4); // its trolley
  }
  // The hosepipe on its reel on the parlour wall: a galvanised bracket, a green coil of hose and a length lying out across the concrete.
  const rx = cx + 6;
  const rz = nz + 0.02;
  P.box(0.5, 0.06, 0.2, m.galv, rx, 1.25, rz - 0.02, 0.5);
  P.add(new THREE.TorusGeometry(0.26, 0.04, 8, 20), m.hose, rx, 1.0, rz + 0.12);
  P.add(new THREE.TorusGeometry(0.2, 0.04, 8, 20), m.hose, rx, 1.0, rz + 0.17);
  P.add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), m.galv, rx, 1.0, rz + 0.1, 0, Math.PI / 2, 0); // the reel's hub
  const bends = [[rx + 0.2, 0.9, rz + 0.3], [rx + 0.6, 0.05, rz + 1.1], [rx + 1.8, 0.07, rz + 1.9], [rx + 3.2, 0.07, rz + 1.6], [rx + 4.1, 0.07, rz + 2.6]];
  for (let k = 0; k < bends.length - 1; k++) P.between(bends[k], bends[k + 1], 0.03, m.hose, 8);
  P.tube(0.04, 0.12, m.galv, rx + 4.1, 0.07, rz + 2.6, 'x', 0.04, 8); // the nozzle
  return P.group;
}

/**
 * The bulk milk tank's room (`r`: x, z, halfX, halfZ, wallHeight): a small block room with a lean-to roof of fibre-cement and a steel door open onto the
 * tanker's side (the south), a stainless horizontal tank on legs through the doorway with its manhole, agitator motor, dial and outlet valve, a milk
 * pipe in from the parlour, and outside by the door the pipe stub with a camlock coupling for the tanker's hose and a collection-point board.
 */
export function buildTankRoom(r: Omit<DairyBuilding, 'ridge'>, parlour: Pick<DairyBuilding, 'x' | 'halfX'>, y0: number, m: DairyMaterials, { fixedBox }: DairyDeps = {}): THREE.Group {
  const P = piece(y0, 'tankRoom');
  const { x, z, halfX, halfZ, wallHeight: wh } = r;
  const t = 0.25;
  const doorHalf = 0.62;
  const wall = (cx: number, cz: number, w: number, d: number, bottom = -0.3, top = wh) => {
    P.box(w, top - bottom, d, m.block, cx, (top + bottom) / 2, cz, 1.8);
    fixedBox?.(cx, y0 + (top + bottom) / 2, cz, w / 2, (top - bottom) / 2 + 0.3, d / 2);
  };
  P.box(halfX * 2 - 2 * t, 0.04, halfZ * 2 - 2 * t, m.scraped, x, 0.02, z, 3); // the floor, 4 cm up, flush with the doorway's step
  fixedBox?.(x, y0 + 0.02, z, halfX - t, 0.02, halfZ - t);
  wall(x, z - halfZ + t / 2, halfX * 2, t);
  wall(x - halfX + t / 2, z, t, halfZ * 2 - 2 * t);
  wall(x + halfX - t / 2, z, t, halfZ * 2 - 2 * t);
  const sz = z + halfZ - t / 2;
  wall(x - (halfX + doorHalf) / 2 - 0.0, sz, halfX - doorHalf, t); // the south wall either side of the door (the door is at the middle)
  wall(x + (halfX + doorHalf) / 2, sz, halfX - doorHalf, t);
  P.box(doorHalf * 2, wh - 2.15, t, m.block, x, 2.15 + (wh - 2.15) / 2, sz, 1.8); // over the door
  P.box(doorHalf * 2 + 0.4, 0.14, t + 0.12, m.scraped, x, 2.2, sz, 1); // the lintel
  for (const e of [-1, 1]) P.box(0.08, 2.15, t + 0.04, m.white, x + e * (doorHalf + 0.03), 1.07, sz, 0.5); // the frame, a centimetre proud of the jamb
  P.box(doorHalf * 2 + 0.3, 0.045, 0.55, m.scraped, x, 0.0225, sz + 0.35, 1.5); // the step, level with the floor (so there is nothing to catch a foot on)
  fixedBox?.(x, y0 + 0.0225, sz + 0.35, doorHalf + 0.15, 0.0225, 0.275);
  // The steel door, swung open against the wall on its east hinge: its leaf runs out from the south face.
  const leaf = P.box(0.06, 2.05, doorHalf * 2, m.door, x + doorHalf + 0.1, 1.04, sz + t / 2 + 0.02 + doorHalf, 1);
  leaf.rotation.y = 0;
  // Lean-to roof, high at the back (north): fibre-cement sheets over a fascia and a gutter on the front, a downpipe at the east corner.
  const rise = 0.5;
  const span = halfZ * 2 + 0.5;
  const roofLen = Math.hypot(span, rise);
  const sheet = P.sheet(halfX * 2 + 0.5, roofLen, m.cement, x, wh + rise / 2 + 0.05, z);
  sheet.rotation.x = Math.atan2(rise, span);
  P.box(halfX * 2 + 0.5, 0.18, 0.05, m.white, x, wh - 0.05, z + halfZ + 0.27, 0.6);
  P.box(halfX * 2 + 0.3, 0.1, 0.14, m.galv, x, wh - 0.22, z + halfZ + 0.33, 1);
  P.tube(0.04, wh - 0.35, m.galv, x + halfX - 0.1, (wh - 0.35) / 2, z + halfZ + 0.33, 'y', 0.04, 8);
  gable(P, m.block, x - halfX + 0.1, wh, z, halfZ * 2, 0.5, true); // the end walls rise to the roof's slope, high at the back
  gable(P, m.block, x + halfX - 0.1, wh, z, halfZ * 2, 0.5, true);

  // Inside: the stainless tank, lying along x on four legs, domed at both ends, set back so there is room to stand in the doorway.
  const tz = z - 0.45;
  const ty = 1.25;
  const tr = 0.78;
  const tank = P.tube(tr, 2.5, m.stainless, x - 0.4, ty, tz, 'x', tr, 24);
  void tank;
  for (const e of [-1, 1]) {
    const dome = P.add(new THREE.SphereGeometry(tr, 20, 10), m.stainless, x - 0.4 + e * 1.25, ty, tz);
    dome.scale.set(0.45, 1, 1);
  }
  // On four legs from the floor to a frame just under the tank's belly, and in two cradles shaped to its sides (#1200: the frame cut up into the
  // tank and nothing held its sides, so it read as perched).
  for (const [lx, lz] of [[-1.5, -0.45], [-1.5, 0.45], [0.7, -0.45], [0.7, 0.45]]) P.tube(0.05, 0.4, m.stainless, x + lx, 0.24, tz + lz, 'y', 0.05, 8); // standing on the floor
  P.box(2.8, 0.06, 1.2, m.galv, x - 0.4, ty - tr - 0.03, tz, 0.5); // the frame the legs stand on, its top at the tank's belly
  for (const cx of [-0.9, 0.9]) P.box(0.1, 0.14, 0.8, m.galv, x - 0.4 + cx, ty - tr + 0.05, tz, 0.5); // the cradles, into the frame and up round the belly
  P.tube(0.22, 0.12, m.stainless, x - 0.4, ty + tr + 0.05, tz, 'y', 0.22, 16); // the manhole's collar
  P.tube(0.2, 0.05, m.stainless, x - 0.4, ty + tr + 0.13, tz, 'y', 0.2, 16); // its lid
  P.box(0.04, 0.04, 0.3, m.galv, x - 0.4, ty + tr + 0.18, tz + 0.05, 0.3); // the handle
  P.box(0.36, 0.3, 0.32, m.green, x + 1.0, ty + 0.2, tz, 0.6); // the agitator motor on the east end
  P.tube(0.04, 0.4, m.galv, x + 0.85, ty + 0.2, tz, 'x', 0.04, 8);
  P.add(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 16), m.white, x - 0.4, ty + 0.2, tz + tr + 0.02, 0, Math.PI / 2, 0); // the temperature dial on the front
  P.add(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 16), m.dark, x - 0.4, ty + 0.2, tz + tr + 0.045, 0, Math.PI / 2, 0);
  // The outlet: a valve low at the front of the tank, a pipe along the inside of the south wall and out through it as the stub.
  const stubX = x + 1.4;
  const stubY = 0.95;
  P.between([x - 1.4, 0.82, tz + tr * 0.6], [x - 1.4, 0.55, sz - 0.5], 0.05, m.stainless, 8);
  P.between([x - 1.4, 0.55, sz - 0.5], [stubX, stubY, sz - 0.3], 0.05, m.stainless, 8);
  P.box(0.12, 0.1, 0.12, m.dark, x - 1.4, 0.62, tz + 0.55, 0.3); // the valve's handle
  // The milk line in from the parlour: a pipe through the west wall to the tank's top, with a bracket.
  const pipeY = 2.5;
  P.between([parlour.x + parlour.halfX - 0.1, pipeY, z], [x - halfX - 0.05, pipeY, z], 0.05, m.stainless, 8); // from inside the parlour's wall
  P.tube(0.08, 0.03, m.galv, parlour.x + parlour.halfX + 0.03, pipeY, z, 'x', 0.08, 12); // its collar on the parlour's wall
  P.between([x - halfX - 0.05, pipeY, z], [x - halfX + 0.5, pipeY, z], 0.05, m.stainless, 8);
  P.between([x - halfX + 0.5, pipeY, z], [x - 0.9, ty + tr, tz], 0.04, m.stainless, 8);
  P.box(0.08, pipeY - 0.03, 0.08, m.galv, (parlour.x + parlour.halfX + x - halfX) / 2, (pipeY - 0.03) / 2, z, 0.3); // its post, from the ground up under it
  // Outside, by the door: the pipe stub through the south wall with its camlock coupling and dust cap, and the collection point's board.
  P.between([stubX, stubY, sz], [stubX, stubY, sz + 0.55], 0.05, m.stainless, 10);
  P.tube(0.07, 0.1, m.galv, stubX, stubY, sz + 0.6, 'z', 0.07, 10); // the coupling
  P.tube(0.06, 0.06, m.dark, stubX, stubY, sz + 0.68, 'z', 0.06, 10); // the dust cap
  P.box(0.5, 0.32, 0.03, m.collect, x - 1.45, 1.6, sz + t / 2 + 0.02, 0.5); // the collection point's board, on the wall's outer face
  fixedBox?.(x - 0.4, y0 + ty, tz, 1.5, tr + 0.4, tr); // the tank
  return P.group;
}

/** One wall panel of the slurry store: which of the texture's panels it is (concrete.ts `PANEL_CELLS`), and whether it is that one seen the other way round. */
export interface StorePanel { cell: number; flip: boolean }

/** Deals `n` panels round the store: each of the texture's twelve once, then each once more the other way round, so all of a ring of 24 differ and no two that meet are the same. Pure. */
export function slurryPanels(n: number, random: () => number): StorePanel[] {
  const order = Array.from({ length: PANEL_CELLS.cols * PANEL_CELLS.rows }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j] ?? 0, order[i] ?? 0];
  }
  const out = Array.from({ length: n }, (_, i) => ({ cell: order[i % order.length] ?? 0, flip: Math.floor(i / order.length) % 2 === 1 }));
  const last = out[n - 1];
  if (n > 2 && last && last.cell === out[0]?.cell) last.cell = out[Math.floor(n / 2) + 1]?.cell ?? 0; // the ring's end meets its start
  return out;
}

/** Grows a geometry a quad at a time from corners given anticlockwise as seen from its face, each [x, y, z, nx, ny, nz, u, v]. */
function quads(): { quad(a: number[], b: number[], c: number[], d: number[]): void, geometry(): THREE.BufferGeometry } {
  const at: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  return {
    quad(a, b, c, d) {
      for (const p of [a, b, c, a, c, d]) {
        at.push(...p.slice(0, 3));
        nrm.push(...p.slice(3, 6));
        uv.push(...p.slice(6, 8));
      }
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return g;
    },
  };
}

/**
 * A profile of [radius, height] points swept about the y axis from angle `from` to `to` (0 is +z, a quarter turn +x) in `seg` steps, its edges sharp and
 * its round smooth. A profile going up the outside, in over the top and down the inside faces outwards. The texture goes round `tiles` times, a whole number
 * so a full ring meets itself, and from `v0` to `v1` along the profile.
 */
function sweptRing(profile: [number, number][], seg: number, tiles: number, [v0, v1]: [number, number], from = 0, to = Math.PI * 2): THREE.BufferGeometry {
  const G = quads();
  const whole = profile.reduce((s, [r, y], i) => (i ? s + Math.hypot(r - profile[i - 1][0], y - profile[i - 1][1]) : 0), 0);
  let along = 0;
  for (let p = 1; p < profile.length; p++) {
    const [r0, y0] = profile[p - 1];
    const [r1, y1] = profile[p];
    const len = Math.hypot(r1 - r0, y1 - y0);
    const nr = (y1 - y0) / len;
    const ny = (r0 - r1) / len;
    const corner = (a: number, r: number, y: number, v: number): number[] => [Math.sin(a) * r, y, Math.cos(a) * r, Math.sin(a) * nr, ny, Math.cos(a) * nr, ((a - from) / (to - from)) * tiles, v0 + ((v1 - v0) * v) / whole];
    for (let i = 0; i < seg; i++) {
      const a0 = from + ((to - from) * i) / seg;
      const a1 = from + ((to - from) * (i + 1)) / seg;
      G.quad(corner(a0, r0, y0, along), corner(a1, r0, y0, along), corner(a1, r1, y1, along + len), corner(a0, r1, y1, along + len));
    }
    along += len;
  }
  return G.geometry();
}

/** The store's wall, `r` in radius and `h` high: its panels edge to edge, the first one's middle facing +z, each with its edges turned in 3 cm to an upright joint 1.8 cm deep. */
function panelWall(r: number, h: number, panels: readonly StorePanel[]): THREE.BufferGeometry {
  const G = quads();
  const { cols, rows } = PANEL_CELLS;
  const turn = (Math.PI * 2) / panels.length;
  const edge = 0.03 / (turn * r); // the chamfer, as a share of the panel
  const inside = 0.008; // of a cell, kept off its edge so a neighbour's paint never bleeds in from far off
  const across = [0, edge, 0.25, 0.5, 0.75, 1 - edge, 1];
  panels.forEach(({ cell, flip }, i) => {
    const col = cell % cols;
    const row = Math.floor(cell / cols);
    const corner = (t: number, up: number, lean: number): number[] => {
      const a = (i - 0.5 + t) * turn;
      const rad = t === 0 || t === 1 ? r - 0.018 : r;
      const u = (col + inside + (flip ? 1 - t : t) * (1 - inside * 2)) / cols;
      const v = (rows - 1 - row + inside + up * (1 - inside * 2)) / rows;
      return [Math.sin(a) * rad, up * h, Math.cos(a) * rad, Math.sin(a + lean), 0, Math.cos(a + lean), u, v];
    };
    for (let k = 1; k < across.length; k++) {
      const [t0, t1] = [across[k - 1], across[k]];
      const lean = k === 1 ? -Math.atan(0.6) : k === across.length - 1 ? Math.atan(0.6) : 0; // the chamfers face into the joint
      G.quad(corner(t0, 0, lean), corner(t1, 0, lean), corner(t1, 1, lean), corner(t0, 1, lean));
    }
  });
  return G.geometry();
}

/** Pieces of a fitting as one mesh, in one material. */
const joined = (geos: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)));
/** Bolts as a geometry that joins with the rest of a fitting: they have no texture of their own, so they take one spot of it. */
function boltGeos(points: number[][], normal: number[] | number[][], size: number): THREE.BufferGeometry {
  const g = boltsMesh(points, normal, paletteMaterial('galvanised'), { size, washer: false }).geometry;
  const n = g.getAttribute('position').count;
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2).fill(0.3), 2));
  return g;
}
const boxAt = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** A disc or a length of pipe lying along z from `z0` to `z1`. */
const pipeAt = (r: number, y: number, z0: number, z1: number, seg = 20): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(r, r, z1 - z0, seg).rotateX(Math.PI / 2).translate(0, y, (z0 + z1) / 2);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); // laid on its side, so the texture's runs of rust still go down it
  return g;
};
/** The same standing up, from `y0` to `y1` at (x, z). */
const postAt = (r: number, x: number, z: number, y0: number, y1: number, seg = 8): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, y1 - y0, seg).translate(x, (y0 + y1) / 2, z);

/**
 * The ladder's safety cage and the ladder: two stiles from feet on the apron to 0.9 m over the lip, rungs every 0.3 m, brackets bolted to the wall, and
 * from 2.35 m up hoops 0.74 m across that start on one stile, go out round the climber's back and end on the other, open towards the wall, with five
 * upright straps joining them. `lz` is the ladder's plane, the wall behind it (-z) and the climber in front (+z).
 */
function storeLadder(P: Piece, steel: THREE.Material, lx: number, lz: number, wallZ: number, h: number): void {
  const half = 0.22;
  for (const e of [-1, 1]) {
    P.between([lx + e * half, 0.035, lz], [lx + e * half, h + 0.9, lz], 0.025, steel, 8).name = 'ladderStile';
    P.box(0.16, 0.012, 0.09, steel, lx + e * half, 0.034, lz + 0.022, 0.5); // its foot on the apron
    P.add(boltGeos([[-0.056, 0.04, 0.022], [0.056, 0.04, 0.022]], [0, 1, 0], 0.02), steel, lx + e * half, 0, lz).name = 'ladderFootBolts';
  }
  for (let ry = 0.4; ry < h + 0.8; ry += 0.3) P.between([lx - half, ry, lz], [lx + half, ry, lz], 0.016, steel, 6);
  const brackets: THREE.BufferGeometry[] = [];
  const bolts: number[][] = [];
  for (const ry of [0.6, 1.8, 3.0]) {
    for (const e of [-1, 1]) {
      const out = lz - wallZ;
      brackets.push(boxAt(0.05, 0.05, out + 0.03, e * half, ry, (out - 0.03) / 2)); // the arm, from in the wall to the stile
      brackets.push(boxAt(0.1, 0.18, 0.03, e * half, ry, 0)); // its plate
      for (const s of [-1, 1]) bolts.push([e * half, ry + s * 0.06, 0.015]);
    }
  }
  P.add(joined([...brackets, boltGeos(bolts, [0, 0, 1], 0.022)]), steel, lx, 0, wallZ).name = 'ladderBrackets';
  // The hoops: a circle through both stiles, its middle 0.3 m out from the ladder, taken the long way round.
  const middle = 0.3;
  const R = Math.hypot(half, middle);
  const end = Math.PI - Math.asin(half / R);
  const levels = [2.35, 3.05, 3.75, h + 0.75];
  const tabs: THREE.BufferGeometry[] = [];
  const hoopBolts: number[][] = [];
  const facing: number[][] = [];
  for (const y of levels) {
    P.add(sweptRing([[R, -0.025], [R, 0.025], [R - 0.006, 0.025], [R - 0.006, -0.025], [R, -0.025]], 20, 4, [0, 0.12], -end, end), steel, lx, y, lz + middle).name = 'ladderHoop';
    for (const e of [-1, 1]) {
      tabs.push(boxAt(0.006, 0.044, 0.044, e * (half + 0.024), y, 0)); // the hoop's end, turned flat against the stile's side and bolted through it
      hoopBolts.push([e * (half + 0.026), y, 0]);
      facing.push([e, 0, 0]);
    }
  }
  P.add(joined([...tabs, boltGeos(hoopBolts, facing, 0.018)]), steel, lx, 0, lz).name = 'ladderHoopBolts';
  const top = levels[levels.length - 1];
  const straps = [-2, -1, 0, 1, 2].map((a) => new THREE.BoxGeometry(0.04, top - levels[0] + 0.024, 0.005).translate(0, (top + levels[0]) / 2, R - 0.0075).rotateY(a)); // inside the hoops, let into them a millimetre
  P.add(joined(straps), steel, lx, 0, lz + middle).name = 'ladderStraps';
}

/**
 * The loading pipe, for the tanker's hose, in a frame whose wall is z = 0 with +z out of it, placed by `put`: a 170 mm galvanised pipe out of the wall
 * through a bolted flange, held by a bracket from the wall and a post from the apron, to a blue-painted gate valve between bolted flanges, its cast-iron handwheel on
 * the stem that rises through the valve's yoke, and a capped coupling at the end. `y` is the pipe's middle.
 */
function loadingPipe(put: (geo: THREE.BufferGeometry, mat: THREE.Material, name: string) => void, { steel, iron, blue }: Record<'steel' | 'iron' | 'blue', THREE.Material>, y: number, floor: number): void {
  const ring = (n: number, r: number, z: number): number[][] => boltCircle(n, r, 0.39).map(([bx, by]) => [bx, y + by, z]);
  /** A strap over the pipe at `z`, down to `foot` either side. */
  const strap = (z: number, foot: number): THREE.BufferGeometry[] => [
    new THREE.TorusGeometry(0.09, 0.009, 5, 10, Math.PI).translate(0, y, z), ...[-1, 1].map((e) => postAt(0.009, e * 0.09, z, foot, y, 5)),
  ];
  put(joined([
    pipeAt(0.17, y, -0.02, 0.02, 28), // the flange on the wall
    pipeAt(0.084, y, -0.05, 0.33),
    pipeAt(0.145, y, 0.322, 0.342, 24),
    pipeAt(0.145, y, 0.558, 0.578, 24),
    pipeAt(0.084, y, 0.56, 0.84),
    pipeAt(0.108, y, 0.8, 0.86), // the coupling
    boltGeos(ring(8, 0.133, 0.02), [0, 0, 1], 0.03),
    boltGeos(ring(8, 0.117, 0.578), [0, 0, 1], 0.024),
    boltGeos(ring(8, 0.117, 0.322), [0, 0, -1], 0.024),
    // The bracket off the wall, under the pipe: a bolted plate, an arm with a brace beneath, and a cradle up to the pipe with a strap over it.
    boxAt(0.16, 0.19, 0.03, 0, y - 0.285, 0),
    boltGeos([[-0.055, y - 0.27, 0.015], [0.055, y - 0.27, 0.015]], [0, 0, 1], 0.026),
    boxAt(0.05, 0.04, 0.28, 0, y - 0.225, 0.12),
    new THREE.BoxGeometry(0.03, 0.03, 0.25).rotateX(-0.5).translate(0, y - 0.285, 0.11),
    boxAt(0.22, 0.145, 0.04, 0, y - 0.144, 0.225),
    ...strap(0.225, y - 0.085),
    // The post on the apron under its outer end.
    postAt(0.03, 0, 0.69, floor, y - 0.09, 10),
    boxAt(0.22, 0.03, 0.06, 0, y - 0.092, 0.69),
    ...strap(0.69, y - 0.1),
    boxAt(0.2, 0.014, 0.16, 0, floor + 0.004, 0.69),
    boltGeos([[-0.07, floor + 0.011, 0.69], [0.07, floor + 0.011, 0.69]], [0, 1, 0], 0.024),
  ]), steel, 'loadingPipe');
  const wheel = y + 0.47;
  put(joined([
    pipeAt(0.142, y, 0.338, 0.362, 24),
    pipeAt(0.142, y, 0.538, 0.562, 24),
    new THREE.SphereGeometry(0.128, 14, 8).scale(1, 1, 0.8).translate(0, y, 0.45), // the body
    new THREE.CylinderGeometry(0.07, 0.085, 0.14, 12).translate(0, y + 0.13, 0.45), // the bonnet
    postAt(0.105, 0, 0.45, y + 0.19, y + 0.215, 18),
    pipeAt(0.1, y, 0.855, 0.88), // the cap on the coupling, dished inside its rim, with its lever arms
    new THREE.TorusGeometry(0.089, 0.011, 6, 20).translate(0, y, 0.88),
    pipeAt(0.03, y, 0.875, 0.892, 12),
    ...[-1, 1].map((e) => boxAt(0.032, 0.024, 0.11, e * 0.112, y, 0.835)),
  ]), blue, 'loadingValve');
  put(joined([
    boltGeos(boltCircle(6, 0.085).map(([bx, bz]) => [bx, y + 0.215, 0.45 + bz]), [0, 1, 0], 0.02),
    ...[-1, 1].map((e) => boxAt(0.022, 0.17, 0.034, e * 0.05, y + 0.295, 0.45)), // the yoke's two legs
    boxAt(0.13, 0.03, 0.044, 0, y + 0.385, 0.45),
    postAt(0.014, 0, 0.45, y + 0.18, wheel + 0.05), // the stem, from in the bonnet up through the yoke and the wheel's hub
  ]), iron, 'loadingValveStem');
  put(joined([
    new THREE.TorusGeometry(0.125, 0.013, 6, 20).rotateX(Math.PI / 2).translate(0, wheel, 0.45),
    postAt(0.03, 0, 0.45, wheel - 0.022, wheel + 0.022, 10),
    ...[0, 1].map((k) => new THREE.CylinderGeometry(0.009, 0.009, 0.25, 6).rotateZ(Math.PI / 2).rotateY((k * Math.PI) / 2 + 0.4).translate(0, wheel, 0.45)),
  ]), iron, 'handwheel');
}

/** A sign's board `w` by `h`, its back let into the wall at z = 0: the texture on its front, and the plain white of the texture's edge on its sides. */
function signBoard(w: number, h: number): THREE.BufferGeometry {
  const board = new THREE.BoxGeometry(w, h, 0.02).translate(0, 0, -0.002);
  const uv = board.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) if (i < 16 || i >= 20) uv.setXY(i, 0.01, 0.5);
  return board;
}

/**
 * The crust's disc, radius `r`, at y 0: `slurryCrustTexture` at 6 m a tile, with where it is wet and where it has dried pale laid over the whole of it once
 * as vertex colours, and a dark wet edge where it meets the wall.
 */
function crustDisc(r: number, random: () => number): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0.02, r, 72, 10).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const patches = Array.from({ length: 26 }, () => {
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random()) * r;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, reach: 1.1 + random() * 2.6, by: random() < 0.5 ? -0.42 : 0.34 };
  });
  const colours = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / 6, z / 6);
    let light = 1;
    for (const p of patches) light += p.by * Math.max(0, 1 - Math.hypot(x - p.x, z - p.z) / p.reach);
    if (Math.hypot(x, z) > r - 0.1) light *= 0.5;
    colours.fill(Math.min(1.45, Math.max(0.4, light)), i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return g;
}

/**
 * What grows round the store: grass, nettles and thistles in clumps where the apron's edge meets the ground, uneven and with gaps, and small tufts in the
 * corner at the plinth's foot, each rooted a few millimetres deeper than the last so two that touch never share a plane, and none where the ladder is climbed or the tanker's hose goes on.
 */
function storeWeeds(P: Piece, r: number, x: number, z: number): void {
  const random = streamFor('slurry store weeds');
  const grown: THREE.BufferGeometry[] = [];
  const grow = (kind: 'grass' | 'nettle' | 'thistle', a: number, out: number, y: number, scale: number): void => {
    const down = (grown.length % 8) * 0.004;
    grown.push(weedModel(kind, random).scale(scale, scale, scale).rotateY(random() * Math.PI * 2).translate(Math.sin(a) * out, y - down, Math.cos(a) * out));
  };
  for (let clump = 0; clump < 26; clump++) { // no docks: their flat leaves lie along the slab and each other
    const a = 0.3 + random() * (Math.PI * 2 - 0.9); // from past the ladder round to short of the pipe, as the tufts are
    const n = 1 + Math.floor(random() * 5);
    for (let i = 0; i < n; i++) grow('grass', a + (random() - 0.5) * 0.16, r + 3.2 + random() * 0.14, 0, 0.35 + random() * 0.5);
    if (random() < 0.4) grow(random() < 0.6 ? 'nettle' : 'thistle', a, r + 3.3, 0, 0.35 + random() * 0.25);
  }
  for (let i = 0; i < 32; i++) {
    const a = 0.25 + random() * (Math.PI * 2 - 0.8);
    grow('grass', a, r + 0.31 + random() * 0.05, 0.03, 0.2 + random() * 0.25);
  }
  P.add(joined(grown), weedMaterial('grass'), x, 0, z).name = 'storeWeeds'; // every kind is on the one page
}

/**
 * The slurry store (`s`: x, z, r, height): a round tank of precast concrete panels 3.6 m high, each panel its own, under a ring beam poured along the top, a
 * plinth and apron at its foot, a steel ladder up the outside with safety hoops round the climber, a danger sign fixed to the wall beside it, a valved
 * loading pipe out through the wall, and the dark crust of the slurry in the top.
 */
export function buildSlurryStore(s: { x: number, z: number, r: number, height: number }, y0: number, m: DairyMaterials, { fixedBox }: DairyDeps = {}): THREE.Group {
  const P = piece(y0, 'slurryStore');
  const { x, z, r, height: h } = s;
  const steel = paletteMaterial('galvanised', { wear: 0.6 });
  const panels = slurryPanels(Math.round((2 * Math.PI * r) / 2.4), streamFor('slurry store panels'));
  P.add(panelWall(r, h, panels), m.slurryWall, x, 0, z).name = 'storeWall';
  P.add(crustDisc(r - 0.02, streamFor('slurry crust patches')), m.slurryCrust, x, h - 0.45, z); // 0.45 m below the lip
  P.add(sweptRing([[r - 0.03, h - 0.07], [r + 0.06, h - 0.07], [r + 0.06, h + 0.13], [r + 0.03, h + 0.16], [r - 0.16, h + 0.16], [r - 0.19, h + 0.13], [r - 0.19, h - 0.07], [r - 0.03, h - 0.07]], 72, 9, [0.45, 0.85]), m.cast, x, 0, z).name = 'storeLip'; // the ring beam
  P.add(sweptRing([[r + 0.3, 0], [r + 0.255, 0.27], [r + 0.225, 0.3], [r - 0.04, 0.3]], 72, 9, CAST_BANDS.foot), m.cast, x, 0, z).name = 'storePlinth';
  // The apron, a slab of its own over the yard's: its top 1.5 cm above it with a turned edge down into the ground, so it ends at an edge you can see, on the concrete and on the grass.
  P.add(sweptRing([[r + 3.2, -0.05], [r + 3.2, 0.019], [r + 3.18, 0.03], [r + 0.2, 0.03]], 72, 12, CAST_BANDS.face), m.cast, x, 0, z).name = 'storeApron';
  // The bays it was poured in: a tarred joint between each, let into it all but 4 mm.
  const bays = 16;
  P.add(joined(Array.from({ length: bays }, (_, i) => boxAt(0.024, 0.02, 2.94, 0, 0.024, r + 1.71).rotateY(((i + 0.5) * Math.PI * 2) / bays))), m.muck, x, 0, z).name = 'storeApronJoints';
  // The ring beam's joints, one over each of the panels' own: a thin strip 4 mm proud right round it, drawn in to where its flats are at their middles.
  const flat = Math.cos(Math.PI / 72);
  const section = [[0.064, -0.074], [0.064, 0.132], [0.032, 0.164], [-0.162, 0.164], [-0.194, 0.132], [-0.194, -0.074]].map(([out, up]) => [(r + out) * flat, h + up] satisfies [number, number]);
  P.add(joined(panels.map((_, k) => {
    const a = ((k + 0.5) * Math.PI * 2) / panels.length;
    return sweptRing(section, 1, 1, [0, 1], a - 0.0007, a + 0.0007);
  })), m.muck, x, 0, z).name = 'storeLipJoints';
  storeWeeds(P, r, x, z);
  storeLadder(P, steel, x, z + r + 0.35, z + r, h); // on the south side
  /** Puts a fitting made in the wall's own frame (z = 0 its face, +z out) on the wall at angle `a` round from the ladder. */
  const onWall = (a: number) => (geo: THREE.BufferGeometry, mat: THREE.Material, name: string): void => {
    P.add(geo, mat, x + Math.sin(a) * r, 0, z + Math.cos(a) * r, a).name = name;
  };
  const sign = onWall(0.8 / r); // on the ladder's own panel, clear of its hoops
  sign(signBoard(0.6, 0.8).translate(0, 1.55, 0), m.danger, 'dangerSign');
  sign(boltGeos([-1, 1].flatMap((e) => [-1, 1].map((f) => [e * 0.284, 1.55 + f * 0.384, 0.008])), [0, 0, 1], 0.014), steel, 'dangerSignFixings');
  loadingPipe(onWall(-(2 * Math.PI) / panels.length), { steel, iron: paletteMaterial('castIron', { colour: 0x4a4d4d, wear: 0.4 }), blue: m.valve }, 0.7, 0.03); // out of the middle of the next panel to the west
  onWall(-(2 * Math.PI) / panels.length)(new THREE.PlaneGeometry(1.7, 2.1).rotateX(-Math.PI / 2).translate(0.1, 0.038, 1.45), m.spill, 'slurrySpill');
  // Colliders: a ring of boxes along the wall.
  const n = 16;
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    fixedBox?.(x + Math.cos(a) * r, y0 + h / 2, z + Math.sin(a) * r, (Math.PI * r) / n + 0.1, h / 2, 0.2, -a + Math.PI / 2);
  }
  return P.group;
}

/** The dairy's materials, for a sample. */
const sampleDairy = (): DairyMaterials => dairyMaterials(sampleRandom(), sampleMaterial());

/** What the dairy kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'The dairy farm',
  about: 'A small British dairy farm\'s yard, built from boxes and tubes: the milking parlour, collecting yard, bulk tank room and slurry store',
  helpers: {
    piece: 'a geometry bag the dairy\'s builders fill',
    slurryPanels: 'which of the texture\'s panels goes where round the slurry store',
  },
  pieces: [
    {
      name: 'dairyMaterials', about: 'The materials every dairy piece shares: block, fibre-cement, galvanised and stainless steel, scraped concrete, paint, rubber, signs',
      takes: 'random, the yard\'s concrete', sample: () => sideBySide(Object.values(sampleDairy()).map((m) => materialBall(m)), 0.05),
    },
    {
      name: 'buildParlour', about: 'The milking parlour: block and fibre-cement, high windows down both sides, cow gates, a roller shutter, an extractor fan and a pressure washer; its south side faces the collecting yard',
      takes: '{ x, z, halfX, halfZ, wallHeight, ridge }, ground y0, materials, { fixedBox }',
      sample: () => buildParlour({ x: 0, z: 0, halfX: 7, halfZ: 3, wallHeight: 3.2, ridge: 4.5 }, 0, sampleDairy(), { fixedBox: () => undefined }),
    },
    {
      name: 'buildCollectingYard', about: 'The collecting yard south of the parlour: a scraped slab with a kerb, galvanised rails, a muck channel, a backing gate and a hosepipe on a reel',
      takes: '{ minX, maxX, maxZ, gap }, { outer: { maxZ } } of the parlour, ground y0, materials, { fixedBox }',
      sample: () => buildCollectingYard({ minX: -7, maxX: 7, maxZ: 14, gap: { z: 10, width: 4 } }, { outer: { maxZ: 3.5 } }, 0, sampleDairy(), { fixedBox: () => undefined }),
    },
    {
      name: 'buildTankRoom', about: 'The bulk milk tank\'s block room with a lean-to roof, the stainless tank through its door and the tanker\'s pipe stub; its door faces south',
      takes: '{ x, z, halfX, halfZ, wallHeight }, { x, halfX } of the parlour, ground y0, materials, { fixedBox }',
      sample: () => buildTankRoom({ x: 0, z: 0, halfX: 2, halfZ: 2, wallHeight: 2.6 }, { x: -6, halfX: 4 }, 0, sampleDairy(), { fixedBox: () => undefined }),
    },
    {
      name: 'buildSlurryStore', about: 'The slurry store: a round tank of precast panels under a ring beam, a hooped steel ladder, a danger sign on its wall, a valved loading pipe and the dark crust inside',
      takes: '{ x, z, r, height }, ground y0, materials, { fixedBox }',
      sample: () => buildSlurryStore({ x: 0, z: 0, r: 9, height: 3.6 }, 0, sampleDairy(), { fixedBox: () => undefined }),
    },
  ],
};
