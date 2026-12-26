import { expect, it } from 'vitest';
import { content } from '../src/content/gameContent.ts';
import type { Prop } from '../src/sim/entities.ts';
import { measureTown } from './townPaths.ts';

/** These try every spot in town, which takes a while on a busy machine, in milliseconds. */
const EXHAUSTIVE = 20_000;

/** In metres. Around a row of stalls is fine, around half the town isn't. */
const LONGEST_DETOUR = 10;

it(
    'has a way from everywhere to everywhere, with room to pass, and no long detours',
    () => {
        const { ways, blocked } = measureTown();
        expect(blocked).toEqual([]);
        const detours = ways
            .filter(({ walk, straight }) => walk - straight > LONGEST_DETOUR)
            .map(({ from, to, walk }) => `${from} to ${to}: ${walk.toFixed(1)} m`);
        expect(detours).toEqual([]);
    },
    EXHAUSTIVE,
);

it(
    'notices what stands in the way',
    () => {
        const props: readonly Prop[] = content.room.props ?? [];
        const { ways, cost } = measureTown();
        const wall = { kind: 'workshopSide', position: { x: 0, y: -2.5 }, turn: Math.PI / 2 };
        const walled = measureTown([...props, wall]);
        const pick = (all: typeof ways) =>
            all.find(({ from, to }) => from === 'start' && to === 'conduit');
        expect(pick(ways)?.obstacles).toBe(0);
        expect(pick(walled.ways)?.obstacles).toBe(1);
        expect(walled.cost).toBeGreaterThan(cost);
    },
    EXHAUSTIVE,
);
