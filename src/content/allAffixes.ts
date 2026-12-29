import type { AffixDef } from '../sim/api.ts';
import { vampiric } from './affixes/vampiric.ts';
import { againstStatus } from './affixes/againstStatus.ts';
import { alignments } from './affixes/alignment.ts';
import {
    supportingOneHanded,
    supportingTwoHanded,
    turned,
    worriedOneHanded,
    worriedTwoHanded,
} from './affixes/altered.ts';
import { brimming } from './affixes/brimming.ts';
import {
    festering,
    frosted,
    jarring,
    dazzling,
    lacerating,
    smouldering,
    sparking,
} from './affixes/buildUp.ts';
import {
    blazing,
    dizzying,
    spellbinding,
    glacial,
    mighty,
    serrated,
    soothing,
    thunderous,
    virulent,
} from './affixes/mightFamily.ts';
import { ferocious, precise } from './affixes/criticalFamily.ts';
import { hasty, rhythmic } from './affixes/paceFamily.ts';
import { humming, slippery, spiked, sturdy } from './affixes/guardFamily.ts';
import { resinous, sprouting } from './affixes/resourceFamily.ts';
import { light, quiet } from './affixes/lightAndQuiet.ts';
import { nimble, springy, unbothered } from './affixes/evasionFamily.ts';
import { purposeful, quick, restless } from './affixes/movementFamily.ts';
import { ofFootwork } from './affixes/ofFootwork.ts';
import { ofLastOrders } from './affixes/ofLastOrders.ts';
import { ofRapidSlashes } from './affixes/ofRapidSlashes.ts';
import { ofTheHarvest } from './affixes/ofTheHarvest.ts';
import { ofTheLifeline } from './affixes/ofTheLifeline.ts';
import { ofTheOpening } from './affixes/ofTheOpening.ts';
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
import {
    honse1,
    honse2,
    honse3,
    honse4,
    honse5,
    honse6,
} from './items/honseMask/honseMaskAffixes.ts';
import { heavySaddle, ofTheCharge, ofTheHighSeat } from './items/highHorse/highHorseAffixes.ts';
import { ofTheExtensionCord, ofTheLightningRod } from './affixes/lightningFamily.ts';
import { statsWithCondition } from './affixes/statWithCondition.ts';
import { airing, rested } from './affixes/recovery.ts';
import { healthy } from './affixes/healthy.ts';
import { cushioned, padded } from './affixes/paddingFamily.ts';
import { stubborn } from './affixes/stubborn.ts';
import { sealed } from './affixes/sealed.ts';
import { retorting, sharing } from './affixes/ward.ts';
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
    ...turned,
    ...alignments,
    sparking,
    smouldering,
    frosted,
    festering,
    lacerating,
    jarring,
    dazzling,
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
    spellbinding,
    precise,
    ferocious,
    hasty,
    rhythmic,
    sturdy,
    slippery,
    humming,
    spiked,
    healthy,
    stubborn,
    rested,
    airing,
    vampiric,
    resinous,
    sprouting,
    sealed,
    sharing,
    retorting,
    bracing,
    steadfast,
    insulated,
    fireproof,
    lined,
    scrubbed,
    anatine,
    padded,
    cushioned,
    quick,
    purposeful,
    restless,
    light,
    quiet,
    nimble,
    springy,
    unbothered,
    // Suffixes: habits, and whatever has a condition.
    brimming,
    ofTheLightningRod,
    ofTheExtensionCord,
    ofFootwork,
    ...statsWithCondition,
    ofTheOpening,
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
