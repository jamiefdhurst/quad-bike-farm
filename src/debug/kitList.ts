// Every kit module and its list of pieces (#1895), in the order the catalogue (docs/kits.md) and the kit line-up (`scene kits`) give them: the kits
// by thing, the buildings', the places', the vehicles' detail kit, the effects' and the sound's. tests/kitCatalogue.test.js fails a kit module that isn't here.

import type { Kit } from '../world/kits/catalogue.ts';
import { KIT as concrete } from '../world/kits/concrete.ts';
import { KIT as concretePaint } from '../world/kits/concretePaint.ts';
import { KIT as farmAnimals } from '../world/kits/farmAnimals.ts';
import { KIT as animalParts } from '../world/kits/animalParts.ts';
import { KIT as pig } from '../world/kits/pig.ts';
import { KIT as stockGear } from '../world/kits/stockGear.ts';
import { KIT as streetFurniture } from '../world/kits/streetFurniture.ts';
import { KIT as fencing } from '../world/kits/fencing.ts';
import { KIT as gates } from '../world/kits/gates.ts';
import { KIT as ground } from '../world/kits/ground.ts';
import { KIT as metal } from '../world/kits/metal.ts';
import { KIT as baleSpike } from '../world/kits/baleSpike.ts';
import { KIT as nature } from '../world/kits/nature.ts';
import { KIT as oak } from '../world/kits/oak.ts';
import { KIT as willow } from '../world/kits/willow.ts';
import { KIT as palette } from '../world/kits/palette.ts';
import { KIT as safetySigns } from '../world/kits/safetySigns.ts';
import { KIT as stone } from '../world/kits/stone.ts';
import { KIT as roads } from '../world/kits/roads.ts';
import { KIT as detailLayer } from '../world/kits/detailLayer.ts';
import { KIT as heapStone } from '../world/kits/heapStone.ts';
import { KIT as timber } from '../world/kits/timber.ts';
import { KIT as walls } from '../world/kits/walls.ts';
import { KIT as copedWalls } from '../world/kits/copedWall.ts';
import { KIT as workshop } from '../world/kits/workshop.ts';
import { KIT as villageKit } from '../world/villageKit.ts';
import { KIT as outbuildingProps } from '../world/outbuildingProps.ts';
import { KIT as villageTextures } from '../world/villageTextures.ts';
import { KIT as yardKit } from '../world/yardKit.ts';
import { KIT as dairyKit } from '../world/dairyKit.ts';
import { KIT as orchardKit } from '../world/orchardKit.ts';
import { KIT as entranceKit } from '../world/entranceKit.ts';
import { KIT as bayKit } from '../world/bayKit.ts';
import { KIT as relicKit } from '../world/relicKit.ts';
import { KIT as beltFitDetail } from '../vehicle/detail/beltFit.ts';
import { KIT as beltsDetail } from '../vehicle/detail/belts.ts';
import { KIT as brakesDetail } from '../vehicle/detail/brakes.ts';
import { KIT as budgetsDetail } from '../vehicle/detail/budgets.ts';
import { KIT as cabControlsDetail } from '../vehicle/detail/cabControls.ts';
import { KIT as carSeatsDetail } from '../vehicle/detail/carSeats.ts';
import { KIT as doorCardsDetail } from '../vehicle/detail/doorCards.ts';
import { KIT as mouldedDetail } from '../vehicle/detail/moulded.ts';
import { KIT as cableTiesDetail } from '../vehicle/detail/cableTies.ts';
import { KIT as cables } from '../world/kits/cables.ts';
import { KIT as water } from '../world/kits/water.ts';
import { KIT as wornSteel } from '../world/kits/wornSteel.ts';
import { KIT as chainDriveDetail } from '../vehicle/detail/chainDrive.ts';
import { KIT as decalsDetail } from '../vehicle/detail/decals.ts';
import { KIT as fittingsDetail } from '../vehicle/detail/fittings.ts';
import { KIT as fixings } from '../world/kits/fixings.ts';
import { KIT as numberPlates } from '../world/kits/numberPlates.ts';
import { KIT as lampsDetail } from '../vehicle/detail/lamps.ts';
import { KIT as linkChainDetail } from '../world/kits/linkChain.ts';
import { KIT as mirrorsDetail } from '../vehicle/detail/mirrors.ts';
import { KIT as paintSurfaceDetail } from '../vehicle/detail/paintSurface.ts';
import { KIT as partsDetail } from '../vehicle/detail/parts.ts';
import { KIT as plasticsDetail } from '../vehicle/detail/plastics.ts';
import { KIT as barPiecesDetail } from '../vehicle/barPieces.ts';
import { KIT as radiosDetail } from '../vehicle/detail/radios.ts';
import { KIT as realSizesDetail } from '../vehicle/detail/realSizes.ts';
import { KIT as roadWheelsDetail } from '../vehicle/detail/roadWheels.ts';
import { KIT as seatsDetail } from '../vehicle/detail/seats.ts';
import { KIT as sportsDetail } from '../vehicle/detail/sports.ts';
import { KIT as steeringWheelDetail } from '../vehicle/detail/steeringWheel.ts';
import { KIT as switchgearDetail } from '../vehicle/detail/switchgear.ts';
import { KIT as touchWearDetail } from '../vehicle/detail/touchWear.ts';
import { KIT as treadDetail } from '../vehicle/detail/tread.ts';
import { KIT as trimDetail } from '../vehicle/detail/trim.ts';
import { KIT as wearDetail } from '../vehicle/detail/wear.ts';
import { KIT as winchesDetail } from '../vehicle/detail/winches.ts';
import { KIT as puffKit } from '../effects/puffKit.ts';
import { KIT as soundKit } from '../audio/soundKit.ts';

