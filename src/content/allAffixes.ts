import type { AffixDef } from '../sim/api.ts';
import { charged } from './affixes/charge.ts';
import { honed } from './affixes/edge.ts';
import { brisk } from './affixes/haste.ts';
import { light, purposeful, quick, quiet } from './affixes/movementFamily.ts';
import { ofLastOrders } from './affixes/ofLastOrders.ts';
import { ofNerve } from './affixes/ofNerve.ts';
import { ofPlanting } from './affixes/ofPlanting.ts';
import { ofTheHarvest } from './affixes/ofTheHarvest.ts';
import { ofTheLeech } from './affixes/ofTheLeech.ts';
import { ofTheLifeline } from './affixes/ofTheLifeline.ts';
import { ofTheOpening } from './affixes/ofTheOpening.ts';
import { ofTheSidestep } from './affixes/ofTheSidestep.ts';
import { padded, riveted } from './affixes/plate.ts';
import { cruel, keen, measured } from './affixes/precision.ts';
import { hale, stubborn } from './affixes/vigour.ts';
import { fireproof, insulated, lined, scrubbed } from './affixes/weather.ts';

/**
 * Every affix, by the id that items keep. Never rename one that has dropped: owned items would lose
 * it. Each family is a file in `affixes`.
 */
export const affixes = {
    // Prefixes: power.
    honed,
    charged,
    keen,
    cruel,
    measured,
    brisk,
    riveted,
    padded,
    hale,
    stubborn,
    insulated,
    fireproof,
    lined,
    scrubbed,
    quick,
    purposeful,
    light,
    quiet,
    // Suffixes: habits.
    ofTheSidestep,
    ofPlanting,
    ofTheOpening,
    ofNerve,
    ofTheHarvest,
    ofTheLeech,
    ofLastOrders,
    ofTheLifeline,
} satisfies Record<string, AffixDef>;
