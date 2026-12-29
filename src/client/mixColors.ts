/** The red, green and blue of a colour, from 0 to 255. */
export const toParts = (color: number) => [color >> 16, (color >> 8) & 255, color & 255];
export const toColor = (parts: readonly number[]) =>
    parts.reduce((all, part) => all * 256 + Math.min(255, Math.round(part)), 0);

/** A colour between two, `share` of the way from one to the other. */
export function mixColors(from: number, to: number, share: number): number {
    const other = toParts(to);
    return toColor(toParts(from).map((part, at) => part + ((other[at] ?? 0) - part) * share));
}
