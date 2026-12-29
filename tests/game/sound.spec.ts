import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import type { Actor } from '../../src/sim/world.ts';
import type { Game } from '../../src/server/game.ts';
import { expect, runCommand, test, untilFree } from './fixtures.ts';

test.use({ spawns: false });

/** How often a cue was set off so far. No sound is ever played here. */
const countOf = (page: Page, cue: 'hit' | 'critical' | 'swing') =>
    page.evaluate((name) => window.game?.sound.counts[name] ?? 0, cue);

/** Puts our player in front of the target dummy, which takes any hit, and points at it. */
async function faceDummy(page: Page, game: Game): Promise<Actor> {
    await page.goto('/?renderer=flat');
    const find = (wanted: string) => game.world.actors.find(({ kind }) => kind === wanted);
    const [player, dummy] = [find('player'), find('targetDummy')];
    if (!player || !dummy) throw new Error('Someone is missing');
    player.position = { x: dummy.position.x - 1.6, y: dummy.position.y };
    await page.mouse.move(780, 360);
    return player;
}

for (const lag of [0, 150])
    test.describe(`with ${lag} ms of lag`, () => {
        test.use({ lag });

        test('one attack sounds once, although the server confirms it later', async ({
            page,
            game,
        }) => {
            await faceDummy(page, game);
            await expect
                .poll(async () => {
                    await untilFree(page);
                    await page.mouse.click(780, 360);
                    return (await countOf(page, 'hit')) + (await countOf(page, 'critical'));
                })
                .toBeGreaterThan(0);
            await untilFree(page);
            // Long enough for everything on its way to arrive.
            await page.waitForTimeout(600);
            const [swings, hits, criticals] = [
                await countOf(page, 'swing'),
                await countOf(page, 'hit'),
                await countOf(page, 'critical'),
            ];
            await page.mouse.click(780, 360);
            await expect.poll(() => countOf(page, 'swing')).toBe(swings + 1);
            await page.waitForTimeout(600);
            expect(await countOf(page, 'swing')).toBe(swings + 1);
            const all = (await countOf(page, 'hit')) + (await countOf(page, 'critical'));
            expect(all).toBe(hits + criticals + 1);
        });
    });

test('a critical hit has a sound of its own', async ({ page, game }) => {
    const player = await faceDummy(page, game);
    await expect.poll(() => player.inventory).toBeDefined();
    // Then every hit on someone with a wound is one, which would take a while to build up.
    const dummy = game.world.actors.find(({ kind }) => kind === 'targetDummy');
    if (dummy) giveBuff(content, dummy, 'wounded', player.id, { harm: 1 });
    const id = game.world.nextId++;
    const affixes = [{ id: 'keenEyed', value: 100 }];
    Object.assign(player, {
        inventory: { bag: [], worn: { hands: { id, kind: 'workGloves', affixes } } },
    });
    await page.waitForFunction(() => {
        const { world, playerId } = window.game ?? {};
        const own = world?.actors.find((actor) => actor.id === playerId);
        return own?.inventory?.worn.hands !== undefined;
    });
    const hits = await countOf(page, 'hit');
    await page.mouse.down();
    await expect.poll(() => countOf(page, 'critical')).toBeGreaterThan(1);
    await page.mouse.up();
    expect(await countOf(page, 'hit')).toBeLessThanOrEqual(hits + 1);
});

test('sounds are voted out with F7 and a number, for good', async ({ page, game }, testInfo) => {
    await faceDummy(page, game);
    const list = page.locator('#sound-votes');
    await page.keyboard.press('F7');
    await expect(list).toContainText('Nothing');
    // The world waits for it.
    await expect.poll(() => page.evaluate(() => window.game?.paused)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.game?.paused)).toBe(false);

    // All candidates play before any comes again. This has three of them, and nothing else plays it here.
    const play = async () => {
        // Two at once would be one.
        await page.waitForTimeout(50);
        const heard = await page.evaluate(() => window.game?.sound.play('hoofStone'));
        return heard?.join(' with ') ?? '';
    };
    const all = [await play(), await play(), await play()];
    expect(new Set(all).size).toBe(3);
    // Shuffled, but never the same twice in a row.
    const twice = await play();
    expect(twice).not.toBe(all[2]);
    await page.keyboard.press('F7');
    const rows = list.locator('.sound');
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText('hoofStone');
    // The one that was played twice comes first.
    await expect(rows.locator('.count')).toHaveText(['2×', '1×', '1×']);
    await page.screenshot({ path: testInfo.outputPath('list.png') });
    await page.keyboard.press('Digit1');
    await expect(rows.first()).toContainText('2 of 3 left');
    await page.keyboard.press('Digit2');
    await expect(rows.first()).toHaveAttribute('data-verdict', 'more');
    await page.keyboard.press('Digit1');
    // Typing uses no numbers, and leaving the field for a button keeps the text and presses that button.
    const why = rows.nth(1).getByRole('textbox');
    await why.fill('Too wet');
    await page.keyboard.type(' 14');
    await rows.nth(1).getByRole('button', { name: 'Not that one' }).click();
    await expect(why).toHaveValue('Too wet 14');
    // Playing one says nothing about it.
    await rows.nth(1).getByRole('button', { name: 'Play hoofStone' }).click();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Digit3');
    await why.press('Escape');
    await expect(list).toBeVisible();
    await expect(rows.nth(1)).toContainText('1 of 3 left');
    await page.screenshot({ path: testInfo.outputPath('voted.png') });
    await page.keyboard.press('F7');
    await expect(list).toBeHidden();
    // The numbers used no skill, nor did the click.
    expect(await countOf(page, 'hit')).toBe(0);

    const log = readFileSync(testInfo.outputPath('soundVotes.jsonl'), 'utf8').trim();
    const votes = log
        .split('\n')
        .map((line) => JSON.parse(line) as { verdict: string; comment: string });
    expect(votes.map(({ verdict, comment }) => [verdict, comment])).toEqual([
        ['out', ''],
        ['more', ''],
        ['out', ''],
        ['none', 'Too wet 14'],
        ['out', 'Too wet 14'],
    ]);
    expect(votes[0]).toMatchObject({ sound: twice });

    const left = await play();
    expect(all).toContain(left);
    expect(await play()).toBe(left);
    await page.reload();
    expect(await play()).toBe(left);
    // Taken back, all of them play again.
    await page.evaluate(
        (sounds) => sounds.forEach((sound) => window.game?.sound.vote(sound, 'out')),
        all.filter((sound) => sound !== left),
    );
    expect(await play()).not.toBe(await play());

    expect(await runCommand(page, 'volume 40')).toBe('The volume is 40');
    await page.reload();
    expect(await runCommand(page, 'volume')).toBe('The volume is 40');
});
