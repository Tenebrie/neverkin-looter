import { content } from '../../src/content/gameContent.ts';
import { dropTable } from '../../src/content/dropTable.ts';
import { DROP_SECONDS } from '../../src/client/render/renderer.ts';
import { getRarity } from '../../src/sim/affixes.ts';
import { TICK_RATE } from '../../src/sim/config.ts';
import { getActorDef } from '../../src/sim/content.ts';
import { addToBag } from '../../src/sim/inventory.ts';
import { isOpen } from '../../src/sim/dungeon.ts';
import {
    expect,
    killInRift,
    layOut,
    listCarried,
    sendTo,
    test,
    untilFree,
    untilUsed,
} from './fixtures.ts';

// Every monster drops one rare, whatever its rank.
const always = { sure: 1 };
test.use({
    spawns: false,
    viewport: { width: 1280, height: 720 },
    changes: {
        loot: {
            ...dropTable,
            // All at the rift's own level.
            higherLevels: [],
            ordinary: always,
            ranks: {
                ...{ elite: always, titled: always, boss: always },
                sideChest: { sure: 3, mementos: { 1: 1 }, each: true },
            },
            rarities: [
                {
                    level: 1,
                    weights: { common: 0, magic: 0, rare: 1, legendary: 0 },
                    stepsUpTo: 'rare',
                },
            ],
        },
    },
});

test('a monster killed in the rift drops a rolled item that can be picked up', async ({
    page,
    game,
}, testInfo) => {
    const player = await killInRift(page, game);

    await expect.poll(() => game.world.drops.length).toBe(1);
    const [drop] = game.world.drops;
    if (!drop?.item.name) throw new Error('Nothing rolled');
    expect(getRarity(drop.item)).toBe('rare');
    expect(drop.item.level).toBe(game.world.rift?.level);
    expect(drop.owner).toBe(player.id);
    const label = page.locator('.drop-label', { hasText: drop.item.name });
    await expect(label).toHaveAttribute('data-rarity', 'rare');
    await page.screenshot({ path: testInfo.outputPath('dropped.png') });

    await label.click();
    await expect.poll(() => game.world.drops.length).toBe(0);
    expect(listCarried(player).some(({ id }) => id === drop.id)).toBe(true);
});

test('a chest in a side room opens once, with three items and a memento for the player', async ({
    page,
    game,
}, testInfo) => {
    const player = await killInRift(page, game);
    const chest = game.world.plainEntities.find(({ kind }) => kind === 'sideChest');
    if (!chest) throw new Error('No chest');
    // Only the chest matters here.
    game.world.actors = [player];
    game.world.drops = [];
    const { x, y } = chest.position;
    await sendTo(page, { x, y: y + 1.6 });
    await expect(page.getByText('Open the chest')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('shut.png') });
    await page.keyboard.press('KeyF');
    await expect.poll(() => game.world.drops.length).toBe(4);
    expect(game.world.drops.every(({ owner }) => owner === player.id)).toBe(true);
    await expect(page.locator('.drop-label')).toHaveCount(4);
    await expect(page.getByText('Open the chest')).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath('open.png') });
});

test('a click on a chest walks there and opens it', async ({ page, game }) => {
    const player = await killInRift(page, game);
    const chest = game.world.plainEntities.find(({ kind }) => kind === 'sideChest');
    if (!chest) throw new Error('No chest');
    game.world.actors = [player];
    game.world.drops = [];
    const { x, y } = chest.position;
    // Somewhere free, out of reach of it and of any other chest. Of all rooms, this one may have water beside it.
    const { rift, plainEntities } = game.world;
    const isFree = (spot: { x: number; y: number }) =>
        rift &&
        isOpen(rift.dungeon, spot) &&
        plainEntities.every(
            ({ position }) => Math.hypot(position.x - spot.x, position.y - spot.y) > 3,
        );
    const spot = Array.from({ length: 24 }, (_, turn) => ({
        x: x + Math.cos((turn / 12) * Math.PI) * 4,
        y: y + Math.sin((turn / 12) * Math.PI) * 4,
    })).find(isFree);
    if (!spot) throw new Error('No room to stand');
    await sendTo(page, spot);
    await expect(page.getByText('Open the chest')).toBeHidden();
    // At 32 pixels per metre from the player, who is in the middle. Until the fight is over, a click there is an attack.
    await expect(async () => {
        const middle = await page.evaluate(() => [innerWidth / 2, innerHeight / 2] as const);
        const { position } = player;
        await page.mouse.click(
            middle[0] + (x - position.x) * 32,
            middle[1] + (y - position.y) * 32,
        );
        await expect.poll(() => game.world.drops.length, { timeout: 1500 }).toBe(4);
    }).toPass({ timeout: 20_000 });
});

