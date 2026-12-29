import { abs, floor, fract, luminance, max, mix, screenUV, sin, vec3 } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import { tint } from '../instances.ts';
import type { Color, Finished, PictureLook, Value } from './lookTools.ts';
import { contrast, findBright, findDots, findEdge, saturate } from './lookTools.ts';

/** A printed comic: ink lines, few shades, and dots in the dark. */
export const ink: PictureLook = {
    draw(picture) {
        const { read, aspect } = picture;
        const color = contrast(saturate(read(screenUV), 1.3).mul(1.25), 0.3);
        const most = max(color.r, max(color.g, color.b)).max(0.0001);
        const level = most.mul(4);
        const base = floor(level);
        const soft = ramp(0.42, 0.58, fract(level));
        const flat = color.div(most).mul(base.add(soft).add(0.35).div(4.35));
        const dots = findDots(screenUV, aspect, 7, 0.6);
        const dark = ramp(0.42, 0.05, most);
        const dotted = flat.mul(mix(1, 0.45, ramp(dark.add(0.08), dark.sub(0.08), dots).mul(dark)));
        const line = ramp(0.42, 0.95, findEdge(picture, screenUV, 1.3));
        return mix(dotted, tint(0x05060c), line.mul(0.92));
    },
};

/** Two inks on dark paper, the second where the picture is warm. */
function printTwoInks({ read, aspect }: Finished, cold: Color, warm: Color, paper: Color): Color {
    const color = read(screenUV).mul(1.35).clamp(0, 1);
    const light = contrast(vec3(luminance(color)), 0.6).r.sqrt();
    const warmth = color.r.sub(color.b).add(color.g.sub(color.b).mul(0.3));
    const inks = mix(cold, warm, ramp(-0.04, 0.16, warmth));
    const dots = findDots(screenUV, aspect, 5, 0.35);
    const inked = ramp(-0.12, 0.12, light.sub(dots.mul(0.75)));
    const printed = mix(paper, inks, inked.mul(light.mul(0.7).add(0.3)));
    return mix(printed, tint(0xfff0d8), ramp(0.72, 0.98, light));
}

/** A poster in teal and coral. */
export const print: PictureLook = {
    draw: (picture) => printTwoInks(picture, tint(0x1fa0a8), tint(0xff6a3c), tint(0x10131f)),
};

/** The same poster in ash and blood, for whoever has lost their temper. */
export const rampage: PictureLook = {
    draw(picture) {
        const printed = printTwoInks(picture, tint(0x8b8580), tint(0xf01d24), tint(0x0b0a0c));
        const line = ramp(0.5, 1, findEdge(picture, screenUV, 1.6));
        return mix(printed, tint(0x050405), line.mul(0.85));
    },
};

/** Lines of a metre that are this wide at most, as a share of it. */
const CARVED = 6;

/** Black wood and cream paper. Lines that lie on the ground get wider with the light. */
export const woodcut: PictureLook = {
    draw(picture) {
        const color = picture.read(screenUV);
        const light = contrast(vec3(luminance(color).mul(0.95).clamp(0, 1)), 0.5).r.sqrt();
        const { x, y } = picture.toGround(screenUV);
        // The hand that carved them wasn't quite steady.
        const wave = sin(x.mul(1.7))
            .mul(0.05)
            .add(sin(x.mul(0.6).add(y)).mul(0.07));
        const line = abs(fract(y.add(x.mul(0.35)).add(wave).mul(CARVED)).sub(0.5)).mul(2);
        const carved = ramp(-0.16, 0.16, light.mul(1.2).sub(line).sub(0.06));
        const edge = ramp(0.22, 0.6, findEdge(picture, screenUV, 1.9));
        const black = tint(0x14100e);
        const paper = tint(0xeadfc4);
        const cut = mix(black, paper, max(carved.mul(edge.oneMinus()), ramp(0.86, 0.97, light)));
        // One block of colour more, for all that burns, glows or warns.
        const own = findBright(color);
        return mix(cut, saturate(color, 1.2).mul(carved.mul(0.55).add(0.45)), own);
    },
};

/** Lines every so many metres on the ground. */
const lineEvery = (at: Value, metres: number, wide: number): Value => {
    const away = abs(fract(at.div(metres).add(0.5)).sub(0.5)).mul(metres);
    return ramp(wide, wide * 0.3, away);
};

/** White pencil on blue paper, as if all of it was still being planned. */
export const blueprint: PictureLook = {
    draw(picture) {
        const color = picture.read(screenUV);
        const light = luminance(color);
        const { x, y } = picture.toGround(screenUV);
        const fine = max(lineEvery(x, 1, 0.022), lineEvery(y, 1, 0.022)).mul(0.13);
        const wide = max(lineEvery(x, 5, 0.04), lineEvery(y, 5, 0.04)).mul(0.24);
        const paper = mix(tint(0x0b2a63), tint(0x1c4f9c), light.sqrt());
        const drawn = max(
            ramp(0.18, 0.6, findEdge(picture, screenUV, 1.1)).mul(0.95),
            ramp(0.6, 1, light).mul(0.5),
        );
        const plan = mix(paper.add(fine).add(wide), tint(0xe6f1ff), drawn);
        return mix(plan, mix(color, vec3(1), 0.25), findBright(color).mul(0.8));
    },
};
