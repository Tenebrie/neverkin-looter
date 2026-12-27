/** How someone is built, each 1 for the usual. */
export interface PersonBuild {
    size: number;
    shoulders: number;
    waist: number;
    hips: number;
    /** How far the belly reaches forward. */
    belly: number;
    /** How far the whole body reaches forward and back. The usual, if missing. */
    depth?: number;
}

export type Ring = readonly [y: number, x: number, front: number, back: number, side: number];

/** The rings of the hips and of the chest, which overlap at the waist. */
export function getTorso({
    shoulders,
    waist,
    hips,
    belly,
    depth = 1,
}: PersonBuild): Record<'hips' | 'chest', Ring[]> {
    const front = (reach: number) => reach + (belly - 1) * 0.12;
    /** Slimmer or wider all around. */
    const slim = (reach: number) => reach + (waist - 1) * 0.06;
    const shape: Record<'hips' | 'chest', Ring[]> = {
        hips: [
            [-0.1, 0, 0.1, 0.11, 0.13 * hips],
            [-0.02, -0.005, front(0.125), 0.14, 0.175 * hips],
            [0.08, 0, front(0.12), 0.125, 0.165 * hips],
            [0.17, 0, front(slim(0.105)), slim(0.1), 0.135 * hips * waist],
            [0.24, 0, front(slim(0.105)), slim(0.1), 0.13 * hips * waist],
        ],
        chest: [
            [0.17, 0, front(slim(0.105)), slim(0.1), 0.13 * waist],
            [0.27, 0, front(slim(0.115)), slim(0.105), 0.14 * shoulders * waist],
            [0.36, 0.01, 0.14, 0.115, 0.165 * shoulders],
            [0.43, 0.005, 0.135, 0.12, 0.18 * shoulders],
            [0.5, 0, 0.105, 0.11, 0.2 * shoulders],
            [0.535, 0, 0.09, 0.095, 0.17 * shoulders],
            [0.565, 0, 0.06, 0.07, 0.09],
            [0.59, 0, 0.05, 0.055, 0.055],
            [0.7, 0.005, 0.047, 0.05, 0.05],
        ],
    };
    const flatten = ([y, x, ahead, behind, side]: Ring): Ring => [
        y,
        x,
        ahead * depth,
        behind * depth,
        side,
    ];
    return { hips: shape.hips.map(flatten), chest: shape.chest.map(flatten) };
}

/** From the widest of the hips up to the neck, for what is worn around it. */
export function getTorsoOutline(build: PersonBuild): Ring[] {
    const { hips, chest } = getTorso(build);
    return [...hips.slice(1), ...chest.slice(1)];
}
