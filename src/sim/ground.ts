import type { Content } from './content.ts';
import { getActorDefOfKind } from './content.ts';
import type { Deck, Decks } from './decks.ts';
import { createDecks } from './decks.ts';
import type { Dungeon } from './dungeon.ts';
import { isInside, isOpen, isWall, isWater } from './dungeon.ts';
import type { EntityDef, Prop, PropDef } from './entities.ts';
import { getScale, getTurn } from './entities.ts';
import { findShapeEntry, findWallEntry } from './linesOfSight.ts';
import { toOutline } from './rectangles.ts';
import type { Rift } from './rift.ts';
import type { Solid } from './solids.ts';
import { findWayAround, findWayOut, isInTheWay } from './solids.ts';
import type { Handling, Vec2, World } from './world.ts';

/** How to get somewhere. */
export interface Route {
    /** Which way to walk first, with a length of 1. */
    direction: Vec2;
    /** How far it is, along the way. */
    distance: number;
    /** Whether nothing is in between. */
    direct: boolean;
    /**
     * The straight line there, where only water or something low is in between: nobody can walk it, but they see each
     * other, and attacks that reach that far get there.
     */
    inSight?: { direction: Vec2; distance: number };
}

/** Where one can walk: the town, and the dungeon while there is one. */
export interface Ground {
    /** Moves a body out of anything solid, and stops it from moving further in. */
    confine(body: { position: Vec2; velocity: Vec2 }, radius: number): void;
    /** Whether this is in the town, rather than in the dungeon. */
    isTown(position: Vec2): boolean;
    /** Whether something happens to a player who walks here, or this close to it, such as a portal. */
    isTouching(position: Vec2, margin: number): boolean;
    /** Whether there is something to stand on: a deck, the floor of the dungeon, or the open town. */
    isOpen(position: Vec2): boolean;
    /**
     * The place itself, or the closest one found where a body has room, for whoever or whatever
     * appears there rather than walking there.
     */
    findSpot(position: Vec2, radius: number): Vec2;
    /** Whether nobody gets over what is here, however they leap: water, a wall, or something tall. */
    stopsLeaps(position: Vec2): boolean;
    /** Whether this is inside a wall or something tall, which stops attacks. */
    isWalled(position: Vec2): boolean;
    /**
     * Where something ends that flies straight from one place to another: there, or just before the first wall
     * or tall thing on its way. The very same object if nothing is in the way.
     */
    findStop(from: Vec2, to: Vec2): Vec2;
    /**
     * Whether no wall and nothing tall is between a place and someone of this radius. A part of them is
     * enough, such as of someone half behind a corner.
     */
    sees(from: Vec2, position: Vec2, radius: number): boolean;
    /** See `World.handling`. */
    readonly handling?: Handling | undefined;
    /** Undefined if there is no way, or it is very long. */
    route(from: Vec2, to: Vec2, radius: number): Route | undefined;
}

/** Longer routes aren't worth looking for. */
const MAX_STEPS = 40;
const FIELDS_KEPT = 12;
/** How far apart to look for walls along a line. */
const LOOK_STEP = 0.5;
/** How many cells away a body that got into a wall looks for the way out. */
const WAY_OUT = 3;
const PAST_EDGE = 0.01;
/** Touching two walls at once takes a few rounds to settle. */
const PUSH_ROUNDS = 3;
/** Bodies may touch solid things by this much and still have room. */
const TOUCH = 1e-3;
/** How far and how closely to look for a place with room. */
const SPOT_REACH = 12;
const SPOT_STEP = 0.25;
const SPOT_DIRECTIONS = 24;
/** How far before a wall something ends that flies into it, so that it isn't inside. */
const WALL_GAP = 0.05;
/** The part of someone's radius that has to stick out for them to be seen. Less than all, as bodies touch walls. */
const SEEN_EDGE = 0.9;

function push(body: { position: Vec2; velocity: Vec2 }, x: number, y: number, amount: number) {
    const { position, velocity } = body;
    position.x += x * amount;
    position.y += y * amount;
    const inwards = velocity.x * x + velocity.y * y;
    if (inwards >= 0) return;
    velocity.x -= x * inwards;
    velocity.y -= y * inwards;
}

