import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HIGHER_LEVELS } from '../../src/content/defineHigherBase.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

test('an edited text shows in the game’s tooltip, survives a reload and is sent as a report', async ({
    page,
}) => {
    await page.goto('/workshop');
    // Search, take the first found and leave the search again, all by keyboard.
    await page.locator('.tabs a', { hasText: 'Affixes' }).click();
    await page.keyboard.press('/');
    await page.keyboard.type('retorting');
    await page.keyboard.press('ArrowDown');
    await expect(page).toHaveURL(/#\/affixes\/retorting/);
    await expect(page.locator('h1')).toHaveText('Retorting');
    await page.keyboard.press('Escape');

    const field = page.getByLabel('Line 1', { exact: true });
    const before = await field.inputValue();
    expect(before).toContain('to whoever hit you');
    const after = before.replace('to whoever hit you', 'to the culprit');
    await field.fill(after);
    const tooltip = page.locator('.preview .item-tooltip');
    await expect(tooltip).toContainText('to the culprit');

    await page.reload();
    await expect(field).toHaveValue(after);
    await expect(tooltip).toContainText('to the culprit');

    await page.locator('.tabs a', { hasText: 'Changes' }).click();
    await page.getByLabel('What this is about').fill('Barrier wording');
    await page.getByRole('button', { name: 'Send 1' }).click();
    await expect(page.getByRole('status')).toContainText('Sent: logs/workshop/');
    const folder = test.info().outputPath('workshop');
    const [name = ''] = readdirSync(folder);
    expect(name).toMatch(/-barrier-wording$/);
    const read = (file: string) => readFileSync(join(folder, name, file), 'utf8');
    expect(JSON.parse(read('changes.json'))).toMatchObject({
        note: 'Barrier wording',
        changes: [
            {
                ...{ type: 'text', about: { type: 'affix', id: 'retorting' }, from: before },
                text: expect.stringMatching(
                    /^Deal force damage to the culprit, for \{value\}%.*$/,
                ) as unknown,
            },
        ],
    });
    expect(read('changes.md')).toContain(after);

    // Back to where one was, with the edit still there to take back.
    await page.keyboard.press('Escape');
    await expect(page.locator('h1')).toHaveText('Retorting');
    await page.getByRole('button', { name: 'Undo line 1' }).click();
    await expect(field).toHaveValue(before);
    await expect(tooltip).toContainText('to whoever hit you');
});

test('a base shows only at the levels it drops at, and a tag opens affixes to a weapon', async ({
    page,
}) => {
    await page.goto('/workshop#/items/tidewardensSabre?level=3');
    const levels = page.locator('.preview').getByRole('group', { name: 'Level' });
    await expect(levels.getByRole('button', { name: '3', exact: true })).toBeDisabled();
    await expect(levels.locator('[aria-pressed=true]')).toHaveText(`${HIGHER_LEVELS.from}`);
    // Its own rule lives with the lower base, which is a click away.
    await page.locator('.detail .help a', { hasText: 'Harbour Cutlass' }).click();
    await expect(levels.locator('[aria-pressed=true]')).toHaveText('3');

    const poised = page.locator('.pool a', { hasText: 'Poised' });
    await expect(poised).toHaveCount(0);
    await page.getByRole('button', { name: 'single-wielding' }).click();
    await expect(poised).toHaveCount(1);
    await page.getByRole('button', { name: 'Undo Tags' }).click();
    await expect(poised).toHaveCount(0);
});

test('the affixes that rolled on the preview are marked in the list', async ({ page }) => {
    await page.goto('/workshop#/items/patchworkSkirt?rarity=legendary');
    const rolled = page.locator('.pool .rolled a');
    const name = page.locator('.preview .item-tooltip .name');
    await expect(rolled.first()).toBeVisible();
    const count = await rolled.count();
    expect(count).toBeGreaterThan(3);
    // One of each family.
    await expect(page.locator('.pool .has-rolled')).toHaveCount(count);
    await expect(name).toBeVisible();
    const before = await rolled.allTextContents();
    await expect
        .poll(async () => {
            await page.getByRole('button', { name: 'Roll again' }).click();
            return rolled.allTextContents();
        })
        .not.toEqual(before);
});

test('a new tag goes on an item and an affix, which that item can then have', async ({ page }) => {
    await page.goto('/workshop#/tags');
    await page.getByLabel('Name of the new tag').fill('Sea-worn');
    await page.getByLabel('Meaning of the new tag').fill('Spent years under water.');
    await page.getByRole('button', { name: 'Add tag' }).click();
    const tag = page.locator('[data-tag=seaWorn]');
    await expect(tag).toContainText('No item has it');
    await expect(tag).toContainText('Nothing asks for it');

    // The affix first, which then waits for an item.
    await page.goto('/workshop#/affixes/poised');
    await page.getByRole('button', { name: 'Hands', exact: true }).click();
    const hands = page.getByRole('group', { name: 'Hands tags, on nothing there yet' });
    await hands.getByRole('button', { name: 'Sea-worn' }).click();
    const itemsWith = page.locator('.items-with');
    await expect(itemsWith).not.toContainText('Hands');
    await page.goto('/workshop#/items/workGloves');
    const poised = page.locator('.pool a', { hasText: 'Poised' });
    await expect(poised).toHaveCount(0);
    await page.getByRole('button', { name: 'Sea-worn' }).click();
    await expect(poised).toHaveCount(1);
    await page.goto('/workshop#/affixes/poised');
    await expect(itemsWith).toContainText('Hands');
    await page.goto('/workshop#/tags');
    await expect(tag).toContainText('1 item');
    await expect(tag).toContainText('Poised');

    await page.goto('/workshop#/changes');
    await page.getByRole('button', { name: 'Send 3' }).click();
    await expect(page.getByRole('status')).toContainText('Sent: logs/workshop/');
    const folder = test.info().outputPath('workshop');
    const [name = ''] = readdirSync(folder);
    const { changes } = JSON.parse(readFileSync(join(folder, name, 'changes.json'), 'utf8')) as {
        changes: unknown[];
    };
    expect(changes).toMatchObject([
        { type: 'add', about: { type: 'tag', id: 'seaWorn' }, fields: { name: 'Sea-worn' } },
        { about: { id: 'poised' }, field: 'rollsOn', to: { hands: ['seaWorn'] } },
        { about: { id: 'workGloves' }, field: 'tags', to: ['seaWorn'] },
    ]);
});

test('a new affix goes from the + of its family to what is sent, as any other is written', async ({
    page,
}) => {
    await page.goto('/workshop#/affixes');
    await page.getByRole('link', { name: 'New affix in Weather' }).click();
    await page.getByLabel('Reads as').click();
    // Without a name, and Enter begins a new line rather than sending the form.
    await page.keyboard.type('Gain +8% static resistance');
    await page.keyboard.press('Enter');
    await page.keyboard.type('and 4% [[Sea Legs]] for 3 s');
    await page.getByLabel('Rolls at least').fill('8');
    await page.getByLabel('Rolls at most').fill('8');
    await page.getByRole('button', { name: 'Add to the draft' }).click();
    await expect(page.locator('h1')).toHaveText('Unnamed prefix');
    // With its family rather than at the end of the list.
    await expect(page.locator('.list .row', { hasText: 'Anatine' }).locator('+ *')).toHaveText(
        'Unnamed prefix',
    );

    // Its family rolls on several places that differ, so that it starts with none.
    const places = page.getByRole('group', { name: 'Rolls on' });
    await places.getByRole('button', { name: 'Head' }).click();

    // One roll drives both numbers, and the third stays.
    const lines = page.locator('.preview .affix-lines.prefix .affix');
    await expect(lines.filter({ hasText: 'Sea Legs' })).toHaveText('and 4% Sea Legs for 3 s');
    const second = page.getByRole('group', { name: 'Reads as, number 2' });
    await second.locator('[data-value=share]').click();
    await page.getByLabel('Tier 1, min').fill('4');
    await page.getByLabel('Tier 1, max').fill('4');
    await expect(lines.filter({ hasText: 'Sea Legs' })).toHaveText('and 2% Sea Legs for 3 s');
    await expect(lines.filter({ hasText: 'Static' })).toHaveText('Gain +4% Static Resistance');

    // Its new word is made a keyword from beside the text, and explains itself on a click.
    const field = page.getByLabel('Reads as', { exact: true });
    await expect(field).toHaveValue(/and 2% \[\[Sea Legs\]\] for 3 s$/);
    await page.getByRole('button', { name: 'Make “Sea Legs” a keyword' }).click();
    const keyword = page.locator('[data-word=seaLegs]');
    await keyword.getByLabel('Meaning').fill('You never slip.');
    await expect(keyword).toContainText('Mentioned by 1');
    await page.keyboard.press('Escape');
    await page.goBack();
    await page.locator('.preview').getByText('Sea Legs').click();
    await expect(page.getByText('You never slip.')).toBeVisible();

    await page.goto('/workshop#/changes');
    await page.getByRole('button', { name: 'Send 2' }).click();
    await expect(page.getByRole('status')).toContainText('Sent: logs/workshop/');
    const folder = test.info().outputPath('workshop');
    const [name = ''] = readdirSync(folder);
    const read = (file: string) => readFileSync(join(folder, name, file), 'utf8');
    const { changes } = JSON.parse(read('changes.json')) as { changes: unknown[] };
    expect(changes).toMatchObject([
        {
            ...{ type: 'add', about: { type: 'affix' } },
            fields: { name: '', family: 'weather', kind: 'prefix', rollsOn: { head: 'any' } },
            text: 'Gain +{value}% static resistance\nand {4 of 8}% [[Sea Legs]] for 3 s',
        },
        {
            ...{ type: 'add', about: { type: 'keyword', id: 'seaLegs' } },
            fields: { name: 'Sea Legs', description: 'You never slip.' },
        },
    ]);
    expect(read('changes.md')).toContain('Unnamed prefix');
});

test('an implicit for an outfit goes from its page to its tooltip and to what is sent', async ({
    page,
}) => {
    await page.goto('/workshop#/outfits');
    // The Dredger’s has armor too, but only at lower levels.
    await page.getByRole('button', { name: 'Armor', exact: true }).click();
    await page.getByLabel('From level').selectOption('8');
    await expect(page.locator('.outfit-table a.row', { hasText: 'Diver’s' })).toBeVisible();
    await expect(page.locator('.outfit-table a.row', { hasText: 'Dredger’s' })).toHaveCount(0);
    await page.locator('.outfit-table a.row', { hasText: 'Diver’s' }).click();
    await expect(page).toHaveURL(/#\/outfits\/diversOutfit/);
    await expect(page.locator('h1')).toHaveText('Diver’s');

    // Whatever one points at shows its tooltip.
    const tooltip = page.locator('.preview .item-tooltip');
    await page.locator('[data-body=cervitaur] .doll [data-piece=diversAirTanks]').hover();
    await expect(tooltip).toContainText('Diver’s Air Tanks');
    // And so does the piece that one chooses for an implicit, beside the one that the helmet has.
    await page.getByRole('button', { name: 'Another implicit' }).click();
    const piece = page.locator('.implicit-card').last().getByRole('group', { name: 'Piece' });
    await piece.getByRole('button', { name: 'Gauntlets' }).click();
    await expect(tooltip).toContainText('Diver’s Gauntlets');
    const text = page.locator('[data-on=diversGauntlets]').getByLabel('Implicit', { exact: true });
    await text.fill('Hold on to anything');
    await page.getByLabel('Note').fill('It is about the gauntlets');
    await expect(tooltip).toContainText('Hold on to anything');
    await expect(tooltip).toContainText('With 3 Diver’s pieces');
    const needs = page.locator('[data-on=diversGauntlets]').getByRole('group', { name: 'Needs' });
    await needs.getByRole('button', { name: '4' }).click();
    await expect(tooltip).toContainText('With 4 Diver’s pieces');

    // One more for the same outfit, on another piece and by itself.
    await page.getByRole('button', { name: 'Another implicit' }).click();
    const other = page.locator('.implicit-card').last();
    await other.getByLabel('Implicit', { exact: true }).fill('Sink');
    await other.getByRole('button', { name: 'only itself' }).click();
    await other.getByRole('button', { name: 'Boots' }).click();
    await expect(page.locator('[data-on=diversLeadBoots]')).toContainText('Works by itself');
    await expect(tooltip).toContainText('Diver’s Lead Boots');
    await expect(tooltip).toContainText('Sink');
    await expect(tooltip).not.toContainText('pieces');

    await page.reload();
    await expect(text).toHaveValue('Hold on to anything');
    await page.locator('[data-body=cervitaur] .doll [data-piece=diversGauntlets]').hover();
    await expect(tooltip).toContainText('Hold on to anything');

    // To a piece, and from there back to the outfit.
    await page.locator('[data-body=human] .doll [data-piece=diversGauntlets]').click();
    await expect(page.locator('h1')).toHaveText('Diver’s Gauntlets');
    await page.locator('.detail-heading a', { hasText: 'Diver’s' }).click();
    await expect(page.locator('h1')).toHaveText('Diver’s');

    await page.locator('.tabs a', { hasText: 'Changes' }).click();
    await page.getByRole('button', { name: 'Send 3' }).click();
    await expect(page.getByRole('status')).toContainText('Sent: logs/workshop/');
    const folder = test.info().outputPath('workshop');
    const [name = ''] = readdirSync(folder);
    const { changes } = JSON.parse(readFileSync(join(folder, name, 'changes.json'), 'utf8')) as {
        changes: unknown[];
    };
    const about = { type: 'outfit', id: 'diversOutfit' };
    expect(changes).toMatchObject([
        {
            ...{ type: 'implicit', about, on: 'diversGauntlets', from: null },
            to: { pieces: 4, text: 'Hold on to anything' },
        },
        { type: 'note', about, note: 'It is about the gauntlets' },
        {
            ...{ type: 'implicit', about, on: 'diversLeadBoots', from: null },
            to: { pieces: 1, text: 'Sink' },
        },
    ]);
});

test('F8 reports a problem with a picture, also while typing, and leaves the draft alone', async ({
    page,
}) => {
    await page.goto('/workshop#/affixes/poised');
    const name = page.locator('.detail').getByLabel('Name', { exact: true });
    await name.fill('Poiseful');
    await page.keyboard.press('F8');
    const box = page.locator('#report input');
    await expect(box).toBeFocused();
    await page.keyboard.type('The name looks odd / really');
    await page.keyboard.press('Enter');
    await expect(page.locator('.said')).toContainText('Report saved: ');
    // Back in the field, whose text is as it was.
    await expect(page.locator('#report')).toBeHidden();
    await expect(name).toBeFocused();
    await expect(name).toHaveValue('Poiseful');
    await expect(page.locator('.tabs a', { hasText: 'Changes' })).toContainText('1');

    const folder = test.info().outputPath('reports');
    const [saved = ''] = readdirSync(folder);
    expect(saved).toMatch(/^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d-the-name-looks-odd-really$/);
    expect(readdirSync(join(folder, saved)).sort()).toEqual(['report.json', 'screenshot.jpg']);
    const picture = readFileSync(join(folder, saved, 'screenshot.jpg'));
    expect([...picture.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(picture.length).toBeGreaterThan(1000);
    const about = JSON.parse(readFileSync(join(folder, saved, 'report.json'), 'utf8')) as {
        client: { url: string };
    };
    expect(about).toMatchObject({
        ...{ from: 'workshop', note: 'The name looks odd / really', client: { errors: [] } },
        draft: [{ change: { about: { id: 'poised' }, field: 'name', to: 'Poiseful' } }],
    });
    expect(about.client.url).toContain('#/affixes/poised');
});

test('a report that can’t be sent keeps what was typed', async ({ page }) => {
    await page.addInitScript(() => (window.gameConfig = { server: 'ws://127.0.0.1:1' }));
    await page.goto('/workshop#/tags');
    await page.keyboard.press('F8');
    await page.keyboard.type('Lost words');
    await page.keyboard.press('Enter');
    await expect(page.locator('.said')).toContainText('The report was not saved');
    await expect(page.locator('#report input')).toHaveValue('Lost words');
    await page.keyboard.press('Escape');
    await expect(page.locator('#report')).toBeHidden();
});

test('the game’s terminal opens it in a tab of its own', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await page.waitForFunction(() => window.game?.playerId !== undefined);
    await page.keyboard.press('Backquote');
    await expect(page.locator('#terminal input')).toBeFocused();
    await page.keyboard.type('itemworkshop');
    const opened = page.waitForEvent('popup');
    await page.keyboard.press('Enter');
    await expect((await opened).locator('.tabs a', { hasText: 'Affixes' })).toBeVisible();
    await expect(page.locator('#terminal .output')).toContainText('Opened the item workshop');
});
