import * as THREE from 'three/webgpu';
import type { Paint } from './loftShapes.ts';
import { createLoft, mute } from './loftShapes.ts';
import { finishStripes } from './monsters/dockRig.ts';

const STEEL = mute(0xaeb4b8, 0.7, 1.05);
const LABEL = mute(0x8a3a40, 0.8, 1);
const PALE = mute(0xe9e2d2, 0.9, 1);
const SIDES = 8;

const paint = new THREE.Color();

/**
 * A tin of something, standing on y = 0 and one unit tall, with a label around it that says nothing. What comes out
 * of a Vendling, and what it wears as a hat.
 */
export function createTinShape(scale = 1): THREE.BufferGeometry {
    const ring = (y: number, radius: number) => ({
        at: [0, y * scale, 0] as const,
        size: [radius * scale, radius * scale] as const,
    });
    const shape = createLoft(
        [
            ring(0, 0.34),
            ring(0.12, 0.38),
            ring(0.46, 0.38),
            ring(0.62, 0.38),
            ring(0.88, 0.38),
            ring(1, 0.34),
        ],
        { up: [1, 0, 0], sides: SIDES, start: 0, end: 0 },
    );
    const colors = [STEEL, LABEL, PALE, LABEL, STEEL];
    const byRing = (gap: number, ...[, normal]: Parameters<Paint>) =>
        paint.copy(colors[gap] ?? STEEL).multiplyScalar(normal.y > 0.8 ? 1.1 : 1);
    return finishStripes(shape, SIDES, byRing);
}
