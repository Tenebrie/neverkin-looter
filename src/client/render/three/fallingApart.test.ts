import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { breakShape } from './brokenShapes.ts';
import type { ToWall } from './fallingApart.ts';
import { createFall } from './fallingApart.ts';
import { mergeParts } from './modelParts.ts';

const place = new THREE.Matrix4();
const box = (width: number, height: number, depth: number, y: number) => ({
    place,
    part: {
        shape: new THREE.BoxGeometry(width, height, depth, 2, 8, 2).translate(0, y, 0),
        color: 0xffffff,
    },
});
/** A disc to stand on, and a body and a head that don't touch. */
const figure = () =>
    mergeParts([box(0.5, 0.04, 0.5, 0.02), box(0.3, 1.2, 0.2, 0.8), box(0.2, 0.25, 0.2, 1.6)]);
const open = () => Infinity;
const fall = (toWall: ToWall = open, heading = 0) => {
    const { pieces } = breakShape(figure());
    const thing = createFall(pieces, { foot: { x: 0, y: 0 }, heading, speed: 4, lands: 0.6 });
    return { thing, toWall };
};

describe('breaking a shape', () => {
    it('takes apart what does not touch, and long pieces across', () => {
        const { shape, pieces } = breakShape(figure());
        expect(pieces.length).toBeGreaterThan(3);
        const corners = pieces.reduce((sum, { count }) => sum + count, 0);
        expect(shape.getAttribute('position').count).toBe(corners);
        for (const { half } of pieces) expect(Math.max(half.x, half.y, half.z)).toBeLessThan(0.45);
    });

    it('keeps every corner where it was', () => {
        const whole = figure();
        const before = new THREE.Box3().setFromObject(new THREE.Mesh(whole));
        const { shape, pieces } = breakShape(whole);
        const after = new THREE.Box3();
        const corner = new THREE.Vector3();
        const position = shape.getAttribute('position') as THREE.BufferAttribute;
        for (const { from, count, middle } of pieces)
            for (let i = from; i < from + count; i++)
                after.expandByPoint(corner.fromBufferAttribute(position, i).add(middle));
        expect(after.min.distanceTo(before.min)).toBeLessThan(1e-4);
        expect(after.max.distanceTo(before.max)).toBeLessThan(1e-4);
    });
});

describe('something that falls over', () => {
    it('stays whole until it lands, then lies ahead of where it stood', () => {
        const { thing, toWall } = fall();
        thing.advance(0.5, [], toWall);
        expect(thing.isWhole).toBe(true);
        thing.advance(0.2, [], toWall);
        expect(thing.isWhole).toBe(false);
        thing.advance(4, [], toWall);
        const mean = thing.pieces.reduce((sum, { at }) => sum + at.x, 0) / thing.pieces.length;
        expect(mean).toBeGreaterThan(0.4);
    });

    it('comes to rest on the ground, and then costs nothing', () => {
        const { thing, toWall } = fall();
        thing.advance(8, [], toWall);
        for (const { at } of thing.pieces) {
            expect(at.y).toBeGreaterThan(0);
            expect(at.y).toBeLessThan(0.3);
        }
        expect(thing.advance(0.1, [], toWall)).toBe(false);
    });

    it('is the same however long the frames are', () => {
        const [slow, fast] = [fall().thing, fall().thing];
        slow.advance(0.5, [], open);
        for (let i = 0; i < 60; i++) fast.advance(0.5 / 60, [], open);
        expect(fast.pieces[0]!.at.distanceTo(slow.pieces[0]!.at)).toBeLessThan(0.05);
    });

    it('is kicked away by whoever walks through', () => {
        const { thing, toWall } = fall();
        thing.advance(8, [], toWall);
        const { at } = thing.pieces[0]!;
        const before = at.clone();
        const position = { x: at.x - 0.3, y: at.z };
        const walker = { position, velocity: { x: 5, y: 0 }, radius: 0.4 };
        expect(thing.advance(1 / 60, [walker], toWall)).toBe(true);
        thing.advance(3, [], toWall);
        expect(at.x).toBeGreaterThan(before.x + 0.3);
    });

    it('stays out of the walls', () => {
        const { thing, toWall } = fall((x: number) => 1 - x);
        thing.advance(8, [], toWall);
        for (const { at } of thing.pieces) expect(at.x).toBeLessThan(1.02);
    });
});
