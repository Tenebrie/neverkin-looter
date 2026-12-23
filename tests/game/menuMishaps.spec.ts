import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import { serve } from '../../src/server/webSocketServer.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';
import { expect, layOut, prepare, startCharacter, test } from './fixtures.ts';

test.use({ spawns: false, changes: { room: { ...content.room, actors: [] } } });
test.describe.configure({ timeout: 45_000 });

const untilPaused = (page: Page) => page.waitForFunction(() => window.game?.paused);
const menu = (page: Page) => page.locator('#menu');

test('an item clicked in the menu is not walked to after it closes', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('Nobody plays');
    const [kind = ''] = Object.keys(content.items);
    layOut(game, player.id, [{ kind }], { x: player.position.x + 5, y: player.position.y });
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    await page.keyboard.press('Escape');
    await untilPaused(page);
    const before = { ...player.position };
    const box = await label.boundingBox();
    if (!box) throw new Error('No label');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await page.waitForTimeout(1500);
    const now = game.world.actors.find(({ id }) => id === player.id)?.position;
    expect(now).toEqual(before);
    expect(game.world.drops).toHaveLength(1);
});

test('a double click on Resume does not attack', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await page.keyboard.press('Escape');
    await untilPaused(page);
    const box = await page.getByRole('button', { name: 'Resume' }).boundingBox();
    if (!box) throw new Error('No button');
    const watched = page.evaluate(async () => {
        let used: string | undefined;
        const end = performance.now() + 2000;
        while (performance.now() < end) {
            await new Promise(requestAnimationFrame);
            const { world, playerId } = window.game ?? {};
            used ??= world?.actors.find(({ id }) => id === playerId)?.action?.skill;
        }
        return used;
    });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(120);
    await page.mouse.down({ clickCount: 2 });
    await page.mouse.up({ clickCount: 2 });
    expect(await watched).toBeUndefined();
});

test('an attack right after picking something up is not lost', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('Nobody plays');
    const { x, y } = player.position;
    layOut(game, player.id, [{ kind: 'pointedHat' }], { x: x + 1, y });
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    const box = await label.boundingBox();
    if (!box) throw new Error('No label');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await expect(label).toBeHidden();
    await page.mouse.down({ clickCount: 2 });
    await page.waitForFunction(() => {
        const { world, playerId } = window.game ?? {};
        return Boolean(world?.actors.find(({ id }) => id === playerId)?.action);
    });
    await page.mouse.up({ clickCount: 2 });
});

test('escape closes an explanation over the menu before the menu', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('Nobody plays');
    const { x, y } = player.position;
    spawnActor(game.world, content, 'brute', { x: x + 4, y }).health = 1e6;
    player.health = 1e6;
    await expect.poll(() => page.evaluate(() => window.game?.world.actors.length)).toBe(2);
    await page.keyboard.press('Escape');
    await untilPaused(page);
    const brute = game.world.actors.find(({ kind }) => kind === 'brute');
    if (!brute) throw new Error('No brute');
    const [dx, dy] = [brute.position.x - player.position.x, brute.position.y - player.position.y];
    await page.mouse.move(640 + dx * 32, 360 + dy * 32 - 10);
    await page.locator('#target .guard[data-keyword="Armor"]').click();
    const explanation = page.locator('#keyword-stack .explanation');
    await expect(explanation).toBeVisible();
    await page.mouse.move(700, 600);
    await page.waitForTimeout(500);
    await expect(explanation).toBeVisible();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect({
        menu: await menu(page).isVisible(),
        explained: await explanation.isVisible(),
    }).toEqual({ menu: true, explained: false });
});

test('the controls give way when the connection is lost', async ({ page }) => {
    const own = createGame(content, 'player', () => 1, strictHost);
    const server = await serve(own, '127.0.0.1', 0);
    await page.addInitScript(
        (at) => (window.gameConfig = { server: at }),
        `ws://127.0.0.1:${server.port}`,
    );
    await page.goto('/?renderer=flat');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Controls' }).click();
    await server.close();
    await expect(page.getByText('Connecting...')).toBeVisible();
    await expect(menu(page).locator('.controls')).toBeHidden({ timeout: 3000 });
});

test('a character taken over by another tab can be taken back from the controls', async ({
    context,
    serverUrl,
}) => {
    const open = async () => {
        const tab = await context.newPage();
        await prepare(tab, serverUrl, 0);
        // As if it was duplicated, so that both know the same last page.
        await tab.addInitScript(() => sessionStorage.setItem('entailorment-last-page', 'shared'));
        await tab.goto('/?renderer=flat');
        return tab;
    };
    const first = await open();
    await first.keyboard.press('Escape');
    await first.getByRole('button', { name: 'Controls' }).click();
    await open();
    await expect(first.locator('#menu .title')).toHaveText('The game goes on in another tab');
    await expect(first.getByRole('button', { name: 'Play here instead' })).toBeVisible({
        timeout: 3000,
    });
});

