import type { AilmentContext, BuffContext, BuffDef } from '../sim/api.ts';
import { powerWorth } from './powerWorth.ts';

// What each type of damage leaves behind on whoever it hits. All harm builds up first: every hit fills some of a
// buildup by the damage it deals, and once that is full, it breaks out. What harms is as strong as those who
// filled it, each by their part, and always comes on top of what is already there. What takes away control waits
// until it is over, and composure slows it. Life leaves something good on allies instead, at once. Players never
// freeze, and poison wears them down but never takes all of their health at once.

/** Deep wine, away from the red of what can hurt us. The colour of wounds. */
const BLOOD = { hot: 0xe5587a, main: 0xac1040, deep: 0x2e0312 };
const FIRE = { hot: 0xffe9a0, main: 0xff6a14, deep: 0x8a1604 };
const COLD = { hot: 0xf0fdff, main: 0x7fd8ff, deep: 0x1a5aa8 };
const STATIC = { hot: 0xffffff, main: 0xfff06a, deep: 0x8a7410 };
const NATURE = { hot: 0xf0ffc0, main: 0x8ee03a, deep: 0x2c6a10 };
/** Mint, away from the lime of nature and the amber of sap. */
export const LIFE = { hot: 0xf4fff8, main: 0x9dffbe, deep: 0x1f7a4c };
const share = (value: number) => `${Math.round(value * 100)}%`;
/** So much of a plain hit, see `getPlainHit`, as players know it: by the power that whoever dealt it has. */
const shareOfHit = (value: number) =>
    `[[${share(value)}|Attack Damage]] or [[${share(value * powerWorth.spell)}|Spell Power]] of whoever caused it, whichever is more`;

const DAZE = { hot: 0xfff6d0, main: 0xffc23a, deep: 0x7a4a08 };

/** How much a hit adds to a buildup, for each share of maximum health that it took, and by whoever dealt it. */
const getBuildUp = (ctx: AilmentContext, amount: number, rate: number) =>
    (amount / ctx.maxHealth) * 100 * rate * ctx.buildUp;

/** What a hit with a strength of 1 fills of a buildup that ends in harm, in percent. A guess, to be tuned in play. */
const HIT_FILLS = 15;
/** How much more that is on players, as monsters hit less often. */
const PLAYERS_FILL = 2;
/** Seconds that such a buildup stays after the last hit that added to it. */
const HARM_BUILD_UP_SECONDS = 8;
/** What a buildup loses every second once its time is up. */
const DRAINS = 10;

const defineHarmBuildUp = (
    def: Pick<BuffDef, 'icon' | 'theme'> & { name: string; from: string; to: string },
): BuffDef => {
    const { name, from, to, ...look } = def;
    return {
        name,
        // Words that texts also use for other things.
        onlyWhereMarked: true,
        description: `Everyone’s ${from} hits fill it, harder ones more. When full, it becomes ${to}, as strong as those who filled it. It drains after ${HARM_BUILD_UP_SECONDS} s without such a hit.`,
        ...look,
        vfx: { meter: true },
        tile: 'meter',
        seconds: HARM_BUILD_UP_SECONDS,
        drains: DRAINS,
        maxStacks: 100,
    };
};

/**
 * Adds a hit to a buildup that ends in harm, which takes `share` of a plain hit's damage. Returns that harm once it
 * is full. So all of it in the end goes by the damage dealt, in however many hits.
 */
const fillWithHit = (
    ctx: AilmentContext,
    buildUp: string,
    amount: number,
    share: number,
): number | undefined => {
    const rate = ctx.isPlayer ? PLAYERS_FILL : 1;
    const plainHit = amount / ctx.strength;
    return ctx.fill(buildUp, HIT_FILLS * ctx.strength * ctx.buildUp * rate, {
        harm: plainHit * share * ctx.statusPower,
    })?.harm;
};

/** Takes this share of a buff's stacks away every second. */
const fade =
    (buff: string, share: number) =>
    (ctx: BuffContext, step: number): void =>
        ctx.take(ctx.self, buff, Math.max(1, Math.round(ctx.stacks * share * step)));

// Physical: blades cut, and enough cuts bleed.

