import type { Page } from '@playwright/test';
import type { Game } from '../../src/server/game.ts';
import { INTERACT } from '../../src/client/bindings.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

/** Stands in for the card game, which isn't part of this repository. */
async function serveCards(page: Page) {
    await page.route('**/cards/health', (route) => route.fulfill({ body: 'Still alive' }));
    await page.route('**/cards/?*', (route) =>
        route.fulfill({
            contentType: 'text/html',
            body: `<!doctype html><button onclick="tell({ result: 'lost' })">Lose</button>
                <button onclick="tell({ leave: true })">Go</button>
                <script>const tell = (it) => parent.postMessage({ from: 'cards', ...it }, origin)</script>`,
        }),
    );
}

async function walkToBar(page: Page, game: Game) {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    const bartender = game.world.plainEntities.find(({ kind }) => kind === 'bartender');
    if (!player || !bartender) throw new Error('Someone is missing');
    player.position = { x: bartender.position.x, y: bartender.position.y + 3.4 };
    await expect(page.locator('#prompt')).toContainText('Fancy a round of Gwent?');
}

test('the bartender deals a round, hears how it went, and lets the player go', async ({
    page,
    game,
}) => {
    await serveCards(page);
    await page.goto('/');
    await walkToBar(page, game);
    await page.keyboard.press(INTERACT.code);
    const table = page.locator('#card-table');
    const cards = page.frameLocator('#card-table iframe');
    await cards.getByText('Lose').click();
    await expect(table.locator('.remark')).toHaveText('House always wins. Again?');
    await cards.getByText('Go').click();
    await expect(table).toBeHidden();

    // The keys are the game's again, and one can sit down once more.
    await page.keyboard.press(INTERACT.code);
    await expect(table).toBeVisible();
    await table.getByText('Leave the table').click();
    await expect(table).toBeHidden();
});

test('without the card game, the bartender only looks for the cards', async ({ page, game }) => {
    await page.goto('/');
    await walkToBar(page, game);
    await page.keyboard.press(INTERACT.code);
    await expect(page.getByText('can’t find the cards')).toBeVisible();
    await expect(page.locator('#card-table')).toBeHidden();
});
