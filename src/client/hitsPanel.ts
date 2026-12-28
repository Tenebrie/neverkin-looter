import type { AttackKind, Content } from '../sim/content.ts';
import type { Handling } from '../sim/world.ts';
import type { FeelName } from './hitFeel.ts';
import { FEEL_NAMES, FEEL_PARTS, getFeelKey, hitFeel } from './hitFeel.ts';
import type { Tuning } from './tuning.ts';

const OPEN_AS = 'entailorment-hits';
const MINE_AS = 'entailorment-hits-mine';
const KINDS = ['light', 'heavy'] as const satisfies readonly AttackKind[];

const LABELS: Record<FeelName | 'pace', string> = {
    giveWay: 'Gives way',
    returns: 'Returns after',
    flinch: 'Flinches',
    recovers: 'Recovers after',
    shake: 'Shake',
    flash: 'Flash',
    size: 'Impact size',
    drag: 'Blade drags',
    thrown: 'Thrown by death',
    fades: 'Gone after',
    pace: 'Walking',
};

/** Everything that can be tuned, by the line of the terminal that sets it. Missing are those as usual for the world. */
type Values = Record<string, number | undefined>;

interface Setting {
    kind: AttackKind;
    label: string;
    help: string;
    least: number;
    most: number;
    /** What it was before hits felt like anything, and what the code says now. Undefined for what the world has as usual. */
    before: number | undefined;
    initial: number | undefined;
    read: () => number;
    /** The same, but undefined for what the world has as usual. */
    readKept: () => number | undefined;
    write: (value: number | undefined) => void;
    /** What to type into the terminal for this. */
    line: string;
}

const format = (value: number) => `${Number(value.toFixed(3))}`;

/** Everything as lines for the terminal, ready to paste. */
export const describeValues = (settings: readonly Pick<Setting, 'line' | 'read'>[]): string =>
    settings.map(({ line, read }) => `${line} ${read()}`).join('\n');

/**
 * Sliders for what hits feel like, for light attacks and for heavy ones, which take effect at once. One button switches
 * between how hits were before and what is set now, to compare the two. It stays open when the page reloads.
 */
