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

describe('a left hand that is busy', () => {
    const PALM = new THREE.Vector3(0.27, 0.27, -0.2);
    const createBusy = (grip: Grip) => {
        const hands = createWeaponHands(new THREE.Group(), { isLeftBusy: true });
        hands.hold({ main: hold(grip) });
        hands.update(undefined, STEP, RIGHT, PALM);
        return hands;
    };

    it.each(Object.keys(GRIPS) as Grip[])('is left alone by a %s that is only carried', (grip) => {
        const { update, left, right, places } = createBusy(grip);
        expect(left.distanceTo(PALM)).toBeLessThan(1e-6);
        const along = new THREE.Vector3(1, 0, 0).applyQuaternion(places.mainHand.quaternion);
        for (let far = -0.6; far <= 1; far += 0.05)
            expect(left.distanceTo(right.clone().addScaledVector(along, far))).toBeGreaterThan(0.2);
        // And once a move is over.
        for (let at = 0; at < 1; at += 0.05)
            update({ name: 'cast', progress: at }, STEP, RIGHT, PALM);
        for (let time = 0; time < 2; time += STEP) update(undefined, STEP, RIGHT, PALM);
        expect(left.distanceTo(PALM)).toBeLessThan(1e-3);
    });

    it('helps with a long weapon as soon as that is used, like anyone’s', () => {
        const [busy, free] = [createBusy('pole'), createHands({ main: hold('pole') })];
        for (const { update } of [busy, free])
            for (let at = -1; at < 0; at += STEP / 0.12)
                update({ name: 'thrust', progress: at }, STEP, RIGHT, PALM);
        expect(busy.left.distanceTo(free.left)).toBeLessThan(0.05);
        expect(busy.right.distanceTo(free.right)).toBeLessThan(0.05);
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

const LONG_MOVES = (['pole', 'staff'] as const).flatMap((grip) =>
    MOVE_NAMES.filter((move) => getClip(move, grip)?.usesWeapon).map((move): [Move, Grip] => [
        move,
        grip,
    ]),
);
it.each(LONG_MOVES)('%s with a %s goes past the body rather than through it', (name, grip) => {
    const BEHIND = 0.9;
    const { update, right, places } = createHands({ main: { ...hold(grip), behind: BEHIND } });
    const [along, spot] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let at = -1; at < 1; at += at < 0 ? STEP / 0.3 : STEP / 0.4) {
        update({ name, progress: at }, STEP, RIGHT, LEFT);
        along.set(1, 0, 0).applyQuaternion(places.mainHand.quaternion);
        for (let far = -BEHIND; far < 0.4; far += 0.05) {
            spot.copy(right).addScaledVector(along, far);
            if (spot.y < 0 || spot.y > 0.48) continue;
            const away = Math.hypot(spot.x / 0.1, spot.z / 0.14);
            expect(away, `at ${at}, ${far} from the hand`).toBeGreaterThan(1);
        }
    }
});

describe('a spear that is stuck in the ground', () => {
    const LASTS = { windup: 0.4, recovery: 0.8 };
    const plunge = (move: (chest: THREE.Object3D, at: number) => void) => {
        const chest = new THREE.Group();
        const hands = createWeaponHands(chest);
        hands.hold({ main: hold('pole') });
        const tips: { at: number; tip: THREE.Vector3; hand: THREE.Vector3 }[] = [];
        for (let at = -1; at < 1; at += STEP / (at < 0 ? LASTS.windup : LASTS.recovery)) {
            hands.update({ name: 'plunge', progress: at, lasts: LASTS }, STEP, RIGHT, LEFT);
            move(chest, at);
            hands.stick(STEP);
            hands.place(hands.right, hands.left);
            chest.updateMatrixWorld(true);
            const { mainHand } = hands.places;
            const hand = mainHand.getWorldPosition(new THREE.Vector3());
            tips.push({ at, hand, tip: mainHand.localToWorld(new THREE.Vector3(1, 0, 0)) });
        }
        return tips;
    };

    it('stays there while the body moves, and comes out the way it went in', () => {
        const all = plunge((chest, at) => {
            chest.position.y = at > 0 ? 0.1 * at : 0;
            chest.rotation.z = at > 0 ? -0.2 * at : 0;
        });
        const stuck = all.filter(({ at }) => at > 0.12 && at < 0.44);
        const [first] = stuck;
        if (!first) throw new Error('Never stuck');
        for (const { at, tip } of stuck)
            expect(tip.distanceTo(first.tip), `at ${at}`).toBeLessThan(0.001);
        const along = first.tip.clone().sub(first.hand);
        for (const { at, tip } of all.filter((one) => one.at >= 0.44 && one.at < 0.74)) {
            const pulled = first.tip.clone().sub(tip);
            expect(pulled.cross(along).length(), `at ${at}`).toBeLessThan(0.001);
        }
        const out = all.find(({ at }) => at > 0.73);
        expect(out?.tip.distanceTo(first.tip)).toBeGreaterThan(0.3);
    });

    it('comes along with whoever walks off', () => {
        const all = plunge((chest, at) => {
            chest.position.x = at > 0 ? at * 5 : 0;
        });
        const last = all.at(-1);
        expect(last?.hand.x).toBeGreaterThan(4);
        for (const [index, { hand }] of all.entries())
            expect(hand.distanceTo(all[index - 1]?.hand ?? hand)).toBeLessThan(0.2);
    });
});
