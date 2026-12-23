import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { tinLevel, TIN_STEPS, ledgerText, Market } from '../src/farm/classifieds.ts';

// The tin's label and its money are drawn on canvases; there is none in node, so stand one in, counting each made (a gradient asked of it is a
// stand-in too, #1390).
let canvasesMade = 0;
vi.stubGlobal('document', {
  createElement: () => {
    canvasesMade++;
    return { width: 0, height: 0, getContext: () => new Proxy({ fillRect() {}, beginPath() {}, roundRect() {}, fill() {}, stroke() {}, strokeRect() {}, fillText() {}, moveTo() {}, lineTo() {} }, { set: () => true, get: (t, k) => t[k] ?? (() => ({ addColorStop() {} })) }) };
  },
});
const { buildTin, TIN, TOP_CLEAR } = await import('../src/world/moneyTin.ts');
const { COINS, NOTE } = await import('../src/world/moneyTinPrint.ts');

const boxOf = (o) => new THREE.Box3().setFromObject(o);

describe('the money tin model', () => {
  const tin = buildTin();

  it('is a biscuit tin: about a quarter of a metre long and under ten centimetres high with the lid on', () => {
    tin.setOpen(0);
    tin.group.updateMatrixWorld(true);
    const b = boxOf(tin.group).getSize(new THREE.Vector3());
    expect(b.z).toBeGreaterThan(0.24);
    expect(b.z).toBeLessThan(0.3);
    expect(b.y).toBeGreaterThan(0.07);
    expect(b.y).toBeLessThan(0.1);
  });

  it('has its lid shut over the body, the lid hinged on the back top edge', () => {
    tin.setOpen(0);
    tin.group.updateMatrixWorld(true);
    expect(tin.lid.position.y).toBeCloseTo(TIN.high, 5);
    expect(tin.lid.position.x).toBeCloseTo(-TIN.deep / 2, 5);
    const lid = boxOf(tin.lid);
    expect(lid.min.y).toBeGreaterThan(TIN.high - TIN.lip - 0.001);
  });

  it('opens the lid upright and a little past, over the back edge, clear of the front', () => {
    tin.setOpen(1);
    tin.group.updateMatrixWorld(true);
    const lid = boxOf(tin.lid);
    expect(lid.max.y).toBeGreaterThan(TIN.high + TIN.deep * 0.8);
    expect(lid.max.x).toBeLessThan(-TIN.deep / 2 + 0.02); // not forward of the hinge by more than the lid's thickness
    tin.setOpen(0);
  });

  it('shows more in the tin as it fills, and never nothing', () => {
    tin.setOpen(1);
    const counts = [0, 1, 2, 3, 4].map((level) => {
      tin.setLevel(level);
      let n = 0;
      tin.group.traverse((o) => {
        if (o.isMesh && o.visible) {
          let p = o;
          let visible = true;
          while (p) {
            if (!p.visible) visible = false;
            p = p.parent;
          }
          if (visible && tin.layers.some((l) => l.getObjectById(o.id))) n++;
        }
      });
      return n;
    });
    expect(counts[0]).toBeGreaterThan(0);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
  });

  it('keeps everything in the tin below the rim until it is piled over', () => {
    for (const level of [0, 1, 2, 3]) {
      tin.setLevel(level);
      tin.setOpen(1);
      tin.group.updateMatrixWorld(true);
      for (let i = 0; i <= level; i++) expect(boxOf(tin.layers[i]).max.y, `level ${level} layer ${i}`).toBeLessThanOrEqual(TIN.high + 0.001);
    }
    tin.setLevel(4);
    tin.group.updateMatrixWorld(true);
    expect(boxOf(tin.layers[4]).max.y).toBeGreaterThan(TIN.high); // the last step spills over the rim
  });

  it('hides the contents while the lid is shut, so the piled notes never show through it', () => {
    tin.setLevel(4);
    tin.setOpen(0);
    expect(tin.layers.every((l) => !l.visible)).toBe(true);
    tin.setOpen(0.5);
    expect(tin.layers.every((l) => l.visible)).toBe(true);
    tin.setOpen(0);
  });

  it('keeps its contents inside the walls', () => {
    tin.setLevel(4);
    tin.setOpen(0);
    tin.group.updateMatrixWorld(true);
    const body = new THREE.Box3(new THREE.Vector3(-TIN.deep / 2, 0, -TIN.long / 2), new THREE.Vector3(TIN.deep / 2, 1, TIN.long / 2));
    for (const l of tin.layers) expect(body.containsBox(boxOf(l))).toBe(true);
  });
});