function straight(from: Vec2, to: Vec2): Route {
    const x = to.x - from.x;
    const y = to.y - from.y;
    const distance = Math.sqrt(x * x + y * y);
    const scale = distance > 0 ? 1 / distance : 0;
    return { direction: { x: x * scale, y: y * scale }, distance, direct: true };
}

/** What of these things can't be walked through. */
const solidsOf = (
    defs: Readonly<Record<string, EntityDef | PropDef>> = {},
    things: readonly Prop[] = [],
): Solid[] =>
    things.flatMap((thing): Solid[] => {
        const { position } = thing;
        const def = defs[thing.kind];
        if (def?.solid === undefined) return [];
        const scale = getScale(def, thing);
        const { isTall } = def;
        if (typeof def.solid === 'number') return [{ position, radius: def.solid * scale, isTall }];
        const [width, depth] = [def.solid.width * scale, def.solid.depth * scale];
        const outline = toOutline({ position, width, depth, turn: getTurn(def, thing) });
        return [{ position, radius: Math.hypot(width, depth) / 2, outline, isTall }];
    });

/** What decides where one can walk. */
type Place = Pick<World, 'plainEntities' | 'handling'> & {
    rift: Pick<Rift, 'dungeon' | 'props'> | null;
};

/** `maze` can be passed in to keep the routes it already knows. */
export function createGround(
    content: Content,
    { rift, plainEntities, handling }: Place,
    maze = rift ? createMaze(content, rift) : undefined,
): Ground {
    const dungeon = rift?.dungeon;
    const touched = plainEntities.flatMap(({ kind, position }) => {
        const { touch, reach } = content.entities?.[kind] ?? {};
        return typeof touch === 'function' && reach !== undefined ? [{ position, reach }] : [];
    });
    const { room } = content;
    const decks = room.decks && decksOf(room.decks);
    const fixedActors = (room.actors ?? []).flatMap(({ kind, position }): Solid[] => {
        const { fixed, radius } = getActorDefOfKind(content, kind);
        return fixed ? [{ position, radius }] : [];
    });
    // Those far away do no harm, so there is no need to tell which of the two places they are in.
    const entitySolids = solidsOf(content.entities, plainEntities);
    const roomSolids = [...solidsOf(content.props, room.props), ...entitySolids, ...fixedActors];
    const dungeonSolids = [...solidsOf(content.props, rift?.props), ...entitySolids];
    const [roomBlocks, dungeonBlocks] = [roomSolids, dungeonSolids].map((solids) =>
        solids.filter(({ isTall }) => isTall),
    ) as [Solid[], Solid[]];

    /** How far along a straight way the first wall or tall thing is, as a share of it. */
    const findBlock = (from: Vec2, to: Vec2): number | undefined => {
        const isInDungeon = maze && dungeon && isInside(dungeon, from);
        let first = isInDungeon ? maze.findWall(from, to) : undefined;
        for (const solid of isInDungeon ? dungeonBlocks : roomBlocks) {
            const entry = findShapeEntry(solid, from, to);
            if (entry !== undefined && entry < (first ?? Infinity)) first = entry;
        }
        return first;
    };

    /** Returns whether it touched any. */
    const pushFromSolids = (
        body: { position: Vec2; velocity: Vec2 },
        radius: number,
        solids: readonly Solid[],
    ): boolean => {
        let isPushed = false;
        for (const solid of solids) {
            const way = findWayOut(solid, body.position, radius, decks);
            if (!way) continue;
            push(body, way.x, way.y, way.amount);
            isPushed = true;
        }
        return isPushed;
    };

    /** Brings a body that left the decks back to the closest one. Returns whether it had. */
    const keepOnDecks = (body: { position: Vec2; velocity: Vec2 }, { findClosest }: Decks) => {
        const { position } = body;
        const closest = findClosest(position);
        if (closest === position) return false;
        const { direction, distance } = straight(position, closest);
        push(body, direction.x, direction.y, distance);
        return true;
    };

    const ground: Ground = {
        confine(body, radius) {
            if (maze && dungeon && isInside(dungeon, body.position)) {
                pushFromSolids(body, radius, dungeonSolids);
                maze.pushFromWalls(body, radius);
                return;
            }
            if (decks) {
                // One may push it back into the other. The decks have the last word.
                for (let round = 0; round < PUSH_ROUNDS; round++) {
                    const isPushed = pushFromSolids(body, radius, roomSolids);
                    if (!keepOnDecks(body, decks) || !isPushed) return;
                }
                return;
            }
            pushFromSolids(body, radius, roomSolids);
            const { position, velocity } = body;
            const limitX = room.width / 2 - radius;
            const limitY = room.height / 2 - radius;
            if (Math.abs(position.x) > limitX) {
                position.x = Math.sign(position.x) * limitX;
                velocity.x = 0;
            }
            if (Math.abs(position.y) > limitY) {
                position.y = Math.sign(position.y) * limitY;
                velocity.y = 0;
            }
        },

        isTouching: ({ x, y }, margin) =>
            touched.some(
                ({ position, reach }) =>
                    Math.hypot(position.x - x, position.y - y) <= reach + margin,
            ),

        isTown: (position) => !dungeon || !isInside(dungeon, position),

        isOpen(position) {
            if (dungeon && isInside(dungeon, position)) return isOpen(dungeon, position);
            if (decks) return decks.contains(position);
            return (
                Math.abs(position.x) <= room.width / 2 && Math.abs(position.y) <= room.height / 2
            );
        },

        stopsLeaps(position) {
            if (ground.isWalled(position)) return true;
            return ground.isTown(position)
                ? !ground.isOpen(position)
                : maze?.isWater(position) === true;
        },

        isWalled(position) {
            const isInDungeon = dungeon !== undefined && isInside(dungeon, position);
            if (isInDungeon && maze?.isWall(position)) return true;
            return (isInDungeon ? dungeonBlocks : roomBlocks).some(
                (solid) => findWayOut(solid, position, 0) !== undefined,
            );
        },

        findStop(from, to) {
            const share = findBlock(from, to);
            if (share === undefined) return to;
            const [x, y] = [to.x - from.x, to.y - from.y];
            const part = Math.max(0, share - WALL_GAP / Math.max(WALL_GAP, Math.hypot(x, y)));
            return { x: from.x + x * part, y: from.y + y * part };
        },

        sees(from, position, radius) {
            if (findBlock(from, position) === undefined) return true;
            const { direction } = straight(from, position);
            return [-radius, radius].some((side) => {
                const [x, y] = [-direction.y * side * SEEN_EDGE, direction.x * side * SEEN_EDGE];
                return findBlock(from, { x: position.x + x, y: position.y + y }) === undefined;
            });
        },

        handling,

        findSpot(position, radius) {
            const body = { position: { ...position }, velocity: { x: 0, y: 0 } };
            ground.confine(body, radius);
            const { position: start } = body;
            if (!decks || (dungeon && isInside(dungeon, start))) return start;
            const hasRoom = (spot: Vec2) =>
                decks.contains(spot) &&
                roomSolids.every(
                    (solid) => (findWayOut(solid, spot, radius, decks)?.amount ?? 0) <= TOUCH,
                );
            if (hasRoom(start)) return start;
            for (let distance = SPOT_STEP; distance <= SPOT_REACH; distance += SPOT_STEP) {
                for (let i = 0; i < SPOT_DIRECTIONS; i++) {
                    const angle = (i / SPOT_DIRECTIONS) * Math.PI * 2;
                    const spot = {
                        x: start.x + Math.cos(angle) * distance,
                        y: start.y + Math.sin(angle) * distance,
                    };
                    if (hasRoom(spot)) return spot;
                }
            }
            return start;
        },

        route(from, to, radius) {
            const isFromInside = dungeon !== undefined && isInside(dungeon, from);
            const isToInside = dungeon !== undefined && isInside(dungeon, to);
            if (isFromInside !== isToInside) return undefined;
            if (isFromInside && maze) return maze.route(from, to, radius);
            if (!decks) return straight(from, to);
            const way = decks.findWay(from, to);
            if (!way) return undefined;
            const { next, distance, direct } = way;
            return { direction: straight(from, next).direction, distance, direct };
        },
    };
    return ground;
}

