import type * as THREE from 'three/webgpu';
import { four } from './instances.ts';
import { createFloorPaint } from './floorPaint.ts';

/**
 * Light that falls on the floor from something above it. Far cheaper than a real light, so everything that flies may have
 * one. `shape` is half the width and the brightness, and `tint` the colour.
 */
export const createFloorLights = (scene: THREE.Scene) =>
    createFloorPaint(
        scene,
        { height: 0.028, order: -4, names: ['tint'], capacity: 96 },
        (point) => {
            const [shape, tint] = [four('shape'), four('tint')];
            const away = point.dot(point);
            const edge = away.oneMinus().max(0);
            // As under a lamp: brightest right below it, and it reaches far, but ends without an edge.
            const falling = edge.mul(edge).div(away.mul(5).add(1)).mul(shape.y);
            return { light: tint.xyz.mul(falling).mul(0.42), floor: falling.mul(0.5).add(1) };
        },
    );
