import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { Move } from '../../../sim/vfx.ts';
import type { ActorView, GarmentName, WeaponName } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { GARMENT_NAMES, getGarment } from './garments/allGarments.ts';
import { dressActor } from './wornModels.ts';

// Whether the tail and the wings of the bird people stay over their clothes, whatever they wear and do.

const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const STEP = 1 / 60;
const LASTS = { windup: 0.38, recovery: 0.36 };

type BirdName = 'birdDancer' | 'birdHexdealer' | 'birdWarden';

function createBird(name: BirdName, garments: readonly GarmentName[], weapon?: WeaponName) {
    const source = { name, color: 0xffffff, height: 2 };
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    const held = weapon ? [{ name: weapon, color: 0x808080, slot: 'mainHand' }] : [];
    const clothes = garments.map((garment) => ({ name: garment, color: 0x808080, slot: 'torso' }));
    if (garments.length > 0 || weapon) dressActor(model, [...clothes, ...held], createMaterial);
    const [tail, wings, cloths, legs, arms]: THREE.Object3D[][] = [[], [], [], [], []];
    model.body.traverse((one) => {
        if (one.name === 'tail') tail?.push(one);
        if (one.name === 'wing') wings?.push(one);
        if (one.name === 'cloth') cloths?.push(one);
        if (one.name === 'arm') arms?.push(one);
        if (one.name === 'thigh' || one.name === 'shin') legs?.push(one);
    });
    const head = model.headParts?.all;
    if (!head) throw new Error('No head');
    let clock = 0;
    return {
        head,
        ...{ body: model.body, tail: tail ?? [], wings: wings ?? [], cloths: cloths ?? [] },
        arms: arms ?? [],
        ...{ legs: legs ?? [], hips: legs?.[0]?.parent ?? model.body },
        step(pose?: ActorView['pose']) {
            model.sway?.((clock += STEP), STEP, 0, pose, 1, { worn: 1, isChanged: false });
            model.body.updateMatrixWorld(true);
        },
    };
}
type Bird = ReturnType<typeof createBird>;

const ray = new THREE.Raycaster();
const [from, towards] = [new THREE.Vector3(), new THREE.Vector3()];
/** Where a line between two points in the world hits something, from the first one, in metres. */
function hit(
    start: THREE.Vector3,
    end: THREE.Vector3,
    things: readonly THREE.Object3D[],
): number[] {
    towards.subVectors(end, start);
    ray.far = towards.length();
    ray.set(start, towards.normalize());
    return things.flatMap((thing) => {
        const { geometry, visible } = thing as THREE.Mesh;
        if (!visible) return [];
        geometry.computeBoundingSphere();
        return ray.intersectObject(thing, false).map(({ distance }) => distance);
    });
}
/** How far clothes are outside of spots on something that hangs over them, at most, in metres. */
function measureUnder(
    { cloths, hips }: Bird,
    parts: readonly THREE.Object3D[],
    spots: readonly THREE.Vector3[],
): number {
    const middle = hips.getWorldPosition(new THREE.Vector3());
    return Math.max(
        0,
        ...parts.flatMap((part) =>
            spots.flatMap((spot) => {
                part.localToWorld(from.copy(spot));
                const out = from.clone().sub(middle).setY(0).setLength(0.6).add(from);
                return hit(from.clone(), out, cloths);
            }),
        ),
    );
}
/** Down the middle of each part of the tail and along its edges, where feathers of the outer ones reach to. */
const ON_TAIL = [0, 1, 2, 3].map((part) =>
    [0.06, 0.13, 0.2].flatMap((down) =>
        [-1, 0, 1].map((side) => {
            const wide = part < 3 ? 0.055 + 0.03 * (part + down / 0.23) : 0.03;
            return new THREE.Vector3(0.012 * Math.abs(side), -down, side * wide);
        }),
    ),
);
/** On the longest, a middle and the innermost of the long feathers of a wing, which is made for the right side. */
const ON_WINGS = [-1, 1].map((side) =>
    [0, 0.5, 1].map((feather) => {
        const long = 0.98 - 0.66 * feather;
        return [0.3, 0.6, 0.9].map((part) => {
            const [x, y] = [
                -0.02 - 0.05 * feather - (0.1 + 0.01 * feather + long * 0.14) * part,
                -long * part,
            ];
            return new THREE.Vector3(
                x,
                y,
                side * (0.045 - 0.1 * feather + (0.055 - 0.05 * feather + long * 0.05) * part),
            );
        });
    }),
);

