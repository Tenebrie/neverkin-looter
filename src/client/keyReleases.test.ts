import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchReleases } from './keyReleases.ts';

let page: EventTarget;
let held: Set<string>;
let released: number;

interface Told {
    code?: string;
    buttons?: number;
    altKey?: boolean;
    shiftKey?: boolean;
    altGraph?: boolean;
}
/** Something happens, and the browser says what is down then. */
function tell(type: string, { altGraph = false, ...told }: Told = {}): void {
    const nothing = { code: '', buttons: 0, altKey: false, shiftKey: false, metaKey: false };
    page.dispatchEvent(
        Object.assign(new Event(type), {
            ...{ ...nothing, ...told },
            getModifierState: (key: string) => key === 'AltGraph' && altGraph,
        }),
    );
}

beforeEach(() => {
    page = new EventTarget();
    vi.stubGlobal('window', page);
    held = new Set();
    released = 0;
    watchReleases(held, () => released++);
});
afterEach(() => vi.unstubAllGlobals());

describe('what is held', () => {
    it('comes up with its key', () => {
        held.add('AltLeft').add('KeyW');
        tell('keyup', { code: 'AltLeft' });
        expect([...held]).toEqual(['KeyW']);
        expect(released).toBe(1);
    });

    it.each(['mousemove', 'mousedown', 'wheel', 'keydown', 'keyup'])(
        'comes up with the next %s, if nobody told of a modifier',
        (type) => {
            held.add('AltLeft').add('ShiftRight').add('KeyW');
            tell(type, { altKey: true, shiftKey: true });
            expect(held.size).toBe(3);
            tell(type, { shiftKey: true });
            expect([...held]).toEqual(['ShiftRight', 'KeyW']);
            tell(type);
            expect([...held]).toEqual(['KeyW']);
            expect(released).toBe(2);
        },
    );

    it('stays while the right Alt is AltGr', () => {
        held.add('AltRight');
        tell('mousemove', { altGraph: true });
        expect(held.size).toBe(1);
        tell('mousemove');
        expect(held.size).toBe(0);
    });

    it('stays as it goes down, though the browser may not count it yet', () => {
        held.add('AltLeft');
        tell('keydown', { code: 'AltLeft' });
        expect(held.size).toBe(1);
    });

    it('comes up with any mouse event that has a button up', () => {
        held.add('Mouse0').add('Mouse2');
        tell('mousemove', { buttons: 2 });
        expect([...held]).toEqual(['Mouse2']);
    });

    it('is all let go when the window is left', () => {
        held.add('AltLeft').add('KeyW').add('Mouse0');
        page.dispatchEvent(new Event('blur'));
        expect(held.size).toBe(0);
        expect(released).toBe(1);
    });
});
