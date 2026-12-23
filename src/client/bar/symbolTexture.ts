import type { IconPath } from '../../sim/iconPath.ts';

/** Pixels for each symbol, with the margin that its glow needs. */
const CELL = 160;
/** How much of a cell is margin. The shader of the buttons knows it too. */
const MARGIN = 1.6;
/** The shader wants each symbol sharp in red, soft in green and as a glow in blue. */
const BLURS = [0, 2.4, 11];

/** Paints icons beside each other in a texture. */
export function paintSymbols(
    gl: WebGL2RenderingContext,
    texture: WebGLTexture,
    icons: readonly (IconPath | undefined)[],
): void {
    const [width, height] = [CELL * icons.length, CELL];
    const pixels = new Uint8Array(width * height * 4);
    const side = CELL / MARGIN;
    for (const [channel, blur] of BLURS.entries()) {
        const canvas = Object.assign(document.createElement('canvas'), { width, height });
        const pen = canvas.getContext('2d', { willReadFrequently: true });
        if (!pen) return;
        for (const [index, icon] of icons.entries()) {
            if (icon === undefined) continue;
            pen.save();
            if (blur > 0) pen.filter = `blur(${blur}px)`;
            pen.translate(index * CELL + (CELL - side) / 2, (CELL - side) / 2);
            pen.scale(side / 24, side / 24);
            pen.fill(new Path2D(icon), 'evenodd');
            pen.restore();
        }
        const { data } = pen.getImageData(0, 0, width, height);
        for (let i = 0; i < width * height; i++) pixels[i * 4 + channel] = data[i * 4 + 3] ?? 0;
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
        ...([gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0] as const),
        ...([gl.RGBA, gl.UNSIGNED_BYTE, pixels] as const),
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