test('the bag on the ground lights up with its name, and a click on it picks it up', async ({
    page,
    game,
}, testInfo) => {
    const player = await killInRift(page, game);
    await expect.poll(() => game.world.drops.length).toBe(1);
    const before = listCarried(player).length;
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    // Once it has landed, and the camera stands still.
    await page.waitForTimeout(900);
    const bag = await label.locator('.bag').boundingBox();
    const name = await label.boundingBox();
    if (!bag || !name) throw new Error('No bag');
    const at = { x: bag.x + bag.width / 2, y: bag.y + bag.height / 2 };
    expect(at.y).toBeGreaterThan(name.y + name.height);
    await page.mouse.move(at.x, at.y);
    await expect(label).toHaveClass(/pointed-at/);
    await expect(page.locator('#ground-tooltip')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('pointedAt.png') });
    // From the bag to the end of the name, over the corner between them.
    const corner = { x: name.x + name.width - 4, y: name.y + name.height + 6 };
    await page.mouse.move(corner.x, corner.y, { steps: 6 });
    await page.waitForTimeout(100);
    await expect(label).toHaveClass(/pointed-at/);
    // Coming from elsewhere, that corner is nothing.
    await page.mouse.move(corner.x + 200, corner.y + 100);
    await expect(label).not.toHaveClass(/pointed-at/);
    await page.mouse.move(corner.x, corner.y);
    await page.waitForTimeout(100);
    await expect(label).not.toHaveClass(/pointed-at/);
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => game.world.drops.length).toBe(0);
    expect(listCarried(player)).toHaveLength(before + 1);
});

test('an item on the ground leaves the mouse alone while it is held to attack', async ({
    page,
    game,
}) => {
    await killInRift(page, game);
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    await page.waitForTimeout(900);
    const box = await label.boundingBox();
    if (!box) throw new Error('No label');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height + 120);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(200);
    await expect(label).not.toHaveClass(/pointed-at/);
    await page.mouse.up();
    await expect(label).toHaveClass(/pointed-at/);
});

