/**
 * What of a geometry is over a point: a function of (x, z) giving the height of its highest triangle there, or null. Only the triangles within `reach` m of
 * `near` are looked at, kept by the metre so that each point looks at a few.
 */
export function topsOf(g, near, reach = 25) {
  const p = g.getAttribute('position');
  const index = g.index ? [...g.index.array] : Array.from({ length: p.count }, (_, i) => i);
  const cells = new Map();
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]].map((k) => [p.getX(k), p.getY(k), p.getZ(k)]);
    if (Math.hypot(t[0][0] - near.x, t[0][2] - near.z) > reach) continue;
    const [xs, zs] = [t.map((q) => q[0]), t.map((q) => q[2])];
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      for (let z = Math.floor(Math.min(...zs)); z <= Math.max(...zs); z++) cells.set(`${x},${z}`, [...(cells.get(`${x},${z}`) ?? []), t]);
    }
  }
  return (x, z) => {
    let top = null;
    for (const [a, b, c] of cells.get(`${Math.floor(x)},${Math.floor(z)}`) ?? []) {
      const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(den) < 1e-12) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den;
      const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const y = u * a[1] + v * b[1] + (1 - u - v) * c[1];
      if (top === null || y > top) top = y;
    }
    return top;
  };
}

/** Every vertex of every mesh in `group`, in the world. */
export function worldPoints(group, THREE) {
  group.updateMatrixWorld(true);
  const out = [];
  group.traverse((m) => {
    if (!m.isMesh) return;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
  });
  return out;
}
