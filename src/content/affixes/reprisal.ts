import type { BuffDef } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';
import { MELEE } from '../gameWords.ts';

// Reprisal: answers a monster that hits the wearer up close. What a hit came from isn't known, so
// "in melee" is a hit from a monster within reach.

const reprisal = {
    kind: 'prefix',
    family: 'reprisal',
    rollsOn: { torso: 'any', legs: 'any', back: 'any', waist: 'any', feet: 'any', hooves: 'any' },
} as const satisfies AffixFamily;

export const spiked = defineAffix({
    ...reprisal,
    name: 'Spiked',
    tiers: [{ level: 1, min: 4, max: 4 }],
    grows: true,
    describe: (value) => `Deal ${value} Physical damage to your attacker when [[hit in melee]]`,
    react: {
        struck(ctx, { by }) {
            if (!ctx.opponentsNear(ctx.wearer.position, MELEE).includes(by)) return;
            ctx.damage(by, ctx.value, { physical: 1 });
        },
    },
});

export const braced: BuffDef = {
    name: 'Braced',
    description: 'The next hit of a skill deals that much more Physical damage.',
    icon: 'M4 20 L10 14 L8 12 L14 6 L12 4 L20 4 L20 12 L18 10 L12 16 L10 14 L6 20 Z',
    theme: { hot: 0xfff2d0, main: 0xffb84a, deep: 0x7a4a10 },
    // A stack for each point, so that the affix's value decides how much.
    maxStacks: 1000,
    showsAmount: true,
    nextHitDamage: { physical: 1 },
};

/** The brace waits for the next hit for as long as it is worn, and more blows add nothing to it. */
export const bracing = defineAffix({
    ...reprisal,
    name: 'Bracing',
    tiers: [{ level: 1, min: 10, max: 10 }],
    grows: true,
    describe: (value) =>
        `Your next hit deals +${value} Physical damage after being [[hit in melee]]`,
    ownBuffs: ['braced'],
    react: {
        struck(ctx, { by }) {
            if (!ctx.opponentsNear(ctx.wearer.position, MELEE).includes(by)) return;
            const missing = ctx.value - ctx.stacksOf(ctx.wearer, 'braced');
            if (missing > 0) ctx.give(ctx.wearer, 'braced', missing);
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
    maxStacks: 1000,
    stats: { armor: 1 },
};

export const steadfast = defineAffix({
    ...reprisal,
    name: 'Steadfast',
    tiers: [{ level: 1, min: STEADFAST_ARMOR, max: STEADFAST_ARMOR }],
    grows: true,
    describe: (value) =>
        `Gain +${value} armor for ${STEADFAST_SECONDS} s, up to ${STEADFAST_TIMES} times, after being [[hit in melee]]`,
    react: {
        struck(ctx, { by }) {
            if (!ctx.opponentsNear(ctx.wearer.position, MELEE).includes(by)) return;
            const each = Math.round(ctx.value);
            const missing = each * STEADFAST_TIMES - ctx.stacksOf(ctx.wearer, 'steadfastArmor');
            ctx.give(ctx.wearer, 'steadfastArmor', Math.max(0, Math.min(each, missing)));
        },
    },
});
