import { content } from '../../src/content/gameContent.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import { TICK_RATE } from '../../src/sim/config.ts';
import { getSkillChoice, placeSkill } from '../../src/sim/skillChoice.ts';
import type { Vec2 } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, readPosition, runCommand, test, untilFree } from './fixtures.ts';
import { SKILLED_LEVEL } from '../support/skilledLevel.ts';

// With every skill open.
test.use({ spawns: false, changes: { levels: { ...content.levels, start: SKILLED_LEVEL } } });

for (const renderer of ['three', 'flat']) {
    test(`fight and heal as Briar with the ${renderer} renderer`, async ({
        page,
        game,
    }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        const photograph = (name: string) =>
            page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
        await page.goto(`/?renderer=${renderer}`);
        await runCommand(page, 'class warden');
        await expect(page.locator('.slot[data-skill="sapflow"]')).toBeVisible();
        await expect(page.locator('.buff.gauge')).toBeVisible();
        const briar = game.world.actors.find(({ kind }) => kind === 'warden');
        if (!briar) throw new Error('No Briar');
        /** Someone sturdy, at a distance from where she is now. */
        const add = (kind: string, x: number, y = 0) => {
            const at: Vec2 = { x: briar.position.x + x, y: briar.position.y + y };
            const actor = spawnActor(game.world, content, kind, at);
            actor.health = Math.max(actor.health, 400);
            return actor;
        };
        giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
        await page.mouse.move(900, 350);
        // In the west of the square, with room for the spear to carry someone east before the water.
        briar.position = { x: -5, y: 0 };
        await expect.poll(async () => (await readPosition(page)).x).toBeLessThan(-4.9);

        // A spear catches whoever was kicked into the air.
        const grunt = add('grunt', 1.8);
        const { x: start } = grunt.position;
        await page.keyboard.press('KeyQ');
        await expect.poll(() => 'airborne' in grunt.buffs, { intervals: [10] }).toBe(true);
        // Up there until the spear comes, however slowly a busy browser gets to throw it.
        Object.assign(grunt.buffs.airborne ?? {}, { ticksLeft: 60 * TICK_RATE });
        // Once the kick is over, so that the throw starts at once.
        await untilFree(page);
        await page.keyboard.press('KeyC');
        await expect.poll(() => 'pinned' in grunt.buffs, { intervals: [10] }).toBe(true);
        expect(grunt.buffs).toHaveProperty('impaled');
        expect(grunt.buffs).not.toHaveProperty('airborne');
        await page.waitForTimeout(350);
        await photograph('pinned');
        await expect.poll(() => grunt.position.x - start).toBeGreaterThan(6);

        // Healing others doesn't leave her out.
        briar.health = 40;
        giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
        await untilFree(page);
        await page.keyboard.press('KeyE');
        await expect.poll(() => 'sapflowing' in briar.buffs).toBe(true);
        await photograph('sapflow');
        await expect.poll(() => briar.health).toBeGreaterThan(60);

        // Everyone in the way ends up in a heap.
        const crowd = [-1.2, 0, 1.2].map((y) => add('grunt', 2.5, y));
        const from = briar.position.x;
        // On Space, which has to be held for it, though a dodge there never repeats.
        const usual = getSkillChoice(content, briar);
        briar.chosenSkills = placeSkill(usual, 'stampede', 'dodge');
        await expect(page.locator('#skill-bar .slot[data-skill="stampede"]')).toBeVisible();
        await page.keyboard.down('Space');
        await expect.poll(() => briar.position.x - from, { intervals: [10] }).toBeGreaterThan(4);
        await photograph('stampede');
        await expect.poll(() => briar.position.x - from).toBeGreaterThan(7);
        await page.keyboard.up('Space');
        briar.chosenSkills = usual;
        for (const { position } of crowd) expect(position.x - from).toBeGreaterThan(7);

        // Those who can't be pushed break instead. Back in the open, where nothing is in the way.
        briar.position = { x: 0, y: 0 };
        const boss = add('unhugged', 3);
        boss.stamina = 1;
        // In a slow run the boss could otherwise win before a hit lands.
        briar.health = 1e6;
        await page.mouse.down();
        // Every third hit is a slam.
        const isSlamming = () =>
            briar.action?.skill === 'aerialSlamFinish' && briar.action.executed;
        await expect.poll(isSlamming, { intervals: [10] }).toBe(true);
        await photograph('slam');
        await expect.poll(() => 'broken' in boss.buffs).toBe(true);
        await page.waitForTimeout(150);
        await photograph('broken');
        await page.mouse.up();
        await untilFree(page);
        await page.keyboard.press('KeyQ');
        const isKicking = () => briar.action?.skill === 'hindKick' && briar.action.executed;
        await expect.poll(isKicking, { intervals: [10] }).toBe(true);
        await photograph('kick');
        await page.keyboard.press('Space');
        await page.waitForTimeout(80);
        await photograph('leap');
        expect(errors).toEqual([]);
    });
}

test('another weapon brings another builder, which grows with what the weapon does', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class warden');
    const builder = page.locator('#skill-bar .slot[data-position="0"]');
    await expect(builder).toHaveAttribute('data-skill', 'aerialSlam');
    const briar = game.world.actors.find(({ kind }) => kind === 'warden');
    if (!briar) throw new Error('No Briar');
    const hold = (kind: string) => {
        const item = { id: game.world.nextId++, kind };
        briar.inventory = { bag: [], worn: { mainHand: item, offHand: item } };
    };
    const power = builder.locator('.description .scaling').first();
    await expect(power).toHaveAttribute('data-power', 'attack');

    hold('lightningStaff');
    await expect(builder).toHaveAttribute('data-skill', 'aerialVolley');
    await expect(power).toHaveAttribute('data-power', 'spell');
    await expect(builder.locator('.obstacle')).toHaveCount(0);
    await builder.hover();
    await page.screenshot({ path: testInfo.outputPath('staff.png') });

    // Out of reach of any spear.
    briar.position = { x: -5, y: 0 };
    await expect.poll(async () => (await readPosition(page)).x).toBeLessThan(-4.9);
    const grunt = spawnActor(game.world, content, 'grunt', { x: 2, y: 0 });
    grunt.health = 400;
    await page.mouse.move(900, 350);
    await page.mouse.down();
    await expect.poll(() => grunt.health).toBeLessThan(400);
    await page.mouse.up();

    hold('harbourCutlass');
    await expect(builder).toHaveAttribute('data-skill', 'aerialCut');
    await expect(power).toHaveAttribute('data-power', 'attack');
});
