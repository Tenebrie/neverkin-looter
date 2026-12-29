import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { isInside, isOpen, isWater } from '../sim/dungeon.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, ActorInput, Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

/** A cell of a rift, and one next to it on the way to something. */
interface Edge {
    from: Vec2;
    /** Which way it is, with a length of 1. */
    ahead: Vec2;
}

/** Wetfield without anyone in it but a hero who can't be beaten. */
function enter(seed = 1) {
    const world = createWorld(seed);
    world.auction = 'off';
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'player', { x: 0, y: 0 });
    simulation.interventions.openRift(hero, 1, { asked: 'wetfield' });
    const dungeon = world.rift?.dungeon;
    if (!dungeon) throw new Error('No rift');
    for (const { id, position } of [...world.actors])
        if (id !== hero.id && isInside(dungeon, position)) simulation.interventions.dismiss(id);
    const { origin, cell, rows } = dungeon;
    const centerOf = (column: number, row: number): Vec2 => ({
        x: origin.x + (column + 0.5) * cell,
        y: origin.y + (row + 0.5) * cell,
    });
    /** Every place with this many free cells in a row, and then a cell like this. */
    const listEdges = (free: number, isIt: (value: string | undefined) => boolean): Edge[] =>
        rows.flatMap((line, row) =>
            [...line].flatMap((_, column) =>
                [
                    { x: 1, y: 0 },
                    { x: -1, y: 0 },
                    { x: 0, y: 1 },
                    { x: 0, y: -1 },
                ].flatMap((ahead) => {
                    const at = (steps: number) =>
                        rows[row + ahead.y * steps]?.[column + ahead.x * steps];
                    const isFree = Array.from({ length: free }, (_value, step) => at(step)).every(
                        (value) => value === '.',
                    );
                    return isFree && isIt(at(free)) ? [{ from: centerOf(column, row), ahead }] : [];
                }),
            ),
        );
    const step = (acting: ReadonlyMap<number, Partial<ActorInput>>) =>
        simulation.step(
            new Map(
                [...acting].map(([id, input]) => [
                    id,
                    { move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, ...input },
                ]),
            ),
        );
    const put = (actor: Actor, { x, y }: Vec2) => {
        actor.position = { x, y };
        actor.velocity = { x: 0, y: 0 };
    };
    return { world, simulation, hero, dungeon, listEdges, step, put };
}

const along = ({ from, ahead }: Edge, by: number): Vec2 => ({
    x: from.x + ahead.x * by,
    y: from.y + ahead.y * by,
});

/** A few of a list, from all over it. */
const sample = <T>(list: readonly T[], count: number): T[] =>
    Array.from({ length: count }, (_, i) => list[Math.floor((i * list.length) / count)]).filter(
        (one) => one !== undefined,
    );

it.each([
    { what: 'trolleys and other furniture', isIt: (value?: string) => value === 'x' },
    { what: 'the railing of a pool', isIt: isWater },
])('a Stray falls over at $what, and whoever is in it lands on the floor', async ({ isIt }) => {
    const { world, simulation, hero, dungeon, listEdges, step, put } = enter();
    const edges = sample(listEdges(4, isIt), 8);
    expect(edges.length).toBeGreaterThan(4);
    let carried = 0;
    for (const edge of edges) {
        hero.health = 1e6;
        put(hero, along(edge, 3));
        const cart = spawnActor(world, content, 'stray', edge.from);
        cart.facing = Math.atan2(edge.ahead.y, edge.ahead.x);
        let hasFallen = false;
        let wasCarried = false;
        for (let tick = 0; tick < 150; tick++) {
            await step(
                new Map([
                    [cart.id, { aim: along(edge, 20), ...(tick === 0 && { skill: 1 }) }],
                    [hero.id, { aim: edge.from }],
                ]),
            );
            wasCarried ||= hero.carriedBy !== undefined;
            hasFallen ||= 'toppled' in cart.buffs;
            for (const { position } of [hero, cart]) expect(isOpen(dungeon, position)).toBe(true);
        }
        // Its middle stops before the last cell, whose edge is 7 away.
        const rolled =
            (cart.position.x - edge.from.x) * edge.ahead.x +
            (cart.position.y - edge.from.y) * edge.ahead.y;
        expect(hasFallen).toBe(true);
        expect(rolled).toBeLessThan(7);
        carried += Number(wasCarried);
        simulation.interventions.dismiss(cart.id);
    }
    // Some have a mannequin or a planter in the way before that.
    expect(carried).toBeGreaterThan(edges.length / 2);
});

