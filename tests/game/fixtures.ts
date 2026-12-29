import type { Browser, Page } from '@playwright/test';
import { expect, test as base } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { generateRoomIn } from '../../src/content/riftContent.ts';
import type { Game } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import { getActorDef } from '../../src/sim/content.ts';
import type { Actor } from '../../src/sim/world.ts';
import { getWornItems } from '../../src/sim/inventory.ts';
import type { Item } from '../../src/sim/items.ts';
import type { ItemDrop } from '../../src/sim/loot.ts';
import { createAnalyticsLog } from '../../src/server/analyticsLog.ts';
import { createGame } from '../../src/server/game.ts';
import { createReportLog } from '../../src/server/reportLog.ts';
import { openRiftWorkshop } from '../../src/server/roomDoor.ts';
import type { RoomGames } from '../../src/server/roomGames.ts';
import { createSoundChangeLog } from '../../src/server/soundChangeLog.ts';
import { createSoundDoor } from '../../src/server/soundDoor.ts';
import { createSoundVoteLog } from '../../src/server/soundVoteLog.ts';
import { createSpareVerdictLog } from '../../src/server/spareVerdictLog.ts';
import { SOUNDS_PATH } from '../../src/net/soundChanges.ts';
import { WORKSHOP_PATH } from '../../src/net/workshopChanges.ts';
import type { RunningServer } from '../../src/server/webSocketServer.ts';
import { serve } from '../../src/server/webSocketServer.ts';
import { createWorkshopDoor } from '../../src/server/workshopDoor.ts';
import { createWorkshopLog } from '../../src/server/workshopLog.ts';

export { expect } from '@playwright/test';

/** Few enough monsters to test with, however many the real game has. */
const calmContent = {
    ...content,
    room: { ...content.room, actors: [] },
    spawner: { kind: 'grunt', interval: 1.5, limit: 8, minDistance: 8 },
};

/** What the world of every test begins with. Another one, such as `SEED=7`, rolls other loot and rifts. */
const SEED = Number(process.env.SEED ?? 1);

interface Fixtures {
    /** Simulated round trip in milliseconds. */
    lag: number;
    /** Whether monsters keep appearing in the town. */
    spawns: boolean;
    /** What this test changes about the game's content. */
    changes: Partial<Content>;
    /**
     * The game on this test's own server. In the folder `test.info().outputPath()`, its reports go to
     * `reports`, what the item workshop sends to `workshop`, the sound library to `sounds` and the rift workshop to `rooms`,
     * votes on sounds to `soundVotes.jsonl`, and analytics to `analytics`.
     */
    game: Game;
    server: RunningServer;
    serverUrl: string;
    /** The games beside the drawings of the rift workshop. */
    roomGames: RoomGames;
    /** Opens another player's window. */
    join: () => Promise<Page>;
}

/** Points the page at this test's server, and makes `goto` wait until the player has joined. */
export async function prepare(page: Page, server: string, lag: number): Promise<void> {
    await page.addInitScript(
        (config) => {
            window.gameConfig = config;
            // Without a choice, the game starts by asking for one.
            if (!localStorage.getItem('entailorment-class'))
                localStorage.setItem('entailorment-class', 'player');
        },
        { server, lag },
    );
    const goto = page.goto.bind(page);
    page.goto = async (...args) => {
        const response = await goto(...args);
        await page
            .locator('body[data-ready="true"]')
            .waitFor({ state: 'attached', timeout: 60_000 });
        return response;
    };
}

/** Resolves once our player's skill has taken effect. Checked every frame, because it is short. */
export const untilUsed = (page: Page, skill: string) =>
    page.waitForFunction((wanted) => {
        const { world, playerId } = window.game ?? {};
        const action = world?.actors.find(({ id }) => id === playerId)?.action;
        return action?.skill === wanted && action.executed;
    }, skill);

