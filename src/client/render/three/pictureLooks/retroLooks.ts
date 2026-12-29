import { float, floor, luminance, max, mix, screenUV, select, uniform, vec2 } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import { tint } from '../instances.ts';
import { tunable } from '../../../tuning.ts';
import type { PictureLook } from './lookTools.ts';
import { contrast, findCells, saturate, weave } from './lookTools.ts';

const pixelRows = tunable('look.pixelRows', 270, {
    least: 40,
    most: 720,
    help: 'How many pixels the look called pixel has from top to bottom',
});
const PIXEL_SHADES = 10;

/** Large pixels in few shades. */
export const pixel: PictureLook = {
    draw(picture) {
        const { read } = picture;
        const rows = uniform(pixelRows.value).onRenderUpdate(() => pixelRows.value);
        const { cell, middle: at, grid } = findCells(picture, screenUV, rows);
        const quarter = vec2(0.25).div(grid);
        const [right, up] = [quarter.mul(vec2(1, 1)), quarter.mul(vec2(1, -1))];
        const mean = read(at.add(right))
            .add(read(at.sub(right)))
            .add(read(at.add(up)))
            .add(read(at.sub(up)))
            .div(4);
        const rich = contrast(saturate(mean, 1.4).mul(1.15), 0.5);
        // Its strongest part goes in steps, and the rest along with it, so that shades keep their hue.
        const most = max(rich.r, max(rich.g, rich.b)).max(0.0001);
        const stepped = floor(most.sqrt().mul(PIXEL_SHADES).add(weave(cell).mul(0.3).add(0.35)));
        const shade = stepped.div(PIXEL_SHADES);
        return rich.div(most).mul(shade.mul(shade));
    },
};

const HANDHELD_ROWS = 180;
/** From dark to bright, as the first handheld consoles had them. */
const GREENS = [0x0f2a14, 0x2f5a30, 0x7f9f2a, 0xc6d65a] as const;

/** Four greens, on a screen as small as a hand. */
export const handheld: PictureLook = {
    draw(picture) {
        const { read } = picture;
        const { cell, middle, within, grid } = findCells(picture, screenUV, HANDHELD_ROWS);
        // By how much brighter it is than what is around it, or people would be lost on so few shades.
        const around = [
            [-5, 0],
            [5, 0],
            [0, -5],
            [0, 5],
        ].reduce(
            (sum, [x = 0, y = 0]) => sum.add(luminance(read(middle.add(vec2(x, y).div(grid))))),
            float(0),
        );
        const mean = around.div(4);
        const own = luminance(read(middle));
        const light = mean.mul(1.1).sqrt().mul(0.62).add(own.sub(mean).mul(2.6)).add(0.12);
        const step = floor(light.mul(3).add(weave(cell).mul(0.45).add(0.28)).clamp(0, 3));
        const [first, second, third, last] = GREENS.map((green) => tint(green));
        const shade = select(
            step.lessThan(0.5),
            first!,
            select(step.lessThan(1.5), second!, select(step.lessThan(2.5), third!, last)),
        );
        // The gaps between the dots of such a screen.
        const gap = max(ramp(0.9, 1, within.x), ramp(0.9, 1, within.y));
        return mix(shade, tint(0x8ea043).mul(0.7), gap.mul(0.35));
    },
};
