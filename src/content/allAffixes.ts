import type { AffixDef } from '../sim/api.ts';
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
import { light, purposeful, quick, quiet } from './affixes/movementFamily.ts';
import { ofFootwork } from './affixes/ofFootwork.ts';
import { ofLastOrders } from './affixes/ofLastOrders.ts';
import { ofPlanting } from './affixes/ofPlanting.ts';
import { ofRapidSlashes } from './affixes/ofRapidSlashes.ts';
import { ofTheHarvest } from './affixes/ofTheHarvest.ts';
import { ofTheLeech } from './affixes/ofTheLeech.ts';
import { ofTheLifeline } from './affixes/ofTheLifeline.ts';
import { ofTheOpening } from './affixes/ofTheOpening.ts';
import { ofTheSidestep } from './affixes/ofTheSidestep.ts';
import { cruel, exploiting, keenEyed } from './affixes/opportunist.ts';
import { bracing, spiked, steadfast } from './affixes/reprisal.ts';
import { flourishing, ofTheFreeHand, poised } from './affixes/singleWielding.ts';
import {
    ofDelicateFrame,
    ofSlowUptake,
    ofTemporalDilation,
    ofTheLateHare,
} from './affixes/stretchedWords.ts';
import { daring, preening, puffing, strutting } from './affixes/swashbuckler.ts';
import { ofExpressDelivery, ofTheOptimist, ofThePackMule } from './affixes/packedBag.ts';
import { healthy, ofEarlyNights, ofEarlySpring, resinous } from './affixes/vigor.ts';
import { quickcharge, retorting, sharing } from './affixes/ward.ts';
import { anatine, fireproof, insulated, lined, scrubbed } from './affixes/weather.ts';

/**
 * Every affix, by the id that items keep. Never rename one that has dropped: owned items would lose
 * it. Each family is a file in `affixes`.
 */
export const affixes = {
    // Prefixes: what hits carry, or how one answers.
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
    brimming,
    keenEyed,
    cruel,
    exploiting,
    poised,
    flourishing,
    daring,
    puffing,
    strutting,
    preening,
    healthy,
    resinous,
    quickcharge,
    sharing,
    retorting,
    spiked,
    bracing,
    steadfast,
    insulated,
    fireproof,
    lined,
    scrubbed,
    anatine,
    quick,
    purposeful,
    light,
    quiet,
    // Suffixes: habits.
    ofFootwork,
    ofEarlyNights,
    ofEarlySpring,
    ofTheOptimist,
    ofExpressDelivery,
    ofThePackMule,
    ofTheSidestep,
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
    ofTheLeech,
    ofLastOrders,
    ofTheLifeline,
    ofTheFreeHand,
    ofRapidSlashes,
} satisfies Record<string, AffixDef>;
