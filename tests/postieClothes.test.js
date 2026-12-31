import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { loadCompanionGltf } from './helpers/girlModels.js';
import { measureOutfit } from './helpers/clothesThrough.js';

// Bev's uniform on her (#1553): as matt as the girls' clothes, nothing left of the model's jeans round her bare legs, a zipped waterproof and a zipped
// fleece of her own with the post's horn on them, and neither coming through what is under it.

const DRY = { temperature: 20, rain: 0 };
const COOL = { temperature: 10, rain: 0 };
const COLD = { temperature: 2, rain: 0 };

let gltf;
let PostieFigure;
let outfits;
let postieOutfit;
beforeAll(async () => {
  gltf = await loadCompanionGltf({ paint: true });
  ({ PostieFigure } = await import('../src/visitors/postieView.ts'));
  ({ postieOutfit } = await import('../src/world/postRound.ts'));
  outfits = await import('../src/npc/outfit.ts');
}, 60000);

function bevIn(weather) {
  const bev = new PostieFigure(gltf, new THREE.Scene());
  bev.dress(weather);
  bev.rig.root.updateMatrixWorld(true);
  return bev;
}
const meshes = (rig) => {
  const out = new Map();
  rig.root.traverse((o) => { if (o.isMesh) out.set(o.name, o); });
  return out;
};

