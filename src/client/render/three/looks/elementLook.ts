import type * as THREE from 'three/webgpu';
import type { EffectView, Theme } from '../../renderer.ts';
import type { Draw } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Particle } from '../particles.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import type { LaySwept, WeaponArea } from '../sweptAreas.ts';
import type { SwungWeapon } from '../sweeps.ts';
import type { TrailSpot } from '../trailRibbons.ts';
import type { GroundLook } from './groundLook.ts';

type Value = THREE.Node<'float'>;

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
    /** How much of its body is there, from 0 to 1: less as it sets off, and as it ends. */
    shown: number;
    /** Whether it still leaves something behind. Not once it has hit something. */
    isLaying: boolean;
}

export interface PartStart {
    theme: Theme;
    /** Something random, to make each one look different. */
    seed: number;
    /** Lower if it begins together with many others. */
    share: number;
    /**
     * How large it is, where 1 is a shot by itself, and that if left out. All that isn't sized by what flies goes by it: how
     * wide a trail or a glow is, and how much comes off.
     */
    size?: number;
}

/** The same for a trail: where on its way it is charged, and where it is spent, in metres. */
export interface TrailPartStart extends PartStart {
    edge: number;
    range: number;
    /** Where it begins to come in. If left out, wherever it is first laid. */
    begins?: number;
}

/** One part of what flies. Called once for each, and returns how to draw it every frame. */
export type Part<Start = PartStart> = (start: Start) => (flying: Flying, seconds: number) => void;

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
    weapon: Readonly<SwungWeapon>;
    /** All of the ground that it hits is lit up too. */
    isOnGround: boolean;
    progress: number;
}

/** A hit on a body. Its position is on the surface of that, on the side that the blow came from, and it stays there. */
export interface HitView extends EffectView {
    /** How high above the ground it is. */
    level: number;
}
interface HitStart extends Omit<PartStart, 'theme'> {
    /** For what should be seen more clearly. */
    isBlow: boolean;
    /** How large it is, compared with one on somebody as tall as a person. */
    size: number;
    /** How heavy the attack was, if the weapon itself met them rather than something that flew there. */
    melee?: 'light' | 'heavy';
}

/** An attack with a weapon in the hand, as it begins. */
export type Lash = WeaponArea & {
    isHeavy: boolean;
    /** Whose weapon it is, by id, for what stays with that. */
    follows?: number;
};

/** The way that something takes, in shaders. */
export interface LookPath {
    /** How far a trail is to the side of its straight way, in metres, and where something breaks out of it, from 0 to 1. */
    trail: (spot: Pick<TrailSpot, 'place' | 'seed'>) => { aside: Value; breaks: Value };
    /** The same for the edge of a blade, so many metres along its swing. */
    edge: (metres: Value, seed: Value) => Value;
    /** 0 along the paths of its trace, and more the further it is from them. */
    trace: (noise: THREE.Node<'vec4'>) => Value;
}

type Blast = (effect: EffectView, start: Omit<PartStart, 'theme'>) => Draw;

/** What something is made of, for everything that an effect may show of it. */
export interface Look {
    /** Its standard projectile. Skills may bring another body, and still take the rest. */
    body: Part;
    /** How bright the light is that something else is made of in its colours, such as a thorn. Usually 1. */
    bright: number;
    /** How hard loose pieces of it are pulled down, in metres per second twice. Below 0 they rise, as flames do. */
    pull: number;
    /** What is on the body. */
    coating: Part;
    /** What the body leaves behind, where it was. */
    trail: Part<TrailPartStart>;
    /** Where its trail, its blade and its trace go, for what breaks out along them in a mix. Without it, straight on. */
    path?: LookPath;
    /** The edge of a blade that swings. */
    edge: (start: PartStart) => (swing: Swing) => void;
    /** What a weapon does all over the ground that it hits: `air` between it and the edge, and a `trace` on the floor. */
    swept: { air: LaySwept; trace: LaySwept };
    /** What strikes along with a weapon or stays where it went, such as a vine or stars. Called as that begins. Without it, there is only light. */
    lash?: (lash: Lash) => void;
    /** What becomes of a spark that a weapon throws, which is `usual` for plain light. */
    spark: (theme: Theme, usual: Particle) => void;
    /** What flies about where its power goes off, larger than a spark. `usual` is how something of that size would fly. */
    fleck: (theme: Theme, usual: Particle) => void;
    /** On whoever is hit, in the direction of the blow. */
    hit: (hit: HitView, start: HitStart) => ((hit: HitView, seconds: number) => void) | undefined;
    /**
     * What an explosion is, within its flash and its ring: a `ball` that burns away, that with something `around` it, or only
     * something of its own. `share` also counts how large the explosion is meant to look.
     */
    blast: 'ball' | { around: Blast } | Blast;
    /** What becomes of the ground, or `untouched` for a type that does nothing to it so far. */
    ground: 'untouched' | GroundLook;
}

/**
 * Which way something flies that a blow knocks off a body, if that went towards `facing`: aside and back rather than
 * through it. `side` is 1 to the right or -1.
 */
export const glance = (facing: number, side = Math.random() < 0.5 ? 1 : -1): number =>
    facing + side * between(1.25, 2.5);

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

/** Where something lays its trail, this far ahead of its middle. Undefined once it no longer does. */
export const getLaid = (flying: Flying, ahead: number) =>
    flying.isLaying ? { at: getPointAlong(flying, ahead), place: flying.flown + ahead } : undefined;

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
