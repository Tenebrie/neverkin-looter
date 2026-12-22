import { content as gameContent } from '../src/content/gameContent.ts';
import type { Content } from '../src/sim/content.ts';
import type { Placement } from '../src/sim/entities.ts';
import { createGround } from '../src/sim/ground.ts';
import type { Vec2 } from '../src/sim/world.ts';

// How comfortable the town is to walk around in: from every place that players go to, to every other.

/** A place that players go to, where they stand to use it. */
interface Stop {
    /** What it belongs to, if anything: it moves and turns along with that. */
    kind?: string;
    /** From the middle of that as it was made, before its scale, or in the world. */
    x: number;
    y: number;
    /** How often people come here. A way counts as often as both of its ends together. */
    visits: number;
}

const stops: Readonly<Record<string, Stop>> = {
    start: { x: 0, y: 0, visits: 1 },
    conduit: { kind: 'riftstone', x: 0, y: 3.25, visits: 5 },
    // Whoever comes back from a rift.
    arrival: { ...(gameContent.rift?.arrival ?? { x: 0, y: 0 }), visits: 4 },
    storage: { kind: 'luggageOffice', x: 0, y: 2.1, visits: 5 },
    workshop: { kind: 'workshopBench', x: 0, y: 2.1, visits: 4 },
    foodStall: { kind: 'marketStallFood', x: 0, y: 2.4, visits: 2 },
    partsStall: { kind: 'marketStallParts', x: 0, y: 2.4, visits: 3 },
    greensStall: { kind: 'marketStallGreens', x: 0, y: 2.4, visits: 2 },
    curioStall: { kind: 'curioStall', x: 0, y: 2.2, visits: 2 },
    tailor: { kind: 'tailorBarge', x: 4, y: -1.2, visits: 1 },
    innsmouth: { kind: 'innsmouth', x: -0.5, y: 3.6, visits: 1 },
    home: { kind: 'fireBarrel', x: 1.6, y: 0, visits: 1 },
};

/** Wide enough to pass by someone who stands in the way a little. */
const ROOM_TO_PASS = 0.4;
/** What walking around one obstacle costs, in metres. */
const OBSTACLE = 2;
/** How far in one gets into a gap before it counts as one to get stuck in. */
const TIGHT = 0.8;
const STEPS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => ({ x, y, far: Math.hypot(x, y) })));

export interface Way {
    from: string;
    to: string;
    straight: number;
    /** How far it is to walk. Infinite if there is no way that is wide enough. */
    walk: number;
    /** How many times something solid or the edge is in the way on the straight line. */
    obstacles: number;
    visits: number;
}

