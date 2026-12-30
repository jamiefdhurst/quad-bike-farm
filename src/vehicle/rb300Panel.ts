import * as THREE from 'three';
import { plastic } from './dashParts.ts';
import type { Vec3 } from './detail/moulded.ts';
import { lathe } from './quadGeometry.ts';

// The RB300's instruments (#2366): the maker's black panel between the bars, with the key, the reverse knob and two square lamps in it, and over it
// the round speedo that was sold for it, a deep cup with a stepped bezel. The panel is off a close photo of a 2002 one, the speedo off an older British
// machine's and the parts drawing. The panel itself is built with the bars (rb300Bars.ts); what is here is what the drawing in dash.ts lies on.

/** The panel's face: its middle in the bars' frame and how far it is laid back from facing you. */
export const RB300_PANEL: { readonly at: Vec3; readonly lean: number } = { at: [0, -0.0060, -0.0660], lean: 0.75 };

/** A frame on the panel's face: +x to your right, +y up it, +z out of it. */
export function onPanel(): THREE.Matrix4 {
  const { at, lean } = RB300_PANEL;
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, Math.cos(lean), Math.sin(lean)), new THREE.Vector3(0, Math.sin(lean), -Math.cos(lean))).setPosition(...at);
}

/** The speedo's cup, open to you (-z), in the dash's own frame: straight sides, a step out to the bezel and its lip in over the dial. */
export function rb300SpeedoCup(): THREE.Mesh {
  const cup = new THREE.Mesh(lathe([[0.0001, -0.0320], [0.0490, -0.0320], [0.0510, -0.0300], [0.0515, 0.0190], [0.0545, 0.0205], [0.0545, 0.0290], [0.0525, 0.0325], [0.0490, 0.0330], [0.0470, 0.0300], [0.0465, 0.0170]], 22).rotateX(-Math.PI / 2), plastic);
  cup.name = 'dashHousing';
  return cup;
}

/** The two surfaces of the one drawing: the dial down in its cup, in the dash's own frame, and the strip of lamps on the panel, in the bars'. The drawing is 100 by 122 mm, the dial its top 100. */
export function rb300Faces(): { dial: THREE.BufferGeometry; lamps: THREE.BufferGeometry } {
  const high = 122;
  const part = (w: number, h: number, u0: number, v0: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(w * 0.001, h * 0.001);
    const { uv } = g.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * w) / 100, 1 - (v0 + (1 - uv.getY(i)) * h) / high);
    return g;
  };
  return { dial: part(100, 100, 0, 0).rotateY(Math.PI).translate(0, 0, -0.0185), lamps: part(50, 20, 25, 101).translate(0, -0.0225, 0.0006).applyMatrix4(onPanel()) };
}
