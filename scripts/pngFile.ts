import { crc32, deflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function createChunk(type: string, data: Buffer): Buffer {
    const named = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const chunk = Buffer.alloc(named.length + 8);
    chunk.writeUInt32BE(data.length, 0);
    named.copy(chunk, 4);
    chunk.writeUInt32BE(crc32(named), named.length + 4);
    return chunk;
}

/** Square pictures of three bytes per pixel as a PNG, which says nothing about colour, so that browsers leave the numbers alone. */
export function encodePng(pixels: Uint8Array, size: number): Buffer {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(size, 0);
    header.writeUInt32BE(size, 4);
    // 8 bits per channel, of which there are three.
    header.set([8, 2, 0, 0, 0], 8);
    const stride = size * 3;
    const rows = Buffer.alloc((stride + 1) * size);
    for (let row = 0; row < size; row++) {
        // Each byte as what it differs by from the one above, which packs better, as neighbours are alike.
        const start = row * (stride + 1);
        rows[start] = 2;
        for (let i = 0; i < stride; i++) {
            const above = row === 0 ? 0 : (pixels[(row - 1) * stride + i] ?? 0);
            rows[start + 1 + i] = ((pixels[row * stride + i] ?? 0) - above) & 255;
        }
    }
    return Buffer.concat([
        SIGNATURE,
        createChunk('IHDR', header),
        createChunk('IDAT', deflateSync(rows, { level: 9 })),
        createChunk('IEND', Buffer.alloc(0)),
    ]);
}
