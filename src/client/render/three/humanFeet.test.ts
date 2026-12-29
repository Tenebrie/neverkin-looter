import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { BuiltActor } from './actorModels.ts';
import { createActorModel } from './actorModels.ts';
import { createPerson } from './personModel.ts';
import { townspeople } from './townspeople/allTownspeople.ts';

// Whether people stand on the ground when they walk and run: a foot that is down stays where it is, and none goes below.

const STEP = 1 / 120;
const LASTS = { windup: 0.38, recovery: 0.36 };
/** As quickly as anyone speeds up and slows down in the game, in metres per second squared. */
const SPEEDS_UP = 120;

/** What someone does at a moment: how fast they go, in metres a second, which way, and what they face. */
interface Moment {
    speed?: number;
    way?: number;
    facing?: number;
    move?: 'slash' | 'lunge';
}

/** What a foot does in a frame, in metres, and metres a second. */
interface FootMoment {
    /** How high the lowest corner of its shoe is. */
    low: number;
    /** How fast the shoe goes over the ground where it touches it, or nothing while it is in the air. */
    slides: number | undefined;
    /** How much higher its heel is than its toes. */
    tipped: number;
}

/** Closer to the ground than this, in metres, and a shoe stands on it: soles differ in length by about a centimetre. */
const TOUCHES = 0.012;

/** Slim ones, one of them in heels, and heavy ones, who stand in town and would walk like this. */
const PEOPLE = ['witch', 'dancerMan', 'humanWardenEnby', 'cook', 'mechanic'] as const;
type PersonName = (typeof PEOPLE)[number];

function build(name: PersonName): Pick<BuiltActor, 'body' | 'sway'> {
    if (name !== 'cook' && name !== 'mechanic')
        return createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0));
    const material = new THREE.MeshStandardNodeMaterial();
    return createPerson(townspeople[name].look, material, { idle: () => undefined });
}

function track(name: PersonName, at: (time: number) => Moment) {
    const model = build(name);
    const feet: THREE.Object3D[] = [];
    model.body.traverse((one) => {
        if (one.name === 'foot') feet.push(one);
    });
    expect(feet).toHaveLength(2);
    /** Every corner of each shoe, from the foot, and where it was in the last frame. */
    model.body.updateMatrixWorld(true);
    const shoes = feet.map((foot) => {
        const corners: { own: THREE.Vector3; last: THREE.Vector3 }[] = [];
        const toFoot = foot.matrixWorld.clone().invert();
        foot.traverse((part) => {
            if (!(part instanceof THREE.Mesh)) return;
            const position = (part as THREE.Mesh).geometry.getAttribute('position');
            for (let index = 0; index < position.count; index++)
                corners.push({
                    own: new THREE.Vector3()
                        .fromBufferAttribute(position, index)
                        .applyMatrix4(part.matrixWorld)
                        .applyMatrix4(toFoot),
                    last: new THREE.Vector3(0, Infinity, 0),
                });
        });
        return corners;
    });
    const position = { x: 0, y: 0 };
    const [velocity, change, now] = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector3()];
    const frames: { feet: FootMoment[]; hips: THREE.Vector3 }[] = [];
    for (let time = 0; time < 4; time += STEP) {
        const { speed = 0, way = 0, facing = 0, move } = at(time);
        change.set(Math.cos(way) * speed, Math.sin(way) * speed).sub(velocity);
        velocity.add(change.clampLength(0, SPEEDS_UP * STEP));
        position.x += velocity.x * STEP;
        position.y += velocity.y * STEP;
        const since = (time % (LASTS.windup + LASTS.recovery)) - LASTS.windup;
        const progress = since / (since < 0 ? LASTS.windup : LASTS.recovery);
        const pose = move && { name: move, progress, lasts: LASTS };
        model.body.position.set(position.x, 0, position.y);
        model.body.rotation.y = -facing;
        model.sway?.(time, STEP, 0, pose, 1, { worn: 0, isChanged: false });
        model.body.updateMatrixWorld(true);
        const seen = feet.map((foot, index): FootMoment => {
            let [low, slides] = [Infinity, Infinity];
            for (const { own, last } of shoes[index] ?? []) {
                now.copy(own).applyMatrix4(foot.matrixWorld);
                low = Math.min(low, now.y);
                // A shoe that rolls over an edge stands on that, and the rest of it moves.
                if (Math.max(now.y, last.y) < TOUCHES)
                    slides = Math.min(slides, Math.hypot(now.x - last.x, now.z - last.z) / STEP);
                last.copy(now);
            }
            const toes = foot.localToWorld(new THREE.Vector3(0.15, 0, 0)).y;
            const heel = foot.localToWorld(new THREE.Vector3(-0.05, 0, 0)).y;
            return { low, slides: slides === Infinity ? undefined : slides, tipped: heel - toes };
        });
        const hips = feet[0]?.parent?.parent?.parent?.getWorldPosition(new THREE.Vector3());
        if (!hips) throw new Error('Legs need hips');
        frames.push({ feet: seen, hips: hips.sub(model.body.position) });
    }
    return frames.slice(60);
}

