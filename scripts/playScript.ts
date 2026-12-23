// What a playtester does, as text: `down W; wait 0.4; click 700 300; up W`. Pure functions, so that
// `playtest.mjs` only has to carry them out.

/** One thing to do. Only waiting takes time. */
export type PlayStep =
    | { type: 'down' | 'up'; key: string }
    | { type: 'point'; x: number; y: number }
    | { type: 'wheel'; clicks: number }
    | { type: 'wait'; seconds: number }
    | { type: 'type'; text: string }
    | { type: 'look' };

/** How long a press lasts, as with a finger. */
const PRESS_SECONDS = 0.08;
/** How long a drag takes on its way. */
const DRAG_SECONDS = 0.2;
/** Longer than this at once is a mistake, such as milliseconds. */
const MAX_SECONDS = 120;

const NAMED_KEYS: Record<string, string> = {
    lmb: 'Mouse0',
    left: 'Mouse0',
    rmb: 'Mouse2',
    right: 'Mouse2',
    space: 'Space',
    shift: 'ShiftLeft',
    alt: 'AltLeft',
    option: 'AltLeft',
    ctrl: 'ControlLeft',
    tab: 'Tab',
    esc: 'Escape',
    escape: 'Escape',
    enter: 'Enter',
    backspace: 'Backspace',
    '`': 'Backquote',
};

function toKey(name: string): string {
    const lower = name.toLowerCase();
    const named = NAMED_KEYS[lower];
    if (named !== undefined) return named;
    if (/^[a-z]$/.test(lower)) return `Key${lower.toUpperCase()}`;
    if (/^\d$/.test(lower)) return `Digit${lower}`;
    if (/^f([1-9]|1[0-2])$/.test(lower)) return lower.toUpperCase();
    const arrow = /^arrow(up|down|left|right)$/.exec(lower)?.[1];
    if (arrow !== undefined) return `Arrow${arrow.charAt(0).toUpperCase()}${arrow.slice(1)}`;
    throw new Error(`There is no key called '${name}'`);
}

function toNumber(text: string | undefined, what: string): number {
    const number = Number(text);
    if (text === undefined || !Number.isFinite(number))
        throw new Error(`Expected ${what}, and got '${text ?? 'nothing'}'`);
    return number;
}

function toSeconds(text: string | undefined): number {
    const seconds = toNumber(text, 'a number of seconds');
    if (seconds <= 0 || seconds > MAX_SECONDS)
        throw new Error(`Between 0 and ${MAX_SECONDS} seconds, not ${seconds}`);
    return seconds;
}

const toPoint = (x: string | undefined, y: string | undefined): PlayStep => ({
    type: 'point',
    x: toNumber(x, 'an x'),
    y: toNumber(y, 'a y'),
});

/** Several keys at once are joined with a plus, such as `W+D`. */
function press(names: string | undefined, seconds: number): PlayStep[] {
    const keys = toKeys(names);
    return [
        ...keys.map((key): PlayStep => ({ type: 'down', key })),
        { type: 'wait', seconds },
        ...keys.map((key): PlayStep => ({ type: 'up', key })),
    ];
}

function toKeys(names: string | undefined): string[] {
    if (!names) throw new Error('Expected a key, such as W, Space or LMB');
    return names.split('+').map(toKey);
}

function parseAction(text: string): PlayStep[] {
    const [verb = '', ...rest] = text.split(/\s+/);
    const expectAtMost = (count: number) => {
        if (rest.length > count) throw new Error(`Too much after '${verb}'`);
    };
    switch (verb.toLowerCase()) {
        case 'hold':
            expectAtMost(2);
            return press(rest[0], toSeconds(rest[1]));
        case 'press':
            expectAtMost(1);
            return press(rest[0], PRESS_SECONDS);
        case 'down':
        case 'up': {
            expectAtMost(1);
            const type = verb.toLowerCase() === 'down' ? 'down' : 'up';
            return toKeys(rest[0]).map((key) => ({ type, key }));
        }
        case 'point':
            expectAtMost(2);
            return [toPoint(rest[0], rest[1])];
        case 'click': {
            const isNamed = rest[0] !== undefined && /^(left|right|lmb|rmb)$/i.test(rest[0]);
            const button = isNamed ? rest.shift() : 'left';
            expectAtMost(2);
            const point = rest.length > 0 ? [toPoint(rest[0], rest[1])] : [];
            return [...point, ...press(button, PRESS_SECONDS)];
        }
        case 'drag':
            expectAtMost(4);
            return [
                toPoint(rest[0], rest[1]),
                { type: 'down', key: 'Mouse0' },
                { type: 'wait', seconds: DRAG_SECONDS / 2 },
                toPoint(rest[2], rest[3]),
                { type: 'wait', seconds: DRAG_SECONDS / 2 },
                { type: 'up', key: 'Mouse0' },
            ];
        case 'wheel':
            expectAtMost(1);
            return [{ type: 'wheel', clicks: toNumber(rest[0], 'a number of clicks') }];
        case 'wait':
            expectAtMost(1);
            return [{ type: 'wait', seconds: toSeconds(rest[0]) }];
        case 'type':
            return [{ type: 'type', text: text.slice(verb.length).trim() }];
        case 'look':
            expectAtMost(0);
            return [{ type: 'look' }];
        default:
            throw new Error(
                `'${verb}' is not one of hold, press, down, up, point, click, drag, wheel, wait, type, look`,
            );
    }
}

/** Reads a whole script before any of it is done, so that a mistake in it costs no time. */
export const parsePlayScript = (script: string): PlayStep[] =>
    script
        .split(/[;\n]/)
        .map((action) => action.trim())
        .filter((action) => action !== '')
        .flatMap(parseAction);