test('in a fight a click on an item attacks, and with Alt it picks the item up', async ({
    page,
    game,
}) => {
    const player = await killInRift(page, game);
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    await page.waitForTimeout(900);
    // Someone who can take a lot, on the other side of the player.
    const other = game.world.actors.find(
        (actor) => getActorDef(content, actor).team === 'monsters',
    );
    if (!other) throw new Error('No other monster');
    other.position = { x: player.position.x - 1.5, y: player.position.y };
    other.health = 1e6;
    game.world.actors = [player, other];
    player.health = 1e6;
    const layer = page.locator('#drop-labels');
    const box = await label.boundingBox();
    if (!box) throw new Error('No label');
    await expect(layer).not.toHaveAttribute('data-fighting');

    await page.mouse.move(640 - 48, 360);
    await page.mouse.down();
    await expect(layer).toHaveAttribute('data-fighting');
    await page.mouse.up();
    await untilFree(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await untilUsed(page, 'strike');
    await page.mouse.up();
    expect(game.world.drops).toHaveLength(1);

    await page.keyboard.down('Alt');
    await expect(layer).not.toHaveAttribute('data-fighting');
    await label.click();
    await page.keyboard.up('Alt');
    await expect.poll(() => game.world.drops.length).toBe(0);
});

test('an attack goes through where the tooltip of an item on the ground was a moment ago', async ({
    page,
    game,
}) => {
    await killInRift(page, game);
    const label = page.locator('.drop-label');
    await label.hover();
    const tooltip = page.locator('#ground-tooltip');
    // Pinned or not, it is in the corner, far from the item.
    await expect(tooltip).toBeVisible();
    const [shown, name] = [await tooltip.boundingBox(), await label.boundingBox()];
    if (!shown || !name) throw new Error('No tooltip or label');
    expect(shown.x + shown.width).toBeCloseTo(1280 - 24, 0);
    expect(shown.x).toBeGreaterThan(name.x + name.width);
    await page.waitForTimeout(1200);
    const under = await page.evaluate(
        ([x, y]) => document.elementFromPoint(x ?? 0, y ?? 0)?.tagName,
        [name.x + name.width / 2, name.y + 142],
    );
    expect(under).toBe('CANVAS');
});

test('the tooltip in the corner leaves the name that it reaches in a small window', async ({
    page,
    game,
}) => {
    await killInRift(page, game);
    await page.setViewportSize({ width: 800, height: 600 });
    const label = page.locator('.drop-label');
    await label.hover();
    const tooltip = page.locator('#ground-tooltip');
    await expect(tooltip).toBeVisible();
    const [shown, name] = [await tooltip.boundingBox(), await label.boundingBox()];
    if (!shown || !name) throw new Error('No tooltip or label');
    expect(shown.x).toBeLessThan(name.x + name.width);
    await page.waitForTimeout(300);
    await expect(label).toBeVisible();
    await expect(tooltip).toBeVisible();
});

test('Z hides the names of items on the ground, and Alt shows them while it is held', async ({
    page,
    game,
}) => {
    await killInRift(page, game);
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    // The pointer is still where the monster died, which is on the bag.
    await page.mouse.move(200, 600);
    await page.keyboard.press('KeyZ');
    await expect(label).toHaveCSS('visibility', 'hidden');
    await page.keyboard.down('Alt');
    await expect(label).toHaveCSS('visibility', 'visible');
    await page.keyboard.up('Alt');
    await expect(label).toHaveCSS('visibility', 'hidden');
    // Pointing at the bag names it, and picks it up.
    await page.waitForTimeout(900);
    const bag = await label.locator('.bag').boundingBox();
    if (!bag) throw new Error('No bag');
    await page.mouse.move(bag.x + bag.width / 2, bag.y + bag.height * 0.8);
    await expect(label).toHaveCSS('visibility', 'visible');
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => game.world.drops.length).toBe(0);
    await page.keyboard.press('KeyZ');
});

test('skills still reach the game with the pointer on an item', async ({ page, game }) => {
    const player = await killInRift(page, game);
    const label = page.locator('.drop-label');
    await label.hover();
    await expect(label).toHaveClass(/pointed-at/);
    const { x, y } = player.position;
    await page.keyboard.press('Space');
    await expect
        .poll(() => Math.hypot(player.position.x - x, player.position.y - y))
        .toBeGreaterThan(1);
    expect(game.world.drops).toHaveLength(1);
});

test('the wheel looks closer with the pointer on an item', async ({ page, game }) => {
    await page.goto('/?renderer=three');
    await expect.poll(() => game.world.actors.some(({ kind }) => kind === 'player')).toBe(true);
    const { x, y } = game.world.actors.find(({ kind }) => kind === 'player')!.position;
    const position = { x: x + 3, y };
    const item = { id: 9001, kind: 'galaHeels', level: 1 };
    game.world.drops = [{ id: 9001, item, position, from: position, droppedAt: 0 }];
    const label = page.locator('.drop-label');
    await label.hover();
    await expect(label).toHaveClass(/pointed-at/);
    const readLeft = async () => (await label.boundingBox())?.x ?? 0;
    const before = await readLeft();
    await page.mouse.wheel(0, -400);
    // Closer, so it is further from the middle of the screen.
    await expect.poll(readLeft).toBeGreaterThan(before + 3);
});

