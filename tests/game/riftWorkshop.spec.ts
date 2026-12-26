import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator } from '@playwright/test';
import { DRAWING_SPACE } from '../../src/net/roomChanges.ts';
import { content } from '../../src/content/gameContent.ts';
import { isPlayer } from '../../src/sim/content.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

test('the rift workshop opens from the terminal, and what is drawn there can be walked and fought in, and sent', async ({
    page: game,
    roomGames,
    serverUrl,
}, testInfo) => {
    // The new tab and the frame in it have this server too.
    await game.context().addInitScript((server) => {
        window.gameConfig = { server };
    }, serverUrl);
    await game.goto('/?renderer=flat');
    await game.waitForFunction(() => window.game?.playerId !== undefined);
    await game.keyboard.press('Backquote');
    await expect(game.locator('#terminal input')).toBeFocused();
    await game.keyboard.type('riftworkshop');
    const opened = game.waitForEvent('popup');
    await game.keyboard.press('Enter');
    const page = await opened;
    const origin = new URL(game.url()).origin;
    await page.goto(`${origin}/rifts?renderer=flat`);
    await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
    const frame = page.frameLocator('iframe');
    await expect(frame.locator('body')).toHaveAttribute('data-ready', 'true');

    const plan = page.locator('#plan');
    /** The middle of a cell, as the plan is drawn in the middle of its canvas. */
    const at = async (column: number, row: number) => {
        const { x, y, width, height } = (await plan.boundingBox()) ?? raise('No plan');
        const { cell, left, top } = await plan.evaluate(
            (_, [w, h, space]) => {
                const side = Math.floor(Math.min(w - 24, h - 28) / space);
                return {
                    cell: side,
                    left: Math.floor((w - side * space) / 2),
                    top: Math.floor((h - side * space) / 2),
                };
            },
            [width, height, DRAWING_SPACE] as const,
        );
        return [x + left + (column + 0.5) * cell, y + top + (row + 0.5) * cell] as const;
    };
    const { mouse } = page;
    const drag = async (to: readonly [number, number], button: 'left' | 'right' = 'left') => {
        await mouse.down({ button });
        await mouse.move(...to, { steps: 5 });
        await mouse.up({ button });
    };
    const bring = async (tile: Locator, to: readonly [number, number]) => {
        await tile.hover();
        await drag(to);
    };

    // An empty room, with a hole in its floor.
    await page.getByRole('button', { name: 'Empty' }).click();
    const said = page.locator('.problems');
    await expect(said).toContainText('Draw some floor first');
    await mouse.move(...(await at(5, 5)));
    await drag(await at(16, 14));
    await mouse.move(...(await at(9, 9)));
    await drag(await at(10, 9), 'right');
    await page.locator('[data-shape=brush]').click();
    await mouse.move(...(await at(17, 7)));
    await mouse.down();
    await mouse.move(...(await at(19, 7)));
    await mouse.up();
    await bring(page.locator('[data-thing=door]'), await at(10, 3));
    await expect(page.locator('[data-tool=place]').first()).toHaveAttribute('aria-pressed', 'true');
    const monsters = page.locator('[data-thing=group]');
    await bring(monsters, await at(7, 12));
    await expect(said).toContainText('Monsters need');
    await bring(monsters, await at(11, 12));
    await bring(monsters, await at(15, 12));
    await expect(said).toContainText('Ready.');
    const name = page.getByLabel('Name');
    await name.fill('Trial hall');
    await name.press('Enter');

    // Its own game has it, with a character of its own.
    const [id = ''] = roomGames.listIds();
    const getWorld = () => roomGames.get(id)?.world ?? raise('No game');
    const countFloor = () => getWorld().rift?.dungeon.rows.join('').match(/\./g)?.length;
    await expect.poll(countFloor).toBe(12 * 10 - 2 + 3);
    const getPlayer = () => getWorld().actors.find((actor) => isPlayer(content, actor));
    await page.getByRole('button', { name: 'Walk here' }).click();
    await expect.poll(() => getPlayer()?.health).toBeGreaterThan(0);
    const entrance = getWorld().rift?.dungeon.entrance ?? raise('No entrance');
    await expect.poll(() => getPlayer()?.position.y).toBeCloseTo(entrance.y, 0);
    // The keys belong to the game now, and not to the terminal that was open where the page was opened.
    await page.keyboard.down('KeyD');
    await expect.poll(() => getPlayer()?.position.x).toBeGreaterThan(entrance.x + 1);
    await page.keyboard.up('KeyD');

    const wake = page.locator('.wake');
    await wake.click();
    await expect(wake).toHaveText('Send them to sleep');
    expect(getWorld().actors.some(({ asleep }) => asleep)).toBe(false);
    await page.screenshot({ path: testInfo.outputPath('awake.png') });
    await wake.click();
    await expect(wake).toHaveText('Wake the monsters');

    // The draft is there after a reload, as it was drawn.
    await page.reload();
    await expect(name).toHaveValue('Trial hall');
    await expect(said).toContainText('Ready.');
    await page.getByRole('button', { name: 'As text' }).click();
    const text = await page.locator('dialog pre').textContent();
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Send to Claude' }).click();
    await page.getByLabel('What this is about').fill('A trial');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.locator('dialog .answer').last()).toContainText('Sent: logs/rooms/');

    const folder = testInfo.outputPath('rooms');
    expect(existsSync(folder)).toBe(true);
    const [sent = ''] = readdirSync(folder);
    const { note, changes } = JSON.parse(
        readFileSync(join(folder, sent, 'changes.json'), 'utf8'),
    ) as { note: string; changes: { type: string; room: string; to: { plan: string[] } }[] };
    expect(note).toBe('A trial');
    expect(changes.map(({ type, room }) => [type, room])).toEqual([
        ['room', 'trialHall'],
        ['weight', 'trialHall'],
    ]);
    expect(changes[0]?.to.plan.join('\n')).toBe(text);
    // Nothing of it is in the game that others play.
    expect(await game.evaluate(() => window.game?.world.rift)).toBeNull();
});

function raise(problem: string): never {
    throw new Error(problem);
}
