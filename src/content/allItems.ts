import type { ItemDef } from '../sim/api.ts';
import { ashSpear } from './items/ashSpear.ts';
import { hatchet } from './items/hatchet.ts';
import { paringKnife } from './items/paringKnife.ts';
import { patchworkSkirt } from './items/patchworkSkirt.ts';
import { pointedHat } from './items/pointedHat.ts';
import { quiltedVest } from './items/quiltedVest.ts';
import { ropeBelt } from './items/ropeBelt.ts';
import { saddlebags } from './items/saddlebags.ts';
import { softBoots } from './items/softBoots.ts';
import { workGloves } from './items/workGloves.ts';

/** Every kind of item. */
export const items = {
    pointedHat,
    quiltedVest,
    patchworkSkirt,
    softBoots,
    workGloves,
    ropeBelt,
    saddlebags,
    paringKnife,
    hatchet,
    ashSpear,
} satisfies Record<string, ItemDef>;
