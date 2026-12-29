import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CueName } from '../../src/client/sound/cues.ts';
import { CUE_NAMES, CUES } from '../../src/client/sound/cues.ts';
import type { CellName } from '../../src/client/sound/strikeCells.ts';
import { CELLS, findCell, findStrikeCue, getCellName } from '../../src/client/sound/strikeCells.ts';
import { describeSetting } from '../../src/net/soundChanges.ts';
import { getCueTitle } from '../../src/soundLibrary/libraryState.ts';
import { expect, test } from './fixtures.ts';

// The user votes sounds out and in all the time, so this takes whatever is in use now for what it needs.

/** Something that a list has, or the test says what is missing. */
function find<One, Found extends One = One>(
    all: readonly One[],
    what: string,
    fits: (one: One) => boolean,
): Found {
    const found = all.find(fits);
    if (found === undefined) throw new Error(`No sound cue is ${what} any more`);
    return found as Found;
}
const countSounds = (cue: CueName) => CUES[cue].candidates.length;
const listUses = (sound: string): CueName[] =>
    CUE_NAMES.filter((cue) => CUES[cue].candidates.includes(sound));

/** Has no sounds of its own, and borrows those of a strike that lands. */
const BORROWER: CellName = getCellName(
    find(
        CELLS,
        'empty and borrows a slam',
        (cell) => cell.moment === 'slam' && getCellName(cell) !== findStrikeCue(CUES, cell),
    ),
);
const LENDER = findStrikeCue(
    CUES,
    find(CELLS, 'the borrower', (cell) => getCellName(cell) === BORROWER),
);
const [LENT = ''] = CUES[LENDER].candidates;
/** Has several, so that it can do without one, which nothing else uses. */
const RICH = find(
    CUE_NAMES,
    'rich in sounds of its own',
    (cue) =>
        cue !== LENDER && countSounds(cue) > 1 && listUses(CUES[cue].candidates[0]!).length === 1,
);
const [SPARE = ''] = CUES[RICH].candidates;
/** What swings before the one that lands, of the same material. */
const SWING = findStrikeCue(CUES, { ...findCell(LENDER)!, moment: 'swing' });
const LOUD = CUES[LENDER].loudness;
/** Some sound of a cue. */
const anyOf = (cue: CueName) => new RegExp(CUES[cue].candidates.join('|'));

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

    await page.locator(`[data-cue=${LENDER}]`).click();
    await expect(page.locator('h1')).toHaveText(getCueTitle(LENDER));
    await expect(page.locator('.candidate')).toHaveCount(countSounds(LENDER));
    // A cell without sounds says what it borrows, and plays that.
    const borrower = page.locator(`[data-cue=${BORROWER}]`);
    await expect(borrower).toHaveText(`→ ${getCueTitle(LENDER)}`);
    const heard = page.getByLabel('Heard');
    await page.getByRole('button', { name: 'Once' }).click();
    await expect(heard).toContainText(anyOf(LENDER));
    await expect(heard).toContainText(anyOf(SWING));
    await page.getByRole('button', { name: 'A miss' }).click();
    await expect(heard).not.toContainText(anyOf(LENDER));
    await expect(heard).toContainText(anyOf(SWING));
    await page.getByLabel('A fight in the background').check();
    await page.screenshot({ path: testInfo.outputPath('library.png') });

    // Every step of a slider is one change together.
    const loudness = page.getByRole('slider', { name: 'Loudness' });
    await loudness.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(loudness).toBeFocused();
    await expect(page.locator('.setting .now').first()).toHaveText(
        describeSetting('loudness', LOUD - 1),
    );
    await page.getByLabel(`Also use ${LENT}`, { exact: true }).selectOption(BORROWER);
    await expect(borrower).toHaveText('1 sound');
    const rich = page.locator(`[data-cue=${RICH}]`);
    await rich.click();
    const candidates = page.locator('.candidate');
    await expect(candidates).toHaveCount(countSounds(RICH));
    await page.getByLabel(`Move ${SPARE}`, { exact: true }).selectOption(LENDER);
    await expect(candidates).toHaveCount(countSounds(RICH) - 1);
    await page.getByRole('button', { name: `Undo Used for of ${SPARE}` }).click();
    await expect(candidates).toHaveCount(countSounds(RICH));

    // The same votes as F7 in the game.
    const row = page.locator(`[data-sound=${SPARE}]`);
    await row.getByRole('textbox').fill('Too soft');
    await row.getByRole('button', { name: 'Not that one' }).click();
    await expect(row).toHaveAttribute('data-verdict', 'out');
    await expect(rich).toHaveText(`${countSounds(RICH) - 1} of ${countSounds(RICH)} sounds`);
    const votes = testInfo.outputPath('soundVotes.jsonl');
    await expect
        .poll(() => (existsSync(votes) ? readFileSync(votes, 'utf8') : ''))
        .toContain('"verdict":"out","comment":"Too soft"');

    // A reload loses nothing.
    await page.locator(`[data-cue=${LENDER}]`).click();
    await page.reload();
    await expect(page.locator('.setting .now').first()).toHaveText(
        describeSetting('loudness', LOUD - 1),
    );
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
            { type: 'setting', cue: LENDER, setting: 'loudness', from: LOUD, to: LOUD - 1 },
            { type: 'cues', sound: LENT, to: expect.arrayContaining([LENDER, BORROWER]) },
        ],
    });
    expect(read('changes.md')).toContain(
        `${describeSetting('loudness', LOUD)} → ${describeSetting('loudness', LOUD - 1)}`,
    );

    await page.getByRole('button', { name: 'Undo all' }).click();
    await expect(page.locator('.setting .now').first()).toHaveText(
        describeSetting('loudness', LOUD),
    );
    await expect(borrower).toHaveText(`→ ${getCueTitle(LENDER)}`);
});

const about = { cue: BORROWER, why: 'Brighter than the others' };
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
    await expect(section.locator('h3')).toHaveText([getCueTitle(BORROWER), 'loot']);
    await expect(door).toContainText('Brighter than the others');
    // What the game uses doesn't have them.
    await expect(page.getByLabel('Add a sound', { exact: true })).not.toContainText('spare');

    // Its cue borrows sounds, and one of those is chosen to compare with.
    const used = section
        .getByRole('group', {
            name: `In use for ${getCueTitle(BORROWER)}`,
        })
        .getByRole('button');
    await expect(used).toHaveCount(countSounds(LENDER));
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