const HALF = Math.PI / 2;
/** `carried` is how much of the time a foot has to stand on the ground at least. */
const WAYS: Record<string, { at: (time: number) => Moment; carried: number }> = {
    standing: { at: () => ({}), carried: 1 },
    'standing and striking': { at: () => ({ move: 'slash' }), carried: 0.95 },
    creeping: { at: () => ({ speed: 0.8 }), carried: 0.95 },
    walking: { at: () => ({ speed: 1.6 }), carried: 0.95 },
    'as fast as skills let them': { at: () => ({ speed: 3.5 }), carried: 0.75 },
    'walking and striking': { at: () => ({ speed: 3.5, move: 'slash' }), carried: 0.6 },
    running: { at: () => ({ speed: 7 }), carried: 0.5 },
    'going aside': { at: () => ({ speed: 3.5, way: HALF }), carried: 0.7 },
    'going aside to the left': { at: () => ({ speed: 3.5, way: -HALF }), carried: 0.7 },
    'going backwards': { at: () => ({ speed: 3.5, way: Math.PI }), carried: 0.7 },
    'going back and to a side': { at: () => ({ speed: 3.5, way: 2.4 }), carried: 0.7 },
    'turning on the spot': { at: (time) => ({ facing: time * 2.5 }), carried: 0.95 },
    'running in circles': {
        at: (time) => ({ speed: 7, way: time * 3, facing: time * 3 }),
        carried: 0.45,
    },
    'running and stopping': {
        at: (time) => ({ speed: time % 1.2 < 0.6 ? 7 : 0 }),
        carried: 0.6,
    },
    'going back and forth': {
        at: (time) => ({ speed: 3.5, way: time % 1 < 0.5 ? 0 : Math.PI }),
        carried: 0.6,
    },
};

/** How many frames the last centimetre to the ground takes at most. */
const LANDS = 3;
/** A foot that slides faster than this can be seen to skate, in metres a second. */
const SKATES = 0.2;

describe.each(PEOPLE)('%s', (name) => {
    it.each(Object.keys(WAYS))('stands on feet that stay in place while %s', (way) => {
        const { at, carried } = WAYS[way] ?? { at: () => ({}), carried: 1 };
        const frames = track(name, at);
        const standing = frames.filter(({ feet }) =>
            feet.some(({ slides }) => slides !== undefined && slides < SKATES),
        );
        expect(standing.length / frames.length).toBeGreaterThanOrEqual(carried);
        // Once it is down, and until it leaves.
        const slides = [0, 1].flatMap((index) =>
            frames.flatMap(({ feet }, frame) => {
                const near = frames.slice(Math.max(0, frame - LANDS), frame + 2);
                const isDown = near.every((one) => one.feet[index]?.slides !== undefined);
                const slid = feet[index]?.slides;
                return isDown && slid !== undefined ? [slid] : [];
            }),
        );
        expect(slides.length).toBeGreaterThan(0);
        expect(slides.filter((one) => one > SKATES).length / slides.length).toBeLessThan(0.05);
        const lowest = Math.min(...frames.flatMap(({ feet }) => feet.map(({ low }) => low)));
        expect(lowest).toBeGreaterThan(-0.01);
    });
});

describe('someone who walks', () => {
    const getTipped = (way: number) => {
        const down = track('witch', () => ({ speed: 1.6, way })).flatMap(({ feet }) =>
            feet.filter(({ slides }) => slides !== undefined),
        );
        const tipped = down.map((foot) => foot.tipped);
        return { heel: Math.min(...tipped), toes: Math.max(...tipped) };
    };

    it('lands on the heel, and leaves over the toes', () => {
        const { heel, toes } = getTipped(0);
        expect(heel).toBeLessThan(-0.02);
        expect(toes).toBeGreaterThan(0.05);
    });

    it('rolls over the whole foot backwards too', () => {
        const { heel, toes } = getTipped(Math.PI);
        expect(heel).toBeLessThan(-0.02);
        expect(toes).toBeGreaterThan(0.05);
    });
});

describe('someone who stops at once', () => {
    const frames = track('witch', (time) => ({ speed: time < 2 ? 7 : 0 }));
    // From the frame on in which they stand.
    const after = frames.slice(Math.round((2 + 7 / SPEEDS_UP) / STEP) - 60);
    const ahead = after.map(({ hips }) => hips.x);
    const rest = ahead.at(-1) ?? 0;

    it('goes on with their weight, and comes back', () => {
        const most = Math.max(...ahead);
        expect(most - rest).toBeGreaterThan(0.06);
        expect(most - rest).toBeLessThan(0.2);
        expect(ahead.indexOf(most) * STEP).toBeLessThan(0.25);
        for (const x of ahead.slice(Math.round(0.8 / STEP)))
            expect(Math.abs(x - rest)).toBeLessThan(0.015);
    });

    it('takes a last step, and stands on both feet', () => {
        const isDown = ({ slides }: FootMoment) => slides !== undefined;
        expect(after.slice(0, 30).some(({ feet }) => !feet.every(isDown))).toBe(true);
        for (const { feet } of after.slice(Math.round(0.6 / STEP)))
            expect(feet.every(isDown)).toBe(true);
    });
});
