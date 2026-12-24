import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import type { Deck } from './decks.ts';
import { createDecks, EDGE } from './decks.ts';
import type { Ground } from './ground.ts';
import { createGround } from './ground.ts';
import { dashActor, dragActor, moveActor, slide } from './movement.ts';
import { turnBy } from './rectangles.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, Vec2 } from './world.ts';
import { createWorld, populateRoom, spawnActor } from './world.ts';

const QUARTER = Math.PI / 2;

const deck = (x: number, y: number, width: number, depth: number, turn = 0): Deck => ({
    position: { x, y },
    width,
    depth,
    turn,
    surface: 'wood',
});

/**
 * Two decks 2 apart with a gangplank between them, a third one to the south of the second that is
 * turned and only reached from it, and one that nothing leads to.
 */
const decks = [
    deck(0, 0, 10, 10),
    deck(12, 0, 10, 10),
    deck(6, 0, 4.4, 1.4),
    deck(12, 12, 10, 10, 0.1),
    deck(12, 6, 4.4, 1.4, QUARTER),
    deck(-20, 0, 4, 4),
];

const walker = {
    team: 'players' as const,
    radius: 0.5,
    moveSpeed: 6,
    acceleration: 200,
    maxHealth: 10,
    skills: [],
};
const createContent = (room: Partial<Content['room']> = {}): Content => ({
    room: { width: 60, height: 40, decks, ...room },
    actors: {
        walker,
        giant: { ...walker, team: 'monsters', radius: 1.2 },
        statue: { ...walker, team: 'monsters', fixed: true },
    },
    props: {
        house: { solid: { width: 4, depth: 2 } },
        turnedHouse: {
            solid: { width: 4, depth: 2 },
            model: { name: 'statue', color: 0, turn: QUARTER },
        },
        rock: { solid: 1 },
    },
    entities: { rock: { solid: 1 }, sign: {} },
    items: { boots: { name: 'Boots', icon: '', shape: ['#'], slot: 'feet' } as never },
    skills: {},
});
const content = createContent();
const createTown = (room?: Partial<Content['room']>) =>
    createGround(createContent(room), { rift: null, plainEntities: [] });
const town = createTown();

const spawn = (position: Vec2, kind = 'walker') =>
    spawnActor(createWorld(), content, kind, position);

/** Whether someone stands on a deck, worked out in another way than the game does. */
const isDry = ({ x, y }: Vec2) =>
    decks.some(({ position, width, depth, turn = 0 }) => {
        const from = turnBy({ x: x - position.x, y: y - position.y }, -turn);
        return Math.abs(from.x) <= width / 2 && Math.abs(from.y) <= depth / 2;
    });

function walk(actor: Actor, move: Vec2, ticks: number, ground: Ground = town) {
    for (let i = 0; i < ticks; i++) moveActor(actor, move, walker, ground);
}

describe('decks in the sea', () => {
    it('stop whoever walks off, with their feet on the deck', () => {
        const actor = spawn({ x: 0, y: 0 });
        walk(actor, { x: 0, y: 1 }, 120);
        expect(actor.position.x).toBeCloseTo(0);
        expect(actor.position.y).toBeCloseTo(5 - EDGE);
        expect(actor.velocity.y).toBeCloseTo(0);
    });

    it('let one slide along an edge at the full speed of that direction', () => {
        const actor = spawn({ x: -4, y: 4 });
        walk(actor, { x: Math.SQRT1_2, y: Math.SQRT1_2 }, 60);
        const { x } = actor.position;
        walk(actor, { x: Math.SQRT1_2, y: Math.SQRT1_2 }, 30);
        expect(actor.position.x - x).toBeCloseTo((6 * Math.SQRT1_2) / 2, 5);
        expect(actor.position.y).toBeCloseTo(5 - EDGE);
    });

    it('let one slide along the edge of a turned one', () => {
        const actor = spawn({ x: 10, y: 14 });
        walk(actor, { x: 0, y: 1 }, 40);
        const before = { ...actor.position };
        walk(actor, { x: 1, y: 0 }, 30);
        // Counterclockwise as seen from above, so its south edge rises towards the east.
        expect(actor.position.x).toBeGreaterThan(before.x + 2);
        expect(actor.position.y).toBeLessThan(before.y - 0.2);
        expect(isDry(actor.position)).toBe(true);
    });

    it('let everyone over a gangplank without slowing down, however wide they are', () => {
        for (const kind of ['walker', 'giant']) {
            for (const y of [-0.4, 0, 0.4]) {
                const actor = spawn({ x: 0, y }, kind);
                const def = content.actors[kind];
                if (!def) throw new Error('No such actor');
                for (let i = 0; i < 120; i++) moveActor(actor, { x: 1, y: 0 }, def, town);
                // Two seconds, less the first ticks in which it gets going.
                expect(actor.position.x).toBeGreaterThan(11.8);
                expect(actor.position.y).toBeCloseTo(y);
            }
        }
    });

    it('do not catch those who walk past the end of a gangplank', () => {
        const actor = spawn({ x: 4.5, y: -4 });
        walk(actor, { x: 0, y: 1 }, 80);
        expect(actor.position.y).toBeGreaterThan(3.7);
    });

    it('hold those who dash, are thrown or appear in the sea', () => {
        const directions = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);
        for (const start of [
            { x: 4, y: 3 },
            { x: 6, y: 0 },
            { x: 12, y: 6 },
            { x: 15, y: 15 },
        ]) {
            for (const angle of directions) {
                const dashing = spawn(start);
                dashing.facing = angle;
                const thrown = spawn(start);
                const [x, y] = [Math.cos(angle) * 300, Math.sin(angle) * 300];
                for (let i = 0; i < 20; i++) {
                    dashActor(dashing, { heading: angle, speed: 40 }, walker, town);
                    dragActor(thrown, { velocity: { x, y }, ticksLeft: 5 }, walker, town);
                    expect(isDry(dashing.position)).toBe(true);
                    expect(isDry(thrown.position)).toBe(true);
                }
                const spot = town.findSpot({ x: start.x + x, y: start.y + y }, 0.5);
                expect(isDry(spot)).toBe(true);
            }
        }
    });

    it('do not let a throw cross the water', () => {
        const body = { position: { x: 0, y: 3 }, velocity: { x: 0, y: 0 } };
        slide(body, { x: 12, y: 0 }, 1.2, town);
        expect(body.position.x).toBeCloseTo(5 - EDGE);
    });
});

