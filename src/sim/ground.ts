import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { Dungeon } from './dungeon.ts';
import { isInside } from './dungeon.ts';
import type { Prop } from './entities.ts';
import type { Rift } from './rift.ts';
import type { Vec2, World } from './world.ts';

/** How to get somewhere. */
export interface Route {
    /** Which way to walk first, with a length of 1. */
    direction: Vec2;
    /** How far it is, along the way. */
    distance: number;
    /** Whether nothing is in between. */
    direct: boolean;
}

/** Where one can walk: the town, and the dungeon while there is one. */
export interface Ground {
    /** Moves a body out of anything solid, and stops it from moving further in. */
    confine(body: { position: Vec2; velocity: Vec2 }, radius: number): void;
    /** Undefined if there is no way, or it is very long. */
    route(from: Vec2, to: Vec2, radius: number): Route | undefined;
}

interface Solid {
    position: Readonly<Vec2>;
    radius: number;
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

/** What decides where one can walk. */
type Place = Pick<World, 'plainEntities'> & { rift: Pick<Rift, 'dungeon' | 'props'> | null };

/** `maze` can be passed in to keep the routes it already knows. */
export function createGround(
    content: Content,
    { rift, plainEntities }: Place,
    maze = rift ? createMaze(rift.dungeon) : undefined,
): Ground {
    const dungeon = rift?.dungeon;
    const solidsOf = (
        defs: Readonly<Record<string, { solid?: number }>> = {},
        things: readonly Prop[] = [],
    ): Solid[] =>
        things.flatMap(({ kind, position }) => {
            const radius = defs[kind]?.solid;
            return radius === undefined ? [] : [{ position, radius }];
        });
    const { room } = content;
    const fixedActors = (room.actors ?? []).flatMap(({ kind, position }): Solid[] => {
        const { fixed, radius } = getActorDef(content, kind);
        return fixed ? [{ position, radius }] : [];
    });
    // Those far away do no harm, so there is no need to tell which of the two places they are in.
    const entitySolids = solidsOf(content.entities, plainEntities);
    const roomSolids = [...solidsOf(content.props, room.props), ...entitySolids, ...fixedActors];
    const dungeonSolids = [...solidsOf(content.props, rift?.props), ...entitySolids];

    const pushFromSolids = (
        body: { position: Vec2; velocity: Vec2 },
        radius: number,
        solids: readonly Solid[],
    ) => {
        for (const solid of solids) {
            const x = body.position.x - solid.position.x;
            const y = body.position.y - solid.position.y;
            const reach = radius + solid.radius;
            if (Math.abs(x) >= reach || Math.abs(y) >= reach) continue;
            const distance = Math.sqrt(x * x + y * y);
            if (distance >= reach) continue;
            if (distance > 0) push(body, x / distance, y / distance, reach - distance);
            else push(body, 0, 1, reach);
        }
    };

    return {
        confine(body, radius) {
            if (maze && dungeon && isInside(dungeon, body.position)) {
                pushFromSolids(body, radius, dungeonSolids);
                maze.pushFromWalls(body, radius);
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

        route(from, to, radius) {
            const isFromInside = dungeon !== undefined && isInside(dungeon, from);
            const isToInside = dungeon !== undefined && isInside(dungeon, to);
            if (isFromInside !== isToInside) return undefined;
            return isFromInside && maze ? maze.route(from, to, radius) : straight(from, to);
        },
    };
}

/** Keeps the ground until something about it changes, and the routes for as long as the dungeon. */
export function createGroundSource(
    content: Content,
): (world: Pick<World, 'rift' | 'plainEntities'>) => Ground {
    let dungeon: Dungeon | undefined;
    let maze: Maze | undefined;
    let entities: World['plainEntities'] | undefined;
    let ground: Ground | undefined;
    return (world) => {
        const { rift, plainEntities } = world;
        const isSameDungeon = rift?.dungeon === dungeon;
        if (ground && isSameDungeon && plainEntities === entities) return ground;
        if (!isSameDungeon) {
            dungeon = rift?.dungeon;
            maze = dungeon && createMaze(dungeon);
        }
        entities = plainEntities;
        ground = createGround(content, world, maze);
        return ground;
    };
}

type Maze = ReturnType<typeof createMaze>;

function createMaze({ origin, cell, rows }: Dungeon) {
    const width = rows[0]?.length ?? 0;
    const columnOf = (x: number) => Math.floor((x - origin.x) / cell);
    const rowOf = (y: number) => Math.floor((y - origin.y) / cell);
    const at = (column: number, row: number) => rows[row]?.[column] ?? '#';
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

    /** For each goal, how many cells every other cell is away from it, or -1. */
    const fields = new Map<number, Int16Array>();
    const fieldTo = (goal: number): Int16Array => {
        const known = fields.get(goal);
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
                    field[other] = steps;
                    next.push(other);
                }
            }
            edge = next;
        }
        if (fields.size >= FIELDS_KEPT) fields.clear();
        fields.set(goal, field);
        return field;
    };

    /** Whether a body of this size can walk there in a straight line. */
    const isClear = (from: Vec2, to: Vec2, radius: number): boolean => {
        const { direction, distance } = straight(from, to);
        const steps = Math.ceil(distance / LOOK_STEP);
        for (let i = 1; i <= steps; i++) {
            const along = (distance * i) / steps;
            for (const side of [-radius, 0, radius]) {
                const x = from.x + direction.x * along - direction.y * side;
                const y = from.y + direction.y * along + direction.x * side;
                if (at(columnOf(x), rowOf(y)) !== '.') return false;
            }
        }
        return true;
    };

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
            const field = fieldTo(goal);
            let index = indexAt(from);
            const steps = field[index] ?? -1;
            if (steps < 0) return undefined;
            if (steps === 0 || isClear(from, to, radius)) return straight(from, to);

            // Cut corners by heading for the furthest cell of the way that is in direct reach.
            let spot = to;
            for (let i = 0; i < 4 && index !== goal; i++) {
                const left = field[index] ?? 0;
                const next = neighbours
                    .map((offset) => index + offset)
                    .find(
                        (other) =>
                            field[other] === left - 1 &&
                            (other === goal ||
                                at(other % width, Math.floor(other / width)) === '.'),
                    );
                if (next === undefined) break;
                const center = centerOf(next);
                if (i > 0 && !isClear(from, center, radius)) break;
                spot = center;
                index = next;
            }
            return {
                direction: straight(from, spot).direction,
                distance: steps * cell,
                direct: false,
            };
        },
    };
}
