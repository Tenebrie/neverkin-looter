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

test('a base shows only at the levels it drops at, and a trait opens affixes to a weapon', async ({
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
    await page.getByRole('button', { name: 'Single wielding' }).click();
    await expect(poised).toHaveCount(1);
    await page.getByRole('button', { name: 'Undo Traits' }).click();
    await expect(poised).toHaveCount(0);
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
