import { describe, expect, it } from 'vitest';
import { strictHost } from '../../../../tests/support/host.ts';
import { BYSTANDER, createSmallFight } from '../../../../tests/support/smallFight.ts';
import { getMaxHealth } from '../../../sim/actorStats.ts';
import type { SimEvent } from '../../../sim/events.ts';
import type { Simulation } from '../../../sim/simulation.ts';
import { createSimulation } from '../../../sim/simulation.ts';
import type { Actor } from '../../../sim/world.ts';
import { createWorld, spawnActor } from '../../../sim/world.ts';
import { content } from '../../gameContent.ts';

type Seen = { tick: number; event: SimEvent };

/** A real rift with nobody in it but the diva, and these players, who are where they are put on her stage. */
function openCourt({
    level = 1,
    spots,
}: {
    level?: number;
    spots: readonly (readonly [number, number])[];
}) {
    const world = createWorld(1);
    world.auction = 'off';
    const simulation = createSimulation(content, world, strictHost);
    const heroes = spots.map(() => spawnActor(world, content, 'warden', { x: 0, y: 0 }));
    const [first] = heroes;
    if (!first) throw new Error('Nobody plays');
    simulation.interventions.openRift(first, level, { asked: 'wetfield' });
    const { boss } = world.rift ?? {};
    const diva = world.actors.find(({ id }) => id === boss?.id);
    if (!boss || !diva) throw new Error('Nobody there');
    world.actors = [...heroes, diva];
    for (const [index, [x, y]] of spots.entries())
        heroes[index]!.position = { x: boss.home.x + x, y: boss.home.y + y };
    return { world, simulation, diva, home: boss.home, heroes, hero: first };
}

async function play(simulation: Simulation, seconds: number, each: () => void): Promise<Seen[]> {
    const seen: Seen[] = [];
    for (let tick = 0; tick < seconds * 60; tick++) {
        each();
        for (const event of await simulation.step(new Map()))
            seen.push({ tick: simulation.world.tick, event });
    }
    return seen;
}

const blastsOf = (seen: Seen[]) =>
    seen.flatMap(({ tick, event }) =>
        event.type === 'explosion' && event.kind === 'fountainDiva' ? [{ tick, ...event }] : [],
    );
/** Keeps her at this share of her health. */
const hold = (diva: Actor, share: number) => {
    diva.health = getMaxHealth(content, diva) * share;
};

