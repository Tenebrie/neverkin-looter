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
import { quoteWord } from '../terminal/commandLine.ts';
import type { Migration } from './migrations/allMigrations.ts';
import { getFormat, migrations as allMigrations } from './migrations/allMigrations.ts';
import { nameReport } from './reportLog.ts';
import type { ReadSave, SaveData } from './saveFormat.ts';
import { readSave, SaveError, writeSave } from './saveFormat.ts';

/** How many ordinary older copies there are, and how far apart. */
const OLDER_COPIES = 5;
const COPY_EVERY_MS = 10 * 60 * 1000;
/** How many days have a copy, of those on which someone played. */
const DAILY_COPIES = 14;

/** Names are also names of files. */
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,59}$/u;

export type SaveFile = ReturnType<typeof createSaveFile>;

/**
 * Keeps a game in a JSON file. Beside `play.json`, the folder `play` holds copies: `named` by the
 * players, those from `beforeUpgrade` to a newer format, some `older` ones, a `daily` one from before
 * the first change of each day, and `broken` files. Only older and daily ones are ever cleared away,
 * and of those only what this version can read.
 *
 * A file that this version can't use is left alone, and so are its copies. Going on from one of the
 * copies puts it aside, see `release`.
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
        daily: join(copies, 'daily'),
        broken: join(copies, 'broken'),
    };
    /** Where `load` looks for names, in this order. */
    const loadable = [folders.named, folders.beforeUpgrade, folders.older, folders.daily];

    /** Why the file is left alone from now on. */
    let blocked: string | undefined;
    /** Whether going on from a copy ends that: what to do with the file then. */
    let putAside: (() => string) | undefined;
    /** Why the last attempt failed. The next may not. */
    let failed: string | undefined;
    /** Whether what the file holds is kept elsewhere, and can be written over. */
    let isPutAside = false;
    /** What the file holds, as far as we know. Undefined if there is none. */
    let known: string | undefined;
    /** What to copy before the first save in a newer format. */
    let original: { text: string; from: number } | undefined;

    const block = (why: string, advice = '') => {
        blocked = `${why}. Nothing is saved from now on.${advice}`;
        putAside = undefined;
        log(blocked);
    };
    /** Never leaves half a file behind under this name. */
    const replaceFile = (file: string, text: string) => {
        mkdirSync(dirname(file), { recursive: true });
        const temporary = `${file}.${process.pid}.tmp`;
        // On the disk before it takes the place of the last one, or a power cut could leave neither.
        writeFileSync(temporary, text, { flush: true });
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
    const pathOf = (folder: string, name: string) => join(folder, `${name}.json`);
    /** A copy, if this version can use it. */
    const readCopy = (folder: string, name: string): ReadSave | undefined => {
        try {
            return readSave(readFileSync(pathOf(folder, name), 'utf8'), migrations);
        } catch {
            return undefined;
        }
    };
    /** Clears away all but the newest. What can't be read may be all there is for another version. */
    const clear = (folder: string, kept: number) => {
        const readable = list(folder).filter((name) => readCopy(folder, name));
        for (const name of readable.slice(kept)) rmSync(pathOf(folder, name));
    };
    /** Copies what the file held so far, if it is time for that. */
    const copyRegularly = (text: string) => {
        const [day = ''] = nameReport(now(), '').split('_');
        if (!existsSync(pathOf(folders.daily, `daily-${day}`))) {
            replaceFile(pathOf(folders.daily, `daily-${day}`), text);
            clear(folders.daily, DAILY_COPIES);
        }
        const [newest] = list(folders.older);
        const age =
            newest === undefined
                ? Infinity
                : now().getTime() - statSync(pathOf(folders.older, newest)).mtimeMs;
        if (age < COPY_EVERY_MS) return;
        addCopy(folders.older, 'older-', text);
        clear(folders.older, OLDER_COPIES);
    };

    const read = (text: string): SaveData => {
        const { data, from }: ReadSave = readSave(text, migrations);
        if (from < getFormat(migrations)) original = { text, from };
        return data;
    };
    /** The newest of some copies that can be read, and where it is. */
    const findNewest = (among: readonly string[]) =>
        among
            .flatMap((folder) =>
                list(folder).map((name) => ({
                    ...{ folder, name },
                    at: statSync(pathOf(folder, name)).mtimeMs,
                })),
            )
            .sort((a, b) => b.at - a.at)
            .find(({ folder, name }) => readCopy(folder, name));

    /** Leaves the file alone, until someone goes on from a copy. */
    const leave = (why: string, moveAside: () => string) => {
        const newest = findNewest(loadable);
        const advice = newest
            ? ` To go on from the last copy that this version can use: load ${quoteWord(newest.name)}`
            : ' There is no copy that this version can use';
        block(`${title} is left as it is. ${why}`, advice);
        putAside = moveAside;
    };
    /** Keeps the file with the broken ones. Returns where. */
    const moveToBroken = (): string => {
        mkdirSync(folders.broken, { recursive: true });
        const aside = join(folders.broken, `${nameReport(now(), '')}-${process.pid}.json`);
        renameSync(path, aside);
        return aside;
    };
    /** Goes on from a copy in place of a broken file. */
    const recover = (why: string): SaveData | undefined => {
        const regular = [folders.older, folders.daily];
        const newest = findNewest(regular);
        if (!newest && regular.some((folder) => list(folder).length > 0)) {
            // Starting empty would soon take the place of whatever another version could read.
            leave(`It can't be read, and neither can its older copies: ${why}`, moveToBroken);
            return undefined;
        }
        try {
            const aside = moveToBroken();
            known = undefined;
            log(`${title} can't be read: ${why}. It is kept as ${aside}.`);
        } catch (problem) {
            block(`${title} can't be read, nor moved aside: ${(problem as Error).message}`);
            return undefined;
        }
        if (!newest) return undefined;
        log(`Going on from the copy ${newest.name} instead.`);
        return read(readFileSync(pathOf(newest.folder, newest.name), 'utf8'));
    };
    const start = (): SaveData | undefined => {
        try {
            const text = readIfThere(path);
            if (text === undefined) return undefined;
            known = text;
            return read(text);
        } catch (error) {
            const why = (error as Error).message;
            if (!(error instanceof SaveError)) block(`${title} is left as it is. ${why}`);
            else if (error.reason === 'broken') return recover(why);
            else
                leave(why, () => {
                    const text = readFileSync(path, 'utf8');
                    return addCopy(folders.named, 'from-another-version-', text);
                });
            return undefined;
        }
    };
    const found = start();

    const checkUsable = () => {
        if (blocked !== undefined) throw new CommandError(blocked);
    };

    const checkLoadable = () => {
        if (!putAside) checkUsable();
    };

    return {
        /** What the file held at the start, in the current format. */
        found,
        /** Why nothing is saved at the moment, if so. */
        get problem(): string | undefined {
            return blocked ?? failed;
        },

        /** Whether the file is left alone, because it can't be used safely. */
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
                else if (there !== undefined && !isPutAside) copyRegularly(there);
                original = undefined;
                isPutAside = false;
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
        getNames: (): string[] => (blocked === undefined || putAside ? loadable.flatMap(list) : []),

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

        /** Keeps a copy before something is lost from the game, and returns its name. */
        keepBefore(what: 'load' | 'reset' | 'delete', data: SaveData): string {
            checkLoadable();
            try {
                return addCopy(folders.named, `before-${what}-`, writeSave(data, migrations));
            } catch (error) {
                throw new CommandError(
                    `Nothing was changed, because no copy could be kept: ${(error as Error).message}`,
                );
            }
        },

        /**
         * Call before going on from a copy. A file that was left alone is put aside first, so that it
         * can be saved to again. Returns where, if there was one. Throws a `CommandError` if it can't.
         */
        release(): string | undefined {
            checkLoadable();
            if (!putAside) return undefined;
            let aside: string | undefined;
            try {
                const there = readIfThere(path);
                if (there !== undefined && there !== known)
                    throw new Error('something else has changed it since');
                aside = there === undefined ? undefined : putAside();
                known = there;
            } catch (error) {
                throw new CommandError(
                    `Nothing was changed, because ${title} can't be put aside: ${(error as Error).message}`,
                );
            }
            isPutAside = true;
            [putAside, blocked, original] = [undefined, undefined, undefined];
            return aside;
        },

        /** Reads a copy. Throws a `CommandError` if there is none or it can't be used. */
        open(name: string): SaveData {
            checkLoadable();
            const folder = NAME.test(name) ? findFolder(name) : undefined;
            if (folder === undefined) throw new CommandError(`Nothing is saved as ${name}`);
            try {
                const text = readFileSync(join(folder, `${name}.json`), 'utf8');
                const { data, from } = readSave(text, migrations);
                // Older copies are cleared away at some point, and others are not.
                if (
                    (folder === folders.older || folder === folders.daily) &&
                    from < getFormat(migrations)
                )
                    copyBeforeUpgrade({ text, from });
                return data;
            } catch (error) {
                throw new CommandError(`${name} can't be loaded. ${(error as Error).message}`);
            }
        },
    };
}
