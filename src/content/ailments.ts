import type { AilmentContext, BuffContext, BuffDef } from '../sim/api.ts';

// What each type of damage leaves behind on whoever it hits. Lasting harm fades by a share every
// second, so that it settles where it is fed rather than growing for as long as a fight goes on.
// Build-ups do something once they reach 100. Bosses can't be locked down for long, and players
// never freeze or die of poison.

const BLOOD = { hot: 0xff8a7a, main: 0xb01424, deep: 0x3a0408 };
const FIRE = { hot: 0xffe9a0, main: 0xff6a14, deep: 0x8a1604 };
const COLD = { hot: 0xf0fdff, main: 0x7fd8ff, deep: 0x1a5aa8 };
const STATIC = { hot: 0xffffff, main: 0xfff06a, deep: 0x8a7410 };
const NATURE = { hot: 0xf0ffc0, main: 0x8ee03a, deep: 0x2c6a10 };
const DAZE = { hot: 0xfff6d0, main: 0xffc23a, deep: 0x7a4a08 };

/** How much a hit adds to a build-up, for each share of maximum health that it took. */
const buildUp = (ctx: AilmentContext, amount: number, rate: number) =>
    Math.max(1, Math.round((amount / ctx.maxHealth) * 100 * rate));

/** Takes this share of a buff's stacks away every second. */
const fade =
    (buff: string, share: number) =>
    (ctx: BuffContext): void => {
        const stacks = ctx.stacksOf(buff);
        ctx.take(buff, Math.max(1, Math.round(stacks * share * ctx.step)));
    };

// Physical: blades open wounds, and every blow after makes them worse.

/** Stacks for every point of damage. */
const WOUND = 5;
/** The share of bleeding that stops every second. */
const WOUND_FADE = 0.4;

export const wounded: BuffDef = {
    name: 'Wounded',
    icon: 'M12 3 C12 3 5 11 5 15 A7 7 0 0 0 19 15 C19 11 12 3 12 3 Z',
    description: 'Bleeding. Every physical or kinetic hit makes it worse.',
    theme: BLOOD,
    vfx: { mark: 'drops', full: 400 },
    seconds: 3,
    maxStacks: 1e6,
    wear: 0.02,
    update: fade('wounded', WOUND_FADE),
};

/** How much bleeding is still to come from this many stacks, if nothing makes it worse. */
export function getBleedingLeft(stacks: number): number {
    const { wear = 0, seconds = 0 } = wounded;
    // Fading by a share every second, summed up over what is left of it.
    const fading = Math.log(1 / (1 - WOUND_FADE));
    return (stacks * wear * (1 - (1 - WOUND_FADE) ** seconds)) / fading;
}

export const openWounds = (ctx: AilmentContext, amount: number) =>
    ctx.give('wounded', Math.round(amount * WOUND));

// Kinetic: heavy, fast hits knock the wind out of anyone, and they reel. They also tear open wounds.

export const staggering: BuffDef = {
    theme: DAZE,
    seconds: 2,
    maxStacks: 100,
};

export const dazed: BuffDef = {
    name: 'Dazed',
    icon: 'M12 3 L14.5 9.5 L21 10 L16 14 L17.5 21 L12 17.5 L6.5 21 L8 14 L3 10 L9.5 9.5 Z',
    description: 'Knocked off balance, and can do nothing for a moment.',
    theme: DAZE,
    vfx: { mark: 'stars' },
    seconds: 0.6,
    stuns: true,
};

/** Can't be dazed again for a while. */
export const steadied: BuffDef = { seconds: 3 };
/** The same for bosses. */
export const steadiedLong: BuffDef = { seconds: 8 };

export function stagger(ctx: AilmentContext, amount: number): void {
    if (ctx.stacksOf('wounded') > 0) openWounds(ctx, amount);
    if (ctx.stacksOf('steadied') + ctx.stacksOf('steadiedLong') > 0) return;
    ctx.give('staggering', buildUp(ctx, amount, 3));
    if (ctx.stacksOf('staggering') < 100) return;
    ctx.take('staggering');
    ctx.give('dazed');
    ctx.give(ctx.isTitled ? 'steadiedLong' : 'steadied');
}

// Fire: burns, and melts armor and weapons, so that whoever burns takes more and deals less.

export const burning: BuffDef = {
    name: 'Burning',
    icon: 'M12 2 C13 6 18 8 18 14 A6 6 0 0 1 6 14 C6 10 8.5 9 9 6 C10 8.5 11 9.5 12.5 10 C12.5 7 11 4.5 12 2 Z',
    description: 'Losing health. Armor and weapons soften in the heat.',
    theme: FIRE,
    vfx: { mark: 'flames', glows: true, full: 40 },
    seconds: 3,
    maxStacks: 100,
    wear: 0.25,
    armorFactor: 0.99,
    damageDealt: 0.996,
    update: fade('burning', 0.5),
};

export const burn = (ctx: AilmentContext, amount: number) =>
    ctx.give('burning', Math.max(1, Math.round(amount * 0.6)));

// Cold: slows more and more, up to a freeze. Players only ever slow down.

/** As far as a player's chill goes. */
const PLAYER_CHILL = 60;

