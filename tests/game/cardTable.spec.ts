import type { Page, Route } from '@playwright/test';
import type { Game } from '../../src/server/game.ts';
import { INTERACT } from '../../src/client/bindings.ts';
import { expect, readPosition, test } from './fixtures.ts';

test.use({ spawns: false });

/**
 * Stands in for the card game, which isn't part of this repository. Its health is answered by `onHealth`,
 * at once unless told otherwise.
 */
async function serveCards(
    page: Page,
    onHealth: (route: Route) => unknown = (route) => route.fulfill({ body: 'Still alive' }),
) {
    await page.route('**/cards/health', async (route) => void (await onHealth(route)));
    await page.route('**/cards/?*', (route) =>
        route.fulfill({
            contentType: 'text/html',
            body: `<!doctype html><input id="typed"><button onclick="tell({ result: 'lost' })">Lose</button>
                <button onclick="tell({ leave: true })">Go</button>
                <script>const tell = (it) => parent.postMessage({ from: 'cards', ...it }, origin)</script>`,
        }),
    );
}

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    return player;
};

async function walkToBar(page: Page, game: Game) {
    const bartender = game.world.plainEntities.find(({ kind }) => kind === 'bartender');
    if (!bartender) throw new Error('No bartender');
    getPlayer(game).position = { x: bartender.position.x, y: bartender.position.y + 3.4 };
    await expect(page.locator('#prompt')).toContainText('Talk');
}

const sitDown = async (page: Page, game: Game) => {
    await page.goto('/?renderer=flat');
    await walkToBar(page, game);
    await askForCards(page);
};

/** The key opens what the bartender says, and again picks the small talk above the usual. */
const askForCards = async (page: Page) => {
    await page.keyboard.press(INTERACT.code);
    await expect(page.locator('#choice')).toBeVisible();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press(INTERACT.code);
};

const table = (page: Page) => page.locator('#card-table');

/** A health check that answers only once told to. */
function holdHealth() {
    let answer = () => {};
    let ask = () => {};
    const asked = new Promise<void>((resolve) => (ask = resolve));
    const wait = new Promise<void>((resolve) => (answer = resolve));
    const onHealth = async (route: Route) => {
        ask();
        await wait;
        await route.fulfill({ body: 'Still alive' });
    };
    return { onHealth, asked, answer: () => answer() };
}

