import type { Page } from '@playwright/test';
import type { Game } from '../../src/server/game.ts';
import { INTERACT } from '../../src/client/bindings.ts';
import { STORAGES } from '../../src/sim/inventory.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false, lag: 100 });

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    return player;
};
const listKinds = (placed: readonly { item: { kind: string } }[] | undefined) =>
    (placed ?? []).map(({ item }) => item.kind).sort();
const getLocker = (game: Game) => game.world.accounts?.[getPlayer(game).account ?? -1]?.locker;

/** Where the middle of a cell is on screen. */
async function findCell(page: Page, storage: 'bag' | 'locker', x: number, y: number) {
    const box = await page.locator(`#inventory .${storage}`).boundingBox();
    if (!box) throw new Error(`No ${storage}`);
    const cell = box.width / STORAGES[storage].width;
    return [box.x + (x + 0.5) * cell, box.y + (y + 0.5) * cell] as const;
}

test('the clerk opens the locker beside the bag, and things go both ways', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/');
    await expect.poll(() => game.world.actors.some(({ kind }) => kind === 'player')).toBe(true);
    const player = getPlayer(game);
    const kinds = ['patchworkSkirt', 'harbourCutlass', 'softBoots'];
    const bag = kinds.map((kind, index) => ({
        ...{ item: { id: game.world.nextId++, kind }, x: index * 4, y: 0 },
        turns: 0 as const,
    }));
    player.inventory = { worn: player.inventory?.worn ?? {}, bag };
    const clerk = game.world.plainEntities.find(({ kind }) => kind === 'clerk');
    if (!clerk) throw new Error('No clerk');
    player.position = { x: clerk.position.x, y: clerk.position.y + 2.5 };
    await expect(page.locator('#prompt')).toContainText('Talk');
    await page.keyboard.press(INTERACT.code);
    await page.locator('#choice').getByText('Open my locker').click();
    const locker = page.locator('#inventory .locker');
    await expect(locker).toBeVisible();
    await expect(page.locator('#choice')).toBeHidden();
    // There is no room for both in every window.
    await expect(page.locator('#character')).toBeHidden();

    // A click with Ctrl sends something across, and it is there at once.
    await page.keyboard.down('Control');
    await page.mouse.click(...(await findCell(page, 'bag', 0, 0)));
    await page.keyboard.up('Control');
    await expect(locker.locator('.item')).toHaveCount(1);
    await expect.poll(() => listKinds(getLocker(game))).toEqual(['patchworkSkirt']);

    // By hand, to a place of one's choice.
    await page.mouse.click(...(await findCell(page, 'bag', 4, 0)));
    await expect(page.locator('#held-item')).toBeVisible();
    await page.mouse.move(...(await findCell(page, 'locker', 6, 9)));
    await expect(locker.locator('.preview[data-state=free]').first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('holding.png') });
    await page.mouse.click(...(await findCell(page, 'locker', 6, 9)));
    await expect
        .poll(() => listKinds(getLocker(game)))
        .toEqual(['harbourCutlass', 'patchworkSkirt']);
    expect(getLocker(game)?.find(({ item }) => item.kind === 'harbourCutlass')?.y).toBeGreaterThan(
        6,
    );
    await expect(page.locator('#held-item')).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath('locker.png') });

    // A click between the two drops nothing.
    await page.mouse.click(...(await findCell(page, 'bag', 8, 0)));
    await expect(page.locator('#held-item')).toBeVisible();
    const box = await page.locator('#inventory').boundingBox();
    if (!box) throw new Error('No panel');
    await page.mouse.click(box.x - 5, box.y + box.height - 60);
    await page.waitForTimeout(300);
    await expect(page.locator('#held-item')).toBeVisible();
    expect(game.world.drops).toEqual([]);
    await page.mouse.click(...(await findCell(page, 'bag', 8, 1)));
    // While something is held, a right click turns it.
    await expect(page.locator('#held-item')).toBeHidden();

    // Back again, with a right click.
    await page.mouse.click(...(await findCell(page, 'locker', 0, 0)), { button: 'right' });
    await expect
        .poll(() => listKinds(player.inventory?.bag))
        .toEqual(['patchworkSkirt', 'softBoots']);
    await expect.poll(() => listKinds(getLocker(game))).toEqual(['harbourCutlass']);

    // Out of reach it closes, and the bag stays open.
    player.position = { x: clerk.position.x, y: clerk.position.y + 14 };
    await expect(locker).toBeHidden();
    await expect(page.locator('#inventory .bag')).toBeVisible();
    // Opened by its key, the bag comes alone.
    player.position = { x: clerk.position.x, y: clerk.position.y + 2.5 };
    await expect(locker).toBeHidden();
});

test('what is in hand is put away each time the panel closes', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    await expect.poll(() => game.world.actors.some(({ kind }) => kind === 'player')).toBe(true);
    const player = getPlayer(game);
    const item = { id: game.world.nextId++, kind: 'harbourCutlass' };
    player.inventory = { worn: {}, bag: [{ item, x: 0, y: 0, turns: 0 }] };
    for (let time = 1; time <= 3; time++) {
        await page.keyboard.press('KeyI');
        await expect(page.locator('#inventory .bag .item')).toHaveCount(1);
        await page.mouse.click(...(await findCell(page, 'bag', 0, 0)));
        await expect.poll(() => player.inventory?.held?.kind).toBe('harbourCutlass');
        await page.keyboard.press('Escape');
        await expect.poll(() => player.inventory?.held).toBeUndefined();
    }
});