describe('ways between decks', () => {
    it('lead over the gangplanks, and end where they should', () => {
        const actor = spawn({ x: -4, y: -4 });
        const goal = { x: 15, y: 15 };
        const { distance, direct } = town.route(actor.position, goal, 0.5) ?? {};
        expect(direct).toBe(false);
        expect(distance).toBeGreaterThan(27);
        expect(distance).toBeLessThan(34);
        let ticks = 0;
        while (Math.hypot(goal.x - actor.position.x, goal.y - actor.position.y) > 0.3) {
            const route = town.route(actor.position, goal, 0.5);
            if (!route || ++ticks > 400) throw new Error('Never got there');
            moveActor(actor, route.direction, walker, town);
        }
        // No detours: about as long as it said, at 6 per second.
        expect(ticks / 60).toBeLessThan(((distance ?? 0) / 6) * 1.1);
    });

    it('are straight on one deck, and straight over a gangplank that is in line', () => {
        const { direction, distance, direct } =
            town.route({ x: 0, y: 0 }, { x: 3, y: 4 }, 0.5) ?? {};
        expect(direction?.x).toBeCloseTo(0.6);
        expect(direction?.y).toBeCloseTo(0.8);
        expect([distance, direct]).toEqual([5, true]);
        expect(town.route({ x: 0, y: 0 }, { x: 12, y: 0 }, 0.5)?.direct).toBe(true);
        expect(town.route({ x: 0, y: 3 }, { x: 12, y: 3 }, 0.5)?.direct).toBe(false);
    });

    it('do not exist to a deck that nothing leads to', () => {
        expect(town.route({ x: 0, y: 0 }, { x: -20, y: 0 }, 0.5)).toBeUndefined();
        expect(createDecks(decks).findWay({ x: -20, y: 1 }, { x: -20, y: 0 })?.direct).toBe(true);
    });
});

describe('solid rectangles', () => {
    const standing = (kind: string, turn?: number) =>
        createTown({
            decks: [deck(0, 0, 20, 20)],
            props: [{ kind, position: { x: 0, y: 0 }, ...(turn !== undefined && { turn }) }],
        });
    const pushedFrom = (ground: Ground, position: Vec2) => {
        const body = { position: { ...position }, velocity: { x: 0, y: 0 } };
        ground.confine(body, 0.5);
        return body.position;
    };

    it('keep bodies out on every side', () => {
        const ground = standing('house');
        expect(pushedFrom(ground, { x: 2.2, y: 0 }).x).toBeCloseTo(2.5);
        expect(pushedFrom(ground, { x: 0, y: -1.1 }).y).toBeCloseTo(-1.5);
        expect(pushedFrom(ground, { x: 0, y: 1.6 })).toEqual({ x: 0, y: 1.6 });
    });

    it('follow the turn of the prop and of its model', () => {
        for (const ground of [standing('house', QUARTER), standing('turnedHouse')]) {
            expect(pushedFrom(ground, { x: 1.2, y: 0 }).x).toBeCloseTo(1.5);
            expect(pushedFrom(ground, { x: 0, y: 2.2 }).y).toBeCloseTo(2.5);
        }
        expect(pushedFrom(standing('turnedHouse', QUARTER), { x: 2.2, y: 0 }).x).toBeCloseTo(2.5);
    });

    it('let whoever is inside out, but not into the sea', () => {
        // Along the north edge, with its middle closer to the sea than to the deck.
        const ground = createTown({
            decks: [deck(0, 0, 20, 20)],
            props: [{ kind: 'house', position: { x: 0, y: -9 } }],
        });
        expect(ground.findSpot({ x: 0, y: -9.4 }, 0.5).y).toBeCloseTo(-7.5);
    });

    it('stop those who walk into one, and let them slide along it', () => {
        const ground = standing('house', 0.3);
        const actor = spawn({ x: 0.3, y: 5 });
        walk(actor, { x: 0, y: -1 }, 300, ground);
        // It slid off to the side and went on to the north.
        expect(actor.position.y).toBeCloseTo(-10 + EDGE);
    });
});

