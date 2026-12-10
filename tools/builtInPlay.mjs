// What is built in a frame of play (#1787): the smoke test's play part counts every geometry, material, texture and render target made and
// every shader program linked once play is under way, names the first of the game's own functions on the stack that made it, and fails on any
// maker not in KNOWN_MAKERS. It is the check behind the rethink's rule that nothing is built on the main thread in play
// (docs/decisions/performance.md, "The rethink"), so a freeze is found by a PR's own check, not on a walk.
//
// The list is by file, each line with what it makes and the issue that will take it off, and it only shrinks, as `KNOWN_BLOCKS` does: a new
// line goes in only on Jamie's word (.claude/rules/checking.md). A failure still names the function. Which vehicles the traffic and the visitors
// build differs from run to run, so a single file can go unseen on a run of the same code: a line is stale, and fails the run until it is taken
// out, when nothing under its issue built anything (Jamie, 10 December 2026: by file, stale by issue, "as recommended").
//
// The counting runs in the page: three.js marks each thing it makes by setting `this.isBufferGeometry = true` (and `isMaterial`, `isTexture`,
// `isRenderTarget`) in its constructor, so a setter for each on Object.prototype sees every one made, of every subclass, without touching
// three.js; the first set defines the property on the object itself, so each object is seen once and reads as before. Programs are counted at
// `linkProgram`. It needs the dev server (SMOKE_DEV=1, as CI's play job has): in a build the game is one bundle and its names are minified.

/**
 * Today's makers, by file: what each made in play on `main` (the most of two smoke runs, 10 December 2026) and the issue that will take it off.
 * The vehicle builders no run measured are listed too, under #1801, as any of them can be built in play, and so are the girls' kit (#1641), the
 * items, the workshop's props and the effects (#1806), which play builds as the girls choose.
 */
