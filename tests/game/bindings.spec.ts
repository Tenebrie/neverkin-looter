import { content } from '../../src/content/gameContent.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

for (const { system, label } of [
    { system: 'Macintosh; Intel Mac OS X 10_15_7', label: 'Shift' },
    { system: 'Windows NT 10.0; Win64; x64', label: 'RMB' },
]) {
    test.describe(system, () => {
        test.use({ userAgent: `Mozilla/5.0 (${system})` });

        test(`shows ${label} for the second attack, and takes any of its keys`, async ({
            page,
            game,
        }) => {
            await page.addInitScript(() => {
                localStorage.setItem('entailorment-class', 'hexdealer');
            });
            await page.goto('/?renderer=flat');
            const slot = page.locator('.slot[data-skill="theSpread"]');
            await expect(slot.locator('.key')).toHaveText(label);

            const witch = game.world.actors.find(({ kind }) => kind === 'hexdealer');
            if (!witch) throw new Error('No Hexdealer');
            await page.mouse.move(850, 350);
            // Walking at the same time, as Shift changes what other keys type.
            await page.keyboard.down('KeyD');
            for (const use of [
                () => page.keyboard.press('ShiftLeft'),
                () => page.keyboard.press('KeyC'),
                () => page.mouse.click(850, 350, { button: 'right' }),
            ]) {
                giveBuff(content, witch, 'tower', witch.id, { stacks: 5 });
                await expect(page.locator('.buff.card[data-buff="tower"]')).toHaveCount(5);
                await use();
                await expect.poll(() => witch.buffs.tower?.stacks ?? 0).toBeLessThan(5);
            }
            await page.keyboard.up('KeyD');
            expect(witch.position.x).toBeGreaterThan(1);
        });
    });
}
