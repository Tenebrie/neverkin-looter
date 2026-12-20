// How skills and actors look, as plain data. The simulation ignores it. It is here so that one
// definition can describe all of a skill or an actor.

/** From the brightest part of an effect to the darkest. Colours are 0xrrggbb. */
export interface Palette {
    hot: number;
    main: number;
    deep: number;
}

export type Pose = 'roll' | 'leap' | 'kick' | 'jab' | 'lunge' | 'toss' | 'spit' | 'smash';

/** Effects by name, drawn by the renderer. Parts that are left out aren't shown. */
export interface SkillLook {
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
    /** Changes for parts of a skill that look different, by the name its code gives them. */
    variants?: Readonly<Record<string, Partial<SkillLook>>>;
    /** Changes to its cast while the user has a buff, by the name of the buff. */
    withBuff?: Readonly<Record<string, Partial<SkillLook>>>;
    /** Shown until a warned spot is hit. */
    flight?: 'orb' | 'card';
    /** Shown while a warning follows someone. */
    link?: 'leech';
}

/** How a buff looks on whoever has it, and in the list of our own. */
export interface BuffLook {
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
    /**
     * Every stack is shown as a card of its own, or all of them as a bar that fills up. The next card
     * isn't in the hand yet, and lies beside it.
     */
    shape?: 'card' | 'nextCard' | 'gauge';
}

export interface ActorLook {
    /** A capsule if left out. */
    model?: 'capsule' | 'dummy' | 'witch' | 'dryad' | 'spitter' | 'brute' | 'mender';
    color: number;
    height: number;
    light?: LightLook;
    /** Held out wide. */
    arms?: boolean;
    /** What else is seen when it dies, for someone who deserves more than falling to pieces. */
    farewell?: { effect: 'heartBurst'; palette: Palette; radius: number };
}

export interface LightLook {
    color: number;
    intensity: number;
    range: number;
}
