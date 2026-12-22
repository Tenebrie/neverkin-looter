import type { EntityDef } from '../../sim/api.ts';
import { describeRiftPower } from '../riftPower.ts';

const violet = { hot: 0xf2dcff, main: 0x9a4dff, deep: 0x3a0f9c };

/** Opens and closes rifts. */
export const riftstone: EntityDef = {
    model: {
        name: 'riftstone',
        color: violet.main,
        light: { color: violet.main, intensity: 45, range: 11 },
    },
    vfx: { use: { style: 'nova', theme: violet, radius: 3 } },
    solid: 1.1,
    reach: 3,
    prompt(rift) {
        if (!rift) return 'Open a rift';
        if (rift.closesAt !== undefined) return 'Keep the rift open';
        return rift.completedAt !== undefined ? 'Close the rift' : 'Abandon the rift';
    },
    choices: (rift, openRiftLevel) =>
        rift
            ? []
            : Array.from({ length: openRiftLevel }, (_, index) => ({
                  value: index + 1,
                  label: `Level ${index + 1}`,
                  note: describeRiftPower(index + 1),
              })),
    interact(ctx) {
        // Someone who chose a level never means to close a rift that a friend opened meanwhile.
        if (ctx.choice !== undefined) ctx.openRift(ctx.choice);
        else if (!ctx.rift) ctx.openRift();
        else if (ctx.rift.closesAt === undefined) ctx.closeRift();
        else ctx.keepRift();
    },
};
