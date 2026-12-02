import { describe, it, expect } from 'vitest';
import { bonnet, SETUPS } from '../src/debug/sceneSetups.js';
import { SCENES } from '../src/debug/scenes.js';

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

describe('the cars\' bonnet scenes (#921)', () => {
  const car = (model, quad = {}) => ({ id: model, model, label: model, quad });

  it.each(['finch', 'griffin', 'vauclair'])('lifts the %s\'s bonnet in the yard and puts you by it', (model) => {
    const said = [];
    SETUPS[`${model}Bonnet`]({ units: [car('tor'), car(model)] }, (l) => said.push(l));
    expect(said).toEqual([`tp ${model} to yard`, `bonnet open ${model}`, `tp me ${model}`]);
    expect(SCENES.find((s) => s.id === `${model}bonnet`)?.setup).toBe(`${model}Bonnet`);
  });

  it('leaves one a girl is sitting in where it is, and says so on a farm without the car', () => {
    const said = [];
    const lines = SETUPS.vauclairBonnet({ units: [car('vauclair', { driver: {} })] }, (l) => said.push(l));
    expect(said).toEqual(['bonnet open vauclair', 'tp me vauclair']);
    expect(lines[0]).toMatch(/someone is sitting in it/);
    expect(SETUPS.griffinBonnet({ units: [] }, () => {})[0]).toMatch(/no griffin/);
  });
});
