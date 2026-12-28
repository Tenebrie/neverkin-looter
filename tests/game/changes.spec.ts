import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

test('the list of changes opens from the terminal, and keeps what was marked as read', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const panel = page.locator('#changes');
    const current = panel.locator('.version[data-version="Current"]');
    const lines = current.locator('.change');
    const unread = panel.locator('.change[aria-checked="false"]');
    const open = async () => {
        await page.keyboard.press('Backquote');
        await expect(page.locator('#terminal input')).toBeFocused();
        await page.keyboard.type('changes');
        await page.keyboard.press('Enter');
        await expect(panel).toBeVisible();
        await expect(page.locator('#terminal')).toBeHidden();
    };
    const isWaiting = async () => {
        const { tick } = game.world;
        await page.waitForTimeout(200);
        return game.world.tick === tick;
    };

    await open();
    await expect.poll(isWaiting).toBe(true);
    // At first, only what is new.
    const all = await lines.count();
    expect(all).toBeGreaterThan(6);
    await expect(unread).toHaveCount(all);
    await expect(panel.locator('.header .count')).toHaveText(`${all} unread`);

    // Dragged over three, clicked on the fifth, and with Shift on the seventh.
    await lines.nth(0).hover();
    await page.mouse.down();
    await lines.nth(2).hover();
    await expect(unread).toHaveCount(all - 3);
    await page.mouse.up();
    await lines.nth(4).click();
    await lines.nth(6).click({ modifiers: ['Shift'] });
    await expect(unread).toHaveCount(all - 6);
    await expect(lines.nth(3)).toHaveAttribute('aria-checked', 'false');

    // Escape closes only that, and opening it again marks nothing, also after a reload.
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(page.locator('#menu')).toBeHidden();
    await expect.poll(isWaiting).toBe(false);
    await open();
    await expect(unread).toHaveCount(all - 6);
    await page.goto('/?renderer=flat');
    await open();
    await expect(unread).toHaveCount(all - 6);

    await page.getByRole('button', { name: 'Unread only' }).click();
    await expect(lines.nth(0)).toBeHidden();
    await expect(lines.nth(3)).toBeVisible();
    await expect(panel.locator('.version[data-version="MVP-1"]')).toBeHidden();
    await current.locator('.head .mark').click();
    await expect(unread).toHaveCount(0);
    await expect(panel.locator('.header .count')).toHaveText('Nothing unread');
    await current.locator('.head .mark').click();
    await expect(unread).toHaveCount(all);
});