describe('Bev\'s uniform (#1553)', () => {
  it('is as matt as Amy\'s clothes, in the polo, the fleece and the jacket', async () => {
    const { CharacterRig } = await import('../src/npc/characterRig.ts');
    const amy = new CharacterRig(gltf, 1.7);
    outfits.applyOutfit(amy, outfits.OUTFITS.farmPolo);
    outfits.refitOutfit(amy, outfits.OUTFITS.farmPolo);
    const hers = meshes(amy);
    for (const weather of [DRY, COOL, COLD]) {
      const on = meshes(bevIn(weather).rig);
      for (const name of ['Woman', 'polo', 'shorts']) {
        for (const key of ['roughness', 'metalness', 'envMapIntensity']) expect(on.get(name).material[key], `${name}'s ${key}`).toBe(hers.get(name).material[key]);
      }
      for (const name of ['coat', 'coatPlacket', 'coatPockets', 'coatCollar', 'jumper', 'jumperCollar']) {
        const m = on.get(name);
        if (!m) continue;
        expect(m.material.metalness, name).toBe(0);
        // The zip's tapes are the one thing on it with less, and hers are no shinier than her skin is.
        expect(m.material.roughness, name).toBeGreaterThanOrEqual(name === 'coatPlacket' ? 0.75 : 0.85);
      }
    }
  });

  it('draws nothing of her bare legs below her boots\' tops, where the model\'s jeans had their hems', () => {
    const { rig } = bevIn(DRY);
    const body = outfits.bodyMesh(rig);
    const { index } = body.geometry;
    const at = (name) => rig.bones[name].getWorldPosition(new THREE.Vector3());
    const p = new THREE.Vector3();
    for (const side of ['Left', 'Right']) {
      const knee = at(`${side}Leg`);
      const shin = at(`${side}Foot`).sub(knee);
      const boot = rig.root.getObjectByName(`${side.toLowerCase()}Boot`);
      const top = new THREE.Box3().setFromObject(boot).max.y;
      let lowest = Infinity;
      for (let i = 0; i < Math.min(index.count, body.geometry.drawRange.count); i++) {
        body.getVertexPosition(index.getX(i), p).applyMatrix4(body.matrixWorld);
        const along = p.clone().sub(knee).dot(shin) / shin.lengthSq();
        const off = p.clone().sub(knee).addScaledVector(shin, -along).length();
        if (along > 0.1 && along < 1.4 && off < 0.09) lowest = Math.min(lowest, p.y);
      }
      expect(lowest, `${side} leg stops inside its boot`).toBeLessThan(top);
      expect(lowest, `${side} leg's hem at her ankle is not drawn`).toBeGreaterThan(knee.y + shin.y * 0.8);
    }
    // And no other garment of hers reaches down there.
    for (const [name, m] of meshes(rig)) {
      if (!m.isSkinnedMesh || name === body.name) continue;
      m.computeBoundingBox();
      expect(m.boundingBox.clone().applyMatrix4(m.matrixWorld).min.y, name).toBeGreaterThan(at('LeftLeg').y);
    }
  });

  it('zips the jacket and the fleece up the front, each with a stand collar, pockets and the post\'s horn, and no hood', () => {
    for (const [weather, name] of [[COLD, 'coat'], [COOL, 'jumper']]) {
      const on = meshes(bevIn(weather).rig);
      for (const part of ['', 'Placket', 'Collar', 'Pockets', 'Logo']) expect(on.has(`${name}${part}`), `${name}${part}`).toBe(true);
      expect(on.has('coatHood')).toBe(false);
    }
    expect(meshes(bevIn(DRY).rig).has('poloLogo')).toBe(true);
    expect(postieOutfit(DRY).outfit.logo.horn).toBe(true);
  });

  it('has no slit up the hem of either, her shorts showing in it', async () => {
    const { buildTop, WATERPROOF, FLEECE } = await import('../src/npc/polo.ts');
    const { openEdges } = await import('../src/npc/garmentMesh.ts');
    const { rig } = bevIn(DRY);
    const data = outfits.bodyData(rig, outfits.bodyMesh(rig));
    for (const cut of [WATERPROOF, FLEECE]) {
      const { shell } = buildTop(data, { ...cut, hemBand: 0, lips: [] }); // the skirt alone, without its turned-up hem's own edges
      const top = data.waist - cut.hemDrop;
      const slits = openEdges(shell).map((e) => e.map((i) => shell.verts[i].rest)).filter(([a, b]) => Math.min(a[1], b[1]) < top - 0.005 && Math.abs(a[1] - b[1]) > Math.max(0.002, Math.hypot(a[0] - b[0], a[2] - b[2])));
      expect(slits.map((s) => s.map((p) => p.map((x) => x.toFixed(4)).join(' ')).join(' > ')), String(cut.skirt)).toEqual([]);
    }
  });

  for (const [name, weather] of [['jumper', COOL], ['coat', COLD]]) {
    it(`lies outside what is under it, however she stands or sits: ${name === 'coat' ? 'the jacket' : 'the fleece'}`, async () => {
      const { rig } = bevIn(weather);
      const { jumper, coat, ...base } = postieOutfit(weather).outfit;
      const fails = await measureOutfit(rig, { ...base, fleece: true, waterproof: true }, name);
      expect(jumper ?? coat).toBeTruthy();
      expect(fails, fails.join('\n')).toEqual([]);
    }, 60000);
  }
});

