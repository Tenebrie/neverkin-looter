import type { ItemDef } from '../sim/api.ts';
import { outfits } from './allOutfits.ts';
import { getOutfitItems } from './defineOutfit.ts';
import { ashSpear } from './items/ashSpear.ts';
import { bloodletterCleaver } from './items/bloodletterCleaver.ts';
import { capacitorVest } from './items/capacitorVest.ts';
import { copperAntenna } from './items/copperAntenna.ts';
import { kindlingPouch } from './items/kindlingPouch.ts';
import { shatterglassGauntlets } from './items/shatterglassGauntlets.ts';
import { sporeCrown } from './items/sporeCrown.ts';
import { staticSneakers } from './items/staticSneakers.ts';
import { thermos } from './items/thermos.ts';
import { emitterBelt } from './items/emitterBelt.ts';
import { firefightersCoat } from './items/firefightersCoat.ts';
import { flarePistol } from './items/flarePistol.ts';
import { frostMittens } from './items/frostMittens.ts';
import { harbourCutlass } from './items/harbourCutlass.ts';
import { hatchet } from './items/hatchet.ts';
import { lightningStaff } from './items/lightningStaff.ts';
import { paringKnife } from './items/paringKnife.ts';
import { patchworkSkirt } from './items/patchworkSkirt.ts';
import { pointedHat } from './items/pointedHat.ts';
import { quiltedVest } from './items/quiltedVest.ts';
import { ropeBelt } from './items/ropeBelt.ts';
import { saddlebags } from './items/saddlebags.ts';
import { softBoots } from './items/softBoots.ts';
import { silverNeedle } from './items/silverNeedle.ts';
import { tarotDeck } from './items/tarotDeck.ts';
import { weldingGloves } from './items/weldingGloves.ts';
import { workGloves } from './items/workGloves.ts';

/** Every kind of item. */
export const items = {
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
    paringKnife,
    hatchet,
    harbourCutlass,
    flarePistol,
    lightningStaff,
    tarotDeck,
    silverNeedle,
    ashSpear,
    // Curios, which do more than their stats.
    shatterglassGauntlets,
    kindlingPouch,
    staticSneakers,
    bloodletterCleaver,
    thermos,
    capacitorVest,
    sporeCrown,
    copperAntenna,
    // Base items, in outfits.
    ...getOutfitItems(outfits),
} satisfies Record<string, ItemDef>;
