// Renames something in the code wherever it is used, as editors do.
// Usage: npm run rename -- <name> <new name> [--in <part of a path>] [--dry]
//
// `getStats` is something at the top of a file, and `SkillDef.windup` a part of it. `--in` says which
// file declares it, if several do. `--dry` only says what would change. Comments and texts that name it
// are listed rather than changed, as they may mean something else.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { formatPlace, openProject, planRename } from './renameSymbol.ts';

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
    const project = openProject(resolve(root, 'tsconfig.json'));
    const { files, count, mentions } = planRename(project, symbol, wanted, values.in);
    if (!values.dry) for (const [path, text] of files) writeFileSync(path, text);
    console.log(
        `${values.dry ? 'Would rename' : 'Renamed'} ${count} places in ${files.size} files`,
    );
    if (mentions.length > 0) {
        console.log('Still named in comments or texts, for you to read:');
        for (const place of mentions) console.log(`  ${formatPlace(place, root)}`);
    }
} catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
}