it('a tin stops at a railing, and stays on the floor', async () => {
    const { world, simulation, hero, dungeon, listEdges, step, put } = enter();
    const edges = sample(listEdges(1, isWater), 12);
    expect(edges.length).toBe(12);
    for (const edge of edges) {
        const machine = spawnActor(world, content, 'vendling', edge.from, {
            buffs: { askedFor: 1 },
        });
        machine.facing = Math.atan2(edge.ahead.y, edge.ahead.x);
        put(hero, along(edge, -1));
        put(hero, dungeon.entrance);
        const landings: Vec2[] = [];
        for (let tick = 0; tick < 150; tick++) {
            const events = await step(
                new Map([
                    [machine.id, { aim: along(edge, 9), ...(tick === 0 && { skill: 1 }) }],
                    [hero.id, {}],
                ]),
            );
            for (const event of events)
                if (event.type === 'telegraph') landings.push(event.position);
        }
        const tins = world.plainEntities.filter(({ kind }) => kind === 'tin');
        expect(tins).toHaveLength(1);
        expect(landings).toHaveLength(1);
        for (const { x, y } of [...tins.map(({ position }) => position), ...landings]) {
            expect(isOpen(dungeon, { x, y })).toBe(true);
            // Where it is seen to roll is where it lies, on this side.
            const ahead = (x - edge.from.x) * edge.ahead.x + (y - edge.from.y) * edge.ahead.y;
            expect(ahead).toBeLessThan(1.2);
        }
        simulation.interventions.dismiss(machine.id);
        world.plainEntities = world.plainEntities.filter(({ kind }) => kind !== 'tin');
    }
});

it.each([
    { how: 'shoots across water without going anywhere', width: 4, walks: false },
    {
        how: 'goes around water for someone who is too far away on the other side',
        width: 10,
        walks: true,
    },
])('a Vendling $how', async ({ width, walks }) => {
    const { world, hero, dungeon, listEdges, step, put } = enter();
    const [edge] = listEdges(1, isWater).filter(
        (one) =>
            Array.from({ length: width / 2 }, (_, cell) => along(one, (cell + 1) * 2)).every(
                (spot) => !isOpen(dungeon, spot),
            ) && isOpen(dungeon, along(one, width + 2)),
    );
    if (!edge) throw new Error('No pool as wide as that');
    hero.health = 1e6;
    put(hero, along(edge, width + 2));
    const machine = spawnActor(world, content, 'vendling', edge.from);
    let seconds = 0;
    for (; seconds < 20 && hero.health === 1e6; seconds += 1 / 60)
        await step(new Map([[hero.id, {}]]));
    expect(hero.health).toBeLessThan(1e6);
    const { x, y } = machine.position;
    expect(Math.hypot(x - edge.from.x, y - edge.from.y) > 1).toBe(walks);
    if (!walks) expect(seconds).toBeLessThan(3);
});

it('nobody ends up in water, in a wall or in the furniture, whoever pushes and carries them', async () => {
    let wasCarried = false;
    for (const seed of [2, 5, 7]) {
        const { world, hero, dungeon, listEdges, step, put } = enter(seed);
        const [edge] = sample(listEdges(3, isWater), 3).slice(1);
        if (!edge) throw new Error('No pool');
        put(hero, edge.from);
        for (const kind of ['stray', 'stray', 'browser', 'browser', 'vendling', 'floorModel'])
            spawnActor(world, content, kind, along(edge, 1));
        const { origin, cell, rows } = dungeon;
        // Round pillars leave the corners of their cells free.
        const isFloor = ({ x, y }: Vec2) =>
            '.o'.includes(
                rows[Math.floor((y - origin.y) / cell)]?.[Math.floor((x - origin.x) / cell)] ?? '#',
            );
        for (let tick = 0; tick < 60 * 25; tick++) {
            hero.health = 1e6;
            const angle = tick / 90;
            const aim = {
                x: hero.position.x + Math.cos(angle),
                y: hero.position.y + Math.sin(angle),
            };
            const move = tick % 300 < 220 ? { x: Math.cos(angle), y: Math.sin(angle) } : undefined;
            await step(new Map([[hero.id, { aim, ...(move && { move }) }]]));
            wasCarried ||= hero.carriedBy !== undefined;
            for (const { kind, position } of world.actors) {
                if (!isInside(dungeon, position)) continue;
                expect(isFloor(position), `${kind} at ${tick} in ${seed}`).toBe(true);
            }
            for (const { kind, position } of world.plainEntities)
                if (kind === 'tin') expect(isFloor(position)).toBe(true);
        }
    }
    expect(wasCarried).toBe(true);
});
