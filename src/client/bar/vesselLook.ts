import type { Uniforms } from './glPass.ts';
import type { Rgb } from './motion.ts';

/** What is in a vessel right now. */
export interface Held {
    /** Every stack of its buffs in the order they came, as indexes into `VesselDef.buffs`. */
    units: readonly number[];
    amount: number;
    full: number;
}

/** What a vessel holds, on its way to what it should show. */
export interface VesselMotion {
    move(held: Held, seconds: number): void;
    /** For its shader. */
    describe(): Uniforms;
    /** How strongly it lights the mist, from 0 to 1. */
    readonly power: number;
    /** The colour of that light. */
    readonly mood: Rgb;
}

/** How what a class spends looks in its orb, and in the mist around that. */
export interface VesselLook {
    /**
     * GLSL that defines `vec3 holds(vec2 p, float jitter, float pixel)`, the light at a place on the
     * glass, whose radius is 1.
     */
    holds: string;
    /** GLSL that defines `vec3 ownMist(vec2 p, float cloud, float vein)`, at a place in pixels. */
    mist: string;
    /** The light it throws on its rim. */
    tint: Rgb;
    /** The metal of its rim. */
    alloy: Rgb;
    /** Whether pointing at it shows how much there is, for what can't be counted at a glance. */
    showsAmount: boolean;
    createMotion(): VesselMotion;
}