/** Looks at another tab for a moment, as the page sees it. */
const lookAway = (page: Page) =>
    page.evaluate(() => {
        const show = (isHidden: boolean) => {
            Object.defineProperty(document, 'hidden', { value: isHidden, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        };
        show(true);
        show(false);
    });

test('the bartender deals a round, hears how it went, and lets the player go', async ({
    page,
    game,
}) => {
    await serveCards(page);
    await page.goto('/');
    await walkToBar(page, game);
    await askForCards(page);
    const table = page.locator('#card-table');
    const cards = page.frameLocator('#card-table iframe');
    await cards.getByText('Lose').click();
    await expect(table.locator('.remark')).toHaveText('House always wins. Again?');
    await cards.getByText('Go').click();
    await expect(table).toBeHidden();

    // The keys are the game's again, and one can sit down once more.
    await askForCards(page);
    await expect(table).toBeVisible();
    await table.getByText('Leave the table').click();
    await expect(table).toBeHidden();
});

test('without the card game, the bartender only looks for the cards', async ({ page, game }) => {
    await page.goto('/');
    await walkToBar(page, game);
    await askForCards(page);
    await expect(page.getByText('can’t find the cards')).toBeVisible();
    await expect(page.locator('#card-table')).toBeHidden();
});

test('who leaves before the cards are found stays away from the table', async ({ page, game }) => {
    const { onHealth, asked, answer } = holdHealth();
    await serveCards(page, onHealth);
    await sitDown(page, game);
    await asked;
    await expect(table(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(table(page)).toBeHidden();
    answer();
    await page.waitForTimeout(500);
    await expect(table(page)).toBeHidden();
    await expect(page.locator('#card-table iframe')).toHaveCount(0);
});

test('cards that arrive leave a report its keys', async ({ page, game }) => {
    const { onHealth, asked, answer } = holdHealth();
    await serveCards(page, onHealth);
    await sitDown(page, game);
    await asked;
    await page.keyboard.press('F8');
    await expect(page.locator('#report')).toBeVisible();
    answer();
    await page.frameLocator('#card-table iframe').locator('#typed').waitFor();
    await page.keyboard.type('hello');
    await expect(page.locator('#report input')).toHaveValue('hello');
    await page.keyboard.press('Escape');
    await expect(page.locator('#report')).toBeHidden();
    await expect(table(page)).toBeVisible();

    // Also when the cards have the keys.
    await page.frameLocator('#card-table iframe').locator('#typed').click();
    await page.keyboard.press('F8');
    await expect(page.locator('#report')).toBeVisible();
});

test('the bartender gives up on cards that never answer, and looks again later', async ({
    page,
    game,
}) => {
    let count = 0;
    await serveCards(page, (route) =>
        count++ === 0 ? undefined : route.fulfill({ body: 'Still alive' }),
    );
    await sitDown(page, game);
    await expect(page.getByText('can’t find the cards')).toBeVisible({ timeout: 8000 });
    await expect(table(page)).toBeHidden();
    await askForCards(page);
    await expect(page.locator('#card-table iframe')).toBeVisible();
});

test('a look at another tab opens no menu over the table, and Escape is for the cards', async ({
    page,
    game,
}) => {
    await serveCards(page);
    await sitDown(page, game);
    await page.locator('#card-table iframe').waitFor();
    await lookAway(page);
    await expect(page.locator('#menu')).toBeHidden();
    await table(page).locator('.remark').click();
    await page.evaluate(() => window.focus());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await expect(table(page)).toBeVisible();
    // It was only here for a moment, as it is the cards' now.
    await page.keyboard.press('Escape');
    await expect(table(page)).toBeVisible();
});

test('the world waits again for whoever is at the table after a lost connection', async ({
    page,
    game,
}) => {
    let drop: () => unknown = () => {};
    await page.routeWebSocket(/127\.0\.0\.1/, (route) => {
        route.connectToServer();
        drop = () => route.close();
    });
    await serveCards(page);
    await sitDown(page, game);
    await expect(table(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.game?.paused)).toBe(true);
    await drop();
    await page.waitForTimeout(3000);
    await expect.poll(() => page.evaluate(() => window.game?.paused)).toBe(true);
    await expect(table(page)).toBeVisible();
    await page.frameLocator('#card-table iframe').getByText('Go').click();
    await expect.poll(() => page.evaluate(() => window.game?.paused)).toBe(false);
});

test('a key held on the way to the table and let go there does not move us after', async ({
    page,
    game,
}) => {
    await serveCards(page);
    await page.goto('/?renderer=flat');
    await walkToBar(page, game);
    await page.keyboard.press(INTERACT.code);
    await expect(page.locator('#choice')).toBeVisible();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.down('KeyS');
    await page.keyboard.press(INTERACT.code);
    await expect(table(page)).toBeVisible();
    await page.frameLocator('#card-table iframe').locator('#typed').click();
    await page.keyboard.up('KeyS');
    await page.frameLocator('#card-table iframe').getByText('Go').click();
    await expect(table(page)).toBeHidden();
    const before = await readPosition(page);
    await page.waitForTimeout(500);
    const after = await readPosition(page);
    // Paused in the middle of a step, the rest of it still comes, but no walking: that would be metres.
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(0.2);
});

test('alone the world waits at the table, and with a friend it goes on', async ({
    page,
    game,
    join,
}) => {
    await serveCards(page);
    await sitDown(page, game);
    await expect(table(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.game?.paused)).toBe(true);
    await join();
    await expect.poll(() => page.evaluate(() => window.game?.paused)).toBe(false);
});

test('one can still leave the table after dying at it in co-op', async ({ page, game, join }) => {
    await serveCards(page);
    await sitDown(page, game);
    await expect(table(page)).toBeVisible();
    await join();
    await expect.poll(() => page.evaluate(() => window.game?.paused)).toBe(false);
    getPlayer(game).health = 0;
    await expect.poll(() => getPlayer(game).health).toBeGreaterThan(0);
    await page.frameLocator('#card-table iframe').getByText('Go').click();
    await expect(table(page)).toBeHidden();
});
