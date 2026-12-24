import type { Locator, Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { spawnActor } from '../../src/sim/world.ts';
import type { Game } from '../../src/server/game.ts';
import { expect, runCommand, test, untilFree } from './fixtures.ts';

// With every skill open.
test.use({ spawns: false, changes: { levels: { ...content.levels, start: 3 } } });

const start = async (page: Page, game: Game) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class sentinel');
    const find = () => game.world.actors.find(({ kind }) => kind === 'sentinel');
    await expect.poll(() => find() !== undefined).toBe(true);
    const briar = find();
    if (!briar) throw new Error('No Briar');
    return briar;
};
const middleOf = async (element: Locator) => {
    const box = await element.boundingBox();
    if (!box) throw new Error('Not on the page');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test('skills are dragged into slots, between them and off the panel', async ({ page, game }) => {
    const briar = await start(page, game);
    const menu = page.locator('#skill-menu');
    const place = (slot: string) => menu.locator(`.place[data-position="${slot}"]`);
    const onBar = (slot: string) => page.locator(`#skill-bar .slot[data-position="${slot}"]`);
    const entry = (skill: string) => menu.locator(`.entry[data-skill="${skill}"]`);
    const drag = async (from: Locator, to: Locator | { x: number; y: number }) => {
        const [a, b] = [await middleOf(from), 'x' in to ? to : await middleOf(to)];
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 4 });
        await expect(menu.locator('.held-skill')).toBeVisible();
        await page.mouse.up();
        await expect(menu.locator('.held-skill')).toHaveCount(0);
    };
    // From the pause menu, and by its key.
    await page.keyboard.press('Escape');
    await page.locator('#menu button', { hasText: 'Skills' }).click();
    await expect(menu).toBeVisible();
    await expect(page.locator('#menu')).toBeHidden();
    await page.keyboard.press('KeyK');
    await expect(menu).toBeHidden();
    await page.keyboard.press('KeyK');
    await expect(menu).toBeVisible();
    await expect(place('1')).toHaveAttribute('data-skill', 'guardiansFury');

    // Out of the list, in place of what was there.
    await drag(entry('hoofboxing'), place('1'));
    await expect(onBar('1')).toHaveAttribute('data-skill', 'hoofboxing');
    await expect.poll(() => briar.chosenSkills?.[1]).toBe('hoofboxing');
    expect(Object.values(briar.chosenSkills ?? {})).not.toContain('guardiansFury');
    // Two slots swap.
    await drag(place('1'), place('dodge'));
    await expect.poll(() => briar.chosenSkills?.dodge).toBe('hoofboxing');
    expect(briar.chosenSkills?.[1]).toBe('leap');
    // Away, beside the panel. That is no attack either.
    await drag(place('dodge'), { x: 5, y: 300 });
    await expect(onBar('dodge')).not.toHaveAttribute('data-skill');
    await expect.poll(() => briar.chosenSkills?.dodge).toBeUndefined();
    // Clicked, it stays in hand until the next click, also on the bar.
    await entry('hoofboop').locator('.texts .name').click();
    await expect(menu.locator('.held-skill')).toBeVisible();
    const target = await middleOf(onBar('dodge'));
    await page.mouse.click(target.x, target.y);
    await expect.poll(() => briar.chosenSkills?.dodge).toBe('hoofboop');
    expect(briar.action).toBeNull();

    // Everything about it is at its icon, and only what it does beside that.
    await entry('hoofboop').locator('.tile').hover();
    await expect(entry('hoofboop').locator('.tooltip')).toBeVisible();
    await expect(entry('hoofboop').locator('.tooltip .stats')).toContainText('Cooldown');
    await expect(entry('hoofboop').locator('.texts')).not.toContainText('Cooldown');

    // Escape drops what is in hand first.
    await entry('sapflow').locator('.texts .name').click();
    await page.keyboard.press('Escape');
    await expect(menu.locator('.held-skill')).toHaveCount(0);
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(page.locator('#menu')).toBeHidden();
    await page.keyboard.press('Space');
    await expect.poll(() => briar.cooldowns.hoofboop ?? 0).toBeGreaterThan(0);
});

test('a tap hits whom it was meant for, wherever the pointer goes next', async ({ page, game }) => {
    const briar = await start(page, game);
    briar.position = { x: -5, y: 0 };
    await page.waitForTimeout(500);
    const dummy = spawnActor(game.world, content, 'targetDummy', { x: -2.5, y: 0 });
    const spot = () =>
        page.evaluate(() => ({ x: window.innerWidth / 2, y: window.innerHeight / 2 }));
    const middle = await spot();
    // Over the dummy, to our right. Then to our left before the swing gets anywhere.
    await untilFree(page);
    await page.mouse.move(middle.x + 110, middle.y);
    await page.waitForTimeout(200);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(middle.x - 300, middle.y);
    await expect.poll(() => briar.action?.executed, { intervals: [5] }).toBe(true);
    expect(Math.cos(briar.facing)).toBeGreaterThan(0.9);
    await expect.poll(() => dummy.health).toBeLessThan(1e9);
    await untilFree(page);
    // Afterwards she looks at the pointer again.
    await expect.poll(() => Math.cos(briar.facing)).toBeLessThan(-0.9);
});
