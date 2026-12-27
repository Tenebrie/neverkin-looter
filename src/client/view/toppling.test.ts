import { describe, expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { createToppling } from './toppling.ts';

type Toppling = ReturnType<typeof createToppling>;

const kind = 'mannequinWaiting';
const at = (x: number, y: number) => ({ kind, position: { x, y } });
const explode = (x: number, y: number, radius: number): SimEvent => ({
    ...{ type: 'explosion', source: 1, kind: 'browser' },
    ...{ position: { x, y }, radius },
});

const { id, ...someone } = spawnActor(createWorld(), content, 'sentinel', { x: 0, y: 0 });
const stand = (x: number, y = 0) => ({ ...someone, id, position: { x, y } });
/** Someone walks from one place to another within so many ticks. */
function walk(rift: Parameters<Toppling['update']>[0], from: number, to: number, ticks: number) {
    const toppling = createToppling(content);
    toppling.update(rift, [stand(from)], [], 0);
    return { toppling, fallen: toppling.update(rift, [stand(to)], [], ticks) };
}

describe('what stands around in a rift', () => {
    const rift = { props: [at(0, 0), at(5, 0)] };

    it('falls away from whoever walks into it, once', () => {
        expect(walk(rift, -3, -2.8, 3).fallen).toEqual([]);
        const { toppling, fallen } = walk(rift, -0.6, -0.4, 3);
        expect(fallen).toHaveLength(1);
        expect(fallen[0]).toMatchObject({ prop: 0, since: 3 });
        expect(fallen[0]?.speed).toBeCloseTo(4);
        expect(fallen[0]?.heading).toBeCloseTo(0);
        expect(toppling.update(rift, [stand(-0.2)], [], 6)).toEqual(fallen);
    });

    it('falls even if someone is past it within a frame, but not if they appear elsewhere', () => {
        expect(walk(rift, -1.2, 1.2, 12).fallen).toHaveLength(1);
        expect(walk(rift, -8, 1, 1).fallen).toEqual([]);
    });

    it('stays up for whoever only stands there, or leaves', () => {
        expect(walk(rift, -0.4, -0.4, 3).fallen).toEqual([]);
        expect(walk(rift, -0.4, -0.6, 3).fallen).toEqual([]);
    });

    it('falls away from what explodes, as far as that reaches', () => {
        const near = { props: [at(0, 1), at(0, 9)] };
        const fallen = createToppling(content).update(near, [], [explode(0, 0, 2)], 0);
        expect(fallen.map(({ prop }) => prop)).toEqual([0]);
        expect(fallen[0]?.heading).toBeCloseTo(Math.PI / 2);
    });

    it('lands sooner the harder it is pushed', () => {
        const [fast] = walk(rift, -0.6, -0.4, 2).fallen;
        const [slow] = walk(rift, -0.6, -0.4, 10).fallen;
        expect(fast!.lands).toBeLessThan(slow!.lands);
    });

    it('stands again in the next rift, but not when the same one is sent again', () => {
        const toppling = createToppling(content);
        const blast = [explode(0, 0, 2)];
        expect(toppling.update(rift, [], blast, 0)).toHaveLength(1);
        expect(toppling.update(structuredClone(rift), [], [], 1)).toHaveLength(1);
        expect(toppling.update({ props: [at(1, 0)] }, [], [], 2)).toEqual([]);
        expect(toppling.update(null, [], blast, 3)).toEqual([]);
    });
});
