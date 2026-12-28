import { content } from '../../src/content/gameContent.ts';
import { CARDS } from '../../src/content/tarotCards.ts';
import { getSkillChoice, placeSkill } from '../../src/sim/skillChoice.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, runCommand, test, untilFree } from './fixtures.ts';
import { SKILLED_LEVEL } from '../support/skilledLevel.ts';

// With every skill open.
test.use({ spawns: false, changes: { levels: { ...content.levels, start: SKILLED_LEVEL } } });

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
        await runCommand(page, 'class hexdealer');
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

        const slot = page.locator('.slot[data-skill="houseOfCards"]');
        await slot.hover();
        await expect(slot.locator('.tooltip')).toHaveCSS('opacity', '1');
        await page.screenshot({ path: testInfo.outputPath('tooltip.png') });
        // The cards are drawn in their orb, and say what they are.
        await cards.last().hover();
        await expect(cards.last().locator('.tooltip')).toHaveCSS('opacity', '1');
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
        const gain = (buff: string) =>
            expect.poll(() => Object.keys(witch().buffs)).toContain(buff);
        await page.keyboard.press('KeyQ');
        await suffer('judged');
        // Each skill once the last is over, so that none is pressed while she is busy.
        await untilFree(page);
        await page.keyboard.press('Digit1');
        await expect.poll(() => CARDS.filter((card) => card in witch().buffs)).toHaveLength(1);
        await untilFree(page);
        await page.keyboard.press('KeyE');
        await gain('circling');
        await page.waitForTimeout(250);
        await page.screenshot({ path: testInfo.outputPath('marks.png') });

        const { health } = witch();
        expect(health).toBeGreaterThan(0);
        await untilFree(page);
        await page.mouse.click(850, 350, { button: 'right' });
        await expect.poll(() => Object.keys(witch().buffs)).not.toContain('circling');
        await page.waitForTimeout(600);
        await page.screenshot({ path: testInfo.outputPath('spread.png') });
        await page.waitForTimeout(450);
        await page.screenshot({ path: testInfo.outputPath('blast.png') });
        await untilFree(page);
        await page.keyboard.press('KeyR');
        await gain('theWorld');
        await untilFree(page);
        witch().chosenSkills = placeSkill(getSkillChoice(content, witch()), 'theFool', 'dodge');
        await expect(page.locator('.slot[data-skill="theFool"]')).toBeVisible();
        await page.keyboard.press('Space');
        await expect
            .poll(() => game.world.actors.some(({ kind }) => kind.startsWith('fool')))
            .toBe(true);
        await page.screenshot({ path: testInfo.outputPath('fool.png') });
        expect(errors).toEqual([]);
    });
}
