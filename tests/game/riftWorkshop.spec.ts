import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { DRAWING_SPACE } from '../../src/net/roomChanges.ts';
import { content } from '../../src/content/gameContent.ts';
import { isPlayer } from '../../src/sim/content.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

/** What the pointer does on the plan, while the middle of the drawing area is in the middle of the canvas. */
function createPointer(page: Page) {
    const { mouse } = page;
    const plan = page.locator('#plan');
    const getSpot = async () => {
        const { x, y, width, height } = (await plan.boundingBox()) ?? raise('No plan');
        const cell = Math.floor(Math.min(width - 24, height - 28) / DRAWING_SPACE);
        const side = cell * DRAWING_SPACE;
        return {
            cell,
            left: x + Math.floor((width - side) / 2),
            top: y + Math.floor((height - side) / 2),
        };
    };
    const drag = async (to: readonly [number, number], button: 'left' | 'right' = 'left') => {
        await mouse.down({ button });
        await mouse.move(...to, { steps: 5 });
        await mouse.up({ button });
    };
    return {
        getSpot,
        /** The middle of a cell. */
        at: async (column: number, row: number) => {
            const { cell, left, top } = await getSpot();
            return [left + (column + 0.5) * cell, top + (row + 0.5) * cell] as const;
        },
        drag,
        bring: async (tile: Locator, to: readonly [number, number]) => {
            await tile.hover();
            await drag(to);
        },
    };
}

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

    const { at, drag, bring } = createPointer(page);
    const { mouse } = page;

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
    await expect(page.getByRole('button', { name: 'Place 2' })).toHaveAttribute(
        'aria-pressed',
        'true',
    );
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
    await page.getByRole('button', { name: 'Send 1' }).click();
    await expect(page.locator('dialog .answer')).toContainText('Sent: logs/rooms/');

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

test('the view moves, and the character goes where the page says, with keys that work wherever the focus is', async ({
    page,
    roomGames,
}) => {
    await page.goto('/rifts?renderer=flat');
    await expect(page.frameLocator('iframe').locator('body')).toHaveAttribute('data-ready', 'true');
    const { at, drag, getSpot } = createPointer(page);
    const { keyboard, mouse } = page;
    await page.getByRole('button', { name: 'Empty' }).click();
    await mouse.move(...(await at(5, 5)));
    await drag(await at(16, 14));

    const [id = ''] = roomGames.listIds();
    const getWorld = () => roomGames.get(id)?.world ?? raise('No game');
    const getDungeon = () => getWorld().rift?.dungeon ?? raise('No room');
    const countFloor = () => getDungeon().rows.join('').match(/\./g)?.length;
    /** The game has walls of four more cells around the drawing area. */
    const isFloor = (column: number, row: number) =>
        getDungeon().rows[row + 4]?.[column + 4] === '.';
    const getPlayer = () =>
        getWorld().actors.find((actor) => isPlayer(content, actor)) ?? raise('No player');
    /** In cells of the drawing area. */
    const getPlace = () => {
        const { origin, cell } = getDungeon();
        const { x, y } = getPlayer().position;
        return [(x - origin.x) / cell - 4, (y - origin.y) / cell - 4].map(
            (value) => Math.round(value * 10) / 10,
        );
    };
    const isInGame = () => page.evaluate(() => document.activeElement?.tagName === 'IFRAME');
    await expect.poll(countFloor).toBe(120);
    await expect.poll(() => getWorld().actors.length).toBeGreaterThan(0);

    // Moved by three cells and two, the pointer draws in the cell that is under it now.
    const { cell } = await getSpot();
    const [x, y] = await at(10, 10);
    await mouse.move(x, y);
    await mouse.down({ button: 'middle' });
    await mouse.move(x + 3 * cell, y + 2 * cell, { steps: 4 });
    await mouse.up({ button: 'middle' });
    await page.locator('[data-shape=brush]').click();
    await mouse.move(...(await at(20, 8)));
    await mouse.down();
    await mouse.up();
    await expect.poll(countFloor).toBe(121);
    expect(isFloor(17, 6)).toBe(true);
    // Scrolling moves it back.
    await mouse.wheel(3 * cell, 2 * cell);
    await mouse.move(...(await at(17, 6)));
    await expect
        .poll(async () => {
            await mouse.down({ button: 'right' });
            await mouse.up({ button: 'right' });
            return countFloor();
        })
        .toBe(120);

    // A tap of the wheel button, and T, but not where there is no floor. The focus stays.
    await mouse.move(...(await at(12, 10)));
    await mouse.down({ button: 'middle' });
    await mouse.up({ button: 'middle' });
    await expect.poll(getPlace).toEqual([12.5, 10.5]);
    await mouse.move(...(await at(22, 20)));
    await keyboard.press('t');
    await mouse.move(...(await at(8, 8)));
    await keyboard.press('t');
    await expect.poll(getPlace).toEqual([8.5, 8.5]);
    expect(await isInGame()).toBe(false);

    // The first press of a key that walks does, in the middle of a stroke too, which goes on.
    await mouse.move(...(await at(17, 9)));
    await mouse.down();
    await keyboard.down('d');
    await expect.poll(() => getPlace()[0]).toBeGreaterThan(9);
    expect(await isInGame()).toBe(true);
    await keyboard.down('s');
    await expect.poll(() => getPlace()[1]).toBeGreaterThan(9);
    await mouse.move(...(await at(17, 11)), { steps: 4 });
    await mouse.up();
    await expect.poll(countFloor).toBe(123);
    await keyboard.up('d');
    await keyboard.up('s');
    const isStill = () => Math.hypot(getPlayer().velocity.x, getPlayer().velocity.y) < 0.001;
    await expect.poll(isStill).toBe(true);

    // The page's own keys work from there.
    await keyboard.press('Control+z');
    await expect.poll(countFloor).toBe(120);
    await mouse.move(...(await at(7, 7)));
    await keyboard.press('t');
    await expect.poll(getPlace).toEqual([7.5, 7.5]);
    expect(await isInGame()).toBe(true);
    // A key that is still down when the page has the focus again walks no further.
    await keyboard.down('d');
    await expect.poll(() => getPlace()[0]).toBeGreaterThan(8);
    await page.getByLabel('Name').click();
    await expect.poll(isStill).toBe(true);
    await keyboard.up('d');

    const place = getPlace();
    await keyboard.press('ControlOrMeta+a');
    await keyboard.type('wasd');
    await expect(page.getByLabel('Name')).toHaveValue('wasd');
    expect(await isInGame()).toBe(false);
    expect(getPlace()).toEqual(place);
});

