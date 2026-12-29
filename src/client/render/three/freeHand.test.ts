import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { Move } from '../../../sim/vfx.ts';
import type { ActorView, GarmentName, WeaponName } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { createFreeHand, leavesHandFree } from './freeHand.ts';
import { GARMENT_NAMES, getGarment } from './garments/allGarments.ts';
import type { Clip } from './moves/allMoves.ts';
import { getClip } from './moves/allMoves.ts';
import { dressActor } from './wornModels.ts';

// Whether an empty left hand rests behind the back, on every kind of body, and comes out when it is needed.

const STEP = 1 / 120;
const LASTS = { windup: 0.3, recovery: 0.4 };
const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const BODIES = ['humanWarden', 'dancerMan', 'dryad', 'birdWarden', 'birdDancer'] as const;
type BodyName = (typeof BODIES)[number] | 'witch';

interface Moment {
    speed?: number;
    /** How fast they turn, in radians a second. */
    turning?: number;
    pose?: ActorView['pose'];
    /** How far down whom they strike is, see `Mover.aim`. */
    slope?: number;
}

function createBody(
    name: BodyName,
    held: readonly WeaponName[],
    garments: readonly GarmentName[] = [],
) {
    const source = { name, color: 0xffffff, height: 2 };
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    const weapons = held.map((weapon, index) => ({
        ...{ name: weapon, color: 0x808080 },
        slot: index === 0 ? 'mainHand' : 'offHand',
    }));
    const clothes = garments.map((garment) => ({ name: garment, color: 0x808080, slot: 'torso' }));
    dressActor(model, [...clothes, ...weapons], createMaterial);
    const { offHand } = model.anchors ?? {};
    // A group of that name may be around the mesh.
    const chest = model.body
        .getObjectsByProperty('name', 'chest')
        .find((one): one is THREE.Mesh => one instanceof THREE.Mesh);
    if (!offHand || !chest) throw new Error('No hands');
    /** The lower arm is the part that ends in the hand, along its y axis. */
    const isLowerArm = (part: THREE.Object3D) => {
        const far = part.position.distanceTo(offHand.position);
        const end = new THREE.Vector3(0, far, 0)
            .applyQuaternion(part.quaternion)
            .add(part.position);
        return far > 0.05 && end.distanceTo(offHand.position) < 0.001;
    };
    const findElbow = () => {
        const { parent, position } = offHand;
        const lower = parent?.children.find(isLowerArm);
        if (!parent || !lower) throw new Error('No arm');
        // Its middle is halfway between the elbow and the hand.
        return parent.localToWorld(lower.position.clone().multiplyScalar(2).sub(position));
    };
    let clock = 0;
    return {
        chest,
        live(seconds: number, act: (time: number) => Moment = () => ({}), look?: () => void) {
            for (let time = 0; time < seconds; time += STEP) {
                const { speed = 0, turning = 0, pose, slope = 0 } = act(time);
                model.body.rotation.y += turning * STEP;
                model.body.position.x += speed * STEP;
                model.aim?.(slope);
                model.sway?.((clock += STEP), STEP, 0, pose, 1, { worn: 0, isChanged: false });
                model.body.updateMatrixWorld(true);
                look?.();
            }
        },
        /** Where the left elbow is, as seen from the chest. */
        findElbow: () => chest.worldToLocal(findElbow()),
        /** Where the left hand is, as seen from the chest. */
        find: () => chest.worldToLocal(offHand.getWorldPosition(new THREE.Vector3())),
    };
}
type Body = ReturnType<typeof createBody>;
const isBehind = ({ find }: Body) => {
    const { x, y, z } = find();
    return x < -0.08 && y > 0.08 && y < 0.36 && z > -0.2 && z < 0.05;
};
const doing =
    (name: Move, slope = 0) =>
    (time: number): Moment => {
        const since = (time % 0.7) - LASTS.windup;
        const progress = since / (since < 0 ? LASTS.windup : LASTS.recovery);
        return { pose: { name, progress, lasts: LASTS }, slope };
    };

