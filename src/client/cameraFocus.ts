import type { Vec2 } from '../sim/world.ts';
import type { Renderer } from './render/renderer.ts';

/** Further away than this is never on screen. */
const SIGHT = 30;

export interface CameraFocus {
    /** Where our player was drawn last, which the camera looks at. */
    readonly position: Vec2;
    moveTo(position: Vec2): void;
    /** Where a place on the ground is, as seen from there. */
    getOffset(ground: Vec2): Vec2;
    /** `margin` is how many pixels beyond the edges of the window still count. */
    isInSight(position: Vec2, margin?: number): boolean;
}

/** It goes with the picture, which stays as it was until the next one, also when the world is another by then. */
export function createCameraFocus(renderer: Pick<Renderer, 'toScreen'>): CameraFocus {
    let focus: Vec2 = { x: 0, y: 0 };
    const getOffset = ({ x, y }: Vec2) => ({ x: x - focus.x, y: y - focus.y });
    return {
        get position() {
            return focus;
        },
        moveTo(position) {
            focus = position;
        },
        getOffset,
        isInSight(position, margin = 0) {
            const { x: east, y: north } = getOffset(position);
            if (Math.hypot(east, north) > SIGHT) return false;
            const { x, y } = renderer.toScreen(position, 1);
            return (
                Math.min(x, y) >= -margin &&
                x <= window.innerWidth + margin &&
                y <= window.innerHeight + margin
            );
        },
    };
}