const BLOOD_ICON = 'M12 3 C12 3 5 11 5 15 A7 7 0 0 0 19 15 C19 11 12 3 12 3 Z';

/** What bleeding takes in all, for the damage of the hits that caused it. */
const BLEEDING = 1.3;
const BLEEDING_SECONDS = 5;

export const cuts = defineHarmBuildUp({
    ...{ name: 'Cuts', from: 'physical', to: 'Bleeding' },
    icon: BLOOD_ICON,
    theme: BLOOD,
});

export const wounded: BuffDef = {
    condition: true,
    name: 'Bleeding',
    icon: BLOOD_ICON,
    description: `Loses health over ${BLEEDING_SECONDS} s: ${shareOfHit(BLEEDING)}. Stacks. Kinetic hits also fill [[Cuts]].`,
    theme: BLOOD,
    vfx: { mark: 'drops', coat: 'blood', full: 4 },
    seconds: BLEEDING_SECONDS,
    maxStacks: 1000,
    stacksEndAlone: true,
    breaksOutOf: 'cuts',
};

export function openWounds(ctx: AilmentContext, amount: number): void {
    const harm = fillWithHit(ctx, 'cuts', amount, BLEEDING);
    if (harm !== undefined) ctx.harm('wounded', harm);
}

// Kinetic: heavy, fast hits knock the wind out of anyone, and they reel. They also tear open wounds.

const DAZED_ICON = 'M12 3 L14.5 9.5 L21 10 L16 14 L17.5 21 L12 17.5 L6.5 21 L8 14 L3 10 L9.5 9.5 Z';

export const staggering: BuffDef = {
    name: 'Daze Buildup',
    icon: DAZED_ICON,
    description: 'Everyone’s kinetic hits fill it. When full, they are [[Dazed]].',
    theme: DAZE,
    vfx: { meter: true },
    tile: 'meter',
    seconds: 2,
    maxStacks: 100,
};

export const dazed: BuffDef = {
    condition: true,
    name: 'Dazed',
    icon: DAZED_ICON,
    description: 'Knocked off balance, and can do nothing for a moment',
    theme: DAZE,
    vfx: { mark: 'spiral' },
    seconds: 1.2,
    // Kinetic hits daze them far more easily, see `DAZES`.
    secondsOnPlayers: 0.6,
    stuns: true,
    builtUpBy: 'staggering',
};

/**
 * How much of its buildup kinetic damage fills, for each share of maximum health that it takes. At 1, a monster
 * dies before plain attacks daze it, so that takes a build, or help. A player has to lose two thirds of their health to
 * it without a pause, so that neither a can nor a pack of weak monsters takes their control away out of nowhere.
 */
const DAZES = { monsters: 1, players: 1.5 };

export function stagger(ctx: AilmentContext, amount: number): void {
    if (ctx.stacksOf('wounded') > 0) openWounds(ctx, amount);
    ctx.buildUpTo('dazed', getBuildUp(ctx, amount, ctx.isPlayer ? DAZES.players : DAZES.monsters));
}

// Fire: heats up until it burns, and melts armor and weapons, so that whoever burns takes more and deals less.

/** What burning takes in all, for the damage of the hits that caused it. */
const BURNING = 2;
const BURNING_SECONDS = 4;
/** What burning leaves of armor, and of the damage they deal. */
const SOFTENED = { armor: 0.9, damage: 0.96 };

const FIRE_ICON =
    'M12 2 C13 6 18 8 18 14 A6 6 0 0 1 6 14 C6 10 8.5 9 9 6 C10 8.5 11 9.5 12.5 10 C12.5 7 11 4.5 12 2 Z';

export const heat = defineHarmBuildUp({
    ...{ name: 'Heat', from: 'fire', to: 'Burning' },
    icon: FIRE_ICON,
    theme: FIRE,
});

export const burning: BuffDef = {
    condition: true,
    name: 'Burning',
    icon: FIRE_ICON,
    description: `Loses health over ${BURNING_SECONDS} s: ${shareOfHit(BURNING)}. Has ${share(1 - SOFTENED.armor)} less armor and deals ${share(1 - SOFTENED.damage)} less damage. Stacks.`,
    theme: FIRE,
    vfx: { mark: 'flames', coat: 'embers', full: 4, sound: 'ignites' },
    seconds: BURNING_SECONDS,
    maxStacks: 1000,
    stacksEndAlone: true,
    breaksOutOf: 'heat',
    armorFactor: SOFTENED.armor,
    damageDealt: SOFTENED.damage,
};

