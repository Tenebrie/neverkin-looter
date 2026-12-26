import type { Page, WebSocketRoute } from '@playwright/test';
import { expect, test } from '@playwright/test';

/** Plays the server, which only ever lists characters. */
async function openWith(page: Page, list: object[], { canCreate = true, query = '' } = {}) {
    let socket: WebSocketRoute | undefined;
    let hasOpened = false;
    const said: string[] = [];
    let current = { type: 'characters', list, canCreate };
    await page.addInitScript(() => (window.gameConfig = { server: 'ws://127.0.0.1:9' }));
    // The game asks whether the server is there before it connects.
    await page.route('http://127.0.0.1:9/', (route) => route.fulfill({ status: 204 }));
    await page.routeWebSocket(/127\.0\.0\.1:9\b/, (route) => {
        socket = route;
        route.onMessage((message) => void said.push(String(message)));
        // Another connection takes a moment, as it does over a network.
        const answer = () => route.send(JSON.stringify(current));
        if (hasOpened) setTimeout(answer, 500);
        else answer();
        hasOpened = true;
    });
    await page.goto(`/?renderer=flat${query}`);
    await expect(page.locator('#characters')).toBeVisible();
    return {
        tell(next: object[], more = {}) {
            current = { type: 'characters', list: next, canCreate: true, ...more };
            socket?.send(JSON.stringify(current));
        },
        drop: () => socket?.close(),
        /** What the page asked for. */
        said,
    };
}
const make = (id: string, more = {}) => ({
    ...{ id, name: `N${id}`, class: 'hexdealer', level: 1, worn: [] },
    ...more,
});
const many = Array.from({ length: 12 }, (_, index) => make(`${index}`));

const back = (page: Page) => page.getByRole('button', { name: 'Back' });
const another = (page: Page) => page.getByRole('button', { name: 'New character' });
const nameField = (page: Page) => page.getByLabel('Name');
const entry = (page: Page, id: string) => page.locator(`#characters li[data-character="${id}"]`);

test('characters scrolled out of the list are not painted below it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const server = await openWith(page, many, { canCreate: false });
    /** How green it is below everything in the panel, where only the paint of the panel belongs. */
    const measure = async () => {
        await page.waitForTimeout(1000);
        return page.evaluate(() => {
            const canvas = document.querySelector<HTMLCanvasElement>('#characters .paint');
            const box = document.querySelector('#characters ul')?.getBoundingClientRect();
            const about = document.querySelector('#characters .existing .about');
            if (!canvas || !box || !about) throw new Error('Nothing to look at');
            const [top, height] = [about.getBoundingClientRect().bottom, 40];
            const scale = canvas.width / innerWidth;
            const copy = document.createElement('canvas');
            Object.assign(copy, { width: box.width, height });
            const context = copy.getContext('2d');
            context?.drawImage(
                canvas,
                ...([box.left * scale, top * scale, box.width * scale, height * scale] as const),
                ...([0, 0, box.width, height] as const),
            );
            const { data = [] } = context?.getImageData(0, 0, box.width, height) ?? {};
            let sum = 0;
            for (let at = 0; at < data.length; at += 4)
                sum += (data[at + 1] ?? 0) - (data[at + 2] ?? 0);
            return sum / (data.length / 4);
        });
    };
    const before = await measure();
    // Paint moves a little by itself.
    expect(Math.abs((await measure()) - before)).toBeLessThan(2);
    // All of these are out of sight.
    const others = many.map((one, at) => (at > 7 ? { ...one, class: 'sentinel' } : one));
    server.tell(others, { canCreate: false });
    expect(Math.abs((await measure()) - before)).toBeLessThan(2);
});

test('a lost connection leaves the focus in the name that is being typed', async ({ page }) => {
    const server = await openWith(page, [make('1')]);
    await another(page).click();
    await expect(nameField(page)).toBeFocused();
    await page.keyboard.type('Wr');
    await server.drop();
    await expect(page.locator('#characters')).toBeHidden();
    await expect(nameField(page)).toBeVisible();
    await page.keyboard.type('en');
    await expect(nameField(page)).toHaveValue('Wren');
});

test('after the last character is deleted, the name has the focus', async ({ page }) => {
    const server = await openWith(page, [make('1')]);
    await entry(page, '1').getByRole('button', { name: 'Delete' }).press('Enter');
    await page.locator('#characters .confirm').press('Enter');
    server.tell([]);
    await expect(nameField(page)).toBeVisible();
    await expect(nameField(page)).toBeFocused();
});

