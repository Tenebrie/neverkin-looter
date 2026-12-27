/** Writes numbers and text compactly. Small whole numbers take a single byte. */
export function createWriter() {
    let bytes = new Uint8Array(256);
    let view = new DataView(bytes.buffer);
    let length = 0;

    const reserve = (extra: number) => {
        if (length + extra <= bytes.length) return;
        const larger = new Uint8Array(Math.max(bytes.length * 2, length + extra));
        larger.set(bytes);
        bytes = larger;
        view = new DataView(bytes.buffer);
    };

    const writer = {
        byte(value: number): void {
            reserve(1);
            bytes[length++] = value;
        },
        /** A whole number from 0 up to 2^32. */
        uint(value: number): void {
            let rest = value >>> 0;
            while (rest > 127) {
                writer.byte((rest & 127) | 128);
                rest >>>= 7;
            }
            writer.byte(rest);
        },
        /** A whole number within 2^30 of zero. */
        int(value: number): void {
            writer.uint((value << 1) ^ (value >> 31));
        },
        /** Any number, exactly. */
        float(value: number): void {
            reserve(8);
            view.setFloat64(length, value);
            length += 8;
        },
        /** Which of a list are chosen, by their positions in rising order. The list can be of any length. */
        chosen(positions: readonly number[]): void {
            const groups: number[] = [];
            for (const position of positions) {
                const group = Math.floor(position / 7);
                while (groups.length <= group) groups.push(0);
                groups[group]! |= 1 << (position % 7);
            }
            const last = groups.pop() ?? 0;
            for (const group of groups) writer.byte(group | 128);
            writer.byte(last);
        },
        text(value: string): void {
            const encoded = new TextEncoder().encode(value);
            writer.uint(encoded.length);
            reserve(encoded.length);
            bytes.set(encoded, length);
            length += encoded.length;
        },
        finish: (): Uint8Array<ArrayBuffer> => bytes.slice(0, length),
    };
    return writer;
}

/** Reads what a writer wrote, in the same order. */
export function createReader(bytes: Uint8Array) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0;

    const reader = {
        byte: (): number => view.getUint8(offset++),
        uint(): number {
            let value = 0;
            for (let shift = 0; ; shift += 7) {
                const next = reader.byte();
                value |= (next & 127) << shift;
                if (next < 128) return value >>> 0;
            }
        },
        int(): number {
            const value = reader.uint();
            return (value >>> 1) ^ -(value & 1);
        },
        float(): number {
            const value = view.getFloat64(offset);
            offset += 8;
            return value;
        },
        chosen(): number[] {
            const positions: number[] = [];
            for (let start = 0; ; start += 7) {
                const group = reader.byte();
                for (let bit = 0; bit < 7; bit++)
                    if (group & (1 << bit)) positions.push(start + bit);
                if (group < 128) return positions;
            }
        },
        text(): string {
            const length = reader.uint();
            const value = new TextDecoder().decode(bytes.subarray(offset, offset + length));
            offset += length;
            return value;
        },
    };
    return reader;
}
