import { content } from '../../src/content/gameContent.ts';
import { getSkillChoice, placeSkill } from '../../src/sim/skillChoice.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, readPosition, runCommand, test, untilFree } from './fixtures.ts';
import { SKILLED_LEVEL } from '../support/skilledLevel.ts';

// With every skill open.
test.use({ spawns: false, changes: { levels: { ...content.levels, start: SKILLED_LEVEL } } });

for (const renderer of ['three', 'flat']) {
    test(`dance as Moiré with the ${renderer} renderer`, async ({ page, game }) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`/?renderer=${renderer}`);
        await runCommand(page, 'class dancer');
        await expect(page.locator('.slot[data-skill="pirouette"]')).toBeVisible();
        const moire = game.world.actors.find(({ kind }) => kind === 'dancer');
        if (!moire) throw new Error('No Moiré');
        moire.position = { x: -5, y: 0 };
        await expect.poll(async () => (await readPosition(page)).x).toBeLessThan(-4.9);
        await page.mouse.move(900, 350);
        const worn = () => moire.buffs['dressed']?.stacks ?? 0;
        const foes = [
            [4.5, 0],
            [4.5, 2],
        ].map(([x = 0, y = 0]) => {
            const foe = spawnActor(game.world, content, 'grunt', { x: x - 5, y });
            foe.health = 1000;
            return foe;
        });

        await page.keyboard.press('Digit1');
        await expect.poll(() => foes.every(({ buffs }) => 'stitched' in buffs)).toBe(true);
        await untilFree(page);
        await page.keyboard.press('KeyQ');
        await expect.poll(worn).toBe(6);
        for (const foe of foes) {
            const distance = () =>
                Math.hypot(foe.position.x - moire.position.x, foe.position.y - moire.position.y);
            await expect.poll(distance).toBeLessThan(2.8);
        }

        await untilFree(page);
        await page.keyboard.press('KeyE');
        await expect.poll(() => 'inStep' in moire.buffs).toBe(true);
        await untilFree(page);
        await page.keyboard.press('KeyR');
        await expect.poll(worn).toBe(0);
        await untilFree(page);

        // What she spends is a ribbon that is out, over and over for as long as there is one.
        await page.keyboard.down('KeyC');
        await expect.poll(worn).toBe(6);
        await page.keyboard.up('KeyC');
        await untilFree(page);

        // The dodge of her own, there and back again.
        moire.chosenSkills = placeSkill(getSkillChoice(content, moire), 'glissade', 'dodge');
        await expect(page.locator('.slot[data-skill="glissade"]')).toBeVisible();
        const { x, y } = moire.position;
        const getWay = () => Math.hypot(moire.position.x - x, moire.position.y - y);
        await page.keyboard.press('Space');
        await expect.poll(getWay, { intervals: [20] }).toBeGreaterThan(4);
        await untilFree(page);
        // It cools down, but the way back is there for now.
        const dodge = page.locator('.slot[data-position="dodge"]');
        await expect(dodge).toHaveAttribute('data-state', 'ready', { timeout: 700 });
        await page.keyboard.press('Space');
        await expect.poll(getWay, { intervals: [20] }).toBeLessThan(0.6);
        await expect(dodge).toHaveAttribute('data-state', 'cooling', { timeout: 700 });
        expect(errors).toEqual([]);
    });
}