/** The ways between decks, which are the same for as long as the room is. */
const knownDecks = new WeakMap<readonly Deck[], Decks>();
function decksOf(defs: readonly Deck[]): Decks {
    const known = knownDecks.get(defs) ?? createDecks(defs);
    knownDecks.set(defs, known);
    return known;
}

/** Keeps the ground until something about it changes, and the routes for as long as the dungeon. */
export function createGroundSource(
    content: Content,
): (world: Pick<World, 'rift' | 'plainEntities' | 'handling'>) => Ground {
    let dungeon: Dungeon | undefined;
    let maze: Maze | undefined;
    let entities: World['plainEntities'] | undefined;
    let ground: Ground | undefined;
    return (world) => {
        const { rift, plainEntities, handling } = world;
        const isSameDungeon = rift?.dungeon === dungeon;
        const isSame = isSameDungeon && plainEntities === entities;
        if (ground && isSame && ground.handling === handling) return ground;
        if (!isSameDungeon) {
            dungeon = rift?.dungeon;
            maze = rift ? createMaze(content, rift) : undefined;
        }
        entities = plainEntities;
        ground = createGround(content, world, maze);
        return ground;
    };
}

type Maze = ReturnType<typeof createMaze>;

/** What leaves less of a cell than this beside itself fills it, as nobody would fit in there. */
const LEAST_ROOM = 0.25;

