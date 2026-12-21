import { expect, it } from 'vitest';
import type { Vec2 } from '../sim/world.ts';
import { content } from './gameContent.ts';

interface Placed {
    name: string;
    at: Vec2;
    size: { width: number; height: number };
}

const isOverlapping = (a: Placed, b: Placed) =>
    a.at.x < b.at.x + b.size.width &&
    b.at.x < a.at.x + a.size.width &&
    a.at.y < b.at.y + b.size.height &&
    b.at.y < a.at.y + a.size.height;

it('lays out the slots of every body inside its picture, apart from each other and its portrait', () => {
    for (const [kind, actor] of Object.entries(content.actors)) {
        const { body } = actor;
        if (!body) continue;
        const placed: Placed[] = [
            { name: 'portrait', ...body.portrait },
            ...body.slots.map(({ name, at, size }) => ({ name, at, size })),
        ];
        for (const [index, one] of placed.entries()) {
            const where = `${kind} ${one.name}`;
            expect(one.at.x, where).toBeGreaterThanOrEqual(0);
            expect(one.at.y, where).toBeGreaterThanOrEqual(0);
            expect(one.at.x + one.size.width, where).toBeLessThanOrEqual(body.size.width);
            expect(one.at.y + one.size.height, where).toBeLessThanOrEqual(body.size.height);
            for (const other of placed.slice(index + 1))
                expect(isOverlapping(one, other), `${where} and ${other.name}`).toBe(false);
        }
    }
});
