import type { JsonRecord } from './migrations/allMigrations.ts';
import { getFormat, migrations } from './migrations/allMigrations.ts';
import { to4SwordsAndRapiers } from './migrations/to4SwordsAndRapiers.ts';
import { to5StatPoints } from './migrations/to5StatPoints.ts';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { JPEG_DATA_URL } from '../net/protocol.ts';
import type { PageReport } from '../net/pageReport.ts';
import type { RoomDraftEntry } from '../net/roomChanges.ts';
import type { WorkshopReport } from '../net/workshopChanges.ts';
import type { Account } from '../sim/accounts.ts';
import { EMPTY_COLLECTION } from '../sim/collection.ts';
import type { World } from '../sim/world.ts';
import type { IssueReport, Monitor } from './game.ts';

/** How many words of the note go into the name of a report, and how many letters at most. */
const NAME_WORDS = 5;
const NAME_LETTERS = 40;

/** Where a report without a world can be from, as its `report.json` says, and what is in there instead. */
const WORLDLESS = {
    workshop:
        'the item workshop, which has no world to load. Its report.json has the address and the draft',
    rooms: 'the rift workshop, which has no world to load. Its report.json has the address and the draft',
    moves: 'the stage of the moves, which has no world to load. Its report.json has the address and the moment',
} as const;

/** A report on how a move looks, from `npm run moves:show`. */
export interface MoveReport {
    note: string;
    /** A JPEG data URL of the moment. */
    image: string;
    /** Which move, on whom, with what, seen from where and at which moment. */
    moment: Record<string, unknown>;
}

/** JSON has no `Infinity`, which buffs that never run out have, so such numbers are written as this. */
const NON_FINITE = '$number';

/**
 * Keeps each report in a folder of its own, named after its time and note: `screenshot.jpg`,
 * `report.json` with what is known about it, and `world.json` to load with `loadReportedWorld`. Those
 * from the workshops and the stage of the moves have no world, and say that they are from there.
 * `commit` is what the server runs, which tells a report on something since fixed from a new one.
 * `mark` is told the name and note of each, so that measurements around it can be found.
 */
export function createReportLog(
    folder: string,
    mark: (entry: object) => void = () => {},
    now = () => new Date(),
    commit?: string,
): Required<Pick<Monitor, 'saveReport'>> & {
    saveWorkshopReport(report: WorkshopReport): string | undefined;
    saveRoomReport(report: PageReport<RoomDraftEntry>): string | undefined;
    saveMoveReport(report: MoveReport): string | undefined;
} {
    const keep = (note: string, image: string | undefined, files: Record<string, string>) => {
        try {
            const name = keepInFolder(folder, now(), note, {
                ...(image !== undefined && {
                    'screenshot.jpg': Buffer.from(image.slice(JPEG_DATA_URL.length), 'base64'),
                }),
                ...files,
            });
            mark({ report: name, note });
            return name;
        } catch (error) {
            console.warn('Could not save a report:', (error as Error).message);
            return undefined;
        }
    };
    const keepPageReport = (
        from: keyof typeof WORLDLESS,
        { note, image, client, draft }: PageReport<unknown>,
    ) => {
        const about = { from, note, commit, client, draft };
        return keep(note, image, { 'report.json': stringifyData(about, 2) });
    };
    return {
        saveReport({ note, image, client, ui, player, tick, events, commands, world }) {
            const format = getFormat(migrations);
            // At once, as the world goes on.
            return keep(note, image, {
                'report.json': stringifyData(
                    { note, commit, format, player, tick, client, ui, commands, events },
                    2,
                ),
                'world.json': stringifyData(world),
            });
        },
        saveWorkshopReport: (report) => keepPageReport('workshop', report),
        saveRoomReport: (report) => keepPageReport('rooms', report),
        saveMoveReport({ note, image, moment }) {
            const about = { from: 'moves', note, commit, moment };
            return keep(note, image, { 'report.json': stringifyData(about, 2) });
        },
    };
}

/**
 * Reads the world of a report, given its folder or its `world.json`. The player who reported comes
 * first among the actors, so that whoever joins first takes them over.
 */
export function loadReportedWorld(path: string): World {
    const isFolder = statSync(path).isDirectory();
    const worldFile = isFolder ? join(path, 'world.json') : path;
    const about = join(isFolder ? path : dirname(path), 'report.json');
    const known = existsSync(about)
        ? (parseData(readFileSync(about, 'utf8')) as Partial<IssueReport> & {
              from?: keyof typeof WORLDLESS;
              format?: number;
          })
        : {};
    if (known.from) throw new Error(`${path} is a report from ${WORLDLESS[known.from]}`);
    // Items that became others since then, wherever they are.
    const renamed = to4SwordsAndRapiers.migrate({
        world: parseData(readFileSync(worldFile, 'utf8')) as JsonRecord,
    });
    // Reports from before this one's format don't say theirs. Converting values twice would be wrong.
    const converted = known.format === undefined ? to5StatPoints.migrate(renamed) : renamed;
    const world = converted.world as unknown as World;
    // Shopkeepers kept no clothes in earlier versions, and there was no collection.
    if (world.accounts)
        world.accounts = Object.fromEntries(
            Object.entries(world.accounts).map(([id, account]) => {
                const { clothes = {}, collection = EMPTY_COLLECTION }: Partial<Account> = account;
                return [id, { ...account, clothes, collection }];
            }),
        );
    // Of which level the boss was beaten followed from what was open, when that was only one more.
    const { openRiftLevel } = world as World & { openRiftLevel?: number };
    if (openRiftLevel !== undefined) world.completedRiftLevel ??= openRiftLevel - 1;
    const reporter = world.actors.find(({ id }) => id === known.player?.id);
    if (reporter) world.actors = [reporter, ...world.actors.filter((actor) => actor !== reporter)];
    return world;
}

/** Writes files into a new folder of their own, named after the time and the note, and returns its name. */
export function keepInFolder(
    folder: string,
    date: Date,
    note: string,
    files: Readonly<Record<string, string | Buffer>>,
): string {
    const name = findFreeName(folder, nameReport(date, note));
    const path = join(folder, name);
    mkdirSync(path, { recursive: true });
    for (const [file, data] of Object.entries(files)) writeFileSync(join(path, file), data);
    return name;
}

/** Such as `2026-12-21_14-03-12-boss-stuck-in-wall`, in local time. */
export function nameReport(date: Date, note: string): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const time = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
    const words = (note.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
        .slice(0, NAME_WORDS)
        .join('-')
        .slice(0, NAME_LETTERS)
        .replace(/-$/, '');
    return words === '' ? `${day}_${time}` : `${day}_${time}-${words}`;
}

/** Two reports in the same second with the same words get a number. */
function findFreeName(folder: string, name: string): string {
    let free = name;
    for (let count = 2; existsSync(join(folder, free)); count++) free = `${name}-${count}`;
    return free;
}

function stringifyData(value: unknown, indent?: number): string {
    return JSON.stringify(
        value,
        (_key, item: unknown) =>
            typeof item === 'number' && !Number.isFinite(item)
                ? { [NON_FINITE]: String(item) }
                : item,
        indent,
    );
}

function parseData(text: string): unknown {
    return JSON.parse(text, (_key, item: unknown) =>
        typeof item === 'object' &&
        item !== null &&
        NON_FINITE in item &&
        typeof item[NON_FINITE] === 'string'
            ? Number(item[NON_FINITE])
            : item,
    ) as unknown;
}
