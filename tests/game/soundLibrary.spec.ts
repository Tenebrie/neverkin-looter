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

const about = { cue: 'bluntSlam', why: 'Brighter than the others' };
const SPARES = [
    { sound: 'slam-spareDoor', ...about },
    { sound: 'slam-spareCrate', ...about, problem: 'It is clipped: its peaks are cut off' },
    { sound: 'loot-spareCoin', cue: 'loot', why: 'Too long' },
    { sound: 'loot-ownPurse', cue: 'loot', why: 'A purse that lands', isOurs: true },
];

test('the sound library has new sounds at the top and the pile at the bottom, to keep or reject them', async ({
    page,
}, testInfo) => {
    let pile: unknown = SPARES;
    await page.route('**/sounds/pile/pile.json', (route) => route.fulfill({ json: pile }));
    await page.goto('/sounds#loot');
    // What we made is apart from what gets a second chance, and comes first.
    const ours = page.locator('.pile.new');
    await expect(ours).toContainText('loot-ownPurse');
    await expect(ours).not.toContainText('spare');
    const section = page.locator('.pile.second');
    await expect(section).not.toContainText('ownPurse');
    const door = page.locator('[data-spare=slam-spareDoor]');
    await expect(section.locator('h3')).toHaveText(['blunt slam', 'loot']);
    await expect(door).toContainText('Brighter than the others');
    // What the game uses doesn't have them.
    await expect(page.getByLabel('Add a sound', { exact: true })).not.toContainText('spare');

    // Its cue borrows sounds, and one of those is chosen to compare with.
    const used = section.getByRole('group', { name: 'In use for blunt slam' }).getByRole('button');
    await expect(used).toHaveCount(SLAMS);
    await used.last().click();
    await expect(used.last()).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Compare slam-spareDoor' }).click();
    await page.getByRole('button', { name: 'Play slam-spareDoor' }).click();
    await expect(page.getByRole('button', { name: 'Play slam-spareCrate' })).toBeDisabled();

    // Straight from the comment to a button, which stays where it is.
    const comment = page.getByLabel('Comment on slam-spareDoor');
    await comment.pressSequentially('Warm, for a door');
    await door.getByRole('button', { name: 'Great' }).click();
    const coin = page.locator('[data-spare=loot-spareCoin]');
    await coin.getByRole('button', { name: 'Never' }).click();
    await page.getByRole('button', { name: 'Undo Spare for loot of loot-spareCoin' }).click();
    await expect(coin).toHaveAttribute('data-decision', 'open');
    await coin.getByRole('button', { name: 'Never' }).click();
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath('pile.png') });

    await page.reload();
    await expect(comment).toHaveValue('Warm, for a door');
    await expect(door).toHaveAttribute('data-decision', 'great');
    // All of it is sent by itself, and nothing waits for a button.
    await expect(page.getByRole('button', { name: 'Nothing to send' })).toBeDisabled();
    const verdicts = testInfo.outputPath('spareSounds.jsonl');
    const readLast = () => {
        const lines = existsSync(verdicts) ? readFileSync(verdicts, 'utf8').trim().split('\n') : [];
        return Object.fromEntries(
            lines
                .map((line) => JSON.parse(line) as Record<string, string>)
                .map(({ sound = '', decision, comment }) => [sound, [decision, comment]]),
        );
    };
    await expect.poll(readLast).toEqual({
        'slam-spareDoor': ['great', 'Warm, for a door'],
        'loot-spareCoin': ['never', ''],
    });
    await page.getByRole('button', { name: 'Undo Spare for loot of loot-spareCoin' }).click();
    await expect.poll(readLast).toMatchObject({ 'loot-spareCoin': ['open', ''] });

    // Once that is applied.
    pile = [];
    await page.reload();
    await expect(section).toContainText('No spare sounds right now.');
    await expect(page.locator('.changes')).toContainText('No longer on the pile');
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath('emptyPile.png') });
});
