import { isMac } from './bindings.ts';

/** The number of each mouse button, and its bit in `MouseEvent.buttons`. */
const BUTTON_BITS = [
    [0, 1],
    [1, 4],
    [2, 2],
] as const;

/** What the browser says of the modifiers with every event of the keyboard and the mouse. */
type Modifiers = Pick<
    KeyboardEvent & MouseEvent,
    'altKey' | 'shiftKey' | 'metaKey' | 'getModifierState'
>;

const MODIFIERS: readonly { codes: readonly string[]; isDown: (event: Modifiers) => boolean }[] = [
    {
        codes: ['AltLeft', 'AltRight'],
        // On many layouts the right one is AltGr, which isn't `altKey`.
        isDown: (event) => event.altKey || event.getModifierState('AltGraph'),
    },
    { codes: ['ShiftLeft', 'ShiftRight'], isDown: ({ shiftKey }) => shiftKey },
];

/**
 * Takes keys and buttons out of `held`, by `Binding.code`, as soon as they can't be down any more, and calls
 * `onRelease` if that was any. Browsers don't tell of all that come up: a window manager can keep the
 * key for itself, and it can happen outside the window. So every later event is asked about them too.
 * Panels can't keep these events to themselves.
 */
export function watchReleases(held: Set<string>, onRelease?: () => void): void {
    /** Whether Command was down, during which macOS tells of no other key that comes up. */
    let hadCommand = false;

    const release = (isUp: (code: string) => boolean) => {
        const before = held.size;
        for (const code of held) if (isUp(code)) held.delete(code);
        if (held.size < before) onRelease?.();
    };
    /** `own` is the key that the event is about, which older browsers don't count among the modifiers yet. */
    const compare = (event: Modifiers, own?: string) => {
        const up = MODIFIERS.flatMap(({ codes, isDown }) => (isDown(event) ? [] : codes));
        const isUnsure = isMac && hadCommand && !event.metaKey;
        hadCommand = event.metaKey;
        release((code) => code !== own && (up.includes(code) || (isUnsure && !isButton(code))));
    };
    const isButton = (code: string) => code.startsWith('Mouse');

    const options = { capture: true };
    window.addEventListener('keydown', (event) => compare(event, event.code), options);
    window.addEventListener(
        'keyup',
        (event) => {
            release((code) => code === event.code);
            compare(event);
        },
        options,
    );
    for (const type of ['mousedown', 'mouseup', 'mousemove', 'wheel'] as const)
        window.addEventListener(
            type,
            (event) => {
                compare(event);
                const up = BUTTON_BITS.filter(([, bit]) => (event.buttons & bit) === 0);
                release((code) => up.some(([button]) => code === `Mouse${button}`));
            },
            { ...options, passive: true },
        );
    // Nobody tells of keys that come up while the window is away, which would leave the player running.
    window.addEventListener('blur', () => release(() => true));
}
