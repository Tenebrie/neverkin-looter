import type { GroundDef } from '../../../sim/tileset.ts';

/** What a floor is laid with, see `createGroundMaterial`. */
export type Paving = GroundDef['slabs'];

interface Place {
    x: number;
    y: number;
}
export interface Crossing {
    at: Place;
    /** The way that the joint goes, 1 long. */
    along: Place;
}
/** Where the way from one place to another first comes to a joint between slabs. */
export type FindCrossing = (from: Place, to: Place) => Crossing | undefined;

/** The same as `hash` in shaders, for whole numbers that aren't negative. */
export function hashAsShaders(seed: number): number {
    const state = (Math.imul(seed, 747796405) + 2891336453) >>> 0;
    const word = Math.imul((state >>> ((state >>> 28) + 4)) ^ state, 277803737) >>> 0;
    return (((word >>> 22) ^ word) >>> 0) / 2 ** 32;
}

const getRow = ({ depth }: Paving, y: number) => Math.floor(y / depth);
/** How far along a row its slabs are moved, as a part of one. */
const getShift = ({ stagger = 0.7 }: Paving, row: number) => hashAsShaders(row + 500) * stagger;

/** The colour of the slab at a place in the world, from 0 for the first of `colors` to 1 for the other. */
export function getSlabShade(paving: Paving, { x, y }: Place): number {
    const row = getRow(paving, y);
    const slab = Math.floor(x / paving.width + getShift(paving, row));
    return hashAsShaders(slab + row * 57 + 9000);
}

/** Finds the joints that `createGroundMaterial` draws, in the world. Those of its cobbles are too small to matter. */
export function createCrossingFinder(paving: Paving): FindCrossing {
    const { width, depth } = paving;
    return (from, to) => {
        const row = getRow(paving, from.y);
        const across = to.y - from.y;
        const along = to.x - from.x;
        const crossings: (Crossing & { share: number })[] = [];
        const add = (share: number, way: Place) => {
            if (share > 0 && share < 1)
                crossings.push({
                    at: { x: from.x + along * share, y: from.y + across * share },
                    along: way,
                    share,
                });
        };
        // The side of its row that it goes to, and the ends of the slab that it is on.
        if (across !== 0)
            add(((across > 0 ? row + 1 : row) * depth - from.y) / across, { x: 1, y: 0 });
        if (along !== 0) {
            const shift = getShift(paving, row);
            const slab = Math.floor(from.x / width + shift);
            add((((along > 0 ? slab + 1 : slab) - shift) * width - from.x) / along, { x: 0, y: 1 });
        }
        return crossings.sort((one, other) => one.share - other.share)[0];
    };
}