// Pinned before the coins and notes were drawn again (#1390): the five steps, how many pieces each step adds and where each lies, so a new
// look can't move a coin or drop a note. Each piece is a child of its layer, at its place on the tin's floor (x from the back, z along the wall).
const PIECES = [
  [[0.055, -0.05], [0.105, -0.06], [0.085, -0.055]], // a coin or two
  [[0.055, 0.04], [0.105, 0.06], [0.125, -0.02], [0.045, -0.01], [0.085, 0], [0.135, 0.03], [0.08, 0.06]], // six coins and a note
  [[0.045, 0.085], [0.07, 0.1], [0.105, 0.09], [0.135, 0.1], [0.09, -0.06], [0.07, -0.055]], // four stacks and two notes
  [[0.075, -0.045], [0.09, -0.048], [0.095, 0.03]], // three bundles
  [[0.08, 0], [0.093, -0.03], [0.085, 0.04], [0.065, 0.02], [0.11, -0.02], [0.085, 0.05]], // three bundles and three notes over the rim
];

describe('the tin\'s five steps, held as they were', () => {
  it('fills at the same balances', () => {
    expect(TIN_STEPS).toEqual([100, 400, 1000, 2500]);
    expect([0, 99, 100, 399, 400, 999, 1000, 2499, 2500].map((p) => tinLevel(p))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4]);
  });

  it('has the same pieces in each step, each where it lay', () => {
    const tin = buildTin();
    expect(tin.layers).toHaveLength(5);
    tin.layers.forEach((layer, i) => {
      expect(layer.children.length, `step ${i}`).toBe(PIECES[i].length);
      layer.children.forEach((p, j) => {
        expect(p.position.x, `step ${i} piece ${j} x`).toBeCloseTo(PIECES[i][j][0], 4);
        expect(p.position.z, `step ${i} piece ${j} z`).toBeCloseTo(PIECES[i][j][1], 4);
      });
    });
  });
});

