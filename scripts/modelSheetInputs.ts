// What `npm run models:sheet` is asked to draw: the arguments, the model files they name, and
// what an inspection's files are called. Kept apart from the script, which starts a browser, so
// that they can be tested.
import { readdirSync, statSync } from 'node:fs';
import { basename, join, normalize } from 'node:path';
import { parseArgs } from 'node:util';

export const DEFAULT_SHEET = 'logs/models/sheet.png';
export const DEFAULT_INSPECTIONS = 'logs/models/inspect';
export const MODEL_SHEET_USAGE =
    'Usage: npm run models:sheet -- <glb files or folders> [--inspect] [--out logs/models/sheet.png, or a folder with --inspect]';

export interface ModelSheetArgs {
    /** Files and folders, as given. */
    inputs: string[];
    /** Whether each model gets a sheet of its own, from all sides, instead of a row of one. */
    isInspection: boolean;
    /** The sheet, or with an inspection, the folder of sheets. */
    out: string;
}

/** Reads the arguments after the script's name. Throws the usage when nothing is named. */
export function parseModelSheetArgs(args: readonly string[]): ModelSheetArgs {
    const { values, positionals } = parseArgs({
        args: [...args],
        allowPositionals: true,
        options: { out: { type: 'string' }, inspect: { type: 'boolean', default: false } },
    });
    if (positionals.length === 0) throw new Error(MODEL_SHEET_USAGE);
    const isInspection = values.inspect;
    const out = values.out ?? (isInspection ? DEFAULT_INSPECTIONS : DEFAULT_SHEET);
    return { inputs: positionals, isInspection, out };
}

/**
 * What each model's inspection files are called, without their extension: the file's name, and
 * when two files have the same name, a number after the later ones.
 */
export function nameInspections(files: readonly string[]): string[] {
    const taken = new Set<string>();
    return files.map((file) => {
        const name = basename(file).replace(/\.glb$/i, '');
        let unique = name;
        for (let number = 2; taken.has(unique); number++) unique = `${name}-${number}`;
        taken.add(unique);
        return unique;
    });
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
