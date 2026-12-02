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

describe('scene seatoff (#922)', () => {
  const quad = (model, quad = { liftSeat: {} }) => ({ id: model, model, label: model, quad });

  it('takes the Farm 300\'s seat off in the yard and puts you by it', () => {
    const said = [];
    SETUPS.seatOff({ units: [quad('tor', {}), quad('bruin'), quad('farm300')] }, (l) => said.push(l));
    expect(said).toEqual(['tp farm300 to yard', 'seat off farm300', 'tp me farm300']);
    expect(SCENES.find((s) => s.id === 'seatoff')?.setup).toBe('seatOff');
  });

  it('uses another four-wheeled quad on a farm without a free Farm 300, and says so', () => {
    const said = [];
    const lines = SETUPS.seatOff({ units: [quad('farm300', { liftSeat: {}, rider: {} }), quad('tor', {}), quad('bruin')] }, (l) => said.push(l));
    expect(said[1]).toBe('seat off bruin');
    expect(lines[0]).toMatch(/no Farm 300 here/);
    expect(SETUPS.seatOff({ units: [quad('tor', {})] }, () => {})[0]).toMatch(/no quad free/);
  });
});

describe('scene yakbay (#924)', () => {
  it('tips the Yak\'s bed, lifts its bonnet in the yard and puts you by it', () => {
    const said = [];
    SETUPS.yakBay({ units: [unit('tor'), { id: 'yak', model: 'yak', label: 'Yak', quad: {} }] }, (l) => said.push(l));
    expect(said).toEqual(['tp yak to yard', 'vehicle.yak.bedUp true', 'bonnet open yak', 'tp me yak']);
    expect(SCENES.find((s) => s.id === 'yakbay')?.setup).toBe('yakBay');
    expect(SETUPS.yakBay({ units: [] }, () => {})).toEqual(['this farm has no free Yak']);
  });
});