describe('the tin\'s coins and notes (#1390)', () => {
  const meshesOf = (o) => {
    const out = [];
    o.traverse((m) => m.isMesh && out.push(m));
    return out;
  };

  it('keeps each step\'s pieces what they were: coins, stacks, notes and bundles', () => {
    const kinds = buildTin().layers.map((l) => l.children.map((p) => p.name.split(' ')[0]));
    expect(kinds).toEqual([
      ['coin', 'coin', 'coin'],
      ['coin', 'coin', 'coin', 'coin', 'coin', 'coin', 'note'],
      ['stack', 'stack', 'stack', 'stack', 'note', 'note'],
      ['bundle', 'bundle', 'bundle'],
      ['bundle', 'bundle', 'bundle', 'note', 'note', 'note'],
    ]);
  });

  it('has small copper coins, larger silver ones and the twelve-sided pound between them', () => {
    expect(COINS.copper.r).toBeLessThan(COINS.pound.r);
    expect(COINS.pound.r).toBeLessThan(COINS.silver.r);
    expect(COINS.pound.t).toBeGreaterThan(COINS.silver.t);
    expect(COINS.pound.sides).toBe(12);
    const all = buildTin().layers.flatMap((l) => l.children.map((p) => p.name));
    for (const kind of ['copper', 'silver', 'pound']) expect(all.filter((n) => n.includes(kind)).length, kind).toBeGreaterThan(1);
    for (const kind of ['brown', 'blue']) expect(all.filter((n) => n.includes(kind)).length, kind).toBeGreaterThan(1);
  });

  it('draws every coin from one canvas and every note from another, made once and shared by every tin and every step', () => {
    const first = buildTin();
    const made = canvasesMade;
    const second = buildTin();
    for (const level of [0, 1, 2, 3, 4]) {
      second.setLevel(level);
      second.setOpen(1);
    }
    second.setOpen(0);
    expect(canvasesMade).toBe(made);
    const materials = (tin) => new Set(meshesOf(tin.group).map((m) => m.material));
    const before = materials(first);
    for (const m of materials(second)) expect(before.has(m), m.name || m.type).toBe(true);
    const textures = (tin) => new Set(meshesOf(tin.group).map((m) => m.material.map).filter(Boolean));
    expect(textures(second)).toEqual(textures(first));
    const money = meshesOf(first.group).filter((m) => first.layers.some((l) => l.getObjectById(m.id)) && m.material.map);
    expect(new Set(money.filter((m) => /coin|stack/.test(m.name)).map((m) => m.material.map)).size).toBe(1);
    expect(new Set(money.filter((m) => !/coin|stack/.test(m.name)).map((m) => m.material.map)).size).toBe(1);
  });

  it('lies a loose note with a curl and a corner up, not flat as card', () => {
    const note = buildTin().layers[1].children.find((p) => p.name.startsWith('note'));
    note.geometry.computeBoundingBox();
    expect(note.geometry.boundingBox.max.y - note.geometry.boundingBox.min.y).toBeGreaterThan(0.005);
  });

  it('lies each coin, stack, note and bundle wholly over or under what it overlaps, never through it', () => {
    const tin = buildTin();
    tin.setLevel(4);
    tin.setOpen(1);
    tin.group.updateMatrixWorld(true);
    // What lies: the coins, the stacks, the loose notes, and each bundle's block of notes (its askew top note and band ride on the block).
    const flat = tin.layers.flatMap((l, step) => l.children.flatMap((p) => {
      if (/^(coin|stack|note) \w+$/.test(p.name)) return [{ name: `step ${step} ${p.name}`, mesh: p }];
      if (p.name.startsWith('bundle')) return [{ name: `step ${step} ${p.name}`, mesh: p.children[0] }];
      return [];
    }));
    expect(flat).toHaveLength(22); // every piece but the three stood notes
    const area = boxOf(tin.layers[0].parent ?? tin.group);
    const ray = new THREE.Raycaster();
    const seen = (mesh, x, z, from) => {
      ray.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, Math.sign(area.min.y - from) || -1, 0));
      return ray.intersectObject(mesh, false)[0]?.point.y;
    };
    // Each piece's top (seen from above) and underside (seen from below) over a 2 mm grid.
    const grid = [];
    for (let x = area.min.x; x <= area.max.x; x += 0.002) for (let z = area.min.z; z <= area.max.z; z += 0.002) grid.push([x, z]);
    const maps = flat.map(({ mesh }) => grid.map(([x, z]) => [seen(mesh, x, z, area.max.y + 1), seen(mesh, x, z, area.min.y - 1)]));
    const through = [];
    for (let a = 0; a < flat.length; a++) {
      for (let b = a + 1; b < flat.length; b++) {
        let aOver = Infinity; // how far a's underside is over b's top at its lowest, in metres
        let bOver = Infinity;
        grid.forEach((_, i) => {
          const [aTop, aUnder] = maps[a][i];
          const [bTop, bUnder] = maps[b][i];
          if (aTop === undefined || bTop === undefined) return;
          aOver = Math.min(aOver, aUnder - bTop);
          bOver = Math.min(bOver, bUnder - aTop);
        });
        if (Math.max(aOver, bOver) <= 0) through.push(`${flat[a].name} and ${flat[b].name} cross by ${(-Math.max(aOver, bOver)).toFixed(4)} m`);
      }
    }
    expect(through).toEqual([]);
    // And each rests on something: somewhere under it, it comes within half a millimetre of the paper or of a piece below it.
    const paper = flat[0].mesh.getWorldPosition(new THREE.Vector3()).y - COINS.copper.t / 2; // the first copper lies flat on the paper
    const floating = [];
    flat.forEach(({ name }, a) => {
      let gap = Infinity;
      grid.forEach((_, i) => {
        const under = maps[a][i][1];
        if (under === undefined) return;
        let support = paper;
        maps.forEach((m, b) => {
          const top = m[i][0];
          if (b !== a && top !== undefined && top <= under + 0.0001) support = Math.max(support, top);
        });
        gap = Math.min(gap, under - support);
      });
      if (gap > 0.0005) floating.push(`${name} ${(gap * 1000).toFixed(1)} mm over what is under it`);
    });
    expect(floating).toEqual([]);
  });

  it('stands the top step\'s notes up on their long edges, over the rim', () => {
    const tin = buildTin();
    tin.setLevel(4);
    tin.setOpen(1);
    tin.group.updateMatrixWorld(true);
    const standing = tin.layers[4].children.filter((p) => p.name.endsWith('standing'));
    expect(standing).toHaveLength(3);
    for (const n of standing) {
      const size = boxOf(n).getSize(new THREE.Vector3());
      expect(size.y).toBeGreaterThan(NOTE.wide * 0.9);
      expect(boxOf(n).max.y).toBeGreaterThan(TIN.high + 0.015);
    }
  });

  it('shows the top step only once the lid is clear of the notes stood over the rim', () => {
    const tin = buildTin();
    tin.setLevel(4);
    tin.setOpen(TOP_CLEAR - 0.05);
    expect(tin.layers[3].visible).toBe(true);
    expect(tin.layers[4].visible).toBe(false);
    tin.setOpen(TOP_CLEAR + 0.01);
    expect(tin.layers[4].visible).toBe(true);
    // At TOP_CLEAR the lid's underside is above every standing note's top where it passes over it.
    tin.setOpen(TOP_CLEAR);
    tin.group.updateMatrixWorld(true);
    const hinge = new THREE.Vector3();
    tin.lid.getWorldPosition(hinge);
    const angle = TOP_CLEAR * TIN.open;
    const corners = [];
    for (const n of tin.layers[4].children.filter((p) => p.name.endsWith('standing'))) {
      const pos = n.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) corners.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(n.matrixWorld));
    }
    for (const p of corners) {
      const along = p.x - hinge.x; // forward of the hinge
      if (along <= 0) continue;
      const underside = hinge.y + along * Math.tan(angle) - TIN.lip / Math.cos(angle);
      expect(p.y, `a standing note's corner at ${along.toFixed(3)} m from the hinge`).toBeLessThan(underside);
    }
  });
});

