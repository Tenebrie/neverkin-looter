import type { AilmentContext, BuffContext, BuffDef } from '../sim/api.ts';

// What each type of damage leaves behind on whoever it hits. Lasting harm fades by a share every
// second, so that it settles where it is fed rather than growing for as long as a fight goes on.
// Buildups do something once they reach 100. Life leaves something good on allies instead. Bosses can't
// be locked down for long, and players never freeze or die of poison.

const BLOOD = { hot: 0xff8a7a, main: 0xb01424, deep: 0x3a0408 };
const FIRE = { hot: 0xffe9a0, main: 0xff6a14, deep: 0x8a1604 };
const COLD = { hot: 0xf0fdff, main: 0x7fd8ff, deep: 0x1a5aa8 };
const STATIC = { hot: 0xffffff, main: 0xfff06a, deep: 0x8a7410 };
const NATURE = { hot: 0xf0ffc0, main: 0x8ee03a, deep: 0x2c6a10 };
/** Mint, away from the lime of nature and the amber of sap. */
export const LIFE = { hot: 0xf4fff8, main: 0x9dffbe, deep: 0x1f7a4c };
const DAZE = { hot: 0xfff6d0, main: 0xffc23a, deep: 0x7a4a08 };

/**
 * How much a hit adds to a buildup, for each share of maximum health that it took, and by the
 * buildup of whoever dealt it. Less against composure, if it leads `upTo` a loss of control.
 */
const buildUp = (ctx: AilmentContext, amount: number, rate: number, upTo: string) =>
    Math.max(
        1,
        Math.round(
            ((amount / ctx.maxHealth) * 100 * rate * ctx.buildUp) /
                (1 + ctx.composureAgainst(upTo)),
        ),
    );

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
    condition: true,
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

/** How many stacks of it bleed for this much in all. */
export const getWoundsFor = (damage: number): number => Math.round(damage / getBleedingLeft(1));

export const openWounds = (ctx: AilmentContext, amount: number) =>
    ctx.give('wounded', Math.round(amount * WOUND * ctx.buildUp));

// Kinetic: heavy, fast hits knock the wind out of anyone, and they reel. They also tear open wounds.

export const staggering: BuffDef = {
    theme: DAZE,
    seconds: 2,
    maxStacks: 100,
};

export const dazed: BuffDef = {
    condition: true,
    name: 'Dazed',
    icon: 'M12 3 L14.5 9.5 L21 10 L16 14 L17.5 21 L12 17.5 L6.5 21 L8 14 L3 10 L9.5 9.5 Z',
    description: 'Knocked off balance, and can do nothing for a moment.',
    theme: DAZE,
    vfx: { mark: 'stars' },
    seconds: 0.6,
    stuns: true,
    buildsComposure: true,
};

/** Bosses can't be dazed again for a while. Others only gain composure. */
export const steadiedLong: BuffDef = { seconds: 8 };

export function stagger(ctx: AilmentContext, amount: number): void {
    if (ctx.stacksOf('wounded') > 0) openWounds(ctx, amount);
    if (ctx.stacksOf('steadiedLong') > 0) return;
    ctx.give('staggering', buildUp(ctx, amount, 3, 'dazed'));
    if (ctx.stacksOf('staggering') < 100) return;
    ctx.take('staggering');
    ctx.give('dazed');
    if (ctx.isTitled) ctx.give('steadiedLong');
}

// Fire: burns, and melts armor and weapons, so that whoever burns takes more and deals less.

