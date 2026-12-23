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

test('keys typed into the note leave the inventory alone', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    Object.assign(own() ?? {}, {
        inventory: {
            bag: [
                {
                    item: { id: game.world.nextId++, kind: 'firefightersCoat' },
                    x: 0,
                    y: 0,
                    turns: 0,
                },
            ],
            worn: {},
        },
    });
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .item')).toHaveCount(1);
    const bag = await page.locator('#inventory .bag').boundingBox();
    if (!bag) throw new Error('No bag');
    await page.mouse.click(bag.x + 5, bag.y + 5);
    const held = page.locator('#held-item svg');
    await expect(held).toBeVisible();
    const before = await held.getAttribute('viewBox');

    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    // Q and E would turn what is held, here by an odd number of quarter turns, and Escape would
    // close the inventory first.
    await page.keyboard.type('eq e');
    await page.keyboard.press('Escape');
    await expect(page.locator('#report')).toBeHidden();
    await expect(page.locator('#inventory')).toBeVisible();
    // The game stands still while the note is written, and shows what is held once it goes on.
    await page.waitForTimeout(300);
    expect(await held.getAttribute('viewBox')).toBe(before);

    // Back in the game, they turn it again.
    await page.keyboard.press('KeyE');
    await expect.poll(() => held.getAttribute('viewBox')).not.toBe(before);
});

test('Escape while typing closes the note, not an explanation that is open', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('entailorment-class', 'hexdealer'));
    await page.goto('/?renderer=flat');
    await page.keyboard.press('KeyI');
    await page.locator('#character .keyword[data-keyword="Precision"]').click();
    const explanations = page.locator('#keyword-stack .explanation');
    await expect(explanations).toHaveCount(1);
    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    await page.keyboard.type('never mind');
    await page.keyboard.press('Escape');
    await expect(page.locator('#report')).toBeHidden();
    await expect(explanations).toHaveCount(1);
});

test('a note being written survives a reload of the page, until it is sent or cancelled', async ({
    page,
}) => {
    await page.goto('/?renderer=flat');
    await page.keyboard.press('F8');
    const field = page.locator('#report input');
    await expect(field).toBeFocused();
    await page.keyboard.type('half a thou');
    // As when the dev server reloads the page while code changes.
    await page.reload();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('half a thou');
    await page.keyboard.type('ght');
    await page.keyboard.press('Escape');
    await expect(page.locator('#report')).toBeHidden();
    await page.reload();
    await page.waitForTimeout(500);
    await expect(page.locator('#report')).toBeHidden();
    await page.keyboard.press('F8');
    await expect(field).toHaveValue('');
});

test('the picture shows the interface, and the report says what it showed', async ({ page }) => {
    await page.goto('/?renderer=flat&hitboxes');
    await page.keyboard.press('KeyI');
    const panel = page.locator('#inventory');
    await expect(panel).toBeVisible();
    const area = await panel.boundingBox();
    if (!area) throw new Error('No inventory');

    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    await page.keyboard.type('bag');
    await page.keyboard.press('Enter');
    await expect(page.locator('#message')).toContainText('Report saved: ');

    const folder = test.info().outputPath('reports');
    const [name] = readdirSync(folder);
    const saved = join(folder, name ?? '');
    const about = JSON.parse(readFileSync(join(saved, 'report.json'), 'utf8')) as {
        ui: Record<string, unknown>;
    };
    expect(about.ui).toMatchObject({ open: ['inventory'], hitboxes: true, tooltips: [] });
    // The average colour in the middle of the panel, in the picture and on the game's own canvas.
    const picture = `data:image/jpeg;base64,${readFileSync(join(saved, 'screenshot.jpg')).toString('base64')}`;
    const [shown, plain] = await page.evaluate(
        async ({ picture, area }) => {
            const average = (source: CanvasImageSource, width: number) => {
                const scale = width / window.innerWidth;
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 1;
                const context = canvas.getContext('2d', { willReadFrequently: true });
                if (!context) throw new Error('2D canvas is not available');
                const [x, y] = [area.x + area.width / 4, area.y + area.height / 4];
                const [w, h] = [area.width / 2, area.height / 2];
                context.drawImage(source, x * scale, y * scale, w * scale, h * scale, 0, 0, 1, 1);
                return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
            };
            const image = new Image();
            image.src = picture;
            await image.decode();
            const scene = document.querySelector<HTMLCanvasElement>('canvas[data-scene]');
            if (!scene) throw new Error('No scene');
            return [average(image, image.naturalWidth), average(scene, scene.width)];
        },
        { picture, area },
    );
    const difference = shown.reduce(
        (sum, value, index) => sum + Math.abs(value - (plain[index] ?? 0)),
        0,
    );
    expect(difference).toBeGreaterThan(30);
});

