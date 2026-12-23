import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createActorModel } from './actorModels.ts';
import { JOINTS } from './personShapes.ts';
import type { Grip } from './weaponMoves.ts';
import { getHold, getRest, MOVES } from './weaponMoves.ts';
import type { HeldWeapons } from './weaponHands.ts';
import { createWeaponHands } from './weaponHands.ts';
import type { Pose, WeaponName } from '../renderer.ts';
import { weaponModels } from './weaponShapes.ts';
import { dressActor } from './wornModels.ts';

const GRIPS = Object.keys(MOVES) as Grip[];
const MELEE: readonly Pose[] = ['thrust', 'slash', 'overhead', 'powerStrike'];
const RANGED: readonly Pose[] = ['quickShot', 'wideShot', 'powerShot'];
const ALL = [...MELEE, ...RANGED];
const WEAPONS = Object.keys(weaponModels) as WeaponName[];

it.each(GRIPS)('has every move of its kind for a %s', (grip) => {
    const known = ALL.filter((move) => MOVES[grip][move]);
    expect([MELEE, RANGED]).toContainEqual(known);
});

const KNOWN = GRIPS.flatMap((grip) =>
    ALL.filter((move) => MOVES[grip][move]).map((move) => [grip, move] as const),
);
describe.each(KNOWN)('with a %s, %s', (grip, move) => {
    it('begins and ends as the weapon rests', () => {
        for (const progress of [-1, 1]) {
            const hand = new THREE.Vector3(...(getHold(grip, move, progress)?.hand ?? []));
            const rest = new THREE.Vector3(...getRest(grip).hand);
            expect(hand.distanceTo(rest), `at ${progress}`).toBeLessThan(1e-6);
        }
    });
    it('never reaches further than an arm is long', () => {
        const shoulder = new THREE.Vector3(0, JOINTS.shoulder, 0.2);
        for (let progress = -1; progress <= 1; progress += 0.05) {
            const hand = new THREE.Vector3(...(getHold(grip, move, progress)?.hand ?? []));
            expect(hand.distanceTo(shoulder), `at ${progress}`).toBeLessThan(JOINTS.arm * 2.2);
        }
    });
});

it.each(['dryad', 'witch', 'dancer'] as const)('puts every weapon in the hands of a %s', (name) => {
    const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
    for (const weapon of WEAPONS) {
        const model = {
            ...createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0)),
            worn: [],
            lit: [],
        };
        const worn = [{ name: weapon, color: 0x808080, slot: 'mainHand' }];
        dressActor(model, worn, createMaterial);
        const place = model.anchors?.mainHand;
        if (!place) throw new Error('No hands');
        expect(place.children, weapon).toHaveLength(1);
        const where = () => {
            model.body.updateMatrixWorld(true);
            return new THREE.Vector3().setFromMatrixPosition(place.matrixWorld);
        };
        model.sway?.(0, 1 / 60, 0, undefined);
        const before = where();
        const move = MOVES[weaponModels[weapon].grip].overhead ? 'overhead' : 'powerShot';
        model.sway?.(0.1, 1 / 60, 0, { name: move, progress: -0.3 });
        expect(where().distanceTo(before), `${weapon} moves`).toBeGreaterThan(0.1);
    }
});

describe('two hands', () => {
    const use = (held: HeldWeapons, name: Pose, isLeft: boolean) => {
        const hands = createWeaponHands(new THREE.Group());
        hands.hold(held);
        hands.update(undefined, 1 / 60);
        const { left, right } = hands.update({ name, progress: 0, isLeft }, 1 / 60);
        const reach = (hand: THREE.Vector3 | undefined) => (hand ? hand.x : 0);
        return { left: reach(left), right: reach(right) };
    };
    const { sword, handgun } = weaponModels;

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
});
