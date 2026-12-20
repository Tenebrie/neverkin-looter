import type { BuffDef } from '../sim/api.ts';

// What turns an ordinary monster into a special one. All of it is made of buffs, so that any monster
// can have any of it.

/** How special a monster is. */
const ranks = {
    /** Comes as a small pack that shares one modifier. */
    magic: {
        theme: { hot: 0xe0f0ff, main: 0x4a9cff, deep: 0x10409a },
        vfx: { tints: true },
        healthFactor: 3,
        damageDealt: 1.15,
        size: 1.2,
    },
    /** A small boss with a name, several modifiers, and a pack of its own. */
    rare: {
        theme: { hot: 0xfff4c8, main: 0xffc020, deep: 0x8a5a08 },
        vfx: { tints: true },
        // Mostly the same for all kinds, so that a small one is worth the name too.
        healthAdded: 130,
        healthFactor: 2.5,
        damageDealt: 1.3,
        size: 1.5,
        heavy: true,
        stamina: { amount: 22, regainedPerSecond: 0.5, broken: 'broken' },
        titled: true,
        castsOnDeath: 'relief',
    },
    /** What is left after one splits. */
    splinter: { healthFactor: 0.35, damageDealt: 0.6, size: 0.7 },
    /** A stack for every player after the first. */
    crowded: { maxStacks: 3, healthFactor: 1.5 },
} satisfies Record<string, BuffDef>;

const FRENZY_STEPS = 6;

const modifiers = {
    volatile: {
        name: 'Volatile',
        description: 'Explodes a moment after it dies.',
        theme: { hot: 0xffe9a0, main: 0xff6a14, deep: 0x8a1604 },
        vfx: { mark: 'embers' },
        castsOnDeath: 'volatileBurst',
    },
    frenzied: {
        name: 'Frenzied',
        description: 'Gets faster as it loses health.',
        theme: { hot: 0xffc0c0, main: 0xff2a3c, deep: 0x7a0410 },
        vfx: { mark: 'fumes' },
        onHit(ctx) {
            const wanted = Math.floor((1 - ctx.healthLeft) * FRENZY_STEPS);
            const { stacks = 0 } = ctx.self.buffs.frenzy ?? {};
            if (wanted > stacks) ctx.give('frenzy', wanted - stacks);
        },
    },
    splitting: {
        name: 'Splitting',
        description: 'Falls apart into smaller ones.',
        theme: { hot: 0xffe0ff, main: 0xe25cff, deep: 0x5a0a78 },
        vfx: { mark: 'twins' },
        castsOnDeath: 'splitApart',
    },
    stormbound: {
        name: 'Stormbound',
        description: 'Lightning keeps striking around it.',
        theme: { hot: 0xf0f8ff, main: 0x5ab4ff, deep: 0x1030a0 },
        vfx: { mark: 'static' },
        casts: { skill: 'stormStrikes', every: 2.6 },
    },
    warding: {
        name: 'Warding',
        description: 'Protects its pack for as long as it lives.',
        theme: { hot: 0xfff4d0, main: 0xffc83a, deep: 0x7a5008 },
        vfx: { mark: 'halo' },
        casts: { skill: 'wardFriends', every: 0.5 },
    },
    unshakable: {
        name: 'Unshakable',
        description: 'Hard to push around, until it breaks.',
        theme: { hot: 0xd8d0e8, main: 0x8a80a8, deep: 0x3a3450 },
        vfx: { mark: 'stones' },
        heavy: true,
        stamina: { amount: 10, regainedPerSecond: 0.5, broken: 'broken' },
    },
} satisfies Record<string, BuffDef>;

export type Modifier = keyof typeof modifiers;

/** A pack of equals has nobody to ward. */
export const PACK_MODIFIERS: readonly Modifier[] = [
    ...(['volatile', 'frenzied', 'splitting', 'stormbound', 'unshakable'] as const),
];
/** A rare one is unshakable anyway. */
export const LEADER_MODIFIERS: readonly Modifier[] = [
    ...(['volatile', 'frenzied', 'splitting', 'stormbound', 'warding'] as const),
];

export const eliteBuffs = {
    ...ranks,
    ...modifiers,
    /** How far along someone frenzied is. */
    frenzy: { maxStacks: FRENZY_STEPS - 1, moveFactor: 1.07, skillSpeed: 1.07 },
} satisfies Record<string, BuffDef>;