test('a tile that is clicked places one with every click, and the drawing shows where the character is', async ({
    page,
    roomGames,
}) => {
    await page.goto('/rifts?renderer=flat');
    await expect.poll(() => roomGames.listIds()).toHaveLength(1);
    const { at, drag, bring } = createPointer(page);
    const { keyboard, mouse } = page;
    await page.getByRole('button', { name: 'Empty' }).click();
    const marker = page.locator('.character');
    await expect(marker).toBeHidden();
    await mouse.move(...(await at(5, 5)));
    await drag(await at(16, 14));
    await expect(marker).toBeVisible();

    const countThings = async (sign: string) => {
        const drawn = await page.evaluate(() => localStorage.getItem('entailorment-rooms') ?? '');
        const [first] = JSON.parse(drawn) as { change: { to: { plan: string[] } } }[];
        return [...(first?.change.to.plan.join('') ?? '')].filter((one) => one === sign).length;
    };
    const click = async (column: number, row: number) => {
        await mouse.move(...(await at(column, row)));
        await mouse.down();
        await mouse.up();
    };
    const clutter = page.locator('[data-thing=clutter]');
    await clutter.click();
    await expect(clutter).toHaveAttribute('aria-pressed', 'true');
    for (const column of [7, 8, 10]) await click(column, 8);
    await expect.poll(() => countThings('c')).toBe(3);
    // One that is there moves, and one that is dragged from the tiles is only one.
    await mouse.move(...(await at(8, 8)));
    await drag(await at(8, 11));
    await bring(page.locator('[data-thing=pillar]'), await at(12, 12));
    await expect.poll(() => countThings('o')).toBe(1);
    expect(await countThings('c')).toBe(3);
    await click(13, 9);
    await expect.poll(() => countThings('c')).toBe(4);
    await keyboard.press('Escape');
    await expect(clutter).toHaveAttribute('aria-pressed', 'false');
    await click(14, 9);
    await clutter.click();
    await clutter.click();
    await expect(clutter).toHaveAttribute('aria-pressed', 'false');
    await click(14, 10);
    expect(await countThings('c')).toBe(4);

    // Its middle is where the character was put, and it goes along with the view.
    const isAt = async (x: number, y: number) => {
        const box = (await marker.boundingBox()) ?? raise('No marker');
        return Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y) < 2;
    };
    const [x, y] = await at(10, 10);
    await mouse.move(x, y);
    await keyboard.press('t');
    await expect.poll(() => isAt(x, y)).toBe(true);
    await mouse.wheel(40, 30);
    await expect.poll(() => isAt(x - 40, y - 30)).toBe(true);
});

test('doors go where those of other rooms can meet them, and are for the path that was chosen', async ({
    page,
}) => {
    await page.goto('/rifts?renderer=flat');
    await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
    const { at, drag } = createPointer(page);
    const { keyboard, mouse } = page;
    await page.getByRole('button', { name: 'Empty' }).click();
    await mouse.move(...(await at(5, 5)));
    await drag(await at(16, 14));
    const listRows = async () => {
        const drawn = await page.evaluate(() => localStorage.getItem('entailorment-rooms') ?? '');
        const [first] = JSON.parse(drawn) as { change: { to: { plan: string[] } } }[];
        return first?.change.to.plan ?? [];
    };
    const click = async (column: number, row: number) => {
        await mouse.move(...(await at(column, row)));
        await mouse.down();
        await mouse.up();
    };
    const marks = page.getByRole('group', { name: 'Which path doors are for' });
    const getMark = (name: string) => marks.getByRole('button', { name });
    await marks.getByRole('button', { name: 'Side' }).click();
    await page.locator('[data-thing=door]').click();
    await click(7, 3);
    await expect.poll(async () => (await listRows())[0]).toBe('####--########');
    await getMark('Main').click();
    await click(13, 3);
    await expect.poll(async () => (await listRows())[0]).toBe('####--##==####');
    const said = page.locator('.problems');
    await expect(said).toContainText('one door to come in and another to go on');

    // The one that is picked says what it is for, and can be changed.
    await keyboard.press('Escape');
    await click(8, 4);
    await expect(getMark('Side')).toHaveAttribute('aria-pressed', 'true');
    await getMark('Any').click();
    await expect.poll(async () => (await listRows())[0]).toBe('####++##==####');
    await expect(said).not.toContainText('one door to come in');
    await keyboard.press('Control+z');
    await expect.poll(async () => (await listRows())[0]).toBe('####--##==####');
});

function raise(problem: string): never {
    throw new Error(problem);
}
