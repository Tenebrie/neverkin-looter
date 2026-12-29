import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import type { Move } from '../../../sim/vfx.ts';
import type { ActorView, GarmentName, WeaponName } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { dressActor } from './wornModels.ts';

// Bird people for tests: dressed, armed and moving about, with what looks for clothes, feathers and limbs that cross each
// other. `birdClothes.test.ts`, `birdDown.test.ts` and `birdPosture.test.ts` use it, and run at the same time.

export const BIRDS = ['birdDancer', 'birdHexdealer', 'birdWarden'] as const;
export const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
export const STEP = 1 / 60;
export const LASTS = { windup: 0.38, recovery: 0.36 };

export type BirdName = (typeof BIRDS)[number];

export function createBird(name: BirdName, garments: readonly GarmentName[], weapon?: WeaponName) {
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
export type Bird = ReturnType<typeof createBird>;

/** Corners of faces in the world, nine numbers each, and the box around each face, six. */
interface Target {
    corners: readonly number[];
    boxes: readonly number[];
    /** For each face whether a ray hits it only from its front. */
    isOneSided: readonly boolean[];
}

const corner = new THREE.Vector3();
/** All faces of some things as they are right now, to look for hits among them without starting over for each line. */
export function gatherFaces(things: readonly THREE.Object3D[]): Target {
    const [corners, boxes, isOneSided]: [number[], number[], boolean[]] = [[], [], []];
    for (const thing of things) {
        const { geometry, material, visible, matrixWorld } = thing as THREE.Mesh;
        if (!visible) continue;
        const position = geometry.getAttribute('position');
        const order = geometry.getIndex();
        const count = order?.count ?? position.count;
        const isFront = (material as THREE.Material).side === THREE.FrontSide;
        for (let first = 0; first + 2 < count; first += 3) {
            const at = corners.length;
            for (const index of [first, first + 1, first + 2]) {
                corner.fromBufferAttribute(position, order?.getX(index) ?? index);
                corners.push(...corner.applyMatrix4(matrixWorld).toArray());
            }
            for (const axis of [at, at + 1, at + 2]) {
                const [a = 0, b = 0, c = 0] = [corners[axis], corners[axis + 3], corners[axis + 6]];
                boxes.push(Math.min(a, b, c), Math.max(a, b, c));
            }
            isOneSided.push(isFront);
        }
    }
    return { corners, boxes, isOneSided };
}

const ray = new THREE.Ray();
const [a, b, c, towards, found] = [0, 1, 2, 3, 4].map(() => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
];
/** Where a line between two points in the world hits something, from the first one, in metres. */
export function hit(start: THREE.Vector3, end: THREE.Vector3, target: Target): number[] {
    const { corners, boxes, isOneSided } = target;
    const far = towards.subVectors(end, start).length();
    ray.set(start, towards.normalize());
    const [minX, maxX] = [Math.min(start.x, end.x), Math.max(start.x, end.x)];
    const [minY, maxY] = [Math.min(start.y, end.y), Math.max(start.y, end.y)];
    const [minZ, maxZ] = [Math.min(start.z, end.z), Math.max(start.z, end.z)];
    const hits: number[] = [];
    for (let face = 0; face < isOneSided.length; face++) {
        const box = face * 6;
        if (boxes[box]! > maxX || boxes[box + 1]! < minX) continue;
        if (boxes[box + 2]! > maxY || boxes[box + 3]! < minY) continue;
        if (boxes[box + 4]! > maxZ || boxes[box + 5]! < minZ) continue;
        a.fromArray(corners, face * 9);
        b.fromArray(corners, face * 9 + 3);
        c.fromArray(corners, face * 9 + 6);
        if (!ray.intersectTriangle(a, b, c, isOneSided[face]!, found)) continue;
        const away = found.distanceTo(start);
        if (away <= far) hits.push(away);
    }
    return hits;
}
/** How far clothes are outside of spots on something that hangs over them, at most, in metres. */
function measureUnder(
    hips: THREE.Object3D,
    cloths: Target,
    parts: readonly THREE.Object3D[],
    spots: readonly THREE.Vector3[],
): number {
    const middle = hips.getWorldPosition(new THREE.Vector3());
    return Math.max(
        0,
        ...parts.flatMap((part) =>
            spots.flatMap((spot) => {
                const from = part.localToWorld(spot.clone());
                const out = from.clone().sub(middle).setY(0).setLength(0.6).add(from);
                return hit(from, out, cloths);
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
const isHit = (lines: readonly (readonly [THREE.Vector3, THREE.Vector3])[], things: Target) =>
    lines.some(([start, end]) => hit(start, end, things).length > 0);

/** How far clothes come through the tail or the wings right now, and whether those or the legs cross each other. */
function look(bird: Bird) {
    const { tail, wings, legs, hips } = bird;
    const [cloths, arms] = [gatherFaces(bird.cloths), gatherFaces(bird.arms)];
    const under = Math.max(
        ...tail.map((part, index) => measureUnder(hips, cloths, [part], ON_TAIL[index] ?? [])),
        ...wings.map((wing, index) =>
            measureUnder(hips, cloths, [wing], (ON_WINGS[index] ?? []).flat()),
        ),
    );
    const tails = tail.flatMap(({ children }) =>
        children.filter((one) => one instanceof THREE.Mesh),
    );
    const plumes = wings.flatMap(({ children }) => children);
    const behind = gatherFaces(tails);
    const allBehind = gatherFaces([...tails, ...plumes]);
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
        wings: isHit(ofWings, behind),
        legs: isHit(ofLegs, allBehind),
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
export const MOVING: Record<string, (time: number) => Moment> = {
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
export function live(bird: Bird, way: string, seconds: number) {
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