test('a name on the ground shows under an open window, which takes the pointer', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('Nobody plays');
    layOut(game, player.id, [{ kind: 'patchworkSkirt' }], player.position);
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    const box = await label.boundingBox();
    if (!box) throw new Error('No label');
    // As if the window were over it.
    await page.keyboard.press('KeyI');
    await page.locator('#inventory').evaluate((panel) => {
        Object.assign(panel.style, { inset: '0', transform: 'none' });
    });
    await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);
    await page.waitForTimeout(200);
    await expect(label).toHaveCSS('visibility', 'visible');
    await expect(label).not.toHaveClass(/pointed-at/);
    await page.keyboard.press('KeyI');
    await expect(label).toHaveClass(/pointed-at/);
});

test('without room for it, an item hops where it lies, and can be clicked again and again meanwhile', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=three');
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player?.inventory) throw new Error('Nobody plays');
    const { body } = getActorDef(content, player);
    // Nothing fits in the bag, or on them.
    const kind = 'patchworkSkirt';
    let filled = player.inventory;
    for (const { name } of body?.slots ?? [])
        filled = {
            ...filled,
            worn: { ...filled.worn, [name]: { id: game.world.nextId++, kind } },
        };
    for (let more: typeof filled | undefined = filled; more;) {
        filled = more;
        more = addToBag(content, filled, { id: game.world.nextId++, kind });
    }
    player.inventory = filled;
    layOut(game, player.id, [{ kind }], player.position);
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    const [before] = game.world.drops;
    await page.keyboard.press('KeyF');
    await expect(page.getByText('Inventory is full')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('noRoom.png') });
    // Each click has it hop anew, before it has landed. The page clicks itself, as soon as it hears of the last hop.
    const hops = await page.evaluate(async () => {
        const getHop = () => window.game?.world.drops[0]?.droppedAt ?? Infinity;
        const seen = [getHop()];
        for (let click = 0; click < 4; click++) {
            const last = getHop();
            const { left, top, width, height } = document
                .querySelector('.drop-label')!
                .getBoundingClientRect();
            const [clientX, clientY] = [left + width / 2, top + height / 2];
            const under = document.elementFromPoint(clientX, clientY);
            const press = { button: 0, bubbles: true, cancelable: true, clientX, clientY };
            if (under?.closest('.drop-label'))
                under.dispatchEvent(new PointerEvent('pointerdown', press));
            for (let left = 600; left > 0 && getHop() === last; left--)
                await new Promise((resolve) => requestAnimationFrame(resolve));
            seen.push(getHop());
        }
        return seen;
    });
    const waits = hops.slice(1).map((hop, index) => hop - (hops[index] ?? hop));
    expect(Math.min(...waits)).toBeGreaterThan(0);
    // The first one came after the picture was taken.
    expect(Math.max(...waits.slice(1))).toBeLessThan(DROP_SECONDS * TICK_RATE);
    const [after] = game.world.drops;
    expect(after).toMatchObject({ id: before?.id, position: before?.position, owner: player.id });
    expect(after?.droppedAt).toBeGreaterThan(before?.droppedAt ?? Infinity);
    expect(player.inventory).toEqual(filled);
    await expect(page.locator('#inventory')).toBeHidden();
});

test('an item is tossed towards the pointer, away from whoever tosses it', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    await expect(page.locator('body[data-ready="true"]')).toBeAttached();
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player?.inventory) throw new Error('Nobody plays');
    const held = { id: game.world.nextId++, kind: 'patchworkSkirt' };
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory')).toBeVisible();
    player.inventory = { ...player.inventory, held };
    // Up and to the left of the player, who stands in the middle.
    await page.mouse.move(340, 160);
    await page.waitForTimeout(400);
    await page.mouse.click(340, 160);
    await expect.poll(() => game.world.drops.length).toBe(1);
    const [drop] = game.world.drops;
    const { x, y } = drop?.position ?? player.position;
    expect(drop?.item.id).toBe(held.id);
    expect(x).toBeLessThan(player.position.x - 0.5);
    expect(y).toBeLessThan(player.position.y);
});
