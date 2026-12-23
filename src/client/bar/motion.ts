/** Small helpers for what moves on the bar. */

export type Rgb = readonly [number, number, number];

/** Approaches a value, just as quickly at any frame rate. */
export const approach = (from: number, to: number, rate: number, seconds: number): number =>
    to + (from - to) * Math.exp(-rate * seconds);

export const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** 0 up to `from` and 1 after `to`, or the other way round if `to` comes first. */
export function smoothStep(from: number, to: number, x: number): number {
    const t = clamp01((x - from) / (to - from));
    return t * t * (3 - 2 * t);
}

export const rgbOf = (color: number): Rgb => [
    ((color >> 16) & 255) / 255,
    ((color >> 8) & 255) / 255,
    (color & 255) / 255,
];

/**
 * A colour of this hue in OKLCH, in radians. There the same lightness and chroma look as light and as
 * rich in any hue.
 */
export function colorOfHue(hue: number, light = 0.72, chroma = 0.19): Rgb {
    const [a, b] = [Math.cos(hue) * chroma, Math.sin(hue) * chroma];
    const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const encode = (x: number) =>
        clamp01(x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
    return [
        encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ];
}