/** The picture of the newest report, and what is known about it, after it was saved. */
function readReport() {
    const folder = test.info().outputPath('reports');
    // They are named by time, and the next in the same second gets a number at the end.
    const name = readdirSync(folder).sort().at(-1);
    const saved = join(folder, name ?? '');
    const about = JSON.parse(readFileSync(join(saved, 'report.json'), 'utf8')) as {
        ui: Record<string, unknown>;
    };
    return { about, picture: readFileSync(join(saved, 'screenshot.jpg')) };
}

test.describe('as on the screen where the interface was once left out', () => {
    test.use({ viewport: { width: 1728, height: 909 }, deviceScaleFactor: 2 });

    test('the picture shows the interface over the game, even with the dev server out of reach', async ({
        page,
        game,
    }) => {
        await page.addInitScript(() => localStorage.setItem('entailorment-class', 'sentinel'));
        // The 3D view, with WebGPU where the browser has it.
        await page.goto('/');
        expect(await page.evaluate(() => 'gpu' in navigator)).toBe(true);
        const briar = () => game.world.actors.find(({ kind }) => kind === 'sentinel');
        await expect.poll(() => briar()?.inventory).toBeDefined();
        const worn = Object.fromEntries(
            Object.entries({
                back: 'galaCaparison',
                hands: 'galaGloves',
                hindHooves: 'galaHoofRibbons',
                torso: 'galaGown',
                frontHooves: 'gardenersHoofSocks',
            }).map(([slot, kind]) => [slot, { id: game.world.nextId++, kind }]),
        );
        Object.assign(briar() ?? {}, { inventory: { bag: [], worn } });
        await page.keyboard.press('KeyI');
        await expect(page.locator('#inventory .worn')).toHaveCount(5);
        // As when the dev server's live updates stall: whatever the page asks for from now on never
        // comes. The game's own connection goes on.
        await page.route('**/*', (route) => route.abort());

        await page.keyboard.press('F8');
        await expect(page.locator('#report input')).toBeFocused();
        await page.keyboard.press('Enter');
        const message = page.locator('#message');
        await expect(message).toContainText('Report saved: ');
        await expect(message).not.toContainText('without');
        const { about, picture } = readReport();
        expect(about.ui).toMatchObject({ open: ['inventory'], capture: 'composite' });
        expect(about.ui).not.toHaveProperty('captureError');
        // JPEG, at the screen's own density.
        expect([...picture.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
        const { width } = await page.evaluate(
            async (data) => {
                const image = new Image();
                image.src = data;
                await image.decode();
                return { width: image.naturalWidth };
            },
            `data:image/jpeg;base64,${picture.toString('base64')}`,
        );
        expect(width).toBe(1728 * 2);
    });
});

test('when the interface cannot be drawn, the box says so and the report says why', async ({
    page,
}) => {
    await page.goto('/?renderer=flat');
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory')).toBeVisible();
    // The copy of the page goes through SVG as text.
    await page.evaluate(() => {
        const { prototype } = XMLSerializer;
        const original = Object.getOwnPropertyDescriptor(prototype, 'serializeToString');
        prototype.serializeToString = () => {
            throw new Error('No SVG today');
        };
        const repair = () => Object.defineProperty(prototype, 'serializeToString', original ?? {});
        window.addEventListener('repair', repair, { once: true });
    });

    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    const mentioned = page.locator('#report .mentioned');
    await expect(mentioned).toBeVisible();
    await expect(mentioned).toContainText('without the interface');
    await page.keyboard.press('Enter');
    await expect(page.locator('#message')).toContainText('without the interface');
    expect(readReport().about.ui).toMatchObject({
        open: ['inventory'],
        capture: 'plain',
        captureError: 'Error: No SVG today',
    });

    // The next report, which can be drawn again, has no such note, neither at first nor later.
    await page.evaluate(() => window.dispatchEvent(new Event('repair')));
    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    await expect(mentioned).toBeHidden();
    await page.keyboard.press('Enter');
    // The whole message, as that of the first report is still there for a moment.
    await expect(page.locator('#message')).toHaveText(/^Report saved: \S+$/);
    expect(readReport().about.ui).toMatchObject({ capture: 'composite' });
});
