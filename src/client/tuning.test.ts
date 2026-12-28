import { beforeEach, describe, expect, it } from 'vitest';
import { runLine } from '../terminal/runCommand.ts';
import { createTuneCommand } from './terminal/tuneCommand.ts';
import type { Tuning } from './tuning.ts';
import { createTuning } from './tuning.ts';

const createStorage = () => {
    const items = new Map<string, string>();
    return {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => void items.set(key, value),
        removeItem: (key: string) => void items.delete(key),
    };
};
let storage: ReturnType<typeof createStorage>;

/** As a page does when it loads. */
function load() {
    const tuning = createTuning(storage);
    const { tunable, tunableColor } = tuning;
    return {
        tuning,
        sun: tunable('light.sun', 1, { least: 0, most: 5, help: 'The sun' }),
        sky: tunableColor('light.sky', 0x0040ff, 'The sky'),
        height: tunable('camera.height', 20, { least: 5, most: 60, help: 'How high' }),
    };
}

function tune(tuning: Tuning, words: string): string[] {
    const known = { content: { room: { width: 1, height: 1 }, actors: {}, skills: {} } };
    const command = createTuneCommand(tuning);
    const said = runLine(
        `tune ${words}`,
        [command],
        { known, commands: [], clear() {}, close: () => {} },
        known,
    );
    if (said instanceof Promise) throw new Error('It should answer at once');
    return [...said];
}

beforeEach(() => (storage = createStorage()));

describe('tune', () => {
    it('sets, prints and lists values', () => {
        const { tuning, sun, sky } = load();
        expect(tune(tuning, 'light.sun 1.25')).toEqual(['light.sun 1.25 (1 in the code): The sun']);
        expect(sun.value).toBe(1.25);
        tune(tuning, 'sky #ff8000');
        expect(sky.value).toBe(0xff8000);
        expect(tune(tuning, 'height')).toEqual(['camera.height 20: How high']);
        expect(tune(tuning, 'light')).toHaveLength(2);
        expect(tune(tuning, '')).toHaveLength(3);
        expect(() => tune(tuning, 'sun 9')).toThrow('"9" is not a number from 0 to 5');
        expect(() => tune(tuning, 'sky blue')).toThrow('"blue" is not a colour');
        expect(() => tune(tuning, 'light 2')).toThrow('could be');
    });

    it('prints what differs, as lines that tune it again', () => {
        const { tuning } = load();
        expect(tune(tuning, '--diff')).toEqual(['Nothing differs from the code']);
        tune(tuning, 'sun 2');
        tune(tuning, 'sky #00ff00');
        const diff = tune(tuning, '--diff');
        expect(diff).toEqual([
            'tune light.sky #00ff00 # #0040ff in the code',
            'tune light.sun 2 # 1 in the code',
        ]);
        tune(tuning, '--reset');
        for (const line of diff) tune(tuning, line.replace('tune ', ''));
        expect(tune(tuning, '--diff')).toEqual(diff);
    });

    it('goes back to what the code says, one or all', () => {
        const { tuning, sun, height } = load();
        tune(tuning, 'sun 2');
        tune(tuning, 'height 30');
        tune(tuning, '--reset sun');
        expect([sun.value, height.value]).toEqual([1, 30]);
        tune(tuning, '--reset');
        expect(height.value).toBe(20);
        expect(load().tuning.listTuned()).toEqual([]);
    });
});

it('keeps tuned values when the page loads again, unless they no longer fit', () => {
    load().tuning.set('light.sun', 3);
    expect(load().sun.value).toBe(3);
    const later = createTuning(storage);
    const range = { least: 0, most: 2, help: '' };
    expect(later.tunable('light.sun', 1, range).value).toBe(1);
});
