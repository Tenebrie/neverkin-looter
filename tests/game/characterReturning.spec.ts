import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { createGame } from '../../src/server/game.ts';
import { serve } from '../../src/server/webSocketServer.ts';
import { strictHost } from '../support/host.ts';
import { expect, test } from '@playwright/test';
import { startCharacter } from './fixtures.ts';

const calm = { ...content, room: { ...content.room, actors: [] } };
const isPlaying = (page: Page) => page.locator('body[data-ready="true"]');
const leave = async (page: Page) => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'To character select' }).click();
    await expect(page.locator('#characters')).toBeVisible();
};

for (const renderer of ['flat', 'three'])
    test(`going back and forth many times leaves nothing behind, ${renderer}`, async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        const game = createGame(calm, undefined, () => 1, strictHost, undefined, undefined, {});
        const server = await serve(game, '127.0.0.1', 0);
        await page.addInitScript(
            (at) => (window.gameConfig = { server: at }),
            `ws://127.0.0.1:${server.port}`,
        );
        await page.goto(`/?renderer=${renderer}`);
        await startCharacter(page, 'Ash', 'hexdealer');
        await page.getByRole('button', { name: 'Step into town' }).click();
        await expect(isPlaying(page)).toBeAttached();
        const count = () => page.evaluate(() => document.querySelectorAll('*').length);
        /** What of the interface can be seen, other than the screen itself and what is over it. */
        const hud = () =>
            page.evaluate(() =>
                [...document.querySelectorAll('body > :not(canvas, #characters, #menu, script) *')]
                    .filter((one) => !one.closest('[data-tool]'))
                    .filter((one) => one.checkVisibility({ visibilityProperty: true }))
                    .map((one) => one.id || one.getAttribute('class'))
                    .slice(0, 5),
            );
        expect((await hud()).length).toBeGreaterThan(0);
        await leave(page);
        const before = await count();
        for (let round = 0; round < 8; round++) {
            expect(await hud()).toEqual([]);
            await page.locator('#characters li .play').dblclick();
            await expect(isPlaying(page)).toBeAttached();
            await expect(page.locator('#characters')).toBeHidden();
            expect((await hud()).length).toBeGreaterThan(0);
            await leave(page);
        }
        expect(await count()).toBeLessThan(before + 20);
        expect(await page.locator('#characters .paint').count()).toBe(1);
        await page.screenshot({ path: test.info().outputPath('back.png') });
        expect(game.world.actors).toEqual([]);
        expect(errors).toEqual([]);
        await server.close();
    });
