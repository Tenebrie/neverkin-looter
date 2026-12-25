import type { Ground } from './ground.ts';
import type { Vec2 } from './world.ts';

/** How closely to look for room along the way. */
const LOOK_STEP = 0.25;
/** The longest stretch without room that a leap gets over, as measured from the middle of who leaps. */
const MOST_OVER = 3.2;
/** How much further than usual a leap may go to land behind something. */
const MOST_FURTHER = 1.2;
/** Where there is no room straight ahead, a leap goes this far to either side, so it slides along walls. */
const DETOURS = [15, 30, 45, 60].flatMap((degrees) => {
    const angle = (degrees * Math.PI) / 180;
    return [angle, -angle];
});
/** What a detour has to be worth, in world units for each radian. */
const DETOUR_COST = 0.6;
/** How far to either side of the middle a wall may not be either, as a part of the radius. */
const ELBOW_ROOM = 0.4;
/** Bodies may be this far from where the ground wants them and still have room. */
const TOUCH = 0.01;

function hasRoom(ground: Ground, { x, y }: Vec2, radius: number): boolean {
    const body = { position: { x, y }, velocity: { x: 0, y: 0 } };
    ground.confine(body, radius);
    return Math.hypot(body.position.x - x, body.position.y - y) <= TOUCH;
}

/** The spot with room that is closest to `distance` in one direction, with nothing tall or wide before it. */
function findRoomAlong(
    ground: Ground,
    from: Vec2,
    heading: number,
    distance: number,
    radius: number,
): { spot: Vec2; distance: number } {
    const [x, y] = [Math.cos(heading), Math.sin(heading)];
    let best = { spot: { ...from }, distance: 0 };
    const steps = Math.ceil((distance + MOST_FURTHER) / LOOK_STEP);
    for (let step = 1; step <= steps; step++) {
        const away = step * LOOK_STEP;
        // Beyond what is usual, it only gets worse once there is somewhere closer.
        if (Math.abs(away - distance) >= Math.abs(best.distance - distance)) break;
        const spot = { x: from.x + x * away, y: from.y + y * away };
        const isStopped = [-ELBOW_ROOM, 0, ELBOW_ROOM].some((part) => {
            const aside = part * radius;
            return ground.stopsLeaps({ x: spot.x - y * aside, y: spot.y + x * aside });
        });
        if (isStopped || away - best.distance > MOST_OVER) break;
        if (hasRoom(ground, spot, radius)) best = { spot, distance: away };
    }
    return best;
}

/**
 * Where a leap comes down: as far as it goes, or the closest place to that where a body has room. What is low
 * can be in the way, but nothing tall, and along a wall it goes to the side.
 */
export function findLanding(
    ground: Ground,
    from: Vec2,
    heading: number,
    distance: number,
    radius: number,
): Vec2 {
    const straight = findRoomAlong(ground, from, heading, distance, radius);
    let { spot, distance: most } = straight;
    if (most >= distance * 0.75) return spot;
    for (const detour of DETOURS) {
        const found = findRoomAlong(ground, from, heading + detour, distance, radius);
        const worth = found.distance * Math.cos(detour) - Math.abs(detour) * DETOUR_COST;
        if (worth > most) [spot, most] = [found.spot, worth];
    }
    return spot;
}
