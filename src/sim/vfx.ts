// What skills, buffs and entities cause on screen, by name. The colours come from their theme. Only
// the renderer knows what it looks like. The simulation ignores it. It is here so that one definition can describe everything.

import type { BuffName } from './names.ts';
import type { Theme } from './theme.ts';

/**
 * What weapons do, each kind in a way of its own, see `weaponMoves.ts`: every melee weapon the first
 * four, and every ranged one the rest.
 */
export const WEAPON_MOVES = [
    'thrust',
    'slash',
    'overhead',
    'powerStrike',
    'quickShot',
    'wideShot',
    'powerShot',
] as const;
export type WeaponMove = (typeof WEAPON_MOVES)[number];

export type Pose =
    | 'roll'
    | 'swipe'
    | 'embrace'
    | 'erupt'
    | 'leap'
    | 'kick'
    | 'jab'
    | 'lunge'
    | 'toss'
    /** A card, flicked straight ahead. */
    | 'deal'
    /** A wide sweep with a whole hand of cards. */
    | 'flourish'
    | 'spit'
    | 'smash'
    /** Up on its hind legs, and down with its teeth. */
    | 'rear'
    /** Its back turned and its spines raised, and then shaken loose. */
    | 'bristle'
    /** One arm drawn across, and thrown out ahead, with something long in its hand. */
    | 'lash'
    /** The same with both arms and half a turn. */
    | 'wideLash'
    /** A needle, thrown with two fingers. */
    | 'stitch'
    /** Two rounds on the toes, arms up. */
    | 'pirouette'
    /** A deep curtsy, arms wide, and slowly up again. */
    | 'curtsy'
    /** An arm held out to a partner. */
    | 'invite'
    /** Along the ground on one foot, the other one far behind. */
    | 'glide'
    | WeaponMove;

type Themed<Vfx> = Partial<Vfx> & { theme?: Theme };

/** What using a skill causes on screen. Parts that are left out aren't shown. */
export interface SkillVfx {
    /** Outlines the skill's area on the ground while it winds up. */
    windup?: 'area';
    charge?: 'charge';
    cast?:
        | 'slash'
        | 'claw'
        | 'throw'
        | 'nova'
        | 'slam'
        | 'flourish'
        | 'thrust'
        | 'lunge'
        | 'spear'
        | 'thorn'
        | 'kick'
        | 'quills'
        | 'quillShot'
        | 'leap'
        | 'lash'
        | 'wideLash'
        | 'needle'
        | 'pirouette'
        | 'glissade';
    /** Its cast flies to the end of the skill's range, and ends early in the first one it hits. */
    castLands?: boolean;
    /** Its cast moves along with the user, such as something in their hands. */
    castFollows?: boolean;
    /** Follows the user while attacks miss them, or else until the skill ends. */
    trail?: 'afterimage' | 'hooves';
    /** The user leaves ghosts of their own body behind, in the colour of the theme. */
    ghosts?: boolean;
    /** What the user's body does while it winds up and recovers. */
    pose?: Pose;
    explosion?:
        | 'fire'
        | 'void'
        | 'burst'
        | 'curse'
        | 'moonburst'
        | 'bloom'
        | 'lightning'
        | 'shatter'
        | 'slam'
        | 'curtain'
        | 'unravel'
        | 'snip';
    /** Changes for parts of a skill with other vfx, by the name its code gives them. */
    variants?: Readonly<Record<string, Themed<SkillVfx>>>;
    /** Changes to its cast while the user has a buff, by the name of the buff. */
    withBuff?: Readonly<Record<string, Themed<SkillVfx>>>;
    /** Shown until a warned spot is hit. */
    flight?: 'orb' | 'card';
    /** Shown while a warning follows someone. */
    link?: 'leech';
}

/** What a class keeps what it spends in, beside its skills. */
export type VesselStyle = 'hand' | 'sap' | 'silk';

/** The vessel of what a class spends. */
export interface VesselDef {
    style: VesselStyle;
    /** The buffs that are in it. For a hand of cards, one for each kind the style draws, in its order. */
    buffs: readonly BuffName[];
    /** How many stacks of them fill it. */
    full: number;
}

/** What a buff causes on screen, on whoever has it. */
export interface BuffVfx {
    /** Shown on actors for as long as they have it. */
    mark?:
        | 'wisps'
        | 'verdict'
        | 'moons'
        | 'pin'
        | 'drops'
        | 'sprouts'
        | 'regrowth'
        | 'stars'
        | 'embers'
        | 'fumes'
        | 'twins'
        | 'static'
        | 'halo'
        | 'stones'
        | 'bubble'
        | 'frost'
        | 'ice'
        | 'flames'
        | 'partyHat';
    /** Colours the health bar of whoever has it, and makes them glow a little. */
    tints?: boolean;
    /** Lights the body up in the buff's colour, the more the more stacks it has, see `full`. */
    glows?: boolean;
    /**
     * Fills a thin line under the health bar of whoever has it, and in the target frame, full at its
     * `maxStacks`. The first such buff shows.
     */
    meter?: boolean;
    /** The stacks at which the mark and glow are at their strongest. Without it, one is enough. */
    full?: number;
    /** The health that every stack lays claim to, which our own orb of health shows. */
    claims?: number;
    /** Whoever has it stops moving altogether, even to breathe. */
    stills?: boolean;
    /** Whoever has it flies up, and lands when it ends. */
    lifts?: boolean;
    /** Its stacks are parts of a dress that whoever has it still wears, all of them at `maxStacks`. */
    dresses?: boolean;
    /** Whoever has it hops to a beat, the same for everyone. */
    hops?: boolean;
}

/** What a tie looks like, from one end to the other. */
export interface TieVfx {
    style: 'ribbon';
    /** Someone who isn't there dances at its end on the ground. */
    partner?: boolean;
}

/** An effect that something sets off once. */
export interface OneOffVfx {
    style: 'nova' | 'hearts' | 'heartBurst' | 'spores';
    theme: Theme;
    radius: number;
}

export interface EntityVfx {
    /** Shown when a player uses it. */
    use?: OneOffVfx;
}

export interface ActorVfx extends EntityVfx {
    /** What else is seen when it dies, for someone who deserves more than falling to pieces. */
    death?: OneOffVfx;
}
