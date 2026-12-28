import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { measureShape } from './bodyShape.ts';
import type { Touchable } from './contacts.ts';
import { createContacts, spreadMarks } from './contacts.ts';
import { createFlightLevel } from './flightLevels.ts';

/** A plain box that stands somewhere, facing along x: this long, this high and this wide. */
function createBox(
    [long, height, wide]: readonly [number, number, number],
    { x = 0, z = 0, turn = 0, lift = 0, size = 1 } = {},
): Touchable {
    const body = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(long, height, wide));
    mesh.position.y = height / 2;
    body.add(mesh);
    const shape = measureShape(body, height);
    body.position.set(x, lift, z);
    body.rotation.y = -turn;
    body.scale.setScalar(size);
    return { body, height, shape };
}
const PERSON = [0.4, 1.8, 0.4] as const;
const RAT = [1, 0.5, 0.3] as const;
const GIANT = [1.2, 4, 1.2] as const;
/** Someone at 0, 0 with the id 1, who strikes towards x, at someone two metres away with the id 2. */
const meet = (target: Touchable, attacker = createBox(PERSON)) =>
    createContacts((id) => (id === 1 ? attacker : id === 2 ? target : undefined));
const FROM_LEFT = 0;

describe('the shape of a body', () => {
    it('is measured where most of it is, without what sticks out', () => {
        const { body } = createBox(RAT);
        const spine = new THREE.Mesh(new THREE.BoxGeometry(0.01, 1, 0.01));
        spine.position.y = 1;
        const tail = new THREE.Mesh(new THREE.BoxGeometry(3, 0.02, 0.02));
        tail.position.set(-2, 0.25, 0);
        body.add(spine, tail);
        const { high, low, getReach } = measureShape(body, 1.5);
        expect(high).toBeLessThan(0.55);
        expect(low).toBeGreaterThan(0);
        expect(getReach(0.25, Math.PI)).toBeLessThan(0.8);
    });

    it('is as far out as it is long ahead, and as wide aside', () => {
        const { shape } = createBox(RAT);
        expect(shape.getReach(0.25, 0)).toBeGreaterThan(0.45);
        expect(shape.getReach(0.25, Math.PI / 2)).toBeLessThan(0.25);
    });

    it('leaves out what it is told to, such as weapons', () => {
        const { body } = createBox(PERSON);
        const sword = new THREE.Group();
        sword.add(new THREE.Mesh(new THREE.BoxGeometry(4, 1.8, 0.3)));
        body.add(sword);
        const { getReach } = measureShape(body, 1.8, (part) => part === sword);
        expect(getReach(0.9, 0)).toBeLessThan(0.3);
    });
});

