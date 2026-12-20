import type { ObjectDef } from '../sim/api.ts';

/** Things that stand around. Those without code are only in the way, or only pretty. */
export const objects = {
    riftstone: {
        solid: 1.1,
        reach: 3,
        prompt(rift) {
            if (!rift) return 'Open a rift';
            if (rift.closesAt !== undefined) return 'Keep the rift open';
            return rift.completedAt !== undefined ? 'Close the rift' : 'Abandon the rift';
        },
        interact(ctx) {
            if (!ctx.rift) ctx.openRift();
            else if (ctx.rift.closesAt === undefined) ctx.closeRift();
            else ctx.keepRift();
        },
    },
    portal: {
        reach: 1.1,
        touch: (ctx) => ctx.enterRift(),
    },
    exitPortal: {
        reach: 1.1,
        touch: (ctx) => ctx.goHome(),
    },
    /** The town was meant to be a hub zone. A typo made it a hug zone. */
    hugStatue: {
        solid: 1.3,
        reach: 2.8,
        prompt: () => 'Hug',
        interact() {},
    },
    bonfire: { solid: 0.9 },
    log: { solid: 0.5 },
    tent: { solid: 1.6 },
    stall: { solid: 1.3 },
    crate: { solid: 0.6 },
    lantern: { solid: 0.25 },
    tree: { solid: 0.5 },
    mushrooms: {},
    pillar: { solid: 0.85 },
    crystal: { solid: 0.5 },
    /** Stand where the way to the boss goes on. */
    wayTorch: {},
    /** Stand where a side room is. */
    sideTorch: {},
    rubble: {},
} satisfies Record<string, ObjectDef>;