describe('what the tin shows', () => {
  it('fills in steps with the balance', () => {
    expect(tinLevel(0)).toBe(0);
    expect(tinLevel(TIN_STEPS[0] - 1)).toBe(0);
    expect(tinLevel(TIN_STEPS[0])).toBe(1);
    expect(tinLevel(500)).toBe(2);
    expect(tinLevel(1500)).toBe(3);
    expect(tinLevel(99999)).toBe(4);
  });

  it('keeps the last five deals and words them with the in-game names', () => {
    const m = new Market();
    for (let i = 0; i < 7; i++) m.note(i + 1, i % 2 ? 'sold' : 'bought', 'hartley', 100 * (i + 1));
    expect(m.ledger).toHaveLength(5);
    expect(m.ledger[0].day).toBe(3);
    expect(ledgerText({ day: 4, deal: 'sold', specId: 'hornet', price: 1250 })).toBe('Day 4: sold the Tamura Hornet 200 for £1,250');
  });

  it('keeps the ledger in the save, ignoring anything that is not a deal', () => {
    const m = new Market();
    m.note(2, 'bought', 'farm300', 400);
    const back = new Market();
    back.restore(JSON.parse(JSON.stringify({ ...m.toJSON(), ledger: [...m.toJSON().ledger, { deal: 'stolen', specId: 'farm300', price: 1 }, { deal: 'sold', specId: 'gone', price: 1 }] })));
    expect(back.ledger).toEqual([{ day: 2, deal: 'bought', specId: 'farm300', price: 400 }]);
  });

  it('knows which bought vehicles turned up this morning', () => {
    const m = new Market();
    m.bought = [{ specId: 'farm300', boughtDay: 3 }, { specId: 'bruin', boughtDay: 2 }, { specId: 'rb300' }];
    expect(m.arrivals(4).map((b) => b.specId)).toEqual(['farm300']);
  });
});
