import { expect, runCommand, test } from './fixtures.ts';

test.use({ spawns: false });

test('the terminal opens, completes and runs a command, and remembers it', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    const rats = () => game.world.actors.filter(({ kind }) => kind === 'swarmRat');
    await expect.poll(() => own()).toBeDefined();
    const field = page.locator('#terminal input');
    const output = page.locator('#terminal .output');
    const options = page.locator('#terminal .option .value');
    await expect(page.locator('#terminal')).toBeHidden();
    await page.mouse.move(800, 300);
    await page.keyboard.press('Backquote');
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('');

    // Tab takes the first, the arrows go through the list.
    await page.keyboard.type('spaw');
    // It can be no other command, so what comes after it is there already.
    await expect(options.first()).toHaveText('spawn');
    await expect(options.filter({ hasText: 'swarmRat' })).toHaveCount(1);
    await page.keyboard.press('Tab');
    await expect(field).toHaveValue('spawn ');
    await page.keyboard.type('swrat');
    await expect(options.first()).toHaveText('swarmRat');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#terminal .option[data-marked="true"]')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue('spawn swarmRat ');
    expect(rats()).toHaveLength(0);
    await page.keyboard.type('rare');
    await page.keyboard.press('Enter');
    await expect(output).toContainText(/Spawned \d+ rare swarmRat at level 1/);
    expect(rats().length).toBeGreaterThan(1);
    expect(rats().every(({ buffs }) => 'rare' in buffs)).toBe(true);
    await expect(field).toHaveValue('');

    await page.keyboard.type('kill all');
    await page.keyboard.press('Enter');
    await expect(output).toContainText(/Killed \d+ monsters/);
    await page.keyboard.type('spwan');
    await page.keyboard.press('Enter');
    await expect(page.locator('#terminal .line.error')).toContainText('no command "spwan"');

    // The history is there after a reload, and so is the open terminal.
    await page.reload();
    await expect(field).toBeFocused();
    for (const line of ['spwan', 'kill all', 'spawn swarmRat rare']) {
        await page.keyboard.press('ArrowUp');
        await expect(field).toHaveValue(line);
    }
    await page.keyboard.press('ArrowDown');
    await expect(field).toHaveValue('kill all');
    await page.keyboard.press('Escape');
    await expect(page.locator('#terminal')).toBeHidden();
    // Escape closed only that.
    await page.waitForTimeout(300);
    await expect(page.locator('#menu')).toBeHidden();
});

test('typing never reaches the game, which waits until the terminal closes', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    const isWaiting = async () => {
        const { tick } = game.world;
        await page.waitForTimeout(200);
        return game.world.tick === tick;
    };
    await expect.poll(() => own()).toBeDefined();
    // Still held as the terminal opens.
    await page.keyboard.down('KeyD');
    await expect.poll(() => own()?.position.x ?? 0).toBeGreaterThan(0.5);
    await page.keyboard.press('Backquote');
    await expect(page.locator('#terminal input')).toBeFocused();
    await page.keyboard.up('KeyD');
    await expect.poll(isWaiting).toBe(true);
    const before = { ...own()?.position };
    // Each of these moves, uses a skill or opens something.
    await page.keyboard.type('wasd qerf i 1234 ');
    await expect(page.locator('#inventory')).toBeHidden();

    // Commands still work.
    const count = () => game.world.actors.length;
    const { length } = game.world.actors;
    await page.keyboard.press('Control+c');
    await page.keyboard.type('spawn grunt --count 3');
    await page.keyboard.press('Enter');
    await expect.poll(count).toBeGreaterThanOrEqual(length + 3);
    expect(await isWaiting()).toBe(true);
    await page.keyboard.type('kill all');
    await page.keyboard.press('Enter');
    await expect(page.locator('#terminal .output')).toContainText('Killed');

    // It is still open, and the game still waits, after a reload.
    await page.reload();
    await expect(page.locator('#terminal input')).toBeFocused();
    await expect.poll(isWaiting).toBe(true);
    expect(own()?.position).toEqual(before);
    expect(own()?.action).toBeNull();

    // The same key closes it, without typing itself, and playing goes on.
    await page.keyboard.press('Backquote');
    await expect(page.locator('#terminal')).toBeHidden();
    await page.keyboard.down('KeyD');
    await expect.poll(() => own()?.position.x ?? 0).toBeGreaterThan((before.x ?? 0) + 1);
    await page.keyboard.up('KeyD');
});

test('behind the terminal, nothing reacts to the pointer, but commands go by it', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    const id = game.world.nextId++;
    Object.assign(own() ?? {}, {
        inventory: {
            bag: [{ item: { id, kind: 'kindlingPouch' }, x: 0, y: 0, turns: 0 }],
            worn: {},
        },
    });
    await page.keyboard.press('KeyI');
    const item = await page.locator('#inventory .item').boundingBox();
    if (!item) throw new Error('No item');
    const [x, y] = [item.x + item.width / 2, item.y + item.height / 2];
    const shade = page.locator('#terminal-shade');
    await expect(shade).toBeHidden();
    await page.keyboard.press('Backquote');
    await expect(shade).toBeVisible();

    await page.mouse.move(x - 5, y - 5);
    await page.mouse.move(x, y);
    await page.mouse.click(x, y);
    await page.waitForTimeout(200);
    await expect(page.locator('#item-tooltip')).toBeHidden();
    expect(own()?.inventory?.held).toBeUndefined();
    // A click there leaves the line that is being typed alone.
    await expect(page.locator('#terminal input')).toBeFocused();

    // 32 pixels to a unit, and 5 units right of us.
    const size = page.viewportSize() ?? { width: 1280, height: 720 };
    await page.mouse.move(size.width / 2 + 160, size.height / 2);
    const from = own()?.position.x ?? 0;
    await runCommand(page, 'spawn grunt --count 1');
    const grunt = game.world.actors.find(({ kind }) => kind === 'grunt');
    expect(Math.abs((grunt?.position.x ?? 0) - from - 5)).toBeLessThan(1.5);

    // Once it closes, what is under the pointer reacts without a move.
    await page.mouse.move(x, y);
    await page.keyboard.press('Backquote');
    await expect(shade).toBeHidden();
    await expect(page.locator('#item-tooltip')).toBeVisible();
});

test('tests can run commands, and tuned values stay with a reminder', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    expect(await runCommand(page, 'tp 3 -2')).toBe('You are at 3 -2');
    expect(game.world.actors.find(({ kind }) => kind === 'player')?.position.x).toBeCloseTo(3);
    await expect(runCommand(page, 'spawn nobody')).rejects.toThrow('No monster is called');

    // The values belong to the 3D view, which this test doesn't need to draw.
    expect(await runCommand(page, 'tune light.lamps 2')).toContain('(1 in the code)');
    await page.reload();
    await page.keyboard.press('Backquote');
    await expect(page.locator('#terminal .reminder')).toContainText('1 value is tuned');
    expect(await runCommand(page, 'tune --diff')).toBe('tune light.lamps 2 # 1 in the code');
    await runCommand(page, 'tune --reset');
    await expect(page.locator('#terminal .reminder')).toHaveText('');
});