export const KNOWN_MAKERS = {
  'src/vehicle/detail/wear.js': { issue: 1429, makes: 'up to 371 geometries in a smoke run' },
  'src/npc/characterRig.js': { issue: 1641, makes: 'up to 18 geometries, 18 materials in a smoke run' },
  'src/npc/headwear.js': { issue: 1641, makes: 'up to 7 geometries in a smoke run' },
  'src/npc/outfit.js': { issue: 1641, makes: 'up to 310 geometries, 166 materials, 32 textures in a smoke run' },
  'src/vehicle/detail/belts.js': { issue: 1781, makes: 'up to 360 geometries, 3 materials in a smoke run' },
  'src/vehicle/mirrorView.js': { issue: 1784, makes: 'up to 38 programs, 23 textures, 11 render targets, 11 geometries, 11 materials in a smoke run' },
  'src/effects/exhaustSmoke.js': { issue: 1801, makes: 'up to 16 materials, 8 geometries in a smoke run' },
  'src/effects/mudCoat.js': { issue: 1801, makes: 'up to 161 materials in a smoke run' },
  'src/vehicle/bruinControls.js': { issue: 1801, makes: 'up to 36 geometries, 4 materials, on one run of two in a smoke run' },
  'src/vehicle/bruinDetail.js': { issue: 1801, makes: 'up to 42 geometries, 7 materials, on one run of two in a smoke run' },
  'src/vehicle/cabModel.js': { issue: 1801, makes: 'up to 397 geometries, 44 textures, 35 materials in a smoke run' },
  'src/vehicle/cragModel.js': { issue: 1801, makes: 'up to 476 geometries, 30 materials in a smoke run' },
  'src/vehicle/dash.js': { issue: 1801, makes: 'up to 18 geometries in a smoke run' },
  'src/vehicle/dashParts.js': { issue: 1801, makes: 'up to 25 geometries, 6 textures, 6 materials in a smoke run' },
  'src/vehicle/detail/brakes.js': { issue: 1801, makes: 'up to 78 geometries in a smoke run' },
  'src/vehicle/detail/cableTies.js': { issue: 1801, makes: 'up to 1 material in a smoke run' },
  'src/vehicle/detail/cables.js': { issue: 1801, makes: 'up to 72 geometries in a smoke run' },
  'src/vehicle/detail/chainDrive.js': { issue: 1801, makes: 'up to 131 geometries, 2 materials in a smoke run' },
  'src/vehicle/detail/decals.js': { issue: 1801, makes: 'up to 17 materials, 17 geometries, 4 textures in a smoke run' },
  'src/vehicle/detail/fittings.js': { issue: 1801, makes: 'up to 14 geometries in a smoke run' },
  'src/vehicle/detail/fixings.js': { issue: 1801, makes: 'up to 540 geometries in a smoke run' },
  'src/vehicle/detail/lamps.js': { issue: 1801, makes: 'up to 40 materials, 6 geometries in a smoke run' },
  'src/vehicle/detail/parts.js': { issue: 1801, makes: 'up to 876 geometries in a smoke run' },
  'src/vehicle/detail/radios.js': { issue: 1801, makes: 'up to 6 textures, 3 materials, 3 geometries in a smoke run' },
  'src/vehicle/detail/roadWheels.js': { issue: 1801, makes: 'up to 276 geometries in a smoke run' },
  'src/vehicle/detail/switchgear.js': { issue: 1801, makes: 'up to 2 geometries in a smoke run' },
  'src/vehicle/detail/tread.js': { issue: 1801, makes: 'up to 29 geometries in a smoke run' },
  'src/vehicle/detail/winches.js': { issue: 1801, makes: 'up to 236 geometries in a smoke run' },
  'src/vehicle/engineBay.js': { issue: 1801, makes: 'up to 191 geometries, 4 materials in a smoke run' },
  'src/vehicle/farm300Controls.js': { issue: 1801, makes: 'up to 36 geometries, 4 materials, 3 textures in a smoke run' },
  'src/vehicle/farm300Deck.js': { issue: 1801, makes: 'up to 26 geometries in a smoke run' },
  'src/vehicle/farm300Detail.js': { issue: 1801, makes: 'up to 433 geometries, 1 material in a smoke run' },
  'src/vehicle/finchModel.js': { issue: 1801, makes: 'up to 171 geometries, 17 materials, on one run of two in a smoke run' },
  'src/vehicle/frostTexture.js': { issue: 1801, makes: 'up to 1 texture in a smoke run' },
  'src/vehicle/hornetDetail.js': { issue: 1801, makes: 'up to 49 geometries, 2 materials in a smoke run' },
  'src/vehicle/lPlateModel.js': { issue: 1801, makes: 'up to 6 geometries, 4 materials, 2 textures, on one run of two in a smoke run' },
  'src/vehicle/pickupModel.js': { issue: 1801, makes: 'up to 45 geometries, 13 materials, 2 textures in a smoke run' },
  'src/vehicle/plantTrailerModel.js': { issue: 1801, makes: 'up to 328 geometries, 40 materials in a smoke run' },
  'src/vehicle/plasticMarks.js': { issue: 1801, makes: 'up to 6 geometries, 3 textures, 3 materials in a smoke run' },
  'src/vehicle/quad.js': { issue: 1801, makes: 'up to 2 geometries, 2 materials in a smoke run' },
  'src/vehicle/quadGeometry.js': { issue: 1801, makes: 'up to 4,792 geometries in a smoke run' },
  'src/vehicle/quadModel.js': { issue: 1801, makes: 'up to 386 geometries, 57 materials in a smoke run' },
  'src/vehicle/spotlampModel.js': { issue: 1801, makes: 'up to 8 geometries, 2 materials in a smoke run' },
  'src/vehicle/tractorModel.js': { issue: 1801, makes: 'up to 382 geometries, 10 materials in a smoke run' },
  'src/vehicle/trailerParts.js': { issue: 1801, makes: 'up to 253 geometries, 2 materials in a smoke run' },
  'src/vehicle/transporterModel.js': { issue: 1801, makes: 'up to 128 geometries in a smoke run' },
  'src/vehicle/underSeat.js': { issue: 1801, makes: 'up to 104 geometries in a smoke run' },
  'src/vehicle/wiperModel.js': { issue: 1801, makes: 'up to 10 geometries in a smoke run' },
  'src/vehicle/yakBay.js': { issue: 1801, makes: 'up to 23 geometries in a smoke run' },
  'src/world/neighbourVehicles.js': { issue: 1801, makes: 'up to 42 geometries, 2 materials, 1 texture in a smoke run' },
  'src/world/postLivery.js': { issue: 1801, makes: 'up to 2 geometries, 1 material, 1 texture in a smoke run' },
  'src/world/postieView.js': { issue: 1801, makes: 'up to 7 geometries in a smoke run' },
  'src/world/rollingRoadModel.js': { issue: 1801, makes: 'up to 70 geometries, 6 materials, 4 textures in a smoke run' },
  'src/effects/rainbowView.js': { issue: 1802, makes: 'up to 24 geometries in a smoke run' },
  'src/world/sky.js': { issue: 1802, makes: 'up to 2,392 geometries, 736 materials, 736 textures, 552 programs, 368 render targets in a smoke run' },
  'src/world/terrain.js': { issue: 1803, makes: 'up to 2,252 geometries, 335 textures, 301 materials in a smoke run' },
  'src/world/staticMerge.js': { issue: 1804, makes: 'up to 1,513 geometries, 2 materials in a smoke run' },
  'src/game.js': { issue: 1805, makes: 'up to 77 programs, 1 geometry, 1 material in a smoke run' },
  'src/world/farDetail.js': { issue: 1805, makes: 'up to 21 materials, 9 textures, 6 programs in a smoke run' },
  'src/effects/cabMistView.js': { issue: 1806, makes: 'up to 4 materials, 1 texture, 1 geometry in a smoke run' },
  'src/effects/dustCloud.js': { issue: 1806, makes: 'up to 2 geometries, 2 materials in a smoke run' },
  'src/effects/mudRuts.js': { issue: 1806, makes: 'up to 2 geometries, 2 materials in a smoke run' },
  'src/effects/mudSpray.js': { issue: 1806, makes: 'up to 2 geometries, 2 materials in a smoke run' },
  'src/effects/screenRainView.js': { issue: 1806, makes: 'up to 4 materials, 2 geometries in a smoke run' },
  'src/effects/studioShot.js': { issue: 1806, makes: 'up to 11 programs, 7 materials, 4 geometries, 3 textures in a smoke run' },
  'src/items/battery.js': { issue: 1806, makes: 'up to 18 geometries, 2 materials, 1 texture in a smoke run' },
  'src/items/chain.js': { issue: 1806, makes: 'up to 2 geometries, 2 materials in a smoke run' },
  'src/items/dipModels.js': { issue: 1806, makes: 'up to 62 geometries, 22 materials in a smoke run' },
  'src/items/lunchBag.js': { issue: 1806, makes: 'up to 38 geometries, 16 materials in a smoke run' },
  'src/items/mug.js': { issue: 1806, makes: 'up to 3 geometries, 2 materials in a smoke run' },
  'src/items/rackStrap.js': { issue: 1806, makes: 'up to 30 geometries, 3 materials in a smoke run' },
  'src/npc/companionWaiting.js': { issue: 1806, makes: 'up to 2 geometries, 2 materials in a smoke run' },
  'src/workshop/handJobHost.js': { issue: 1806, makes: 'up to 96 materials, 71 geometries in a smoke run' },
  'src/workshop/keyBoard.js': { issue: 1806, makes: 'up to 1 geometry, 1 material in a smoke run' },
  'src/workshop/keyBoardModel.js': { issue: 1806, makes: 'up to 360 geometries, 26 materials, 4 textures in a smoke run' },
  'src/workshop/partModels.js': { issue: 1806, makes: 'up to 30 geometries, 8 materials in a smoke run' },
  'src/workshop/shedModels.js': { issue: 1806, makes: 'up to 140 geometries, 44 materials, 25 textures in a smoke run' },
  'src/workshop/shedPictures.js': { issue: 1806, makes: 'up to 1 geometry, 1 material in a smoke run' },
  'src/world/snowClearView.js': { issue: 1806, makes: 'up to 1 texture in a smoke run' },
  // Every other vehicle builder: a visitor, the traffic or a scene can build any vehicle in play, and which differs from run to run.
  'src/vehicle/bodgeModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/dashPod.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/detail/cabControls.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/detail/linkChain.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/detail/mirrors.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/detail/paintSurface.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/detail/seats.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/detail/steeringWheel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/detail/trim.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/griffinModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/harrowModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/hayTrailer.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/juniorDetail.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/loaderTractorModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/miniMotoModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/mowerDetail.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/mowerModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/ploverDetail.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/ploverModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/racerDetail.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/rb300Controls.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/rb300Detail.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/rustyDamage.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/rustyLook.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/shepherdDetail.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/shepherdModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/snorkelModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/snowBladeModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/snowChainsModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/sprayerModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/sprayerTrailer.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/t185Detail.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/t185Model.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/tipTrailer.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/tipTrailerFarm.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/tipTrailerModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/torModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/trailerModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/tz65Detail.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/utvModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/vauclairModel.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  'src/vehicle/yakDetail.js': { issue: 1801, makes: 'a vehicle\'s parts whenever one is built in play (not seen on the runs measured)' },
  // The girls' kit, the items, the workshop's props and the effects no run measured: which of them play builds depends on what the girls choose.
  'src/effects/hazeLayer.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/effects/rain.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/effects/snow.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/boosterPack.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/bottle.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/bottleModels.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/bottlesHost.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/brushwood.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/feedBucket.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/fuelTank.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/generatorModel.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/hose.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/jerryCan.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/jumpLeads.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/powerHost.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/rackHost.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/slungCoat.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/toolModels.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/toolbox.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/towRope.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/tractorWorkHost.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/winch.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/woodOnTrailers.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/items/woodPieces.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/npc/companion.js': { issue: 1641, makes: 'what a girl wears or carries whenever it is built in play (not seen on the runs measured)' },
  'src/npc/companionControlHands.js': { issue: 1641, makes: 'what a girl wears or carries whenever it is built in play (not seen on the runs measured)' },
  'src/npc/eyelids.js': { issue: 1641, makes: 'what a girl wears or carries whenever it is built in play (not seen on the runs measured)' },
  'src/npc/eyes.js': { issue: 1641, makes: 'what a girl wears or carries whenever it is built in play (not seen on the runs measured)' },
  'src/npc/face.js': { issue: 1641, makes: 'what a girl wears or carries whenever it is built in play (not seen on the runs measured)' },
  'src/npc/figure.js': { issue: 1641, makes: 'what a girl wears or carries whenever it is built in play (not seen on the runs measured)' },
  'src/npc/helmetModel.js': { issue: 1641, makes: 'what a girl wears or carries whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/bench.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/chargerModel.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/deskModel.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/jackModel.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/manualHost.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/manualModel.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/notebook.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/notebookModel.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/pitHost.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/shedView.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/sparesModel.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/sparesShelf.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/toolBoard.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/toolBoardModel.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/tyreRackModel.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
  'src/workshop/yardPick.js': { issue: 1806, makes: 'its model or effect whenever it is built in play (not seen on the runs measured)' },
};

