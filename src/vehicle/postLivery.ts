// The post's logo on Bev's Crag (#1505): a made-up post service, in the manner of a British post van's but nobody's real name or crest (Jamie: "made up
// one"). A yellow roundel with a red ring and a post horn of our own, "DALES POST" under it, on both front doors' flat panels, swinging with them.

import * as THREE from 'three';
import { DEF_DOOR } from './cragBody.ts';
import { CRAG_SURFACE } from './cragPanels.ts';
import { context2d } from '../core/pageElement.ts';

export const POST_NAME = 'DALES POST';
export const POST_LINE = 'Letters · Parcels';

// On the door's lower panel, forward of the handle and the lock, lying 1 mm off its skin.
const W = 0.42;
const H = 0.34;

let logoTex: THREE.CanvasTexture | null = null;
/** The logo, drawn once: the roundel and horn, the name and the line under it, on a clear ground. */
function logoTexture(): THREE.CanvasTexture | null {
  if (logoTex || typeof document === 'undefined') return logoTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 414;
  const g = context2d(c, 'The post\'s logo');
  g.clearRect(0, 0, 512, 414);
  const cx = 256;
  const cy = 128;
  g.fillStyle = '#f2c21b';
  g.beginPath();
  g.arc(cx, cy, 112, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#a80f1d';
  g.lineWidth = 14;
  g.beginPath();
  g.arc(cx, cy, 98, 0, Math.PI * 2);
  g.stroke();
  // The post horn: a curled tube with its bell to the right and a mouthpiece to the left, a cord hanging from the curl.
  g.lineWidth = 13;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(cx - 12, cy - 4, 34, Math.PI * 0.15, Math.PI * 1.9);
  g.stroke();
  g.beginPath();
  g.moveTo(cx + 20, cy - 18);
  g.quadraticCurveTo(cx + 52, cy - 22, cx + 70, cy - 34);
  g.stroke();
  g.fillStyle = '#a80f1d';
  g.beginPath(); // the bell
  g.moveTo(cx + 62, cy - 52);
  g.lineTo(cx + 84, cy - 20);
  g.lineTo(cx + 92, cy - 58);
  g.closePath();
  g.fill();
  g.beginPath(); // the mouthpiece
  g.moveTo(cx - 46, cy + 10);
  g.lineTo(cx - 74, cy + 2);
  g.stroke();
  g.lineWidth = 5;
  g.beginPath(); // the cord
  g.moveTo(cx - 12, cy + 30);
  g.quadraticCurveTo(cx - 4, cy + 62, cx + 18, cy + 58);
  g.stroke();
  // The name and the line, in the yellow, with a thin red edge so they read on the red door.
  g.textAlign = 'center';
  g.font = 'bold 78px sans-serif';
  g.lineWidth = 6;
  g.strokeStyle = '#7d0a14';
  g.strokeText(POST_NAME, cx, 330, 496);
  g.fillStyle = '#f2c21b';
  g.fillText(POST_NAME, cx, 330, 496);
  g.font = 'bold 40px sans-serif';
  g.fillText(POST_LINE, cx, 392, 460);
  logoTex = new THREE.CanvasTexture(c);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = 4;
  return logoTex;
}

/** Where the logo sits on a door, in the door's own frame (z back from the hinge): its middle and size. */
export const LOGO_AT = { y: (DEF_DOOR.y0 + DEF_DOOR.y1) / 2 - 0.02, z: -0.4, w: W, h: H };

/** Puts the logo on both front doors of a Crag (`doorLeft`, `doorRight`), facing out. Returns the two logo meshes. */
export function addPostLivery(model: THREE.Object3D): THREE.Mesh[] {
  const mat = new THREE.MeshStandardMaterial({ map: logoTexture(), transparent: true, alphaTest: 0.05, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const out: THREE.Mesh[] = [];
  for (const [name, s] of [['doorLeft', 1], ['doorRight', -1]] as const) {
    const door = model.getObjectByName(name);
    if (!door) continue;
    const g = new THREE.PlaneGeometry(W, H, 4, 6);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, CRAG_SURFACE.side(p.getY(i) + LOGO_AT.y + door.position.y, LOGO_AT.z - s * p.getX(i) + door.position.z) + 0.001 - Math.abs(door.position.x)); // laid on the door's own curve
    const m = new THREE.Mesh(g, mat);
    m.name = 'postLogo';
    m.rotation.y = (s * Math.PI) / 2; // facing out of its side, the right way round from outside
    m.position.set(0, LOGO_AT.y, LOGO_AT.z);
    door.add(m);
    out.push(m);
  }
  return out;
}
