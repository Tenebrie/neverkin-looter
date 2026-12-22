import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { CommandError } from '../terminal/commandError.ts';
import type { Migration } from './migrations/allMigrations.ts';
import { getFormat, migrations as allMigrations } from './migrations/allMigrations.ts';
import { nameReport } from './reportLog.ts';
import type { ReadSave, SaveData } from './saveFormat.ts';
import { readSave, SaveError, writeSave } from './saveFormat.ts';

/** How many ordinary older copies there are, and how far apart. */
const OLDER_COPIES = 5;
const COPY_EVERY_MS = 10 * 60 * 1000;

/** Names are also names of files. */
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,59}$/u;

export type SaveFile = ReturnType<typeof createSaveFile>;

/**
 * Keeps a game in a JSON file. Beside `play.json`, the folder `play` holds copies: `named` by the
 * players, some `older` ones, those from `beforeUpgrade` to a newer format, which are never cleared
 * away, and `broken` ones that couldn't be read.
 */
export function createSaveFile(
    path: string,
    {
        migrations = allMigrations,
        now = () => new Date(),
        log = (line: string) => console.warn(line),
    }: { migrations?: readonly Migration[]; now?: () => Date; log?: (line: string) => void } = {},
) {
    const title = basename(path);
    const copies = join(dirname(path), basename(path, '.json'));
    const folders = {
        named: join(copies, 'named'),
        beforeUpgrade: join(copies, 'beforeUpgrade'),
        older: join(copies, 'older'),
        broken: join(copies, 'broken'),
    };
    /** Where `load` looks for names, in this order. */
    const loadable = [folders.named, folders.beforeUpgrade, folders.older];

    /** Why the file is left alone from now on. */
    let blocked: string | undefined;
    /** Why the last attempt failed. The next may not. */
    let failed: string | undefined;
    /** What the file holds, as far as we know. Undefined if there is none. */
    let known: string | undefined;
    /** What to copy before the first save in a newer format. */
    let original: { text: string; from: number } | undefined;

    const block = (why: string) => {
        blocked = `${why}. Nothing is saved from now on.`;
        log(blocked);
    };
    /** Never leaves half a file behind under this name. */
    const replaceFile = (file: string, text: string) => {
        mkdirSync(dirname(file), { recursive: true });
        const temporary = `${file}.${process.pid}.tmp`;
        writeFileSync(temporary, text);
        renameSync(temporary, file);
    };
    const readIfThere = (file: string) =>
        existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    /** The names of the copies in a folder, the newest first. */
    const list = (folder: string): string[] => {
        if (!existsSync(folder)) return [];
        return readdirSync(folder)
            .filter((file) => file.endsWith('.json'))
            .map((file) => ({ file, at: statSync(join(folder, file)).mtimeMs }))
            .sort((a, b) => b.at - a.at || b.file.localeCompare(a.file))
            .map(({ file }) => basename(file, '.json'));
    };
    const findFolder = (name: string) =>
        loadable.find((folder) => existsSync(join(folder, `${name}.json`)));
    /** Adds a copy under a name that nothing has yet, which it returns. */
    const addCopy = (folder: string, prefix: string, text: string): string => {
        const wanted = `${prefix}${nameReport(now(), '')}`;
        let name = wanted;
        for (let count = 2; existsSync(join(folder, `${name}.json`)); count++)
            name = `${wanted}-${count}`;
        replaceFile(join(folder, `${name}.json`), text);
        return name;
    };
    const copyBeforeUpgrade = ({ text, from }: { text: string; from: number }) =>
        addCopy(folders.beforeUpgrade, `before-upgrade-from-${from}-`, text);
    const copyOlder = (text: string) => {
        const [newest] = list(folders.older);
        const age =
            newest === undefined
                ? Infinity
                : now().getTime() - statSync(join(folders.older, `${newest}.json`)).mtimeMs;
        if (age < COPY_EVERY_MS) return;
        addCopy(folders.older, 'older-', text);
        for (const name of list(folders.older).slice(OLDER_COPIES))
            rmSync(join(folders.older, `${name}.json`));
    };

    const read = (text: string): SaveData => {
        const { data, from }: ReadSave = readSave(text, migrations);
        if (from < getFormat(migrations)) original = { text, from };
        return data;
    };
    /** The newest older copy that can be read, for when the file itself can't. */
    const readOlder = (): SaveData | undefined => {
        for (const name of list(folders.older)) {
            try {
                const data = read(readFileSync(join(folders.older, `${name}.json`), 'utf8'));
                log(`Going on from the copy ${name} instead.`);
                return data;
            } catch {
                // An even older one may do.
            }
        }
        return undefined;
    };
    const start = (): SaveData | undefined => {
        try {
            const text = readIfThere(path);
            if (text === undefined) return undefined;
            known = text;
            return read(text);
        } catch (error) {
            const why = (error as Error).message;
            if (!(error instanceof SaveError) || error.reason !== 'broken') {
                block(`${title} is left as it is. ${why}`);
                return undefined;
            }
            try {
                mkdirSync(folders.broken, { recursive: true });
                const aside = join(folders.broken, `${nameReport(now(), '')}-${process.pid}.json`);
                renameSync(path, aside);
                known = undefined;
                log(`${title} can't be read: ${why}. It is kept as ${aside}.`);
            } catch (problem) {
                block(`${title} can't be read, nor moved aside: ${(problem as Error).message}`);
                return undefined;
            }
            return readOlder();
        }
    };
    const found = start();

    const checkUsable = () => {
        if (blocked !== undefined) throw new CommandError(blocked);
    };

    return {
        /** What the file held at the start, in the current format. */
        found,
        /** Why nothing is saved at the moment, if so. */
        get problem(): string | undefined {
            return blocked ?? failed;
        },

        /** Whether the file is left alone for good, because it can't be used safely. */
        get isBlocked(): boolean {
            return blocked !== undefined;
        },

        /** Saves the game, unless nothing has changed. Never throws, see `problem`. */
        write(data: SaveData): void {
            if (blocked !== undefined) return;
            const text = writeSave(data, migrations);
            if (text === known) return;
            try {
                const there = readIfThere(path);
                // Not over what another server saved, or someone changed by hand. If it is gone, it
                // comes back.
                if (there !== undefined && there !== known) {
                    block(`Something else has changed ${title}, such as another running game`);
                    return;
                }
                if (original) copyBeforeUpgrade(original);
                original = undefined;
                if (there !== undefined) copyOlder(there);
                replaceFile(path, text);
                known = text;
                if (failed !== undefined) log(`${title} is saved again.`);
                failed = undefined;
            } catch (error) {
                const isNew = failed === undefined;
                failed = `${title} can't be saved: ${(error as Error).message}`;
                if (isNew) log(failed);
            }
        },

        /** What `load` can go back to: what players named first, and then the other copies. */
        getNames: (): string[] => (blocked === undefined ? loadable.flatMap(list) : []),

        /** Keeps a copy under a name. Throws a `CommandError` if it can't. */
        keep(name: string, data: SaveData, { replace = false } = {}): void {
            checkUsable();
            if (!NAME.test(name))
                throw new CommandError(
                    'A name has up to 60 letters, digits, spaces, dashes and underscores, and starts with a letter or digit',
                );
            const folder = findFolder(name);
            if (folder !== undefined && folder !== folders.named)
                throw new CommandError(`${name} is a copy that the game made. Choose another name`);
            if (folder !== undefined && !replace)
                throw new CommandError(
                    `There is a ${name} already. To replace it: save "${name}" --replace`,
                );
            try {
                replaceFile(join(folders.named, `${name}.json`), writeSave(data, migrations));
            } catch (error) {
                throw new CommandError(`It can't be saved: ${(error as Error).message}`);
            }
        },

        /** Keeps a copy before something replaces the game, and returns its name. */
        keepBefore(what: 'load' | 'reset', data: SaveData): string {
            checkUsable();
            try {
                return addCopy(folders.named, `before-${what}-`, writeSave(data, migrations));
            } catch (error) {
                throw new CommandError(
                    `Nothing was changed, because no copy could be kept: ${(error as Error).message}`,
                );
            }
        },

        /** Reads a copy. Throws a `CommandError` if there is none or it can't be used. */
        open(name: string): SaveData {
            checkUsable();
            const folder = NAME.test(name) ? findFolder(name) : undefined;
            if (folder === undefined) throw new CommandError(`Nothing is saved as ${name}`);
            try {
                const text = readFileSync(join(folder, `${name}.json`), 'utf8');
                const { data, from } = readSave(text, migrations);
                // Older copies are cleared away at some point, and others are not.
                if (folder === folders.older && from < getFormat(migrations))
                    copyBeforeUpgrade({ text, from });
                return data;
            } catch (error) {
                throw new CommandError(`${name} can't be loaded. ${(error as Error).message}`);
            }
        },
    };
}
