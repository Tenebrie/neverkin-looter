interface Spot {
    x: number;
    y: number;
}

/** Faster than anyone runs, in metres per second. Up to this, the camera stays right with them. */
const KEEPS_UP = 9;
/** It never falls further behind than this, in metres, so that nobody runs out of sight. */
const MOST = 3;
/** Whoever is suddenly this far away has not run there. The camera goes along at once. */
const TELEPORTED = 6;

/**
 * Lets the camera fall behind whoever moves faster than anyone runs, and catch up smoothly, so that a dash has no jolt at
 * either end. Returns where it should look, each frame, for where they are.
 */
export function createCameraLag() {
    let last: Spot | undefined;
    let behind: Spot = { x: 0, y: 0 };
    return ({ x, y }: Spot, seconds: number, lag: number): Spot => {
        const [byX, byY] = last ? [x - last.x, y - last.y] : [0, 0];
        last = { x, y };
        const moved = Math.hypot(byX, byY);
        if (lag <= 0 || moved > TELEPORTED) {
            behind = { x: 0, y: 0 };
            return { x, y };
        }
        const tooFast = moved > 0 ? Math.max(0, moved - KEEPS_UP * seconds) / moved : 0;
        const kept = Math.exp(-seconds / lag);
        behind = { x: (behind.x + byX * tooFast) * kept, y: (behind.y + byY * tooFast) * kept };
        const far = Math.hypot(behind.x, behind.y);
        if (far > MOST) behind = { x: (behind.x / far) * MOST, y: (behind.y / far) * MOST };
        return { x: x - behind.x, y: y - behind.y };
    };
}
