# The vehicles

Every vehicle, from the quads to the tractor and the girls' cars, is the same three things: a **spec** that says what it is, a **unit** built from the spec that owns every part of it, and a **model** you see. The code is in `src/vehicle/`, with the engine in `src/engine/`, the shake in `src/vibration/`, the sound in `src/audio/` and the smoke in `src/effects/`.

## A spec: `src/vehicle/quadSpecs.ts`

A spec is a plain object: its `id` (its in-game model name), its name and label, a `style` and `dashStyle` for its model and dash, and overrides for each part's defaults: `engine` (over `DEFAULT_ENGINE_PARAMS` in `src/engine/engineParams.ts`), `vehicle` (`src/vehicle/vehicleParams.ts`), `vibration`, `audio` and `smoke`. `QUAD_SPECS` holds the quads; the bigger vehicles each have their own (`HARTLEY_SPEC`, `YAK_SPEC`, `TOR_SPEC`, `CRAG_SPEC` and the rest). Every vehicle is for sale in the classifieds (`FOR_SALE` in `src/farm/classifieds.ts`), and a real make is named only on the "After a ..." line at the top of its file (`tests/noRealMakes.test.js`).

## The unit: `src/vehicle/quadUnit.ts`

`new QuadUnit({ spec, ... })` builds one vehicle and owns everything it is made of:

| Part | Class | File |
| --- | --- | --- |
| The engine | `EngineModel` | `src/engine/engineModel.ts` |
| The body, controls, physics and drivetrain | `Quad` | `src/vehicle/quad.ts` |
| The shake | `VibrationModel`, `TorqueRock` | `src/vibration/vibrationModel.ts`, `src/vibration/torqueRock.ts` |
| Exhaust smoke and steam | `ExhaustSmoke` | `src/effects/exhaustSmoke.ts` |
| Mud, dust and ruts | `QuadMud`, `DustCloud` | `src/effects/quadMud.ts`, `src/effects/dustCloud.ts` |
| The engine's sound | `EngineAudio` | `src/audio/engineAudio.ts` |
| The ride's sounds | `RideAudio` | `src/audio/rideAudio.ts` |
| The body's wear | `BodyAge` | `src/vehicle/bodyAge.ts` |

It registers each part's tuning under the vehicle's full name (`src/vehicle/names.ts`), as "<its name>/Engine", "<its name>/Vibration" and so on,, which the panel's Vehicles tab shows. A unit's `model` is its spec's id (what it is: its name, its lines, its price) and its `id` is which one it is (its save, its wear, the girls' opinion of it): the first of a model has the model's id, a second would be `bruin-2` (`src/vehicle/unitIds.ts`).

## How the parts read each other each step

A vehicle runs in two loops. The physics runs in fixed steps of 1/60 s (`Game.fixedUpdate`, as many as the frame's time holds), and the rest once a frame (`QuadUnit.update`, in the frame's "vehicles" stage).

```mermaid
flowchart TD
  subgraph fixed[each fixed step, Quad.fixedUpdate]
    controls[controls: throttle, brake, steer<br/>from you, a girl or nobody] --> dt[drivetrain.update<br/>reads engine rpm and power]
    dt -->|drive force| phys[QuadPhysics<br/>Rapier ray-cast vehicle]
    dt --> load[EngineLoad<br/>the road's pull back on the engine]
    phys -->|wheel loads, grip| load
  end
  subgraph frame[each frame, QuadUnit.update]
    eng[EngineModel.update<br/>reads engineControls: throttle, choke,<br/>load, gear] -->|firing pulses| vib[VibrationModel]
    eng -->|firing pulses| smoke[ExhaustSmoke]
    eng -->|firing pulses| audio[EngineAudio<br/>worklet]
    vib --> model[Quad.update<br/>model posed, bars and seat shake]
  end
  load --> eng
```

