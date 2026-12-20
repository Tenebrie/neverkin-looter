import type { BuffDef } from '../sim/api.ts';
import { broken } from './breakBar.ts';
import { airborne } from './skills/hindKick.ts';
import { judged } from './skills/judgement.ts';
import { bleeding, impaled, pinned } from './skills/pinningSpear.ts';
import { sapflowing } from './skills/sapflow.ts';
import { rhythm } from './skills/spearThrust.ts';
import { withered } from './skills/wither.ts';
import { tarotBuffs } from './tarotCards.ts';
import { sapBuffs } from './treeSap.ts';

export const buffs = {
    ...tarotBuffs,
    withered,
    judged,
    ...sapBuffs,
    sapflowing,
    rhythm,
    pinned,
    impaled,
    bleeding,
    airborne,
    broken,
} satisfies Record<string, BuffDef>;
