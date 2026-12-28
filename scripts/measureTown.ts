// How much garbage the whole game makes for each frame while someone stands still in town, with everything that a player sees
// there, and in which of its files. `measureGarbage.ts` measures single effects and bodies instead.
//   node --no-warnings scripts/measureTown.ts            in Chrome, with WebGPU
//   node --no-warnings scripts/measureTown.ts --firefox  in Firefox, which makes objects where Chrome needs none, such as
//                                                        for each step of a `for ... of`, but has no WebGPU without a window
//   --class hexdealer   another class than Dancer, and --body human another body than avian
//   --seconds 8         how long it is measured, after a while to warm up
//   --rows 25           how many files and functions are listed
//
// All of it is per frame, as a busy computer draws fewer. With less than 90 frames per second, cloth takes several steps in each
// and makes more, so compare runs that were about as fast.
//
// Passes are what the graphics card is given one by one. For each, Firefox adds 16 KB to what it believes waits to be cleared
// away, see `BindingJSObjectMallocBytes` in its `CommandEncoder.h`, and stops the game to clear it once that is a few
// hundred MB. So their number says how often that happens, whatever else the game makes.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import type { Page } from '@playwright/test';
import { chromium, firefox } from '@playwright/test';
import { content } from '../src/content/gameContent.ts';
import { createGame } from '../src/server/game.ts';
import { serve } from '../src/server/webSocketServer.ts';
import type { Content } from '../src/sim/content.ts';
import { getActorDef } from '../src/sim/content.ts';
import type { Item } from '../src/sim/items.ts';
import { fitsSlot, getItemDef } from '../src/sim/items.ts';
import { getExperienceAt, getHighestLevel } from '../src/sim/levels.ts';
import { applySkillChoice, getSkillChoice } from '../src/sim/skillChoice.ts';

const PORT = 5323;
/** Until shaders are prepared and the browser has made its fastest code. */
const WARM_UP_MS = 12_000;
/** Firefox tells of one object in so many. */
const FIREFOX_SHARE = 100;
/** What the page tells Firefox's profiler as each frame begins. */
const FRAME_MARK = 'measureTown frame';

const { values } = parseArgs({
    options: {
        firefox: { type: 'boolean', default: false },
        class: { type: 'string', default: 'dancer' },
        body: { type: 'string', default: 'avian' },
        seconds: { type: 'string', default: '8' },
        rows: { type: 'string', default: '25' },
    },
});
const SECONDS = Number(values.seconds);
const ROWS = Number(values.rows);

/** Where in the code something was made, from the inside out. */
interface Frame {
    name: string;
    url: string;
    line: number;
    column: number;
}
interface Made {
    bytes: number;
    stack: readonly Frame[];
}

/** What the page counts for us, see `countDraws`. */
interface Counts {
    frames: number;
    passes: number;
    draws: number;
}
declare global {
    interface Window {
        drawCounts?: Counts;
    }
}

/** Runs in the page, before the game. */
function countDraws(mark: string | undefined): void {
    const counts = { frames: 0, passes: 0, draws: 0 };
    window.drawCounts = counts;
    const onFrame = () => {
        counts.frames++;
        if (mark !== undefined) performance.mark(mark);
        requestAnimationFrame(onFrame);
    };
    requestAnimationFrame(onFrame);
    const count = (type: { prototype: object } | undefined, names: string[], add: () => void) => {
        const own = type?.prototype as Record<string, (...given: unknown[]) => unknown> | undefined;
        for (const name of names) {
            const real = own?.[name];
            if (!own || !real) continue;
            own[name] = function (this: unknown, ...given) {
                add();
                return real.apply(this, given);
            };
        }
    };
    const page = globalThis as unknown as Record<string, { prototype: object } | undefined>;
    count(page['GPUDevice'], ['createCommandEncoder'], () => counts.passes++);
    count(page['GPURenderPassEncoder'], ['draw', 'drawIndexed'], () => counts.draws++);
}

const readCounts = (page: Page): Promise<Counts> =>
    page.evaluate(() => ({ ...(window.drawCounts ?? { frames: 0, passes: 0, draws: 0 }) }));

/** Lets the game run, and tells what was drawn meanwhile. */
async function watch(page: Page): Promise<Counts> {
    const before = await readCounts(page);
    await page.waitForTimeout(SECONDS * 1000);
    const after = await readCounts(page);
    return {
        frames: after.frames - before.frames,
        passes: after.passes - before.passes,
        draws: after.draws - before.draws,
    };
}

