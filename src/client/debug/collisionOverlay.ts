import type { Ground } from '../../sim/ground.ts';
import type { Vec2 } from '../../sim/world.ts';
import type { SpotState } from '../townWays.ts';
import { getTownWays } from '../townWays.ts';
import type { Destination } from '../walkToGoal.ts';
import { createOverlayCanvas } from './overlayCanvas.ts';

/** How far around the player to look, in metres. */
const SIGHT = 16;
const COLORS: Record<SpotState, string> = {
    free: 'rgb(90 230 140 / 45%)',
    tight: 'rgb(255 190 60 / 95%)',
    taken: 'rgb(255 80 80 / 60%)',
};
const WAY = '#ffffff';

/**
 * A debug view of what is in the way in town, and how clicks get around it: green where there is room to walk, orange where
 * one only just fits and no way leads, and red where something stands. The white line is the way to what
 * was clicked, or without that, to the pointer. Turned on and off with `debug collision`.
 */
export function createCollisionOverlay(host: HTMLElement) {
    const overlay = createOverlayCanvas(host, 'collision');
    let isOn = false;
    return {
        shows: 'where one can walk in town, and the way to the pointer or to what was clicked',
        get isOn() {
            return isOn;
        },
        toggle() {
            isOn = !isOn;
        },
        /** Cheap to call every frame, and free while it is off. */
        show(
            { ground, radius, from }: { ground: Ground; radius: number; from: Vec2 },
            destination: Destination | undefined,
            pointed: Vec2,
            toScreen: (ground: Vec2, height: number) => Vec2,
        ): void {
            const pen = overlay.begin(isOn && ground.isTown(from));
            if (!pen) return;
            const { context, scale } = pen;
            const ways = getTownWays(ground, radius);
            for (const { position, state } of ways.look(from, SIGHT)) {
                const { x, y } = toScreen(position, 0);
                const size = (state === 'tight' ? 4 : 3) * scale;
                context.fillStyle = COLORS[state];
                context.fillRect(x * scale - size / 2, y * scale - size / 2, size, size);
            }
            const goal = destination
                ? { position: destination.position, reach: destination.stalledReach }
                : { position: pointed, reach: 0.5 };
            context.strokeStyle = WAY;
            context.lineWidth = 3 * scale;
            context.beginPath();
            for (const spot of [from, ...ways.trace(from, goal)]) {
                const { x, y } = toScreen(spot, 0);
                context.lineTo(x * scale, y * scale);
            }
            context.stroke();
        },
    };
}
