// What `npm run models:fix` is asked to repair: the arguments. Kept apart from the script, which
// starts Blender, so that they can be tested. The model files are found as for the sheet, by
// listModelFiles in scripts/modelSheetInputs.ts.
import { parseArgs } from 'node:util';

export const DEFAULT_FIXED = 'logs/models/fixed';
/** About as many triangles as a fixed model keeps, when not told otherwise. */
export const DEFAULT_TRIANGLES = 1500;
export const MODEL_FIX_USAGE =
    'Usage: npm run models:fix -- <glb files or folders> [--triangles 1500] [--out logs/models/fixed]';

export interface ModelFixArgs {
    /** Files and folders, as given. */
    inputs: string[];
    /** About how many triangles each fixed model keeps, at most. */
    triangles: number;
    /** The folder of fixed models and their inspections. */
    out: string;
}

/** Reads the arguments after the script's name. Throws the usage when they make no sense. */
export function parseModelFixArgs(args: readonly string[]): ModelFixArgs {
    const { values, positionals } = parseArgs({
        args: [...args],
        allowPositionals: true,
        options: { out: { type: 'string' }, triangles: { type: 'string' } },
    });
    if (positionals.length === 0) throw new Error(MODEL_FIX_USAGE);
    const triangles = Number(values.triangles ?? DEFAULT_TRIANGLES);
    if (!Number.isInteger(triangles) || triangles < 4)
        throw new Error(`--triangles takes a whole number of at least 4\n${MODEL_FIX_USAGE}`);
    return { inputs: positionals, triangles, out: values.out ?? DEFAULT_FIXED };
}
