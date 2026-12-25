import * as THREE from 'three';

const ROOT3 = Math.sqrt(3);

/**
 * The cattle grid sign's board (#1472) measured as the standard warning triangle: `inside` counts the board's corners that fall outside a point-up
 * triangle `side` m a side standing on the board's lowest point (none, for a triangle), `fill` is its front's area over that triangle's (near 1, so the
 * outline is the triangle's three sides and not a rectangle cut down), and `below` names any part of the sign but its post that hangs under the board's
 * foot (a plate). In the board's own frame: x across, y up, z through it.
 */
export function measureSignBoard(sign, side = 0.75) {
  sign.updateMatrixWorld(true);
  const board = sign.getObjectByName('signBoard');
  if (!board) return { board: null, outside: Infinity, fill: 0, below: ['no board'] };
  const pos = board.geometry.getAttribute('position');
  let foot = Infinity;
  for (let i = 0; i < pos.count; i++) foot = Math.min(foot, pos.getY(i));
  let outside = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) - foot;
    if (Math.abs(x) > side / 2 + 1e-4 || y > ROOT3 * (side / 2 - Math.abs(x)) + 1e-4) outside++;
  }
  // The front: the triangles facing +z that carry the sign's face.
  let front = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const faceGroups = board.geometry.groups.filter((g) => Array.isArray(board.material) && board.material[g.materialIndex]?.map?.isTexture);
  for (const g of faceGroups) {
    for (let i = g.start; i < g.start + g.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
      if (n.z > 0) front += n.length() / 2;
    }
  }
  const footWorld = new THREE.Vector3(0, foot, 0).applyMatrix4(board.matrixWorld).y;
  const below = [];
  sign.traverse((o) => {
    if (!o.isMesh || o.name === 'signPost' || o === board) return;
    const box = new THREE.Box3().setFromObject(o);
    if (box.min.y < footWorld - 0.01) below.push(o.name || o.geometry.type);
  });
  return { board, outside, fill: front / ((ROOT3 / 4) * side * side), below };
}
