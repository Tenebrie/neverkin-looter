import type { Content } from '../sim/content.ts';
import { getActorDefOfKind, getSkillDef } from '../sim/content.ts';
import { getSkillIn } from '../sim/skills.ts';
import type { SkillSlot } from '../sim/world.ts';
import {
    INTERACT,
    INVENTORY,
    ITEM_NAMES,
    PEEK_ITEM_NAMES,
    RECALL,
    REPORT,
    SLOTS,
    TURN,
} from './bindings.ts';
import { create, createIcon, css, markAsAbout } from './elements.ts';
import { isTyping } from './input.ts';

const labelOf = (wanted: SkillSlot) => SLOTS.find(({ slot }) => slot === wanted)?.label ?? '';

/** What a new player has to know. The skills have tooltips. */
const CONTROLS: readonly (readonly [keys: readonly string[], use: string])[] = [
    [['W', 'A', 'S', 'D'], 'Move'],
    [['Mouse'], 'Aim'],
    [([0, 'secondary', 1, 2, 3] as const).map(labelOf), 'Skills'],
    [[labelOf('dodge')], 'Dodge'],
    [[INTERACT.label], 'Use, pick up'],
    [INVENTORY.map(({ label }) => label), 'Inventory'],
    [[...TURN.map(({ label }) => label), 'Wheel'], 'Turn the item you hold'],
    [[ITEM_NAMES.label], 'Show or hide item names'],
    [[PEEK_ITEM_NAMES.label], 'Show them while held'],
    [[RECALL.label], 'Town portal'],
    [['Esc'], 'Menu'],
    [[REPORT.label], 'Report a problem'],
];

interface MenuStatus {
    connected: boolean;
    /** Whether another tab goes on with our character. Then we aren't connected. */
    isReplaced: boolean;
    paused: boolean;
    /** The class we are now. */
    kind: string | undefined;
    /** Classes can only be changed in the town. */
    isInRift: boolean;
    /** Why nothing is saved, if so. */
    saveProblem: string | undefined;
}

export interface Menu {
    readonly isOpen: boolean;
    /** Updates what is on screen. Cheap to call every frame. */
    show(status: MenuStatus): void;
}

/**
 * The fullscreen menu, toggled with Escape, where players also choose their class. Also shows when
 * there is no connection.
 *
 * Create it before other panels, so that Escape closes it before what it covers.
 */
export function createMenu(
    host: HTMLElement,
    content: Content,
    {
        isOpen: startsOpen,
        onToggle,
        onChoose,
        onPlayHere,
    }: {
        isOpen: boolean;
        onToggle: (open: boolean) => void;
        onChoose: (kind: string) => void;
        /** Takes the character back from another tab. */
        onPlayHere: () => void;
    },
): Menu {
    let isOpen = startsOpen;
    /** Until a class was chosen for the first time, or the menu was closed without. */
    let isFirst = startsOpen;
    const overlay = create('', host);
    overlay.id = 'menu';
    overlay.hidden = true;
    const title = create('title', overlay);
    const classes = create('classes', overlay);
    const note = create('note', overlay);
    const playHere = document.createElement('button');
    playHere.className = 'play-here';
    playHere.textContent = 'Play here instead';
    playHere.addEventListener('click', onPlayHere);
    overlay.append(playHere);
    const controls = create('controls', overlay);
    for (const [keys, use] of CONTROLS) {
        const control = create('control', controls);
        for (const key of keys) {
            const cap = document.createElement('kbd');
            cap.textContent = key;
            control.append(cap);
        }
        control.append(use);
    }
    create('tip', controls, 'Point at a skill at the bottom of the screen to read what it does.');

    const toggle = () => {
        isOpen = !isOpen;
        isFirst = false;
        onToggle(isOpen);
    };

    const buttons = Object.keys(content.classes ?? {}).map((kind) => {
        const def = getActorDefOfKind(content, kind);
        const button = document.createElement('button');
        button.className = 'class';
        markAsAbout(button, 'class', kind);
        button.style.setProperty('--main', css(def.model?.color ?? 0xffffff));
        create('name', button, def.name ?? kind);
        create('description', button, def.description ?? '');
        const icons = create('icons', button);
        for (const { slot } of SLOTS) {
            const skill = getSkillIn(def, slot);
            const icon = skill === undefined ? undefined : getSkillDef(content, skill).icon;
            if (icon !== undefined) icons.append(createIcon(icon));
        }
        button.addEventListener('click', () => {
            onChoose(kind);
            if (isOpen) toggle();
        });
        classes.append(button);
        return { kind, button };
    });

    // While it is open it covers everything else, so Escape closes it before what is under it.
    window.addEventListener(
        'keydown',
        (event) => {
            if (!isOpen || event.code !== 'Escape' || isTyping(event)) return;
            if (!event.repeat) toggle();
            event.stopImmediatePropagation();
        },
        { capture: true },
    );
    // While it is closed it comes last, after whatever else Escape closes.
    window.addEventListener('keydown', (event) => {
        if (event.code === 'Escape' && !event.repeat && !isTyping(event)) toggle();
    });
    // Browsers stop running the game in hidden tabs, so the player can't act there anyway.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && !isOpen) toggle();
    });

    const setText = (element: HTMLElement, text: string) => {
        if (element.textContent !== text) element.textContent = text;
    };
    return {
        get isOpen() {
            return isOpen;
        },
        show({ connected, isReplaced, paused, kind, isInRift, saveProblem }) {
            const usual = paused ? 'Paused' : 'Menu (others are still playing)';
            const open = isFirst ? 'Choose your class' : usual;
            const missing = isReplaced ? 'The game goes on in another tab' : 'Connecting...';
            setText(title, connected ? open : missing);
            playHere.hidden = !isReplaced;
            const place = isInRift ? 'You can change your class in the town.' : '';
            setText(note, isReplaced ? '' : (saveProblem ?? place));
            classes.hidden = controls.hidden = !connected;
            for (const { kind: option, button } of buttons) {
                button.disabled = isInRift;
                const isCurrent = `${option === kind}`;
                if (button.dataset.current !== isCurrent) button.dataset.current = isCurrent;
            }
            overlay.hidden = connected && !isOpen;
        },
    };
}
