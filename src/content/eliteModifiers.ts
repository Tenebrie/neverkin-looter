import type { BuffDef } from '../sim/api.ts';
import type { LootRankName } from './dropTable.ts';

// What turns an ordinary monster into a special one. All of it is made of buffs, so that any monster
// can have any of it.

/** How special a monster is. */
const ranks = {
    /** Comes in units that share one modifier. */
    magic: {
        theme: { hot: 0xe0f0ff, main: 0x4a9cff, deep: 0x10409a },
        vfx: { tints: true },
        healthFactor: 2,
        damageDealt: 1.15,
        size: 1.2,
        loot: 'elite' satisfies LootRankName,
    },
    /** A small boss with a name, several modifiers, and a pack of its own. It can be a whole swarm. */
    rare: {
        theme: { hot: 0xfff4c8, main: 0xffc020, deep: 0x8a5a08 },
        vfx: { tints: true },
        // Mostly the same for all kinds, so that a small one is worth the name too.
        shared: { hardened: 130, steady: 22 },
        healthFactor: 2.5,
        damageDealt: 1.3,
        size: 1.5,
        heavy: true,
        stats: { fortitude: 0.5 },
        titled: true,
        castsOnDeath: 'relief',
        loot: 'titled' satisfies LootRankName,
    },
    /** A stack for each point of health, so that the members of a unit can share it. */
    hardened: { maxStacks: 130, healthAdded: 1 },
    /** A stack for each point of stamina. */
    steady: { maxStacks: 22, stamina: { amount: 1, regainedPerSecond: 0.5, broken: 'broken' } },
    /** What is left after one splits. */
    splinter: { healthFactor: 0.35, damageDealt: 0.6, size: 0.7 },
    /** A stack for every player after the first. */
    crowded: { maxStacks: 3, healthFactor: 1.5, passesOn: true },
} satisfies Record<string, BuffDef>;

const FRENZY_STEPS = 6;

const modifiers = {
    volatile: {
        name: 'Volatile',
        icon: 'M16.31 10.52 A7.2 7.2 0 1 1 13.48 7.69 L15.52 5.66 L18.34 8.48 Z M19.6 0.4 L20.45 3.55 L23.6 4.4 L20.45 5.25 L19.6 8.4 L18.75 5.25 L15.6 4.4 L18.75 3.55 Z',
        description: 'Explodes a moment after it dies',
        theme: { hot: 0xffe9a0, main: 0xff6a14, deep: 0x8a1604 },
        vfx: { mark: 'embers' },
        castsOnDeath: 'volatileBurst',
    },
    frenzied: {
        name: 'Frenzied',
        icon: 'M1.5 5 L11 9.5 L10.2 11.8 L0.8 7.5 Z M22.5 5 L13 9.5 L13.8 11.8 L23.2 7.5 Z M6.5 11.2 A3.3 3.3 0 1 0 6.51 11.2 Z M17.5 11.2 A3.3 3.3 0 1 0 17.51 11.2 Z M6.5 20.5 Q12 15.6 17.5 20.5 L16.4 22.2 Q12 18.4 7.6 22.2 Z',
        description: 'Gets faster as it loses health',
        theme: { hot: 0xffc0c0, main: 0xff2a3c, deep: 0x7a0410 },
        vfx: { mark: 'fumes' },
        react: {
            hitTaken(ctx) {
                const wanted = Math.floor((1 - ctx.healthLeft) * FRENZY_STEPS);
                const { stacks = 0 } = ctx.self.buffs.frenzy ?? {};
                if (wanted > stacks) ctx.give(ctx.self, 'frenzy', wanted - stacks);
            },
        },
    },
    splitting: {
        name: 'Splitting',
        icon: 'M10 5 A8 8 0 0 0 10 21 Z M14 3 A8 8 0 0 1 14 19 Z',
        description: 'Falls apart into smaller ones',
        theme: { hot: 0xffe0ff, main: 0xe25cff, deep: 0x5a0a78 },
        vfx: { mark: 'twins' },
        castsOnDeath: 'splitApart',
    },
    stormbound: {
        name: 'Stormbound',
        icon: 'M6.5 14 A4 4 0 0 1 6.2 6.1 A5.6 5.6 0 0 1 16.9 5.2 A4.5 4.5 0 0 1 17.5 14 Z M11.5 15.5 L7.5 20 L10.6 20 L9 23.5 L15.5 18 L12.5 18 L14.5 15.5 Z',
        description: 'Lightning keeps striking around it',
        theme: { hot: 0xf0f8ff, main: 0x5ab4ff, deep: 0x1030a0 },
        vfx: { mark: 'static' },
        casts: { skill: 'stormStrikes', every: 2.6 },
        // What its static builds up on players, and what the lightning then deals.
        stats: { attackDamage: 10, spellPower: 16 },
    },
    warding: {
        name: 'Warding',
        icon: 'M12 7 L19 9.5 L19 14 C19 18 16 20.5 12 22.5 C8 20.5 5 18 5 14 L5 9.5 Z M12 1.5 C16 1.5 18.5 2.6 18.5 3.9 C18.5 5.2 16 6.2 12 6.2 C8 6.2 5.5 5.2 5.5 3.9 C5.5 2.6 8 1.5 12 1.5 Z M12 2.9 C9.3 2.9 7.7 3.4 7.7 3.9 C7.7 4.4 9.3 4.9 12 4.9 C14.7 4.9 16.3 4.4 16.3 3.9 C16.3 3.4 14.7 2.9 12 2.9 Z',
        description: 'Protects its pack for as long as it lives',
        theme: { hot: 0xfff4d0, main: 0xffc83a, deep: 0x7a5008 },
        vfx: { mark: 'halo' },
        casts: { skill: 'wardFriends', every: 0.5 },
    },
    unshakable: {
        name: 'Unshakable',
        icon: 'M1.5 5.5 L18 5.5 C18.3 7.6 20.2 8.8 23 9 L23 10.6 C19.6 10.8 17.6 11.9 16.5 13.5 L16.5 16 L19 18.6 L19 21 L5 21 L5 18.6 L7.5 16 L7.5 13.5 C5.6 12.8 4.4 11.2 4 9.5 L1.5 9.5 Z',
        description: 'Hard to push around, until it breaks',
        theme: { hot: 0xd8d0e8, main: 0x8a80a8, deep: 0x3a3450 },
        vfx: { mark: 'stones' },
        heavy: true,
        shared: { steady: 10 },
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

/** What suits someone large who fights alone. There are never several bosses, so none splits. */
export const BOSS_MODIFIERS: readonly Modifier[] = [
    ...(['volatile', 'frenzied', 'stormbound', 'unshakable'] as const),
];

/**
 * The largest unit that a modifier suits, if not any: those that ward each other would all have to die
 * first, and a swarm that splits is too many.
 */
const LARGEST_UNIT: Readonly<Partial<Record<string, number>>> = {
    warding: 1,
    splitting: 4,
} satisfies Partial<Record<Modifier, number>>;

export const isFitting = (modifier: string, size: number): boolean =>
    size <= (LARGEST_UNIT[modifier] ?? Infinity);

/** Which of these modifiers a unit of this size can have. */
export const getFitting = (modifiers: readonly Modifier[], size: number): Modifier[] =>
    modifiers.filter((modifier) => isFitting(modifier, size));

export const eliteBuffs = {
    ...ranks,
    ...modifiers,
    /** How far along someone frenzied is. */
    frenzy: { maxStacks: FRENZY_STEPS - 1, moveFactor: 1.07, skillSpeed: 1.07 },
} satisfies Record<string, BuffDef>;