- **Controls.** `Quad.fixedUpdate` reads the controls: the keys while you ride, `setDriver` while a girl drives, and nothing when nobody is on it. Manual vehicles have a clutch and gears (`src/vehicle/manualDrivetrain.ts`).
- **Drivetrain** (`src/vehicle/drivetrain.ts`). An automatic: a centrifugal clutch into a CVT. It reads the engine's `rpm` and `power` and turns them into a drive force on the wheels, and while the clutch is locked to a moving bike it puts braking load back on the engine (`src/vehicle/engineLoad.ts`, which also reads the wheels' loads and grip from the last step).
- **Physics** (`src/vehicle/quadPhysics.ts`). A dynamic chassis and Rapier's ray-cast vehicle controller, with grip from the surface under each wheel (`src/vehicle/traction.ts`, which asks `World.surfaceFeelAt`) and the bogs (`src/vehicle/bog.ts`). It draws nothing; `Quad` mirrors it into the scene, interpolated between the last two steps. The mower's collector, which reaches well past that box, has one of its own that follows and gives no push (`Layout.tail`).
- **Engine model** (`src/engine/engineModel.ts`). A state machine (off, ignition, cranking, running, stalled) driven by mixture: the enrichment the choke supplies minus what a cold engine needs. It decides whether the engine catches, where it idles, how rough it runs and how much power it makes; running rich fouls the plug, and a fully fouled plug stalls it. Every engine has real temperatures in degrees (`src/engine/thermal.ts`): the metal's, heated by the fuel it burns and the sun and shed through its fins, and a water-cooled engine's coolant's, held in by the thermostat until warm and then cooled by the radiator, the wind and the fan. The gauge (`src/vehicle/tempGauge.ts`), running hot, boiling over and pinking read the degrees directly; the 0 to 1 `temperature` and `heat` the rest of the game reads are worked out from them. The rest of `src/engine/` is one module for each thing an engine can do or suffer: wear, jetting, compression, run-on, spit back, a diesel's ways.
- **Firing pulses.** Each power stroke is emitted as a pulse (`engine.pulses`, with its own timing and strength jitter), and the vibration, the smoke and the sound all play those same pulses. That is why a rough engine sounds, shakes and smokes lumpy together.
- **Vibration** (`src/vibration/vibrationModel.ts`). Each pulse kicks a set of damped oscillators (body heave, pitch and roll, the handlebars, the rider's head) in a slightly random direction, strongest at idle and with a rough engine, fading as the revs rise. The body, the bars, the seated camera and anything sat on the bike move with it, and the pad rumbles with it.
- **Exhaust smoke** (`src/effects/exhaustSmoke.ts`). One soft puff per pulse, so you can see the beats at idle: white-grey vapour when cold, darker when rich or flooded, a burst when you snap the throttle open, and a light haze once warm. It and the dust cloud are pools of the puff kit (`src/effects/puffKit.ts`, #1896), which holds the puffs, moves them and draws them; the next thing that smokes or throws up dust is a pool of it.

## The sound

- **The engine** (`src/audio/engineAudio.ts`, playing in an AudioWorklet, `src/audio/engineWorklet.ts`). Three ways to make it, chosen in the panel (Audio, `engineSound`):
  - *pulse* (the default): every pulse plays one real recorded idle firing at close to its own speed, cut off with a short crossfade when the next one starts. As the revs rise the firings come closer together, so the exhaust's character stays the same machine as at idle, as a real engine's does, and once the gap is shorter than a firing's main burst, the firing plays faster to fit. Each firing plays from the bank's bare pulses, the idle with its recorded resonances (pipe, silencer, body) divided out once at load, as `tools/engine-bank-model.mjs` measured them into the bank's JSON, and the resonances go back on the mix fixed whatever the revs. With `pulseModel` off, an EQ that follows the revs takes out some of the deep thump and lifts the mid-range rasp instead. Each quad revs on its own idle: the red on the main quad recording, the blue on the ATV recording, the orange on the 250cc motocross bike. The green and the yellow blend into real rev recordings as they rev (`pulseRevLo` to `pulseRevHi`): the green from a Ténéré 250 into a farm ATV, the yellow from a DT 125 into an 85cc motocross bike, each firing still at its own speed.
  - *recorded*: every pulse plays one real recorded pulse, cut from CC0 recordings and resampled to last exactly one engine cycle. The four-strokes idle on quad recordings and rev on two recordings of ATVs being ridden (one driving away, one riding round a quarry), blended across 1,500 to 2,100 rpm. Both ATVs move about in front of the microphone, so the slicer takes the distance out of their loudness and levels it to rise with rpm instead. At higher revs each grain spans several real recorded firings, so there are fewer joins. The two-stroke uses its own bank, with idle from a two-stroke motocross bike and revs from a 250cc motocross bike and a second two-stroke dirt bike. While the revs are steady, playback reads straight on through the recording rather than jumping between unrelated pulses. Because pulses still come from the engine model, a cold idle is still lumpy, misfires are still missing beats, and it stays in sync with the vibration and smoke. Cranking is a looped starter recording.
  - *synth*: a pulse-driven exhaust synth with a simulated pipe and silencer.

  The recordings are banks in `public/audio/` (`engine-bank-*.flac` with a JSON each), cut by `tools/slice_engine_audio.py` (the instructions are at its top), and a vehicle's bank is fetched only when it is on or you come near. The Clipper's is made from the Farm 300's instead (`tools/engine-review/makeBank.mjs`). `node tools/render_engine_sound.mjs <vehicle id> out.wav` renders one offline through the real engine model and worklet.
- **The ride** (`src/audio/rideAudio.ts`, `src/audio/rideEvents.ts`). Riding sounds like the ground: grass swish, grit on the track, squelch and splash at the puddles, suspension knocks and landing thuds, and wind for the rider that rises with speed.
- **Distance** (`src/audio/propagation.ts`). Each vehicle's sound reaches you through a delay line set to its distance over the speed of sound, so one driving past rises and falls in pitch and sounds duller further away.

## The model

Every vehicle model is procedural, built in code from the detail kit, never a downloaded model. A quad's (`src/vehicle/quadModel.ts`, `src/vehicle/quadGeometry.ts`) has fender shells swept round each wheel, lofted seats, tanks and hoods, bent-tube racks and frames, lathed tyres with lugs, and suspension arms and shocks posed from the physics' wheel heights every frame. The bigger vehicles each have a model file (`src/vehicle/tractorModel.ts`, `src/vehicle/utvModel.ts` and the rest), and every one is dressed from `src/vehicle/detail/`: fixings, cables, decals, lamps, seats, tread and wear, at real sizes (`src/vehicle/detail/realSizes.ts`). The Finch's body is one smooth skin (`src/vehicle/carSkin.ts`, given its measured numbers in `src/vehicle/finchBody.ts`) that `src/vehicle/finchPanels.ts` cuts into wings, doors, glass and trim with `src/vehicle/skinPanels.ts`. The Crag's is made the same way (`src/vehicle/cragBody.ts` its numbers, `src/vehicle/cragPanels.ts` the cutting, `src/vehicle/cragOutside.ts` what is bolted on), and the two share `src/vehicle/skinLines.ts` (the lines panels are cut along) and `src/vehicle/skinFit.ts` (putting them on the model). The Griffin's is too (`src/vehicle/griffinBody.ts`, `src/vehicle/griffinPanels.ts`, `src/vehicle/griffinOutside.ts`, and `src/vehicle/griffinInside.ts` its cabin), sharing the Finch's corners (`src/vehicle/skinCorners.ts`). The Vauclair's is too (`src/vehicle/vauclairBody.ts`, `src/vehicle/vauclairPanels.ts`, `src/vehicle/vauclairOutside.ts`, `src/vehicle/vauclairInside.ts`). What the three cars' models have in common besides (the anchors, the grips, the steering column, the end of the build) is in `src/vehicle/carShell.ts`, and the pieces of their insides in `src/vehicle/carInside.ts`. The tractor's numbers are in `src/vehicle/hartleyBody.ts`, its parts in `src/vehicle/hartleyPanels.ts`, `hartleyEngine.ts`, `hartleyChassis.ts`, `hartleyControls.ts` and `hartleyDash.ts` beside it, put together by `tractorModel.ts`. The Tor's numbers are in `src/vehicle/torBody.ts`, its flat panels in `src/vehicle/torPanels.ts`, what is bolted to them in `src/vehicle/torOutside.ts` and its cab in `src/vehicle/torInside.ts`, put together by `src/vehicle/torModel.ts`. The Yak's numbers are in `src/vehicle/yakBody.ts`, its parts in `src/vehicle/yakPanels.ts` (the outside), `yakCab.ts`, `yakControls.ts`, `yakBedModel.ts`, `yakChassis.ts` and `yakBay.ts` (its engine and what is under its bonnet) beside it, put together by `utvModel.ts`. `.claude/rules/vehicle-detail.md` is the bar a model has to meet. Parts that stand still are merged by material (`src/world/staticMerge.ts`), and small parts are left out far away (`src/world/farDetail.ts`).

## Where the vehicles are kept

`Game.load` deals which vehicles the farm has from its seed and its save, builds a `QuadUnit` for each, and puts back what the save kept, a step at a time through `VehicleDeal` (`src/farm/vehicleDeal.ts`: its idles, meters, history, tyres, quirks, the big vehicles, the barn find, the wear and the frost, each on its own stream; `restoreVehicles`, with `captureVehicle` and `restoreVehicle` in `src/farm/farmState.ts`). The bigger vehicles, the trailers and what goes with them are handled together in `src/vehicle/bigFleet.ts`. Each frame, every unit's `fixedUpdate` runs in the physics stage and its `update` in the vehicles stage.

Riding them is in modules of its own, which `Game` calls or keeps a one-line delegate to: the load builds the trailers, beds and benches in `src/npc/ridingKit.ts`; E and Space on a vehicle are `src/interaction/unitPrompt.ts` (`unitPress` and `unitGetOn`); getting on and off, and what Space does on foot and in the seat (`pressSpace`), is `src/player/getOnOff.ts`; hooking on, the bale trailer's load and what shakes about in a bed are `src/vehicle/trailerLoads.ts`; the beds' cargo and what the save keeps of it is `src/vehicle/bedCargo.ts`; and the girls' cab shelter, loading a Tor's back and guiding a trailer back are `src/npc/ridingJobs.ts`.

## The rolling road

A tuner who visits with a rolling road on a trailer, to measure a vehicle's power. `src/farm/rollingRoad.ts` is the pure part: the power curve, a run as a small state machine that returns the throttle and load to hold, the road days, what the farm keeps and the slip. `src/world/rollingRoadSite.ts` is where the trailer stands, `src/visitors/rollingRoadModel.ts` the trailer, `src/visitors/rollingRoadHost.ts` the visit, the run and the girls, and `src/world/rollingRoadView.ts` the slip and the wall sheet. The tuner is a visit of her own in the lane's traffic (`src/world/traffic.ts`). A run reads the engine model's own `power` and `rpm` and feeds `quad.pto` back, the same hook the tractor's log splitter uses. Tested in `tests/rollingRoad.test.js` and the other `rollingRoad*` tests.

## Where to start reading

- **To change how one vehicle drives or sounds:** its spec in `src/vehicle/quadSpecs.ts`; try the numbers in the panel's Vehicles tab first.
- **To change how every engine behaves:** `src/engine/engineModel.ts` and its params in `src/engine/engineParams.ts`, with `tests/engine.test.js`.
- **To change grip, suspension or handling:** `src/vehicle/quadPhysics.ts` and `src/vehicle/traction.ts`.
- **To change the engine's sound:** `src/audio/engineWorklet.ts`, and render it with `tools/render_engine_sound.mjs` to hear it.
- **To add a vehicle:** a spec, a model built from the detail kit (`.claude/rules/vehicle-detail.md`), an entry in `FOR_SALE` in `src/farm/classifieds.ts`, and a phrase and nicknames in `src/npc/quadNames.ts` for the girls' lines.
