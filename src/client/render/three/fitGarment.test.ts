import type * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { fitGarment } from './fitGarment.ts';
import { getGarment } from './garments/allGarments.ts';

const usual = { size: 1, shoulders: 1, waist: 1, hips: 1, belly: 1 };
const vest = getGarment('vest', 0x884444);

/** How far out to the side the widest point of its shapes is. */
const getWidth = (shapes: readonly THREE.BufferGeometry[] = []) =>
    Math.max(
        ...shapes.flatMap((shape) => {
            const position = shape.getAttribute('position');
            return Array.from({ length: position.count }, (_, index) => position.getZ(index));
        }),
    );

it('leaves a garment as it was sewn for the usual build', () => {
    const [sewn, fitted] = [vest, fitGarment(vest, usual)].map(({ add }) => getWidth(add?.chest));
    expect(fitted).toBeCloseTo(sewn ?? 0);
});

it('moves a vest out by as much as the shoulders are wider, and leaves the one it came from', () => {
    const before = getWidth(vest.add?.chest);
    const wide = getWidth(fitGarment(vest, { ...usual, shoulders: 1.2 }).add?.chest);
    // The body reaches about 0.19 to the side there, so a fifth more is about 0.04.
    expect(wide - before).toBeGreaterThan(0.03);
    expect(wide - before).toBeLessThan(0.045);
    expect(getWidth(vest.add?.chest)).toBe(before);
});

it('lets a skirt out at the waist and the hips', () => {
    const skirt = getGarment('kneeSkirt', 0x448844);
    const { cloth = [] } = fitGarment(skirt, { ...usual, waist: 1.1, hips: 1.2 });
    const rows = cloth.flatMap((sheet) => sheet.rows);
    const sewn = (skirt.cloth ?? []).flatMap((sheet) => sheet.rows);
    expect(rows.length).toBeGreaterThan(0);
    rows.forEach((row, index) => expect(row.side).toBeGreaterThan(sewn[index]?.side ?? Infinity));
});