const toWorld = (part: THREE.Object3D, spots: readonly THREE.Vector3[]) =>
    spots.slice(1).map((spot, index) => {
        const before = spots[index] ?? spot;
        return [part.localToWorld(before.clone()), part.localToWorld(spot.clone())] as const;
    });
const isHit = (
    lines: readonly (readonly [THREE.Vector3, THREE.Vector3])[],
    things: readonly THREE.Object3D[],
) => lines.some(([start, end]) => hit(start, end, things).length > 0);

/** How far clothes come through the tail or the wings right now, and whether those or the legs cross each other. */
function look(bird: Bird) {
    const { tail, wings, legs, cloths, arms } = bird;
    const under = Math.max(
        ...tail.map((part, index) => measureUnder(bird, [part], ON_TAIL[index] ?? [])),
        ...wings.map((wing, index) => measureUnder(bird, [wing], (ON_WINGS[index] ?? []).flat())),
    );
    const tails = tail.flatMap(({ children }) =>
        children.filter((one) => one instanceof THREE.Mesh),
    );
    const plumes = wings.flatMap(({ children }) => children);
    const ofTail = tail.flatMap((part, index) => toWorld(part, ON_TAIL[index] ?? []));
    const ofWings = wings.flatMap((wing, index) =>
        (ON_WINGS[index] ?? []).flatMap((feather) => toWorld(wing, feather)),
    );
    // From the hip to the heel, and from there down to the ankle.
    const ofLegs = legs.flatMap((leg) =>
        toWorld(leg, [new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, -0.42, 0)]),
    );
    return {
        under,
        cut: isHit(ofTail, cloths) || isHit(ofWings, cloths),
        wings: isHit(ofWings, tails),
        legs: isHit(ofLegs, [...tails, ...plumes]),
        poke: isHit(ofLegs, cloths),
        sleeves: isHit(ofWings, arms),
        behind: isHit(ofTail, arms),
    };
}

const HALF_CIRCLE = Math.PI;
/** What someone does at a moment. `way` is where they go, which is where they face if it is missing. */
interface Moment {
    facing?: number;
    speed?: number;
    way?: number;
    move?: Move;
}
const MOVING: Record<string, (time: number) => Moment> = {
    standing: () => ({}),
    'running and stopping': (time) => ({ speed: time % 1.4 < 0.9 ? 7 : 0 }),
    'turning around': (time) => ({ facing: time > 0.3 ? 2.4 : 0 }),
    'turning around again and again': (time) => ({
        facing: Math.floor(time / 0.3) % 2 ? HALF_CIRCLE : 0,
    }),
    'turning around before she has turned': (time) => ({
        facing: Math.floor(time / 0.1) % 2 ? 2.6 : 0,
    }),
    'spinning around': (time) => ({ facing: time * 11 }),
    'spinning the other way': (time) => ({ facing: -time * 7 }),
    'turning around in a run': (time) => ({
        speed: 7,
        facing: Math.floor(time / 0.35) % 2 ? HALF_CIRCLE : 0,
    }),
    'running aside': (time) => ({ speed: 7, facing: Math.floor(time / 0.8) * 1.6, way: 1.5 }),
    'running in circles': (time) => ({ speed: 7, facing: time * 6 }),
    'striking while she turns': (time) => ({
        facing: Math.floor(time / 0.4) * 1.9,
        move: Math.floor(time / 0.74) % 2 ? 'overhead' : 'slash',
    }),
    'striking all around': (time) => ({
        move: Math.floor(time / 0.74) % 2 ? 'lunge' : 'pirouette',
    }),
};

/** Moves in one of these ways, in frames as short as some screens have them. */
function live(bird: Bird, way: string, seconds: number) {
    const act = MOVING[way];
    if (!act) throw new Error(`Nobody moves by ${way}`);
    const looks: ReturnType<typeof look>[] = [];
    for (let time = -0.5; time < seconds; time += STEP) {
        const { facing = 0, speed = 0, way: going = facing, move } = act(Math.max(0, time));
        bird.body.rotation.y = -facing;
        bird.body.position.x += time > 0 ? speed * STEP * Math.cos(going) : 0;
        bird.body.position.z += time > 0 ? speed * STEP * Math.sin(going) : 0;
        const since = (time % 0.74) - LASTS.windup;
        const progress = since / (since < 0 ? LASTS.windup : LASTS.recovery);
        bird.step(move && time > 0 ? { name: move, progress, lasts: LASTS } : undefined);
        if (time > 0) looks.push(look(bird));
    }
    /** How much of the time something is wrong. */
    const share = (isWrong: (one: (typeof looks)[number]) => boolean) =>
        looks.filter(isWrong).length / looks.length;
    return {
        under: Math.max(...looks.map((one) => one.under)),
        cut: share((one) => one.cut),
        wings: share((one) => one.wings),
        legs: share((one) => one.legs),
        poke: share((one) => one.poke),
        sleeves: share((one) => one.sleeves),
        behind: share((one) => one.behind),
    };
}