export function burn(ctx: AilmentContext, amount: number): void {
    const harm = fillWithHit(ctx, 'heat', amount, BURNING);
    if (harm !== undefined) ctx.harm('burning', harm);
}

// Cold: slows more and more, up to a freeze. Players only ever slow down.

/** As far as a player's chill goes. */
const PLAYER_CHILL = 60;
/**
 * How much a hit chills monsters, whichever is more: for each share of maximum health that it takes, so that weak
 * ones freeze before they die, or for a strength of 1, in percent, so that tough ones freeze as well. Players
 * chill by their health alone. Guesses, to be tuned in play.
 */
const CHILLS = {
    monsters: { byHealth: 4, byStrength: 35 },
    players: { byHealth: 2.5, byStrength: 0 },
};

export const chilled: BuffDef = {
    condition: true,
    name: 'Chilled',
    icon: 'M12 2 L13.5 9 L20.7 7 L15 12 L20.7 17 L13.5 15 L12 22 L10.5 15 L3.3 17 L9 12 L3.3 7 L10.5 9 Z',
    description:
        'Slower to move and act, the more so the fuller it is. When full, enemies are [[Frozen]].',
    theme: COLD,
    vfx: { mark: 'frost', coat: 'frost', full: 100 },
    tile: 'meter',
    seconds: 3,
    // Faster than others, as it slows for as long as there is any.
    drains: 2 * DRAINS,
    maxStacks: 100,
    moveFactor: 0.994,
    skillSpeed: 0.996,
};

export const frozen: BuffDef = {
    condition: true,
    name: 'Frozen',
    icon: 'M12 2 L16 7 L16 17 L12 22 L8 17 L8 7 Z M5 9 L7 11 L7 18 L4 15 Z M19 9 L17 11 L17 18 L20 15 Z',
    description: 'Can do nothing until it thaws',
    theme: COLD,
    vfx: { mark: 'ice', coat: 'frost', stills: true },
    seconds: 1.5,
    stuns: true,
    builtUpBy: 'chilled',
    sparesPlayers: true,
};

export function chill(ctx: AilmentContext, amount: number): void {
    const { byHealth, byStrength } = ctx.isPlayer ? CHILLS.players : CHILLS.monsters;
    const byHit = byStrength * ctx.strength * ctx.buildUp;
    ctx.buildUpTo('frozen', Math.max(getBuildUp(ctx, amount, byHealth), byHit));
    if (!ctx.isPlayer) return;
    const surplus = ctx.stacksOf('chilled') - PLAYER_CHILL;
    if (surplus > 0) ctx.take('chilled', surplus);
}

// Static: every hit builds it up, and every time it fills, lightning strikes. The first strike is only a zap, which
// shocks. While shocked, every strike is a whole one, and every static hit renews that. Attack damage helps to fill it, and
// spell power makes the strike: that of everyone who filled it, by their part. The lightning is whoever's hit
// completes it.

const SHOCK_ICON =
    'M14 1 L6 12 L11 12 L8 23 L18 9 L13 9 L16 1 Z M4 4 L6 7 L4 10 L2 7 Z M20 14 L22 17 L20 20 L18 17 Z';

/** The numbers of static, so that tests can choose their own. */
export interface StaticNumbers {
    /** What every static hit adds, for a strength of 1: a base, and a share of attack. */
    charge: { base: number; attack: number };
    /** How much faster it fills for those with a title, such as bosses. */
    titledRate: number;
    /** What a strike on someone who isn't shocked yet deals, as a share of a whole one. It never jumps. */
    zap: number;
    /** What the strike deals as a share of spell power, what share of that jumps to others nearby if there are any, and how far it reaches from the shocked. */
    strike: {
        spell: number;
        jumps: number;
        radius: number;
        radiusPerPower: number;
        maxRadius: number;
    };
    /** Seconds after the last static hit that it starts to drain. */
    fresh: number;
    /** What it loses every second then. */
    drain: number;
    shockSeconds: number;
}

