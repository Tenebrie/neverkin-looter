import type { EffectView, Theme } from '../../renderer.ts';
import type { Draw } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Particle } from '../particles.ts';
import type { Stage } from '../stage.ts';
import { easeOut } from '../stage.ts';

/** Something long that flies or is thrust, as it is in this frame. All in metres and radians. */
export interface Flying {
    /** Its middle. */
    at: readonly [number, number, number];
    /** Its direction on the ground, and how far it points up. */
    yaw: number;
    pitch: number;
    length: number;
    thick: number;
    /** How far it has come. */
    flown: number;
    /** Set once it is charged: how much it still flares up from that, from 1 down to 0. */
    flare?: number;
    /** How much of its body is there, from 0 to 1: less as it sets off, and none soon after it ended. */
    shown: number;
    /** Set once it has ended, see `FlightView.ended`: for how many seconds, and how far along its way. */
    ended?: { seconds: number; flown: number };
}

export interface PartStart {
    theme: Theme;
    /** Something random, to make each one look different. */
    seed: number;
    /** Lower if it begins together with many others. */
    share: number;
}

/** One part of what flies. Called once for each, and returns how to draw it every frame. */
export type Part = (start: PartStart) => (flying: Flying, seconds: number) => void;

/** A blade on its way around, whose shape belongs to the weapon. */
export interface Swing {
    x: number;
    y: number;
    height: number;
    facing: number;
    radius: number;
    /** The full angle. */
    arc: number;
    /** 1 to the right, or -1. */
    turn: 1 | -1;
    /** All of the ground that it hits is lit up too. */
    isOnGround: boolean;
    progress: number;
}

/** What something is made of, for everything that an effect may show of it. */
export interface Look {
    /** Its standard projectile. Skills may bring another body, and still take the rest. */
    body: Part;
    /** How bright the light is that something else is made of in its colours, such as a thorn. Usually 1. */
    bright: number;
    /** What is on the body. */
    coating: Part;
    /** What the body leaves behind. */
    trail: Part;
    /** The edge of a blade that swings. */
    edge: (start: PartStart) => (swing: Swing) => void;
    /** What becomes of a spark that a weapon throws, which is `usual` for plain light. */
    spark: (theme: Theme, usual: Particle) => void;
    /** On whoever is hit, in the direction of the blow. `isBlow` for what should be seen more clearly. */
    hit: (
        effect: EffectView,
        start: Omit<PartStart, 'theme'> & { isBlow: boolean },
    ) => Draw | undefined;
}

/** A point on what flies, this far ahead of its middle. */
export function getPointAlong({ at, yaw, pitch }: Flying, ahead: number) {
    const [x, y, z] = at;
    const flat = Math.cos(pitch) * ahead;
    return [
        x + Math.cos(yaw) * flat,
        y + Math.sin(pitch) * ahead,
        z + Math.sin(yaw) * flat,
    ] as const;
}

/** How strong its light is: 1, and more once it is charged. */
export const getPower = ({ flare }: Flying): number => (flare === undefined ? 1 : 1.4 + flare);

/** Seconds that a trail takes to run out, unless a look has its own. */
const TRAIL_SECONDS = 0.5;

/**
 * Where a trail begins and ends that is `long` behind what flies, as metres ahead of it. Once that has ended, the tail
 * catches up with the place where it did, and `left` goes from 1 to 0. Undefined once nothing is left. `age` is the
 * seconds since it ended.
 */
export function getTrail({ flown, ended }: Flying, long: number, seconds = TRAIL_SECONDS) {
    const tail = -Math.min(flown, long);
    if (!ended) return { head: 0, tail, left: 1, age: 0 };
    const part = ended.seconds / seconds;
    if (part >= 1) return undefined;
    // What had flown on beyond that place draws back to it, but never to where there was nothing.
    const goal = Math.min(0, Math.max(tail, ended.flown - flown));
    const pull = 1 - (1 - part) ** 2;
    return {
        head: goal * easeOut(Math.min(1, part * 3)),
        tail: tail + (goal - tail) * pull,
        left: 1 - part,
        age: ended.seconds,
    };
}

/** How far something flies until its body is all there, in metres. */
export const FADE_IN = 1.1;

/** A small, bright front that dissolves backwards. `wide` is how wide it is, and `sharp` how pointed, up to 1. */
export const createLightBody =
    (stage: Stage, { bright = 1, wide = 1, sharp = 0 }): Part =>
    ({ theme }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return (flying) => {
            const { length, thick, shown } = flying;
            const half = thick * (sharp > 0 ? 0.95 : 1.5) * wide;
            stage.lights.add(
                [...getPointAlong(flying, length * 0.5), 0],
                [...getPointAlong(flying, -length * (sharp > 0 ? 0.75 : 0.4)), half],
                [1.5 * bright * getPower(flying) * shown, sharp, 0, 0],
                hot,
                main,
            );
        };
    };
