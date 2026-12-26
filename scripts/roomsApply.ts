// Writes rooms from the rift workshop into the code: into `src/content/rooms`, and into the places that have them.
// Usage: npm run rooms:apply -- <folder in logs/rooms> [--dry]
//
// It writes everything or nothing. If a drawing has something wrong with it, or the code has changed since it was drawn,
// it says so instead. `--dry` only says which files would change.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { places } from '../src/content/allPlaces.ts';
import { rooms } from '../src/content/allRooms.ts';
import { content } from '../src/content/gameContent.ts';
import { toAll } from '../src/net/messageChecks.ts';
import { toRoomChange } from '../src/net/roomChanges.ts';
import { planRoomFiles } from './roomFiles.ts';

const root = resolve(import.meta.dirname, '..');
const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { dry: { type: 'boolean', default: false } },
});
const [folder] = positionals;
if (folder === undefined) {
    console.error('Usage: npm run rooms:apply -- <folder in logs/rooms> [--dry]');
    process.exit(1);
}
try {
    const sent = JSON.parse(readFileSync(resolve(folder, 'changes.json'), 'utf8')) as {
        changes?: unknown;
    };
    const changes = toAll(sent.changes, Infinity, toRoomChange);
    if (!changes) throw new Error(`${folder} has something else than rooms`);
    const files = await planRoomFiles(changes, {
        ...{ rooms, places, props: Object.keys(content.props ?? {}) },
        read: (path) => readFileSync(resolve(root, path), 'utf8'),
    });
    for (const [path, text] of files) {
        if (!values.dry) writeFileSync(resolve(root, path), text);
        console.log(`${values.dry ? 'Would write' : 'Wrote'} ${path}`);
    }
    if (files.size === 0) console.log('The code has all of this already.');
} catch (error) {
    console.error(`Nothing was written.\n${(error as Error).message}`);
    process.exitCode = 1;
}