export function createHitsPanel(
    host: HTMLElement,
    content: Content,
    {
        tuning,
        getHandling,
        run,
    }: {
        tuning: Pick<Tuning, 'set'>;
        /** What the world says about how players move. */
        getHandling: () => Handling | undefined;
        /** Runs a line of the terminal. */
        run: (line: string) => Promise<unknown>;
    },
) {
    const usualPace = (kind: AttackKind) =>
        Object.values(content.skills).find(({ attack }) => attack === kind)?.moveFactor ?? 1;
    const settings: Setting[] = [
        ...FEEL_NAMES.flatMap((name) =>
            KINDS.map((kind): Setting => {
                const { help, least, most, before, [kind]: initial } = FEEL_PARTS[name];
                const key = getFeelKey(kind, name);
                return {
                    ...{ kind, label: LABELS[name], help, least, most, before, initial },
                    read: () => hitFeel[kind][name].value,
                    readKept: () => hitFeel[kind][name].value,
                    write: (value = initial) => tuning.set(key, value),
                    line: `tune ${key}`,
                };
            }),
        ),
        ...KINDS.map((kind): Setting => {
            const line = `game ${kind}Pace`;
            const readKept = () => getHandling()?.attackPace?.[kind];
            return {
                ...{ kind, label: LABELS.pace, least: 0, most: 1, line },
                help: 'How fast you walk during an attack, compared with your usual speed. For everyone in this world',
                ...{ before: undefined, initial: undefined },
                read: () => readKept() ?? usualPace(kind),
                readKept,
                write(value) {
                    if (readKept() === value) return;
                    // It says so by itself if there is no world yet.
                    run(value === undefined ? line : `${line} ${value}`).catch(() => {});
                },
            };
        }),
    ];

    const element = document.createElement('div');
    element.id = 'hits-panel';
    element.dataset.ui = '';
    host.append(element);
    const add = <Tag extends keyof HTMLElementTagNameMap>(
        tag: Tag,
        text = '',
        parent: HTMLElement = element,
    ) => {
        const made = document.createElement(tag);
        made.textContent = text;
        parent.append(made);
        return made;
    };

    const buttons = add('div');
    buttons.className = 'buttons';
    const addButton = (text: string, onClick: (button: HTMLElement) => void) => {
        const button = add('button', text, buttons);
        button.addEventListener('click', () => onClick(button));
        return button;
    };

    const isAsBefore = () => settings.every(({ readKept, before }) => readKept() === before);
    const readAll = (): Values =>
        Object.fromEntries(settings.map(({ line, readKept }) => [line, readKept()]));
    const writeAll = (values: Values) => {
        for (const { line, write } of settings) write(values[line]);
        show();
    };
    const loadMine = (): Values => {
        try {
            return (JSON.parse(localStorage.getItem(MINE_AS) ?? '{}') ?? {}) as Values;
        } catch {
            return {};
        }
    };
    const beforeButton = addButton('As before', () => {
        if (isAsBefore()) return;
        localStorage.setItem(MINE_AS, JSON.stringify(readAll()));
        writeAll(Object.fromEntries(settings.map(({ line, before }) => [line, before])));
    });
    const mineButton = addButton('New', () => {
        if (isAsBefore()) writeAll(loadMine());
    });
    addButton('Put all back', () => {
        localStorage.removeItem(MINE_AS);
        writeAll({});
    });
    addButton('Copy', (button) => {
        void navigator.clipboard.writeText(describeValues(settings)).then(() => {
            button.textContent = 'Copied';
            setTimeout(() => (button.textContent = 'Copy'), 1200);
        });
    });

    const table = add('div');
    table.className = 'sliders';
    add('span', '', table);
    for (const kind of KINDS)
        add('span', kind === 'light' ? 'Light' : 'Heavy', table).className = 'kind';
    const shown = settings.map((setting) => {
        const { kind, label, help, least, most, read, write } = setting;
        if (kind === 'light') add('span', label, table).title = help;
        const cell = add('label', '', table);
        cell.title = help;
        const slider = add('input', '', cell);
        Object.assign(slider, {
            type: 'range',
            min: `${least}`,
            max: `${most}`,
            step: `${most / 100}`,
        });
        const value = add('span', '', cell);
        const isLive = setting.line.startsWith('tune');
        slider.addEventListener('input', () => {
            value.textContent = format(Number(slider.value));
            if (!isLive) return;
            write(Number(slider.value));
            showButtons();
        });
        slider.addEventListener('change', () => {
            // The world hears of it once they let go.
            if (!isLive) write(Number(slider.value));
            // Or the arrow keys would go on moving it.
            slider.blur();
        });
        return () => {
            slider.value = `${read()}`;
            value.textContent = format(read());
        };
    });
    const showButtons = () => {
        const isBefore = isAsBefore();
        beforeButton.classList.toggle('chosen', isBefore);
        mineButton.classList.toggle('chosen', !isBefore);
    };
    const show = () => {
        for (const update of shown) update();
        showButtons();
    };

    const set = (isOn: boolean) => {
        element.hidden = !isOn;
        if (isOn) show();
    };
    let lastHandling = getHandling();
    set(localStorage.getItem(OPEN_AS) === 'true');
    return {
        get isOn() {
            return !element.hidden;
        },
        toggle() {
            const isOn = element.hidden !== false;
            set(isOn);
            localStorage.setItem(OPEN_AS, `${isOn}`);
        },
        /** Call once per frame. The world says a moment later what it has been told. */
        update(): void {
            const handling = getHandling();
            if (handling === lastHandling) return;
            lastHandling = handling;
            if (!element.hidden) show();
        },
    };
}
