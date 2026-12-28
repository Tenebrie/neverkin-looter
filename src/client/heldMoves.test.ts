import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let page: EventTarget;
let input: { move(): { x: number; y: number }; isHeld(codes: readonly string[]): boolean };

const nothing = {
    code: '',
    key: '',
    button: 0,
    buttons: 0,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ctrlKey: false,
    repeat: false,
    clientX: 0,
    clientY: 0,
};
const tell = (type: string, told: Partial<typeof nothing> = {}) =>
    page.dispatchEvent(
        Object.assign(new Event(type, { cancelable: true }), {
            ...nothing,
            ...told,
            getModifierState: () => false,
        }),
    );

async function load(userAgent: string) {
    vi.resetModules();
    page = Object.assign(new EventTarget(), { innerWidth: 800, innerHeight: 600 });
    vi.stubGlobal('window', page);
    vi.stubGlobal('navigator', { userAgent });
    vi.stubGlobal('document', { elementFromPoint: () => null });
    for (const name of ['Element', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement'])
        vi.stubGlobal(name, class {});
    const { createInput } = await import('./input.ts');
    input = createInput({ takesClick: () => false, onSkill: () => {} });
}
beforeEach(() => load('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'));
afterEach(() => vi.unstubAllGlobals());

it('goes on running while W stays down, after Cmd was tapped', () => {
    tell('keydown', { code: 'KeyW', key: 'w' });
    expect(input.move()).toEqual({ x: 0, y: -1 });
    tell('keydown', { code: 'MetaLeft', key: 'Meta', metaKey: true });
    tell('keyup', { code: 'MetaLeft', key: 'Meta' });
    // The finger is still on W, which macOS repeats again now.
    for (let i = 0; i < 5; i++) tell('keydown', { code: 'KeyW', key: 'w', repeat: true });
    expect(input.move()).toEqual({ x: 0, y: -1 });
});
