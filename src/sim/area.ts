import type { Vec2 } from './world.ts';

/** A slice of a circle on the ground. */
export interface Area {
    position: Vec2;
    facing: number;
    range: number;
    /** The full angle, in radians. */
    arc: number;
}

/** Several things that fly off at once, side by side. */
export interface Fan {
    shots: number;
    /** From the first to the last, in radians. */
    arc: number;
}

/** Which way each of a fan flies, from left to right, for someone who faces this way. */
export const spreadFan = (facing: number, { shots, arc }: Fan): number[] =>
    Array.from(
        { length: shots },
        (_, index) => facing + (shots > 1 ? arc * (index / (shots - 1) - 0.5) : 0),
    );

/** Whether a round body at a position touches the area. */
export function touches(area: Area, position: Vec2, radius: number): boolean {
    const x = position.x - area.position.x;
    const y = position.y - area.position.y;
    const distance = Math.hypot(x, y);
    if (distance > area.range + radius) return false;
    if (distance <= radius) return true;
    const angle = Math.atan2(y, x) - area.facing;
    const offCentre = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    // Widen the slice by the body's apparent size, so grazing it counts.
    return offCentre <= area.arc / 2 + Math.asin(radius / distance);
}
