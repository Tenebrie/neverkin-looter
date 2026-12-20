// How skills and actors look, as plain data. The simulation ignores it. It is here so that one
// definition can describe all of a skill or an actor.

/** From the brightest part of an effect to the darkest. Colours are 0xrrggbb. */
export interface Palette {
    hot: number;
    main: number;
    deep: number;
}

/** Effects by name, drawn by the renderer. Parts that are left out aren't shown. */
export interface SkillLook {
    palette: Palette;
    /** Colour of its warnings, if not the main one. Red is taken by what can hurt us. */
    warning?: number;
    /** Outlines the skill's area on the ground while it winds up. */
    windup?: 'area';
    charge?: 'charge';
    cast?: 'slash' | 'claw' | 'throw' | 'nova' | 'slam' | 'flourish';
    /** Follows the user while attacks miss them, or else until the skill ends. */
    trail?: 'afterimage';
    /** What the user's body does after it takes effect. */
    pose?: 'roll';
    explosion?: 'fire' | 'void' | 'burst' | 'curse' | 'moonburst';
    /** Changes for parts of a skill that look different, by the name its code gives them. */
    variants?: Readonly<Record<string, Partial<SkillLook>>>;
    /** Shown until a warned spot is hit. */
    flight?: 'orb' | 'card';
    /** Shown while a warning follows someone. */
    link?: 'leech';
}

/** How a buff looks on whoever has it, and in the list of our own. */
export interface BuffLook {
    palette: Palette;
    /** Shown on actors for as long as they have it. */
    mark?: 'wisps' | 'verdict' | 'moons';
    /** Every stack is shown as a card of its own. */
    shape?: 'card';
}

export interface ActorLook {
    /** A capsule if left out. */
    model?: 'capsule' | 'dummy' | 'witch';
    color: number;
    height: number;
    light?: LightLook;
    /** Held out wide. */
    arms?: boolean;
}

export interface LightLook {
    color: number;
    intensity: number;
    range: number;
}