export const chilled: BuffDef = {
    name: 'Chilled',
    icon: 'M12 2 L13.5 9 L20.7 7 L15 12 L20.7 17 L13.5 15 L12 22 L10.5 15 L3.3 17 L9 12 L3.3 7 L10.5 9 Z',
    description: 'Slower to move and to act, the more so the colder. Freezes when full.',
    theme: COLD,
    vfx: { mark: 'frost', glows: true, full: 100 },
    tile: 'meter',
    seconds: 3,
    maxStacks: 100,
    moveFactor: 0.994,
    skillSpeed: 0.996,
};

export const frozen: BuffDef = {
    name: 'Frozen',
    icon: 'M12 2 L16 7 L16 17 L12 22 L8 17 L8 7 Z M5 9 L7 11 L7 18 L4 15 Z M19 9 L17 11 L17 18 L20 15 Z',
    description: 'Can do nothing until it thaws.',
    theme: COLD,
    vfx: { mark: 'ice', glows: true, stills: true },
    seconds: 1.5,
    stuns: true,
};

/** Can't be chilled again for a while after a freeze. */
export const thawing: BuffDef = { seconds: 3 };
/** The same for bosses. */
export const thawingSlowly: BuffDef = { seconds: 10 };

export function chill(ctx: AilmentContext, amount: number): void {
    const immune = ctx.stacksOf('thawing') + ctx.stacksOf('thawingSlowly') + ctx.stacksOf('frozen');
    if (immune > 0) return;
    ctx.give('chilled', buildUp(ctx, amount, 2.5));
    const chill = ctx.stacksOf('chilled');
    if (ctx.isPlayer) {
        if (chill > PLAYER_CHILL) ctx.take('chilled', chill - PLAYER_CHILL);
        return;
    }
    if (chill < 100) return;
    ctx.take('chilled');
    ctx.give('frozen');
    ctx.give(ctx.isTitled ? 'thawingSlowly' : 'thawing');
}

// Static: builds up until lightning strikes whoever carries it, and everyone near them.

/** The share of maximum health in static that it takes to strike. */
const STRIKE_AT = 0.25;
/** How much of that strikes again. */
const STRIKE_SHARE = 0.8;
/** As far as the lightning reaches from whoever carried the charge. */
const STRIKE_RADIUS = 3.5;

export const charged: BuffDef = {
    name: 'Charged',
    icon: 'M13 2 L5 14 L11 14 L10 22 L19 9 L13 9 Z',
    description:
        'When it is full, lightning strikes you and everyone near you. Dodge to shed it, or keep away from friends.',
    theme: STATIC,
    vfx: { mark: 'static', glows: true, full: 100 },
    tile: 'meter',
    seconds: 6,
    maxStacks: 100,
    shedByEvading: true,
};

export function charge(ctx: AilmentContext, amount: number): void {
    ctx.give('charged', buildUp(ctx, amount, 1 / STRIKE_AT));
    if (ctx.stacksOf('charged') < 100) return;
    ctx.take('charged');
    ctx.strike(STRIKE_RADIUS, ctx.maxHealth * STRIKE_AT * STRIKE_SHARE);
}

// Nature: poison against the immune system. What counts is how much more comes than it clears.

/** Stacks for every point of poison. */
const POISON = 10;
/** The share of maximum health in poison that anyone clears every second. */
const IMMUNITY = 0.02;
/** As far as a player is weakened, in percent of their health that is poison. */
const PLAYER_WEAKNESS = 75;

/** Kept up to date by the poison, and gone soon after it. */
export const weakened: BuffDef = {
    theme: NATURE,
    vfx: { glows: true, full: 100 },
    seconds: 0.5,
    maxStacks: 100,
    damageTaken: 1.005,
    damageDealt: 0.995,
};

export const poisoned: BuffDef = {
    name: 'Poisoned',
    icon: 'M14 3 A5 5 0 1 1 13.99 3 Z M7 13 A3.5 3.5 0 1 1 6.99 13 Z M16 16 A2.5 2.5 0 1 1 15.99 16 Z',
    description:
        'Weaker the more poison there is for the health left. As much poison as health kills.',
    theme: NATURE,
    vfx: { mark: 'wisps' },
    maxStacks: 1e7,
    wear: 0.01,
    update(ctx) {
        const { self, maxHealth, step } = ctx;
        ctx.take('poisoned', Math.max(1, Math.round(maxHealth * IMMUNITY * POISON * step)));
        const poison = ctx.stacksOf('poisoned') / POISON;
        const share = Math.round((poison / Math.max(1, self.health)) * 100);
        const weakness = Math.min(ctx.isPlayer ? PLAYER_WEAKNESS : 100, share);
        const now = ctx.stacksOf('weakened');
        if (weakness < now) ctx.take('weakened', now - weakness);
        // Giving none still keeps it going.
        if (weakness > 0) ctx.give('weakened', Math.max(0, weakness - now));
        if (share >= 100 && !ctx.isPlayer) ctx.wear(self.health, 'poisoned');
    },
};

export const poison = (ctx: AilmentContext, amount: number) =>
    ctx.give('poisoned', Math.round(amount * POISON));

/** Every buff that the damage types give. */
export const ailmentBuffs = {
    wounded,
    staggering,
    dazed,
    steadied,
    steadiedLong,
    burning,
    chilled,
    frozen,
    thawing,
    thawingSlowly,
    charged,
    weakened,
    poisoned,
};
