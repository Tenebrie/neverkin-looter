import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { Move } from '../../../sim/vfx.ts';
import type { Pose } from '../renderer.ts';
import { getClip, MOVE_NAMES } from './moves/allMoves.ts';
import type { Grip } from './moves/moveTypes.ts';
import { GRIPS } from './moves/moveTypes.ts';
import { JOINTS } from './personShapes.ts';
import type { Held, HeldWeapons } from './weaponHands.ts';
import { createWeaponHands } from './weaponHands.ts';

const STEP = 1 / 120;
const [RIGHT, LEFT] = [new THREE.Vector3(0.05, -0.04, 0.29), new THREE.Vector3(0.05, -0.04, -0.29)];
const createHands = (held: HeldWeapons) => {
    const hands = createWeaponHands(new THREE.Group());
    hands.hold(held);
    hands.update(undefined, STEP, RIGHT, LEFT);
    return hands;
};
const hold = (grip: Grip): Held => ({ grip, second: [-0.3, 0, 0], behind: 0.3 });

const KNOWN = (Object.keys(GRIPS) as Grip[]).flatMap((grip) =>
    MOVE_NAMES.filter((move) => getClip(move, grip)).map((move): [Move, Grip] => [move, grip]),
);

describe.each(KNOWN)('%s with a %s', (name, grip) => {
    /** Every place where a hand is on the way, in proportions of a person. */
    const list = () => {
        const { update, right, left } = createHands(grip === 'fist' ? {} : { main: hold(grip) });
        const places: { at: number; right: THREE.Vector3; left: THREE.Vector3 }[] = [];
        for (let at = -1; at < 1; at += at < 0 ? STEP / 0.12 : STEP / 0.32) {
            update({ name, progress: at }, STEP, RIGHT, LEFT);
            places.push({ at, right: right.clone(), left: left.clone() });
        }
        return places;
    };

    it('stays within reach of both arms', () => {
        const shoulder = new THREE.Vector3();
        for (const { at, ...hands } of list())
            for (const side of ['right', 'left'] as const) {
                shoulder.set(0, JOINTS.shoulder, side === 'right' ? 0.2 : -0.2);
                const away = hands[side].distanceTo(shoulder);
                // An arm ends where it can reach, and the shoulder gives a little.
                expect(away, `${side} at ${at}`).toBeLessThan(JOINTS.arm * 2 * 1.2);
            }
    });

    it('keeps both hands out of the chest and the head', () => {
        for (const { at, ...hands } of list())
            for (const side of ['right', 'left'] as const) {
                const { x, y, z } = hands[side];
                const isInChest = y > 0 && y < 0.55 && Math.hypot(x / 0.09, z / 0.13) < 1;
                const isInHead = Math.hypot(x, y - 0.8, z) < 0.12;
                expect(isInChest || isInHead, `${side} at ${at}: ${x} ${y} ${z}`).toBe(false);
            }
    });
});

describe('two hands', () => {
    const use = (held: HeldWeapons, name: Pose, isLeft: boolean) => {
        const { update, left, right } = createHands(held);
        for (let at = -1; at <= 0; at += 0.05)
            update({ name, progress: Math.min(0, at), isLeft }, 0.006, RIGHT, LEFT);
        return { left: left.x, right: right.x };
    };
    const [sword, handgun] = [hold('blade'), hold('handgun')];

    it('take turns with two weapons alike, and with bare fists', () => {
        for (const held of [{ main: sword, off: sword }, {}]) {
            const [first, second] = [use(held, 'thrust', false), use(held, 'thrust', true)];
            expect(first.right).toBeGreaterThan(first.left + 0.2);
            expect(second.left).toBeGreaterThan(second.right + 0.2);
            expect(second.left).toBeCloseTo(first.right);
        }
    });

    it('leave it to the one that can, whoever has the turn', () => {
        const held = { main: sword, off: handgun };
        for (const isLeft of [false, true]) {
            const [slash, shot] = [use(held, 'thrust', isLeft), use(held, 'quickShot', isLeft)];
            expect(slash.right).toBeGreaterThan(slash.left);
            expect(shot.left).toBeGreaterThan(shot.right);
        }
    });

    it('both hold a long weapon, and the left one slides along it rather than letting go', () => {
        const spear = hold('pole');
        const { update, places, left, right } = createHands({ main: spear });
        const along = new THREE.Vector3();
        for (let at = -1; at < 1; at += 0.02) {
            update({ name: 'slash', progress: at }, 0.004, RIGHT, LEFT);
            const away = left.clone().sub(right);
            along.set(1, 0, 0).applyQuaternion(places.mainHand.quaternion);
            const beside = away.cross(along).length();
            expect(beside, `at ${at}`).toBeLessThan(0.02);
        }
    });
});

/** Long enough for everything to be seen. */
const SLOW = { windup: 1, recovery: 1 };

it('has a needle in hand again for every throw of a burst', () => {
    const hands = createWeaponHands(new THREE.Group());
    hands.hold({ main: hold('needle') });
    const isHeldAt = (progress: number) => {
        hands.update({ name: 'burst', progress, lasts: SLOW }, STEP, RIGHT, LEFT);
        return hands.places.mainHand.visible && hands.places.mainHand.scale.x > 0.9;
    };
    const held: boolean[] = [];
    for (let at = -1; at < 1; at += STEP / SLOW.windup) held.push(isHeldAt(at));
    const throws = held.filter((isHeld, index) => !isHeld && held[index - 1]);
    expect(throws).toHaveLength(3);
    expect(held.at(-1)).toBe(true);
});

it('throws a spear that comes out of nowhere, and has its own weapon back afterwards', () => {
    let made = 0;
    const chest = new THREE.Group();
    const hands = createWeaponHands(chest, { createSpear: () => (made++, new THREE.Group()) });
    hands.hold({ main: hold('blade') });
    const show = (progress: number) => hands.update({ name: 'toss', progress }, STEP, RIGHT, LEFT);
    show(-0.5);
    expect(made).toBe(1);
    expect(hands.places.mainHand.visible).toBe(false);
    show(0.05);
    expect(chest.children.some(({ children, visible }) => children.length > 0 && visible)).toBe(
        false,
    );
    for (let frame = 0; frame < 120; frame++) hands.update(undefined, STEP, RIGHT, LEFT);
    expect(hands.places.mainHand.visible).toBe(true);
    expect(hands.places.mainHand.scale.x).toBeCloseTo(1, 2);
    show(-0.5);
    expect(made).toBe(1);
});
