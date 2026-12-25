import type { Landing, StrikeMaterial, StrikeMoment } from '../../sim/strikes.ts';
import { STRIKE_MATERIALS, STRIKE_MOMENTS } from '../../sim/strikes.ts';
import type { CueDef, CueName } from './cues.ts';

// The sounds of strikes are a table: when it is heard, and what strikes. Each cell is a cue of its own,
// and one without sounds borrows those of another, so that nothing is ever silent.

/** The cue of a cell, such as `hoofSlam`. For any material, it is only the moment, such as `slam`. */
export type CellName = StrikeMoment | `${StrikeMaterial}${Capitalize<StrikeMoment>}`;

export interface StrikeCell {
    moment: StrikeMoment;
    /** What strikes. Undefined for whatever has no material, or none with sounds of its own. */
    material: StrikeMaterial | undefined;
}

/** What each material sounds the most like, whose sounds it takes first if it has none. */
const CLOSEST: Readonly<Partial<Record<StrikeMaterial, StrikeMaterial>>> = {
    ...{ blade: 'point', point: 'blade' },
    ...{ blunt: 'hoof', hoof: 'blunt' },
};

export const getCellName = ({ moment, material }: StrikeCell): CellName =>
    material === undefined
        ? moment
        : `${material}${(moment[0]?.toUpperCase() + moment.slice(1)) as Capitalize<StrikeMoment>}`;

/** Every cell, those for any material first. */
export const CELLS: readonly StrikeCell[] = [undefined, ...STRIKE_MATERIALS].flatMap((material) =>
    STRIKE_MOMENTS.map((moment) => ({ moment, material })),
);

/** The cell that a cue is for. Undefined for the cues of anything but strikes. */
export const findCell = (cue: string): StrikeCell | undefined =>
    CELLS.find((cell) => getCellName(cell) === cue);

/**
 * The cue that a strike plays: that of its cell, or else that of the material which sounds the most like
 * it, or else the one for any material.
 */
export function findStrikeCue<Name extends string>(
    cues: Readonly<Record<Name | StrikeMoment, Pick<CueDef, 'candidates'>>>,
    { moment, material }: StrikeCell,
): Name | StrikeMoment {
    const hasSounds = (name: string): name is Name =>
        name in cues && cues[name as Name].candidates.length > 0;
    for (const one of [material, material && CLOSEST[material]]) {
        const name = getCellName({ moment, material: one });
        if (hasSounds(name)) return name;
    }
    return moment;
}

/** Everything that is heard of a strike as it lands. */
export function listLandingCues<Name extends string>(
    cues: Readonly<Record<Name | StrikeMoment, Pick<CueDef, 'candidates'>>>,
    { lands, material }: { lands: Landing; material: StrikeMaterial | undefined },
    isCritical: boolean,
): (Name | StrikeMoment | Extract<CueName, 'critical'>)[] {
    const cue = findStrikeCue(cues, { moment: lands, material });
    if (!isCritical) return [cue];
    // Something heavy stays heavy.
    return lands === 'slam' ? ['critical', cue] : ['critical'];
}
