import * as THREE from 'three';

// Every material is drawn in one pass (#1784). three.js draws a transparent double-sided material twice, its back faces then its front, and to
// switch between them it marks the material as changed before each: so on every frame such a thing is in view, three worked out its program's
// parameters twice over and built their key again (the car's glass, its rain and mist, the girls' goggles, a quad's rust and cobwebs, the
// weather vane: nine to eleven materials, twice a frame, at the spawn). Drawn once, with both sides in the same pass, a material keeps its
// program. What changes is the shade of some see-through things seen from behind (a rim's rust through the spokes paler, the vane's letters
// grey rather than black), which Jamie chose over a second material for each thing's back faces.
//
// three sets `forceSinglePass = false` in every material's constructor and in `copy`, so it is made a property on Material's prototype that
// always reads true. This module is imported first by game.js, before any material is made.
Object.defineProperty(THREE.Material.prototype, 'forceSinglePass', {
  configurable: true,
  get() {
    return true;
  },
  set() {
    // three's own default (false) is written here by every constructor and copy: one pass stays.
  },
});