test('after one of several is deleted by keyboard, the focus stays in the list', async ({
    page,
}) => {
    const server = await openWith(page, [make('1'), make('2'), make('3')]);
    await entry(page, '2').getByRole('button', { name: 'Delete' }).press('Enter');
    await page.locator('#characters .confirm').press('Enter');
    server.tell([make('1'), make('3')]);
    await expect(page.locator('#characters li')).toHaveCount(2);
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
});

test('the creator says why nobody can be created any more', async ({ page }) => {
    const server = await openWith(page, many.slice(1));
    await another(page).click();
    server.tell(many, { canCreate: false });
    await expect(page.getByRole('button', { name: 'Step into town' })).toBeDisabled();
    await expect(page.locator('#characters .missing')).toHaveText(
        'You have 12 characters already.',
    );
});

test('Back leaves the focus somewhere, also with all characters there can be', async ({ page }) => {
    const server = await openWith(page, many.slice(1));
    await another(page).click();
    server.tell(many, { canCreate: false });
    await back(page).press('Enter');
    await expect(another(page)).toBeVisible();
    // The browser takes the focus from what is hidden a moment later.
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
});

test('Escape that ends the composing of a name stays in the creator', async ({ page }) => {
    await openWith(page, [make('1')]);
    await another(page).click();
    await nameField(page).evaluate((field) =>
        field.dispatchEvent(
            new KeyboardEvent('keydown', {
                ...{ code: 'Escape', key: 'Escape', isComposing: true, bubbles: true },
            }),
        ),
    );
    await expect(nameField(page)).toBeVisible();
});

test('a new list keeps showing whom the player chose', async ({ page }) => {
    const server = await openWith(page, [make('1'), make('2'), make('3')]);
    await entry(page, '3').locator('.play').click();
    // Pointing at someone else chooses nobody.
    await entry(page, '1').hover();
    await expect(entry(page, '1')).not.toHaveAttribute('data-held');
    await expect(entry(page, '3')).toHaveAttribute('data-held', '');
    // Another window begins to play the second.
    server.tell([make('1'), make('2', { isPlayed: true }), make('3')]);
    await expect(entry(page, '2').locator('.play')).toBeDisabled();
    await page.waitForTimeout(300);
    await expect(entry(page, '3')).toHaveAttribute('data-held', '');
});

test('a new list leaves a long list where it was scrolled to', async ({ page }) => {
    const server = await openWith(page, many);
    const list = page.locator('#characters ul');
    await list.evaluate((one) => (one.scrollTop = 200));
    server.tell(many.map((one, at) => (at === 2 ? { ...one, isPlayed: true } : one)));
    await expect(entry(page, '2').locator('.play')).toBeDisabled();
    expect(await list.evaluate((one) => one.scrollTop)).toBe(200);
});

test('every character can be reached by keyboard', async ({ page }) => {
    await openWith(page, many);
    await entry(page, '0').locator('.play').focus();
    for (let count = 0; count < 22; count++) await page.keyboard.press('Tab');
    await expect(entry(page, '11').locator('.play')).toBeFocused();
    await expect(entry(page, '11').locator('.play')).toBeInViewport({ ratio: 0.9 });
});

test('someone of an unknown class or body is listed without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openWith(page, [make('1', { class: 'gone' }), make('2', { body: 'gone' }), make('3')]);
    for (const id of ['1', '2', '3', '1', '2']) {
        await entry(page, id).locator('.play').click();
        await page.waitForTimeout(100);
    }
    expect(errors).toEqual([]);
});

test('long names stay inside of the panel, also in the question', async ({ page }) => {
    await openWith(page, [
        make('1', { name: 'W'.repeat(24), level: 20, isPlayed: true }),
        make('2', { name: '\uFDFD'.repeat(24) }),
        make('3', { name: 'W'.repeat(24) }),
    ]);
    await entry(page, '3').getByRole('button', { name: 'Delete' }).click();
    const wide = await page.evaluate(() => {
        const panel = document.querySelector('#characters .panel.left')?.getBoundingClientRect();
        return [...document.querySelectorAll<HTMLElement>('#characters li *')]
            .filter(
                (one) =>
                    one.scrollWidth > one.clientWidth + 1 ||
                    one.getBoundingClientRect().right > (panel?.right ?? 0),
            )
            .map((one) => `${one.className} ${one.scrollWidth} ${one.clientWidth}`);
    });
    await page.screenshot({ path: test.info().outputPath('long.png') });
    expect(wide).toEqual([]);
});

