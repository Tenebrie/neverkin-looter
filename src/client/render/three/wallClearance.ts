import type * as THREE from 'three/webgpu';
import type { Vec2 } from '../../../sim/world.ts';

/** How far a point in the world is from the closest wall. Negative inside. */
type ToWall = (x: number, z: number) => number;

/** Walls stand out by up to 0.16, so what is this far from them doesn't touch. */
const MARGIN = 0.3;
const WAYS = 16;
/** Enough to get out of a corner, where it goes back and forth between two walls. */
const STEPS = 24;

/** The corners that a model of these shapes reaches furthest with, seen from above, around its own middle. */
export function findOutline(...shapes: readonly THREE.BufferGeometry[]): Vec2[] {
    const furthest = Array.from({ length: WAYS }, (_, way) => {
        const angle = (way / WAYS) * Math.PI * 2;
        return { along: [Math.cos(angle), Math.sin(angle)] as const, far: -Infinity, x: 0, y: 0 };
    });
    for (const shape of shapes) {
        const position = shape.getAttribute('position');
        for (let i = 0; i < position.count; i++) {
            const [x, y] = [position.getX(i), position.getZ(i)];
            for (const best of furthest) {
                const far = x * best.along[0] + y * best.along[1];
                if (far > best.far) Object.assign(best, { far, x, y });
            }
        }
    }
    return furthest.map(({ x, y }) => ({ x, y }));
}

/**
 * Where something can stand with all of its outline clear of the walls: where it was put, or as
 * little beside that as it takes. In a place too narrow for it, it comes as close to that as it can.
 */
export function moveClear(
    { x, y }: Readonly<Vec2>,
    outline: readonly Vec2[],
    turn: number,
    toWall: ToWall,
): Vec2 {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const turned = outline.map((point) => ({
        x: point.x * cos + point.y * sin,
        y: point.y * cos - point.x * sin,
    }));
    const at = { x, y };
    for (let step = 0; step < STEPS; step++) {
        let closest = Infinity;
        let worst = at;
        for (const point of turned) {
            const corner = { x: at.x + point.x, y: at.y + point.y };
            const distance = toWall(corner.x, corner.y);
            if (distance >= closest) continue;
            closest = distance;
            worst = corner;
        }
        if (closest >= MARGIN) break;
        // The way on which the distance grows fastest.
        const near = 0.01;
        const alongX = toWall(worst.x + near, worst.y) - toWall(worst.x - near, worst.y);
        const alongY = toWall(worst.x, worst.y + near) - toWall(worst.x, worst.y - near);
        const length = Math.hypot(alongX, alongY);
        if (length === 0) break;
        const far = MARGIN - closest + 0.001;
        at.x += (alongX / length) * far;
        at.y += (alongY / length) * far;
    }
    return at;
}
