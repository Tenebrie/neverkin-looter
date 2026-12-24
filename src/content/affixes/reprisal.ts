import type { BuffDef } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Reprisal: answers a monster that hits the wearer up close. What a hit came from isn't known, so
// "in melee" is a hit from a monster within reach.

/** How close the monster has to be, in world units: about as far as a monster's swing reaches. */
const MELEE = 3;

/** What each of them starts with. The glossary says when that is. */
const REVENGE = '*[[Revenge (Melee)]]:*';

const reprisal = {
    kind: 'prefix',
    family: 'reprisal',
    rollsOn: { torso: 'any', legs: 'any', back: 'any', waist: 'any', feet: 'any', hooves: 'any' },
} as const satisfies AffixFamily;

/** The share of the wearer's armor that the spikes add. */
const SPIKE_ARMOR = 0.2;

export const spiked = defineAffix({
    ...reprisal,
    name: 'Spiked',
    tiers: [{ level: 1, min: 4, max: 4 }],
    grows: true,
    describe: (value) =>
        `${REVENGE} the monster takes ${value} + ${SPIKE_ARMOR * 100}% of your armor as physical damage`,
    react: {
        struck(ctx, { by }) {
            if (!ctx.opponentsNear(ctx.wearer.position, MELEE).includes(by)) return;
            const amount = ctx.value + SPIKE_ARMOR * ctx.statsOf(ctx.wearer).armor;
            ctx.damage(by, amount, { physical: 1 });
        },
    },
});

/** How long the brace waits for the next hit, in seconds. */
const BRACED_SECONDS = 2;
/** How much more the next hit deals, in percent. Bracing rolls this. */
const BRACED_MORE = 15;

export const braced: BuffDef = {
    name: 'Braced',
    description: `The next hit of a skill within ${BRACED_SECONDS} s deals ${BRACED_MORE}% more.`,
    icon: 'M4 20 L10 14 L8 12 L14 6 L12 4 L20 4 L20 12 L18 10 L12 16 L10 14 L6 20 Z',
    theme: { hot: 0xfff2d0, main: 0xffb84a, deep: 0x7a4a10 },
    seconds: BRACED_SECONDS,
    nextHit: { moreDamage: BRACED_MORE / 100 },
};

export const bracing = defineAffix({
    ...reprisal,
    name: 'Bracing',
    tiers: [{ level: 1, min: BRACED_MORE, max: BRACED_MORE }],
    describe: (value) =>
        `${REVENGE} your next hit within ${BRACED_SECONDS} s deals ${value}% [[more]] damage`,
    react: {
        struck(ctx, { by }) {
            if (!ctx.opponentsNear(ctx.wearer.position, MELEE).includes(by)) return;
            ctx.give(ctx.wearer, 'braced');
        },
    },
});

const STEADFAST_SECONDS = 3;
const STEADFAST_TIMES = 3;
/** The armor that one hit gives. Steadfast rolls this, and it grows with the item. */
const STEADFAST_ARMOR = 6;

export const steadfastArmor: BuffDef = {
    name: 'Steadfast',
    description: `Armor from standing up to blows, for ${STEADFAST_SECONDS} s after the last one.`,
    icon: 'M12 2 L20 6 V12 C20 17 16 21 12 22 C8 21 4 17 4 12 V6 Z M9 8 V16 H15 V14 H11 V8 Z',
    theme: { hot: 0xf4f0e8, main: 0xc8bca8, deep: 0x5a5040 },
    seconds: STEADFAST_SECONDS,
    // A stack for each point of armor, so that the affix's value decides how much, and how much at
    // most.
    maxStacks: 100,
    stats: { armor: 1 },
};

export const steadfast = defineAffix({
    ...reprisal,
    name: 'Steadfast',
    tiers: [{ level: 1, min: STEADFAST_ARMOR, max: STEADFAST_ARMOR }],
    grows: true,
    describe: (value) =>
        `${REVENGE} +${value} armor for ${STEADFAST_SECONDS} s, up to ${STEADFAST_TIMES} times`,
    react: {
        struck(ctx, { by }) {
            if (!ctx.opponentsNear(ctx.wearer.position, MELEE).includes(by)) return;
            const each = Math.round(ctx.value);
            const missing = each * STEADFAST_TIMES - ctx.stacksOf(ctx.wearer, 'steadfastArmor');
            ctx.give(ctx.wearer, 'steadfastArmor', Math.max(0, Math.min(each, missing)));
        },
    },
});
