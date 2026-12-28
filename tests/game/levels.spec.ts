import { content } from '../../src/content/gameContent.ts';
import { getExperienceAt } from '../../src/sim/levels.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, openRift, runCommand, test } from './fixtures.ts';
import { getSpotBesideRiftstone } from '../support/besideRiftstone.ts';

test.use({ spawns: false });

test('a new level opens a skill, and says so', async ({ page, game }, testInfo) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class warden');
    const kick = page.locator('.slot[data-skill="hindKick"]');
    await expect(kick).toHaveAttribute('data-state', 'locked');
    await expect(page.locator('#experience')).toHaveAttribute('data-level', '1');
    await kick.hover();
    await expect(kick.locator('.tooltip')).toContainText('Opens at level 2');
    await page.screenshot({ path: testInfo.outputPath('locked.png') });
    await page.mouse.move(800, 350);

    // Into a rift, where one more kill is enough.
    const briar = game.world.actors.find(({ kind }) => kind === 'warden');
    if (!briar) throw new Error('No Briar');
    briar.position = getSpotBesideRiftstone();
    await expect(page.getByText('Open a rift')).toBeVisible();
    await openRift(page);
    await expect.poll(() => game.world.rift).not.toBeNull();
    const { rift } = game.world;
    if (!rift) throw new Error('No rift');
    expect(rift.level).toBe(1);
    game.world.actors = [briar];
    briar.position = { ...rift.dungeon.entrance };
    await expect(page.locator('#rift-level')).toHaveText('Rift level 1');
    briar.experience = getExperienceAt(content.levels, 2) - 5;
    const { x, y } = briar.position;
    spawnActor(game.world, content, 'runt', { x: x + 2, y }).health = 1;
    await page.mouse.down();
    await expect(page.locator('#level-up')).toContainText('Hind Kick unlocked');
    await page.mouse.up();
    await page.screenshot({ path: testInfo.outputPath('levelUp.png') });
    await expect(page.locator('#experience')).toHaveAttribute('data-level', '2');
    await expect(kick).toHaveAttribute('data-state', 'ready');
    await expect(page.locator('.slot[data-skill="stampede"]')).toHaveAttribute(
        'data-state',
        'locked',
    );
    await page.keyboard.press('KeyQ');
    await expect.poll(() => briar.cooldowns.hindKick ?? 0).toBeGreaterThan(0);
});

test('two levels in a row show what both opened', async ({ page }, testInfo) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class warden');
    await runCommand(page, 'level 2');
    await runCommand(page, 'level 3');
    const banner = page.locator('#level-up');
    await expect(banner).toHaveCount(1);
    await expect(banner.locator('.level')).toHaveText('Level 3');
    await expect(banner.locator('.opened')).toHaveText([
        /Hind Kick unlocked/,
        /Nature Reserve unlocked/,
    ]);
    await page.screenshot({ path: testInfo.outputPath('twoLevels.png') });
});

test('the riftstone asks for a level, one of all tiers, and has one button for it', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    // Rift 9 is open then, and offered to someone of that level.
    game.world.completedRiftLevel = 6;
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    player.experience = getExperienceAt(content.levels, 9);
    player.position = getSpotBesideRiftstone();
    const box = page.locator('#choice');
    const button = box.locator('.use');
    const chosen = box.locator('[aria-checked="true"]');
    const use = async () => {
        await expect(page.getByText('Open a rift')).toBeVisible();
        await page.keyboard.press('KeyF');
        await expect(box).toBeVisible();
    };
    const close = async () => {
        await expect(page.getByText('Abandon the rift')).toBeVisible();
        await page.keyboard.press('KeyF');
        await expect(box).toBeVisible();
        await page.keyboard.press('KeyF');
        await expect.poll(() => game.world.rift).toBeNull();
    };
    const level = () => game.world.rift?.level;

    // Escape closes only this, and walking away does too.
    await use();
    await expect(box.locator('.tier')).toHaveCount(2);
    await page.screenshot({ path: testInfo.outputPath('choice.png') });
    await page.keyboard.press('Escape');
    await expect(box).toBeHidden();
    await expect(page.locator('#menu')).toBeHidden();
    await use();
    player.position = { x: 0, y: 4 };
    await expect(box).toBeHidden();
    player.position = getSpotBesideRiftstone();

    // A number goes to the highest level of a tier, and the arrows through all that are open.
    await use();
    await expect(chosen).toHaveText('9');
    for (const [key, wanted] of [
        ['Digit1', '7'],
        ['ArrowRight', '8'],
        ['ArrowRight', '9'],
        ['ArrowRight', '9'],
        ['Digit1', '7'],
        ['Digit2', '9'],
        ['ArrowLeft', '8'],
        ['ArrowLeft', '7'],
        ['ArrowLeft', '6'],
    ] as const) {
        await page.keyboard.press(key);
        // One in all.
        await expect(chosen).toHaveText(wanted);
        await expect(button).toContainText(`Open rift ${wanted}`);
    }
    expect(level()).toBeUndefined();
    await page.keyboard.press('Enter');
    await expect.poll(level).toBe(6);
    await close();
    // One's own is a matter of pressing the same key twice.
    await use();
    await page.keyboard.press('KeyF');
    await expect.poll(level).toBe(9);
    await close();
    // A click on a level chooses it. One that isn't open can't be chosen, and a tier is no button.
    await use();
    const [first, second] = [box.locator('.tier').nth(0), box.locator('.tier').nth(1)];
    await second.getByText('10', { exact: true }).click({ force: true });
    await expect(chosen).toHaveText('9');
    await first.getByText('2', { exact: true }).click();
    await expect(chosen).toHaveText('2');
    await first.locator('.label').click();
    await second.locator('.label').click();
    await expect(chosen).toHaveText('2');
    await expect(box).toBeVisible();
    expect(level()).toBeUndefined();
    await button.click();
    await expect.poll(level).toBe(2);
    await close();
    // What isn't open yet says how to get there, and does nothing.
    game.world.completedRiftLevel = 0;
    await use();
    await expect(first).toContainText('Beat the boss of rift 1 to open rift 4');
    await expect(second).toContainText('Beat the boss of rift 5');
    await page.keyboard.press('Digit2');
    await expect(chosen).toHaveText('3');
    await expect(box).toBeVisible();
});
