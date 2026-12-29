import type { AttackKind, Content } from '../sim/content.ts';
import { KNOCK } from '../sim/knocks.ts';
import { SET_BACK } from '../sim/setBacks.ts';
import { STRIKE_STEP } from '../sim/strikeSteps.ts';
import type { Handling } from '../sim/world.ts';
import { HIT_WEIGHT } from './bindings.ts';
import type { FeelName } from './hitFeel.ts';
import { FEEL_NAMES, FEEL_PARTS, getFeelKey, hitFeel, WEIGHT, WEIGHT_KEY } from './hitFeel.ts';
import { isTyping } from './input.ts';
import { describeWeight } from './terminal/hitsCommand.ts';
import type { Tuning } from './tuning.ts';

const OPEN_AS = 'entailorment-hits';
const MINE_AS = 'entailorment-hits-mine';
const KINDS = ['light', 'heavy'] as const satisfies readonly AttackKind[];

const LABELS: Record<FeelName, string> = {
    giveWay: 'Gives way',
    returns: 'Returns after',
    flinch: 'Flinches',
    recovers: 'Recovers after',
    shake: 'Shake',
    flash: 'Flash',
    size: 'Impact size',
    drag: 'Blade drags',
    follows: 'Follows the blade',
    thrown: 'Thrown by death',
    fades: 'Gone after',
    holds: 'Holds',
    kills: 'Kills hold longer',
    crowd: 'Others hold',
    trembles: 'Trembles',
    folds: 'Folds',
    together: 'Drags on contact',
    eases: 'Eases out of it',
};

/** Everything that can be tuned, by the line of the terminal that sets it. Missing are those as usual for the world. */
type Values = Record<string, number | undefined>;