/** The kinds counted, by the flag three.js sets in each constructor. */
export const KINDS = { isBufferGeometry: 'geometry', isMaterial: 'material', isTexture: 'texture', isRenderTarget: 'render target' };

/**
 * Installed before the page loads (`evaluateOnNewDocument`): counts nothing until `startCounting` turns it on. Each thing made while the game
 * is not paused is kept as { kind, maker, frame, doing }: the first `src/` function on its stack, the frame it was made in (by the page's own
 * frame count) and what the smoke run was doing (`window.smokeDoing`).
 */
export function installBuildCounter(kinds) {
  const built = (window.__built = { on: false, frame: 0, records: [], paused: 0 });
  const tick = () => {
    built.frame++;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // The first of the game's own functions on the stack: `name src/dir/file.js`, its line left off so the list holds as the file changes.
  const makerOf = (stack) => {
    for (const line of stack.split('\n').slice(1)) {
      const m = line.match(/at (?:new |async )?(?:(\S+) \()?\S*?\/(src\/[^?:)]+)/);
      if (m) return `${m[1] ?? '(anon)'} ${m[2]}`;
    }
    return '(not the game)';
  };
  const note = (kind) => {
    if (!built.on) return;
    if (window.game?.isPaused?.()) {
      built.paused++;
      return;
    }
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 60;
    const stack = new Error().stack ?? '';
    Error.stackTraceLimit = limit;
    built.records.push({ kind, maker: makerOf(stack), frame: built.frame, doing: window.smokeDoing ?? '' });
  };
  for (const [flag, kind] of Object.entries(kinds)) {
    Object.defineProperty(Object.prototype, flag, {
      configurable: true,
      get: () => undefined,
      set(v) {
        Object.defineProperty(this, flag, { value: v, writable: true, enumerable: true, configurable: true });
        note(kind);
      },
    });
  }
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    const link = C?.prototype.linkProgram;
    if (link) C.prototype.linkProgram = function (p) {
      note('program');
      return link.call(this, p);
    };
  }
  built.makerOf = makerOf; // for the tests
}

