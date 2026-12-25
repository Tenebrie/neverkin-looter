import { expect, it } from 'vitest';
import { buildUpTo, giveBuff, takeBuff, updateBuffs } from './buffs.ts';
import { getComposure } from './composure.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { createWorld, spawnActor } from './world.ts';

const body = {
    team: 'monsters',
    ...{ radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 100, skills: [] },
} as const;
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {
        rat: body,
        ox: { ...body, heavy: true },
        frail: { ...body, heavy: true, stats: { fortitude: -0.9 } },
    },
    skills: {},
    buffs: {
        // Its buildup fades before composure does, as those of Dazed and Frozen do.
        dazed: { seconds: 0.6, stuns: true, builtUpBy: 'staggering' },
        staggering: { seconds: 2, maxStacks: 100 },
    },
};
const spawn = (kind: string) => spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
type Someone = ReturnType<typeof spawn>;
const wait = (actor: Someone, seconds: number) => {
    for (let tick = 0; tick < seconds * TICK_RATE; tick++) updateBuffs(content, actor);
};

it('is dazed by a full buildup, however many scratches have faded before', () => {
    const rat = spawn('rat');
    // Each shows one stack, which is long gone when the next one comes.
    for (let hit = 0; hit < 40; hit++) {
        buildUpTo(content, rat, 'dazed', 1, { amount: 0.1 });
        wait(rat, 2.5);
    }
    expect(rat.buffs).not.toHaveProperty('staggering');
    expect(getComposure(content, rat, 'dazed')).toBe(0);
    giveBuff(content, rat, 'dazed', 1);
    expect(rat.buffs).toHaveProperty('dazed');
});

it('owes nothing for a buildup that something else has used up', () => {
    const rat = spawn('rat');
    for (let hit = 0; hit < 40; hit++) {
        buildUpTo(content, rat, 'dazed', 1, { amount: 0.1 });
        takeBuff(rat, 'staggering');
    }
    giveBuff(content, rat, 'dazed', 1);
    expect(rat.buffs).toHaveProperty('dazed');
});

it.each(['rat', 'ox', 'frail'])('never takes less to daze again: %s', (kind) => {
    for (const amount of [7, 20, 35, 60, 100, 150, 400]) {
        const actor = spawn(kind);
        const hits: number[] = [];
        for (let round = 0; round < 40; round++) {
            let count = 0;
            while (!('dazed' in actor.buffs)) {
                buildUpTo(content, actor, 'dazed', 1, { amount });
                wait(actor, 0.2);
                if (++count > 5000) throw new Error('Immune for good');
            }
            hits.push(count);
            wait(actor, 0.8);
        }
        expect({ amount, hits }).toEqual({ amount, hits: [...hits].sort((a, b) => a - b) });
        expect(hits.at(-1), `${amount}`).toBeGreaterThan(hits[0] ?? NaN);
        wait(actor, 6 + (40 * 20) / 5 + 25);
        expect(actor).not.toHaveProperty('composure');
    }
});
