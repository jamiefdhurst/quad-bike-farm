// Builds the Tor or the Crag. On its own, as both models are built from the parts in cabModel.ts (#2329).

import type * as THREE from 'three';
import { buildCragModel } from './cragModel.ts';
import { buildTorModel } from './torModel.ts';

export function buildCabModel(
  { bodyColor = 0x3b4a36, dashStyle = 'tor', variant = 'tor', reg = null, passing = false }: {
    bodyColor?: THREE.ColorRepresentation; dashStyle?: string; variant?: string; reg?: string | null; passing?: boolean | 'visits';
  } = {},
): THREE.Group {
  // Each has its own model: cragModel.ts, torModel.ts. The variant is kept for the snorkel, which stands on a different wing.
  const model = variant === 'crag' ? buildCragModel({ bodyColor, dashStyle, reg, passing }) : buildTorModel({ bodyColor, dashStyle, reg, passing: !!passing });
  model.userData.variant = variant;
  return model;
}