/**
 * The page's `Math.random` seeded, installed before the game loads, so the traffic, the visitors and the rest that draw from it build much the
 * same things on each run (a run's timing still moves when each draw is made). mulberry32.
 */
export function seedRandom(seed) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Once the game is Ready and has finished what it does after Ready (the ground cover and every shader, the barn finds' damage, the vehicles'
 * wear), counting starts. Runs in the page.
 */
export async function startCounting() {
  const g = game;
  await g.world.buildLater?.();
  await (g.shadersReady ?? g.prepareShaders());
  while (g.pendingLooks?.length) g.dressFinds();
  g.bakeWear(1e9);
  window.__built.on = true;
  window.__built.startFrame = window.__built.frame;
}

/** What was counted, read from the page. */
export function readBuilt() {
  const b = window.__built;
  b.on = false;
  return { records: b.records, frames: b.frame - (b.startFrame ?? b.frame), paused: b.paused };
}

/** The file a maker is in: `fitGirlsBelts src/npc/beltSurface.js` is `src/npc/beltSurface.js`. */
export const fileOf = (maker) => maker.split(' ')[1] ?? maker;

/**
 * The run's records against the list: a maker in a file not on it fails naming the function, what it made and what the run was doing, and the
 * lines of an issue none of whose files built anything fail as stale, so the list only shrinks. Returns { makers, failures, stale, total, frames },
 * `makers` each maker's counts by kind.
 */
