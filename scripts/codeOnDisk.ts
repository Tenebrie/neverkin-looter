import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

/** What a script and everything of ours that it imports do, by file, without comments and types. */
export function readCode(entry: string): ReadonlyMap<string, string> {
    const codes = new Map<string, string>();
    const visit = (file: string) => {
        if (codes.has(file)) return;
        const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
            fileName: file,
            compilerOptions: {
                module: ts.ModuleKind.ESNext,
                target: ts.ScriptTarget.ESNext,
                removeComments: true,
            },
        });
        codes.set(file, outputText);
        for (const { fileName } of ts.preProcessFile(outputText).importedFiles)
            if (fileName.startsWith('.')) visit(resolve(dirname(file), fileName));
    };
    visit(resolve(entry));
    return codes;
}

/**
 * Remembers the code of a script that runs for long. Returns whether starting it again would run other
 * code by now, as Node only reads it at the start.
 */
export function rememberCode(entry: string): () => boolean {
    const read = () => JSON.stringify([...readCode(entry)]);
    const started = read();
    return () => {
        try {
            return read() !== started;
        } catch {
            // One of its files is gone.
            return true;
        }
    };
}
