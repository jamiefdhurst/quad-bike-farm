// Every path of the console's tree, built on a stand-in game that answers anything it is asked, so every folder can be opened without a
// running game. Used to hold the tree's paths when it was split into a file for each area (#1886).
import { buildGameTree } from '../../src/console/gameTree.ts';

const anything = () =>
  new Proxy(() => {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? () => [][Symbol.iterator]() : k === 'then' ? undefined : anything()),
    apply: () => anything(),
    ownKeys: () => [],
  });
const stub = (own) => new Proxy(own, { get: (t, k) => (k in t ? t[k] : anything()) });

export function standInGame() {
  return stub({
    units: [stub({ id: 'farm300' })],
    companions: ['amy', 'jess'].map((id) => stub({ character: { id }, name: id })),
  });
}

/** Each path in the tree as `path type`, a folder's type being `folder`, sorted. */
export function treePaths(root = buildGameTree(standInGame(), stub({}))) {
  const out = [];
  const walk = (node, path) => {
    if (!node.group) return out.push(`${path} ${node.type}`);
    if (path) out.push(`${path} folder`);
    let kids;
    try {
      kids = node.children();
    } catch (e) {
      return out.push(`${path} throws`);
    }
    for (const [name, child] of Object.entries(kids)) walk(child, path ? `${path}.${name}` : name);
  };
  walk(root, '');
  return out.sort();
}
