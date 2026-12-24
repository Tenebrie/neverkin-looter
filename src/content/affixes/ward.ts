import type { BuffDef } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Ward: answers through the barrier, as it breaks and as it comes back. They do nothing without a
// barrier from somewhere else, which bases give. Only supporting items have them.

const ward = {
    kind: 'prefix',
    family: 'ward',
    rollsOn: {
        weapon: ['supporting'],
        torso: ['supporting'],
        back: ['supporting'],
        waist: ['supporting'],
        legs: ['supporting'],
    },
} as const satisfies AffixFamily;

export const quickcharge = defineAffix({
    ...ward,
    name: 'Quickcharge',
    tiers: [{ level: 1, min: 1, max: 1 }],
    stats: (value) => ({ barrierSooner: value }),
});

/** How far the friends may be, in world units. */
const SHARED_REACH = 6;
const SHARED_SECONDS = 6;

/** What friends get when the wearer's barrier breaks. */
export const sharedBarrier: BuffDef = {
    name: 'Shared barrier',
    description: `A barrier from another player whose own broke. Lasts ${SHARED_SECONDS} s.`,
    icon: 'M12 2 L20 5 V11 C20 16 16.5 20 12 22 C7.5 20 4 16 4 11 V5 Z M8 11 H16 V13 H8 Z M11 8 H13 V16 H11 Z',
    theme: { hot: 0xeafcff, main: 0x7fd8ff, deep: 0x1a4a7a },
    seconds: SHARED_SECONDS,
    // A stack for each point, so that the affix's value decides how much.
    maxStacks: 1000,
    strongestStays: true,
    stats: { barrier: 1 },
};

/** Co-op: protects, and never multiplies damage. */
export const sharing = defineAffix({
    ...ward,
    name: 'Sharing',
    tiers: [{ level: 1, min: 10, max: 10 }],
    grows: true,
    describe: (value) =>
        `When your barrier breaks, other players within ${SHARED_REACH} m gain ${value} barrier for ${SHARED_SECONDS} s.`,
    react: {
        barrier(ctx, change) {
            if (change !== 'broken') return;
            for (const friend of ctx.friendsNear(ctx.wearer.position, SHARED_REACH)) {
                if (friend === ctx.wearer) continue;
                ctx.give(friend, 'sharedBarrier', Math.round(ctx.value));
            }
        },
    },
});

/** How far the force reaches, in world units. */
const RETORT_RADIUS = 3;
/** The share of spell power that it adds. */
const RETORT_SPELL = 0.5;

export const retorting = defineAffix({
    ...ward,
    name: 'Retorting',
    tiers: [{ level: 1, min: 6, max: 6 }],
    grows: true,
    describe: (value) =>
        `When your barrier breaks, deals ${value} + [[${RETORT_SPELL * 100}%|Spell Power]] as force to enemies within ${RETORT_RADIUS} m.`,
    react: {
        barrier(ctx, change) {
            if (change !== 'broken') return;
            const amount = ctx.value + RETORT_SPELL * ctx.statsOf(ctx.wearer).spellPower;
            ctx.explode(ctx.wearer.position, RETORT_RADIUS, amount, { force: 1 });
        },
    },
});