/**
 * The cells of a dungeon, where those under something large are free to stand beside it, as beside a pillar, if it says
 * itself what of it is solid and doesn't fill them, see `PropDef.solid`.
 */
function openCells({ origin, cell, rows }: Dungeon, solids: readonly Solid[]): readonly string[] {
    const boxes = solids.map(({ position: { x, y }, radius, outline }) => {
        const reach = (along: 'cos' | 'sin', across: 'cos' | 'sin') =>
            outline
                ? Math.abs(outline[along]) * outline.halfWidth +
                  Math.abs(outline[across]) * outline.halfDepth
                : radius;
        const [reachX, reachY] = [reach('cos', 'sin'), reach('sin', 'cos')];
        return { left: x - reachX, right: x + reachX, top: y - reachY, bottom: y + reachY };
    });
    const isOpened = (column: number, row: number) => {
        const [left, top] = [origin.x + column * cell, origin.y + row * cell];
        return boxes.some((box) => {
            const [before, after] = [box.left - left, left + cell - box.right];
            const [above, below] = [box.top - top, top + cell - box.bottom];
            const room = Math.max(before, after, above, below);
            return room >= LEAST_ROOM && room < cell;
        });
    };
    return rows.map((line, row) =>
        line.replaceAll('x', (value, column: number) => (isOpened(column, row) ? 'o' : value)),
    );
}