async function measureInChrome(server: string) {
    const browser = await chromium.launch({
        channel: 'chrome',
        args: ['--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
    });
    const page = await openTown(await browser.newPage(), server);
    const session = await page.context().newCDPSession(page);
    await session.send('HeapProfiler.startSampling', {
        samplingInterval: 4096,
        includeObjectsCollectedByMajorGC: true,
        includeObjectsCollectedByMinorGC: true,
    });
    const counts = await watch(page);
    const { profile } = await session.send('HeapProfiler.stopSampling');
    const made: Made[] = [];
    const add = ({ callFrame, selfSize, children }: typeof profile.head, under: Frame[]) => {
        const { functionName: name, url, lineNumber, columnNumber } = callFrame;
        const stack = [{ name, url, line: lineNumber + 1, column: columnNumber + 1 }, ...under];
        if (selfSize > 0) made.push({ bytes: selfSize, stack });
        for (const child of children) add(child, stack);
    };
    add(profile.head, []);
    const maps = await loadMaps(made);
    await browser.close();
    return { counts, made, maps };
}

/** What Firefox's own profiler writes when it closes, as far as it is needed here. */
interface Recording {
    threads: {
        name: string;
        markers: { data: [number, number, number, number, number, Marker?][] };
        stackTable: { data: [prefix: number | null, frame: number][] };
        frameTable: { data: [location: number, ...unknown[]][] };
        stringTable: string[];
    }[];
    processes?: Recording[];
}
interface Marker {
    type: string;
    name?: string;
    size?: number;
    stack?: { samples: { data: [number | null, ...unknown[]][] } };
}

async function measureInFirefox(server: string) {
    const folder = mkdtempSync(join(tmpdir(), 'measureTown-'));
    const file = join(folder, 'recording.json');
    try {
        const browser = await firefox.launch({
            firefoxUserPrefs: { 'media.volume_scale': '0.0' },
            env: {
                ...process.env,
                MOZ_PROFILER_STARTUP: '1',
                MOZ_PROFILER_STARTUP_FEATURES: 'js,jsallocations',
                MOZ_PROFILER_STARTUP_ENTRIES: `${2 ** 25}`,
                MOZ_PROFILER_SHUTDOWN: file,
            },
        });
        const page = await openTown(await browser.newPage(), server);
        const counts = await watch(page);
        await browser.close();
        // It only keeps the last few seconds, so what was made is compared with the frames that are still there.
        const made: Made[] = [];
        const frames = readRecording(JSON.parse(readFileSync(file, 'utf8')) as Recording, made);
        return { counts: { ...counts, frames }, made, maps: await loadMaps(made) };
    } finally {
        rmSync(folder, { recursive: true });
    }
}

/** Adds what the page's own thread made, and tells in how many frames. */
function readRecording({ threads, processes = [] }: Recording, made: Made[]): number {
    let frames = processes.reduce((sum, other) => sum + readRecording(other, made), 0);
    for (const { markers, stackTable, frameTable, stringTable } of threads) {
        const begun = markers.data.flatMap(([, at, , , , data]) =>
            data?.name === FRAME_MARK ? [at] : [],
        );
        const [first, last] = [begun[0], begun.at(-1)];
        if (first === undefined || last === undefined) continue;
        frames += begun.length - 1;
        for (const [, at, , , , data] of markers.data) {
            if (data?.type !== 'JS allocation' || at < first || at >= last) continue;
            const stack: Frame[] = [];
            let index = data.stack?.samples.data[0]?.[0] ?? null;
            while (index !== null) {
                const [prefix, frame] = stackTable.data[index] ?? [null, 0];
                const text = stringTable[frameTable.data[frame]?.[0] ?? 0] ?? '';
                const [, name = '', url, line, column] =
                    /^(.*?) ?\(?(https?:[^ ]*?):(\d+):(\d+)\)?/.exec(text) ?? [];
                if (url !== undefined)
                    stack.push({ name, url, line: Number(line), column: Number(column) });
                index = prefix;
            }
            made.push({ bytes: (data.size ?? 0) * FIREFOX_SHARE, stack });
        }
    }
    return frames;
}

async function openTown(page: Page, server: string): Promise<Page> {
    await page.setViewportSize({ width: 864, height: 455 });
    await page.addInitScript(countDraws, values.firefox ? FRAME_MARK : undefined);
    await page.addInitScript(
        ({ url, kind }) => {
            window.gameConfig = { server: url };
            localStorage.setItem('entailorment-class', kind);
        },
        { url: server, kind: values.class },
    );
    await page.goto(`http://localhost:${PORT}/`);
    await page.locator('body[data-ready="true"]').waitFor({ state: 'attached', timeout: 60_000 });
    await page.waitForTimeout(1000);
    dress();
    await page.waitForTimeout(WARM_UP_MS);
    return page;
}

/** As someone who has played for a while: every skill open and chosen, and in what their class finds first. */
function dress(): void {
    const { world } = game;
    const player = world.actors.find(({ kind }) => kind === values.class);
    if (!player) throw new Error('Nobody plays');
    player.body = values.body;
    if (content.levels)
        player.experience = getExperienceAt(content.levels, getHighestLevel(content.levels));
    const { body } = getActorDef(content, player);
    const worn: Record<string, Item> = {};
    for (const found of (content as Content).classes?.[values.class]?.firstLoot ?? []) {
        const slot = body?.slots.find(
            (one) => !worn[one.name] && fitsSlot(getItemDef(content, found.kind), one),
        );
        if (slot) worn[slot.name] = { id: world.nextId++, kind: found.kind };
    }
    player.inventory = { bag: [], ...player.inventory, worn };
    applySkillChoice(content, player, getSkillChoice(content, player));
}

/** Where everything in the bundles came from, by the address of the bundle. */
async function loadMaps(made: readonly Made[]): Promise<Map<string, SourceMap>> {
    const urls = new Set(made.flatMap(({ stack }) => stack.map(({ url }) => url)));
    const maps = new Map<string, SourceMap>();
    for (const url of urls) {
        if (!url.startsWith('http')) continue;
        const answer = await fetch(`${url}.map`).catch(() => undefined);
        if (answer?.ok)
            maps.set(
                url,
                new SourceMap((await answer.json()) as ConstructorParameters<typeof SourceMap>[0]),
            );
    }
    return maps;
}

const game = createGame(content, values.class, () => 1);
const server = await serve(game, '127.0.0.1', 0);
const client: ChildProcess = spawn(
    'npx',
    ['rsbuild', 'dev', '--port', `${PORT}`, '--strict-port'],
    {
        stdio: ['ignore', 'pipe', 'inherit'],
        detached: true,
        env: { ...process.env, STEADY_PAGES: '1' },
    },
);
process.on('exit', () => {
    try {
        if (client.pid !== undefined) process.kill(-client.pid);
    } catch {
        // It has already stopped.
    }
});
await new Promise<void>((resolve, reject) => {
    client.stdout?.on('data', (data) => /ready|built/i.test(`${data}`) && resolve());
    client.on('exit', () => reject(new Error('The client did not start')));
});
const measure = values.firefox ? measureInFirefox : measureInChrome;
const { counts, made, maps } = await measure(`ws://127.0.0.1:${server.port}`);
report();
process.exit();

/** The file in this repository, or `three.js`, and the function there. */
function locate({ name, url, line, column }: Frame): { file: string; name: string } | undefined {
    const origin = maps.get(url)?.findOrigin(line, column);
    if (!origin || !('fileName' in origin) || !origin.fileName) return undefined;
    const [, own] = /[/]((?:src|node_modules)[/].*?)(?:[?].*)?$/.exec(`/${origin.fileName}`) ?? [];
    if (own === undefined) return undefined;
    const file = own.includes('/three/') && own.startsWith('node_modules') ? 'three.js' : own;
    return { file, name: `${name || 'unnamed'}` };
}

function report(): void {
    const files = new Map<string, number>();
    const places = new Map<string, number>();
    let all = 0;
    for (const { bytes, stack } of made) {
        // What the language itself makes, such as for `map`, counts for whoever asked for it.
        const located = stack.map(locate).find((one) => one !== undefined);
        // Everything else is this measurement, or Playwright.
        if (!located) continue;
        all += bytes;
        const { file, name } = located;
        files.set(file, (files.get(file) ?? 0) + bytes);
        const place = `${name}  ${file}`;
        places.set(place, (places.get(place) ?? 0) + bytes);
    }
    const { frames, passes, draws } = counts;
    const each = (count: number) => count / Math.max(1, frames);
    const list = (title: string, sizes: Map<string, number>) => {
        console.log(`\n${title}`);
        for (const [what, bytes] of [...sizes].sort(([, a], [, b]) => b - a).slice(0, ROWS))
            console.log(
                `${(each(bytes) / 1024).toFixed(2).padStart(8)} KB ${((bytes / all) * 100).toFixed(1).padStart(5)}%  ${what}`,
            );
    };
    console.log(
        `${values.firefox ? 'Firefox' : 'Chrome'}, ${frames} frames in ${SECONDS} s. For each frame:`,
    );
    console.log(`${(each(all) / 1024).toFixed(1).padStart(8)} KB of garbage`);
    if (passes > 0) {
        console.log(`${each(passes).toFixed(1).padStart(8)} passes`);
        console.log(`${each(draws).toFixed(1).padStart(8)} draws`);
    }
    list('By file', files);
    list('By function', places);
}
