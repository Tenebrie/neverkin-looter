import type { JsonRecord } from './migrations/allMigrations.ts';
import { to4SwordsAndRapiers } from './migrations/to4SwordsAndRapiers.ts';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { JPEG_DATA_URL } from '../net/protocol.ts';
import type { Account } from '../sim/accounts.ts';
import type { World } from '../sim/world.ts';
import type { IssueReport, Monitor } from './game.ts';

/** How many words of the note go into the name of a report, and how many letters at most. */
const NAME_WORDS = 5;
const NAME_LETTERS = 40;

/** JSON has no `Infinity`, which buffs that never run out have, so such numbers are written as this. */
const NON_FINITE = '$number';

/**
 * Keeps each report in a folder of its own, named after its time and note: `screenshot.jpg`,
 * `report.json` with what is known about it, and `world.json` to load with `loadReportedWorld`.
 * `commit` is what the server runs, which tells a report on something since fixed from a new one.
 * `mark` is told the name and note of each, so that measurements around it can be found.
 */
export function createReportLog(
    folder: string,
    mark: (entry: object) => void = () => {},
    now = () => new Date(),
    commit?: string,
): Required<Pick<Monitor, 'saveReport'>> {
    return {
        saveReport({ note, image, client, ui, player, tick, events, commands, world }) {
            // At once, as the world goes on.
            const files = {
                'report.json': stringifyData(
                    { note, commit, player, tick, client, ui, commands, events },
                    2,
                ),
                'world.json': stringifyData(world),
            };
            try {
                const picture = Buffer.from(image.slice(JPEG_DATA_URL.length), 'base64');
                const name = keepInFolder(folder, now(), note, {
                    'screenshot.jpg': picture,
                    ...files,
                });
                mark({ report: name, note });
                return name;
            } catch (error) {
                console.warn('Could not save a report:', (error as Error).message);
                return undefined;
            }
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
    // Items that became others since then, wherever they are.
    const { world: renamed } = to4SwordsAndRapiers.migrate({
        world: parseData(readFileSync(worldFile, 'utf8')) as JsonRecord,
    });
    const world = renamed as unknown as World;
    // Shopkeepers kept no clothes in earlier versions.
    if (world.accounts)
        world.accounts = Object.fromEntries(
            Object.entries(world.accounts).map(([id, account]) => [
                id,
                { ...account, clothes: (account as Partial<Account>).clothes ?? {} },
            ]),
        );
    const about = join(isFolder ? path : dirname(path), 'report.json');
    if (!existsSync(about)) return world;
    const { player } = parseData(readFileSync(about, 'utf8')) as Partial<IssueReport>;
    const reporter = world.actors.find(({ id }) => id === player?.id);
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