interface Setting {
    /** Under which kind of attack it stands, or across both. */
    column: AttackKind | 'both';
    label: string;
    help: string;
    least: number;
    most: number;
    /** What it was before hits felt like anything. Undefined for what the world has as usual. */
    before: number | undefined;
    /** Whether it follows the slider while that moves. What the world has to hear of waits until it stands still. */
    isLive: boolean;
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
        say,
    }: {
        tuning: Pick<Tuning, 'set'>;
        /** What the world says about how players move. */
        getHandling: () => Handling | undefined;
        /** Runs a line of the terminal. */
        run: (line: string) => Promise<unknown>;
        /** Tells the player something in the middle of a fight. */
        say: (text: string) => void;
    },
) {
    const usualPace = (kind: AttackKind) =>
        Object.values(content.skills).find(({ attack }) => attack === kind)?.moveFactor ?? 1;
    /** What was last asked of the world, until it answers. */
    const asked = new Map<string, number | undefined>();
    /** Something that the world goes by, for everyone in it. */
    const createWorldSetting = ({
        usual,
        help,
        before,
        ...setting
    }: Pick<Setting, 'column' | 'label' | 'help' | 'least' | 'most' | 'line' | 'readKept'> & {
        usual: number;
        before?: number;
    }): Setting => ({
        ...setting,
        ...{ help: `${help}. For everyone in this world`, before, isLive: false },
        read: () => setting.readKept() ?? usual,
        write(value) {
            const { line, readKept } = setting;
            if ((asked.has(line) ? asked.get(line) : readKept()) === value) return;
            asked.set(line, value);
            // It says so by itself if there is no world yet.
            run(value === undefined ? line : `${line} ${value}`).catch(() => {});
        },
    });
    const settings: Setting[] = [
        ...FEEL_NAMES.flatMap((name) =>
            KINDS.map((kind): Setting => {
                const { help, least, most, before, [kind]: initial } = FEEL_PARTS[name];
                const key = getFeelKey(kind, name);
                return {
                    ...{
                        column: kind,
                        label: LABELS[name],
                        help,
                        least,
                        most,
                        before,
                        isLive: true,
                    },
                    read: () => hitFeel[kind][name].value,
                    readKept: () => hitFeel[kind][name].value,
                    write: (value = initial) => tuning.set(key, value),
                    line: `tune ${key}`,
                };
            }),
        ),
        ...KINDS.map((kind) =>
            createWorldSetting({
                ...{ column: kind, label: 'Walking', least: 0, most: 1 },
                help: 'How fast you walk during an attack, compared with your usual speed',
                line: `game ${kind}Pace`,
                usual: usualPace(kind),
                readKept: () => getHandling()?.attackPace?.[kind],
            }),
        ),
        ...KINDS.map((kind) =>
            createWorldSetting({
                ...{ column: kind, label: 'Steps in', least: 0, most: 2, before: 0 },
                help: 'How far you step into each blow of a melee weapon, in metres',
                line: `game step${kind === 'light' ? 'Light' : 'Heavy'}`,
                usual: STRIKE_STEP[kind],
                readKept: () => getHandling()?.step?.[kind],
            }),
        ),
        ...KINDS.map((kind) =>
            createWorldSetting({
                ...{ column: kind, label: 'Shots push you', least: 0, most: 2, before: 0 },
                help: 'How far each shot pushes you back if you stand still, in metres',
                line: `game step${kind === 'light' ? 'LightBack' : 'HeavyBack'}`,
                usual: STRIKE_STEP[`${kind}Back`],
                readKept: () => getHandling()?.step?.[`${kind}Back`],
            }),
        ),
        createWorldSetting({
            ...{ column: 'both', label: 'Steps where you walk', least: 0, most: 1 },
            help: 'At 0 you always step towards the cursor, and at 1 wherever you walk. Standing still, it is towards the cursor',
            line: 'game stepWalking',
            usual: STRIKE_STEP.walking,
            readKept: () => getHandling()?.step?.walking,
        }),
        ...KINDS.map((kind) =>
            createWorldSetting({
                ...{ column: kind, label: 'Sets back', least: 0, most: 0.5, before: 0 },
                help: 'Seconds that a hit sets back what a monster winds up, for each 10% of its health',
                line: `game setBack${kind === 'light' ? 'Light' : 'Heavy'}`,
                usual: SET_BACK[kind],
                readKept: () => getHandling()?.setBack?.[kind],
            }),
        ),
        ...KINDS.map((kind) =>
            createWorldSetting({
                ...{ column: kind, label: 'Pushes', least: 0, most: 1.5, before: 0 },
                help: 'How far a hit really moves a monster, in metres',
                line: `game knock${kind === 'light' ? 'Light' : 'Heavy'}`,
                usual: KNOCK[kind],
                readKept: () => getHandling()?.knock?.[kind],
            }),
        ),
        createWorldSetting({
            ...{ column: 'both', label: 'Pushes heavy', least: 0, most: 1 },
            help: 'The part of the push that heavy monsters and rares feel. Bosses never do',
            line: 'game knockOnHeavy',
            usual: KNOCK.onHeavy,
            readKept: () => getHandling()?.knock?.onHeavy,
        }),
        createWorldSetting({
            ...{ column: 'both', label: 'From', least: 0, most: 0.5 },
            help: 'The share of its health that a hit has to take to set anything back',
            line: 'game setBackFrom',
            usual: SET_BACK.from,
            readKept: () => getHandling()?.setBack?.from,
        }),
        createWorldSetting({
            ...{ column: 'both', label: 'On heavy ones', least: 0, most: 1 },
            help: 'The part of it that heavy monsters and rares feel. Bosses never do',
            line: 'game setBackOnHeavy',
            usual: SET_BACK.onHeavy,
            readKept: () => getHandling()?.setBack?.onHeavy,
        }),
        createWorldSetting({
            ...{ column: 'both', label: 'Reels', least: 0, most: 2, before: 0 },
            help: 'The longest that a monster reels, in seconds, from a hit that takes half of its health',
            line: 'game setBackReels',
            usual: SET_BACK.reels,
            readKept: () => getHandling()?.setBack?.reels,
        }),
        createWorldSetting({
            ...{ column: 'both', label: 'Breaks off', least: 0.05, most: 1, before: 1 },
            help: 'The share of its health that a hit has to take to break off an attack or a dash. At 1, none does',
            line: 'game setBackBreaks',
            usual: SET_BACK.breaks,
            readKept: () => getHandling()?.setBack?.breaks,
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

    // By what needs no answer from the world, or two quick clicks would be one.
    const isAsBefore = () =>
        settings.every(({ isLive, readKept, before }) => !isLive || readKept() === before);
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
    const weightButton = addButton(`Heavier (${HIT_WEIGHT.label})`, () => swapWeight());
    weightButton.title = 'Goes between hits as they are today and the heavier ones on trial';
    /** Leaves all sliders as they are, so that it goes back to the same. */
    const swapWeight = () => {
        const isHeavier = WEIGHT.value === 0;
        tuning.set(WEIGHT_KEY, isHeavier ? 1 : 0);
        showButtons();
        return isHeavier;
    };
    window.addEventListener('keydown', (event) => {
        if (event.code !== HIT_WEIGHT.code || event.repeat || isTyping(event)) return;
        event.preventDefault();
        say(describeWeight(swapWeight()));
    });
    addButton('Put all back', () => {
        localStorage.removeItem(MINE_AS);
        tuning.set(WEIGHT_KEY, 1);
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
        const { column, label, help, least, most, read, write, isLive } = setting;
        if (column !== 'heavy') add('span', label, table).title = help;
        const cell = add('label', '', table);
        cell.title = help;
        cell.classList.toggle('wide', column === 'both');
        const slider = add('input', '', cell);
        Object.assign(slider, {
            type: 'range',
            min: `${least}`,
            max: `${most}`,
            step: `${most / 100}`,
        });
        const value = add('span', '', cell);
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
        weightButton.classList.toggle('chosen', WEIGHT.value > 0);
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
        swapWeight,
        /** Call once per frame. The world says a moment later what it has been told. */
        update(): void {
            const handling = getHandling();
            if (handling === lastHandling) return;
            lastHandling = handling;
            asked.clear();
            if (!element.hidden) show();
        },
    };
}
