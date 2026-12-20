import type { Vec2 } from '../sim/api.ts';

/** This far in the direction that someone faces. */
export const toVector = (facing: number, length: number): Vec2 => ({
    x: Math.cos(facing) * length,
    y: Math.sin(facing) * length,
});
