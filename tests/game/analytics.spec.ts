import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Attention } from '../../src/net/attention.ts';
import { expect, layOut, runCommand, test } from './fixtures.ts';

type Line = { type: string; [field: string]: unknown } & Partial<Attention>;

test('analytics know what a player read about, saw and did', async ({ page, game }, testInfo) => {
    const readLines = () => {
        const folder = testInfo.outputPath('analytics');
        return readdirSync(folder).flatMap((name) =>
            readFileSync(join(folder, name), 'utf8')
                .trim()
                .split('\n')
                .map((line) => JSON.parse(line) as Line),
        );
    };
    /** How many seconds went to something so far. */
    const sum = (pick: (line: Line) => number | undefined) =>
        readLines().reduce((total, line) => total + (pick(line) ?? 0), 0);

    await page.goto('/?renderer=flat');
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('Nobody plays');
    await runCommand(page, 'analytics');
    const { x, y } = player.position;
    layOut(game, player.id, [{ kind: 'patchworkSkirt' }], { x: x + 2, y });
    const id = game.world.drops[0]?.item.id ?? -1;
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    await expect.poll(() => sum(({ seen }) => seen?.[id])).toBeGreaterThan(0.5);
    expect(sum(({ read }) => read?.[id])).toBe(0);

    await label.hover();
    await expect.poll(() => sum(({ read }) => read?.[id])).toBeGreaterThan(0.5);
    await page.keyboard.press('KeyI');
    await expect.poll(() => sum(({ activities }) => activities?.inventory)).toBeGreaterThan(0.5);
    await page.keyboard.press('KeyI');
    await label.click();
    await expect
        .poll(() => readLines())
        .toContainEqual(
            expect.objectContaining({
                type: 'dropGone',
                item: id,
                became: 'picked',
                by: player.id,
            }),
        );
});
