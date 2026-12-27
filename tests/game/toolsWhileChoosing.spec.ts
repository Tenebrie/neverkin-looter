import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { content } from '../../src/content/gameContent.ts';
import { createGame } from '../../src/server/game.ts';
import { createReportLog } from '../../src/server/reportLog.ts';
import { strictHost } from '../support/host.ts';
import { expect, test as base } from './fixtures.ts';

const calm = { ...content, room: { ...content.room, actors: [] } };

/** On a server where players choose their character. */
const test = base.extend({
    game: async ({}, use, testInfo) => {
        const monitor = {
            record() {},
            report() {},
            ...createReportLog(testInfo.outputPath('reports')),
        };
        await use(createGame(calm, undefined, () => 1, strictHost, monitor, undefined, {}));
    },
    page: async ({ context, serverUrl }, use) => {
        const page = await context.newPage();
        await page.addInitScript((server) => (window.gameConfig = { server }), serverUrl);
        await use(page);
    },
});

test('F8 reports a problem with the choice of a character, also from its name', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const name = page.getByRole('textbox', { name: 'Name' });
    await expect(name).toBeFocused();
    await page.keyboard.type('Wren');
    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    await page.keyboard.type('cut off');
    await page.keyboard.press('Enter');
    await expect(page.locator('#message')).toBeVisible();
    await expect(page.locator('#message')).toContainText('Report saved: ');
    // Sending it neither changed what was typed nor went on into the town.
    await expect(name).toBeFocused();
    await expect(name).toHaveValue('Wren');
    expect(game.world.actors).toHaveLength(0);

    const folder = test.info().outputPath('reports');
    const [saved = ''] = readdirSync(folder);
    const about = JSON.parse(readFileSync(join(folder, saved, 'report.json'), 'utf8')) as object;
    expect(about).toMatchObject({ note: 'cut off', client: { errors: [] } });
    await expect(page.locator('#message')).toBeHidden();
});

test('the terminal opens there, and offers what works without a character', async ({ page }) => {
    await page.goto('/?renderer=flat');
    const name = page.getByRole('textbox', { name: 'Name' });
    await expect(name).toBeFocused();
    await page.keyboard.press('Backquote');
    await expect(page.locator('#terminal input')).toBeFocused();
    const output = page.locator('#terminal .output');
    await page.keyboard.type('help');
    await page.keyboard.press('Enter');
    await expect(output).toContainText('reset');
    await expect(output).not.toContainText('spawn');
    await page.keyboard.type('spawn swarmRat');
    await page.keyboard.press('Enter');
    await expect(output).toContainText('You need a character for spawn');
    await page.keyboard.press('Escape');
    await expect(page.locator('#terminal')).toBeHidden();
    await expect(name).toBeFocused();
    await expect(name).toHaveValue('');
});
