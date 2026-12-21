import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { World } from '../../src/sim/world.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

const ownIdOf = (page: Page) => page.evaluate(() => window.game?.playerId);

test('F8 keeps a picture of the game, a note and the world', async ({
    page,
    game,
    join: openOther,
}) => {
    await page.goto('/?renderer=flat');
    // With someone else there, the game goes on while the note is written.
    await openOther();
    const id = await ownIdOf(page);
    const own = () => game.world.actors.find((actor) => actor.id === id);
    const players = () => game.world.actors.filter(({ kind }) => kind === 'player');
    await expect.poll(() => players().length).toBe(2);

    await page.keyboard.press('F8');
    const field = page.locator('#report input');
    await expect(field).toBeFocused();
    const before = { ...own()?.position };
    // Every letter here also moves, uses a skill or opens something.
    await page.keyboard.type('wasd qer fib t');
    await page.keyboard.press('Space');
    await page.keyboard.type('dwarf stuck');
    await page.waitForTimeout(300);
    expect(own()?.position).toEqual(before);
    await expect(page.locator('#inventory')).toBeHidden();

    await page.keyboard.press('Enter');
    await expect(page.locator('#report')).toBeHidden();
    await expect(page.locator('#message')).toContainText('Report saved: ');

    const folder = test.info().outputPath('reports');
    const [name] = readdirSync(folder);
    expect(name).toMatch(/^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d-wasd-qer-fib-t-dwarf$/);
    const saved = join(folder, name ?? '');
    const picture = readFileSync(join(saved, 'screenshot.jpg'));
    expect([...picture.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(picture.length).toBeGreaterThan(1000);
    const about = JSON.parse(readFileSync(join(saved, 'report.json'), 'utf8')) as {
        note: string;
        player: { id: number };
        client: { renderer: string; url: string; errors: unknown[] };
    };
    expect(about).toMatchObject({
        note: 'wasd qer fib t dwarf stuck',
        player: { id },
        client: { renderer: 'flat', errors: [] },
    });
    expect(about.client.url).toContain('renderer=flat');
    const world = JSON.parse(readFileSync(join(saved, 'world.json'), 'utf8')) as World;
    expect(world.actors.map((actor) => actor.id)).toContain(id);

    // Playing goes on as before.
    await page.keyboard.down('KeyD');
    await expect.poll(() => own()?.position.x ?? 0).toBeGreaterThan((before.x ?? 0) + 1);
    await page.keyboard.up('KeyD');
});

test('Escape cancels without opening the menu or sending anything', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    await page.keyboard.type('never mind');
    await page.keyboard.press('Escape');
    await expect(page.locator('#report')).toBeHidden();
    // The menu would show on the next frame.
    await page.waitForTimeout(300);
    await expect(page.locator('#menu')).toBeHidden();
    expect(() => readdirSync(test.info().outputPath('reports'))).toThrow();
});
