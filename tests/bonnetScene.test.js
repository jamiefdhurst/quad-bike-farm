import { describe, it, expect } from 'vitest';
import { bonnet } from '../src/debug/sceneSetups.js';

// `scene bonnet` (#920): the Crag with its bonnet up, or the Tor on a farm without one.
const unit = (model) => ({ id: model, model, label: model === 'crag' ? 'Crag' : 'Tor', quad: {} });

describe('scene bonnet', () => {
  it('lifts the Crag\'s bonnet in the yard and puts you by it', () => {
    const said = [];
    bonnet({ units: [unit('tor'), unit('crag')] }, (l) => said.push(l));
    expect(said).toEqual(['tp crag to yard', 'bonnet open crag', 'tp me crag']);
  });

  it('takes the Tor on a farm with no Crag, and says so on one with neither', () => {
    const said = [];
    bonnet({ units: [unit('tor')] }, (l) => said.push(l));
    expect(said[1]).toBe('bonnet open tor');
    expect(bonnet({ units: [] }, () => {})).toEqual(['this farm has no free Tor or Crag']);
  });
});
