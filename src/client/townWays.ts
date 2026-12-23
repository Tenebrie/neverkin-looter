import type { Ground } from '../sim/ground.ts';
import type { Vec2 } from '../sim/world.ts';

// Ways around what stands in town: counters, crates, tables. `Ground.route` only knows the decks, which is
// enough for who can be pushed around a corner, but not to get somewhere by a click.

/** How far apart the spots are that a way goes over, in metres. */
const STEP = 0.25;
/** Room to spare beside a body, so that it doesn't rub along everything. */
const SPARE = 0.05;
/** How far to stay away from what takes a player elsewhere, such as a portal. */
const BERTH = 0.25;
/** The most spots to look at, for a goal that can't be reached. */
const MOST_SPOTS = 60_000;
/** How much rather one walks a metre than stays a metre further from the goal. */
const EAGERNESS = 3;
/** How far ahead to look for a corner to cut, in spots. */
const LOOK_AHEAD = 24;
/** Wide enough for any town, and keeps the number of a spot small. */
const ROW = 4096;
const NEIGHBOURS = [-1, 0, 1].flatMap((x) =>
    [-1, 0, 1].flatMap((y) =>
        x === 0 && y === 0 ? [] : [{ by: y * ROW + x, far: Math.hypot(x, y) * STEP }],
    ),
);

const toSpot = ({ x, y }: Vec2) =>
    (Math.round(y / STEP) + ROW / 2) * ROW + Math.round(x / STEP) + ROW / 2;
const toPosition = (spot: number): Vec2 => ({
    x: ((spot % ROW) - ROW / 2) * STEP,
    y: (Math.floor(spot / ROW) - ROW / 2) * STEP,
});

/** Where to go, and from how far it counts as reached. */
export interface WayGoal {
    position: Vec2;
    reach: number;
}

/** What a spot is like: with room to spare, only just wide enough, or taken by something. */
export type SpotState = 'free' | 'tight' | 'taken';

export interface TownWays {
    /** The spots around a place, for the debug view. */
    look(around: Vec2, distance: number): { position: Vec2; state: SpotState }[];
    /** All of the way, for the debug view. */
    trace(from: Vec2, goal: WayGoal): Vec2[];
    /** Which way to walk now, with a length of 1 or none at the end, and how far it is. */
    find(from: Vec2, goal: WayGoal): { direction: Vec2; distance: number } | undefined;
}

