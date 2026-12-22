import { content } from '../../src/content/gameContent.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, test, untilFree } from './fixtures.ts';

// With every skill open.
test.use({ spawns: false, changes: { levels: { ...content.levels, start: 3 } } });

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
        const next = page.locator('.buff.nextCard');
        const target = spawnActor(game.world, content, 'targetDummy', { x: 2, y: 0 });
        await page.mouse.move(850, 350);
        await expect(next).toHaveCount(1);
        await page.mouse.down();
        await expect(cards).not.toHaveCount(0);
        await page.screenshot({ path: testInfo.outputPath('swing.png') });
        await expect(cards).toHaveCount(5);
        await expect(next).toHaveCount(0);
        await page.screenshot({ path: testInfo.outputPath('hand.png') });
        await page.mouse.up();
        game.world.actors = game.world.actors.filter((actor) => actor !== target);

        // Tooltips cover the cards.
        const slot = page.locator('.slot[data-skill="theDevil"]');
        await slot.hover();
        await expect(slot.locator('.tooltip')).toHaveCSS('opacity', '1');
        await page.screenshot({ path: testInfo.outputPath('tooltip.png') });
        const isCovered = await page.evaluate(() => {
            const card = [...document.querySelectorAll('.buff.card')].at(-1);
            const tooltip = document.querySelector<HTMLElement>(
                '.slot[data-skill="theDevil"] .tooltip',
            );
            if (!card || !tooltip) return undefined;
            for (const element of [card as HTMLElement, tooltip])
                element.style.pointerEvents = 'auto';
            const { x, y, width, height } = card.getBoundingClientRect();
            const top = document.elementFromPoint(x + width / 2, y + height / 2);
            for (const element of [card as HTMLElement, tooltip]) element.style.pointerEvents = '';
            return top !== null && tooltip.contains(top);
        });
        expect(isCovered).toBe(true);
        await page.mouse.move(850, 350);

        // Sturdy ones, to see everything happen to them.
        const monsters = [4, 5, 6].flatMap((x) =>
            [-1.5, 0, 1.5].map((y) => spawnActor(game.world, content, 'grunt', { x, y })),
        );
        for (const monster of monsters) monster.health = 400;
        // However long this takes, they don't wear her down.
        witch().health = 1e6;

        const suffer = (buff: string) =>
            expect.poll(() => monsters.some(({ buffs }) => buff in buffs)).toBe(true);
        await page.keyboard.press('KeyR');
        await page.waitForTimeout(700);
        await page.screenshot({ path: testInfo.outputPath('devil.png') });
        // Each card once the last is over, so that none is pressed while she is busy.
        await untilFree(page);
        await page.keyboard.press('KeyQ');
        await suffer('withered');
        await untilFree(page);
        await page.keyboard.press('KeyE');
        await suffer('judged');
        await page.waitForTimeout(250);
        await page.screenshot({ path: testInfo.outputPath('marks.png') });

        const { health } = witch();
        expect(health).toBeGreaterThan(0);
        await untilFree(page);
        await page.mouse.click(850, 350, { button: 'right' });
        await expect.poll(() => Object.keys(witch().buffs)).not.toContain('tower');
        await page.waitForTimeout(600);
        await page.screenshot({ path: testInfo.outputPath('spread.png') });
        await page.waitForTimeout(450);
        await page.screenshot({ path: testInfo.outputPath('blast.png') });
        expect(errors).toEqual([]);
    });
}

test('asks for a class the first time, and remembers it', async ({ page, game }, testInfo) => {
    const kinds = () => game.world.actors.map(({ kind }) => kind);
    await page.addInitScript(() => {
        if (!sessionStorage.getItem('asked')) localStorage.clear();
        sessionStorage.setItem('asked', 'true');
    });
    await page.goto('/?renderer=flat');
    await expect(page.getByText('Choose your class')).toBeVisible();
    await expect(page.locator('#menu .class')).toHaveCount(content.classes.length);
    await expect(page.getByText('Town portal')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('welcome.png') });
    await page.getByRole('button', { name: 'Hexdealer' }).click();
    await expect.poll(kinds).toContain('hexdealer');
    await page.reload();
    await expect(page.locator('.slot[data-skill="theSpread"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hexdealer' })).toBeHidden();
    expect(kinds()).toContain('hexdealer');
});