/** A kit module by its path from the project's root, and what it holds. */
export interface KitModule { file: string, kit: Kit }

export const KITS: readonly KitModule[] = [
  // The kits by thing
  { file: 'src/world/kits/concrete.ts', kit: concrete },
  { file: 'src/world/kits/concretePaint.ts', kit: concretePaint },
  { file: 'src/world/kits/farmAnimals.ts', kit: farmAnimals },
  { file: 'src/world/kits/pig.ts', kit: pig },
  { file: 'src/world/kits/stockGear.ts', kit: stockGear },
  { file: 'src/world/kits/streetFurniture.ts', kit: streetFurniture },
  { file: 'src/world/kits/safetySigns.ts', kit: safetySigns },
  { file: 'src/world/kits/animalParts.ts', kit: animalParts },
  { file: 'src/world/kits/fencing.ts', kit: fencing },
  { file: 'src/world/kits/gates.ts', kit: gates },
  { file: 'src/world/kits/ground.ts', kit: ground },
  { file: 'src/world/kits/metal.ts', kit: metal },
  { file: 'src/world/kits/baleSpike.ts', kit: baleSpike },
  { file: 'src/world/kits/nature.ts', kit: nature },
  { file: 'src/world/kits/oak.ts', kit: oak },
  { file: 'src/world/kits/willow.ts', kit: willow },
  { file: 'src/world/kits/palette.ts', kit: palette },
  { file: 'src/world/kits/stone.ts', kit: stone },
  { file: 'src/world/kits/roads.ts', kit: roads },
  { file: 'src/world/kits/detailLayer.ts', kit: detailLayer },
  { file: 'src/world/kits/heapStone.ts', kit: heapStone },
  { file: 'src/world/kits/timber.ts', kit: timber },
  { file: 'src/world/kits/walls.ts', kit: walls },
  { file: 'src/world/kits/copedWall.ts', kit: copedWalls },
  { file: 'src/world/kits/workshop.ts', kit: workshop },
  { file: 'src/world/kits/cables.ts', kit: cables },
  { file: 'src/world/kits/water.ts', kit: water },
  { file: 'src/world/kits/wornSteel.ts', kit: wornSteel },
  { file: 'src/world/kits/numberPlates.ts', kit: numberPlates },
  // The buildings'
  { file: 'src/world/villageKit.ts', kit: villageKit },
  { file: 'src/world/outbuildingProps.ts', kit: outbuildingProps },
  { file: 'src/world/villageTextures.ts', kit: villageTextures },
  // The places'
  { file: 'src/world/yardKit.ts', kit: yardKit },
  { file: 'src/world/dairyKit.ts', kit: dairyKit },
  { file: 'src/world/orchardKit.ts', kit: orchardKit },
  { file: 'src/world/entranceKit.ts', kit: entranceKit },
  { file: 'src/world/bayKit.ts', kit: bayKit },
  { file: 'src/world/relicKit.ts', kit: relicKit },
  // The vehicles' detail kit
  { file: 'src/vehicle/detail/beltFit.ts', kit: beltFitDetail },
  { file: 'src/vehicle/detail/belts.ts', kit: beltsDetail },
  { file: 'src/vehicle/detail/brakes.ts', kit: brakesDetail },
  { file: 'src/vehicle/detail/budgets.ts', kit: budgetsDetail },
  { file: 'src/vehicle/detail/cabControls.ts', kit: cabControlsDetail },
  { file: 'src/vehicle/detail/carSeats.ts', kit: carSeatsDetail },
  { file: 'src/vehicle/detail/doorCards.ts', kit: doorCardsDetail },
  { file: 'src/vehicle/detail/moulded.ts', kit: mouldedDetail },
  { file: 'src/vehicle/detail/cableTies.ts', kit: cableTiesDetail },
  { file: 'src/vehicle/detail/chainDrive.ts', kit: chainDriveDetail },
  { file: 'src/vehicle/detail/decals.ts', kit: decalsDetail },
  { file: 'src/vehicle/detail/fittings.ts', kit: fittingsDetail },
  { file: 'src/world/kits/fixings.ts', kit: fixings },
  { file: 'src/vehicle/detail/lamps.ts', kit: lampsDetail },
  { file: 'src/world/kits/linkChain.ts', kit: linkChainDetail },
  { file: 'src/vehicle/detail/mirrors.ts', kit: mirrorsDetail },
  { file: 'src/vehicle/detail/paintSurface.ts', kit: paintSurfaceDetail },
  { file: 'src/vehicle/detail/parts.ts', kit: partsDetail },
  { file: 'src/vehicle/detail/plastics.ts', kit: plasticsDetail },
  { file: 'src/vehicle/barPieces.ts', kit: barPiecesDetail },
  { file: 'src/vehicle/detail/radios.ts', kit: radiosDetail },
  { file: 'src/vehicle/detail/realSizes.ts', kit: realSizesDetail },
  { file: 'src/vehicle/detail/roadWheels.ts', kit: roadWheelsDetail },
  { file: 'src/vehicle/detail/seats.ts', kit: seatsDetail },
  { file: 'src/vehicle/detail/sports.ts', kit: sportsDetail },
  { file: 'src/vehicle/detail/steeringWheel.ts', kit: steeringWheelDetail },
  { file: 'src/vehicle/detail/switchgear.ts', kit: switchgearDetail },
  { file: 'src/vehicle/detail/touchWear.ts', kit: touchWearDetail },
  { file: 'src/vehicle/detail/tread.ts', kit: treadDetail },
  { file: 'src/vehicle/detail/trim.ts', kit: trimDetail },
  { file: 'src/vehicle/detail/wear.ts', kit: wearDetail },
  { file: 'src/vehicle/detail/winches.ts', kit: winchesDetail },
  // The effects' and the sound's (#1896)
  { file: 'src/effects/puffKit.ts', kit: puffKit },
  { file: 'src/audio/soundKit.ts', kit: soundKit },
];
