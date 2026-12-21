import { describe, expect, it } from 'vitest';
import {
    DEFAULT_FIXED,
    DEFAULT_TRIANGLES,
    MODEL_FIX_USAGE,
    parseModelFixArgs,
} from './modelFixInputs.ts';

describe('parseModelFixArgs', () => {
    it('takes files and folders, with the default triangles and folder unless told otherwise', () => {
        expect(parseModelFixArgs(['a.glb', 'models'])).toEqual({
            inputs: ['a.glb', 'models'],
            triangles: DEFAULT_TRIANGLES,
            out: DEFAULT_FIXED,
        });
        expect(parseModelFixArgs(['a.glb', '--triangles', '800', '--out', 'logs/x'])).toEqual({
            inputs: ['a.glb'],
            triangles: 800,
            out: 'logs/x',
        });
    });

    it('says how to use it when nothing is named', () => {
        expect(() => parseModelFixArgs([])).toThrow(MODEL_FIX_USAGE);
        expect(() => parseModelFixArgs(['--out', 'logs/x'])).toThrow(MODEL_FIX_USAGE);
    });

    it('takes only a whole number of triangles, of at least 4', () => {
        for (const triangles of ['many', '1.5', '3', '0'])
            expect(() => parseModelFixArgs(['a.glb', '--triangles', triangles])).toThrow(
                '--triangles takes a whole number of at least 4',
            );
        expect(parseModelFixArgs(['a.glb', '--triangles', '4']).triangles).toBe(4);
    });

    it('refuses options it does not know', () => {
        expect(() => parseModelFixArgs(['a.glb', '--inspect'])).toThrow();
    });
});
