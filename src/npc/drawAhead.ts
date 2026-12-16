// A change of clothes' new meshes drawn once before the swap, out of sight (#1832). The swap's frame, first drawing a polo's seven new
// meshes, drew about 9 ms more than the frames round it: sending their buffers, and the browser's own setting up the first time it draws a
// mesh, which three.js gives no call to do sooner (sending the buffers alone ahead, by a mesh that draws nothing, left the swap's frame as
// long). So each new mesh is put in the scene ahead of the swap, a mesh a frame (fitter.js), with its colour and depth writes off and
// casting no shadow, so its frame draws it and shows nothing, and is taken out again as she is refitted, every setting as it was. No
// Three.js: the stage is any object with add(), the game's being a group in the scene (core/gameShaders.ts).
// docs/decisions/performance.md, "#1832".

/** A material, as far as drawing ahead touches it. */
interface AheadMaterial { colorWrite: boolean, depthWrite: boolean }

/** A node of a part (a three.js mesh or group), as far as drawing ahead touches it. */
export interface AheadNode {
  isMesh?: boolean;
  material?: AheadMaterial | AheadMaterial[] | null;
  visible: boolean;
  castShadow: boolean;
  frustumCulled: boolean;
  parent?: unknown;
  traverse?: (fn: (n: AheadNode) => void) => void;
  removeFromParent?: () => unknown;
}

/** What a node had before it went on, so taking it off puts each setting back. */
interface Held {
  node: AheadNode, visible: boolean, castShadow: boolean, frustumCulled: boolean,
  mats: { m: AheadMaterial, colorWrite: boolean, depthWrite: boolean }[],
}

/** What a node had before it was put on the stage, so taking it off puts each setting back. */
function held(node: AheadNode): Held {
  const none: AheadMaterial[] = [];
  const mats = node.isMesh ? none.concat(node.material ?? []) : [];
  return {
    node,
    visible: node.visible,
    castShadow: node.castShadow,
    frustumCulled: node.frustumCulled,
    mats: mats.map((m) => ({ m, colorWrite: m.colorWrite, depthWrite: m.depthWrite })),
  };
}

export class DrawAhead {
  declare stage: { add(part: AheadNode): unknown };
  declare on: Map<AheadNode, Held[]>;

  constructor(stage: { add(part: AheadNode): unknown }) {
    this.stage = stage;
    this.on = new Map(); // what is on the stage -> each of its nodes' settings before it went on
  }

  /** `part` (a mesh, or a group of them, out of any parent) drawn from the next frame, writing nothing and casting no shadow. */
  put(part: AheadNode): void {
    if (this.on.has(part) || part.parent) return;
    const nodes: Held[] = [];
    (part.traverse ? part.traverse.bind(part) : (fn: (n: AheadNode) => void) => fn(part))((n) => nodes.push(held(n)));
    for (const { node, mats } of nodes) {
      node.visible = true; // a piece hidden under a layer is drawn too, as she may show it later
      node.castShadow = false;
      node.frustumCulled = false; // drawn wherever she is, on screen or not
      for (const { m } of mats) {
        m.colorWrite = false;
        m.depthWrite = false;
      }
    }
    this.on.set(part, nodes);
    this.stage.add(part);
  }

  /** `part` off the stage with every setting as it was; nothing if it isn't on it. */
  take(part: AheadNode): void {
    const nodes = this.on.get(part);
    if (!nodes) return;
    this.on.delete(part);
    // A part with a parent is a three.js object, which has removeFromParent; untyped, one without it threw.
    if (part.parent === this.stage) {
      if (!part.removeFromParent) throw new TypeError('drawAhead: a part on the stage with no way off it');
      part.removeFromParent();
    }
    for (const { node, visible, castShadow, frustumCulled, mats } of nodes) {
      node.visible = visible;
      node.castShadow = castShadow;
      node.frustumCulled = frustumCulled;
      for (const { m, colorWrite, depthWrite } of mats) {
        m.colorWrite = colorWrite;
        m.depthWrite = depthWrite;
      }
    }
  }

  has(part: AheadNode): boolean {
    return this.on.has(part);
  }
}
