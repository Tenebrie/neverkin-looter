import { expect, it } from 'vitest';
import { content } from './gameContent.ts';

// Pictures are rectangles, and fit no other shape well.
it('gives every item a full rectangle of cells', () => {
    for (const [kind, { shape }] of Object.entries(content.items ?? {})) {
        const width = shape[0]?.length ?? 0;
        expect(shape.join(''), kind).toBe('#'.repeat(width * shape.length));
        expect(new Set(shape.map((row) => row.length)), kind).toEqual(new Set([width]));
    }
});
