import { css } from './elements.ts';

// Numbers and colours of the picture that can be changed while the game runs, with the terminal's
// `tune`. Whatever defines one reads its `value` every time, instead of keeping it:
//
//     const height = tunable('camera.height', 20, { least: 5, most: 60, help: 'How high it is' });

export interface Tunable {
    /** What it is now. Colours are numbers too, such as 0xffc080. */
    readonly value: number;
}

/** Everything about one, for `tune`. */
export interface TunableInfo extends Tunable {
    readonly name: string;
    readonly help: string;
    /** What the code says. */
    readonly initial: number;
    readonly least: number;
    readonly most: number;
    readonly isColor: boolean;
}

const STORED_AS = 'entailorment-tuning';

/** A value as `tune` prints and takes it. */
export const formatValue = ({ isColor }: Pick<TunableInfo, 'isColor'>, value: number): string =>
    isColor ? css(value) : `${value}`;

/** Reads what `formatValue` wrote. Undefined if it isn't one, or out of range. */
export function readValue(
    { isColor, least, most }: Pick<TunableInfo, 'isColor' | 'least' | 'most'>,
    text: string,
): number | undefined {
    const color = /^(?:#|0x)?([0-9a-f]{6})$/i.exec(text)?.[1];
    if (isColor) return color === undefined ? undefined : parseInt(color, 16);
    const value = text.trim() === '' ? NaN : Number(text);
    return value >= least && value <= most ? value : undefined;
}

/** Keeps what was tuned in `storage`, so that it survives a reload. */
export function createTuning(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
    const all = new Map<string, TunableInfo & { value: number }>();
    const load = (): Record<string, number> => {
        try {
            const stored: unknown = JSON.parse(storage?.getItem(STORED_AS) ?? '{}');
            return typeof stored === 'object' && stored !== null
                ? (stored as Record<string, number>)
                : {};
        } catch {
            return {};
        }
    };
    /** By name. Also of what this build doesn't have, for when another does again. */
    let stored = load();
    const save = () => {
        if (Object.keys(stored).length === 0) storage?.removeItem(STORED_AS);
        else storage?.setItem(STORED_AS, JSON.stringify(stored));
    };

    const add = (info: Omit<TunableInfo, 'value'>): Tunable => {
        if (all.has(info.name)) throw new Error(`Two tunable values are called ${info.name}`);
        const kept = stored[info.name];
        const known = kept === undefined ? undefined : readValue(info, formatValue(info, kept));
        const added = { ...info, value: known ?? info.initial };
        all.set(info.name, added);
        return added;
    };

    return {
        /** Makes a number tunable, between two others. */
        tunable: (
            name: string,
            initial: number,
            range: { least: number; most: number; help: string },
        ): Tunable => add({ name, initial, isColor: false, ...range }),

        tunableColor: (name: string, initial: number, help: string): Tunable =>
            add({ name, initial, help, isColor: true, least: 0, most: 0xffffff }),

        /** All of them, by name. */
        list: (): TunableInfo[] => [...all.values()].sort((a, b) => a.name.localeCompare(b.name)),

        /** Those that differ from the code. */
        listTuned(): TunableInfo[] {
            return this.list().filter(({ value, initial }) => value !== initial);
        },

        set(name: string, value: number): void {
            const found = all.get(name);
            if (!found) return;
            found.value = value;
            if (value === found.initial) {
                stored = Object.fromEntries(
                    Object.entries(stored).filter(([other]) => other !== name),
                );
            } else stored = { ...stored, [name]: value };
            save();
        },

        /** Everything as the code says. */
        reset(): void {
            for (const one of all.values()) one.value = one.initial;
            stored = {};
            save();
        },
    };
}

export type Tuning = ReturnType<typeof createTuning>;

/** The game's own. Definitions are also loaded by tools and tests without a page. */
export const tuning = createTuning(typeof window === 'undefined' ? undefined : window.localStorage);
export const { tunable, tunableColor } = tuning;