describe('places with room', () => {
    it('are found next to what stands at the edge', () => {
        const ground = createTown({
            decks: [deck(0, 0, 20, 20)],
            props: [{ kind: 'rock', position: { x: 0, y: -9.5 } }],
        });
        const spot = ground.findSpot({ x: 0, y: -30 }, 0.5);
        expect(Math.hypot(spot.x, spot.y + 9.5)).toBeGreaterThan(1.498);
        expect(Math.hypot(spot.x, spot.y + 9.5)).toBeLessThan(2.5);
    });

    it('are where they were asked for if there is room', () => {
        expect(town.findSpot({ x: 1, y: 2 }, 0.5)).toEqual({ x: 1, y: 2 });
    });
});

describe('a town that has changed', () => {
    const setup = () => {
        const world = createWorld(1);
        return { world, simulation: createSimulation(content, world, strictHost) };
    };
    const sea = { x: 6, y: 4 };

    it('lays what a save holds at places in the sea on a deck, and loses none of it', () => {
        const { world, simulation } = setup();
        const item = { kind: 'boots' };
        const places = [sea, { x: 1, y: 1 }, { x: 1000, y: -1000 }, sea];
        const left = simulation.restoreWorld({
            ...{ openRiftLevel: 1, discovered: [] },
            drops: places.map(({ x, y }) => ({ item, x, y })),
        });
        expect(left).toEqual([]);
        expect(world.drops).toHaveLength(4);
        expect(world.drops.every(({ position }) => isDry(position))).toBe(true);
        expect(world.drops[1]?.position).toEqual({ x: 1, y: 1 });
    });

    it('lets players who left in the sea go on from a deck', () => {
        const { world, simulation } = setup();
        const { id } = spawnActor(world, content, 'walker', sea);
        const absence = simulation.removeActor(id);
        if (!absence) throw new Error('Nobody left');
        const back = spawnActor(world, content, 'walker', { x: 0, y: 0 });
        simulation.resume(back, absence);
        expect(back.position.x).toBeCloseTo(5 - EDGE);
        expect(back.position.y).toBeCloseTo(4);
    });

    it('brings everything in a kept world ashore, and leaves the rest where it is', () => {
        const { world, simulation } = setup();
        const wet = spawnActor(world, content, 'statue', sea);
        const dry = spawnActor(world, content, 'statue', { x: 2, y: 2 });
        world.plainEntities = [{ id: 90, kind: 'sign', position: { ...sea } }];
        const boots = { id: 91, kind: 'boots' };
        const lying = { id: 91, item: boots, position: { ...sea }, from: sea, droppedAt: 0 };
        world.drops = [lying];
        simulation.interventions.bringAshore();
        const all = [wet, ...world.plainEntities, ...world.drops];
        expect(all.map(({ position }) => isDry(position))).toEqual([true, true, true]);
        expect(dry.position).toEqual({ x: 2, y: 2 });
    });

    it('sends nobody into the sea', () => {
        const { world, simulation } = setup();
        const actor = spawnActor(world, content, 'walker', { x: 0, y: 0 });
        expect(simulation.interventions.send(actor, sea)).toBe(true);
        expect(isDry(actor.position)).toBe(true);
        expect(simulation.interventions.send(actor, { x: 400, y: 0 })).toBe(false);
        const unit = simulation.interventions.spawnUnit('walker', 9, { x: 9, y: 4 }, actor);
        expect(unit.every(({ position }) => isDry(position))).toBe(true);
    });
});

it('turns whoever is placed with a turn as it turns props', () => {
    const world = createWorld();
    const position = { x: 0, y: 0 };
    populateRoom(
        world,
        createContent({
            actors: [
                { kind: 'statue', position, turn: 0 },
                { kind: 'statue', position, turn: QUARTER },
            ],
            entities: [{ kind: 'sign', position, turn: 0.5 }],
        }),
    );
    // South, and east.
    const [south, east] = world.actors.map(({ facing }) => facing);
    expect(south).toBeCloseTo(QUARTER);
    expect(east).toBeCloseTo(0);
    expect(world.plainEntities[0]?.turn).toBe(0.5);
});
