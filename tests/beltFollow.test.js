import { describe, it, expect, beforeAll, vi } from 'vitest';
import { cars, sit } from './helpers/beltWorn.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { dress } from './helpers/clothesThrough.js';
import { countBuilt } from './helpers/countBuilt.js';

// A girl's worn belt costs nothing while she sits still (#1781): it is laid once, followed into the buffers it has when she moves
// against the seat by more than the tolerance, and laid afresh only when the belt is done up again.

describe('a worn belt as she sits', () => {
  let rig;
  let model;
  let belt;
  let web;
  let WornBelt;
  let fitGirlsBelts;
  const tolerance = 0.002;
  let worn = true;
  let asked = 0;
  const q = () => ({
    model,
    belts: { p: { followTolerance: tolerance }, worn: () => (asked++, { left: worn }) },
  });
  const frames = (n, girlIn) => {
    for (let i = 0; i < n; i++) {
      model.updateMatrixWorld(true);
      fitGirlsBelts(q(), girlIn);
    }
  };

  beforeAll(async () => {
    [{ model }] = await cars();
    const { OUTFITS } = await import('../src/npc/outfit.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    const { poseUtvBelts } = await import('../src/vehicle/utvModel.js');
    ({ WornBelt } = await import('../src/vehicle/detail/belts.js'));
    ({ fitGirlsBelts } = await import('../src/npc/beltSurface.js'));
    [{ rig }] = await buildAllGirls({ paint: true, only: 'amy' });
    await dress(rig, OUTFITS[CHARACTERS.find((c) => c.id === 'amy').params.outfit], 'polo');
    await sit(rig, model, 'left');
    poseUtvBelts(model, { left: true });
    belt = model.getObjectByName('belt_left');
    web = belt.getObjectByName('beltWorn');
    belt.userData.fittedTo = null;
    belt.userData.follow = null;
  }, 60000);

  it('is made once for a girl sat still 100 frames, and drawn again in place only once she moves past the tolerance', () => {
    const made = vi.spyOn(WornBelt.prototype, 'geometry');
    const write = vi.spyOn(WornBelt.prototype, 'write');
    const girlIn = { left: { rig, outfit: {} } };
    const seatShape = web.geometry;
    frames(100, girlIn);
    expect(made).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(1); // the one write that made it
    const geometry = web.geometry;
    const array = geometry.attributes.position.array;
    const before = [...array];

    // Under the tolerance: a thousandth of a radian at her spine moves the belt by well under 2 mm.
    rig.bones.Spine.rotation.x += 0.001;
    frames(1, girlIn);
    expect(write).toHaveBeenCalledTimes(1);

    // Past it: she leans forward.
    rig.bones.Spine.rotation.x += 0.08;
    frames(1, girlIn);
    expect(write).toHaveBeenCalledTimes(2);
    expect(made).toHaveBeenCalledTimes(1);
    expect(web.geometry).toBe(geometry);
    expect(web.geometry.attributes.position.array).toBe(array);
    expect([...array]).not.toEqual(before);
    frames(20, girlIn);
    expect(write).toHaveBeenCalledTimes(2); // and still again

    // Undone, the seat's own shape, the one it had before she was belted in, with nothing built (#1801); done up again, laid over her afresh.
    worn = false;
    const built = countBuilt(() => frames(1, girlIn));
    expect(belt.userData.fittedTo).toBeNull();
    expect(built).toEqual([]);
    expect(web.geometry).toBe(seatShape);
    worn = true;
    for (let i = 0; i < 1000 && !made.mock.calls[1]; i++) frames(1, girlIn); // laid a few milliseconds a frame (#1818)
    expect(made).toHaveBeenCalledTimes(2);
    expect(belt.userData.fittedTo.rig).toBe(rig);
    rig.bones.Spine.rotation.x -= 0.081;
    made.mockRestore();
    write.mockRestore();
  }, 60000);

  it('does nothing for a seat with nobody belted in it', () => {
    belt.userData.fittedTo = null;
    belt.userData.follow = null;
    const geometry = web.geometry;
    const made = vi.spyOn(WornBelt.prototype, 'geometry');
    asked = 0;
    frames(100, {});
    expect(asked).toBe(0); // not even whose belt is on
    expect(made).not.toHaveBeenCalled();
    expect(web.geometry).toBe(geometry);
    made.mockRestore();
  });

  it('has the normals three.js would give it', () => {
    const geo = web.geometry.clone();
    const ours = [...geo.attributes.normal.array];
    geo.deleteAttribute('normal');
    geo.computeVertexNormals();
    expect(ours.length).toBeGreaterThan(100);
    expect(Math.max(...ours.map((n, i) => Math.abs(n - geo.attributes.normal.array[i])))).toBeLessThan(1e-5);
  });

  it('smooths the webbing through its anchors exactly as three.js\'s curve does', async () => {
    const THREE = await import('three');
    const { curvePoint } = await import('../src/vehicle/detail/belts.js');
    const pts = Array.from({ length: 7 }, (_, i) => new THREE.Vector3(Math.sin(i) * 0.3, i * 0.1, Math.cos(i * 1.3) * 0.2));
    pts.push(pts[6].clone()); // a repeated point, the short-span case
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const ours = new THREE.Vector3();
    for (let k = 0; k <= 70; k++) expect(curvePoint(pts, k / 70, ours).toArray()).toEqual(curve.getPoint(k / 70).toArray());
  });
});
