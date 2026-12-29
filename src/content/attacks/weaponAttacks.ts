import type { SkillDef } from '../../sim/api.ts';
import type { WeaponKind } from '../weaponKinds.ts';
import type { AttackShape, TurningShape } from './attackShapes.ts';
import {
    burstingShot,
    dash,
    pierce,
    scatter,
    scatterAll,
    shot,
    shots,
    slam,
    sweep,
    swing,
    thrust,
} from './attackShapes.ts';

/** One way to attack with a weapon. How much it deals and how long it takes is up to the skill and the weapon. */
export interface AttackDef extends AttackShape {
    /**
     * What it does, as a tooltip begins, such as `Swing at everyone in front of you`. `for 5 damage` follows, see
     * `describeAttack`. What fires pellets is told what to call them, such as `6 pellets`.
     */
    words: string | ((pellets: string) => string);
    vfx: NonNullable<SkillDef['vfx']>;
}

/** One that also goes in every direction at once, for whoever spins with it. */
interface LightAttackDef extends AttackDef, TurningShape {
    /** The words for that. */
    wordsAround: AttackDef['words'];
}

/** How a weapon attacks, for skills that do or look like something else with what is shot, or with what has a point. */
export type AttackStyle = 'thrust' | 'swing' | 'shot';

export interface WeaponAttacks {
    /** Of both attacks. What is shot flies on without its user. */
    style: AttackStyle;
    light: LightAttackDef;
    /** Takes longer and deals more, see `HEAVY`. */
    heavy: AttackDef;
}

/** The light attack of a weapon in every direction at once. Its user spins, and so does a blade in their hand. */
export const turnAround = ({ style, light }: WeaponAttacks): AttackDef => ({
    ...light.allAround,
    words: light.wordsAround,
    vfx: { ...(style === 'shot' ? light.vfx : { cast: 'slash' }), pose: 'pirouette' },
});

/** How much longer than a light attack a heavy one winds up and recovers, and how much more it deals. */
export const HEAVY = { windup: 1.69, recovery: 1.43, damage: 1.8 } as const;

/** What anyone can do with nothing in their hands. */
export const bareHands: WeaponAttacks = {
    style: 'swing',
    light: {
        words: 'Punch everyone right in front of you',
        wordsAround: 'Strike everyone right around you',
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
            wordsAround: 'Swing at everyone around you',
            ...swing(3.1, 90),
            vfx: { cast: 'slash', pose: 'slash' },
        },
        heavy: {
            words: 'Slash wide at everyone in front of you',
            ...sweep(3.3, 170),
            vfx: { cast: 'slash', castWeight: 'heavy', pose: 'cleave' },
        },
    },
    rapier: {
        style: 'thrust',
        light: {
            words: 'Thrust ahead',
            wordsAround: 'Swing your blade at everyone around you',
            ...thrust(3.5, 1.2),
            vfx: { cast: 'thrust', castFollows: true, pose: 'thrust' },
        },
        heavy: {
            words: 'Dash through everyone in a line, or thrust in place if you aim close by,',
            ...dash(5.5, 1.1),
            vfx: { cast: 'lunge', castFollows: true, pose: 'lunge', ghosts: true },
        },
    },
    spear: {
        style: 'thrust',
        light: {
            words: 'Thrust far ahead',
            wordsAround: 'Swing your weapon all the way around you',
            ...thrust(4.1, 1.6),
            vfx: { cast: 'thrust', castFollows: true, pose: 'jab' },
        },
        heavy: {
            words: 'Push everyone in front of you back with a wide sweep',
            ...sweep(4.1, 160, 2),
            vfx: { cast: 'slash', castWeight: 'heavy', pose: 'cleave' },
        },
    },
    maul: {
        style: 'swing',
        light: {
            words: 'Swing wide at everyone in front of you',
            wordsAround: 'Swing your weapon all the way around you',
            ...swing(3.3, 140),
            vfx: { cast: 'slash', pose: 'slash' },
        },
        heavy: {
            words: 'Slam your weapon into the ground ahead',
            ...slam(2.3, 3.2),
            vfx: { pose: 'powerStrike', explosion: 'slam' },
        },
    },
    needle: {
        style: 'shot',
        light: {
            words: 'Throw a needle at the first enemy in its way',
            wordsAround: 'Throw needles in all directions, each at the first enemy in its way',
            ...shot(7),
            vfx: { cast: 'shot', castLands: true, pose: 'stitch' },
        },
        heavy: {
            words: 'Throw a needle through everyone in a line',
            ...pierce(9),
            // Charged from the start, as nothing stops it.
            vfx: { cast: 'shot', castEdge: 0, pose: 'stitch' },
        },
    },
    handgun: {
        style: 'shot',
        light: {
            words: 'Shoot at the first enemy in the way',
            wordsAround: 'Shoot in all directions, each time at the first enemy in the way',
            ...shot(9),
            vfx: { cast: 'shot', castLands: true, pose: 'quickShot' },
        },
        heavy: {
            words: 'Shoot a charged bullet that bursts',
            ...burstingShot(9, 2.2),
            vfx: { cast: 'shot', castLands: true, pose: 'powerShot', explosion: 'airburst' },
        },
    },
    shotgun: {
        style: 'shot',
        light: {
            words: (pellets) => `Shoot ${pellets}`,
            wordsAround: (pellets) => `Shoot ${pellets} in all directions`,
            ...scatter(7, { wide: 0.55, degrees: 11 }),
            vfx: { cast: 'pellets', castLands: true, pose: 'quickShot', sound: 'barrel' },
        },
        heavy: {
            words: (pellets) => `Shoot ${pellets} from both barrels at once`,
            ...scatterAll(6.5, { wide: 0.95, degrees: 17 }, 2),
            vfx: { cast: 'pellets', castLands: true, pose: 'powerShot', sound: 'barrels' },
        },
    },
    staff: {
        style: 'shot',
        light: {
            words: 'Send a bolt at the first enemy in its way',
            wordsAround: 'Send bolts in all directions, each at the first enemy in its way',
            ...shot(9),
            vfx: { cast: 'shot', castLands: true, pose: 'quickShot' },
        },
        heavy: {
            words: 'Send a ball of magic that bursts',
            ...burstingShot(8.5, 2.5),
            vfx: { cast: 'shot', castLands: true, pose: 'powerShot', explosion: 'burst' },
        },
    },
    tarotDeck: {
        style: 'shot',
        light: {
            words: 'Throw a card at the first enemy in its way',
            wordsAround: 'Throw cards in all directions, each at the first enemy in its way',
            ...shot(8.5),
            vfx: { cast: 'thrownCard', castLands: true, pose: 'deal' },
        },
        heavy: {
            words: 'Throw three cards in a fan, together',
            ...shots(8.5, 3, 24),
            vfx: { cast: 'thrownCard', castLands: true, pose: 'flourish' },
        },
    },
};
