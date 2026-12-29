import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { Move } from '../../../sim/vfx.ts';
import type { ActorView } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { GARMENT_NAMES, getGarment } from './garments/allGarments.ts';
import { BIRDS, createBird, createMaterial, LASTS, live, STEP } from './testBirds.ts';
import { dressActor } from './wornModels.ts';

// How the bird people hold themselves: their arms and what is in them, and how they lean and stand.

/** Whatever makes arms thicker. */
const SLEEVES = GARMENT_NAMES.filter((name) => {
    const { slot, add } = getGarment(name, 0x808080);
    return ['torso', 'hands'].includes(slot) && (add?.upperArm ?? add?.lowerArm);
});

it.each(SLEEVES)('lifts her wings out of the way of elbows in a %s', (garment) => {
    const { sleeves } = live(createBird('birdWarden', [garment]), 'striking while she turns', 1.5);
    expect(sleeves).toBeLessThan(0.08);
});

describe('a hand behind her back', () => {
    it.each(BIRDS.filter((name) => name !== 'birdHexdealer'))(
        'is under the wings of a %s',
        (name) => {
            for (const way of ['standing', 'running and stopping', 'striking while she turns'])
                expect(live(createBird(name, [], 'rapier'), way, 2).sleeves, way).toBeLessThan(
                    0.05,
                );
        },
    );
    it.each(SLEEVES)('is so in a %s, and over the tail', (garment) => {
        const { sleeves, behind } = live(
            createBird('birdWarden', [garment], 'rapier'),
            'standing',
            0.6,
        );
        expect(sleeves, 'wings').toBeLessThan(0.02);
        expect(behind, 'tail').toBeLessThan(0.02);
    });
});

const NO_HAND = new THREE.Matrix4();
/** Which way the weapon in the right hand points in each moment of a move, seen from outside. */
function trackWeapon(name: 'birdWarden' | 'witch', move: Move): THREE.Vector3[] {
    const source = { name, color: 0xffffff, height: 2 };
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    const sword = { name: 'sword' as const, color: 0x808080, slot: 'mainHand' };
    dressActor(model, [sword], createMaterial);
    let clock = 0;
    const step = (pose?: ActorView['pose']) => {
        model.sway?.((clock += STEP), STEP, 0, pose, 1, { worn: 1, isChanged: false });
        model.body.updateMatrixWorld(true);
        return new THREE.Vector3(1, 0, 0).transformDirection(
            model.anchors?.mainHand?.matrixWorld ?? NO_HAND,
        );
    };
    for (let frame = 0; frame < 60; frame++) step();
    return Array.from({ length: 20 }, (_, index) =>
        step({ name: move, progress: index / 10 - 1, lasts: LASTS }),
    );
}

it.each(['slash', 'overhead', 'thrust', 'powerShot'] as const)(
    'points a weapon where a human would in %s, though the chest leans',
    (move) => {
        const human = trackWeapon('witch', move);
        for (const [index, way] of trackWeapon('birdWarden', move).entries())
            expect(way.angleTo(human[index] ?? new THREE.Vector3())).toBeLessThan(0.03);
    },
);

it.each([0, 7])('leans ahead with the head level and before the feet, at %i m/s', (speed) => {
    const bird = createBird('birdWarden', []);
    for (let frame = 0; frame < 90; frame++) {
        bird.body.position.x += speed * STEP;
        bird.step();
    }
    const ahead = bird.head.getWorldPosition(new THREE.Vector3()).x - bird.body.position.x;
    expect(ahead).toBeGreaterThan(0.12);
    expect(ahead).toBeLessThan(0.6);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(bird.head.matrixWorld);
    expect(up.y).toBeGreaterThan(0.97);
});

/** What she does at a moment, from standing still on. */
interface Doing {
    speed?: number;
    move?: Move;
    facing?: number;
}
/** Lets a bird live by a script, and measures in every frame how she stands. */
function watch(name: (typeof BIRDS)[number], seconds: number, act: (time: number) => Doing) {
    const bird = createBird(name, [], 'sword');
    const thighs = bird.legs.filter((one) => one.name === 'thigh');
    const ankles = thighs.map((thigh) => {
        const ankle = thigh.getObjectByName('foot');
        if (!ankle) throw new Error('No foot');
        return ankle;
    });
    const toes = ankles.map((ankle) => {
        const all: THREE.Object3D[] = [];
        ankle.traverse((one) => void (one.name === 'toeEnd' && all.push(one)));
        // The first one points ahead.
        if (!all[0]) throw new Error('No toes');
        return all[0];
    });
    const read = (one: THREE.Object3D | undefined) =>
        one?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3();
    const chest = bird.body.getObjectByName('chest');
    const frames: ReturnType<typeof measure>[] = [];
    const measure = () => {
        const [left, right] = [read(thighs[0]), read(thighs[1])];
        const [leftAnkle, rightAnkle] = [read(ankles[0]), read(ankles[1])];
        const aside = new THREE.Vector3(0, 0, 1).transformDirection(chest!.matrixWorld);
        return {
            /** How much higher her left hip is than the right one, and how far her right shoulder is up, in radians. */
            hips: Math.asin((left.y - right.y) / left.distanceTo(right)),
            shoulders: Math.asin(aside.y),
            height: (left.y + right.y) / 2,
            /** How far the middle of her hips is from either ankle, to the side. */
            overLeft: Math.abs((left.z + right.z) / 2 - leftAnkle.z),
            overRight: Math.abs((left.z + right.z) / 2 - rightAnkle.z),
            heels: [leftAnkle.y, rightAnkle.y] as const,
            toes: [read(toes[0]), read(toes[1])] as const,
        };
    };
    for (let time = 0; time < seconds; time += STEP) {
        const { speed = 0, move, facing = 0 } = act(time);
        bird.body.rotation.y = -facing;
        bird.body.position.x += speed * STEP;
        const since = (time % (LASTS.windup + LASTS.recovery)) - LASTS.windup;
        const progress = since / (since < 0 ? LASTS.windup : LASTS.recovery);
        bird.step(move && { name: move, progress, lasts: LASTS });
        frames.push(measure());
    }
    return frames;
}
type Frame = ReturnType<typeof watch>[number];
const getChanges = (frames: readonly Frame[], read: (one: Frame) => number) =>
    frames.slice(1).map((one, index) => Math.abs(read(one) - read(frames[index] ?? one)));