/**
 * Resolves once our player does nothing, as the screen shows it. A key pressed then starts its
 * skill at once, however slowly the game runs, while one pressed during a skill is forgotten soon.
 */
export const untilFree = (page: Page) =>
    page.waitForFunction(() => {
        const { world, playerId } = window.game ?? {};
        return world?.actors.find(({ id }) => id === playerId)?.action === null;
    });

async function openWindow(browser: Browser, server: string, lag: number): Promise<Page> {
    const page = await browser.newPage();
    await prepare(page, server, lag);
    await page.goto('/?renderer=flat');
    return page;
}

export const test = base.extend<Fixtures>({
    lag: [0, { option: true }],
    spawns: [true, { option: true }],
    changes: [{}, { option: true }],
    game: async ({ spawns, changes }, use, testInfo) => {
        const problems: unknown[] = [];
        const onError = (problem: unknown) => problems.push(problem);
        const host = { onError, onDisagreement: onError };
        const reports = createReportLog(testInfo.outputPath('reports'));
        const votes = createSoundVoteLog(testInfo.outputPath('soundVotes.jsonl'));
        const analytics = createAnalyticsLog(testInfo.outputPath('analytics'), undefined);
        const monitor = { record() {}, report() {}, ...reports, ...votes, analytics };
        const played = { ...(spawns ? calmContent : content), ...changes };
        const terminal = {};
        // The same in every run, so that nothing passes or fails by chance.
        let seed = SEED;
        const newSeed = () => seed++;
        await use(createGame(played, 'player', newSeed, host, monitor, undefined, terminal));
        expect(problems, 'skill errors, or disagreements between client and server').toEqual([]);
    },
    server: async ({ game }, use, testInfo) => {
        const server = await serve(game, '127.0.0.1', 0);
        const reports = createReportLog(testInfo.outputPath('reports'));
        const sent = createWorkshopLog(testInfo.outputPath('workshop'), content);
        server.open(
            WORKSHOP_PATH,
            createWorkshopDoor(sent, testInfo.outputPath('images'), reports),
        );
        server.open(
            SOUNDS_PATH,
            createSoundDoor(
                createSoundChangeLog(testInfo.outputPath('sounds')),
                createSoundVoteLog(testInfo.outputPath('soundVotes.jsonl')),
                createSpareVerdictLog(testInfo.outputPath('spareSounds.jsonl')),
            ),
        );
        await use(server);
        await server.close();
    },
    serverUrl: async ({ server }, use) => use(`ws://127.0.0.1:${server.port}`),
    roomGames: async ({ server }, use, testInfo) => {
        const games = openRiftWorkshop(server, {
            ...{ content, generateRoom: generateRoomIn, folder: testInfo.outputPath('rooms') },
            reports: createReportLog(testInfo.outputPath('reports')),
        });
        await use(games);
    },
    page: async ({ page, serverUrl, lag }, use) => {
        await prepare(page, serverUrl, lag);
        await use(page);
    },
    join: async ({ browser, serverUrl, lag }, use) => {
        const pages: Page[] = [];
        await use(async () => {
            const page = await openWindow(browser, serverUrl, lag);
            pages.push(page);
            return page;
        });
        await Promise.all(pages.map((page) => page.close()));
    },
});

/** Lays items around a spot in the world, for this player to pick up. */
export function layOut(
    game: Game,
    owner: number,
    items: readonly Omit<Item, 'id'>[],
    center: { x: number; y: number },
): void {
    const { world } = game;
    const laid = items.map((item, index): ItemDrop => {
        const id = world.nextId++;
        const [angle, distance] = [index * 2.4, 1 + 0.55 * Math.sqrt(index)];
        return {
            id,
            item: { id, ...item },
            position: {
                x: center.x + Math.cos(angle) * distance,
                y: center.y + Math.sin(angle) * distance,
            },
            from: { ...center },
            droppedAt: world.tick,
            owner,
            freeAt: world.tick + 100_000,
        };
    });
    world.drops = [...world.drops, ...laid];
}

