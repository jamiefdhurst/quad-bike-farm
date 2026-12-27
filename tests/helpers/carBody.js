import * as THREE from 'three';
import { quickRays } from './rays.js';

// The checks every car built on a measured skin passes (carSkin.ts, #2311, #2318): no holes from outside, no daylight from the seats, and nothing standing
// out of the skin that is not fitted to it. Where each ray should land is worked out from the skin, so a ray past a rounded corner is known to be open air
// and every other one has to stop at the skin or on something standing off it (a bumper, a mirror), and no more than 4.5 cm in, square to it (the grille).

const IN = 0.045;

/** What a car's checks need: its skin, how far its body stands up on its wheels, and half its wheelbase and an arch's half length and top (its own numbers). */
export function carBody(model, { skin, lift, arch }) {
  const inArch = (y, z) => y < arch.top + lift && Math.abs(Math.abs(z) - arch.z) < arch.half;
  const firstHit = (origin, dir) => {
    model.updateMatrixWorld(true);
    const meshes = [];
    model.traverse((o) => { if (o.isMesh && o.visible && !o.isSprite && !/^headlight/.test(o.name)) meshes.push(o); });
    return new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize(), 0, 20).intersectObjects(meshes, false)[0] ?? null;
  };
  const skinAlong = (origin, dir, from, to) => { // how far along the ray it may get before it has to have hit something, or null where the ray misses it (or only grazes it, within 1.5 cm)
    let deepest = 0;
    let first = null;
    for (let t = from; t <= to; t += 0.01) {
      const f = skin.f(origin[0] + dir[0] * t, origin[1] - lift + dir[1] * t, origin[2] + dir[2] * t);
      deepest = Math.min(deepest, f);
      if (f <= 0 && first === null) first = t;
    }
    if (deepest >= -0.015) return null;
    const at = origin[1] + dir[1] * first;
    if (dir[2] && inArch(at, origin[2] + dir[2] * first)) return null; // round the corner, into an arch
    const n = skin.normal([Math.abs(origin[0] + dir[0] * first), at - lift, origin[2] + dir[2] * first]);
    const square = Math.abs(dir[0] ? n[0] : n[2]);
    return first + IN / Math.max(0.1, square); // the furthest it may get: further along a ray that meets the skin at a slant
  };

  return {
    /** Rays in from both sides, between two z's and up from `y0` to `y1`: how many were shot, and where one got too far in. */
    sideHoles({ z0, z1, y0, y1, step = 0.0497, slants = [[0, 0]], skip = () => false }) {
      const holes = [];
      let shot = 0;
      for (const s of [1, -1]) {
        for (let z = z0; z <= z1; z += step) {
          for (let y = y0 + lift; y <= y1 + lift; y += step) {
            if (inArch(y, z)) continue;
            if (skip(y - lift, z)) continue;
            for (const [dy, dz] of slants) { // how far it comes down, and back, for each metre in: a gap can show from one way and not another
              const from = [s * 3, y - dy * 2.3, z - dz * 2.3];
              const l = Math.hypot(1, dy, dz);
              const way = [-s / l, dy / l, dz / l];
              const due = skinAlong(from, way, 2.1 * l, 3 * l);
              if (due === null) continue;
              shot++;
              const h = firstHit(from, way);
              if (!h || h.distance > due) holes.push(`side ${s} z ${z.toFixed(2)} y ${y.toFixed(2)}${dy || dz ? ` from ${dy},${dz}` : ''}`);
            }
          }
        }
      }
      return { shot, holes: holes.slice(0, 12) };
    },

    /** The same from ahead and behind. */
    endHoles({ x: wide, y0, y1, step = 0.0497 }) {
      const holes = [];
      let shot = 0;
      for (let x = -wide; x <= wide; x += step) {
        for (let y = y0 + lift; y <= y1 + lift; y += step) {
          for (const [end, way] of [[-1, 'back'], [1, 'front']]) {
            const due = skinAlong([x, y, end * 4], [0, 0, -end], 2.1, 4);
            if (due === null) continue;
            shot++;
            const h = firstHit([x, y, end * 4], [0, 0, -end]);
            if (!h || h.distance > due) holes.push(`${way} x ${x.toFixed(2)} y ${y.toFixed(2)}`);
          }
        }
      }
      return { shot, holes: holes.slice(0, 12) };
    },

    /**
     * Looked at from outside, all round and from standing and crouching heights: how far in you see at the joins between the panels, `lines` ([x, y, z] points on
     * the skin, the left side's). A gap that is shut to a look straight on is often open to one along the car (#2319).
     */
    joinHoles(lines, eyes, step = 0.008) {
      model.updateMatrixWorld(true);
      const meshes = [];
      model.traverse((o) => { if (o.isMesh && o.visible && !o.isSprite && !/^headlight/.test(o.name)) meshes.push(o); });
      const rc = new THREE.Raycaster();
      const holes = [];
      let shot = 0;
      const [at, way, n, across] = Array.from({ length: 4 }, () => new THREE.Vector3());
      for (const [name, line] of Object.entries(lines)) {
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [line[i - 1], line[i]].map((q) => new THREE.Vector3(...q));
          const many = Math.max(1, Math.round(a.distanceTo(b) / step));
          for (let k = 0; k < many; k++) {
            const on = skin.onto(a.clone().lerp(b, (k + 0.5) / many).toArray());
            n.set(...skin.normal(on));
            across.crossVectors(b.clone().sub(a), n).normalize();
            for (const off of [-0.008, -0.006, -0.004, -0.002, 0, 0.002, 0.004, 0.006, 0.008]) { // (the panels' own lines are curves, up to that far from these)
              for (const s of [1, -1]) {
                at.set(...on).addScaledVector(across, off);
                at.set(at.x * s, at.y + lift, at.z);
                if (inArch(at.y, at.z)) continue;
                for (const eye of eyes) {
                  const from = new THREE.Vector3(...eye);
                  way.copy(at).sub(from);
                  const far = way.length();
                  way.divideScalar(far);
                  const square = -(way.x * n.x * s + way.y * n.y + way.z * n.z);
                  if (square < 0.35) continue; // round the car's other side, or along its skin and off past a corner
                  shot++;
                  rc.set(from, way);
                  const h = rc.intersectObjects(meshes, false)[0];
                  if (h?.object.material.transparent) continue; // over the deck's edge and on to the back glass: that is outside
                  if (!h || h.distance > far + IN / square) holes.push(`${name} at ${at.x.toFixed(2)} ${(at.y - lift).toFixed(3)} ${at.z.toFixed(2)} from ${eye}: ${h ? `${((h.distance - far) * 100).toFixed(0)} cm on, #${h.object.material.color.getHexString()}` : 'daylight'}`);
                }
              }
            }
          }
        }
      }
      return { shot, holes };
    },

    /** Looking every way from each seat: where daylight shows with no glass in front of it. */
    daylight() {
      model.updateMatrixWorld(true);
      const solid = [];
      const panes = [];
      model.traverse((o) => {
        if (!o.isMesh || o.name === 'headlightBeam') return;
        for (let q = o; q; q = q.parent) if (!q.visible) return;
        (o.material.transparent && o.material.opacity < 0.9 ? panes : solid).push(o);
      });
      quickRays(model);
      const ray = new THREE.Raycaster();
      ray.far = 6;
      const out = [];
      for (const seat of ['cameraAnchor', 'cameraLeft', 'cameraRearLeft', 'cameraRearRight']) {
        const eye = model.getObjectByName(seat).getWorldPosition(new THREE.Vector3());
        for (let up = -80.3; up < 50; up += 0.9) {
          const e = (up * Math.PI) / 180;
          for (let round = 0.2; round < 360; round += 0.9 / Math.max(0.2, Math.cos(e))) {
            const a = (round * Math.PI) / 180;
            ray.set(eye, new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)));
            if (!ray.intersectObjects(solid, false).length && !ray.intersectObjects(panes, false).length) out.push(`${seat}, ${round.toFixed(0)} deg round, ${up.toFixed(0)} up`);
          }
        }
      }
      return out.slice(0, 12);
    },

    /** What stands more than 2.5 cm out of the skin (a belt: at all; `flared` trim: 4.5 cm), but for what `standsOff` names and where `past` says a point is a bumper's or under the car. */
    outsideSkin({ standsOff, past, flared = null, each = () => {} }) {
      model.updateMatrixWorld(true);
      const out = [];
      const v = new THREE.Vector3();
      model.traverse((o) => {
        if (!o.isMesh) return;
        let most = 0.025;
        for (let p = o; p; p = p.parent) {
          if (/wheel/i.test(p.name) || standsOff.test(p.name)) return;
          if (/^belt/.test(p.name)) most = 0; // inside, all of it
          if (flared?.test(p.name)) most = 0.045;
        }
        const at = o.geometry.attributes.position;
        let worst = 0;
        let where = '';
        for (let i = 0; i < at.count; i++) {
          v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
          const y = v.y - lift;
          each(o, v, y);
          if (past(y, v.z)) continue;
          let f = skin.f(v.x, y, v.z);
          // (Where the skin turns over sharply, as over a grille, that says more than the distance is: it is no further than straight in from the end or the side.)
          const ahead = Math.abs(v.z) - Math.abs(skin.end(Math.abs(v.x), y, Math.sign(v.z)));
          if (ahead > -0.05) f = Math.min(f, Math.max(0, ahead));
          const beside = Math.abs(v.x) - skin.side(y, v.z);
          if (beside > 0) f = Math.min(f, beside);
          if (f > worst) [worst, where] = [f, `${v.x.toFixed(2)}, ${y.toFixed(2)}, ${v.z.toFixed(2)}`];
        }
        if (worst > most) out.push(`${o.name || o.parent?.name} ${(worst * 100).toFixed(1)} cm out at ${where}`);
      });
      return out;
    },
  };
}
