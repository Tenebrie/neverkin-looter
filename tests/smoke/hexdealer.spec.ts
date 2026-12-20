import { content } from '../../src/content/gameContent.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

for (const renderer of ['three', 'flat']) {
    test(`choose the Hexdealer and play her cards with the ${renderer} renderer`, async ({
        page,
        game,
    }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`/?renderer=${renderer}`);
        await page.keyboard.press('Escape');
        await page.screenshot({ path: testInfo.outputPath('classes.png') });
        await page.getByRole('button', { name: 'Hexdealer' }).click();
        await expect(page.getByText('Paused')).toBeHidden();
        await expect(page.locator('.slot[data-skill="theSpread"]')).toBeVisible();

        const witch = () => {
            const found = game.world.actors.find(({ kind }) => kind === 'hexdealer');
            if (!found) throw new Error('No Hexdealer');
            return found;
        };
        const cards = page.locator('.buff.card');
        await page.mouse.move(850, 350);
        await page.mouse.down();
        await expect(cards).toHaveCount(5, { timeout: 10_000 });
        await page.screenshot({ path: testInfo.outputPath('hand.png') });
        await page.mouse.up();

        // Sturdy ones, to see everything happen to them.
        const monsters = [4, 5, 6].flatMap((x) =>
            [-1.5, 0, 1.5].map((y) => spawnActor(game.world, content, 'grunt', { x, y })),
        );
        for (const monster of monsters) monster.health = 400;

        const suffer = (buff: string) =>
            expect.poll(() => monsters.some(({ buffs }) => buff in buffs)).toBe(true);
        await page.keyboard.press('KeyR');
        await page.waitForTimeout(700);
        await page.screenshot({ path: testInfo.outputPath('devil.png') });
        await page.keyboard.press('KeyQ');
        await suffer('withered');
        await page.keyboard.press('KeyE');
        await suffer('judged');
        await page.waitForTimeout(250);
        await page.screenshot({ path: testInfo.outputPath('marks.png') });

        const { health } = witch();
        expect(health).toBeGreaterThan(0);
        await page.mouse.click(850, 350, { button: 'right' });
        await expect.poll(() => Object.keys(witch().buffs)).not.toContain('tower');
        await page.waitForTimeout(600);
        await page.screenshot({ path: testInfo.outputPath('spread.png') });
        await page.waitForTimeout(450);
        await page.screenshot({ path: testInfo.outputPath('blast.png') });
        expect(errors).toEqual([]);
    });
}

test('asks for a class the first time, and remembers it', async ({ page, game }) => {
    const kinds = () => game.world.actors.map(({ kind }) => kind);
    await page.addInitScript(() => {
        if (!sessionStorage.getItem('asked')) localStorage.clear();
        sessionStorage.setItem('asked', 'true');
    });
    await page.goto('/?renderer=flat');
    await expect(page.getByText('Choose your class')).toBeVisible();
    await page.getByRole('button', { name: 'Hexdealer' }).click();
    await expect.poll(kinds).toContain('hexdealer');
    await page.reload();
    await expect(page.locator('.slot[data-skill="theSpread"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hexdealer' })).toBeHidden();
    expect(kinds()).toContain('hexdealer');
});
