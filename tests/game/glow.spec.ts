import type { Page } from '@playwright/test';
import { expect, runCommand, test } from './fixtures.ts';

test.use({ spawns: false });

/** Around the conduit, which glows, and where nothing of the page lies over the paused world. */
const BESIDE_MENU = { x: 480, y: 0, width: 460, height: 260 };

/** While paused, the game only draws about once a second. */
const PAUSED_FRAMES_MS = 2500;

async function takePicture(page: Page): Promise<string> {
    await page.waitForTimeout(PAUSED_FRAMES_MS);
    const picture = await page.screenshot({ clip: BESIDE_MENU });
    return `data:image/png;base64,${picture.toString('base64')}`;
}

/** The most that any colour of any pixel differs by, of 255, and how many colours of pixels differ by more than 1. */
const compare = (
    page: Page,
    one: string,
    other: string,
): Promise<{ most: number; clearly: number }> =>
    page.evaluate(
        async (urls) => {
            const [first, second] = await Promise.all(
                urls.map(async (url) => {
                    const image = new Image();
                    image.src = url;
                    await image.decode();
                    const canvas = document.createElement('canvas');
                    Object.assign(canvas, { width: image.width, height: image.height });
                    const context = canvas.getContext('2d');
                    context?.drawImage(image, 0, 0);
                    return context?.getImageData(0, 0, image.width, image.height).data ?? [];
                }),
            );
            let most = first?.length === second?.length ? 0 : Infinity;
            let clearly = 0;
            first?.forEach((value, index) => {
                const difference = Math.abs(value - (second?.[index] ?? 0));
                most = Math.max(most, difference);
                if (difference > 1) clearly++;
            });
            return { most, clearly };
        },
        [one, other],
    );

test('the glow looks the same in one pass as in twelve, also in another size and tuned', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto('/');
    test.skip(
        !(await page.evaluate(async () => !!(await navigator.gpu?.requestAdapter()))),
        'Only WebGPU has it',
    );
    await page.waitForTimeout(1000);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.game?.paused);

    const compareWays = async (allowed = { most: 1, clearly: 0 }) => {
        await runCommand(page, 'tune bloom.inOnePass 1');
        const one = await takePicture(page);
        await runCommand(page, 'tune bloom.inOnePass 0');
        const { most, clearly } = await compare(page, one, await takePicture(page));
        expect(most).toBeLessThanOrEqual(allowed.most);
        expect(clearly).toBeLessThanOrEqual(allowed.clearly);
        return one;
    };
    const usual = await compareWays();
    await page.setViewportSize({ width: 1111, height: 653 });
    // In this size, one pixel is as bright as something has to be to glow, almost to the digit. How a graphics card rounds decides
    // whether it does, and an AMD card rounds differently in each way. Its glow is a patch of about 12 by 10 pixels, of which 45
    // colours differ by 2 or 3. With a threshold 3% higher or lower, or a pixel less in height, none does.
    const other = await compareWays({ most: 3, clearly: 60 });
    expect((await compare(page, usual, other)).most).toBeGreaterThan(1);
    // Bright enough to see that it is there at all, and follows what is tuned.
    for (const line of ['strength 2', 'radius 1', 'threshold 0.2'])
        await runCommand(page, `tune bloom.${line}`);
    const tuned = await compareWays();
    expect((await compare(page, other, tuned)).most).toBeGreaterThan(20);
    expect(errors).toEqual([]);
});

test('a frame has few passes', async ({ page }) => {
    await page.addInitScript(() => {
        const counts = { passes: 0, frames: 0 };
        Object.assign(window, { passCounts: counts });
        const count = (type: 'GPUDevice' | 'GPUCanvasContext', name: string, add: () => void) => {
            const own = (globalThis as unknown as Record<string, { prototype: object }>)[type]
                ?.prototype as Record<string, (...given: unknown[]) => unknown> | undefined;
            const real = own?.[name];
            if (!own || !real) return;
            own[name] = function (this: unknown, ...given) {
                add();
                return real.apply(this, given);
            };
        };
        count('GPUDevice', 'createCommandEncoder', () => counts.passes++);
        count('GPUCanvasContext', 'getCurrentTexture', () => counts.frames++);
    });
    await page.goto('/');
    const read = () =>
        page.evaluate(() => ({
            ...(window as unknown as { passCounts: { passes: number; frames: number } }).passCounts,
        }));
    test.skip((await read()).frames === 0, 'Only WebGPU has them');
    await page.waitForTimeout(1500);
    const before = await read();
    await expect.poll(async () => (await read()).frames).toBeGreaterThan(before.frames + 30);
    const after = await read();
    // Shadows, the scene, the glow and the finished picture. Each one more has Firefox stop more often, see `measureTown.ts`.
    const each = (after.passes - before.passes) / (after.frames - before.frames);
    expect(each).toBeLessThan(5);
    expect(each).toBeGreaterThan(3);
});