/** How large a zap looks. */
const ZAP_RADIUS = 1;

/** First guesses, to be tuned in play. */
export const STATIC_NUMBERS: StaticNumbers = {
    charge: { base: 14, attack: 0.3 },
    titledRate: 0.5,
    zap: 0.5,
    strike: { spell: 0.5, jumps: 1 / 3, radius: 2, radiusPerPower: 0.025, maxRadius: 5 },
    fresh: 3,
    drain: DRAINS,
    shockSeconds: 4,
};

const describeRate = (rate: number) => (rate === 0.5 ? 'half as fast' : `${rate} times as fast`);

/** Static's effect and the buffs it gives, with these numbers. */
export function defineStatic(numbers: StaticNumbers) {
    const { charge, titledRate, zap, strike, fresh, drain, shockSeconds } = numbers;

    const staticBuildUp: BuffDef = {
        name: 'Static Buildup',
        icon: SHOCK_ICON,
        description:
            `A static hit for 100% damage adds ${charge.base} + [[${share(charge.attack)}|Attack Damage]], and others in proportion. Everyone’s hits add up. ` +
            `When full, [[Lightning]] strikes. The first strike only deals ${share(zap)}, and leaves them Shocked. ` +
            `Rares and bosses build it up ${describeRate(titledRate)}. It drains ${fresh} s after the last static hit, and dodging removes it.`,
        theme: STATIC,
        // The glow stays faint, and the bar shows how full it is.
        vfx: { meter: true, glows: true, full: 400 },
        tile: 'meter',
        seconds: fresh,
        drains: drain,
        maxStacks: 100,
        shedByDodging: true,
    };

    const shocked: BuffDef = {
        condition: true,
        name: 'Shocked',
        icon: SHOCK_ICON,
        description:
            `Every time Static Buildup fills, lightning strikes for ` +
            `[[${share(strike.spell)}|Spell Power]] of those who filled it, each by their part. ${share(strike.jumps)} of that jumps to others nearby, split evenly: ` +
            `${strike.radius} m around, and further with more spell power. Every static hit renews Shocked.`,
        theme: STATIC,
        vfx: { mark: 'static' },
        seconds: shockSeconds,
        breaksOutOf: 'staticBuildUp',
    };

    /** Whoever fills it last strikes, but as hard and as far as those who filled it would, each by their part. */
    const leaveStatic = (ctx: AilmentContext): void => {
        const isShocked = ctx.stacksOf('shocked') > 0;
        const rate = ctx.isTitled ? titledRate : 1;
        const added =
            (charge.base + charge.attack * ctx.power('attack')) * ctx.strength * rate * ctx.buildUp;
        const power = ctx.power('spell') * ctx.statusPower;
        const lightning = ctx.fill('staticBuildUp', added, {
            target: strike.spell * power * ctx.strikePower.target,
            nearby: strike.spell * power * ctx.strikePower.nearby,
            power,
        });
        // It lasts for as long as static hits keep coming, however long the next strike takes.
        if (isShocked || lightning) ctx.give('shocked');
        if (lightning === undefined) return;
        if (lightning.target <= 0) return;
        if (!isShocked) {
            ctx.strike(ZAP_RADIUS, { target: lightning.target * zap, nearby: 0, jumps: 0 });
            return;
        }
        const reach = strike.radius + strike.radiusPerPower * lightning.power;
        ctx.strike(Math.min(strike.maxRadius, reach), { ...lightning, jumps: strike.jumps });
    };

    return { charge: leaveStatic, buffs: { staticBuildUp, shocked } };
}

const staticEffect = defineStatic(STATIC_NUMBERS);
export const { charge } = staticEffect;
export const { staticBuildUp, shocked } = staticEffect.buffs;

// Nature: toxin gathers until it poisons. All poison is one pool, which never deals much but stays for long, and which
// the immune system clears the faster the more there is. So it settles at what comes in, and once health falls to
// meet it, a monster dies. Whoever keeps it coming finishes anyone early, a boss as well as a rat.

