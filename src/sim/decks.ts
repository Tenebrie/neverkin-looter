import type { Outline, Rectangle } from './rectangles.ts';
import { toLocal, toOutline, toWorld } from './rectangles.ts';
import type { Surface } from './surfaces.ts';
import type { Vec2 } from './world.ts';

/**
 * A deck in the sea, or a gangplank between two. One can walk from one to another where they overlap
 * by clearly more than twice `EDGE`.
 */
export interface Deck extends Rectangle {
    surface: Surface;
}

/**
 * How far from the edge of a deck the middle of a body stays, whatever its size: its feet are on the
 * deck, and wide bodies lean over the edge, so that gangplanks can be narrow.
 */
export const EDGE = 0.3;
/** What rounding may do to someone who stands right at the edge. */
const ROUNDING = 1e-6;

type Piece = readonly [from: number, to: number];

/** A place where one gets from one deck to another. */
interface Door {
    position: Vec2;
    decks: readonly number[];
}

/** The way over the decks from one place to another. */
export interface DeckWay {
    /** Where to head first, in a straight line over decks. */
    next: Vec2;
    distance: number;
    /** Whether `next` is the end of the way. */
    direct: boolean;
}

const measure = (from: Vec2, to: Vec2) => {
    const x = to.x - from.x;
    const y = to.y - from.y;
    return Math.sqrt(x * x + y * y);
};

/** The corners of an outline, in order. */
const cornersOf = (outline: Outline): Vec2[] => {
    const { halfWidth: x, halfDepth: y } = outline;
    return [
        { x: -x, y: -y },
        { x, y: -y },
        { x, y },
        { x: -x, y },
    ].map((corner) => toWorld(outline, corner));
};

/** The middle of what two outlines share. Undefined if nothing. */
function findShared(one: Outline, other: Outline): Vec2 | undefined {
    // Cuts one down by each side of the other.
    let shape = cornersOf(one).map((corner) => toLocal(other, corner));
    for (const [axis, limit] of [
        ['x', other.halfWidth],
        ['y', other.halfDepth],
    ] as const) {
        for (const side of [1, -1]) {
            const within = (point: Vec2) => limit - point[axis] * side;
            shape = shape.flatMap((point, index) => {
                const next = shape[(index + 1) % shape.length] ?? point;
                const [here, there] = [within(point), within(next)];
                const part = here / (here - there);
                const cut = {
                    x: point.x + (next.x - point.x) * part,
                    y: point.y + (next.y - point.y) * part,
                };
                return [...(here >= 0 ? [point] : []), ...(here >= 0 !== there >= 0 ? [cut] : [])];
            });
        }
    }
    if (shape.length === 0) return undefined;
    const sum = shape.reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y }));
    return toWorld(other, { x: sum.x / shape.length, y: sum.y / shape.length });
}

/** What part of a straight line, from 0 to 1, lies within an outline. */
function findPiece(outline: Outline, from: Vec2, to: Vec2): Piece | undefined {
    const [a, b] = [toLocal(outline, from), toLocal(outline, to)];
    let [start, end] = [0, 1];
    for (const [at, by, half] of [
        [a.x, b.x - a.x, outline.halfWidth + ROUNDING],
        [a.y, b.y - a.y, outline.halfDepth + ROUNDING],
    ] as const) {
        if (by === 0) {
            if (Math.abs(at) > half) return undefined;
            continue;
        }
        const [one, other] = [(-half - at) / by, (half - at) / by];
        start = Math.max(start, Math.min(one, other));
        end = Math.min(end, Math.max(one, other));
    }
    return start <= end ? [start, end] : undefined;
}

