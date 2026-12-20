// What skills, buffs and entities cause on screen, by name and colour. Only the renderer knows what that
// looks like. The simulation ignores it. It is here so that one definition can describe everything.

/** From the brightest part of an effect to the darkest. Colours are 0xrrggbb. */
export interface Palette {
    hot: number;
    main: number;
    deep: number;
}

export type Pose = 'roll' | 'leap' | 'kick' | 'jab' | 'lunge' | 'toss' | 'spit' | 'smash';

/** What using a skill causes on screen. Parts that are left out aren't shown. */
export interface SkillVfx {
    palette: Palette;
    /** Colour of its warnings, if not the main one. Red is taken by what can hurt us. */
    warning?: number;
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
        | 'kick';
    /** Its cast moves along with the user, such as something in their hands. */
    castFollows?: boolean;
    /** Follows the user while attacks miss them, or else until the skill ends. */
    trail?: 'afterimage' | 'hooves';
    /** What the user's body does while it winds up and recovers. */
    pose?: Pose;
    explosion?: 'fire' | 'void' | 'burst' | 'curse' | 'moonburst' | 'bloom' | 'lightning';
    /** Changes for parts of a skill with other vfx, by the name its code gives them. */
    variants?: Readonly<Record<string, Partial<SkillVfx>>>;
    /** Changes to its cast while the user has a buff, by the name of the buff. */
    withBuff?: Readonly<Record<string, Partial<SkillVfx>>>;
    /** Shown until a warned spot is hit. */
    flight?: 'orb' | 'card';
    /** Shown while a warning follows someone. */
    link?: 'leech';
}

/** What a buff causes on screen, on whoever has it. */
export interface BuffVfx {
    palette: Palette;
    /** Shown on actors for as long as they have it. */
    mark?:
        | 'wisps'
        | 'verdict'
        | 'moons'
        | 'pin'
        | 'drops'
        | 'sprouts'
        | 'stars'
        | 'embers'
        | 'fumes'
        | 'twins'
        | 'static'
        | 'halo'
        | 'stones'
        | 'bubble';
    /** Colours the health bar of whoever has it, and makes them glow a little. */
    tint?: number;
    /** Whoever has it flies up, and lands when it ends. */
    lifts?: boolean;
}

/** An effect that something sets off once. */
export interface OneOffVfx {
    style: 'nova' | 'hearts' | 'heartBurst';
    palette: Palette;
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
