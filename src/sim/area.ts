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

/** An area as a skill has it. */
export type SkillArea = AreaShape & {
    /**
     * For what a weapon does up close: how much its angle or its width grows with more ground, for each part that its length
     * does. At 1 both grow alike, as for a swing, and a thrust gets longer rather than wider. If left out, only the length of
     * a slice grows, and a lane stays as it is.
     */
    widens?: number;
};

/** Whatever is narrower than this goes along a line, which isn't an area to grow. In radians, about 20 degrees. */
const LINE = 0.35;
const FULL_CIRCLE = Math.PI * 2;
/** More than enough to get as close as numbers can. */
const STEPS = 12;

/**
 * How many times as long a slice gets to cover `ground` times as much, if its angle grows along. That is the `longer` for
 * which `longer² * (1 + widens * (longer - 1))` is `ground`, by Newton's method, as it has to be the same on every computer.
 */
function getLonger(ground: number, widens: number): number {
    let longer = Math.sqrt(ground);
    for (let step = 0; step < STEPS && longer > 0; step++) {
        const wider = 1 + widens * (longer - 1);
        longer -= (longer * longer * wider - ground) / (longer * (2 * wider + longer * widens));
    }
    return longer;
}

/** The same for a lane, whose ground is only its length times its width: `longer * (1 + widens * (longer - 1))`. */
function getLongerLane(ground: number, widens: number): number {
    if (widens === 0) return ground;
    const least = 1 - widens;
    return (Math.sqrt(least * least + 4 * widens * ground) - least) / (2 * widens);
}

/** An area that covers `ground` times as much, unless it is a line. Nothing gets wider than a full circle, only longer. */
export function growArea(area: SkillArea, ground: number): SkillArea {
    if (ground === 1) return area;
    if (area.width !== undefined) {
        const { range, width, widens } = area;
        if (widens === undefined) return area;
        const longer = getLongerLane(ground, widens);
        return { ...area, range: range * longer, width: width * (1 + widens * (longer - 1)) };
    }
    if (area.arc <= LINE) return area;
    const { range, arc, widens = 0 } = area;
    const longer = getLonger(ground, widens);
    const wider = arc * (1 + widens * (longer - 1));
    if (wider < FULL_CIRCLE) return { ...area, range: range * longer, arc: wider };
    const most = Math.max(arc, FULL_CIRCLE);
    return { ...area, range: range * Math.sqrt((ground * arc) / most), arc: most };
}

/** Its angle or its width, whichever it has. */
export const getWide = ({ arc, width }: AreaShape): number => arc ?? width ?? 0;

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