/** Stacks for every point of poison. */
const POISON = 10;
/** How much poison breaks out, for the damage of the hits that caused it. */
const OUTBREAK = 2.5;
/** The share of the poison that anyone clears every second. */
const IMMUNITY = 0.1;
/** As far as a player is weakened, in percent of their health that is poison. */
const PLAYER_WEAKNESS = 75;
/** Health lost every second, as a share of the poison. */
const POISON_WEAR = 0.04;
/** Damage taken and dealt, for every percent of the health left that is poison. */
const WEAKNESS = { taken: 1.005, dealt: 0.995 };

/** Kept up to date by the poison, and gone soon after it. */
export const weakened: BuffDef = {
    theme: NATURE,
    // The closer they are to dying of it.
    vfx: { coat: 'veins', full: 100 },
    seconds: 0.5,
    maxStacks: 100,
    damageTaken: WEAKNESS.taken,
    damageDealt: WEAKNESS.dealt,
};

const POISON_ICON =
    'M14 3 A5 5 0 1 1 13.99 3 Z M7 13 A3.5 3.5 0 1 1 6.99 13 Z M16 16 A2.5 2.5 0 1 1 15.99 16 Z';

export const toxin = defineHarmBuildUp({
    ...{ name: 'Toxin', from: 'nature', to: 'Poisoned' },
    icon: POISON_ICON,
    theme: NATURE,
});

const clearPoison = fade('poisoned', IMMUNITY);

export const poisoned: BuffDef = {
    condition: true,
    name: 'Poisoned',
    icon: POISON_ICON,
    description:
        `Each time [[Toxin]] fills, it adds poison: ${shareOfHit(OUTBREAK)}. Every second, ${share(POISON_WEAR)} of the poison is lost as health, and ${share(IMMUNITY)} of it wears off.\n` +
        `The more poison compared to the health they have left, the weaker they are: up to ${share(1 - WEAKNESS.dealt ** 100)} less damage dealt and ${share(WEAKNESS.taken ** 100 - 1)} more taken. ` +
        'Monsters with as much poison as health die.',
    theme: NATURE,
    vfx: { mark: 'wisps', claims: 1 / POISON },
    breaksOutOf: 'toxin',
    stacksPerPoint: POISON,
    maxStacks: 1e7,
    wear: POISON_WEAR / POISON,
    react: {
        pulse(ctx, step) {
            const { self } = ctx;
            clearPoison(ctx, step);
            const poison = ctx.stacksOf(self, 'poisoned') / POISON;
            const share = Math.round((poison / Math.max(1, self.health)) * 100);
            const weakness = Math.min(ctx.isPlayer ? PLAYER_WEAKNESS : 100, share);
            const now = ctx.stacksOf(self, 'weakened');
            if (weakness < now) ctx.take(self, 'weakened', now - weakness);
            // Giving none still keeps it going. It is their own, whoever poisoned them.
            if (weakness > 0) ctx.give(self, 'weakened', Math.max(0, weakness - now), self.id);
            if (poison >= self.health && !ctx.isPlayer) {
                ctx.wear(self, self.health);
                // It has done its work, also on whoever can't die of it.
                ctx.take(self, 'poisoned');
            }
        },
    },
};

export function poison(ctx: AilmentContext, amount: number): void {
    const harm = fillWithHit(ctx, 'toxin', amount, OUTBREAK);
    if (harm !== undefined) ctx.give('poisoned', Math.max(1, Math.round(harm * POISON)));
}

// Astral: a buildup that leaves them starstruck, and everyone who is takes what hits any of them. It deals nothing on its
// own, so it is worth as much as there are enemies to share, and friends to hit them. Players never get it, as their enemies would
// hit all of them at once.

/** The numbers of astral, so that tests can choose their own. */
export interface StarstruckNumbers {
    /** What an astral hit with a strength of 1 adds, in percent. */
    fills: number;
    /** How much faster it fills for those with a title, such as bosses. */
    titledRate: number;
    seconds: number;
    /** How far a hit gets from whoever it is on, in metres. */
    within: number;
}

/** First guesses, to be tuned in play. */
export const STARSTRUCK_NUMBERS: StarstruckNumbers = {
    ...{ fills: 15, titledRate: 0.5, seconds: 5, within: 15 },
};

