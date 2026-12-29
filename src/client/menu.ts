import { joinSentences } from '../sim/sentences.ts';
import { createControlsList } from './controlsList.ts';
import { create } from './elements.ts';
import { isTyping } from './input.ts';
import { createSurfacePainter } from './paint/surfacePainter.ts';
import type { SettingsOptions } from './settingsList.ts';
import { createSettingsList } from './settingsList.ts';

interface MenuStatus {
    connected: boolean;
    /** Whether another tab goes on with our character. Then we aren't connected. */
    isReplaced: boolean;
    paused: boolean;
    /** Whether we are choosing a character. The menu stays closed until we have one. */
    isChoosing: boolean;
    /** Whether we can go and choose another character now. */
    canLeave: boolean;
    /** Why nothing is saved, if so. */
    saveProblem: string | undefined;
}

export interface Menu {
    readonly isOpen: boolean;
    /** Whether the player is at the settings, and so has to hear the game even while it is paused. */
    readonly isAtSettings: boolean;
    /** Updates what is on screen. Cheap to call every frame. */
    show(status: MenuStatus): void;
}

/**
 * The menu, toggled with Escape, from which players also go back to their characters. It leaves the rest
 * of the window as it is, so that everything there can be pointed at and read while the game is paused.
 * Also shows when there is no connection.
 *
 * Create it before other panels, so that Escape closes it before what it covers.
 */
export function createMenu(
    host: HTMLElement,
    {
        isNeededInHiddenTab,
        onToggle,
        onLeave,
        onPlayHere,
        onSkills,
        getSound,
        frameRate,
        healthEdge,
    }: SettingsOptions & {
        /** Whether to open when the player looks at another tab. */
        isNeededInHiddenTab: () => boolean;
        onToggle: (open: boolean) => void;
        /** Goes back to the list of characters. */
        onLeave: () => void;
        /** Takes the character back from another tab. */
        onPlayHere: () => void;
        /** Opens the list of skills, once the menu has closed. */
        onSkills: () => void;
    },
): Menu {
    let isOpen = false;
    let isChoosing = false;
    const overlay = create('', host);
    overlay.id = 'menu';
    overlay.hidden = true;
    const panel = create('panel', overlay);
    Object.assign(panel.dataset, { paint: 'left', quick: '', ui: '', calm: '' });
    // Now, as it takes a moment, and the menu should open at once.
    const painter = createSurfacePainter(overlay);
    const title = create('title', panel);
    const note = create('note', panel);
    const main = create('buttons', panel);
    const addButton = (host: HTMLElement, text: string, onClick: () => void) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.dataset.spot = 'swipe';
        button.addEventListener('click', onClick);
        host.append(button);
        return button;
    };
    /** Whether it opened by itself, and nobody has touched it since. */
    let openedItself = false;
    const toggle = () => {
        isOpen = !isOpen;
        openedItself = false;
        showPage(undefined);
        onToggle(isOpen);
    };
    const resume = addButton(main, 'Resume', () => toggle());
    const playHere = addButton(main, 'Play here instead', onPlayHere);
    const skills = addButton(main, 'Skills', () => {
        toggle();
        onSkills();
    });
    const toPages = {
        settings: addButton(main, 'Settings', () => showPage('settings')),
        controls: addButton(main, 'Controls', () => showPage('controls')),
    };
    const leave = addButton(main, 'To character select', () => {
        if (isOpen) toggle();
        onLeave();
    });
    /** Shown instead of the buttons, one at a time. */
    const pages = { settings: create('submenu', panel), controls: create('submenu', panel) };
    type Page = keyof typeof pages;
    const settings = createSettingsList(pages.settings, { getSound, frameRate, healthEdge });
    createControlsList(pages.controls);
    const backs = {
        settings: addButton(pages.settings, 'Back', () => showPage(undefined)),
        controls: addButton(pages.controls, 'Back', () => showPage(undefined)),
    };
    let page: Page | undefined;
    const showPage = (wanted: Page | undefined) => {
        const before = page;
        page = wanted;
        for (const [name, element] of Object.entries(pages)) element.hidden = name !== wanted;
        main.hidden = wanted !== undefined;
        if (wanted === 'settings') settings.refresh();
        if (wanted) backs[wanted].focus();
        else if (before) toPages[before].focus();
    };
    showPage(undefined);

    // While it is open it covers everything else, so Escape closes it before what is under it.
    window.addEventListener(
        'keydown',
        (event) => {
            if (!isOpen || event.code !== 'Escape' || isTyping(event)) return;
            if (!event.repeat) {
                if (page) showPage(undefined);
                else toggle();
            }
            event.stopImmediatePropagation();
        },
        { capture: true },
    );
    // While it is closed it comes last, after whatever else Escape closes.
    window.addEventListener('keydown', (event) => {
        if (isChoosing || event.code !== 'Escape' || event.repeat || isTyping(event)) return;
        toggle();
    });
    // Browsers stop running the game in hidden tabs, so the player can't act there anyway. Whoever comes back plays on,
    // unless they had opened the menu themselves.
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            if (openedItself) toggle();
        } else if (!isOpen && !isChoosing && isNeededInHiddenTab()) {
            toggle();
            openedItself = true;
        }
    });

    const setText = (element: HTMLElement, text: string) => {
        if (element.textContent !== text) element.textContent = text;
    };
    return {
        get isOpen() {
            return isOpen;
        },
        get isAtSettings() {
            return isOpen && page === 'settings';
        },
        show({ connected, isReplaced, paused, isChoosing: isChoosingNow, canLeave, saveProblem }) {
            isChoosing = isChoosingNow;
            if (isChoosing && isOpen) toggle();
            const usual = paused ? 'Paused' : 'Menu';
            const missing = isReplaced ? 'The game goes on in another tab' : 'Connecting...';
            setText(title, connected ? usual : missing);
            // What there is to do about it is among the buttons.
            if (!connected && page) showPage(undefined);
            playHere.hidden = !isReplaced;
            for (const button of [resume, skills, ...Object.values(toPages)])
                button.hidden = !connected;
            leave.hidden = !connected || !canLeave;
            const others = connected && !paused ? 'The others are still playing' : '';
            setText(note, isReplaced ? '' : joinSentences(others, saveProblem));
            // Without a connection, what lies under it is only what was there last.
            overlay.toggleAttribute('data-shaded', !connected);
            overlay.hidden = isChoosing || (connected && !isOpen);
            if (overlay.hidden) return;
            painter.paint(performance.now());
        },
    };
}
