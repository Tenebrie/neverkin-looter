import { expect, test } from './fixtures.ts';

test('number keys choose the ability that a click uses', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.mouse.move(900, 360);

  for (const [key, skill] of [
    ['2', 'jumpingGrenade'],
    ['3', 'leechBomb'],
    ['1', 'strike'],
  ] as const) {
    await page.keyboard.press(key);
    await expect(page.getByText(`Ability ${key}: ${skill}`, { exact: true })).toBeVisible();
    await page.mouse.click(900, 360);
    // Checked every frame, because an ability is short.
    await page.waitForFunction((wanted) => {
      const { world, playerId } = window.game ?? {};
      const action = world?.actors.find(({ id }) => id === playerId)?.action;
      return action?.skill === wanted && action.executed;
    }, skill);
    await page.screenshot({ path: testInfo.outputPath(`${skill}.png`) });
    await page.waitForFunction(() => {
      const { world, playerId } = window.game ?? {};
      return world?.actors.find(({ id }) => id === playerId)?.action === null;
    });
  }
});