const ASTRAL = { hot: 0xfff4e0, main: 0xb6b4ff, deep: 0x1b1f6a };
/** Three stars that are joined. */
const STARSTRUCK_ICON =
    'M12 0.9 A3.6 3.6 0 1 0 12.01 0.9 Z M4.5 14.2 A2.8 2.8 0 1 0 4.51 14.2 Z M19.5 15.3 A3.2 3.2 0 1 0 19.51 15.3 Z M9.1 7.7 L5.5 13.6 L7.0 14.5 L10.6 8.5 Z M7.8 18.2 L15.6 19.0 L15.8 17.3 L8.0 16.5 Z M18.5 14.7 L14.7 7.8 L13.2 8.6 L17.0 15.6 Z';

/** Astral's effect and the buffs it gives, with these numbers. */
export function defineStarstruck({ fills, titledRate, seconds, within }: StarstruckNumbers) {
    const starstruckBuildUp: BuffDef = {
        name: 'Starstruck Buildup',
        icon: STARSTRUCK_ICON,
        description:
            `Everyone’s astral hits fill it, harder ones more. When full, they are [[Starstruck]]. ` +
            `Rares and bosses build it up ${describeRate(titledRate)}. It drains after ${HARM_BUILD_UP_SECONDS} s without such a hit.`,
        theme: ASTRAL,
        vfx: { meter: true },
        tile: 'meter',
        seconds: HARM_BUILD_UP_SECONDS,
        drains: DRAINS,
        maxStacks: 100,
    };

    const starstruck: BuffDef = {
        condition: true,
        name: 'Starstruck',
        icon: STARSTRUCK_ICON,
        description:
            `A hit on one Starstruck enemy also hits all others within ${within} m for its full damage. ` +
            `An attack that hits several of them hits nobody twice, and the others take its hardest hit. Damage over time isn’t shared.`,
        theme: ASTRAL,
        vfx: { net: 'stars' },
        seconds,
        sharesHits: { within },
        breaksOutOf: 'starstruckBuildUp',
    };

    const starstrike = (ctx: AilmentContext): void => {
        if (ctx.isPlayer) return;
        const rate = ctx.isTitled ? titledRate : 1;
        const full = ctx.fill('starstruckBuildUp', fills * ctx.strength * ctx.buildUp * rate, {
            lasts: ctx.statusPower,
        });
        if (full) ctx.give('starstruck', 1, full.lasts);
    };

    return { starstrike, buffs: { starstruckBuildUp, starstruck } };
}

const starstruckEffect = defineStarstruck(STARSTRUCK_NUMBERS);
export const { starstrike } = starstruckEffect;
export const { starstruckBuildUp, starstruck } = starstruckEffect.buffs;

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
    description: `Grants [[Natural Health Recovery]], more with every heal of [[Life]], up to ${share(REGROWTH.most)} of maximum health every second. It wears off soon after the last heal.`,
    theme: LIFE,
    vfx: { mark: 'regrowth', full: 80 },
    // Its number is the health that it gives back every second.
    stacksPerPoint: 1 / REGROWTH.recovery,
    seconds: 4,
    maxStacks: 1e6,
    stats: { naturalHealthRecovery: REGROWTH.recovery },
    react: { pulse: fade('regeneration', REGROWTH.fade) },
};

export function regrow(ctx: AilmentContext, amount: number): void {
    ctx.give('regeneration', Math.max(1, Math.round(amount * REGROWTH.perHealth * ctx.buildUp)));
    const most = Math.max(1, Math.round((ctx.maxHealth * REGROWTH.most) / REGROWTH.recovery));
    const surplus = ctx.stacksOf('regeneration') - most;
    if (surplus > 0) ctx.take('regeneration', surplus);
}

/** Every buff that the damage types give. */
export const ailmentBuffs = {
    cuts,
    wounded,
    staggering,
    dazed,
    heat,
    burning,
    chilled,
    frozen,
    staticBuildUp,
    shocked,
    weakened,
    toxin,
    poisoned,
    starstruckBuildUp,
    starstruck,
    regeneration,
};
