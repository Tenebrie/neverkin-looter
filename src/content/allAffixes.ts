import type { AffixDef } from '../sim/api.ts';
import { vampiric } from './affixes/vampiric.ts';
import { againstStatus } from './affixes/againstStatus.ts';
import { barbed, galvanised, leaden, rimed, searing, venomous } from './affixes/alignment.ts';
import {
    supportingOneHanded,
    supportingTwoHanded,
    worriedOneHanded,
    worriedTwoHanded,
    kindled,
    rimebound,
    electrified,
    weighted,
    healing,
    honedPhysical,
} from './affixes/altered.ts';
import { brimming } from './affixes/brimming.ts';
import {
    festering,
    frosted,
    jarring,
    lacerating,
    smouldering,
    sparking,
} from './affixes/buildUp.ts';
import {
    ofCleanSheets,
    ofMorningCoffee,
    ofNerve,
    ofTheCorneredRat,
    ofTheEarlyBird,
    ofTheLastStand,
} from './affixes/healthState.ts';
import {
    blazing,
    dizzying,
    glacial,
    mighty,
    serrated,
    soothing,
    thunderous,
    virulent,
} from './affixes/mightFamily.ts';
import { ferocious, precise } from './affixes/criticalFamily.ts';
import { hasty, rhythmic } from './affixes/paceFamily.ts';
import { humming, spiked, sturdy } from './affixes/guardFamily.ts';
import { resinous, sprouting } from './affixes/resourceFamily.ts';
import { light, quiet } from './affixes/evasiveFamilies.ts';
import { purposeful, quick, restless } from './affixes/movementFamily.ts';
import { ofFootwork } from './affixes/ofFootwork.ts';
import { ofLastOrders } from './affixes/ofLastOrders.ts';
import { ofPlanting } from './affixes/ofPlanting.ts';
import { ofRapidSlashes } from './affixes/ofRapidSlashes.ts';
import { ofTheHarvest } from './affixes/ofTheHarvest.ts';
import { ofTheLifeline } from './affixes/ofTheLifeline.ts';
import { ofTheOpening } from './affixes/ofTheOpening.ts';
import { ofTheBananaPeel, ofThePirouette, ofTheSidestep } from './affixes/sidestepFamily.ts';
import { cruel, exploiting, keenEyed } from './affixes/opportunist.ts';
import { bracing, steadfast } from './affixes/reprisal.ts';
import { flourishing, ofTheFreeHand, poised } from './affixes/singleWielding.ts';
import {
    ofDelicateFrame,
    ofSlowUptake,
    ofTemporalDilation,
    ofTheLateHare,
} from './affixes/stretchedWords.ts';
import { daring, preening, puffing, strutting } from './affixes/swashbuckler.ts';
import { ofExpressDelivery, ofTheOptimist, ofThePackMule } from './affixes/packedBag.ts';
import { honse1, honse2, honse3, honse4, honse5, honse6 } from './affixes/honse.ts';
import { heavySaddle, ofTheCharge, ofTheHighSeat } from './affixes/saddled.ts';
import { ofTheExtensionCord, ofTheLightningRod } from './affixes/lightningFamily.ts';
import { healthy, rested } from './affixes/vigor.ts';
import { quickcharge, retorting, sharing } from './affixes/ward.ts';
import { anatine, fireproof, insulated, lined, scrubbed } from './affixes/weather.ts';

/**
 * Every affix, by the id that items keep. Never rename one that has dropped: owned items would lose
 * it. Each family is a file in `affixes`.
 */
export const affixes = {
    // Prefixes: what hits carry, how one answers, and plain stats.
    supportingOneHanded,
    supportingTwoHanded,
    worriedOneHanded,
    worriedTwoHanded,
    kindled,
    rimebound,
    electrified,
    weighted,
    healing,
    honedPhysical,
    galvanised,
    searing,
    rimed,
    venomous,
    leaden,
    barbed,
    sparking,
    smouldering,
    frosted,
    festering,
    lacerating,
    jarring,
    keenEyed,
    cruel,
    exploiting,
    poised,
    flourishing,
    daring,
    puffing,
    strutting,
    preening,
    mighty,
    soothing,
    serrated,
    blazing,
    virulent,
    thunderous,
    glacial,
    dizzying,
    precise,
    ferocious,
    hasty,
    rhythmic,
    sturdy,
    humming,
    spiked,
    healthy,
    rested,
    vampiric,
    resinous,
    sprouting,
    quickcharge,
    sharing,
    retorting,
    bracing,
    steadfast,
    insulated,
    fireproof,
    lined,
    scrubbed,
    anatine,
    quick,
    purposeful,
    restless,
    light,
    quiet,
    // Suffixes: habits, and whatever has a condition.
    brimming,
    ofTheLightningRod,
    ofTheExtensionCord,
    ofFootwork,
    ofTheOptimist,
    ofExpressDelivery,
    ofThePackMule,
    ofTheSidestep,
    ofThePirouette,
    ofTheBananaPeel,
    ofPlanting,
    ofTheOpening,
    ofNerve,
    ofTheLastStand,
    ofTheCorneredRat,
    ofTheEarlyBird,
    ofMorningCoffee,
    ofCleanSheets,
    ofTemporalDilation,
    ofTheLateHare,
    ofSlowUptake,
    ofDelicateFrame,
    ...againstStatus,
    ofTheHarvest,
    ofLastOrders,
    ofTheLifeline,
    ofTheFreeHand,
    ofRapidSlashes,
    // Only on a real saddle, which always has them.
    heavySaddle,
    honse1,
    honse2,
    honse3,
    honse4,
    honse5,
    honse6,
    ofTheHighSeat,
    ofTheCharge,
} satisfies Record<string, AffixDef>;
