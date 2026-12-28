import type { ItemDef } from '../sim/api.ts';
import { outfits } from './allOutfits.ts';
import { getOutfitItems } from './defineOutfit.ts';
import { ballastGun } from './items/ballastGun.ts';
import { boathookPike } from './items/boathookPike.ts';
import { fencingFoil } from './items/fencingFoil.ts';
import { gildedArcana } from './items/gildedArcana.ts';
import { pylonStaff } from './items/pylonStaff.ts';
import { rivetGun } from './items/rivetGun.ts';
import { sailmakersNeedle } from './items/sailmakersNeedle.ts';
import { swordcane } from './items/swordcane.ts';
import { tidewardensSabre } from './items/tidewardensSabre.ts';
import { ashSpear } from './items/ashSpear.ts';
import { bloodletterCleaver } from './items/bloodletterCleaver.ts';
import { highHorse } from './items/highHorse/highHorse.ts';
import { honseMask } from './items/honseMask/honseMask.ts';
import { shelfDefense } from './items/shelfDefense.ts';
import { capacitorVest } from './items/capacitorVest.ts';
import { copperAntenna } from './items/copperAntenna.ts';
import { kindlingPouch } from './items/kindlingPouch.ts';
import { shatterglassGauntlets } from './items/shatterglassGauntlets.ts';
import { sporeCrown } from './items/sporeCrown.ts';
import { staticSneakers } from './items/staticSneakers.ts';
import { overlock } from './items/overlock.ts';
import { theFence } from './items/theFence.ts';
import { thermos } from './items/thermos.ts';
import { emitterBelt } from './items/emitterBelt.ts';
import { firefightersCoat } from './items/firefightersCoat.ts';
import { flarePistol } from './items/flarePistol.ts';
import { boltThrower } from './items/boltThrower.ts';
import { nailGun } from './items/nailGun.ts';
import { frostMittens } from './items/frostMittens.ts';
import { harbourCutlass } from './items/harbourCutlass.ts';
import { lightningStaff } from './items/lightningStaff.ts';
import { patchworkSkirt } from './items/patchworkSkirt.ts';
import { pointedHat } from './items/pointedHat.ts';
import { quiltedVest } from './items/quiltedVest.ts';
import { ropeBelt } from './items/ropeBelt.ts';
import { saddlebags } from './items/saddlebags.ts';
import { softBoots } from './items/softBoots.ts';
import { silverNeedle } from './items/silverNeedle.ts';
import { talons } from './items/talons.ts';
import { tarotDeck } from './items/tarotDeck.ts';
import { weldingGloves } from './items/weldingGloves.ts';
import { workGloves } from './items/workGloves.ts';
import { chaoticWindingKey } from './items/chaoticWindingKey.ts';
import { mirroredWindingKey } from './items/mirroredWindingKey.ts';
import { windingKey } from './items/windingKey.ts';
import { orangeThread } from './items/orangeThread.ts';
import { whiteThread } from './items/whiteThread.ts';
import { yellowThread } from './items/yellowThread.ts';
import { snowGlobe } from './items/snowGlobe.ts';
import { blueThread } from './items/blueThread.ts';
import { elevatorButton } from './items/elevatorButton.ts';
import { spiritLevel } from './items/spiritLevel.ts';

/** Every kind of item. */
export const items = {
    // Mementos, which are used up on other items.
    whiteThread,
    blueThread,
    yellowThread,
    orangeThread,
    windingKey,
    mirroredWindingKey,
    chaoticWindingKey,
    snowGlobe,
    spiritLevel,
    elevatorButton,
    pointedHat,
    quiltedVest,
    firefightersCoat,
    patchworkSkirt,
    softBoots,
    workGloves,
    frostMittens,
    weldingGloves,
    ropeBelt,
    emitterBelt,
    saddlebags,
    // Weapons, a base for low levels and one for high ones of each kind.
    harbourCutlass,
    tidewardensSabre,
    fencingFoil,
    swordcane,
    flarePistol,
    rivetGun,
    nailGun,
    boltThrower,
    lightningStaff,
    pylonStaff,
    tarotDeck,
    gildedArcana,
    silverNeedle,
    sailmakersNeedle,
    ashSpear,
    boathookPike,
    ballastGun,
    // Curios, which do more than their stats.
    shatterglassGauntlets,
    kindlingPouch,
    staticSneakers,
    bloodletterCleaver,
    overlock,
    theFence,
    thermos,
    capacitorVest,
    shelfDefense,
    highHorse,
    honseMask,
    sporeCrown,
    copperAntenna,
    // Part of a body.
    talons,
    // Base items, in outfits.
    ...getOutfitItems(outfits),
} satisfies Record<string, ItemDef>;
