import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createClothSurface, createFolds, STRIPS } from './clothSurface.ts';

const [WOOL, GOLD] = [new THREE.Color(0x4b3a5c), new THREE.Color(0xc0a040)];
const [COLUMNS, ROWS] = [16, 7];

/** A plain skirt whose lowest row is a trim, at rest. */
function createSkirt({ taut = 0, isLying = false, isHeld = false } = {}) {
    const surface = createClothSurface({
        ...{ from: 0, to: Math.PI * 2, columns: COLUMNS, rows: ROWS, isClosed: true },
        ...{ stiffness: 1, long: 0.6, isHeld },
        paint: (_column, row) => (row === ROWS - 2 ? GOLD : WOOL),
    });
    const spots = Array.from({ length: COLUMNS * ROWS }, (_, index) => {
        const around = ((index % COLUMNS) / COLUMNS) * Math.PI * 2;
        const part = Math.floor(index / COLUMNS) / (ROWS - 1);
        const wide = 0.18 + part * 0.2;
        const at = new THREE.Vector3(Math.cos(around) * wide, -0.6 * part, Math.sin(around) * wide);
        return { at, around, part, isLying, taut };
    });
    surface.write(spots);
    const read = (name: string, index: number) =>
        new THREE.Vector3().fromBufferAttribute(surface.geometry.getAttribute(name), index);
    const readRow = (row: number) =>
        Array.from({ length: COLUMNS * STRIPS }, (_, strip) =>
            surface.readCorner(strip, row, new THREE.Vector3()),
        );
    return { ...surface, read, hem: readRow(ROWS - 1) };
}

const getSpread = (all: readonly number[]) => Math.max(...all) - Math.min(...all);

describe('folds', () => {
    const fold = createFolds(0, Math.PI * 2, 3, 1);
    const around = Array.from({ length: 720 }, (_, index) => (index / 720) * Math.PI * 2);

    it('are of uneven width and depth, and deepen towards the hem', () => {
        const depths = around.map((at) => fold(at, 1));
        const tops = around.filter((_, index) => {
            const [before = 1, here = 1, after = 1] = [-1, 0, 1].map(
                (off) => depths[(index + off + 720) % 720],
            );
            return here < 0.01 && here <= before && here < after;
        });
        const widths = tops.slice(1).map((at, index) => at - (tops[index] ?? 0));
        expect(tops.length).toBeGreaterThan(7);
        expect(Math.max(...widths) / Math.min(...widths)).toBeGreaterThan(1.5);
        const sum = (down: number) => around.reduce((all, at) => all + fold(at, down), 0);
        expect(sum(0)).toBe(0);
        expect(sum(0.5)).toBeLessThan(sum(1));
    });

    it('meet where a closed skirt begins', () => {
        expect(fold(0, 1)).toBeCloseTo(fold(Math.PI * 2 - 1e-6, 1), 3);
    });

    it('are fewer in what is stiff', () => {
        const count = (stiffness: number) => {
            const one = createFolds(0, Math.PI * 2, 3, stiffness);
            const deep = around.map((at) => one(at, 1) > 0.2);
            return deep.filter((is, index) => is && !deep[(index + 719) % 720]).length;
        };
        expect(count(3)).toBeLessThan(count(1));
    });
});

describe('the surface', () => {
    it('has a hem that is neither round nor level', () => {
        const { hem } = createSkirt();
        expect(getSpread(hem.map(({ x, z }) => Math.hypot(x, z)))).toBeGreaterThan(0.04);
        expect(getSpread(hem.map(({ y }) => y))).toBeGreaterThan(0.01);
    });

    it.each([
        ['over a leg', { taut: 1 }],
        ['on something', { isLying: true }],
    ])('has next to no folds where it lies %s', (_where, how) => {
        const { hem } = createSkirt(how);
        expect(getSpread(hem.map(({ x, z }) => Math.hypot(x, z)))).toBeLessThan(0.02);
    });

    it('never folds into what it rests on', () => {
        const { hem } = createSkirt({ isHeld: true });
        expect(Math.min(...hem.map(({ x, z }) => Math.hypot(x, z)))).toBeGreaterThan(0.38 - 0.005);
    });

    it('shares corners within a colour, so that light runs over it, and has an edge at its trim', () => {
        const { geometry, read } = createSkirt();
        const byPlace = new Map<string, number[]>();
        for (let index = 0; index < geometry.getAttribute('position').count; index++) {
            const at = read('position', index);
            const out = read('normal', index).dot(at.clone().setY(0)) > 0;
            const key = `${at
                .toArray()
                .map((one) => one.toFixed(5))
                .join()} ${out}`;
            byPlace.set(key, [...(byPlace.get(key) ?? []), index]);
        }
        const shared = [...byPlace.values()];
        // One for each colour that meets there, all facing the same way.
        expect(shared.filter(({ length }) => length === 2)).toHaveLength(
            COLUMNS * STRIPS + COLUMNS,
        );
        expect(shared.every(({ length }) => length <= 2)).toBe(true);
        for (const [one = 0, other = one] of shared)
            expect(read('normal', one).dot(read('normal', other))).toBeCloseTo(1, 5);
    });

    it('says how far out its folds reach', () => {
        const { hem, outside } = createSkirt();
        const least = Math.min(...outside.slice(-COLUMNS).map(({ x, z }) => Math.hypot(x, z)));
        expect(Math.max(...hem.map(({ x, z }) => Math.hypot(x, z)))).toBeLessThan(least + 0.005);
    });
});