/** Puts a brute beside the player, and returns where it is in the window. */
async function placeBrute(page: Page, game: Game) {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('Nobody plays');
    player.health = 1e6;
    const { x, y } = player.position;
    const brute = spawnActor(game.world, content, 'brute', { x: x + 4, y });
    brute.health = 1e6;
    await page.waitForFunction(
        (id) => window.game?.world.actors.some((actor) => actor.id === id),
        brute.id,
    );
    await page.keyboard.press('Escape');
    await untilPaused(page);
    const at = {
        x: 640 + (brute.position.x - x) * 32,
        y: 360 + (brute.position.y - y) * 32 - 10,
    };
    return { player, brute, at };
}

test('a button held on an enemy in the menu does not lock on after it closes', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const { at } = await placeBrute(page, game);
    await page.mouse.move(at.x, at.y);
    await expect(page.locator('#target')).toBeVisible();
    await page.mouse.down();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await page.waitForTimeout(400);
    await expect(page.locator('#target')).not.toHaveAttribute('data-locked', '', { timeout: 1 });
});

test('an item within reach clicked in the menu is not said to be put on', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('Nobody plays');
    layOut(game, player.id, [{ kind: 'pointedHat' }], player.position);
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    await page.keyboard.press('Escape');
    await untilPaused(page);
    const box = await label.boundingBox();
    if (!box) throw new Error('No label');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.move(900, 600);
    await page.waitForTimeout(300);
    const said = await page.evaluate(() => document.body.innerText.includes('Put on'));
    expect({ said, lies: game.world.drops.length }).toEqual({ said: false, lies: 1 });
});

test('a pointed-at enemy that dies in co-op leaves the frame', async ({ page, game, join }) => {
    await page.goto('/?renderer=flat');
    const { brute, at } = await placeBrute(page, game);
    await page.mouse.move(at.x, at.y);
    await expect(page.locator('#target')).toBeVisible();
    await page.mouse.move(700, 650);
    await join();
    await page.waitForTimeout(300);
    brute.health = 0;
    game.world.actors = game.world.actors.filter((actor) => actor !== brute);
    await expect(page.locator('#target')).toBeHidden({ timeout: 4000 });
    await expect(page.getByText('The others are still playing.')).toBeVisible();
});

test('what is clicked in the inventory beside the menu stays', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player?.inventory) throw new Error('Nobody plays');
    const id = game.world.nextId++;
    const placed = { item: { id, kind: 'pointedHat' }, x: 0, y: 0, turns: 0 } as const;
    player.inventory = { ...player.inventory, bag: [placed] };
    const own = () => game.world.actors.find((actor) => actor.id === player.id)?.inventory;
    await page.keyboard.press('KeyI');
    const item = page.locator('#inventory .bag .item').first();
    await expect(item).toBeVisible();
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        Reflect.deleteProperty(document, 'hidden');
    });
    await untilPaused(page);
    const before = JSON.stringify(own());
    await item.click({ force: true });
    await item.click({ button: 'right', force: true });
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await page.waitForTimeout(500);
    expect(JSON.stringify(own())).toBe(before);
});

