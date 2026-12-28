import type { Decks } from './decks.ts';
import type { Shape } from './linesOfSight.ts';
import type { Outline } from './rectangles.ts';
import { toLocal } from './rectangles.ts';
import type { Vec2 } from './world.ts';

// Things that can't be walked through: how to get out of one, and around it.

export interface Solid extends Shape {
    /** See `PropDef.isTall`. */
    isTall?: boolean | undefined;
}

/** How to get a body out of something: which way, with a length of 1, and how far. */
export interface WayOut {
    x: number;
    y: number;
    amount: number;
}

/** The way out of a rectangle, or undefined for a body that doesn't touch it. */
function leaveRectangle(
    outline: Outline,
    position: Vec2,
    radius: number,
    decks: Decks | undefined,
): WayOut | undefined {
    const { cos, sin, halfWidth, halfDepth } = outline;
    const { x, y } = toLocal(outline, position);
    const outX = x - Math.min(Math.max(x, -halfWidth), halfWidth);
    const outY = y - Math.min(Math.max(y, -halfDepth), halfDepth);
    const turned = (sideX: number, sideY: number, amount: number): WayOut => ({
        x: sideX * cos + sideY * sin,
        y: sideY * cos - sideX * sin,
        amount,
    });
    if (outX !== 0 || outY !== 0) {
        const distance = Math.sqrt(outX * outX + outY * outY);
        if (distance >= radius) return undefined;
        return turned(outX / distance, outY / distance, radius - distance);
    }
    // Its middle is inside: through the closest side, but not into the sea if there is another.
    const ways = [
        turned(1, 0, halfWidth - x + radius),
        turned(-1, 0, halfWidth + x + radius),
        turned(0, 1, halfDepth - y + radius),
        turned(0, -1, halfDepth + y + radius),
    ].sort((a, b) => a.amount - b.amount);
    const isDry = ({ x: toX, y: toY, amount }: WayOut) =>
        !decks || decks.contains({ x: position.x + toX * amount, y: position.y + toY * amount });
    return ways.find(isDry) ?? ways[0];
}

/** Undefined for a body that doesn't touch it. */
export function findWayOut(
    solid: Solid,
    position: Vec2,
    radius: number,
    decks?: Decks,
): WayOut | undefined {
    const x = position.x - solid.position.x;
    const y = position.y - solid.position.y;
    const reach = radius + solid.radius;
    if (Math.abs(x) >= reach || Math.abs(y) >= reach) return undefined;
    if (solid.outline) return leaveRectangle(solid.outline, position, radius, decks);
    const distance = Math.sqrt(x * x + y * y);
    if (distance >= reach) return undefined;
    if (distance === 0) return { x: 0, y: 1, amount: reach };
    return { x: x / distance, y: y / distance, amount: reach - distance };
}

/** How closely to look for something along a line. */
const LOOK_STEP = 0.25;
/** Bodies that slide along something may be in it by this much. */
const SLIDING = 0.05;
/** How far from something one walks around it, so that turning corners doesn't touch it. */
const MARGIN = 0.1;
/** Around how many corners one goes past something round. */
const ROUND_CORNERS = 6;
/** As close to someone as others get, as they have a body too. */
const TOUCHING = 0.5;

/**
 * Whether something is in the way of a body that goes straight from one place to another. The last bit doesn't count,
 * as whoever stands right beside something can be walked up to all the same.
 */
export function isInTheWay(solid: Solid, from: Vec2, to: Vec2, radius: number): boolean {
    const [x, y] = [to.x - from.x, to.y - from.y];
    const distance = Math.hypot(x, y);
    const end = distance - radius - TOUCHING;
    for (let along = LOOK_STEP; along <= end; along += LOOK_STEP) {
        const part = along / distance;
        const wayOut = findWayOut(solid, { x: from.x + x * part, y: from.y + y * part }, radius);
        if (wayOut && wayOut.amount > SLIDING) return true;
    }
    return false;
}

/** Where a body turns that goes around something, in order. */
function listCorners({ position, radius: size, outline }: Solid, radius: number): Vec2[] {
    const gap = radius + MARGIN;
    if (!outline) {
        const out = (size + gap) / Math.cos(Math.PI / ROUND_CORNERS);
        return Array.from({ length: ROUND_CORNERS }, (_, index) => {
            const angle = (index / ROUND_CORNERS) * Math.PI * 2;
            return { x: position.x + Math.cos(angle) * out, y: position.y + Math.sin(angle) * out };
        });
    }
    const { cos, sin } = outline;
    return [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
    ].map(([sideX = 1, sideY = 1]) => {
        const [x, y] = [sideX * (outline.halfWidth + gap), sideY * (outline.halfDepth + gap)];
        return { x: position.x + x * cos + y * sin, y: position.y + y * cos - x * sin };
    });
}

/**
 * Where to head first to get past something that is in the way, by the shorter side. `hasRoom` says where one can
 * stand. Undefined if neither side has room.
 */
export function findWayAround(
    solid: Solid,
    from: Vec2,
    to: Vec2,
    radius: number,
    hasRoom: (spot: Vec2) => boolean,
): Vec2 | undefined {
    const corners = listCorners(solid, radius).map((spot) => ({ spot, isOpen: hasRoom(spot) }));
    const between = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.y - a.y);
    let best: { spot: Vec2; length: number } | undefined;
    for (const [first, { spot, isOpen }] of corners.entries()) {
        const start = between(from, spot);
        // Whoever is at a corner already goes on to the next.
        if (!isOpen || start < MARGIN || isInTheWay(solid, from, spot, radius)) continue;
        for (const turn of [1, -1]) {
            let length = start;
            let at = spot;
            for (
                let count = 1;
                count < corners.length && isInTheWay(solid, at, to, radius);
                count++
            ) {
                const next =
                    corners[(first + turn * count + corners.length * count) % corners.length];
                length += next?.isOpen ? between(at, next.spot) : Infinity;
                at = next?.spot ?? at;
            }
            length += between(at, to);
            if (length < (best?.length ?? Infinity)) best = { spot, length };
        }
    }
    return best?.spot;
}
