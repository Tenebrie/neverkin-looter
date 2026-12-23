// Renames something in the code wherever it is used, as editors do.
// Usage: npm run rename -- <name> <new name> [--in <part of a path>] [--dry]
//
// `getStats` is something at the top of a file, and `SkillDef.windup` a part of it. `--in` says which
// file declares it, if several do. `--dry` only says what would change. Comments and texts that name it
// are listed rather than changed, as they may mean something else. So are places that no longer fit.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Place } from './renameSymbol.ts';
import { findErrors, formatPlace, openProject, planRename } from './renameSymbol.ts';

const root = resolve(import.meta.dirname, '..');
const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { in: { type: 'string' }, dry: { type: 'boolean', default: false } },
});
const [symbol, wanted] = positionals;
if (symbol === undefined || wanted === undefined) {
    console.error('Usage: npm run rename -- <name> <new name> [--in <part of a path>] [--dry]');
    process.exit(1);
}
try {
    const config = resolve(root, 'tsconfig.json');
    const project = openProject(config);
    const { files, count, mentions } = planRename(project, symbol, wanted, values.in);
    if (!values.dry) for (const [path, text] of files) writeFileSync(path, text);
    console.log(
        `${values.dry ? 'Would rename' : 'Renamed'} ${count} places in ${files.size} files`,
    );
    const list = (title: string, places: readonly Place[]) => {
        if (places.length > 0) console.log(title);
        for (const place of places) console.log(`  ${formatPlace(place, root)}`);
    };
    list('Still named in comments or texts, for you to read:', mentions);
    list('No longer fits the types, for you to fix:', findErrors(openProject(config, files)));
} catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
}