test('the terminal and edit mode over the menu', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await page.keyboard.press('Escape');
    await untilPaused(page);
    await page.keyboard.press('Backquote');
    await expect(page.locator('#terminal')).toBeVisible();
    await page.keyboard.type('edit');
    await page.keyboard.press('Enter');
    await expect(page.locator('#edit-reminder')).toBeVisible();
    await page.keyboard.press('Backquote');
    // A click on a button there rewrites it, and does not press it.
    await page.getByRole('button', { name: 'Resume' }).click();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeVisible();
    await page.keyboard.press('Backquote');
    await page.keyboard.type('edit');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Backquote');
    await expect(menu(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await page.waitForFunction(() => !window.game?.paused);
});

test.describe('on the character screen', () => {
    async function open(page: Page) {
        const calm = { ...content, room: { ...content.room, actors: [] } };
        const game = createGame(calm, undefined, () => 1, strictHost, undefined, undefined, {});
        const server = await serve(game, '127.0.0.1', 0);
        await page.addInitScript((at) => {
            window.gameConfig = { server: at };
        }, `ws://127.0.0.1:${server.port}`);
        // Not the fixture's `goto`, which waits for the game itself.
        await page.evaluate(() => 0);
        return { game, server };
    }
    const isPlaying = (page: Page) => page.locator('body[data-ready="true"]');
    const twice = async (page: Page, at: { x: number; y: number }, gap = 120) => {
        await page.mouse.move(at.x, at.y);
        await page.mouse.down();
        await page.mouse.up();
        await page.waitForTimeout(gap);
        await page.mouse.down({ clickCount: 2 });
        await page.mouse.up({ clickCount: 2 });
    };
    const middleOf = async (page: Page, name: string) => {
        const box = await page.getByRole('button', { name, exact: true }).boundingBox();
        if (!box) throw new Error(`No ${name}`);
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const withCharacters = async (page: Page, names: string[]) => {
        for (const name of names) {
            await startCharacter(page, name);
            await page.getByRole('button', { name: 'Step into town' }).click();
            await expect(isPlaying(page)).toBeAttached();
            await page.keyboard.press('Escape');
            await page.getByRole('button', { name: 'To character select' }).click();
            await expect(page.locator('#characters')).toBeVisible();
        }
    };

    test('a double click on Back does not start the game', async ({ browser, baseURL }) => {
        const page = await browser.newPage();
        const { game, server } = await open(page);
        await page.goto(`${baseURL}/?renderer=flat`);
        await withCharacters(page, ['Ash']);
        await page.getByRole('button', { name: 'New character' }).click();
        await expect.poll(() => game.world.actors.length).toBe(0);
        await twice(page, await middleOf(page, 'Back'));
        await page.waitForTimeout(1000);
        const playing = game.world.actors.length;
        await page.close();
        await server.close();
        expect(playing).toBe(0);
    });

    // The third one is where the button was.
    test('a double click on To character select starts nothing', async ({ browser, baseURL }) => {
        const page = await browser.newPage();
        const { game, server } = await open(page);
        await page.goto(`${baseURL}/?renderer=flat`);
        await withCharacters(page, ['Ash', 'Bo', 'Cy']);
        // The list starts from whoever was played last.
        await expect(page.locator('#characters li[data-held] .name')).toHaveText('Cy');
        await page.locator('#characters li .play').first().dblclick();
        await expect(page.locator('#characters')).toBeHidden();
        await page.keyboard.press('Escape');
        await expect(menu(page)).toBeVisible();
        const at = await middleOf(page, 'To character select');
        await twice(page, at, 200);
        await page.waitForTimeout(1000);
        const [playing, asks] = [
            game.world.actors.length,
            await page.locator('#characters [role="alertdialog"]').count(),
        ];
        await page.close();
        await server.close();
        expect({ playing, asks }).toEqual({ playing: 0, asks: 0 });
    });

    test('a double click on Step into town plays once', async ({ browser, baseURL }) => {
        const page = await browser.newPage();
        const errors: string[] = [];
        page.on('pageerror', ({ message }) => errors.push(message));
        const { game, server } = await open(page);
        await page.goto(`${baseURL}/?renderer=flat&lag=300`);
        await withCharacters(page, ['Ash']);
        await expect.poll(() => game.world.actors.length).toBe(0);
        await twice(page, await middleOf(page, 'Step into town'));
        await expect(isPlaying(page)).toBeAttached();
        await page.waitForTimeout(1000);
        const playing = game.world.actors.length;
        const hidden = await page.locator('#characters').isHidden();
        await page.close();
        await server.close();
        expect({ playing, hidden, errors }).toEqual({ playing: 1, hidden: true, errors: [] });
    });

    for (const isDragging of [false, true])
        test(`the chosen one stands as before, ${isDragging ? 'after a drag that goes on after Escape' : 'control without a drag'}`, async ({
            browser,
            baseURL,
        }) => {
            const page = await browser.newPage();
            const { server } = await open(page);
            await page.goto(`${baseURL}/?renderer=flat`);
            await withCharacters(page, ['Ash']);
            // The flat view shows which way they face, so two pictures tell.
            const canvas = () => page.locator('canvas[data-scene]').screenshot();
            const shot = async () => {
                await page.waitForTimeout(300);
                return page.evaluate(() =>
                    document.querySelector<HTMLCanvasElement>('canvas[data-scene]')?.toDataURL(),
                );
            };
            await canvas();
            await page.mouse.move(640, 200);
            const before = await shot();
            expect(await shot(), 'control: the picture stands still').toBe(before);
            await page.getByRole('button', { name: 'New character' }).click();
            await page.mouse.move(640, 200);
            if (isDragging) await page.mouse.down();
            await page.mouse.move(700, 200, { steps: 3 });
            await page.keyboard.press('Escape');
            await page.mouse.move(800, 200, { steps: 5 });
            await page.mouse.up();
            const after = await shot();
            await page.close();
            await server.close();
            expect(after === before).toBe(true);
        });
});
