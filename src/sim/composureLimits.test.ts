import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { loadReportedWorld } from '../server/reportLog.ts';
import { forgetTransientStates } from './affixes.ts';
import { buildUpTo, giveBuff, updateBuffs } from './buffs.ts';
import { getComposure } from './composure.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import type { World } from './world.ts';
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
        brittle: { ...body, heavy: true, stats: { fortitude: -1 } },
        moth: { ...body, heavy: true, stats: { fortitude: -1.5 } },
        walker: { ...body, moveSpeed: 5, acceleration: 100, team: 'players' },
    },
    skills: {},
    buffs: {
        thrown: { seconds: 1, stuns: true, builtUpBy: 'lifting' },
        lifting: { seconds: 8, maxStacks: 100 },
    },
};
const spawn = (kind: string, world = createWorld(1)) =>
    spawnActor(world, content, kind, { x: 0, y: 0 });
type Someone = ReturnType<typeof spawn>;
const wait = (actor: Someone, seconds: number) => {
    for (let tick = 0; tick < seconds * TICK_RATE; tick++) updateBuffs(content, actor);
};

it('resists many tiny hits as it does one hit of the same size', () => {
    // One stack of buildup in all, against someone who takes away all of it.
    const ox = spawn('ox');
    for (let hit = 0; hit < 100; hit++) buildUpTo(content, ox, 'thrown', 1, 0.01);
    expect(getComposure(content, ox, 'thrown')).toBeGreaterThan(99);
    expect(ox.buffs).not.toHaveProperty('thrown');
});

it('can still tell its composure with fortitude of -100%', () => {
    const brittle = spawn('brittle');
    // Its composure takes nothing here, once it is worn down.
    for (let i = 0; i < 3; i++) giveBuff(content, brittle, 'thrown', 1);
    wait(brittle, 2);
    giveBuff(content, brittle, 'thrown', 1);
    expect(getComposure(content, brittle, 'thrown')).not.toBeNaN();
});

it('wears down with less than -100% fortitude too', () => {
    const moth = spawn('moth');
    for (let i = 0; i < 20; i++) giveBuff(content, moth, 'thrown', 1);
    expect(moth.composure?.['thrown']?.by).toBeLessThan(0);
});

/** A world as a report before this commit has it, loaded as `--load` does. */
function load(change: (world: World) => void): World {
    const world = createWorld(1);
    change(world);
    const folder = mkdtempSync(join(tmpdir(), 'breaker-'));
    writeFileSync(join(folder, 'world.json'), JSON.stringify(world));
    writeFileSync(join(folder, 'report.json'), JSON.stringify({ format: 99 }));
    const loaded = loadReportedWorld(folder);
    // As the server does before anyone joins.
    forgetTransientStates(content, loaded);
    return loaded;
}

it('makes sense of the plain numbers that composure used to be', () => {
    const world = load((old) => {
        Object.assign(spawn('ox', old), { composure: { thrown: 0.5 } });
    });
    const [ox] = world.actors;
    if (!ox) throw new Error('Nobody there');
    wait(ox, 1);
    expect(getComposure(content, ox, 'thrown')).not.toBeNaN();
    // Someone heavy never flies at the first attempt.
    giveBuff(content, ox, 'thrown', 1);
    expect(ox.buffs).not.toHaveProperty('thrown');
});

it('lets someone move who had a buff that is gone since', async () => {
    const world = load((old) => {
        const walker = spawn('walker', old);
        walker.buffs = { thawingSlowly: { stacks: 1, ticksLeft: 60, source: 1 } };
    });
    const [walker] = world.actors;
    if (!walker) throw new Error('Nobody there');
    const errors: unknown[] = [];
    const host = { ...strictHost, onError: (error: unknown) => errors.push(error) };
    const simulation = createSimulation(content, world, host);
    const input = { move: { x: 1, y: 0 }, aim: { x: 5, y: 0 } };
    for (let i = 0; i < 180; i++) await simulation.step(new Map([[walker.id, input]]));
    expect({ x: walker.position.x > 1, errors: errors.length }).toEqual({ x: true, errors: 0 });
});
