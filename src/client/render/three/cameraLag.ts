interface Spot {
    x: number;
    y: number;
}

/** It never falls further behind than this, in metres, so that nobody runs out of sight. */
const MOST = 5;
/** Whoever is this far away from one frame to the next has not run there. The camera goes along at once. */
const TELEPORTED = 6;

/**
 * Has the camera follow as if on a soft spring, which never swings past them: it takes up speed and loses it slowly, however
 * suddenly they do, so that neither a dash nor the step into each blow jolts the picture. Returns where it should look,
 * each frame, for where they are. `lag` is how many seconds it is behind whoever runs steadily.
 */
export function createCameraLag() {
    let last: Spot | undefined;
    let camera: Spot = { x: 0, y: 0 };
    let velocity: Spot = { x: 0, y: 0 };

    /** Along one axis, for someone who went steadily from one place to another. Exact, so frame rates don't matter. */
    const pull = (axis: keyof Spot, from: number, to: number, seconds: number, lag: number) => {
        const stiffness = 2 / lag;
        const speed = (to - from) / seconds;
        const off = camera[axis] - from + speed * lag;
        const change = velocity[axis] - speed + stiffness * off;
        const kept = Math.exp(-stiffness * seconds);
        const left = (off + change * seconds) * kept;
        camera[axis] = to - speed * lag + left;
        velocity[axis] = speed + change * kept - stiffness * left;
    };

    return (spot: Spot, seconds: number, lag: number): Spot => {
        const { x, y } = spot;
        const from = last ?? spot;
        const isNew = !last || Math.hypot(x - from.x, y - from.y) > TELEPORTED;
        last = { x, y };
        if (isNew || lag <= 0) {
            camera = { x, y };
            velocity = { x: 0, y: 0 };
        } else if (seconds > 0) {
            pull('x', from.x, x, seconds, lag);
            pull('y', from.y, y, seconds, lag);
            const [behindX, behindY] = [x - camera.x, y - camera.y];
            const share = MOST / Math.max(MOST, Math.hypot(behindX, behindY));
            camera = { x: x - behindX * share, y: y - behindY * share };
        }
        return { ...camera };
    };
}
