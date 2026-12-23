import { createControlsList } from './controlsList.ts';
import { create } from './elements.ts';
import { isTyping } from './input.ts';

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
 * The fullscreen menu, toggled with Escape, from which players also go back to their characters. Also
 * shows when there is no connection.
 *
 * Create it before other panels, so that Escape closes it before what it covers.
 */
export function createMenu(
    host: HTMLElement,
    {
        onToggle,
        onLeave,
        onPlayHere,
    }: {
        onToggle: (open: boolean) => void;
        /** Goes back to the list of characters. */
        onLeave: () => void;
        /** Takes the character back from another tab. */
        onPlayHere: () => void;
    },
): Menu {
    let isOpen = false;
    let isChoosing = false;
    const overlay = create('', host);
    overlay.id = 'menu';
    overlay.hidden = true;
    const title = create('title', overlay);
    const note = create('note', overlay);
    const addButton = (text: string, onClick: () => void) => {
        const button = document.createElement('button');
        button.textContent = text;
        button.addEventListener('click', onClick);
        overlay.append(button);
        return button;
    };
    const playHere = addButton('Play here instead', onPlayHere);
    const leave = addButton('Leave to characters', () => {
        if (isOpen) toggle();
        onLeave();
    });
    const controls = createControlsList(overlay);

    const toggle = () => {
        isOpen = !isOpen;
        onToggle(isOpen);
    };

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
        if (isChoosing || event.code !== 'Escape' || event.repeat || isTyping(event)) return;
        toggle();
    });
    // Browsers stop running the game in hidden tabs, so the player can't act there anyway.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && !isOpen && !isChoosing) toggle();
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
            const usual = paused ? 'Paused' : 'Menu (others are still playing)';
            const missing = isReplaced ? 'The game goes on in another tab' : 'Connecting...';
            setText(title, connected ? usual : missing);
            playHere.hidden = !isReplaced;
            leave.hidden = !connected || !canLeave;
            setText(note, isReplaced ? '' : (saveProblem ?? ''));
            controls.hidden = !connected;
            overlay.hidden = isChoosing || (connected && !isOpen);
        },
    };
}
