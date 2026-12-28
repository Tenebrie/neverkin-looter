import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, runCommand, test } from './fixtures.ts';

const tick = (page: Page) => page.evaluate(() => window.game?.world.tick ?? 0);

/** The menu says so at once, but the game stops only once the server has heard of it. */
const untilPaused = (page: Page) => page.waitForFunction(() => window.game?.paused);

/** As when the player goes to another tab, or comes back from there. */
const changeTab = (page: Page, isHidden: boolean) =>
    page.evaluate((hidden) => {
        Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        Reflect.deleteProperty(document, 'hidden');
    }, isHidden);
const lookAway = (page: Page) => changeTab(page, true);
const comeBack = (page: Page) => changeTab(page, false);

test('escape freezes the game and resumes where it left off', async ({ page }, testInfo) => {
    await page.goto('/');
    await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);

    await page.keyboard.press('Escape');
    await expect(page.getByText('Paused')).toBeVisible();
    await untilPaused(page);
    const pausedAt = await tick(page);
    // Beside the menu.
    await page.mouse.click(900, 360);
    await page.waitForTimeout(600);
    expect(await tick(page)).toBe(pausedAt);
    await page.screenshot({ path: testInfo.outputPath('paused.png') });

    // Watch from inside the page, so nothing is missed between two reads.
    const resumed = await page.evaluate(async () => {
        const { world, playerId } = window.game ?? {};
        if (!world) throw new Error('No game');
        const nextFrame = () => new Promise(requestAnimationFrame);
        const start = world.tick;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
        await nextFrame();
        await nextFrame();
        const jump = world.tick - start;
        let attacked = false;
        while (world.tick < start + 15) {
            await nextFrame();
            attacked ||= world.actors.some(({ id, action }) => id === playerId && action !== null);
        }
        return { jump, attacked };
    });
    await expect(page.getByText('Paused')).toBeHidden();
    expect(resumed.jump).toBeLessThan(10);
    expect(resumed.attacked).toBe(false);
});

test.describe('with a slow connection', () => {
    test.use({ lag: 400 });

    test('says at once that the game is paused, if nobody else plays', async ({ page }) => {
        await page.goto('/?renderer=flat');
        await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);
        // Two frames are far too short for the server to answer.
        const shown = await page.evaluate(async () => {
            const nextFrame = () => new Promise(requestAnimationFrame);
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
            await nextFrame();
            await nextFrame();
            return document.body.innerText;
        });
        expect(shown).toContain('Paused');
        expect(shown).not.toContain('others are still playing');
    });
});

test('barely draws while paused', async ({ page }) => {
    // The flat renderer clears its canvas once per drawn frame, so count that.
    await page.addInitScript(() => {
        const counter = window as unknown as { draws: number };
        counter.draws = 0;
        const prototype = CanvasRenderingContext2D.prototype;
        const clearRect = Reflect.get(prototype, 'clearRect');
        prototype.clearRect = function (...args) {
            counter.draws++;
            clearRect.apply(this, args);
        };
    });
    const draws = () => page.evaluate(() => (window as unknown as { draws: number }).draws);

    await page.goto('/?renderer=flat');
    await expect.poll(draws).toBeGreaterThan(30);
    await page.keyboard.press('Escape');
    await expect(page.getByText('Paused')).toBeVisible();
    await untilPaused(page);
    const before = await draws();
    await page.waitForTimeout(2500);
    const whilePaused = (await draws()) - before;
    expect(whilePaused).toBeGreaterThanOrEqual(1);
    expect(whilePaused).toBeLessThanOrEqual(4);

    await page.keyboard.press('Escape');
    await expect.poll(draws).toBeGreaterThan(before + whilePaused + 30);
});

test('escape closes the menu before the inventory under it', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory')).toBeVisible();
    await lookAway(page);
    await expect(page.locator('#menu')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.locator('#menu')).toBeHidden();
    await expect(page.locator('#inventory')).toBeVisible();
    // With nothing on top, Escape closes the inventory, and only then opens the menu.
    await page.keyboard.press('Escape');
    await expect(page.locator('#inventory')).toBeHidden();
    await expect(page.locator('#menu')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#menu')).toBeVisible();
});