describe.each(BIRDS)('a %s at ease', (name) => {
    it('has her weight on the left leg, and the other one on its toes', () => {
        const frames = watch(name, 12, () => ({}));
        for (const { hips, shoulders, overLeft, overRight, heels, toes } of frames.slice(60)) {
            expect(hips).toBeGreaterThan(0.1);
            // The shoulder over it is the lower one.
            expect(shoulders).toBeGreaterThan(0.05);
            expect(overLeft).toBeLessThan(overRight / 2);
            expect(heels[1] - heels[0]).toBeGreaterThan(0.06);
            expect(Math.abs(toes[1].y - toes[0].y)).toBeLessThan(0.01);
        }
        // Whatever her weight does above them, her feet stay where they are.
        for (const side of [0, 1] as const) {
            const { x, z } = frames[60]?.toes[side] ?? new THREE.Vector3();
            for (const { toes } of frames.slice(60))
                expect(Math.hypot(toes[side].x - x, toes[side].z - z)).toBeLessThan(0.006);
        }
    });

    it.each<[string, (time: number) => Doing]>([
        ['runs', () => ({ speed: 7 })],
        ['walks', () => ({ speed: 2 })],
        ['strikes', () => ({ move: 'slash' })],
    ])('does nothing of that while she %s', (_name, act) => {
        const frames = watch(name, 2, (time) => (time < 0.5 ? {} : act(time - 0.5)));
        for (const { hips } of frames.slice(60)) expect(Math.abs(hips)).toBeLessThan(0.02);
    });

    it('comes to it by herself after a run and after a strike', () => {
        for (const act of [{ speed: 7 }, { move: 'slash' as const }]) {
            const frames = watch(name, 4, (time) => (time < 0.74 ? act : {}));
            expect(frames.at(-1)?.hips).toBeGreaterThan(0.1);
            expect((frames.at(-1)?.heels[1] ?? 0) - (frames.at(-1)?.heels[0] ?? 0)).toBeGreaterThan(
                0.06,
            );
        }
    });

    it.each<[string, (time: number) => Doing]>([
        ['runs now and then', (time) => ({ speed: time % 3 > 2 ? 7 : 0 })],
        ['strikes now and then', (time) => (time % 2.96 > 2.22 ? { move: 'slash' } : {})],
        ['turns now and then', (time) => ({ facing: Math.floor(time / 1.5) * 1.3 })],
    ])('never jerks when she %s', (_name, act) => {
        const frames = watch(name, 6, act);
        expect(Math.max(...getChanges(frames, ({ hips }) => hips))).toBeLessThan(0.03);
        expect(Math.max(...getChanges(frames, ({ shoulders }) => shoulders))).toBeLessThan(0.06);
        expect(Math.max(...getChanges(frames, ({ height }) => height))).toBeLessThan(0.02);
    });
});

it('sits in a saddle as before', () => {
    const source = { name: 'birdWarden' as const, color: 0xffffff, height: 2 };
    const model = createActorModel(source, 0.5, vec3(0));
    const step = (time: number) =>
        model.sway?.(time, STEP, 0, undefined, 1, { worn: 1, isChanged: false });
    for (let time = 0; time < 1; time += STEP) step(time);
    model.sit?.({ at: new THREE.Vector3(0, 2, 0), turn: 0, pitch: 0 });
    step(1);
    model.body.updateMatrixWorld(true);
    const [left, right] = ['left', 'right'].map((_, index) => {
        const thighs: THREE.Object3D[] = [];
        model.body.traverse((one) => void (one.name === 'thigh' && thighs.push(one)));
        return thighs[index]?.getWorldPosition(new THREE.Vector3()).y ?? NaN;
    });
    expect(left).toBeCloseTo(right ?? NaN, 5);
});