export function checkBuilt({ records, frames = 0 }, known = KNOWN_MAKERS) {
  const makers = new Map();
  for (const r of records) {
    const m = makers.get(r.maker) ?? { maker: r.maker, total: 0, kinds: {}, doing: new Set(), frames: new Set() };
    m.total++;
    m.kinds[r.kind] = (m.kinds[r.kind] ?? 0) + 1;
    if (r.doing) m.doing.add(r.doing);
    m.frames.add(r.frame);
    makers.set(r.maker, m);
  }
  const plural = (k, n) => (n === 1 ? k : k === 'geometry' ? 'geometries' : `${k}s`);
  const kinds = (m) => Object.entries(m.kinds).map(([k, n]) => `${n} ${plural(k, n)}`).join(', ');
  const doing = (m) => [...m.doing].slice(0, 3).join('; ') + (m.doing.size > 3 ? `; and ${m.doing.size - 3} more` : '') || 'between the steps';
  const failures = [...makers.values()]
    .filter((m) => !(fileOf(m.maker) in known))
    .map((m) => `built in play: ${m.maker} made ${kinds(m)} in ${m.frames.size} frames, while ${doing(m)}`);
  const seenFiles = new Set([...makers.keys()].map(fileOf));
  const seenIssues = new Set(Object.entries(known).filter(([f]) => seenFiles.has(f)).map(([, v]) => v.issue));
  const stale = Object.entries(known)
    .filter(([, v]) => !seenIssues.has(v.issue))
    .map(([f, v]) => `built in play: ${f} is in KNOWN_MAKERS (tools/builtInPlay.mjs) under #${v.issue}, and nothing under #${v.issue} built anything: take its lines out`);
  const list = [...makers.values()].sort((a, b) => b.total - a.total).map((m) => ({ maker: m.maker, total: m.total, kinds: kinds(m), frames: m.frames.size, issue: known[fileOf(m.maker)]?.issue }));
  return { makers: list, failures, stale, total: records.length, frames };
}

/** The job summary's lines: how many things were built in play, in how many frames, and how many known makers are left. */
export function builtSummary({ makers, total, frames }, known = KNOWN_MAKERS) {
  const lines = [
    '### Built in a frame of play',
    '',
    `${total.toLocaleString('en-GB')} things built in ${frames.toLocaleString('en-GB')} frames of play; ${Object.keys(known).length} known makers left in \`KNOWN_MAKERS\` (tools/builtInPlay.mjs), under ${new Set(Object.values(known).map((v) => v.issue)).size} issues; the list only shrinks.`,
  ];
  if (makers.length) {
    lines.push('', '| Maker | Built | Frames | Issue |', '| --- | --- | --- | --- |');
    for (const m of makers) lines.push(`| \`${m.maker}\` | ${m.kinds} | ${m.frames} | ${m.issue ? `#${m.issue}` : '**new**'} |`);
  }
  return lines.join('\n');
}