/** Whatever hangs from the hips of a person, by itself, and some of it over each other. */
const OUTFITS: readonly (readonly GarmentName[])[] = [
    [],
    ...GARMENT_NAMES.filter((name) => {
        const { cloth, slot } = getGarment(name, 0x808080);
        return cloth && slot !== 'back';
    }).map((name) => [name]),
    ['longCoat', 'patchworkSkirt'],
    ['uniformCoat', 'starSkirt', 'pouchBelt'],
    ['gown', 'hitchedSkirt', 'ropeBelt'],
];

const BIRDS = ['birdDancer', 'birdHexdealer', 'birdWarden'] as const;

function expectNothingCrossed({ under, cut, wings, legs, poke }: ReturnType<typeof live>): void {
    expect(under, 'clothes over tail or wings').toBeLessThan(0.03);
    expect(cut, 'clothes through tail or wings').toBeLessThan(0.025);
    expect(wings, 'wings through the tail').toBeLessThan(0.02);
    expect(legs, 'legs through tail or wings').toBeLessThan(0.02);
    // Silk is short and light, and in a run a sudden turn takes it across a leg for a frame or two.
    expect(poke, 'legs through clothes').toBeLessThan(0.1);
}

describe.each(BIRDS)('%s', (name) => {
    it.each(Object.keys(MOVING))('keeps clothes, tail, wings and legs apart while %s', (way) => {
        expectNothingCrossed(live(createBird(name, []), way, 2.2));
    });
});

it.each(OUTFITS.map((garments) => ({ garments, worn: garments.join(', ') || 'their own' })))(
    'does so in $worn',
    ({ garments }) => {
        for (const way of ['turning around before she has turned', 'turning around in a run'])
            expectNothingCrossed(live(createBird('birdWarden', garments), way, 1.1));
    },
);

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

/** Middles of all faces of the feathers and the body under clothes, by the part that they are on. */
function findDown(bird: Bird) {
    const found: { part: THREE.Object3D; at: THREE.Vector3 }[] = [];
    for (const part of bird.legs.filter(({ name }) => name === 'thigh')) {
        const [mesh] = part.children.filter((one) => one instanceof THREE.Mesh);
        const position = (mesh as THREE.Mesh).geometry.getAttribute('position');
        for (let index = 0; index + 2 < position.count; index += 3) {
            const at = new THREE.Vector3();
            for (const one of [index, index + 1, index + 2])
                at.add(new THREE.Vector3().fromBufferAttribute(position, one));
            found.push({ part, at: at.divideScalar(3) });
        }
    }
    return found;
}
/** How much of what is on her thighs is outside of the clothes that hang around them, seen from the middle of each. */
function measureTufts(bird: Bird, down: ReturnType<typeof findDown>): number {
    const through = down.filter(({ part, at }) => {
        const start = part.localToWorld(new THREE.Vector3(0, at.y, 0));
        const inside = part.localToWorld(at.clone());
        return hit(start, inside, bird.cloths).length > 0;
    });
    return through.length / down.length;
}

const ALL_CLOTHES = GARMENT_NAMES.filter((name) => {
    const { slot, place } = getGarment(name, 0x808080);
    return !place && ['legs', 'feet', 'torso', 'waist', 'hands'].includes(slot);
});

describe.each(BIRDS)('the feathers of a %s', (name) => {
    it.each([[], ...ALL_CLOTHES.map((one) => [one])])('stay under %s', (...garments) => {
        const bird = createBird(name, garments);
        const down = findDown(bird);
        let [sum, count] = [0, 0];
        for (const way of [
            'running and stopping',
            'turning around in a run',
            'striking all around',
        ])
            for (let time = 0; time < 0.75; time += STEP) {
                const { facing = 0, speed = 0, move } = MOVING[way]?.(time) ?? {};
                bird.body.rotation.y = -facing;
                bird.body.position.x += speed * STEP * Math.cos(facing);
                bird.body.position.z += speed * STEP * Math.sin(facing);
                const progress = (time - LASTS.windup) / LASTS.windup;
                bird.step(move && { name: move, progress, lasts: LASTS });
                if (++count % 5 === 0) sum += measureTufts(bird, down);
            }
        // Silk crosses her legs in quick turns, and what is on them with it.
        expect((sum / count) * 5).toBeLessThan(name === 'birdDancer' ? 0.01 : 0.002);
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