// What was left over from #1553, found once it was in the game.
describe('Bev\'s uniform and her satchel, put right', () => {
  const WEATHERS = [['polo', DRY], ['fleece', COOL], ['waterproof', COLD]];
  /** Every point of a mesh as she stands, in her own frame (x her left, y up, z her front). */
  const points = (rig, mesh) => {
    const out = [];
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      out.push(rig.root.worldToLocal(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)));
    }
    return out;
  };

  it('has no slit up the hem of the girls\' wax jacket, or of any top cut from it', async () => {
    const polo = await import('../src/npc/polo.ts');
    const { openEdges } = await import('../src/npc/garmentMesh.ts');
    const { CharacterRig } = await import('../src/npc/characterRig.ts');
    const { shapeFigure } = await import('../src/npc/figure.ts');
    const { figureOf } = await import('../src/npc/figures.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    const { ROLES } = await import('../src/npc/roles.ts');
    const hers = ['COAT', 'COAT_OVER_CARDIGAN', 'COAT_OVER_GILET', 'GILET'];
    const worn = { amy: hers, jess: hers, neighbour: ['COAT'], tuner: ['SOFTSHELL'], mover: ['WORK_JACKET'] };
    for (const [who, cuts] of Object.entries(worn)) {
      // Each at her own height, in what she wears: at 1.7 m Jess's coat has no slit.
      const girl = CHARACTERS.find((c) => c.id === who);
      const rig = new CharacterRig(gltf, girl ? girl.params.height : ROLES[who].height);
      if (girl) shapeFigure(rig, figureOf(who, 'natural'));
      outfits.applyOutfit(rig, outfits.OUTFITS.farmPolo);
      const data = outfits.bodyData(rig, outfits.bodyMesh(rig));
      for (const name of cuts) {
        const cut = polo[name];
        const { shell } = polo.buildTop(data, { ...cut, hemBand: 0, lips: [] });
        const top = data.waist - cut.hemDrop;
        const slits = openEdges(shell).map((e) => e.map((i) => shell.verts[i].rest)).filter(([a, b]) => Math.min(a[1], b[1]) < top - 0.005 && Math.abs(a[1] - b[1]) > 0.01 && Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.001); // straight down, as the skirt's columns are, not its hem's own waver
        expect(slits.map((s) => s.map((p) => p.map((x) => x.toFixed(4)).join(' ')).join(' > ')), `${who}'s ${name}`).toEqual([]);
      }
    }
  }, 60000);

  it('has no crack along the foot of her shorts\' waistband for her red polo to show through as she squats, and the polo\'s tail ends inside the band (#1562)', async () => {
    const { buildShorts, SHORTS } = await import('../src/npc/shorts.ts');
    const { openEdges } = await import('../src/npc/garmentMesh.ts');
    const { rig } = bevIn(DRY);
    const { shell } = buildShorts(outfits.bodyData(rig, outfits.bodyMesh(rig)));
    const seam = shell.verts.filter((v) => v.edge === 'band' && !v.apart);
    const off = (a, b) => Math.hypot(...a.bind.map((x, k) => x - b.bind[k]));
    // The two sides of the line have points of their own there: where they stand apart, triangles join them.
    const parted = (v) => Math.min(...seam.filter((o) => !!o.outside !== !!v.outside).map((o) => off(o, v)));
    expect(seam.filter((v) => parted(v) > 0.0005).length).toBeGreaterThan(5); // they do part, across her back
    const cracks = openEdges(shell).map((e) => e.map((i) => shell.verts[i])).filter((e) => e.every((v) => v.edge === 'band' && !v.apart) && e.some((v) => parted(v) > 2e-5));
    expect(cracks.map((e) => e.map((v) => v.rest.map((x) => x.toFixed(3)).join(' ')).join(' > '))).toEqual([]);
    for (const [, weather] of WEATHERS) expect(postieOutfit(weather).outfit.poloCut.hemDrop).toBeLessThan(SHORTS.band - 0.01);
  });

  it('runs the hem band of the mover\'s work jacket and her own waterproof level round them, with no lump over a hip (#1562)', async () => {
    const polo = await import('../src/npc/polo.ts');
    const { CharacterRig } = await import('../src/npc/characterRig.ts');
    const { ROLES } = await import('../src/npc/roles.ts');
    const { POSTIE } = await import('../src/world/postRound.ts');
    for (const [cut, height] of [['WORK_JACKET', ROLES.mover.height], ['WATERPROOF', POSTIE.height]]) {
      const rig = new CharacterRig(gltf, height);
      outfits.applyOutfit(rig, outfits.OUTFITS.farmPolo);
      const data = outfits.bodyData(rig, outfits.bodyMesh(rig));
      const { shell } = polo.buildTop(data, polo[cut]);
      const arm = (v) => v.weights.reduce((s, [b, w]) => s + (/Arm|Hand/.test(data.boneNames[b]) ? w : 0), 0);
      const top = shell.verts.filter((v) => v.edge === 'hemBand' && !v.apart && arm(v) < 0.5).map((v) => v.rest[1]);
      expect(top.length, cut).toBeGreaterThan(50);
      expect(Math.max(...top) - Math.min(...top), cut).toBeLessThan(0.003); // it was 17 mm, all at her right hip
    }
  });

  it('hides the hem of what is under a coat with a level band, which came through beside the mover\'s cuffs (#1562)', async () => {
    const { buildTop, hiddenUnder, WORK_JACKET, JUMPER } = await import('../src/npc/polo.ts');
    const { rig } = bevIn(DRY);
    const data = outfits.bodyData(rig, outfits.bodyMesh(rig));
    const jumper = buildTop(data, JUMPER).shell;
    const jacket = buildTop(data, WORK_JACKET).shell;
    const hem = jumper.verts.flatMap((v, i) => (v.edge === 'hem' ? [i] : []));
    const gone = (options) => { const flags = hiddenUnder(jumper, jacket, options); return hem.filter((i) => flags[i]).length / hem.length; };
    expect(gone({})).toBe(0);
    expect(gone({ seams: ['cuffBand', 'hemBand'], hems: true })).toBeGreaterThan(0.5);
  });

  it('closes that crack in dungarees without turning the way their cloth faces (#1562)', async () => {
    const { buildDungarees } = await import('../src/npc/dungarees.ts');
    const { buildTop, POLO } = await import('../src/npc/polo.ts');
    const { smoothNormals } = await import('../src/npc/garmentMesh.ts');
    const { rig } = bevIn(DRY);
    const data = outfits.bodyData(rig, outfits.bodyMesh(rig));
    const band = new Set(); // the points on that line, whose mark is taken off them once the dungarees are built
    const { shell } = buildDungarees(data, { top: buildTop(data, POLO).shell, clear: (mesh) => mesh.verts.forEach((v) => v.edge === 'band' && band.add(v)) });
    const across = (tri) => tri.every((i) => band.has(shell.verts[i])) && new Set(tri.map((i) => !!shell.verts[i].outside)).size === 2;
    expect(shell.tris.filter(across).length).toBeGreaterThan(20);
    const without = smoothNormals({ ...shell, tris: shell.tris.filter((tri) => !across(tri)) });
    const turned = shell.verts.filter((v, i) => band.has(v) && shell.normals[i].some((x, k) => Math.abs(x - without[i][k]) > 1e-6));
    expect(turned.length).toBe(0);
  });

  it('stands her collar as high on one side as the other', () => {
    for (const [name, weather] of WEATHERS) {
      const { rig } = bevIn(weather);
      const mesh = rig.root.getObjectByName({ polo: 'poloCollar', fleece: 'jumperCollar', waterproof: 'coatCollar' }[name]);
      const neck = rig.root.worldToLocal(rig.bones.Neck.getWorldPosition(new THREE.Vector3()));
      const top = {};
      for (const p of points(rig, mesh)) {
        const bin = Math.round((Math.atan2(p.x - neck.x, p.z - neck.z) * 180) / Math.PI / 20) * 20;
        top[bin] = Math.max(top[bin] ?? -Infinity, p.y);
      }
      // By her neck's own middle, and her chest's is a little off it, so not to the millimetre: it was 11 mm on the polo and 9 mm on the other two.
      for (const a of [40, 60, 80, 100, 120]) expect(Math.abs(top[a] - top[-a]), `${name}, ${a} degrees round`).toBeLessThan(0.0065);
    }
  });

  it('keeps the post\'s horn clear of the satchel\'s strap on every layer', () => {
    for (const [name, weather] of WEATHERS) {
      const bev = bevIn(weather);
      const horn = points(bev.rig, bev.rig.root.getObjectByName({ polo: 'poloLogo', fleece: 'jumperLogo', waterproof: 'coatLogo' }[name]));
      const strap = points(bev.rig, bev.satchel.getObjectByName('strap'));
      const box = new THREE.Box3().setFromPoints(horn);
      const middle = box.getCenter(new THREE.Vector3());
      const radius = (box.max.x - box.min.x) / 2;
      // Seen from in front, each corner of the strap and the run between them.
      let nearest = Infinity;
      for (let i = 0; i + 4 < strap.length; i++) {
        for (let k = 0; k <= 4; k++) {
          const p = strap[i].clone().lerp(strap[i + 4], k / 4);
          nearest = Math.min(nearest, Math.hypot(p.x - middle.x, p.y - middle.y));
        }
      }
      expect(nearest - radius, name).toBeGreaterThan(0.01);
    }
  });

  it('is dressed again with nothing made but the strap itself, on a material of its own', () => {
    const { bev, made } = (() => {
      const bev = bevIn(COLD);
      let made = 0;
      Object.defineProperty(Object.prototype, 'isBufferGeometry', { // as the smoke test counts what is built in play (tools/builtInPlay.mjs)
        configurable: true,
        get: () => undefined,
        set(value) { made++; Object.defineProperty(this, 'isBufferGeometry', { value, writable: true, enumerable: true, configurable: true }); },
      });
      try { bev.fitStrap(); } finally { delete Object.prototype.isBufferGeometry; }
      return { bev, made };
    })();
    expect(made).toBe(1);
    // The snow coat goes on a material by what isn't skinned: one the strap shared with the bag gave it a shader nothing had prepared.
    const strap = bev.satchel.getObjectByName('strap');
    bev.rig.root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) expect(o.material, o.name).not.toBe(strap.material); });
  });

  it('hangs the bag down by her hip all through the squat, its strap still joined to it and on her shoulder', () => {
    for (const [name, weather] of WEATHERS) {
      const bev = bevIn(weather);
      const { rig } = bev;
      const van = { object: new THREE.Group(), seat: new THREE.Group() };
      const at = (o) => rig.root.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
      const bag = bev.satchel.getObjectByName('bag') ?? rig.root.getObjectByName('bag');
      for (let k = 0; k <= 1.0001; k += 0.1) {
        const driver = { mode: 'foot', action: { kind: 'putDown', k }, x: 0, z: 0, heading: 0.6, walking: false, carrying: true };
        const visit = { driver, drive: { yaw: 0 }, doors: { driver: 0, back: 0 }, waving: 0, postParams: { waveSeconds: 1 } };
        bev.place(visit, van, () => 0);
        rig.update(0.05);
        bev.afterRig(visit);
        rig.root.updateMatrixWorld(true);
        rig.root.getObjectByName('polo').skeleton.update();
        const say = `${name}, ${k.toFixed(1)} of the way`;
        const off = at(bag).sub(at(rig.bones.Hips));
        expect(off.x, `${say}: at her right`).toBeLessThan(-0.14);
        expect(Math.abs(off.z), `${say}: beside her, not behind`).toBeLessThan(0.08);
        expect(Math.abs(off.y + 0.04), `${say}: as high as her hip`).toBeLessThan(0.04);
        const up = new THREE.Vector3(0, 1, 0).transformDirection(bag.matrixWorld);
        expect(up.y, `${say}: upright`).toBeGreaterThan(0.95);
        // Both ends of the strap at the ring on top of it, and its top on her shoulder.
        const ring = bag.localToWorld(new THREE.Vector3(0.01, 0.13, 0));
        rig.root.worldToLocal(ring);
        const strap = points(rig, bev.satchel.getObjectByName('strap'));
        const mean = (list) => list.reduce((s, q) => s.add(q), new THREE.Vector3()).divideScalar(list.length);
        for (const end of [strap.slice(0, 4), strap.slice(-4)]) expect(mean(end).distanceTo(ring), `${say}: the strap on the bag`).toBeLessThan(0.02);
        const shoulder = at(rig.bones.LeftArm);
        expect(Math.min(...strap.map((q) => q.distanceTo(shoulder))), `${say}: and on her shoulder`).toBeLessThan(0.14);
        // No gap in it, however she bends: each stretch between two points stays about as long as she stands with.
        for (let i = 0; i + 4 < strap.length; i += 4) expect(mean(strap.slice(i, i + 4)).distanceTo(mean(strap.slice(i + 4, i + 8))), `${say}: whole at ${i / 4}`).toBeLessThan(0.12);
      }
    }
  }, 60000);

  it('laces her boots up the front', () => {
    const on = meshes(bevIn(DRY).rig);
    for (const side of ['left', 'right']) {
      const boot = new THREE.Box3().setFromObject(on.get(`${side}Boot`));
      const laces = new THREE.Box3().setFromObject(on.get(`${side}BootLaces`));
      expect(laces.max.y, side).toBeLessThan(boot.max.y + 0.005);
      expect(laces.max.y - laces.min.y, side).toBeGreaterThan(0.05);
      expect(laces.max.z, side).toBeGreaterThan(boot.max.z - 0.03);
    }
    const [left, right] = ['left', 'right'].map((side) => on.get(`${side}BootLaces`));
    expect(left.geometry.attributes.position.count, 'both laced alike').toBe(right.geometry.attributes.position.count);
  });

  it('holds her free arm out over the bag, not through it', () => {
    for (const [name, weather] of WEATHERS) {
      const bev = bevIn(weather);
      const { rig } = bev;
      const van = { object: new THREE.Group(), seat: new THREE.Group() };
      const driver = { mode: 'foot', action: null, x: 0, z: 0, heading: 0, walking: false, carrying: false };
      const visit = { driver, drive: { yaw: 0 }, doors: { driver: 0, back: 0 }, waving: 0, postParams: { waveSeconds: 1 } };
      for (let i = 0; i < 90; i++) {
        bev.place(visit, van, () => 0);
        rig.update(1 / 60);
      }
      rig.root.updateMatrixWorld(true);
      const body = outfits.bodyMesh(rig);
      body.skeleton.update();
      const { index } = body.geometry;
      let inside = 0;
      for (let i = 0; i < Math.min(index.count, body.geometry.drawRange.count); i++) {
        const p = bev.bag.worldToLocal(body.getVertexPosition(index.getX(i), new THREE.Vector3()).applyMatrix4(body.matrixWorld));
        // The outer half of it, where her arm goes by (her hip is against the other).
        if (p.x < 0 && p.x > -0.035 && Math.abs(p.y) < 0.1 && Math.abs(p.z) < 0.13) inside++;
      }
      expect(inside, name).toBe(0);
    }
  });
});

describe('the vehicle mover\'s coat', () => {
  it('is a matt work jacket with no horn or hood, and nobody else has a bright one in shiny wax', async () => {
    const { ROLES, RolesToday } = await import('../src/npc/roles.ts');
    const { CharacterRig } = await import('../src/npc/characterRig.ts');
    const { outfit, wears } = new RolesToday(3, 2, () => ({ peak: 2, rain: 0 })).dress('mover');
    const rig = new CharacterRig(gltf, ROLES.mover.height);
    outfits.applyOutfit(rig, outfit);
    const on = meshes(rig);
    expect(on.get('coat').material.roughness).toBeGreaterThanOrEqual(0.85);
    expect(on.get('coatCollar').material.roughness).toBeGreaterThanOrEqual(0.85);
    expect(on.has('coatLogo') || on.has('coatHood') || on.has('hoodDown')).toBe(false);
    expect(wears.join()).toMatch(/hi-vis orange work jacket/);
    for (const [id, role] of Object.entries(ROLES)) {
      if (role.uniform || role.workJacket) continue;
      for (const coat of role.coats) expect(Math.max(...new THREE.Color(coat).convertLinearToSRGB().toArray()), `${id}'s ${coat}`).toBeLessThan(0.4);
    }
  });
});
