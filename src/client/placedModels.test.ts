import { expect, it } from 'vitest';
import { createGround } from '../sim/ground.ts';
import { createPlace } from './render/three/modelParts.ts';

it('puts a turned model where the ground is solid because of it', () => {
    const position = { x: 3, y: -2 };
    const [width, depth, turn] = [4, 1, 0.5];
    const ground = createGround(
        {
            room: { width: 40, height: 40, props: [{ kind: 'wall', position, turn }] },
            actors: {},
            props: { wall: { solid: { width, depth } } },
            skills: {},
        },
        { rift: null, plainEntities: [] },
    );
    const { elements } = createPlace(position, turn);
    const placed = (row: number, x: number, z: number) =>
        (elements[row] ?? 0) * x + (elements[8 + row] ?? 0) * z + (elements[12 + row] ?? 0);
    const isSolidAt = (x: number, z: number) => {
        const at = { x: placed(0, x, z), y: placed(2, x, z) };
        const body = { position: { ...at }, velocity: { x: 0, y: 0 } };
        ground.confine(body, 0.01);
        return Math.hypot(body.position.x - at.x, body.position.y - at.y) > 1e-6;
    };
    for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
            expect(isSolidAt(x * (width / 2 - 0.05), z * (depth / 2 - 0.05))).toBe(true);
            expect(isSolidAt(x * (width / 2 + 0.05), z * (depth / 2 - 0.05))).toBe(false);
            expect(isSolidAt(x * (width / 2 - 0.05), z * (depth / 2 + 0.05))).toBe(false);
        }
    }
});
