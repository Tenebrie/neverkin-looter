import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { createGame } from '../../src/server/game.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import { serve } from '../../src/server/webSocketServer.ts';
import { strictHost } from '../support/host.ts';
import { expect, test } from '@playwright/test';

const calm = { ...content, room: { ...content.room, actors: [] } };
const isPlaying = (page: Page) => page.locator('body[data-ready="true"]');
const entries = (page: Page) => page.locator('#characters li');

let folder: string;
test.beforeEach(() => void (folder = mkdtempSync(joinPath(tmpdir(), 'deleting-'))));
test.afterEach(() => rmSync(folder, { recursive: true, force: true }));
const listCopies = () => {
    const named = joinPath(folder, 'play/named');
    return existsSync(named) ? readdirSync(named) : [];
};
const start = () => {
    const file = createSaveFile(joinPath(folder, 'play.json'), { log() {} });
    return createGame(calm, undefined, () => 1, strictHost, undefined, undefined, {}, file);
};
const open = async (page: Page, port: number, query = '') => {
    await page.addInitScript(
        (server) => (window.gameConfig = { server }),
        `ws://127.0.0.1:${port}`,
    );
    await page.goto(`/?renderer=flat${query}`);
};
const createAndLeave = async (page: Page, name: string) => {
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create and play' }).click();
    await expect(isPlaying(page)).toBeAttached();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Leave to characters' }).click();
    await expect(page.locator('#characters')).toBeVisible();
};

test('keys held or pressed again and again delete one at most, with a slow connection', async ({
    page,
}) => {
    const server = await serve(start(), '127.0.0.1', 0);
    await open(page, server.port, '&lag=600');
    for (const name of ['Ash', 'Wren', 'Fern']) await createAndLeave(page, name);
    await expect(entries(page)).toHaveCount(3);
    const remove = entries(page).first().getByRole('button', { name: 'Delete' });
    await remove.focus();
    // Held down, a key repeats.
    for (let count = 0; count < 9; count++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await page.waitForTimeout(1200);
    await expect(entries(page)).toHaveCount(3);
    await page.keyboard.press('Escape');
    await remove.click();
    await page.locator('#characters .confirm').focus();
    for (let count = 0; count < 9; count++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(entries(page)).toHaveCount(2);
    await page.waitForTimeout(1200);
    await expect(entries(page)).toHaveCount(2);
    expect(listCopies()).toHaveLength(1);
    await server.close();
});

test('a lost connection or a reload takes the question away and deletes nothing', async ({
    page,
}) => {
    const first = await serve(start(), '127.0.0.1', 0);
    const { port } = first;
    await open(page, port);
    await createAndLeave(page, 'Ash');
    const remove = page.getByRole('button', { name: 'Delete' });
    const question = page.getByRole('alertdialog');
    await remove.click();
    await page.reload();
    await expect(remove).toBeVisible();
    await expect(question).toBeHidden();
    await remove.click();
    await first.close();
    // Before it has connected again.
    await page.locator('#characters .confirm').click();
    const second = await serve(start(), '127.0.0.1', port);
    await page.waitForTimeout(1500);
    await expect(entries(page)).toHaveCount(1);
    await expect(question).toBeHidden();
    expect(listCopies()).toEqual([]);
    await second.close();
});

test('the question tells two of the same name and level apart', async ({ page }) => {
    const server = await serve(start(), '127.0.0.1', 0);
    await open(page, server.port);
    await page.getByLabel('Class').selectOption('hexdealer');
    await createAndLeave(page, 'Ash');
    await page.getByLabel('Class').selectOption('dancer');
    await createAndLeave(page, 'Ash');
    const texts: string[] = [];
    for (const index of [0, 1]) {
        await entries(page).nth(index).getByRole('button', { name: 'Delete' }).click();
        texts.push(await page.locator('#characters .question').innerText());
        await page.getByRole('button', { name: 'Keep' }).click();
    }
    await server.close();
    expect(texts[0]).not.toBe(texts[1]);
});
