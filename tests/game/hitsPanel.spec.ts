import { expect, runCommand, test } from './fixtures.ts';

test.use({ spawns: false });

test('the sliders for hits change what is seen, and the world where it has to be', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    const panel = page.locator('#hits-panel');
    await expect(panel).toBeHidden();
    expect(await runCommand(page, 'hits')).toBe('Shows the sliders for hits');
    await expect(panel).toBeVisible();
    const press = (name: string) => panel.getByRole('button', { name }).click();
    const sliders = panel.locator('input');
    const readGiveWay = () => sliders.first().inputValue();
    const getPaces = () => page.evaluate(() => window.game?.world?.handling?.attackPace);

    await sliders.first().fill('0.6');
    expect(await runCommand(page, 'tune hits.light.giveWay')).toContain('giveWay 0.6');
    await sliders.last().fill('0.8');
    await expect.poll(getPaces).toEqual({ heavy: 0.8 });

    // Between how it was and what is set, and back.
    await press('As before');
    expect(await readGiveWay()).toBe('0');
    await expect.poll(getPaces).toBeUndefined();
    await press('New');
    expect(await readGiveWay()).toBe('0.6');
    await expect.poll(getPaces).toEqual({ heavy: 0.8 });

    await page.reload();
    await expect(panel).toBeVisible();
    await expect.poll(readGiveWay).toBe('0.6');
    await press('Put all back');
    expect(await runCommand(page, 'tune --diff')).toBe('Nothing differs from the code');
    await expect.poll(getPaces).toBeUndefined();
    expect(errors).toEqual([]);
});