test('a drag that ends outside of the window ends', async ({ page }) => {
    await openWith(page, []);
    const screen = page.locator('#characters');
    await page.mouse.move(700, 300);
    await page.mouse.down();
    await page.mouse.move(1400, 900);
    const isHeld = () =>
        screen.evaluate((one) => [1, 2, 3].some((id) => one.hasPointerCapture(id)));
    expect(await isHeld()).toBe(true);
    await page.mouse.up();
    await page.mouse.move(600, 300);
    expect(await isHeld()).toBe(false);
});

test('without WebGL 2, everything can still be read and used', async ({ page }) => {
    await page.addInitScript(() => {
        // eslint-disable-next-line @typescript-eslint/unbound-method -- called with `apply`
        const get = HTMLCanvasElement.prototype.getContext as (...args: unknown[]) => unknown;
        HTMLCanvasElement.prototype.getContext = function (
            this: HTMLCanvasElement,
            ...args: unknown[]
        ) {
            return args[0] === 'webgl2' && this.className === 'paint'
                ? null
                : get.apply(this, args);
        } as never;
    });
    await openWith(page, [make('1')]);
    await expect(page.locator('#characters')).toHaveAttribute('data-unpainted', '');
    await expect(page.locator('#characters .paint')).toHaveCount(1);
    await another(page).click();
    await expect(nameField(page)).toBeFocused();
});

test('graphics lost and given back are painted again', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openWith(page, [make('1')]);
    await page.waitForTimeout(300);
    const painted = () =>
        page.evaluate(async () => {
            const canvas = document.querySelector<HTMLCanvasElement>('#characters .paint');
            await new Promise(requestAnimationFrame);
            const gl = canvas?.getContext('webgl2');
            const pixel = new Uint8Array(4);
            gl?.readPixels(20, (canvas?.height ?? 0) / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            return pixel[3];
        });
    expect(await painted()).toBeGreaterThan(100);
    await page.evaluate(async () => {
        const gl = document
            .querySelector<HTMLCanvasElement>('#characters .paint')
            ?.getContext('webgl2');
        const lose = gl?.getExtension('WEBGL_lose_context');
        lose?.loseContext();
        await new Promise((done) => setTimeout(done, 300));
        if (!document.querySelector('#characters[data-unpainted]')) throw new Error('Not said');
        lose?.restoreContext();
        await new Promise((done) => setTimeout(done, 300));
    });
    await expect(page.locator('#characters')).not.toHaveAttribute('data-unpainted');
    expect(await painted()).toBeGreaterThan(100);
    expect(errors).toEqual([]);
});

test('graphics that are lost from the start do not pile up canvases', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
        // eslint-disable-next-line @typescript-eslint/unbound-method -- called with `apply`
        const get = HTMLCanvasElement.prototype.getContext as (...args: unknown[]) => unknown;
        HTMLCanvasElement.prototype.getContext = function (
            this: HTMLCanvasElement,
            ...args: unknown[]
        ) {
            const gl = get.apply(this, args);
            if (args[0] === 'webgl2' && this.className === 'paint')
                (gl as WebGL2RenderingContext | null)
                    ?.getExtension('WEBGL_lose_context')
                    ?.loseContext();
            return gl;
        } as never;
    });
    await openWith(page, [make('1')]);
    await page.waitForTimeout(1000);
    expect(await page.locator('#characters .paint').count()).toBe(1);
    expect(errors).toEqual([]);
});

test('letting go of Enter or pressing it on a gender creates nobody without a name', async ({
    page,
}) => {
    await openWith(page, []);
    await expect(nameField(page)).toBeFocused();
    await page.locator('#characters .gender input').first().press('Enter');
    await expect(page.getByText('A name has 1 to 24')).toBeVisible();
    await page.locator('#characters .class input').first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#characters .class input').nth(1)).toBeChecked();
});

test('a held Enter on New character does not create whoever was typed before', async ({ page }) => {
    const server = await openWith(page, [make('1')]);
    await another(page).click();
    await nameField(page).fill('Wren');
    await back(page).click();
    await expect(another(page)).toBeFocused();
    // Held down, a key repeats.
    for (let count = 0; count < 4; count++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await page.waitForTimeout(300);
    expect(server.said.filter((one) => one.includes('Wren'))).toEqual([]);
});
