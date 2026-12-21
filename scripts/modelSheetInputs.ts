// What `npm run models:sheet` is asked to draw: the arguments, and the model files they name. Kept
// apart from the script, which starts a browser, so that they can be tested.
import { readdirSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { parseArgs } from 'node:util';

export const DEFAULT_SHEET = 'logs/models/sheet.png';
export const MODEL_SHEET_USAGE =
    'Usage: npm run models:sheet -- <glb files or folders> [--out logs/models/sheet.png]';

export interface ModelSheetArgs {
    /** Files and folders, as given. */
    inputs: string[];
    out: string;
}

/** Reads the arguments after the script's name. Throws the usage when nothing is named. */
export function parseModelSheetArgs(args: readonly string[]): ModelSheetArgs {
    const { values, positionals } = parseArgs({
        args: [...args],
        allowPositionals: true,
        options: { out: { type: 'string', default: DEFAULT_SHEET } },
    });
    if (positionals.length === 0) throw new Error(MODEL_SHEET_USAGE);
    return { inputs: positionals, out: values.out };
}

const isModel = (path: string) => path.toLowerCase().endsWith('.glb');

/**
 * The GLB files that the inputs name, in the order given. A folder gives every GLB file inside it
 * and its subfolders, sorted by path, and a file is taken as it is. Each file is listed once.
 */
export function listModelFiles(inputs: readonly string[]): string[] {
    const found: string[] = [];
    const collect = (path: string, isNamed: boolean) => {
        let isFolder;
        try {
            isFolder = statSync(path).isDirectory();
        } catch {
            throw new Error(`No such file or folder: ${path}`);
        }
        if (isFolder) {
            const names = readdirSync(path).sort();
            for (const name of names) collect(join(path, name), false);
        } else if (isModel(path)) {
            found.push(normalize(path));
        } else if (isNamed) {
            throw new Error(`Not a GLB file: ${path}`);
        }
    };
    for (const input of inputs) collect(input, true);
    if (found.length === 0) throw new Error(`No GLB files in ${inputs.join(', ')}`);
    return [...new Set(found)];
}
