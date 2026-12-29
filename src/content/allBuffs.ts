import type { BuffDef } from '../sim/api.ts';
import { practiceFriendBuffs } from './actors/practiceFriend.ts';
import { rapidSlashes } from './affixes/ofRapidSlashes.ts';
import { overlocked } from './items/overlock.ts';
import { lifeline } from './affixes/ofTheLifeline.ts';
import { foolBuffs } from './actors/fools.ts';
import { braced, steadfastArmor } from './affixes/reprisal.ts';
import { sharedBarrier } from './affixes/ward.ts';
import { ailmentBuffs } from './ailments.ts';
import { bossAlignments } from './bossAlignments.ts';
import { broken } from './breakBar.ts';
import { conditions, controlBuildUps } from './conditions.ts';
import { conga } from './congaLine.ts';
import { divaBuffs } from './actors/fountainDiva/divaParts.ts';
import { difficultyBuffs } from './difficulties.ts';
import { dizzy } from './dizziness.ts';
import { eliteBuffs } from './eliteModifiers.ts';
import { capacitor } from './items/capacitorVest.ts';
import { riding } from './items/highHorse/highHorse.ts';
import { nailed } from './items/shelfDefense.ts';
import { sparked } from './items/staticSneakers.ts';
import { askedFor } from './skills/refreshments.ts';
import { inTheWay, toppled } from './obstacles.ts';
import { ribbonBuffs } from './ribbons.ts';
import { riftborn } from './riftPower.ts';
import { judged } from './skills/judgement.ts';
import { provoked } from './skills/youFool.ts';
import { sapflowing } from './skills/sapflow.ts';
import { clearanceBuffs } from './skills/everythingMustGo/everythingMustGo.ts';
import { shielded } from './skills/shieldFriends.ts';
import { fury } from './skills/guardiansFury.ts';
import { trespassing } from './skills/natureReserve.ts';
import { rhythm } from './skills/aerialSlam.ts';
import { drawing } from './skills/fabulousDraw.ts';
import { goingEasy } from './warnedAttacks.ts';
import { warded } from './skills/wardFriends.ts';
import { burstStars } from './orbitingStars.ts';
import { suffocationBuffs } from './suffocation.ts';
import { tarotBuffs } from './tarotCards.ts';
import { sapBuffs } from './treeSap.ts';

export const buffs = {
    ...tarotBuffs,
    ...ailmentBuffs,
    judged,
    provoked,
    ...sapBuffs,
    sapflowing,
    rhythm,
    drawing,
    fury,
    trespassing,
    ...conditions,
    ...suffocationBuffs,
    ...burstStars,
    ...controlBuildUps,
    broken,
    ...bossAlignments,
    ...eliteBuffs,
    riftborn,
    goingEasy,
    ...difficultyBuffs,
    shielded,
    warded,
    capacitor,
    sparked,
    nailed,
    riding,
    lifeline,
    sharedBarrier,
    braced,
    rapidSlashes,
    overlocked,
    steadfastArmor,
    ...ribbonBuffs,
    conga,
    dizzy,
    ...practiceFriendBuffs,
    ...foolBuffs,
    ...clearanceBuffs,
    ...divaBuffs,
    inTheWay,
    toppled,
    askedFor,
} satisfies Record<string, BuffDef>;
