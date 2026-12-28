import { expect, it } from 'vitest';
import type { AttackKind, Content } from '../../sim/content.ts';
import { hitFeel } from '../hitFeel.ts';
import type { ActorView } from '../render/renderer.ts';
import { createLeftovers } from './leftovers.ts';

const content = {} as Content;
const nobody = new Map();
const see = (id: number): ActorView => ({
    ...{ id, kind: 'rat', facing: 0, position: { x: id, y: 0 } },
    model: { name: 'capsule', color: 0, height: 1 },
});
/** `blow` is what is known of the last hit, which may change on the way. */
const create = (
    blow: { heading?: number; kind?: AttackKind } = {},
    findStop?: Parameters<typeof createLeftovers>[2],
) => {
    const hits = {
        directionOf: () => blow.heading,
        kindOf: () => blow.kind ?? 'light',
        flashOf: () => 0,
    };
    const leftovers = createLeftovers(content, hits, findStop);
    return {
        update: (present: ActorView[], time: number) => leftovers.update(present, time, nobody),
    };
};

it('throws whoever is gone along with the blow, coming apart', () => {
    const leftovers = create({ heading: Math.PI / 2 });
    expect(leftovers.update([see(1), see(2)], 100)).toEqual([]);
    const [first] = leftovers.update([see(1)], 101);
    expect(first).toMatchObject({ id: 2, still: true });
    const [later] = leftovers.update([see(1)], 104);
    expect(later?.gone).toBeGreaterThan(first?.gone ?? 1);
    expect(later?.position.x).toBeCloseTo(2);
    expect(later?.position.y).toBeGreaterThan(0.3);
    expect(later?.recoil?.flinch.y).toBeGreaterThan(0.3);
    expect(leftovers.update([see(1)], 200)).toEqual([]);
});

it('stands whole until it hears of the blow, and is thrown all the way then', () => {
    const blow: { heading?: number } = {};
    const leftovers = create(blow);
    leftovers.update([see(1), see(2)], 100);
    leftovers.update([see(1)], 101);
    const [waiting] = leftovers.update([see(1)], 103);
    expect(waiting?.position).toEqual({ x: 2, y: 0 });
    expect(waiting?.gone).toBeLessThan(0.01);
    blow.heading = 0;
    leftovers.update([see(1)], 104);
    // It has been struck already, so forgetting about it changes nothing.
    delete blow.heading;
    const seen = [];
    for (let time = 105; time < 140; time++)
        seen.push(...leftovers.update([see(1)], time).map(({ position }) => position.x - 2));
    const far = hitFeel.light.thrown.value;
    expect(Math.max(...seen)).toBeGreaterThan(far * 0.95);
    expect(Math.max(...seen)).toBeLessThanOrEqual(far);
});

it('is thrown further by a heavy attack, but not through walls', () => {
    const throwBy = (kind: AttackKind, findStop?: Parameters<typeof createLeftovers>[2]) => {
        const leftovers = create({ heading: 0, kind }, findStop);
        leftovers.update([see(1), see(2)], 100);
        leftovers.update([see(1)], 101);
        return (leftovers.update([see(1)], 106)[0]?.position.x ?? 0) - 2;
    };
    expect(throwBy('heavy')).toBeGreaterThan(throwBy('light') * 1.3);
    expect(throwBy('heavy', () => ({ x: 2.2, y: 0 }))).toBeLessThanOrEqual(0.2);
});

it('fades where it is without a blow', () => {
    const leftovers = create();
    leftovers.update([see(1), see(2)], 100);
    leftovers.update([see(1)], 101);
    // It has waited long enough for one.
    leftovers.update([see(1)], 115);
    const [later] = leftovers.update([see(1)], 122);
    expect(later?.position).toEqual({ x: 2, y: 0 });
    expect(later?.gone).toBeGreaterThan(0.1);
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
