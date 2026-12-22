import type { BuffDef } from '../sim/api.ts';
import { lifeline } from './affixes/ofTheLifeline.ts';
import { braced, steadfastArmor } from './affixes/reprisal.ts';
import { sharedBarrier } from './affixes/ward.ts';
import { ailmentBuffs } from './ailments.ts';
import { broken } from './breakBar.ts';
import { conga } from './congaLine.ts';
import { eliteBuffs } from './eliteModifiers.ts';
import { capacitor } from './items/capacitorVest.ts';
import { sparked } from './items/staticSneakers.ts';
import { riftborn } from './riftPower.ts';
import { airborne } from './skills/hindKick.ts';
import { judged } from './skills/judgement.ts';
import { bleeding, impaled, pinned } from './skills/pinningSpear.ts';
import { sapflowing } from './skills/sapflow.ts';
import { shielded } from './skills/shieldFriends.ts';
import { rhythm } from './skills/spearThrust.ts';
import { warded } from './skills/wardFriends.ts';
import { withered } from './skills/wither.ts';
import { tarotBuffs } from './tarotCards.ts';
import { sapBuffs } from './treeSap.ts';

export const buffs = {
    ...tarotBuffs,
    ...ailmentBuffs,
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
    ...eliteBuffs,
    riftborn,
    shielded,
    warded,
    capacitor,
    sparked,
    lifeline,
    sharedBarrier,
    braced,
    steadfastArmor,
    conga,
} satisfies Record<string, BuffDef>;
