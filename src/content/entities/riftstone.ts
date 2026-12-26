import type { EntityDef } from '../../sim/api.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { collectionTable } from '../collectionTable.ts';
import { TOWN_SCALE } from '../townScale.ts';
import { describeRiftPower } from '../riftPower.ts';

/** The conduit: a rig around a hole in the deck, down to the Bloom. Opens and closes rifts. */
export const riftstone = {
    model: {
        name: 'file',
        file: 'slackwater/conduit',
        // As the town around it.
        scale: TOWN_SCALE,
        color: BLOOM_THEME.main,
        // Paler than the column, so that yellow steel stays yellow in it.
        light: { color: 0xa8ffc0, intensity: 60, range: 12 },
    },
    vfx: { use: { style: 'nova', theme: BLOOM_THEME, radius: 3 } },
    solid: 1.5,
    isTall: true,
    reach: 3.2 * TOWN_SCALE,
    prompt(rift) {
        if (!rift) return 'Open a rift';
        if (rift.closesAt !== undefined) return 'Keep the rift open';
        return rift.completedAt !== undefined ? 'Close the rift' : 'Abandon the rift';
    },
    tiers: (rift, openRiftLevel) =>
        rift
            ? []
            : collectionTable.tiers.map(({ from, to }) => ({
                  label: `Rifts ${from}–${to}`,
                  collects: { from, to },
                  levels: Array.from({ length: to - from + 1 }, (_, index) => ({
                      value: from + index,
                      note: describeRiftPower(from + index),
                      isOpen: from + index <= openRiftLevel,
                  })),
                  opensBy: `Beat the boss of rift ${from - 1} to open these`,
              })),
    interact(ctx) {
        // Someone who chose a level never means to close a rift that a friend opened meanwhile.
        if (ctx.choice !== undefined) ctx.openRift(ctx.choice);
        else if (!ctx.rift) ctx.openRift();
        else if (ctx.rift.closesAt === undefined) ctx.closeRift();
        else ctx.keepRift();
    },
} satisfies EntityDef;