/** Where one can walk among decks in the sea, and how to get from one to another. */
export function createDecks(defs: readonly Deck[]) {
    const decks = defs.map((deck) => toOutline(deck, EDGE));

    const isOn = ({ x, y, cos, sin, halfWidth, halfDepth }: Outline, place: Vec2) => {
        // As `toLocal`, without making anything, because everyone asks this many times per tick.
        const [toX, toY] = [place.x - x, place.y - y];
        return (
            Math.abs(toX * cos - toY * sin) <= halfWidth + ROUNDING &&
            Math.abs(toX * sin + toY * cos) <= halfDepth + ROUNDING
        );
    };
    const contains = (place: Vec2) => {
        for (const deck of decks) if (isOn(deck, place)) return true;
        return false;
    };
    /** The place itself, or the closest one on a deck. */
    const findClosest = (place: Vec2): Vec2 => {
        if (contains(place)) return place;
        let best = place;
        let closest = Infinity;
        for (const deck of decks) {
            const { halfWidth, halfDepth } = deck;
            const { x, y } = toLocal(deck, place);
            const inside = {
                x: Math.min(Math.max(x, -halfWidth), halfWidth),
                y: Math.min(Math.max(y, -halfDepth), halfDepth),
            };
            const distance = measure({ x, y }, inside);
            if (distance >= closest) continue;
            closest = distance;
            best = toWorld(deck, inside);
        }
        return best;
    };

    const doors = decks.flatMap((one, index) =>
        decks.slice(index + 1).flatMap((other, offset): Door[] => {
            const position = findShared(one, other);
            return position ? [{ position, decks: [index, index + 1 + offset] }] : [];
        }),
    );
    /** How far it is from each door to each other one, and the door to take first. */
    const between = doors.map((from, start) =>
        doors.map((to, end) => {
            const isNext = from.decks.some((deck) => to.decks.includes(deck));
            return {
                distance:
                    start === end ? 0 : isNext ? measure(from.position, to.position) : Infinity,
                first: end,
            };
        }),
    );
    for (const [middle, onwards] of between.entries()) {
        for (const row of between) {
            const there = row[middle];
            if (!there) continue;
            for (const [end, known] of row.entries()) {
                const distance = there.distance + (onwards[end]?.distance ?? Infinity);
                if (distance < known.distance) row[end] = { distance, first: there.first };
            }
        }
    }

    /** Whether the straight line between two places stays on decks. */
    const isClear = (from: Vec2, to: Vec2): boolean => {
        const pieces = decks
            .flatMap((deck) => {
                const piece = findPiece(deck, from, to);
                return piece ? [piece] : [];
            })
            .sort((a, b) => a[0] - b[0]);
        let reached = 0;
        for (const [start, end] of pieces) {
            if (start > reached + ROUNDING) return false;
            reached = Math.max(reached, end);
        }
        return pieces.length > 0 && reached >= 1 - ROUNDING;
    };

    const doorsFrom = (place: Vec2) =>
        doors.flatMap((door, index) =>
            door.decks.some((deck) => decks[deck] && isOn(decks[deck], place))
                ? [{ index, distance: measure(place, door.position) }]
                : [],
        );

    return {
        contains,
        findClosest,

        /** Undefined if no gangplank leads there. What stands in the way isn't looked at. */
        findWay(from: Vec2, to: Vec2): DeckWay | undefined {
            const [start, end] = [findClosest(from), findClosest(to)];
            if (isClear(start, end)) return { next: to, distance: measure(from, to), direct: true };
            let best: { distance: number; first: number; last: number } | undefined;
            const arrivals = doorsFrom(end);
            for (const first of doorsFrom(start)) {
                for (const last of arrivals) {
                    const along = between[first.index]?.[last.index]?.distance ?? Infinity;
                    const distance = first.distance + along + last.distance;
                    if (distance < (best?.distance ?? Infinity))
                        best = { distance, first: first.index, last: last.index };
                }
            }
            if (!best) return undefined;
            // Cut corners by heading for the furthest door that is in direct reach.
            let next = doors[best.first]?.position ?? end;
            for (let at = best.first; at !== best.last;) {
                at = between[at]?.[best.last]?.first ?? best.last;
                const { position } = doors[at] ?? {};
                if (position && isClear(start, position)) next = position;
            }
            return { next, distance: best.distance, direct: false };
        },
    };
}

export type Decks = ReturnType<typeof createDecks>;
