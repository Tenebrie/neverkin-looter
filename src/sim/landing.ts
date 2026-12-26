import type { Ground } from './ground.ts';
import type { Vec2 } from './world.ts';

/** How closely to look for room along the way. */
const LOOK_STEP = 0.25;
/**
 * How much further than usual a leap may go to land behind something. Half of what the largest low things take up,
 * with a body on either side of them: whoever would come down in their middle gets to either side.
 */
const MOST_FURTHER = 2.6;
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

/** The spot with room that is closest to `distance` in one direction, with nothing tall before it. */
function findRoomAlong(
    ground: Ground,
    from: Vec2,
    heading: number,
    distance: number,
    radius: number,
): { spot: Vec2; distance: number; isStopped: boolean } {
    const [x, y] = [Math.cos(heading), Math.sin(heading)];
    let best = { spot: { ...from }, distance: 0, isStopped: false };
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
        if (isStopped) return { ...best, isStopped };
        if (hasRoom(ground, spot, radius)) best = { spot, distance: away, isStopped: false };
    }
    return best;
}

/**
 * Where a leap comes down: as far as it goes, or the closest place to that where a body has room, before what
 * is there or behind it. What is low can be in the way, however wide it is, but nothing tall and no water, and along a
 * wall it goes to the side.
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
    // In front of something low is where it should be, while one that a wall cuts short slides along it.
    const enough = straight.isStopped ? distance * 0.75 : distance - MOST_FURTHER;
    if (most >= enough) return spot;
    for (const detour of DETOURS) {
        const found = findRoomAlong(ground, from, heading + detour, distance, radius);
        const worth = found.distance * Math.cos(detour) - Math.abs(detour) * DETOUR_COST;
        if (worth > most) [spot, most] = [found.spot, worth];
    }
    return spot;
}