/** Walks every way. A larger `step` is faster and rougher. */
export function measureTown(props = gameContent.room.props ?? [], step = 0.25) {
    const content: Content = { ...gameContent, room: { ...gameContent.room, props } };
    const entities: readonly Placement[] = content.room.entities ?? [];
    const plainEntities = entities.map((entity, id) => ({ id, ...entity }));
    const ground = createGround(content, { rift: null, plainEntities });
    const players = Object.values(content.actors).filter(({ team }) => team === 'players');
    const radius = Math.max(...players.map((player) => player.radius)) + ROOM_TO_PASS;

    const isFree = (spot: Vec2, size = radius) => {
        const body = { position: { ...spot }, velocity: { x: 0, y: 0 } };
        ground.confine(body, size);
        return Math.hypot(body.position.x - spot.x, body.position.y - spot.y) < 0.01;
    };
    const free = new Map<string, boolean>();
    const isCellFree = (x: number, y: number) => {
        const key = `${x},${y}`;
        const known = free.get(key) ?? isFree({ x: x * step, y: y * step });
        free.set(key, known);
        return known;
    };

    const spots = Object.entries(stops).map(([name, { kind, x, y, visits }]) => {
        if (!kind) return { name, visits, position: { x, y } };
        const owner = [...props, ...entities].find((thing) => thing.kind === kind);
        if (!owner) throw new Error(`There is no ${kind} in town`);
        const [cos, sin] = [Math.cos(owner.turn ?? 0), Math.sin(owner.turn ?? 0)];
        const { position } = owner;
        const scale = 'scale' in owner ? (owner.scale ?? 1) : 1;
        return {
            ...{ name, visits },
            position: {
                x: position.x + (x * cos + y * sin) * scale,
                y: position.y + (y * cos - x * sin) * scale,
            },
        };
    });
    const cellOf = ({ x, y }: Vec2) => ({ x: Math.round(x / step), y: Math.round(y / step) });

    const walkFrom = (start: Vec2) => {
        const first = cellOf(start);
        const known = new Map([[`${first.x},${first.y}`, 0]]);
        let edge = [{ ...first, distance: 0 }];
        while (edge.length > 0) {
            const next: typeof edge = [];
            for (const cell of edge)
                for (const by of STEPS) {
                    const [x, y] = [cell.x + by.x, cell.y + by.y];
                    const distance = cell.distance + by.far * step;
                    const key = `${x},${y}`;
                    if (distance >= (known.get(key) ?? Infinity) - 1e-6) continue;
                    if (!isCellFree(x, y)) continue;
                    known.set(key, distance);
                    next.push({ x, y, distance });
                }
            edge = next;
        }
        return (to: Vec2) => {
            const { x, y } = cellOf(to);
            return known.get(`${x},${y}`) ?? Infinity;
        };
    };
    const countObstacles = (from: Vec2, to: Vec2) => {
        const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step);
        let [count, wasFree] = [0, true];
        for (let i = 1; i < steps; i++) {
            const at = (a: number, b: number) => Math.round((a + ((b - a) * i) / steps) / step);
            const isNowFree = isCellFree(at(from.x, to.x), at(from.y, to.y));
            if (wasFree && !isNowFree) count++;
            wasFree = isNowFree;
        }
        return count;
    };

    const ways = spots.flatMap((from, index): Way[] => {
        const walk = walkFrom(from.position);
        return spots.slice(index + 1).map((to) => ({
            ...{ from: from.name, to: to.name, visits: from.visits + to.visits },
            straight: Math.hypot(to.position.x - from.position.x, to.position.y - from.position.y),
            walk: walk(to.position),
            obstacles: countObstacles(from.position, to.position),
        }));
    });
    /** Places that one fits into, but only just, and so gets stuck in: one for each group of cells. */
    const tight: Vec2[] = [];
    const { width, height } = content.room;
    const around = Math.ceil(TIGHT / step);
    for (let x = Math.ceil(-width / 2 / step); x <= width / 2 / step; x++)
        for (let y = Math.ceil(-height / 2 / step); y <= height / 2 / step; y++) {
            const spot = { x: x * step, y: y * step };
            if (isCellFree(x, y) || !isFree(spot, radius - ROOM_TO_PASS)) continue;
            let isNearOpen = false;
            for (let dx = -around; dx <= around && !isNearOpen; dx++)
                for (let dy = -around; dy <= around && !isNearOpen; dy++)
                    isNearOpen = Math.hypot(dx, dy) * step <= TIGHT && isCellFree(x + dx, y + dy);
            const isKnown = tight.some((at) => Math.hypot(at.x - spot.x, at.y - spot.y) < 2);
            if (!isNearOpen && !isKnown) tight.push(spot);
        }
    const costOf = ({ walk, obstacles }: Way) => walk + obstacles * OBSTACLE;
    const visits = ways.reduce((sum, way) => sum + way.visits, 0);
    return {
        ways,
        /** The average way, in metres, with obstacles. Lower is better. */
        cost: ways.reduce((sum, way) => sum + costOf(way) * way.visits, 0) / visits,
        tight,
        /** Stops where there is no room to stand. */
        blocked: spots.filter(({ position }) => !isFree(position)).map(({ name }) => name),
    };
}

/** Prints the worst ways of the town as it is: `npm run town:paths`. */
if (import.meta.main) {
    const { ways, cost, blocked, tight } = measureTown();
    console.log(`The average way: ${cost.toFixed(2)} m, obstacles included`);
    if (blocked.length > 0) console.log(`No room to stand at: ${blocked.join(', ')}`);
    for (const { x, y } of tight) console.log(`Easy to get stuck at (${x}, ${y})`);
    const lost = ({ walk, straight, obstacles, visits }: Way) =>
        (walk - straight + obstacles * OBSTACLE) * visits;
    for (const way of ways.sort((a, b) => lost(b) - lost(a)).slice(0, 20)) {
        const { from, to, straight, walk, obstacles } = way;
        const numbers = `${walk.toFixed(1)} m instead of ${straight.toFixed(1)}`;
        console.log(`${`${from} - ${to}`.padEnd(28)} ${numbers}, ${obstacles} in the way`);
    }
}