describe.each(BODIES)('the free hand of a %s', (name) => {
    it.each(['rapier', 'sword', 'handgun'] as const)(
        'rests behind the back with a %s',
        (weapon) => {
            const body = createBody(name, [weapon]);
            body.live(0.5);
            expect(isBehind(body)).toBe(true);
            body.live(1, () => ({ speed: 1.5 }));
            expect(isBehind(body), 'walking').toBe(true);
            body.live(
                1,
                () => ({ speed: 7 }),
                () => expect(isBehind(body), 'running').toBe(true),
            );
            body.live(1.5);
            expect(isBehind(body), 'afterwards').toBe(true);
        },
    );

    it('stays there while its owner speeds up, slows down and turns, and its elbow gives', () => {
        const body = createBody(name, ['rapier']);
        body.live(0.5);
        const still = body.findElbow();
        let far = 0;
        const follow = () => {
            expect(isBehind(body)).toBe(true);
            far = Math.max(far, body.findElbow().distanceTo(still));
        };
        body.live(0.3, undefined, follow);
        expect(far, 'standing').toBeLessThan(0.01);
        // Back and forth over half of their speed, as in strikes.
        body.live(1.2, (time) => ({ speed: time % 0.6 < 0.3 ? 7 : 3 }), follow);
        body.live(0.8, () => ({ turning: 6 }), follow);
        expect(far, 'moving').toBeGreaterThan(0.025);
        expect(far, 'moving').toBeLessThan(0.3);
        body.live(1.5);
        expect(body.findElbow().distanceTo(still), 'afterwards').toBeLessThan(0.02);
    });

    it('hangs at the side with a needle, and with nothing', () => {
        for (const held of [['silverNeedle'], []] as const) {
            const body = createBody(name, held);
            body.live(0.5);
            expect(isBehind(body)).toBe(false);
        }
    });

    it('has a weapon of its own to hold with two of them', () => {
        const body = createBody(name, ['rapier', 'handgun']);
        body.live(0.5);
        expect(isBehind(body)).toBe(false);
    });

    it('stays there in a thrust, also one that aims low, and comes out for a slash', () => {
        for (const slope of [0, 0.9]) {
            const body = createBody(name, ['rapier']);
            body.live(0.5);
            body.live(0.69, doing('thrust', slope), () => expect(isBehind(body)).toBe(true));
        }
        const body = createBody(name, ['rapier']);
        body.live(0.5);
        body.live(LASTS.windup, doing('slash'));
        expect(isBehind(body)).toBe(false);
        body.live(1.5);
        expect(isBehind(body)).toBe(true);
    });

    it('goes around the body, without a jump', () => {
        const body = createBody(name, ['rapier']);
        body.live(0.5);
        let last = body.find();
        const follow = () => {
            const now = body.find();
            expect(now.distanceTo(last) / STEP, 'metres a second').toBeLessThan(9);
            // In the middle of the body, whoever has the slimmest.
            const isInside = now.y > 0.05 && now.y < 0.45;
            if (isInside) expect(Math.hypot(now.x / 0.08, now.z / 0.09)).toBeGreaterThan(1);
            last = now;
        };
        body.live(1.4, doing('slash'), follow);
        body.live(1, undefined, follow);
        body.live(0.8, () => ({ speed: 7 }), follow);
        body.live(1, undefined, follow);
    });
});

it('leaves the hand of a Hexdealer under her cards', () => {
    const body = createBody('witch', ['rapier']);
    body.live(0.5);
    expect(body.find().x).toBeGreaterThan(0.15);
});

const TOPS = GARMENT_NAMES.filter((name) =>
    ['torso', 'waist'].includes(getGarment(name, 0x808080).slot),
);
const ray = new THREE.Raycaster();
it.each(
    TOPS.flatMap((top) =>
        (['humanWarden', 'birdWarden'] as const).map((name) => [top, name] as const),
    ),
)('lies over a %s rather than in it, on a %s', (top, name) => {
    const body = createBody(name, ['rapier'], [top]);
    body.chest.geometry.computeBoundingSphere();
    // From inside of clothes, one would see their back faces on the way out.
    (body.chest.material as THREE.Material).side = THREE.DoubleSide;
    ray.far = 0.4;
    const expectOver = (when: string) => {
        const wrist = body.chest.localToWorld(body.find());
        const back = new THREE.Vector3(-1, 0, 0).transformDirection(body.chest.matrixWorld);
        ray.set(wrist, back);
        expect(ray.intersectObject(body.chest, false), when).toEqual([]);
    };
    body.live(0.5);
    expectOver('standing');
    body.live(0.6, () => ({ speed: 7 }));
    for (let part = 0; part < 6; part++) {
        body.live(0.05, () => ({ speed: 7 }));
        expectOver('running');
    }
});

describe('a move', () => {
    const isLeft = (move: Move, grip: 'blade' | 'handgun') =>
        leavesHandFree(getClip(move, grip) as Clip);
    it('leaves the hand alone unless it uses it, or is large', () => {
        expect([isLeft('thrust', 'blade'), isLeft('jab', 'blade')]).toEqual([true, true]);
        expect([isLeft('quickShot', 'handgun'), isLeft('burst', 'handgun')]).toEqual([true, true]);
        // Large ones, one that holds the gun with both hands, and casts with both.
        for (const move of ['slash', 'lunge', 'whirl', 'plunge'] as const)
            expect(isLeft(move, 'blade'), move).toBe(false);
        expect(isLeft('powerShot', 'handgun')).toBe(false);
        for (const move of ['raise', 'castOnSelf', 'channel'] as const)
            expect(isLeft(move, 'blade'), move).toBe(false);
    });
});

it('takes the same way from either side of straight behind', () => {
    const [free, slash] = [createFreeHand(), getClip('slash', 'blade')];
    free.update(STEP, true, undefined);
    for (let time = 0; time < 0.1; time += STEP) free.update(STEP, true, slash);
    const spot = new THREE.Vector3(-0.2, 0.2, -0.08);
    const [left, right] = [-0.002, 0.002].map((z) => {
        const hand = new THREE.Vector3(-0.2, 0.8, z);
        free.place(hand, spot, new THREE.Vector3(0, 0.5, -0.2), 1);
        return hand;
    }) as [THREE.Vector3, THREE.Vector3];
    expect(left.distanceTo(right)).toBeLessThan(0.01);
});

it('does not go back between two moves that follow each other', () => {
    const [free, slash] = [createFreeHand(), getClip('slash', 'blade')];
    free.update(STEP, true, undefined);
    expect(free.amount).toBe(1);
    for (let time = 0; time < 0.5; time += STEP) free.update(STEP, true, slash);
    const out = free.amount;
    for (let time = 0; time < 0.25; time += STEP) free.update(STEP, true, undefined);
    expect(free.amount).toBeLessThanOrEqual(out + 0.01);
});
