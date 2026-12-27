import type { Theme } from '../sim/api.ts';

/** How one shade of a colour differs from it: turned by so many degrees of hue, and lighter by so much, up to 1. */
export interface Shade {
    hue?: number;
    light?: number;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

function shadeColor(color: number, { hue = 0, light = 0 }: Shade): number {
    const parts = [color >> 16, (color >> 8) & 255, color & 255].map((part) => part / 255);
    const [red = 0, green = 0, blue = 0] = parts;
    const [most, least] = [Math.max(...parts), Math.min(...parts)];
    const span = most - least;
    const middle = (most + least) / 2;
    const strength = span === 0 ? 0 : span / (1 - Math.abs(2 * middle - 1));
    let sixth = 0;
    if (span > 0 && most === red) sixth = (green - blue) / span;
    else if (span > 0 && most === green) sixth = (blue - red) / span + 2;
    else if (span > 0) sixth = (red - green) / span + 4;
    const turned = (sixth * 60 + hue + 720) % 360;
    const lit = clamp(middle + light);
    const reach = strength * Math.min(lit, 1 - lit);
    const [r = 0, g = 0, b = 0] = [0, 8, 4].map((offset) => {
        const at = (offset + turned / 30) % 12;
        return Math.round((lit - reach * Math.max(-1, Math.min(at - 3, 9 - at, 1))) * 255);
    });
    return (r << 16) | (g << 8) | b;
}

/**
 * A shade of a class's colour for one of its skills, so that no two look quite the same. Small steps, such as
 * 15 degrees, or it is another colour. Only the hue of the brightest and the darkest part changes.
 */
export const shadeTheme = (theme: Theme, { hue = 0, light = 0 }: Shade): Theme => ({
    ...theme,
    hot: shadeColor(theme.hot, { hue }),
    main: shadeColor(theme.main, { hue, light }),
    deep: shadeColor(theme.deep, { hue }),
});