export const burning: BuffDef = {
    condition: true,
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
    ctx.give('burning', Math.max(1, Math.round(amount * 0.6 * ctx.buildUp)));

// Cold: slows more and more, up to a freeze. Players only ever slow down.

/** As far as a player's chill goes. */
const PLAYER_CHILL = 60;

export const chilled: BuffDef = {
    condition: true,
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
    condition: true,
    name: 'Frozen',
    icon: 'M12 2 L16 7 L16 17 L12 22 L8 17 L8 7 Z M5 9 L7 11 L7 18 L4 15 Z M19 9 L17 11 L17 18 L20 15 Z',
    description: 'Can do nothing until it thaws.',
    theme: COLD,
    vfx: { mark: 'ice', glows: true, stills: true },
    seconds: 1.5,
    stuns: true,
    buildsComposure: true,
};

/** Bosses can't be chilled again for a while after a freeze. Others only gain composure. */
export const thawingSlowly: BuffDef = { seconds: 10 };

export function chill(ctx: AilmentContext, amount: number): void {
    if (ctx.stacksOf('thawingSlowly') + ctx.stacksOf('frozen') > 0) return;
    ctx.give('chilled', buildUp(ctx, amount, 2.5, 'frozen'));
    const chill = ctx.stacksOf('chilled');
    if (ctx.isPlayer) {
        if (chill > PLAYER_CHILL) ctx.take('chilled', chill - PLAYER_CHILL);
        return;
    }
    if (chill < 100) return;
    ctx.take('chilled');
    ctx.give('frozen');
    if (ctx.isTitled) ctx.give('thawingSlowly');
}

// Static: every hit builds it up, and the first time it fills, it shocks. While shocked, it fills
// twice as fast, and every time it fills again, lightning strikes. Two halves: attack damage fills
// it, and the spell power of whoever fills it makes the strike. Anyone's hits fill it, so one
// player can prime it and another strike.

/** The numbers of static, so that tests can choose their own. */
export interface StaticNumbers {
    /** What every static hit adds, before its share of the hit: a base, and a share of attack. */
    charge: { base: number; attack: number };
    /** How much faster it fills while shocked. */
    shockedRate: number;
    /** How much faster it fills for those with a title, such as bosses. */
    titledRate: number;
    /** What the strike deals as a share of spell power, and how far it reaches from the shocked. */
    strike: { spell: number; radius: number; radiusPerPower: number; maxRadius: number };
    /** Seconds after the last static hit that it starts to fade. */
    fresh: number;
    /** What it loses every second once it fades. */
    drain: number;
    shockSeconds: number;
}

/** First guesses, to be tuned in play. */
export const STATIC_NUMBERS: StaticNumbers = {
    charge: { base: 12, attack: 1.5 },
    shockedRate: 2,
    titledRate: 0.5,
    strike: { spell: 2, radius: 2, radiusPerPower: 0.05, maxRadius: 5 },
    fresh: 3,
    drain: 50,
    shockSeconds: 4,
};

const share = (value: number) => `${Math.round(value * 100)}%`;
const describeRate = (rate: number) =>
    rate === 2 ? 'twice as fast' : rate === 0.5 ? 'half as fast' : `${rate} times as fast`;

/** Static's effect and the buffs it gives, with these numbers. */
export function defineStatic(numbers: StaticNumbers) {
    const { charge, shockedRate, titledRate, strike, fresh, drain, shockSeconds } = numbers;

    const staticBuildUp: BuffDef = {
        name: 'Static Buildup',
        icon: 'M13 2 L5 14 L11 14 L10 22 L19 9 L13 9 Z',
        description:
            `A fully static hit adds ${charge.base} + [[${share(charge.attack)}|Attack Damage]] of whoever deals it, and one that is 30% static adds 30% of that. Everyone's hits add up. ` +
            'When it fills, whoever has it is Shocked, and if they already were, lightning strikes. ' +
            `Bosses build it up ${describeRate(titledRate)}. It fades ${fresh} s after the last static hit, and a dodge sheds it.`,
        theme: STATIC,
        // The glow stays faint, and the bar shows how full it is.
        vfx: { meter: true, glows: true, full: 400 },
        tile: 'meter',
        seconds: fresh + 100 / drain,
        maxStacks: 100,
        shedByEvading: true,
        update(ctx) {
            if (ctx.stacksOf('staticFresh') > 0) return;
            ctx.take('staticBuildUp', Math.max(1, Math.round(drain * ctx.step)));
        },
    };

    /** Keeps static buildup from fading, for a while after each static hit. */
    const staticFresh: BuffDef = { seconds: fresh };

    const shocked: BuffDef = {
        condition: true,
        name: 'Shocked',
        icon: 'M14 1 L6 12 L11 12 L8 23 L18 9 L13 9 L16 1 Z M4 4 L6 7 L4 10 L2 7 Z M20 14 L22 17 L20 20 L18 17 Z',
        description:
            `Static Buildup fills ${describeRate(shockedRate)}. Every time it fills, lightning strikes for ` +
            `[[${share(strike.spell)}|Spell Power]] of whoever filled it, on the shocked and everyone near them: ` +
            `${strike.radius} m around, and further with more spell power. Each strike starts the buildup over and renews Shocked.`,
        theme: STATIC,
        // Crackles, and glows at half strength, so that the body can still be told apart.
        vfx: { mark: 'static', glows: true, full: 2 },
        seconds: shockSeconds,
    };

    /** Whoever fills it last strikes, with their own spell power. */
    const leaveStatic = (ctx: AilmentContext): void => {
        const isShocked = ctx.stacksOf('shocked') > 0;
        const rate = (isShocked ? shockedRate : 1) * (ctx.isTitled ? titledRate : 1);
        const added =
            (charge.base + charge.attack * ctx.power('attack')) * ctx.share * rate * ctx.buildUp;
        ctx.give('staticBuildUp', Math.max(1, Math.round(added)));
        ctx.give('staticFresh');
        if (ctx.stacksOf('staticBuildUp') < 100) return;
        // Before the strike, which may kill.
        ctx.take('staticBuildUp');
        ctx.give('shocked');
        if (!isShocked) return;
        const power = ctx.power('spell');
        if (power <= 0) return;
        const radius = Math.min(strike.maxRadius, strike.radius + strike.radiusPerPower * power);
        ctx.strike(radius, strike.spell * power);
    };

    return { charge: leaveStatic, buffs: { staticBuildUp, staticFresh, shocked } };
}

const staticEffect = defineStatic(STATIC_NUMBERS);
export const { charge } = staticEffect;
export const { staticBuildUp, staticFresh, shocked } = staticEffect.buffs;

// Nature: poison against the immune system. What counts is how much more comes than it clears.

/** Stacks for every point of poison. */
const POISON = 10;
/** The share of maximum health in poison that anyone clears every second. */
const IMMUNITY = 0.02;
/** As far as a player is weakened, in percent of their health that is poison. */
const PLAYER_WEAKNESS = 75;
/** Health lost every second, as a share of the poison. */
const POISON_WEAR = 0.1;
/** Damage taken and dealt, for every percent of the health left that is poison. */
const WEAKNESS = { taken: 1.005, dealt: 0.995 };

/** Kept up to date by the poison, and gone soon after it. */
export const weakened: BuffDef = {
    theme: NATURE,
    vfx: { glows: true, full: 100 },
    seconds: 0.5,
    maxStacks: 100,
    damageTaken: WEAKNESS.taken,
    damageDealt: WEAKNESS.dealt,
};

export const poisoned: BuffDef = {
    condition: true,
    name: 'Poisoned',
    icon: 'M14 3 A5 5 0 1 1 13.99 3 Z M7 13 A3.5 3.5 0 1 1 6.99 13 Z M16 16 A2.5 2.5 0 1 1 15.99 16 Z',
    description:
        `Loses health every second, ${share(POISON_WEAR)} of the poison. Nature damage adds as much poison as it deals, and it fades by ${share(IMMUNITY)} of maximum health per second.\n` +
        `The closer the poison gets to the health left, the weaker its victim: up to ${share(1 - WEAKNESS.dealt ** 100)} less damage dealt and ${share(WEAKNESS.taken ** 100 - 1)} more taken. ` +
        'Monsters with as much poison as health die.',
    theme: NATURE,
    vfx: { mark: 'wisps', claims: 1 / POISON },
    maxStacks: 1e7,
    wear: POISON_WEAR / POISON,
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
    ctx.give('poisoned', Math.round(amount * POISON * ctx.buildUp));

// Life: what it heals goes on for a while, and settles where it is fed, as wounds do.

/** Guesses, to be tuned in play. */
const REGROWTH = {
    /** Stacks for every point of health that it heals, or would if they needed it. */
    perHealth: 20,
    /** The health that each stack gives back every second. */
    recovery: 0.03,
    /** The share of it that stops every second. */
    fade: 0.3,
    /** It stops growing where it gives back this share of maximum health every second. */
    most: 0.04,
};

export const regeneration: BuffDef = {
    name: 'Regeneration',
    icon: 'M12 21.5 C5 16.5 1.5 13 1.5 8.8 A5.3 5.3 0 0 1 12 6.4 A5.3 5.3 0 0 1 22.5 8.8 C22.5 13 19 16.5 12 21.5 Z M12 8.4 L8 12.6 L10.6 12.6 L10.6 16.4 L13.4 16.4 L13.4 12.6 L16 12.6 Z',
    description: `Gives [[Natural Health Recovery]], more with every heal of [[Life]], up to ${share(REGROWTH.most)} of maximum health every second. It fades soon after the last one.`,
    theme: LIFE,
    vfx: { mark: 'regrowth', full: 80 },
    seconds: 4,
    maxStacks: 1e6,
    stats: { naturalHealthRecovery: REGROWTH.recovery },
    update: fade('regeneration', REGROWTH.fade),
};

export function regrow(ctx: AilmentContext, amount: number): void {
    ctx.give('regeneration', Math.max(1, Math.round(amount * REGROWTH.perHealth * ctx.buildUp)));
    const most = Math.max(1, Math.round((ctx.maxHealth * REGROWTH.most) / REGROWTH.recovery));
    const surplus = ctx.stacksOf('regeneration') - most;
    if (surplus > 0) ctx.take('regeneration', surplus);
}

/** Every buff that the damage types give. */
export const ailmentBuffs = {
    wounded,
    staggering,
    dazed,
    steadiedLong,
    burning,
    chilled,
    frozen,
    thawingSlowly,
    staticBuildUp,
    staticFresh,
    shocked,
    weakened,
    poisoned,
    regeneration,
};
