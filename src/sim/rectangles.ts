import type { Vec2 } from './world.ts';

// Turns in the world are counterclockwise as seen from above, with north up, see `Prop.turn`.

/** A rectangle on the ground, turned around its middle. */
export interface Rectangle {
    position: Readonly<Vec2>;
    /** Along x, before it is turned. */
    width: number;
    /** Along y, before it is turned. */
    depth: number;
    /** In radians, see `Prop.turn`. */
    turn?: number;
}

/** What there is to know about a rectangle to compare it with places, worked out once. */
export interface Outline {
    x: number;
    y: number;
    cos: number;
    sin: number;
    halfWidth: number;
    halfDepth: number;
}

/** The outline of a rectangle, `inset` further in on every side. */
export function toOutline(
    { position: { x, y }, width, depth, turn = 0 }: Rectangle,
    inset = 0,
): Outline {
    return {
        ...{ x, y, cos: Math.cos(turn), sin: Math.sin(turn) },
        halfWidth: Math.max(0, width / 2 - inset),
        halfDepth: Math.max(0, depth / 2 - inset),
    };
}

/** Turns a direction, or a place around the origin. */
export function turnBy({ x, y }: Readonly<Vec2>, turn: number): Vec2 {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return { x: x * cos + y * sin, y: y * cos - x * sin };
}

/** Where an actor faces, see `Actor.facing`, that is turned as a prop is. The front of both is south. */
export const getFacing = (turn: number): number => Math.PI / 2 - turn;

/** A place as seen from the middle of a rectangle, along its sides. */
export const toLocal = ({ x, y, cos, sin }: Outline, place: Readonly<Vec2>): Vec2 => ({
    x: (place.x - x) * cos - (place.y - y) * sin,
    y: (place.x - x) * sin + (place.y - y) * cos,
});

/** The way back from `toLocal`. */
export const toWorld = ({ x, y, cos, sin }: Outline, local: Readonly<Vec2>): Vec2 => ({
    x: x + local.x * cos + local.y * sin,
    y: y - local.x * sin + local.y * cos,
});
