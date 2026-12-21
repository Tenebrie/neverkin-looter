import type { ItemDef } from '../sim/api.ts';
import { ashSpear } from './items/ashSpear.ts';
import { emitterBelt } from './items/emitterBelt.ts';
import { firefightersCoat } from './items/firefightersCoat.ts';
import { flarePistol } from './items/flarePistol.ts';
import { frostMittens } from './items/frostMittens.ts';
import { hatchet } from './items/hatchet.ts';
import { paringKnife } from './items/paringKnife.ts';
import { patchworkSkirt } from './items/patchworkSkirt.ts';
import { pointedHat } from './items/pointedHat.ts';
import { quiltedVest } from './items/quiltedVest.ts';
import { ropeBelt } from './items/ropeBelt.ts';
import { saddlebags } from './items/saddlebags.ts';
import { softBoots } from './items/softBoots.ts';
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
    flarePistol,
    tarotDeck,
    ashSpear,
} satisfies Record<string, ItemDef>;
