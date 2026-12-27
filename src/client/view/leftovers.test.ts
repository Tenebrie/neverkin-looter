import { expect, it } from 'vitest';
import type { ActorView } from '../render/renderer.ts';
import { createLeftovers } from './leftovers.ts';

const see = (id: number): ActorView => ({
    ...{ id, kind: 'rat', facing: 0, position: { x: id, y: 0 } },
    model: { name: 'capsule', color: 0, height: 1 },
});
const create = (heading = 0) => createLeftovers({ directionOf: () => heading, flashOf: () => 0 });

it('keeps whoever is gone for a moment, coming apart', () => {
    const leftovers = create(Math.PI / 2);
    expect(leftovers.update([see(1), see(2)], 100)).toEqual([]);
    const [first] = leftovers.update([see(1)], 101);
    expect(first).toMatchObject({ id: 2, still: true });
    expect(first?.gone).toBeGreaterThan(0);
    const [later] = leftovers.update([see(1)], 120);
    expect(later?.gone).toBeGreaterThan(first?.gone ?? 1);
    // It slides along with the blow.
    expect(later?.position.x).toBeCloseTo(2);
    expect(later?.position.y).toBeGreaterThan(0.1);
    expect(leftovers.update([see(1)], 200)).toEqual([]);
});

it('stays where it is without a blow', () => {
    const leftovers = create();
    leftovers.update([see(1), see(2)], 100);
    leftovers.update([see(1)], 101);
    expect(leftovers.update([see(1)], 120)[0]?.position).toEqual({ x: 2, y: 0 });
});

it('forgets everyone in a new world, and whoever is back', () => {
    const leftovers = create();
    leftovers.update([see(1), see(2)], 100);
    expect(leftovers.update([see(1)], 5)).toEqual([]);
    leftovers.update([see(1), see(2)], 6);
    expect(leftovers.update([see(1)], 7)).toHaveLength(1);
    expect(leftovers.update([see(1), see(2)], 8)).toEqual([]);
});

it('goes on when time steps back a little', () => {
    const leftovers = create();
    leftovers.update([see(1), see(2)], 100);
    leftovers.update([see(1)], 101);
    expect(leftovers.update([see(1)], 100.9)).toHaveLength(1);
});
