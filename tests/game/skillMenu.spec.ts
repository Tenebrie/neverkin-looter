import type { Locator, Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import type { SkillCategory } from '../../src/sim/content.ts';
import { getSkillDef, SKILL_CATEGORIES } from '../../src/sim/content.ts';
import { listChoosableSkills } from '../../src/sim/skillChoice.ts';
import { spawnActor } from '../../src/sim/world.ts';
import type { Game } from '../../src/server/game.ts';
import { expect, runCommand, test, untilFree } from './fixtures.ts';
import { SKILLED_LEVEL } from '../support/skilledLevel.ts';

// With every skill open.
test.use({ spawns: false, changes: { levels: { ...content.levels, start: SKILLED_LEVEL } } });

const start = async (page: Page, game: Game, wanted = 'warden') => {
    await page.goto('/?renderer=flat');
    await runCommand(page, `class ${wanted}`);
    const find = () => game.world.actors.find(({ kind }) => kind === wanted);
    await expect.poll(() => find() !== undefined).toBe(true);
    const player = find();
    if (!player) throw new Error(`No ${wanted}`);
    return player;
};
const middleOf = async (element: Locator) => {
    // As the list may have to scroll there first.
    await element.scrollIntoViewIfNeeded();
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
    /** What is in a slot as the screen shows it. The server hears of it only once the menu closes. */
    const getChosen = (slot: string) =>
        page.evaluate((wanted) => {
            const { world, playerId } = window.game ?? {};
            const chosen = world?.actors.find(({ id }) => id === playerId)?.chosenSkills;
            return Object.entries(chosen ?? {}).find(([name]) => name === wanted)?.[1];
        }, slot);
    // From the pause menu, and by its key.
    await page.keyboard.press('Escape');
    await page.locator('#menu button', { hasText: 'Skills' }).click();
    await expect(menu).toBeVisible();
    await expect(page.locator('#menu')).toBeHidden();
    await page.keyboard.press('KeyK');
    await expect(menu).toBeHidden();
    await page.keyboard.press('KeyK');
    await expect(menu).toBeVisible();
    await expect(place('1')).toHaveAttribute('data-skill', 'hindKick');

    // Out of the list, in place of what was there.
    await drag(entry('hoofboxing'), place('1'));
    await expect(onBar('1')).toHaveAttribute('data-skill', 'hoofboxing');
    await expect.poll(() => getChosen('1')).toBe('hoofboxing');
    await expect(page.locator('#skill-bar .slot[data-skill="hindKick"]')).toHaveCount(0);
    // Two slots swap.
    await drag(place('1'), place('dodge'));
    await expect.poll(() => getChosen('dodge')).toBe('hoofboxing');
    expect(await getChosen('1')).toBe('leap');
    // Away, beside the panel. That is no attack either.
    await drag(place('dodge'), { x: 5, y: 300 });
    await expect(onBar('dodge')).not.toHaveAttribute('data-skill');
    await expect.poll(() => getChosen('dodge')).toBeUndefined();
    // Clicked, it stays in hand until the next click, also on the bar.
    await entry('hoofboop').locator('.texts .name').click();
    await expect(menu.locator('.held-skill')).toBeVisible();
    const target = await middleOf(onBar('dodge'));
    await page.mouse.click(target.x, target.y);
    await expect.poll(() => getChosen('dodge')).toBe('hoofboop');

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
    await expect.poll(() => briar.chosenSkills?.dodge).toBe('hoofboop');
    // None of those clicks was an attack.
    expect(briar.action).toBeNull();
    await page.keyboard.press('Space');
    await expect.poll(() => briar.cooldowns.hoofboop ?? 0).toBeGreaterThan(0);
});

test('unfinished skills stand at the end with their category, and leave its group', async ({
    page,
    game,
}) => {
    // The page has the skills of the real game, whichever of them are unfinished now.
    const dancer = await start(page, game, 'dancer');
    const defs = listChoosableSkills(content, dancer).map((skill) => ({
        skill,
        ...getSkillDef(content, skill),
    }));
    const unfinished = defs.filter(({ isUnfinished }) => isUnfinished);
    const isEmpty = (category: SkillCategory) =>
        !defs.some((def) => !def.isUnfinished && def.category === category);

    await page.keyboard.press('KeyK');
    const list = page.locator('#skill-menu .list');
    await expect(list.locator('.entry')).toHaveCount(defs.length);
    await expect(list.locator('.section')).toHaveCount(
        SKILL_CATEGORIES.length + (unfinished.length > 0 ? 1 : 0),
    );
    await expect(list.getByText('None yet')).toHaveCount(SKILL_CATEGORIES.filter(isEmpty).length);
    const pile = list.locator('.entries[data-unfinished]');
    await expect(pile.locator('.entry')).toHaveCount(unfinished.length);
    for (const { skill, category = '' } of unfinished)
        await expect(pile.locator(`.entry[data-skill="${skill}"] .category`)).toHaveText(
            new RegExp(`^${category}$`, 'i'),
        );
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

test('the skills keep their paint while a report is written, and scroll no further than they go', async ({
    page,
    game,
}) => {
    await start(page, game);
    await page.keyboard.press('KeyK');
    const list = page.locator('#skill-menu .list');
    await expect(list).toBeVisible();
    const { x, y } = await middleOf(list);
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 9000);
    const getLeft = () =>
        list.evaluate((all) => all.scrollHeight - all.clientHeight - all.scrollTop);
    await expect.poll(getLeft).toBeLessThan(1);
    await page.mouse.wheel(0, -9000);
    await expect.poll(() => list.evaluate((all) => all.scrollTop)).toBe(0);

    /** How much of the middle of the panel is painted, from 0 to 1. */
    const getPaint = () =>
        page.locator('#skill-menu canvas.paint').evaluate((canvas: HTMLCanvasElement) => {
            const copy = document.createElement('canvas');
            [copy.width, copy.height] = [20, 20];
            const picture = copy.getContext('2d');
            picture?.drawImage(canvas, 0, 0, 20, 20);
            return (picture?.getImageData(10, 10, 1, 1).data[3] ?? 0) / 255;
        });
    await expect.poll(getPaint).toBeGreaterThan(0.8);
    await page.keyboard.press('F8');
    await expect(page.locator('#report')).toBeVisible();
    // The game is only drawn once a second by now.
    for (let i = 0; i < 25; i++) {
        expect(await getPaint()).toBeGreaterThan(0.8);
        await page.waitForTimeout(100);
    }
});