function createTownWays(ground: Ground, radius: number): TownWays {
    const free = new Map<number, boolean>();
    const hasRoom = (position: Vec2, size: number) => {
        if (ground.isTouching(position, BERTH)) return false;
        const body = { position: { ...position }, velocity: { x: 0, y: 0 } };
        ground.confine(body, size);
        return Math.hypot(body.position.x - position.x, body.position.y - position.y) < 0.01;
    };
    const isFree = (spot: number) => {
        const known = free.get(spot) ?? hasRoom(toPosition(spot), radius + SPARE);
        free.set(spot, known);
        return known;
    };
    const isClear = (from: Vec2, to: Vec2) => {
        const [x, y] = [to.x - from.x, to.y - from.y];
        const steps = Math.ceil(Math.hypot(x, y) / STEP);
        for (let i = 1; i <= steps; i++) {
            const position = { x: from.x + (x * i) / steps, y: from.y + (y * i) / steps };
            if (!hasRoom(position, radius)) return false;
        }
        return true;
    };

    /** How far every spot is from the goal, as far as anyone has asked. */
    const measure = ({ position, reach }: WayGoal) => {
        const far = new Map<number, number>();
        let edge = new Set<number>();
        const around = Math.floor(reach / STEP);
        const middle = toSpot(position);
        for (let y = -around; y <= around; y++)
            for (let x = -around; x <= around; x++) {
                const spot = middle + y * ROW + x;
                const at = toPosition(spot);
                const left = Math.hypot(at.x - position.x, at.y - position.y);
                if (left > reach || !isFree(spot)) continue;
                far.set(spot, left * EAGERNESS);
                edge.add(spot);
            }
        /** Goes on until this spot is known, and a little further, as shorter ways may come later. */
        return (wanted: number): ReadonlyMap<number, number> => {
            let more = 0;
            while (edge.size > 0 && far.size < MOST_SPOTS && more < 8) {
                if (far.has(wanted)) more++;
                const next = new Set<number>();
                for (const spot of edge) {
                    const here = far.get(spot) ?? Infinity;
                    for (const { by, far: step } of NEIGHBOURS) {
                        const other = spot + by;
                        if (here + step >= (far.get(other) ?? Infinity) - 1e-6) continue;
                        if (!isFree(other)) continue;
                        far.set(other, here + step);
                        next.add(other);
                    }
                }
                edge = next;
            }
            return far;
        };
    };
    let last: { key: string; getFar: ReturnType<typeof measure> } | undefined;

    /** The free spot closest to a body, which may stand where there is no room to spare. */
    const findStart = (from: Vec2): number | undefined => {
        const middle = toSpot(from);
        let best: { spot: number; away: number } | undefined;
        for (let y = -3; y <= 3; y++)
            for (let x = -3; x <= 3; x++) {
                const spot = middle + y * ROW + x;
                const at = toPosition(spot);
                const away = Math.hypot(at.x - from.x, at.y - from.y);
                if (away < (best?.away ?? Infinity) && isFree(spot)) best = { spot, away };
            }
        return best?.spot;
    };

    const prepare = (from: Vec2, goal: WayGoal) => {
        const start = findStart(from);
        if (start === undefined) return undefined;
        const { x, y } = goal.position;
        const key = `${x},${y},${goal.reach}`;
        if (last?.key !== key) last = { key, getFar: measure(goal) };
        const far = last.getFar(start);
        const distance = far.get(start);
        return distance === undefined ? undefined : { start, far, distance };
    };
    /** The one after this on the way. Undefined at the end. */
    const findNext = (far: ReadonlyMap<number, number>, spot: number): number | undefined => {
        let next: number | undefined;
        for (const { by } of NEIGHBOURS)
            if ((far.get(spot + by) ?? Infinity) < (far.get(next ?? spot) ?? 0)) next = spot + by;
        return next;
    };
    const tight = new Map<number, boolean>();
    const isTight = (spot: number) => {
        const known = tight.get(spot) ?? hasRoom(toPosition(spot), radius);
        tight.set(spot, known);
        return known;
    };

    return {
        look(around, distance) {
            const spots: { position: Vec2; state: SpotState }[] = [];
            const [middle, far] = [toSpot(around), Math.floor(distance / STEP)];
            for (let y = -far; y <= far; y++)
                for (let x = -far; x <= far; x++) {
                    const spot = middle + y * ROW + x;
                    const position = toPosition(spot);
                    if (!ground.isOpen(position)) continue;
                    const state = isFree(spot) ? 'free' : isTight(spot) ? 'tight' : 'taken';
                    spots.push({ position, state });
                }
            return spots;
        },
        trace(from, goal) {
            const way = prepare(from, goal);
            const spots: Vec2[] = [];
            for (let spot = way?.start; way && spot !== undefined; spot = findNext(way.far, spot))
                spots.push(toPosition(spot));
            return spots;
        },
        find(from, goal) {
            const way = prepare(from, goal);
            if (!way) return undefined;
            const { start, far, distance } = way;

            // Down the way, to the furthest spot of it that one can walk to straight away.
            let [spot, aim] = [start, toPosition(start)];
            for (let i = 0; i < LOOK_AHEAD; i++) {
                const next = findNext(far, spot);
                if (next === undefined) break;
                spot = next;
                const at = toPosition(spot);
                if (isClear(from, at)) aim = at;
            }
            const [toX, toY] = [aim.x - from.x, aim.y - from.y];
            const length = Math.hypot(toX, toY);
            const direction =
                length < STEP / 2 ? { x: 0, y: 0 } : { x: toX / length, y: toY / length };
            return { direction, distance };
        },
    };
}

let known: { ground: Ground; radius: number; ways: TownWays } | undefined;
/** The ways of the town as it is now, which are kept until something in it changes. */
export function getTownWays(ground: Ground, radius: number): TownWays {
    if (known?.ground !== ground || known.radius !== radius)
        known = { ground, radius, ways: createTownWays(ground, radius) };
    return known.ways;
}
