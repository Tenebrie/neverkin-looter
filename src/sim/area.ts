import type { Vec2 } from './world.ts';

/** A slice of a circle, or all of it. */
export interface Slice {
    range: number;
    /** The full angle, in radians. */
    arc: number;
    width?: undefined;
}

/** A lane straight ahead, as wide everywhere: whatever rolls or flies along it touches all of it. */
export interface Lane {
    /** How long it is. */
    range: number;
    width: number;
    arc?: undefined;
}

/** What ground something covers, from where it comes from. */
export type AreaShape = Slice | Lane;

/** A slice of a circle, or a lane, on the ground. */
export type Area = AreaShape & {
    /** The tip of a slice, or the middle of the near end of a lane. */
    position: Vec2;
    facing: number;
};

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
    if (area.width !== undefined) {
        const [cos, sin] = [Math.cos(area.facing), Math.sin(area.facing)];
        const [along, aside] = [x * cos + y * sin, Math.abs(y * cos - x * sin)];
        // From the closest point of the lane.
        const ahead = along - Math.min(area.range, Math.max(0, along));
        return Math.hypot(ahead, Math.max(0, aside - area.width / 2)) <= radius;
    }
    const distance = Math.hypot(x, y);
    if (distance > area.range + radius) return false;
    if (distance <= radius) return true;
    const angle = Math.atan2(y, x) - area.facing;
    const offCentre = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    // Widen the slice by the body's apparent size, so grazing it counts.
    return offCentre <= area.arc / 2 + Math.asin(radius / distance);
}
