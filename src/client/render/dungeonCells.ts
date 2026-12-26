import type { GroundCell, WaterCell } from '../../sim/dungeon.ts';

// Renderers import nothing from the simulation but types, and these make sure that no kind of cell is missing here.
const GROUND_CELLS: Readonly<Record<GroundCell, true>> = { '.': true, o: true, x: true };
const WATER_CELLS: Readonly<Record<WaterCell, true>> = { '~': true, ',': true };

/** Whether a cell of a dungeon's `rows` is floor, whatever stands on it. */
export const isGround = (value: string | undefined): boolean =>
    value !== undefined && Object.hasOwn(GROUND_CELLS, value);

/** Whether it is water, whatever comes out of it. */
export const isWater = (value: string | undefined): boolean =>
    value !== undefined && Object.hasOwn(WATER_CELLS, value);

export const isWall = (value: string | undefined): boolean => !isGround(value) && !isWater(value);