describe('a hit', () => {
    it.each([
        ['a rat', RAT, 1],
        ['a large rat', RAT, 1.6],
        ['a person', PERSON, 1],
        ['a giant', GIANT, 1],
    ] as const)('shows on %s: on its surface, on the side that it came from', (_, sizes, size) => {
        const target = createBox(sizes, { x: 2, size });
        const at = meet(target).touch(2, 1, FROM_LEFT)!();
        const [long, height] = [sizes[0] * size, sizes[1] * size];
        expect(at.y).toBeGreaterThan(height * 0.1);
        expect(at.y).toBeLessThan(height * 0.95);
        expect(at.x).toBeLessThan(2 - long * 0.3);
        expect(at.x).toBeGreaterThan(2 - long * 0.62);
        expect(at.z).toBeCloseTo(0, 1);
    });

    it('is as high as the weapon where the body goes that far, and else as close as it gets', () => {
        const findHeight = (sizes: readonly [number, number, number]) =>
            meet(createBox(sizes, { x: 2 })).findLevel(2, 1)!;
        const shoulder = 1.8 * 0.68;
        expect(findHeight(GIANT)).toBeCloseTo(shoulder);
        expect(findHeight(RAT)).toBeLessThan(0.5);
    });

    it('is on the side of someone who faces elsewhere', () => {
        const target = createBox(RAT, { x: 2, turn: Math.PI / 2 });
        const at = meet(target).touch(2, 1, FROM_LEFT)!();
        expect(at.x).toBeGreaterThan(2 - 0.3);
        expect(at.x).toBeLessThan(2);
    });

    it('goes up with someone in the air', () => {
        const target = createBox(RAT, { x: 2, lift: 2 });
        expect(meet(target).findLevel(2, 1)).toBeGreaterThan(2);
    });

    it.each([
        ['a rat', RAT],
        ['a giant', GIANT],
    ] as const)('of many pellets shows all over the side of %s that they came from', (_, sizes) => {
        const contacts = meet(createBox(sizes, { x: 2 }));
        const marks = spreadMarks(12, 3).map((aside) =>
            contacts.touch(2, 1, FROM_LEFT, aside)!().clone(),
        );
        const [, height, wide] = sizes;
        const [aside, up] = [marks.map(({ z }) => z), marks.map(({ y }) => y)];
        for (const { x } of marks) expect(x).toBeLessThan(2);
        for (const y of up) expect(y).toBeGreaterThan(0);
        for (const y of up) expect(y).toBeLessThan(height);
        expect(Math.min(...aside)).toBeLessThan(-wide * 0.15);
        expect(Math.max(...aside)).toBeGreaterThan(wide * 0.15);
        expect(Math.max(...up) - Math.min(...up)).toBeGreaterThan(height * 0.2);
        const gaps = marks.flatMap((one, index) =>
            marks.slice(index + 1).map((other) => one.distanceTo(other)),
        );
        expect(Math.min(...gaps)).toBeGreaterThan(0);
    });

    it('stays on whoever it hit as they move, and where it was once they are gone', () => {
        const target = createBox(PERSON, { x: 2 });
        const all = new Map([[2, target]]);
        const contact = createContacts((id) => all.get(id)).touch(2, undefined, FROM_LEFT)!;
        const before = contact().clone();
        target.body.position.x += 1;
        expect(contact().x).toBeCloseTo(before.x + 1);
        all.clear();
        expect(contact().x).toBeCloseTo(before.x + 1);
        expect(createContacts(() => undefined).touch(2, 1, 0)).toBeUndefined();
    });
});

describe('aiming', () => {
    const findSlope = (target: Touchable) => meet(target).findSlope(1, 2);

    it('goes down to someone low, up to someone in the air, and straight at everyone else', () => {
        expect(findSlope(createBox(RAT, { x: 2 }))).toBeGreaterThan(0.3);
        expect(findSlope(createBox(RAT, { x: 2, lift: 3 }))).toBeLessThan(-0.3);
        expect(findSlope(createBox(GIANT, { x: 2 }))).toBeCloseTo(0);
    });

    it('goes down less the further away they are, and never straight down', () => {
        const [close, far] = [0.1, 6].map((x) => findSlope(createBox(RAT, { x })));
        expect(far).toBeLessThan(0.25);
        expect(close).toBeLessThan(1);
    });
});

describe('what flies', () => {
    const contacts = { findLevel: (id: number) => (id === 2 ? 0.3 : 2) };

    it('comes down to the body that it is on its way to, and is itself without one', () => {
        const flight = createFlightLevel(contacts);
        expect(flight.getLevel(3, 1.2)).toBe(1.2);
        flight.update({ at: 2, away: 4 }, 0);
        expect(flight.getLevel(0, 1.2)).toBeCloseTo(1.2);
        expect(flight.getLevel(4, 1.2)).toBeCloseTo(0.3);
        expect(flight.getLevel(7, 1.2)).toBeCloseTo(0.3);
    });

    it('goes over to someone else without a jump', () => {
        const flight = createFlightLevel(contacts);
        flight.update({ at: 2, away: 4 }, 0);
        flight.update({ at: 3, away: 4 }, 1 / 120);
        expect(flight.getLevel(4, 1.2)).toBeLessThan(0.8);
        for (let frame = 0; frame < 60; frame++) flight.update({ at: 3, away: 4 }, 1 / 120);
        expect(flight.getLevel(4, 1.2)).toBeCloseTo(2, 1);
    });
});