/**
 * Runs a line as if it was typed into the terminal, such as `spawn swarmRat rare`, and resolves with
 * what it says. Commands go by where the pointer is. Rejects if it fails.
 */
export const runCommand = (page: Page, line: string): Promise<string> =>
    page.evaluate((text) => {
        if (!window.game) throw new Error('There is no game yet');
        return window.game.run(text);
    }, line);

/**
 * Takes our player far away at once, as portals do, so that what was about to hit them misses. Setting their position leaves it
 * pending, and then the page and the server answer from two places.
 */
export async function sendTo(page: Page, { x, y }: { x: number; y: number }): Promise<void> {
    expect(await runCommand(page, `tp ${x} ${y}`)).toContain('You are at');
}

/** Where our player is, as the screen shows it. */
export const readPosition = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        const player = world?.actors.find(({ id }) => id === playerId);
        if (!player) throw new Error('No player');
        return player.position;
    });

/** Opens the usual rift, at the riftstone: the key asks which, and takes the highest when pressed again. */
export async function openRift(page: Page) {
    await page.keyboard.press('KeyF');
    await expect(page.locator('#choice')).toBeVisible();
    await page.keyboard.press('KeyF');
}

/**
 * Opens a rift in the flat view, walks in, and kills one monster there that is brought next to
 * the player and that one hit kills. Resolves with the player, as the server has them, once the
 * monster is gone.
 */
export async function killInRift(page: Page, game: Game) {
    await page.goto('/?renderer=flat');
    await page.keyboard.down('KeyW');
    await expect(page.getByText('Open a rift')).toBeVisible();
    await page.keyboard.up('KeyW');
    await openRift(page);
    await expect(page.getByText('Abandon the rift')).toBeVisible();

    const player = game.world.actors.find(({ kind }) => kind === 'player');
    const portal = game.world.plainEntities.find(({ kind }) => kind === 'portal');
    if (!player || !portal) throw new Error('Nothing to enter');
    player.position = { x: portal.position.x, y: portal.position.y + 3 };
    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await readPosition(page)).x).toBeGreaterThan(900);
    await page.keyboard.up('KeyW');

    const monster = game.world.actors.find(
        (actor) => getActorDef(content, actor).team === 'monsters' && actor.position.x > 900,
    );
    if (!monster) throw new Error('No monster');
    monster.position = { x: player.position.x + 1.5, y: player.position.y };
    monster.health = 1;
    // Alone, so that it drops what its whole unit would.
    delete monster.unit;
    await page.mouse.down();
    await expect
        .poll(
            async () => {
                // The flat view draws 32 pixels per unit around the player, in the middle of the
                // window.
                const { x, y } = await readPosition(page);
                const [dx, dy] = [monster.position.x - x, monster.position.y - y];
                const { width, height } = page.viewportSize() ?? { width: 1280, height: 720 };
                await page.mouse.move(width / 2 + dx * 32, height / 2 + dy * 32);
                return game.world.actors.includes(monster);
            },
            { timeout: 10_000, intervals: [50] },
        )
        .toBe(false);
    await page.mouse.up();
    return player;
}

/** Everything that someone carries, worn or in the bag. */
export const listCarried = ({ inventory }: Actor): Item[] =>
    inventory ? [...getWornItems(inventory), ...inventory.bag.map(({ item }) => item)] : [];

/** Goes to where a character is created, and chooses these by their names in the content. */
export async function startCharacter(page: Page, name: string, ...choices: string[]) {
    // Without any characters, it is where players start.
    await expect(page.locator('#characters')).toBeVisible();
    const another = page.getByRole('button', { name: 'New character' });
    if (await another.isVisible()) await another.click();
    await page.getByLabel('Name').fill(name);
    for (const value of choices)
        await page.locator(`#characters label:has([value="${value}"])`).click();
}
