import type { SkillDef } from '../../sim/api.ts';
import type { WeaponKind } from '../weaponKinds.ts';
import type { AttackShape } from './attackShapes.ts';
import { pierce, scatter, shot, shots, slam, swing } from './attackShapes.ts';

/** One way to attack with a weapon. How much it deals and how long it takes is up to the skill and the weapon. */
export interface AttackDef extends AttackShape {
    /** What it does, as a tooltip begins, such as `Swing at everyone in front of you`. `for 5 damage` follows. */
    words: string;
    vfx: NonNullable<SkillDef['vfx']>;
}

/** How a weapon attacks, for skills that do or look like something else with what is shot, or with what has a point. */
export type AttackStyle = 'thrust' | 'swing' | 'shot';

export interface WeaponAttacks {
    /** Of both attacks. What is shot flies on without its user. */
    style: AttackStyle;
    light: AttackDef;
    /** Takes longer and deals more, see `HEAVY`. */
    heavy: AttackDef;
}

/** How much longer than a light attack a heavy one winds up and recovers, and how much more it deals. */
export const HEAVY = { windup: 1.69, recovery: 1.43, damage: 1.8 } as const;

/** What anyone can do with nothing in their hands. */
export const bareHands: WeaponAttacks = {
    style: 'swing',
    light: {
        words: 'Punch everyone right in front of you',
        ...swing(2.6, 80),
        vfx: { cast: 'thrust', castFollows: true, pose: 'jab' },
    },
    heavy: {
        words: 'Slam the ground with your fist',
        ...slam(1.6, 1.8),
        vfx: { pose: 'groundSlam', explosion: 'slam' },
    },
};

/** What each kind of weapon does, whatever skill it is used for. Skills never ask which one it is. */
export const weaponAttacks: Readonly<Record<WeaponKind, WeaponAttacks>> = {
    sword: {
        style: 'swing',
        light: {
            words: 'Swing at everyone in front of you',
            ...swing(3.6, 90),
            vfx: { cast: 'slash', pose: 'slash' },
        },
        heavy: {
            words: 'Cut down at the ground ahead',
            ...slam(2.5, 2.8),
            vfx: { pose: 'overhead', explosion: 'slam' },
        },
    },
    rapier: {
        style: 'thrust',
        light: {
            words: 'Thrust ahead',
            ...swing(3.9, 30),
            vfx: { cast: 'thrust', castFollows: true, pose: 'thrust' },
        },
        heavy: {
            // Her body lunges, but she stays where she is, as she would end up behind whoever she hits.
            words: 'Lunge at everyone in a line',
            ...swing(5, 26),
            vfx: { cast: 'lunge', castFollows: true, pose: 'lunge' },
        },
    },
    spear: {
        style: 'thrust',
        light: {
            words: 'Thrust far ahead',
            ...swing(4.4, 34),
            vfx: { cast: 'thrust', castFollows: true, pose: 'jab' },
        },
        heavy: {
            words: 'Slam the ground ahead',
            ...slam(2.5, 2.8),
            vfx: { pose: 'overhead', explosion: 'slam' },
        },
    },
    maul: {
        style: 'swing',
        light: {
            words: 'Swing wide at everyone in front of you',
            ...swing(3.6, 140),
            vfx: { cast: 'slash', pose: 'slash' },
        },
        heavy: {
            words: 'Bring it down on the ground ahead',
            ...slam(2.3, 3.2),
            vfx: { pose: 'powerStrike', explosion: 'slam' },
        },
    },
    needle: {
        style: 'shot',
        light: {
            words: 'Throw a needle at the first enemy in its way',
            ...shot(7),
            vfx: { cast: 'shot', castLands: true, pose: 'stitch' },
        },
        heavy: {
            words: 'Throw a needle through everyone in a line',
            ...pierce(9),
            vfx: { cast: 'needle', pose: 'stitch' },
        },
    },
    handgun: {
        style: 'shot',
        light: {
            words: 'Shoot at the first enemy in the way',
            ...shot(9),
            vfx: { cast: 'shot', castLands: true, pose: 'quickShot' },
        },
        heavy: {
            words: 'Shoot a charged bullet that bursts',
            ...shot(9, 2.2),
            vfx: { cast: 'shot', castLands: true, pose: 'powerShot', explosion: 'airburst' },
        },
    },
    shotgun: {
        style: 'shot',
        light: {
            words: 'Shoot a cone of pellets, each at the first enemy in its way',
            ...scatter(7, 30),
            vfx: { cast: 'pellets', castLands: true, pose: 'quickShot', sound: 'barrel' },
        },
        heavy: {
            words: 'Shoot both barrels at once, twice as many pellets in a wider cone',
            ...scatter(6.5, 46, 2),
            vfx: { cast: 'pellets', castLands: true, pose: 'powerShot', sound: 'barrels' },
        },
    },
    staff: {
        style: 'shot',
        light: {
            words: 'Send a bolt at the first enemy in its way',
            ...shot(9),
            vfx: { cast: 'shot', castLands: true, pose: 'quickShot' },
        },
        heavy: {
            words: 'Send a ball of magic that bursts',
            ...shot(8.5, 2.5),
            vfx: { cast: 'shot', castLands: true, pose: 'powerShot', explosion: 'burst' },
        },
    },
    tarotDeck: {
        style: 'shot',
        light: {
            words: 'Throw a card at the first enemy in its way',
            ...shot(8.5),
            vfx: { cast: 'thrownCard', castLands: true, pose: 'deal' },
        },
        heavy: {
            words: 'Split the throw into a fan of three cards',
            ...shots(8.5, 3, 24),
            vfx: { cast: 'thrownCard', castLands: true, pose: 'flourish' },
        },
    },
};
