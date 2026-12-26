import { expect, it } from 'vitest';
import { readStep } from './pageKeys.ts';

const press = (key: string, held: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>>) => ({
    ...{ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: key === 'Z' },
    ...held,
});

it('undoes and redoes with Ctrl and with Cmd', () => {
    for (const held of [{ ctrlKey: true }, { metaKey: true }]) {
        expect(readStep(press('z', held))).toBe('undo');
        expect(readStep(press('Z', held))).toBe('redo');
        expect(readStep(press('y', held))).toBe('redo');
        expect(readStep(press('x', held))).toBeUndefined();
    }
});

it('leaves the letters alone, and what Alt makes of them', () => {
    expect(readStep(press('z', {}))).toBeUndefined();
    expect(readStep(press('z', { ctrlKey: true, altKey: true }))).toBeUndefined();
});
