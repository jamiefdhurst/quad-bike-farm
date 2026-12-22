// The lint's rule against a material made outside a kit or the palette (#2028): eslint.config.js runs it over src with the kit modules left out
// (tools/kitModules.mjs, the palette among them), and the files that made their own before it are on ESLint's list that only shrinks.
//
// What it counts as making a material, as it can tell without types:
//   - `new` of a constructor whose name ends in Material (`new THREE.MeshStandardMaterial(...)`, `new MeshBasicMaterial()`, `new FooMaterial()`);
//   - a class that extends one (`class Glow extends THREE.ShaderMaterial`), as each `new` of it makes one;
//   - `.clone()` of something named as a material: `mat`, `material`, `mats[i]`, `materials[i]`, or a name ending in one (`rimMat`,
//     `mesh.material`, `glassMaterial`), or an entry of a table of them (`MAT.plastic`, `PAL.chrome`, `mats.body`, `bodyMats.rim`), as a clone
//     is a new material however alike;
//   - a material's constructor taken as a value (`const M = THREE.MeshBasicMaterial`), as whatever it is handed to makes materials with it.
// It can't see what only types would tell (the lint runs without them, #1883): a constructor handed in under another name (`new K()` in
// core/materialPool.ts), a clone of a material under a name that doesn't say so (`original.clone()`, `steel.clone()`, `M.rim.clone()`), a mesh
// made with no material (three gives it a plain one) and a model's own materials from its file (world/assets.ts).

/** A name that says it is a material, or a list of them: `mat`, `materials`, `rimMat`, `glassMaterial`, not `format` or `matrix`. */
export const MATERIAL_NAME = /^(mats?|materials?)$|[a-z0-9_](Mats?|Materials?)$/;

/** A table of materials by part, whose entries are materials: `MAT.plastic`, `PAL.chrome`, `mats.body`, `bodyMats.rim`, not `material.color`. */
export const MATERIAL_TABLE = /^(MAT|MATS|PAL|mats|materials|palette)$|[a-z0-9_](Mats|Materials)$/;

/** The name of the table an entry is read from (`MAT` of `MAT.plastic`, `bodyMats` of `this.bodyMats.rim`), or null when it isn't one's entry. */
function tableOf(node) {
  if (node.type === 'ChainExpression') return tableOf(node.expression);
  return node.type === 'MemberExpression' && !node.computed ? lastName(node.object) : null;
}

/** The last name in a callee or an object (`THREE.MeshStandardMaterial` → MeshStandardMaterial, `mats[k]` → mats), or null. */
function lastName(node) {
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'MemberExpression') return node.computed ? lastName(node.object) : (node.property.type === 'Identifier' ? node.property.name : null);
  if (node.type === 'ChainExpression') return lastName(node.expression);
  return null;
}

/** A material's constructor by name (`MeshStandardMaterial`, `SpriteMaterial`), not the base `Material` every one is. */
const CONSTRUCTOR = /^[A-Z][A-Za-z]*Material$/;

/**
 * Whether a `*Material` name is its constructor taken as a value: not the callee of `new` (counted there) or the class extended (counted there),
 * not the right of `instanceof`, not the `THREE.` before it or a name in a type, an import or an export, a key or a property read off it.
 */
function takenAsValue(node) {
  const parent = node.parent;
  if (!parent || parent.type.startsWith('TS')) return false;
  if (node.type === 'Identifier') {
    // The `MeshStandardMaterial` of `THREE.MeshStandardMaterial` is the member expression's, which is looked at on its own.
    if (parent.type === 'MemberExpression' && parent.property === node && !parent.computed) return false;
    if (parent.type === 'Property' && parent.key === node && !parent.shorthand) return false;
    if (/^(Import|Export)/.test(parent.type) || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') return false;
    if ((parent.type === 'ClassDeclaration' || parent.type === 'ClassExpression') && parent.id === node) return false;
    if (parent.type === 'VariableDeclarator' && parent.id === node) return false;
  }
  if (parent.type === 'NewExpression' && parent.callee === node) return false;
  if ((parent.type === 'ClassDeclaration' || parent.type === 'ClassExpression') && parent.superClass === node) return false;
  if (parent.type === 'BinaryExpression' && parent.operator === 'instanceof' && parent.right === node) return false;
  if (parent.type === 'MemberExpression' && parent.object === node) return false;
  return true;
}

const madeHere ='Take a material from the palette (src/world/kits/palette.ts) or a kit (docs/kits.md), not one made here';

export const materialFromKit = {
  meta: {
    type: 'problem',
    docs: { description: 'A material is made only in a kit module or the palette (#2028)' },
    schema: [],
    messages: {
      made: `${madeHere}: {{what}}`,
    },
  },
  create(context) {
    const report = (node, what) => context.report({ node, messageId: 'made', data: { what } });
    const isMaterialClass = (callee) => /Material$/.test(lastName(callee) ?? '');
    return {
      // A material's constructor taken as a value (`const M = THREE.MeshStandardMaterial`, `[[THREE.MeshBasicMaterial, 48]]`), as whatever it is
      // handed to makes materials with it. Its `new`, an `instanceof`, an import and a type are not this.
      'MemberExpression, Identifier'(node) {
        const name = node.type === 'Identifier' ? node.name : (!node.computed && node.property.type === 'Identifier' ? node.property.name : '');
        if (!CONSTRUCTOR.test(name) || !takenAsValue(node)) return;
        report(node, `${name} taken as a value`);
      },
      NewExpression(node) {
        if (isMaterialClass(node.callee)) report(node, `new ${lastName(node.callee)}`);
      },
      'ClassDeclaration, ClassExpression'(node) {
        if (node.superClass && isMaterialClass(node.superClass)) report(node, `a class of ${lastName(node.superClass)}`);
      },
      CallExpression(node) {
        const callee = node.callee.type === 'ChainExpression' ? node.callee.expression : node.callee;
        if (callee.type !== 'MemberExpression' || callee.computed || callee.property.name !== 'clone') return;
        const name = lastName(callee.object);
        const table = tableOf(callee.object);
        if (name && MATERIAL_NAME.test(name)) report(node, `${name}.clone()`);
        else if (name && table && MATERIAL_TABLE.test(table)) report(node, `${table}.${name}.clone()`);
      },
    };
  },
};

/** The plugin eslint.config.js loads, as `farm`. */
export default { meta: { name: 'farm' }, rules: { 'material-from-kit': materialFromKit } };
