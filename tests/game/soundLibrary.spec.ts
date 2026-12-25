import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CUES } from '../../src/client/sound/cues.ts';
import { expect, test } from './fixtures.ts';

const SLAMS = CUES.hoofSlam.candidates.length;

test.use({ spawns: false });

test('the sound library opens from the terminal, plays and adjusts a cell, and sends that', async ({
    page: game,
}, testInfo) => {
    await game.goto('/?renderer=flat');
    await game.waitForFunction(() => window.game?.playerId !== undefined);
    await game.keyboard.press('Backquote');
    await expect(game.locator('#terminal input')).toBeFocused();
    await game.keyboard.type('soundworkshop');
    const opened = game.waitForEvent('popup');
    await game.keyboard.press('Enter');
    const page = await opened;
    // As for the first page, whose server the new tab doesn't know yet.
    const config = await game.evaluate(() => window.gameConfig);
    await page.addInitScript((known) => {
        if (known) window.gameConfig = known;
    }, config);
    await page.reload();

    await page.locator('[data-cue=hoofSlam]').click();
    await expect(page.locator('h1')).toHaveText('hoof slam');
    await expect(page.locator('.candidate')).toHaveCount(SLAMS);
    // A cell without sounds says what it borrows, and plays that.
    const blunt = page.locator('[data-cue=bluntSlam]');
    await expect(blunt).toHaveText('→ hoof slam');
    const heard = page.getByLabel('Heard');
    await page.getByRole('button', { name: 'Once' }).click();
    await expect(heard).toContainText('slam-');
    await expect(heard).toContainText('swing-');
    await page.getByRole('button', { name: 'A miss' }).click();
    await expect(heard).not.toContainText('slam-');
    await page.getByLabel('A fight in the background').check();
    await page.screenshot({ path: testInfo.outputPath('library.png') });

    // Every step of a slider is one change together, here from 0 dB.
    const loudness = page.getByRole('slider', { name: 'Loudness' });
    await loudness.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(loudness).toBeFocused();
    await expect(page.locator('.setting .now').first()).toHaveText('−1 dB');
    await page.getByLabel('Also use slam-body1', { exact: true }).selectOption('bluntSlam');
    await expect(blunt).toHaveText('1 sound');
    await page.getByLabel('Move slam-bodyKick', { exact: true }).selectOption('bladeSlam');
    await page.getByRole('button', { name: 'Undo Used for of slam-bodyKick' }).click();
    await expect(page.locator('.candidate')).toHaveCount(SLAMS);

    // The same votes as F7 in the game.
    const row = page.locator('[data-sound=slam-bodyKick]');
    await row.getByRole('textbox').fill('Too soft');
    await row.getByRole('button', { name: 'Not that one' }).click();
    await expect(row).toHaveAttribute('data-verdict', 'out');
    await expect(page.locator('[data-cue=hoofSlam]')).toHaveText(`${SLAMS - 1} of ${SLAMS} sounds`);
    const votes = testInfo.outputPath('soundVotes.jsonl');
    await expect
        .poll(() => (existsSync(votes) ? readFileSync(votes, 'utf8') : ''))
        .toContain('"verdict":"out","comment":"Too soft"');

    // A reload loses nothing.
    await page.reload();
    await expect(page.locator('.setting .now').first()).toHaveText('−1 dB');
    await page.getByLabel('What this is about').fill('Softer slams');
    await page.getByRole('button', { name: 'Send 2' }).click();
    await expect(page.getByRole('status')).toContainText('Sent: logs/sounds/');
    await page.screenshot({ path: testInfo.outputPath('sent.png') });
    const folder = testInfo.outputPath('sounds');
    const [name = ''] = readdirSync(folder);
    expect(name).toMatch(/-softer-slams$/);
    const read = (file: string) => readFileSync(join(folder, name, file), 'utf8');
    expect(JSON.parse(read('changes.json'))).toMatchObject({
        note: 'Softer slams',
        changes: [
            { type: 'setting', cue: 'hoofSlam', setting: 'loudness', from: 0, to: -1 },
            {
                type: 'cues',
                sound: 'slam-body1',
                to: expect.arrayContaining(['slam', 'hoofSlam', 'bluntSlam']),
            },
        ],
    });
    expect(read('changes.md')).toContain('0 dB → −1 dB');

    await page.getByRole('button', { name: 'Undo all' }).click();
    await expect(page.locator('.setting .now').first()).toHaveText('0 dB');
    await expect(blunt).toHaveText('→ hoof slam');
});
