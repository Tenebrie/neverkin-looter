import type { Page } from '@playwright/test';
import type { Game } from '../../src/server/game.ts';
import { INTERACT } from '../../src/client/bindings.ts';
import { content } from '../../src/content/gameContent.ts';
import { expect, layOut, test } from './fixtures.ts';

test.use({ spawns: false });

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    return player;
};
const getPerson = (game: Game, wanted: string) => {
    const person = game.world.plainEntities.find(({ kind }) => kind === wanted);
    if (!person) throw new Error(`No ${wanted}`);
    return person;
};
const box = (page: Page) => page.locator('#choice');

/** Lays an item far from someone, and starts walking to it while they are in reach. */
async function startToItem(page: Page, game: Game) {
    await page.goto('/?renderer=flat');
    const { x, y } = getPerson(game, 'tailor').position;
    const player = getPlayer(game);
    player.position = { x, y: y - 3 };
    await expect(page.locator('#prompt')).toContainText('Talk');
    layOut(game, player.id, [{ kind: Object.keys(content.items ?? {})[0] ?? '' }], {
        x: x - 1,
        y: y - 12,
    });
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    await label.click();
}

test('a click on someone in reach ends the walk to an item', async ({ page, game }) => {
    await startToItem(page, game);
    // The flat view draws 32 pixels to the metre, with our player in the middle.
    const [me, them] = [getPlayer(game).position, getPerson(game, 'tailor').position];
    await page.mouse.click(640 + (them.x - me.x) * 32, 360 + (them.y - me.y) * 32);
    await expect(box(page)).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(box(page)).toBeVisible({ timeout: 100 });
});

test('the key to talk ends the walk to an item', async ({ page, game }) => {
    await startToItem(page, game);
    await page.keyboard.press(INTERACT.code);
    await expect(box(page)).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(box(page)).toBeVisible({ timeout: 100 });
});

test('goodbye on the way to someone is not answered by their menu again', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const them = getPerson(game, 'tailor').position;
    getPlayer(game).position = { x: them.x, y: them.y - 6 };
    await page.waitForTimeout(500);
    const me = getPlayer(game).position;
    await page.mouse.click(640 + (them.x - me.x) * 32, 360 + (them.y - me.y) * 32);
    // In reach but still walking, as fast as the page can tell.
    await page.evaluate(async (code) => {
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        const press = (key: string) => {
            document.body.dispatchEvent(new KeyboardEvent('keydown', { code: key, bubbles: true }));
            document.body.dispatchEvent(new KeyboardEvent('keyup', { code: key, bubbles: true }));
        };
        const menu = document.getElementById('choice');
        while (!document.getElementById('prompt')?.textContent?.includes('Talk')) await frame();
        press(code);
        while (menu?.hidden) await frame();
        press('Escape');
    }, INTERACT.code);
    await page.waitForTimeout(1500);
    await expect(box(page)).toBeHidden({ timeout: 100 });
});

test('zoomed in, someone behind the camera is not under a pointer on empty ground', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=three');
    const { x, y } = getPerson(game, 'tailor').position;
    await page.mouse.move(200, 600);
    for (let i = 0; i < 10; i++) await page.mouse.wheel(0, -500);
    await page.waitForTimeout(3000);
    const named: string[] = [];
    for (let away = 5.5; away <= 7; away += 0.5) {
        getPlayer(game).position = { x: x - 3, y: y - away };
        await page.waitForTimeout(250);
        const seen: string[] = [];
        for (const [left, top] of [
            [200, 600],
            [640, 100],
            [1100, 300],
        ] as const) {
            await page.mouse.move(left, top);
            await page.waitForTimeout(100);
            if ((await page.locator('.overhead').count()) > 0)
                seen.push(
                    `${left},${top}: ${await page.locator('.overhead').first().textContent()}`,
                );
        }
        if (seen.length === 3) named.push(`${away} m: ${seen.join('; ')}`);
    }
    await page.screenshot({ path: test.info().outputPath('zoomed.png') });
    // Nobody is under three far corners of the window at once.
    expect(named).toEqual([]);
});

test('a lost connection takes the menu with it', async ({ page, game }) => {
    let drop: () => unknown = () => {};
    let isDown = false;
    await page.routeWebSocket(/127\.0\.0\.1/, (route) => {
        if (isDown) return void route.close();
        route.connectToServer();
        drop = () => route.close();
    });
    await page.goto('/?renderer=flat');
    const { x, y } = getPerson(game, 'tailor').position;
    getPlayer(game).position = { x, y: y - 3 };
    await expect(page.locator('#prompt')).toContainText('Talk');
    await page.keyboard.press(INTERACT.code);
    await expect(box(page)).toBeVisible();
    isDown = true;
    await drop();
    await expect(page.getByText('Connecting...')).toBeVisible();
    await expect(box(page)).toBeHidden({ timeout: 3000 });
});

test('a report on the menu shows it, and leaves it open', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const { x, y } = getPerson(game, 'tailor').position;
    getPlayer(game).position = { x, y: y - 3 };
    await expect(page.locator('#prompt')).toContainText('Talk');
    await page.keyboard.press(INTERACT.code);
    await expect(box(page)).toBeVisible();
    await page.keyboard.press('F8');
    await expect(page.locator('#report')).toBeVisible();
    // What is typed is for the note alone, also what would pick something.
    await page.keyboard.type('1 f');
    await page.waitForTimeout(300);
    await expect(box(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#report')).toBeHidden();
    await expect(box(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(box(page)).toBeHidden();
});

test.describe('on a screen with twice the pixels', () => {
    test.use({ viewport: { width: 1728, height: 909 }, deviceScaleFactor: 2 });

    test('what is painted fits the window', async ({ page, game }, testInfo) => {
        await page.goto('/?renderer=three');
        const { x, y } = getPerson(game, 'bartender').position;
        getPlayer(game).position = { x, y: y + 3 };
        await expect(page.locator('#prompt')).toContainText('Talk');
        await page.keyboard.press(INTERACT.code);
        await expect(box(page)).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({ path: testInfo.outputPath('dense.png'), scale: 'css' });
        // Its entries lie edge to edge, so that a click between two is never lost.
        const entries = await box(page).locator('button').all();
        const areas = await Promise.all(entries.map((entry) => entry.boundingBox()));
        areas.slice(1).forEach((area, index) => {
            const above = areas[index];
            expect(area?.y).toBeCloseTo((above?.y ?? 0) + (above?.height ?? 0), 0);
        });
        const window = { x: 0, y: 0, width: 1728, height: 909 };
        expect(await box(page).locator('.paint').boundingBox()).toEqual(window);
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await expect(page.locator('#menu')).toBeVisible();
        expect(await page.locator('#menu .paint').boundingBox()).toEqual(window);
    });
});

test('whoever is pointed at stays outlined in a report', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const them = getPerson(game, 'tailor').position;
    getPlayer(game).position = { x: them.x, y: them.y - 3 };
    await page.waitForTimeout(500);
    const me = getPlayer(game).position;
    const [x, y] = [640 + (them.x - me.x) * 32, 360 + (them.y - me.y) * 32];
    // Also a little beside them.
    await page.mouse.move(x + 30, y);
    await expect(page.locator('.overhead')).toHaveText('The tailor');
    await page.keyboard.press('F8');
    await expect(page.locator('#report')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.locator('.overhead')).toHaveText('The tailor');
    await page.mouse.click(x, y);
    await page.waitForTimeout(300);
    await expect(box(page)).toBeHidden();
});
