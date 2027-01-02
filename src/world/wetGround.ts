// How wet grass and earth take the light. Pure: numbers, and the lines of the ground's shader (terrain.ts) made from them.
//
// Blades and crumbs lie every way, so wet turf is darker and a little glossy, and never mirrors a low sun as a wet road does. Given a smooth surface's shine it did:
// with the sun low ahead of you after rain the whole farm shone nearly white. So as it wets it gets only a little smoother, and what it throws back at a glancing
// angle is cut by more than that gains. The tarmac, the bogs and the puddles keep the shine they have.

/** The ground's roughness dry, and the soaked one the bogs' and the road's own shine starts from. */
export const DRY_ROUGHNESS = 0.95;
export const SOAKED_ROUGHNESS = 0.7;
/** Soaked turf and earth: its roughness, and how much of the light it throws on at a glancing angle (1 is all of it, as a plain surface does). */
export const WET_TURF = { roughness: 0.84, glancing: 0.3 };

/** Put after the shader's roughness is read: `turfWet` is 0 to 1 how soaked the day has left the ground, `turfHere` where it is turf or earth and not tarmac or a bog. */
export const WET_TURF_ROUGHNESS = `
        float turfHere = 1.0 - max(wornBog, tarmacHere);
        float turfWet = clamp((${DRY_ROUGHNESS.toFixed(3)} - roughness) / ${(DRY_ROUGHNESS - SOAKED_ROUGHNESS).toFixed(3)}, 0.0, 1.0);
        roughnessFactor = mix(roughnessFactor, mix(${DRY_ROUGHNESS.toFixed(3)}, ${WET_TURF.roughness.toFixed(3)}, turfWet), turfHere);`;
/** Put after the material is made up for the lights: less of a low sun thrown on by wet turf, but not by frost or snow lying on it. */
export const WET_TURF_GLARE = `
        material.specularF90 *= mix(1.0, ${WET_TURF.glancing.toFixed(3)}, turfWet * turfHere * (1.0 - frostAmt) * (1.0 - snowAmt));`;