test('goes on by itself after a look at another tab, but not if the player had paused it', async ({
    page,
}) => {
    await page.goto('/?renderer=flat');
    await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);
    const menu = page.locator('#menu');
    await lookAway(page);
    await expect(menu).toBeVisible();
    await untilPaused(page);
    await comeBack(page);
    await expect(menu).toBeHidden();
    const before = await tick(page);
    await expect.poll(() => tick(page)).toBeGreaterThan(before + 10);

    await page.keyboard.press('Escape');
    await expect(menu).toBeVisible();
    await lookAway(page);
    await comeBack(page);
    await page.waitForTimeout(200);
    await expect(menu).toBeVisible();
});

test('what an enemy has can be read while the game is paused', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(own).toBeDefined();
    const player = own();
    if (!player) throw new Error('Nobody plays');
    player.health = 1e6;
    const { x, y } = player.position;
    const brute = spawnActor(game.world, content, 'brute', { x: x + 4, y });
    brute.health = 1e6;
    const frame = page.locator('#target');
    await expect
        .poll(() => page.evaluate(() => window.game?.world.actors.length))
        .toBe(game.world.actors.length);
    await page.keyboard.press('Escape');
    await untilPaused(page);
    await expect(frame).toBeHidden();

    // Straight above, 32 pixels to a unit, so the pointer is on its body.
    const [right, down] = [brute.position.x - player.position.x, brute.position.y - y];
    await page.mouse.move(640 + right * 32, 360 + down * 32 - 10);
    await expect(frame).toBeVisible();
    // It stays while the pointer goes to it, and explains itself there.
    await frame.locator('.guard[data-keyword="Armor"]').hover();
    await expect(page.locator('#keyword-stack .explanation')).toHaveAttribute(
        'data-explains',
        'Armor',
    );
    await expect(frame).toBeVisible();
    // Clicks meanwhile do nothing, not even afterwards.
    await page.mouse.click(640 + right * 32, 360 + down * 32 - 10);
    const { luck } = player;
    await page.getByRole('button', { name: 'Resume' }).click();
    await expect(page.locator('#menu')).toBeHidden();
    const { tick } = game.world;
    await expect.poll(() => game.world.tick).toBeGreaterThan(tick + 20);
    expect(own()?.luck).toBe(luck);
});

test('the controls are behind a button of the menu', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);
    await page.keyboard.press('Escape');
    const controls = page.locator('#menu').getByText('Town portal');
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    await expect(controls).toBeHidden();
    await page.getByRole('button', { name: 'Controls' }).click();
    await expect(controls).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume' })).toBeHidden();
    // Escape goes back one step at a time.
    await page.keyboard.press('Escape');
    await expect(controls).toBeHidden();
    await expect(page.locator('#menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#menu')).toBeHidden();
});

test('the settings set how loud the game is, and stay', async ({ page }, testInfo) => {
    await page.goto('/?renderer=flat');
    await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);
    const menu = page.locator('#menu');
    const slider = (name: string) => menu.locator('.slider', { hasText: name });
    const open = async () => {
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Settings' }).click();
        await expect(slider('Effects')).toBeVisible();
    };
    await open();
    await expect(slider('Volume').locator('.value')).toHaveText('70');
    await expect(slider('Effects').locator('.value')).toHaveText('100');

    // Dragged to the middle, and its stroke ends there.
    const box = await slider('Effects').boundingBox();
    if (!box) throw new Error('No slider');
    const [left, y] = [box.x + box.width / 4, box.y + box.height / 2];
    await page.mouse.move(left, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, y, { steps: 4 });
    await page.mouse.up();
    await expect(slider('Effects').locator('.value')).toHaveText('50');
    const stroke = await slider('Effects').locator('.stroke').boundingBox();
    expect((stroke?.width ?? 0) / box.width).toBeCloseTo(0.5, 1);
    // By keys too, which leaves the others alone.
    await page.keyboard.press('ArrowLeft');
    await expect(slider('Effects').locator('.value')).toHaveText('45');
    await expect(slider('Surroundings').locator('.value')).toHaveText('100');
    await page.waitForTimeout(400);
    await page.screenshot({ path: testInfo.outputPath('settings.png') });
    // Escape goes back from a slider as well.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

    // What the terminal sets shows here.
    await runCommand(page, 'volume 30');
    await open();
    await expect(slider('Volume').locator('.value')).toHaveText('30');
    await page.reload();
    await expect.poll(() => tick(page), { timeout: 15_000 }).toBeGreaterThan(30);
    await open();
    await expect(slider('Effects').locator('.value')).toHaveText('45');
    await expect(slider('Volume').locator('.value')).toHaveText('30');
});
