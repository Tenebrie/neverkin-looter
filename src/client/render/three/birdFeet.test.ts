import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createActorModel, placeBody } from './actorModels.ts';

// Whether the feet of the bird people stand on the ground: flat, at its height, and without sliding.

const STEP = 1 / 60;
const LASTS = { windup: 0.38, recovery: 0.36 };

/** What someone does at a moment: how fast they go, in world units a second, which way, and what they face. */
interface Moment {
    speed?: number;
    /** Which way they go, in radians. */
    way?: number;
    facing?: number;
    move?: 'slash' | 'overhead';
}

const SPEEDS_UP = 120;

/** What a foot does in a frame, in metres and radians. */
interface FootMoment {
    /** How high its lowest point is, and its ankle. */
    low: number;
    ankle: number;
    /** How far the outer part of its middle toe is tipped, went over the ground, and turned. */
    tipped: number;
    slid: number;
    turned: number;
    /** How far apart the claws at the sides are. */
    spread: number;
}

function track(name: 'birdDancer' | 'birdHexdealer' | 'birdWarden', at: (time: number) => Moment) {
    const model = createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0));
    const feet: THREE.Object3D[] = [];
    let thigh: THREE.Object3D | undefined;
    model.body.traverse((one) => {
        if (one.name === 'foot') feet.push(one);
        if (one.name === 'thigh') thigh ??= one;
    });
    expect(feet).toHaveLength(2);
    /** Every corner of the toes, with what moves it. */
    const soles = feet.map((foot) => {
        const corners: { part: THREE.Object3D; at: THREE.Vector3 }[] = [];
        foot.traverse((part) => {
            if (!/^toe/.test(part.parent?.name ?? '') || !(part instanceof THREE.Mesh)) return;
            const position = (part as THREE.Mesh).geometry.getAttribute('position');
            for (let index = 0; index < position.count; index++)
                corners.push({
                    part,
                    at: new THREE.Vector3().fromBufferAttribute(position, index),
                });
        });
        const ends: THREE.Object3D[] = [];
        foot.traverse((part) => void (part.name === 'toeEnd' && ends.push(part)));
        return { corners, ends };
    });
    const before = feet.map(() => ({ at: new THREE.Vector3(), way: new THREE.Vector3() }));
    const position = { x: 0, y: 0 };
    const [velocity, change] = [new THREE.Vector2(), new THREE.Vector2()];
    const frames: { feet: FootMoment[]; hips: number }[] = [];
    const corner = new THREE.Vector3();
    for (let time = 0; time < 4; time += STEP) {
        const { speed = 0, way = 0, facing = 0, move } = at(time);
        // As quickly as anyone speeds up and slows down in the game.
        change.set(Math.cos(way) * speed, Math.sin(way) * speed).sub(velocity);
        velocity.add(change.clampLength(0, SPEEDS_UP * STEP));
        position.x += velocity.x * STEP;
        position.y += velocity.y * STEP;
        const since = (time % (LASTS.windup + LASTS.recovery)) - LASTS.windup;
        const progress = since / (since < 0 ? LASTS.windup : LASTS.recovery);
        const pose = move && { name: move, progress, lasts: LASTS };
        placeBody(model, position, facing, 0.5, pose);
        model.sway?.(time, STEP, 0, pose, 1, { worn: 0, isChanged: false });
        model.body.updateMatrixWorld(true);
        const now = feet.map((foot, index): FootMoment => {
            const { corners = [], ends = [] } = soles[index] ?? {};
            const heights = corners.map(
                ({ part, at: own }) => corner.copy(own).applyMatrix4(part.matrixWorld).y,
            );
            const [middle = foot, right = foot, left = foot] = ends;
            const joint = middle.getWorldPosition(new THREE.Vector3());
            const ahead = new THREE.Vector3(1, 0, 0).transformDirection(middle.matrixWorld);
            const up = new THREE.Vector3(0, 1, 0).transformDirection(middle.matrixWorld);
            const last = before[index] ?? { at: joint, way: ahead };
            const claws = [right, left].map((one) =>
                one.localToWorld(new THREE.Vector3(0.1, 0, 0)),
            );
            const seen = {
                low: Math.min(...heights),
                ankle: foot.getWorldPosition(new THREE.Vector3()).y,
                tipped: Math.acos(Math.min(1, up.y)),
                slid: Math.hypot(joint.x - last.at.x, joint.z - last.at.z),
                turned: ahead.angleTo(last.way),
                spread: claws[0]?.distanceTo(claws[1] ?? joint) ?? 0,
            };
            last.at.copy(joint);
            last.way.copy(ahead);
            return seen;
        });
        frames.push({ feet: now, hips: thigh?.getWorldPosition(corner).y ?? NaN });
    }
    return frames.slice(30);
}

/** Its toes lie on the ground and stay where they are, whether or not the ankle has come up already. */
const isPlanted = ({ low, tipped, slid, turned }: FootMoment) =>
    Math.abs(low) < 0.015 && tipped < 0.06 && slid < 0.005 && turned < 0.03;
/** The whole foot does. */
const isFlat = (foot: FootMoment) => isPlanted(foot) && foot.ankle < 0.095;

