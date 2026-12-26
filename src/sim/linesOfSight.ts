import type { Outline } from './rectangles.ts';
import { toLocal } from './rectangles.ts';
import type { Vec2 } from './world.ts';

/** Something on the ground: round, or a rectangle. */
export interface Shape {
    position: Readonly<Vec2>;
    /** Of a rectangle, how far its corners are from its middle. */
    radius: number;
    outline?: Outline;
}

/** The square cells of a dungeon. */
interface Grid {
    origin: Readonly<Vec2>;
    cell: number;
}

/**
 * How far along the way from one place to another it enters a shape, as a share of the way. Undefined if it
 * doesn't, or begins inside, so that nobody who got into something is cut off from everything.
 */
export function findShapeEntry(shape: Shape, from: Vec2, to: Vec2): number | undefined {
    const [x, y] = [to.x - from.x, to.y - from.y];
    const length = x * x + y * y;
    if (length === 0) return undefined;
    const [dx, dy] = [shape.position.x - from.x, shape.position.y - from.y];
    // Most are nowhere near.
    const middle = Math.min(1, Math.max(0, (dx * x + dy * y) / length));
    const [asideX, asideY] = [dx - x * middle, dy - y * middle];
    const { radius, outline } = shape;
    if (asideX * asideX + asideY * asideY >= radius * radius) return undefined;
    if (outline) return findRectangleEntry(outline, from, to);
    if (dx * dx + dy * dy <= radius * radius) return undefined;
    const along = (dx * x + dy * y) / length;
    const aside = (dx * y - dy * x) ** 2 / length;
    return Math.max(0, along - Math.sqrt(Math.max(0, radius * radius - aside) / length));
}

function findRectangleEntry(outline: Outline, from: Vec2, to: Vec2): number | undefined {
    const [start, end] = [toLocal(outline, from), toLocal(outline, to)];
    let [enters, leaves] = [-Infinity, 1];
    for (const [at, way, half] of [
        [start.x, end.x - start.x, outline.halfWidth],
        [start.y, end.y - start.y, outline.halfDepth],
    ] as const) {
        if (way === 0) {
            if (Math.abs(at) >= half) return undefined;
            continue;
        }
        const [one, other] = [(-half - at) / way, (half - at) / way];
        enters = Math.max(enters, Math.min(one, other));
        leaves = Math.min(leaves, Math.max(one, other));
    }
    return enters >= 0 && enters < leaves ? enters : undefined;
}

/** The same for the walls of a dungeon, cell by cell. 0 if it begins in one. */
export function findWallEntry(
    { origin, cell }: Grid,
    isWall: (column: number, row: number) => boolean,
    from: Vec2,
    to: Vec2,
): number | undefined {
    const [startX, startY] = [(from.x - origin.x) / cell, (from.y - origin.y) / cell];
    const [x, y] = [(to.x - from.x) / cell, (to.y - from.y) / cell];
    let [column, row] = [Math.floor(startX), Math.floor(startY)];
    if (isWall(column, row)) return 0;
    const [stepX, stepY] = [Math.sign(x), Math.sign(y)];
    /** The share of the way at which it comes to the next column and to the next row. */
    let nextX = x === 0 ? Infinity : (column + (stepX > 0 ? 1 : 0) - startX) / x;
    let nextY = y === 0 ? Infinity : (row + (stepY > 0 ? 1 : 0) - startY) / y;
    for (;;) {
        const share = Math.min(nextX, nextY);
        if (share > 1) return undefined;
        if (nextX <= nextY) {
            column += stepX;
            nextX += stepX / x;
        } else {
            row += stepY;
            nextY += stepY / y;
        }
        if (isWall(column, row)) return share;
    }
}