describe('the Fountain Diva on her stage', () => {
    for (const [name, share] of [
        ['verse', 1],
        ['chorus', 0.5],
    ] as const)
        it(`has nowhere on her stage where one can stand through the whole ${name}`, async () => {
            const safe: string[] = [];
            for (const spot of [
                [6, 2.3],
                [-6, 2.3],
                [10, 6.3],
                [6, -1.8],
                [-6, -1.8],
            ] as const) {
                const { world, simulation, diva, home, hero } = openCourt({ spots: [spot] });
                const full = hero.health;
                let lost = 0;
                const seen = await play(simulation, 45, () => {
                    // Only what she does herself.
                    world.actors = world.actors.filter(({ kind }) => kind !== 'browser');
                    hold(diva, share);
                    lost += full - hero.health;
                    hero.health = full;
                });
                expect(blastsOf(seen).length).toBeGreaterThan(5);
                const [x, y] = [hero.position.x - home.x, hero.position.y - home.y];
                expect(Math.hypot(x - spot[0], y - spot[1]), 'can stand there').toBeLessThan(0.05);
                if (lost === 0) safe.push(spot.join(' '));
            }
            expect(safe).toEqual([]);
        });

    it('brings friends who are as strong as the rift and the group, as those who split do', async () => {
        const measure = async (level: number, players: number) => {
            const spots = Array.from({ length: players }, (_, index) => [index - 2, 9] as const);
            const { world, simulation, diva, heroes } = openCourt({ level, spots });
            await play(simulation, 14, () => {
                for (const hero of heroes) hero.health = 1e6;
                hold(diva, 0.5);
            });
            const healthOf = (kind: string) => {
                const one = world.actors.find((actor) => actor.kind === kind);
                return one ? getMaxHealth(content, one) : 0;
            };
            return {
                boss: healthOf('fountainDiva'),
                loudspeaker: healthOf('loudspeaker'),
                browser: healthOf('browser'),
            };
        };
        const [alone, four, high] = [
            await measure(1, 1),
            await measure(1, 4),
            await measure(10, 1),
        ];
        const share = ({ boss, loudspeaker }: typeof alone) => (loudspeaker / boss).toFixed(2);
        expect([alone, four, high].map(share)).toEqual(['0.08', '0.08', '0.08']);
        expect(high.browser).toBeGreaterThan(alone.browser);
    });

    it('has the water come up out of the grates', async () => {
        const { world, simulation, diva, hero } = openCourt({ spots: [[0, 8]] });
        const seen = await play(simulation, 20, () => {
            hero.health = 1e6;
            hold(diva, 1);
        });
        const grates = (world.rift?.props ?? []).filter(({ kind }) => kind.startsWith('grate'));
        const blasts = blastsOf(seen).filter(({ variant }) => variant !== 'hem');
        expect(blasts.length).toBeGreaterThan(10);
        const off = blasts.map(({ position }) =>
            Math.min(
                ...grates.map((grate) =>
                    Math.hypot(grate.position.x - position.x, grate.position.y - position.y),
                ),
            ),
        );
        expect(Math.max(...off)).toBeLessThan(0.05);
    });

    it('takes her loudspeakers along when she dies', async () => {
        const { world, simulation, diva, hero } = openCourt({ spots: [[0, 8]] });
        const keep = () => void (hero.health = 1e6);
        await play(simulation, 20, () => {
            keep();
            hold(diva, 0.5);
        });
        const count = () => world.actors.filter(({ kind }) => kind === 'loudspeaker').length;
        expect(count()).toBe(3);
        simulation.interventions.kill(diva, hero);
        await play(simulation, 5, keep);
        expect(world.rift?.completedAt).toBeDefined();
        expect(count()).toBe(0);
    });

    for (const end of ['dies', 'breaks'] as const)
        it(`doesn’t have her song answered any more once she ${end} after the first answer`, async () => {
            const { run, spawn, control, events, simulation } = createSmallFight({
                actors: { pusher: { ...BYSTANDER, skills: ['bigPush'] } },
                skills: {
                    bigPush: {
                        ...{ windup: 0, recovery: 1, cooldown: 60, moveFactor: 0 },
                        area: { range: 30, arc: Math.PI * 2 },
                        execute(ctx) {
                            for (const one of ctx.targets())
                                if (one.kind === 'fountainDiva')
                                    ctx.push(one, { x: 0, y: 99 }, 0.1);
                        },
                    },
                },
            });
            const diva = spawn('fountainDiva', [0, 0]);
            const hero = spawn('pusher', [0, 8]);
            await run(0.1);
            diva.health = 1100;
            const count = (type: SimEvent['type']) =>
                events.filter(
                    (event) =>
                        event.type === type && 'kind' in event && event.kind === 'fountainDiva',
                ).length;
            expect(await run(30, () => count('telegraph') === 4)).toBe(true);
            await run(0.55);
            // The first of the four answers. Her skill's own code has just finished.
            expect(count('explosion')).toBe(1);
            if (end === 'dies') simulation.interventions.kill(diva, hero);
            else control(hero, () => ({ skill: 0 }));
            await run(0.1);
            if (end === 'dies') expect(diva.health).toBe(0);
            else expect(diva.buffs).toHaveProperty('broken');
            const heard = count('explosion');
            await run(3);
            expect(count('explosion') - heard).toBe(0);
        });

    it('shines on one player and then on another, if there are several', async () => {
        const spots = [
            [-6, 8],
            [-2, 8],
            [2, 8],
            [6, 8],
        ] as const;
        const { simulation, diva, heroes } = openCourt({ spots });
        const seen = await play(simulation, 100, () => {
            for (const hero of heroes) hero.health = 1e6;
            hold(diva, 0.2);
        });
        const stars = seen.flatMap(({ event }) =>
            event.type === 'telegraph' &&
            event.variant === 'spotlight' &&
            event.follow !== undefined
                ? [heroes.findIndex(({ id }) => id === event.follow)]
                : [],
        );
        expect(stars.length).toBeGreaterThan(15);
        const again = stars.filter((star, index) => index > 0 && star === stars[index - 1]);
        expect(again).toEqual([]);
    });
});