function createMaze(content: Content, { dungeon, props }: NonNullable<Place['rift']>) {
    const { origin, cell } = dungeon;
    const solids = solidsOf(content.props, props);
    const rows = openCells(dungeon, solids);
    const width = rows[0]?.length ?? 0;
    const columnOf = (x: number) => Math.floor((x - origin.x) / cell);
    const rowOf = (y: number) => Math.floor((y - origin.y) / cell);
    const at = (column: number, row: number) => rows[row]?.[column] ?? '#';
    const isWallAt = (column: number, row: number) => isWall(at(column, row));
    const isSolid = (column: number, row: number) => {
        const value = at(column, row);
        return value !== '.' && value !== 'o';
    };
    const indexAt = ({ x, y }: Vec2) => rowOf(y) * width + columnOf(x);
    const centerOf = (index: number): Vec2 => ({
        x: origin.x + ((index % width) + 0.5) * cell,
        y: origin.y + (Math.floor(index / width) + 0.5) * cell,
    });
    const neighbours = [1, -1, width, -width];

    /** Whether someone wider than a cell can go from one to the one beside it: both are in a free square of four. */
    const isWide = (index: number, offset: number): boolean => {
        const sides = Math.abs(offset) === 1 ? [width, -width] : [1, -1];
        const isFree = (cellAt: number) => at(cellAt % width, Math.floor(cellAt / width)) === '.';
        return (
            isFree(index) &&
            isFree(index + offset) &&
            sides.some((side) => isFree(index + side) && isFree(index + offset + side))
        );
    };

    /**
     * For each goal, how many cells every other cell is away from it, or -1. Those for someone wider than a cell are kept
     * below their goal in the negative, less 1.
     */
    const fields = new Map<number, Int16Array>();
    const fieldTo = (goal: number, wide = false): Int16Array => {
        const key = wide ? -goal - 1 : goal;
        const known = fields.get(key);
        if (known) return known;
        const field = new Int16Array(width * rows.length).fill(-1);
        field[goal] = 0;
        let edge = [goal];
        for (let steps = 1; steps <= MAX_STEPS && edge.length > 0; steps++) {
            const next: number[] = [];
            for (const index of edge) {
                // Pillars can be stood next to, but not walked through.
                if (index !== goal && at(index % width, Math.floor(index / width)) === 'o')
                    continue;
                for (const offset of neighbours) {
                    const other = index + offset;
                    if (field[other] !== -1) continue;
                    if (isSolid(other % width, Math.floor(other / width))) continue;
                    if (wide && !isWide(index, offset)) continue;
                    field[other] = steps;
                    next.push(other);
                }
            }
            edge = next;
        }
        if (fields.size >= FIELDS_KEPT) fields.clear();
        fields.set(key, field);
        return field;
    };

    /** Whether a line as wide as a body only goes over cells like these. */
    const isOver = (
        from: Vec2,
        to: Vec2,
        radius: number,
        fits: (value: string) => boolean,
    ): boolean => {
        const { direction, distance } = straight(from, to);
        const steps = Math.ceil(distance / LOOK_STEP);
        for (let i = 1; i <= steps; i++) {
            const along = (distance * i) / steps;
            for (const side of [-radius, 0, radius]) {
                const x = from.x + direction.x * along - direction.y * side;
                const y = from.y + direction.y * along + direction.x * side;
                if (!fits(at(columnOf(x), rowOf(y)))) return false;
            }
        }
        return true;
    };

    const isFloor = (value: string) => value === '.' || value === 'o';
    const tall = solids.filter(({ isTall }) => isTall);
    /** What stands on the floor, by the cells that it reaches into. */
    const standing = new Map<number, Solid[]>();
    for (const solid of solids) {
        const { x, y } = solid.position;
        for (let row = rowOf(y - solid.radius); row <= rowOf(y + solid.radius); row++)
            for (let c = columnOf(x - solid.radius); c <= columnOf(x + solid.radius); c++)
                if (isFloor(at(c, row)))
                    standing.set(row * width + c, [
                        ...(standing.get(row * width + c) ?? []),
                        solid,
                    ]);
    }
    /** The first thing in the way of a body on the floor that goes there in a straight line. */
    const findInTheWay = (from: Vec2, to: Vec2, radius: number): Solid | undefined => {
        if (standing.size === 0) return undefined;
        const { direction, distance } = straight(from, to);
        const steps = Math.ceil(distance / LOOK_STEP);
        const passed = new Set<Solid>();
        for (let i = 0; i <= steps; i++) {
            const along = (distance * i) / Math.max(1, steps);
            for (const side of [-radius, 0, radius]) {
                const x = from.x + direction.x * along - direction.y * side;
                const y = from.y + direction.y * along + direction.x * side;
                for (const solid of standing.get(indexAt({ x, y })) ?? []) {
                    if (passed.has(solid)) continue;
                    passed.add(solid);
                    if (isInTheWay(solid, from, to, radius)) return solid;
                }
            }
        }
        return undefined;
    };
    /** Whether a body of this size can go there in a straight line. */
    const isClear = (from: Vec2, to: Vec2, radius: number): boolean =>
        isOver(from, to, radius, isFloor) && !findInTheWay(from, to, radius);
    /** Whether attacks get there, over water and whatever is low. */
    const isInSight = (from: Vec2, to: Vec2, radius: number): boolean =>
        isOver(from, to, radius, (value) => isFloor(value) || isWater(value)) &&
        !tall.some((solid) => findShapeEntry(solid, from, to) !== undefined);

    /** Brings someone whose middle is inside a wall back to the closest floor. */
    const leaveWall = (position: Vec2): void => {
        const column = columnOf(position.x);
        const row = rowOf(position.y);
        if (!isSolid(column, row)) return;
        let closest = Infinity;
        let out: Vec2 | undefined;
        for (let r = row - WAY_OUT; r <= row + WAY_OUT; r++) {
            for (let c = column - WAY_OUT; c <= column + WAY_OUT; c++) {
                if (isSolid(c, r)) continue;
                const [left, top] = [origin.x + c * cell, origin.y + r * cell];
                // Just past the edge, so that walls push it further in rather than back.
                const x = Math.min(Math.max(position.x, left + PAST_EDGE), left + cell - PAST_EDGE);
                const y = Math.min(Math.max(position.y, top + PAST_EDGE), top + cell - PAST_EDGE);
                const distance = Math.hypot(x - position.x, y - position.y);
                if (distance >= closest) continue;
                closest = distance;
                out = { x, y };
            }
        }
        if (out) Object.assign(position, out);
    };

    return {
        /** Whether this is in a wall, rather than on the floor or in something that stands there. */
        isWall: ({ x, y }: Vec2): boolean => isWallAt(columnOf(x), rowOf(y)),

        isWater: ({ x, y }: Vec2): boolean => isWater(at(columnOf(x), rowOf(y))),

        /** See `findWallEntry`. What stands on the floor is no wall: a prop with `isTall` says so itself. */
        findWall: (from: Vec2, to: Vec2) => findWallEntry({ origin, cell }, isWallAt, from, to),

        pushFromWalls(body: { position: Vec2; velocity: Vec2 }, radius: number): void {
            const { position } = body;
            leaveWall(position);
            for (let round = 0; round < PUSH_ROUNDS; round++) {
                let deepest = 0;
                let pushX = 0;
                let pushY = 0;
                const reach = Math.ceil(radius / cell);
                const column = columnOf(position.x);
                const row = rowOf(position.y);
                for (let r = row - reach; r <= row + reach; r++) {
                    for (let c = column - reach; c <= column + reach; c++) {
                        if (!isSolid(c, r)) continue;
                        const left = origin.x + c * cell;
                        const top = origin.y + r * cell;
                        const x = position.x - Math.min(Math.max(position.x, left), left + cell);
                        const y = position.y - Math.min(Math.max(position.y, top), top + cell);
                        const distance = Math.sqrt(x * x + y * y);
                        const depth = radius - distance;
                        if (depth <= deepest || distance === 0) continue;
                        deepest = depth;
                        pushX = x / distance;
                        pushY = y / distance;
                    }
                }
                // The deepest first, so that sliding along a wall doesn't catch on the next cell's corner.
                if (deepest <= 0) return;
                push(body, pushX, pushY, deepest);
            }
        },

        route(from: Vec2, to: Vec2, radius: number): Route | undefined {
            const goal = indexAt(to);
            let index = indexAt(from);
            // Where there is no way that is wide enough, they squeeze through as far as they can.
            const wideField = radius > cell / 2 ? fieldTo(goal, true) : undefined;
            const isWideWay = wideField !== undefined && (wideField[index] ?? -1) >= 0;
            const field = isWideWay ? wideField : fieldTo(goal);
            const steps = field[index] ?? -1;
            if (steps < 0) return undefined;
            const isAlone = steps === 0 && !standing.has(index);
            if (isAlone || isClear(from, to, radius)) return straight(from, to);

            const { direction, distance } = straight(from, to);
            const goTo = (spot: Vec2): Route => ({
                direction: straight(from, spot).direction,
                distance: Math.max(distance, steps * cell),
                direct: false,
                ...(isInSight(from, to, radius) && { inSight: { direction, distance } }),
            });
            const passTo = (spot: Vec2, isNear?: (solid: Solid) => boolean): Vec2 | undefined => {
                const solid = findInTheWay(from, spot, radius);
                const hasRoom = ({ x, y }: Vec2) =>
                    [-radius, 0, radius].every((aside) =>
                        [-radius, 0, radius].every((down) =>
                            isFloor(at(columnOf(x + aside), rowOf(y + down))),
                        ),
                    );
                return solid && (isNear?.(solid) ?? true)
                    ? findWayAround(solid, from, spot, radius, hasRoom)
                    : undefined;
            };
            // Around what they stand right beside, the cells would only lead astray: the way may change sides with each.
            const isBeside = (solid: Solid) => standing.get(goal)?.includes(solid) === true;
            const past = isOver(from, to, radius, isFloor) ? passTo(to, isBeside) : undefined;
            if (past) return goTo(past);

            // Cut corners by heading for the furthest cell of the way that is in direct reach.
            let spot = to;
            for (let i = 0; i < 4 && index !== goal; i++) {
                const left = field[index] ?? 0;
                const next = neighbours
                    .map((offset) => index + offset)
                    .find(
                        (other) =>
                            field[other] === left - 1 &&
                            (!isWideWay || isWide(index, other - index)) &&
                            (other === goal ||
                                at(other % width, Math.floor(other / width)) === '.'),
                    );
                if (next === undefined) break;
                const center = centerOf(next);
                if (i > 0 && !isClear(from, center, radius)) break;
                spot = center;
                index = next;
            }
            return goTo(passTo(spot) ?? spot);
        },
    };
}
