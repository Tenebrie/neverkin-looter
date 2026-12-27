import { expect, it } from 'vitest';
import { places } from '../src/content/allPlaces.ts';
import type { PlaceDef } from '../src/content/definePlace.ts';
import { content } from '../src/content/gameContent.ts';
import { carveRoom } from '../src/sim/dungeon.ts';
import type { EntityDef, Prop, PropDef } from '../src/sim/entities.ts';
import { getScale, getTurn } from '../src/sim/entities.ts';
import type { Ground } from '../src/sim/ground.ts';
import { createGround } from '../src/sim/ground.ts';
import { turnBy } from '../src/sim/rectangles.ts';
import type { RoomPlan } from '../src/sim/roomPlan.ts';
import { mirrorRoom, turnRoom } from '../src/sim/roomPlan.ts';
import type { Vec2 } from '../src/sim/world.ts';
import { readPaintedMesh } from './glbMesh.ts';

// Compares what holds people up with what they see there: the outlines of models, as high as legs are.

/** How far the two may be apart, in metres. As much as the radius of a person, so that nobody would fit in between. */
const TOLERANCE = 0.5;
const LEGS = { from: 0.25, to: 1.2 };
/** How closely to look for the edges of what is solid. */
const STEP = 0.1;
const CELL = 2;

/** Off by more, and by how much at most: missing corners, and rubble around a foot. */
const DOUBTFUL: Readonly<Record<string, number>> = {
    mallSign: 0.75,
    cornerCrates: 0.7,
    cornerAnchor: 0.7,
    curioStall: 0.8,
    innsmouth: 0.8,
    riftstone: 0.6,
    // Stands nowhere yet.
    crates: 0.55,
};

const defs: Readonly<Record<string, PropDef | EntityDef>> = {
    ...content.props,
    ...content.entities,
};

const props: Readonly<Record<string, PropDef>> = content.props;

const cross = (a: Vec2, b: Vec2, c: Vec2) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** The corners of the smallest shape without dents around these points, counterclockwise with y up. */
function surround(points: readonly Vec2[]): Vec2[] {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    const walk = (list: readonly Vec2[]) => {
        const line: Vec2[] = [];
        for (const point of list) {
            for (;;) {
                const [before, last] = [line.at(-2), line.at(-1)];
                if (!before || !last || cross(before, last, point) > 0) break;
                line.pop();
            }
            line.push(point);
        }
        return line.slice(0, -1);
    };
    return [...walk(sorted), ...walk(sorted.reverse())];
}

/** Where a line between two corners of a triangle is between both heights. */
function cutEdge(a: readonly number[], b: readonly number[]): Vec2[] {
    const [ax = 0, ay = 0, az = 0] = a;
    const [bx = 0, by = 0, bz = 0] = b;
    const at = (share: number) => ({ x: ax + (bx - ax) * share, y: az + (bz - az) * share });
    const isIn = (height: number) => height >= LEGS.from && height <= LEGS.to;
    const crossings = [LEGS.from, LEGS.to].flatMap((height) => {
        const share = (height - ay) / (by - ay);
        return share > 0 && share < 1 ? [at(share)] : [];
    });
    return [...(isIn(ay) ? [at(0)] : []), ...crossings];
}

const outlines = new Map<string, Vec2[]>();
/** The outline of a model from a file, before it is turned. Undefined for others. */
function getOutline(kind: string): Vec2[] | undefined {
    const known = outlines.get(kind);
    if (known) return known;
    const def = defs[kind];
    if (def?.model?.name !== 'file') return undefined;
    const scale = getScale({ model: def.model }, {});
    const { positions } = readPaintedMesh(`public/models/${def.model.file}.glb`);
    const corner = (from: number) => [0, 1, 2].map((axis) => (positions[from + axis] ?? 0) * scale);
    const points: Vec2[] = [];
    for (let from = 0; from < positions.length; from += 9) {
        const [a, b, c] = [corner(from), corner(from + 3), corner(from + 6)];
        points.push(...cutEdge(a, b), ...cutEdge(b, c), ...cutEdge(c, a));
    }
    const outline = surround(points);
    outlines.set(kind, outline);
    return outline;
}

const placeOutline = (prop: Prop): Vec2[] =>
    (getOutline(prop.kind) ?? []).map((point) => {
        const { x, y } = turnBy(
            { x: point.x * (prop.scale ?? 1), y: point.y * (prop.scale ?? 1) },
            getTurn(props[prop.kind] ?? {}, prop),
        );
        return { x: prop.position.x + x, y: prop.position.y + y };
    });

function measureToEdge({ x, y }: Vec2, a: Vec2, b: Vec2): number {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const along = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1);
    const share = Math.min(1, Math.max(0, along));
    return Math.hypot(a.x + dx * share - x, a.y + dy * share - y);
}

/** How far a place is from an outline. 0 inside. */
function measureTo(outline: readonly Vec2[], place: Vec2): number {
    const edges = outline.map(
        (a, index) => [a, outline[(index + 1) % outline.length] ?? a] as const,
    );
    if (edges.every(([a, b]) => cross(a, b, place) >= 0)) return 0;
    return Math.min(...edges.map(([a, b]) => measureToEdge(place, a, b)));
}

