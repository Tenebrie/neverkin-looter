import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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
    expect(before).toContain('When your barrier breaks');
    const after = before.replace('When your barrier breaks', 'As your barrier shatters');
    await field.fill(after);
    const tooltip = page.locator('.preview .item-tooltip');
    await expect(tooltip).toContainText('As your Barrier shatters');

    await page.reload();
    await expect(field).toHaveValue(after);
    await expect(tooltip).toContainText('As your Barrier shatters');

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
            { type: 'text', about: { type: 'affix', id: 'retorting' }, from: before, to: after },
        ],
    });
    expect(read('changes.md')).toContain(after);

    // Back to where one was, with the edit still there to take back.
    await page.keyboard.press('Escape');
    await expect(page.locator('h1')).toHaveText('Retorting');
    await page.getByRole('button', { name: 'Undo line 1' }).click();
    await expect(field).toHaveValue(before);
    await expect(tooltip).toContainText('When your Barrier breaks');
});

test('a base shows only at the levels it drops at, and a tag opens affixes to a weapon', async ({
    page,
}) => {
    await page.goto('/workshop#/items/tidewardensSabre?level=3');
    const levels = page.locator('.preview').getByRole('group', { name: 'Level' });
    await expect(levels.getByRole('button', { name: '3', exact: true })).toBeDisabled();
    await expect(levels.locator('[aria-pressed=true]')).toHaveText('6');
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
    await page.keyboard.type('workshop');
    const opened = page.waitForEvent('popup');
    await page.keyboard.press('Enter');
    await expect((await opened).locator('.tabs a', { hasText: 'Affixes' })).toBeVisible();
    await expect(page.locator('#terminal .output')).toContainText('Opened the item workshop');
});
