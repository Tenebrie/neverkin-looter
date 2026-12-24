import { createControlsList } from './controlsList.ts';
import { create } from './elements.ts';
import { isTyping } from './input.ts';
import { createSurfacePainter } from './paint/surfacePainter.ts';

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
    }: {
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
    const toggle = () => {
        isOpen = !isOpen;
        showControls(false);
        onToggle(isOpen);
    };
    const resume = addButton(main, 'Resume', () => toggle());
    const playHere = addButton(main, 'Play here instead', onPlayHere);
    const skills = addButton(main, 'Skills', () => {
        toggle();
        onSkills();
    });
    const more = addButton(main, 'Controls', () => showControls(true));
    const leave = addButton(main, 'To character select', () => {
        if (isOpen) toggle();
        onLeave();
    });
    const controls = create('submenu', panel);
    createControlsList(controls);
    const back = addButton(controls, 'Back', () => showControls(false));
    /** Shows the controls instead of the buttons, or those again. */
    const showControls = (areShown: boolean) => {
        const wereShown = !controls.hidden;
        controls.hidden = !areShown;
        main.hidden = areShown;
        if (areShown) back.focus();
        else if (wereShown) more.focus();
    };
    controls.hidden = true;

    // While it is open it covers everything else, so Escape closes it before what is under it.
    window.addEventListener(
        'keydown',
        (event) => {
            if (!isOpen || event.code !== 'Escape' || isTyping(event)) return;
            if (!event.repeat) {
                if (controls.hidden) toggle();
                else showControls(false);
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
    // Browsers stop running the game in hidden tabs, so the player can't act there anyway.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && !isOpen && !isChoosing && isNeededInHiddenTab()) toggle();
    });

    const setText = (element: HTMLElement, text: string) => {
        if (element.textContent !== text) element.textContent = text;
    };
    return {
        get isOpen() {
            return isOpen;
        },
        show({ connected, isReplaced, paused, isChoosing: isChoosingNow, canLeave, saveProblem }) {
            isChoosing = isChoosingNow;
            if (isChoosing && isOpen) toggle();
            const usual = paused ? 'Paused' : 'Menu';
            const missing = isReplaced ? 'The game goes on in another tab' : 'Connecting...';
            setText(title, connected ? usual : missing);
            // What there is to do about it is among the buttons.
            if (!connected && !controls.hidden) showControls(false);
            playHere.hidden = !isReplaced;
            resume.hidden = skills.hidden = more.hidden = !connected;
            leave.hidden = !connected || !canLeave;
            const others = connected && !paused ? 'The others are still playing.' : '';
            setText(note, isReplaced ? '' : [others, saveProblem].filter(Boolean).join(' '));
            // Without a connection, what lies under it is only what was there last.
            overlay.toggleAttribute('data-shaded', !connected);
            overlay.hidden = isChoosing || (connected && !isOpen);
            if (overlay.hidden) return;
            painter.paint(performance.now());
        },
    };
}