function isBlocked(ground: Ground, { x, y }: Vec2): boolean {
    const body = { position: { x, y }, velocity: { x: 0, y: 0 } };
    ground.confine(body, 1e-3);
    return Math.hypot(body.position.x - x, body.position.y - y) > 1e-6;
}

/** Where what is solid ends, within a rectangle around a place: the last blocked places before free ones. */
function listEdges(ground: Ground, { x, y }: Vec2, reachX: number, reachY: number): Vec2[] {
    const [columns, rows] = [Math.round(reachX / STEP), Math.round(reachY / STEP)];
    const at = (column: number, row: number) => ({ x: x + column * STEP, y: y + row * STEP });
    const edges: Vec2[] = [];
    for (let row = -rows; row <= rows; row++)
        for (let column = -columns; column <= columns; column++) {
            if (!isBlocked(ground, at(column, row))) continue;
            const isEdge = [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ].some(([dx = 0, dy = 0]) => !isBlocked(ground, at(column + dx, row + dy)));
            if (isEdge) edges.push(at(column, row));
        }
    return edges;
}

/** How far what is solid reaches past a model, and how far the model reaches out of that, at most. */
interface Fault {
    past: number;
    out: number;
}

const findFaults = (faults: ReadonlyMap<string, Fault>) =>
    [...faults].flatMap(([kind, { past, out }]) =>
        Math.max(past, out) > (DOUBTFUL[kind] ?? TOLERANCE)
            ? [
                  `${kind}: solid ${past.toFixed(2)} m past it, and ${out.toFixed(2)} m of it not solid`,
              ]
            : [],
    );

const drawings = Object.values<PlaceDef>(places).flatMap(({ rooms }) =>
    rooms.flatMap((one) => ('drawn' in one ? [one.drawn] : [])),
);
/** What rooms are drawn with, which may stand against a wall. */
const drawnWith = new Set(
    drawings.flatMap(({ pieces = {} }) => Object.values(pieces).map(({ prop }) => prop)),
);

it('holds people up where what stands alone is seen', () => {
    const faults = new Map<string, Fault>();
    for (const [kind, { solid }] of Object.entries(defs)) {
        const outline = getOutline(kind);
        if (solid === undefined || drawnWith.has(kind) || !outline?.length) continue;
        const middle = { x: 0, y: 0 };
        const isProp = Object.hasOwn(content.props, kind);
        const ground = createGround(
            {
                ...content,
                room: { width: 40, height: 40, props: isProp ? [{ kind, position: middle }] : [] },
            },
            { rift: null, plainEntities: isProp ? [] : [{ id: 1, kind, position: middle }] },
        );
        const edges = listEdges(ground, middle, 8, 4);
        faults.set(kind, {
            past: Math.max(...edges.map((edge) => measureTo(outline, edge))),
            out: Math.max(
                ...outline.map((corner) =>
                    isBlocked(ground, corner)
                        ? 0
                        : Math.min(
                              ...edges.map(({ x, y }) => Math.hypot(x - corner.x, y - corner.y)),
                          ),
                ),
            ),
        });
    }
    expect(faults.size).toBeGreaterThan(20);
    expect(findFaults(faults)).toEqual([]);
});

const listTurns = (plan: RoomPlan) => [plan, mirrorRoom(plan), turnRoom(plan)];

it('holds people up where they see what a room is drawn with, however it is turned', () => {
    const faults = new Map<string, Fault>();
    for (const plan of new Set(drawings))
        for (const turned of listTurns(plan)) {
            const carved = carveRoom(turned, { column: 0, row: 0 }, { cell: CELL, space: 24 });
            const [room] = carved?.rooms ?? [];
            if (!carved || !room) continue;
            const { dungeon } = carved;
            const { rows, origin } = dungeon;
            const ground = createGround(content, {
                rift: { dungeon, props: room.props },
                plainEntities: [],
            });
            const placed = room.props.map((prop) => ({ prop, outline: placeOutline(prop) }));
            for (const [row, line] of rows.entries())
                for (const [column, value] of [...line].entries()) {
                    if (value !== 'x') continue;
                    const middle = {
                        x: origin.x + (column + 0.5) * CELL,
                        y: origin.y + (row + 0.5) * CELL,
                    };
                    for (const edge of listEdges(
                        ground,
                        middle,
                        CELL / 2 - 0.05,
                        CELL / 2 - 0.05,
                    )) {
                        const [closest] = placed
                            .map(({ prop, outline }) => ({ prop, away: measureTo(outline, edge) }))
                            .sort((a, b) => a.away - b.away);
                        if (!closest) continue;
                        const { kind } = closest.prop;
                        const known = faults.get(kind) ?? { past: 0, out: 0 };
                        faults.set(kind, { ...known, past: Math.max(known.past, closest.away) });
                    }
                }
        }
    expect(faults.size).toBeGreaterThan(5);
    expect(findFaults(faults)).toEqual([]);
});