const HALF = Math.PI / 2;
const WAYS: Record<string, { at: (time: number) => Moment; carried: number }> = {
    // `carried` is how much of the time a foot has to stand on the ground at least.
    standing: { at: () => ({}), carried: 1 },
    'standing and striking': { at: () => ({ move: 'slash' }), carried: 0.95 },
    creeping: { at: () => ({ speed: 0.8 }), carried: 0.97 },
    walking: { at: () => ({ speed: 2 }), carried: 0.97 },
    'walking and striking': { at: () => ({ speed: 2.5, move: 'overhead' }), carried: 0.9 },
    'going at half speed': { at: () => ({ speed: 4 }), carried: 0.8 },
    running: { at: () => ({ speed: 7 }), carried: 0.55 },
    'running aside': { at: () => ({ speed: 7, way: HALF }), carried: 0.55 },
    'running backwards': { at: () => ({ speed: 7, way: Math.PI }), carried: 0.55 },
    'walking backwards': { at: () => ({ speed: 2, way: 2.6 }), carried: 0.95 },
    'turning on the spot': { at: (time) => ({ facing: time * 2.5 }), carried: 0.9 },
    // Faster than feet can follow, so that some of it is spent turning on the spot.
    'turning back and forth': {
        at: (time) => ({ facing: Math.floor(time / 0.5) % 2 ? Math.PI : 0 }),
        carried: 0.75,
    },
    'running in circles': {
        at: (time) => ({ speed: 7, way: time * 3, facing: time * 3 }),
        carried: 0.5,
    },
    'running and stopping': {
        at: (time) => ({ speed: time % 1.2 < 0.6 ? 7 : 0 }),
        carried: 0.6,
    },
};

/** How quickly the speed of the hips changes at most, in metres per second squared, and how far up and down they go. */
function measureHips(heights: readonly number[]) {
    const speeds = heights.slice(1).map((height, index) => (height - (heights[index] ?? 0)) / STEP);
    const changes = speeds.slice(1).map((speed, index) => (speed - (speeds[index] ?? 0)) / STEP);
    return {
        quickest: Math.max(...changes.map(Math.abs)),
        range: Math.max(...heights) - Math.min(...heights),
    };
}

describe.each(['birdDancer', 'birdHexdealer', 'birdWarden'] as const)('%s', (name) => {
    it.each(Object.keys(WAYS))('stands on her feet while %s', (way) => {
        const { at, carried } = WAYS[way] ?? { at: () => ({}), carried: 1 };
        const frames = track(name, at);
        const count = (is: (foot: FootMoment) => boolean) =>
            frames.filter(({ feet }) => feet.some(is)).length / frames.length;
        const lowest = Math.min(...frames.flatMap(({ feet }) => feet.map(({ low }) => low)));
        expect(count(isPlanted)).toBeGreaterThanOrEqual(carried);
        expect(lowest).toBeGreaterThan(-0.015);
    });

    it('lifts closed feet, and opens them before they land', () => {
        const flying = track(name, () => ({ speed: 2 })).flatMap(({ feet }) =>
            feet.filter((foot) => !isPlanted(foot)),
        );
        const highest = Math.max(...flying.map(({ ankle }) => ankle));
        expect(highest).toBeGreaterThan(0.2);
        for (const { ankle, spread } of flying)
            if (ankle > highest * 0.9) expect(spread).toBeLessThan(0.12);
        expect(Math.max(...flying.map(({ spread }) => spread))).toBeGreaterThan(0.2);
    });

    it('stands flat in the middle of every step, and leaves over its toes', () => {
        const frames = track(name, () => ({ speed: 2 }));
        const share = (is: (foot: FootMoment) => boolean) =>
            frames.filter(({ feet }) => feet.some(is)).length / frames.length;
        expect(share(isFlat)).toBeGreaterThan(0.6);
        const rolling = frames.flatMap(({ feet }) => feet.filter(isPlanted));
        expect(Math.max(...rolling.map(({ ankle }) => ankle))).toBeGreaterThan(0.12);
    });
});

/** How far hips may go up and down, in metres, and how quickly their speed may change, in metres per second squared. */
const HIPS = { range: 0.025, quick: 20, changing: 0.08 };

describe.each(['birdDancer', 'birdHexdealer', 'birdWarden'] as const)(
    'the hips of a %s',
    (name) => {
        const measure = (at: (time: number) => Moment) =>
            measureHips(track(name, at).map(({ hips }) => hips));

        it.each([0.4, 0.8, 1.2, 2, 3, 4, 5, 6, 7, 8])('go evenly at %s m/s', (speed) => {
            const { quickest, range } = measure(() => ({ speed }));
            expect(range).toBeLessThan(HIPS.range);
            expect(quickest).toBeLessThan(HIPS.quick);
        });

        it.each<[string, (time: number) => Moment]>([
            ['start and stop', (time) => ({ speed: time % 1.2 < 0.6 ? 7 : 0 })],
            ['stutter', (time) => ({ speed: time % 0.3 < 0.2 ? 7 : 0 })],
            ['walk and run in turn', (time) => ({ speed: time % 1 < 0.5 ? 7 : 1.5 })],
            ['turn on the spot', (time) => ({ facing: Math.floor(time / 0.3) * 2 })],
            ['turn in a run', (time) => ({ speed: 7, way: Math.floor(time / 0.4) * 1.5 })],
        ])('never jerk when they %s', (_name, at) => {
            const { quickest, range } = measure(at);
            expect(range).toBeLessThan(HIPS.changing);
            expect(quickest).toBeLessThan(HIPS.quick);
        });
    },
);
