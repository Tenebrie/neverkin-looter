import type { EffectView, Theme } from '../../renderer.ts';
import type { Draw } from '../effects.ts';
import type { Four } from '../instances.ts';
import type { Particle } from '../particles.ts';
import type { Stage } from '../stage.ts';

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
    /** The colours of a body that isn't its own, and how bright those are. */
    tone: (theme: Theme) => { hot: Four; main: Four; bright: number };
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

/** A thorn, whatever it is made of, which only colours it. */
export const createThornBody =
    (stage: Stage, tone: Look['tone']): Part =>
    ({ theme }) => {
        const { hot, main, bright } = tone(theme);
        return ({ at, length, thick, yaw, pitch }) =>
            stage.spears.add([...at, length], [yaw, pitch, thick, bright], hot, main);
    };
