// The smoke, dust and spray in a mirror look as they always have (#1784). Their shaders write display colours as they are, with no tone
// mapping or colour space step, which is right on the screen. A mirror's picture used to be drawn in linear colour and then tone-mapped and
// encoded on the glass, which lifted them to a light haze; drawn now with the screen's settings, they came out as the screen draws them, and the
// car's own idling exhaust turned the rear-view mirror nearly black. While a mirror draws, this one uniform, shared by every such material,
// has them tone-map and encode their colour as the old picture did. It is a uniform, not a define, so no material changes program for it.
export const mirrorLift = { value: 0 };

/** Goes with the fragment shader's other uniforms. */
export const MIRROR_LIFT_PARS = 'uniform float uMirrorLift;';

/** Goes last in the fragment shader's main, after the fog. */
export const MIRROR_LIFT_FRAGMENT = /* glsl */ `
  #ifdef TONE_MAPPING
    if (uMirrorLift > 0.5) gl_FragColor.rgb = sRGBTransferOETF(vec4(toneMapping(gl_FragColor.rgb), 1.0)).rgb;
  #endif
`;
