import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { expect, runCommand, test } from './fixtures.ts';
import { SKILLED_LEVEL } from '../support/skilledLevel.ts';

// A screen on which most positions of a page lie between its pixels, such as one at 171%.
test.use({
    spawns: false,
    changes: { levels: { ...content.levels, start: SKILLED_LEVEL } },
    deviceScaleFactor: 12 / 7,
    viewport: { width: 1310, height: 720 },
});

/** How bright each row of the screen is around a separator, counted from the first row of the header above it. */
const lookAtSeparator = async (page: Page, { x, y }: { x: number; y: number }) => {
    const clip = { x: Math.floor(x), y: Math.floor(y) - 14, width: 260, height: 54 };
    const picture = (await page.screenshot({ scale: 'device', clip })).toString('base64');
    return page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        const { width, height } = Object.assign(canvas, {
            width: image.width,
            height: image.height,
        });
        const context = canvas.getContext('2d');
        context?.drawImage(image, 0, 0);
        const measureRows = (left: number, right: number) =>
            Array.from({ length: height }, (_, row) => {
                const { data = [] } = context?.getImageData(left, row, right - left, 1) ?? {};
                let sum = 0;
                for (let at = 0; at < data.length; at += 4) sum += data[at + 1] ?? 0;
                return (sum * 4) / data.length;
            });
        const text = measureRows(0, 90);
        const usual = [...text].sort((a, b) => a - b)[20] ?? 0;
        const top = text.findIndex((bright) => bright > usual + 12);
        return measureRows(200, width).slice(top + 28, top + 38);
    }, picture);
};

test('separators keep their look and their distance to the header while a list scrolls', async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class warden');
    await page.keyboard.press('KeyK');
    const list = page.locator('#skill-menu .list');
    await list.hover();
    const getAt = () => list.evaluate((one) => one.scrollTop);
    let at = await getAt();
    let first: number[] | undefined;
    let from: { x: number; y: number } | undefined;
    const header = page.locator('#skill-menu .section', { hasText: 'Secondary' });
    for (const step of [50, 2, 2, 2, 2, 2, 2]) {
        await page.mouse.wheel(0, step);
        await expect.poll(getAt).toBeGreaterThan(at);
        // Until it is there, and painted.
        await page.waitForTimeout(400);
        at = await getAt();
        // The same part of the screen each time, or the picture itself would begin between two pixels.
        from ??= (await header.boundingBox()) ?? undefined;
        if (!from) throw new Error('No header');
        const rows = await lookAtSeparator(page, from);
        first ??= rows;
        expect(Math.max(...rows) - Math.min(...rows)).toBeGreaterThan(20);
        for (const [row, bright] of rows.entries())
            expect(Math.abs(bright - (first[row] ?? 0)), `row ${row} at ${at}`).toBeLessThan(7);
    }
});
