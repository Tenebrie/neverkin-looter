import type { Page } from '@playwright/test';
import { INTERACT } from '../../src/client/bindings.ts';
import { content } from '../../src/content/gameContent.ts';
import type { Game } from '../../src/server/game.ts';
import { countCollected, listCollected } from '../../src/sim/collection.ts';
import { getItemDef } from '../../src/sim/items.ts';
import { getSpotBesideRiftstone } from '../support/besideRiftstone.ts';
import { expect, runCommand, test } from './fixtures.ts';

test.use({ spawns: false, lag: 100 });

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    return player;
};
const listBag = (game: Game) => (getPlayer(game).inventory?.bag ?? []).map(({ item }) => item.kind);

/** Puts these next to each other in the bag, each at the place after the last. */
function fillBag(game: Game, kinds: readonly string[]) {
    const bag = kinds.map((kind, index) => ({
        ...{ item: { id: game.world.nextId++, kind, level: 1 }, x: index * 2, y: 0 },
        turns: 0 as const,
    }));
    getPlayer(game).inventory = { worn: {}, bag };
}

/** Sends something across from the bag. */
async function handIn(page: Page, kind: string) {
    const box = await page.locator(`#inventory .bag .item[data-item="${kind}"]`).boundingBox();
    if (!box) throw new Error(`No ${kind} in the bag`);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.down('Control');
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.up('Control');
}

test('things are handed in at the tailor, show in the collection, and move the bar at the riftstone', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const outfit = content.collection.outfits.couriersOutfit;
    if (!outfit) throw new Error('No outfit');
    const [last = '', ...others] = outfit.kinds;
    const unique = 'sporeCrown';
    for (const kind of others) await runCommand(page, `collection unlock ${kind}`);
    fillBag(game, [last, 'quiltedVest', unique]);

    const choice = page.locator('#choice');
    const readBar = async () => {
        getPlayer(game).position = getSpotBesideRiftstone();
        await expect(page.getByText('Open a rift')).toBeVisible();
        await page.keyboard.press(INTERACT.code);
        const first = choice.locator('.tier').first();
        await expect(first).toBeVisible();
        const width = (await first.locator('.fill').boundingBox())?.width ?? 0;
        const count = await first.locator('.count').textContent();
        await page.screenshot({ path: testInfo.outputPath(`rifts-${count}.png`) });
        await page.keyboard.press('Escape');
        await expect(choice).toBeHidden();
        return { width, have: Number(count?.split(' ')[0]) };
    };
    const before = await readBar();
    expect(before.have).toBe(others.length);

    const tailor = game.world.plainEntities.find(({ kind }) => kind === 'tailor');
    if (!tailor) throw new Error('No tailor');
    getPlayer(game).position = { x: tailor.position.x, y: tailor.position.y + 2.5 };
    await expect(page.locator('#prompt')).toContainText('Talk');
    await page.keyboard.press(INTERACT.code);
    await choice.getByText('The collection').click();
    const panel = page.locator('#collection');
    const row = panel.locator('[data-outfit="couriersOutfit"]');
    await expect(row.locator('.about .count')).toHaveText(
        `${others.length} of ${outfit.kinds.length}`,
    );
    await expect(row.locator(`[data-item="${last}"]`)).toHaveAttribute('data-state', 'missing');

    // In the bag, what the collection lacks has a mark.
    await expect(page.locator('#inventory .bag .missing-mark')).toHaveCount(3);
    await page.screenshot({ path: testInfo.outputPath('marks.png') });

    // The last piece finishes the outfit, which has a moment.
    await handIn(page, last);
    await expect(row.locator(`[data-item="${last}"]`)).toHaveAttribute('data-state', 'collected');
    await expect(panel.locator('.finished')).toContainText('Courier’s outfit complete');
    await expect.poll(() => listBag(game)).toEqual(['quiltedVest', unique]);
    await expect(page.locator('#inventory .bag .missing-mark')).toHaveCount(2);
    await page.screenshot({ path: testInfo.outputPath('finished.png') });

    // A single piece is on another page, which comes up by itself.
    await handIn(page, 'quiltedVest');
    await expect(panel.locator('[data-page="singles"] [data-item="quiltedVest"]')).toBeVisible();
    await expect.poll(() => listBag(game)).toEqual([unique]);

    // Nothing on the page says which uniques are missing, and handing one in is asked about.
    await panel.getByRole('tab', { name: 'Uniques' }).click();
    const { name } = getItemDef(content, unique);
    await expect(panel.getByText('???')).toHaveCount(
        Object.keys(content.collection.uniques).length,
    );
    expect(await panel.innerHTML()).not.toMatch(new RegExp(`${unique}|${name}`));
    await handIn(page, unique);
    const confirm = page.locator('#confirm');
    await expect(confirm).toContainText(name);
    await page.screenshot({ path: testInfo.outputPath('confirm.png') });
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(panel).toBeVisible();
    expect(listBag(game)).toEqual([unique]);
    await handIn(page, unique);
    await confirm.getByText('Hand it in').click();
    await expect(panel.getByText(name)).toBeVisible();
    await expect.poll(() => listBag(game)).toEqual([]);
    const { have, all } = countCollected(
        { kinds: [...outfit.kinds, 'quiltedVest', unique] },
        listCollected(content),
    );
    await expect(panel.locator('.total')).toHaveText(`${have} of ${all}`);

    // The unique counts for no tier.
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    const after = await readBar();
    expect(after.have).toBe(before.have + 2);
    expect(after.width).toBeGreaterThan(before.width);
});
