import { REPORT } from './bindings.ts';
import { borrowFocus, create, markAsTool, markAsPrivate } from './elements.ts';

export interface ReportBox {
    readonly isOpen: boolean;
    /**
     * Whether a report was being written when the page last went away, such as when the dev server
     * reloaded it. Opening the box again brings back what was typed.
     */
    readonly hasDraft: boolean;
    /**
     * Asks what happened, and calls `onSend` with the answer unless the player cancels. `note` is what
     * was typed before, such as when it couldn't be sent.
     */
    open(onSend: (note: string) => void, note?: string): void;
    /** Says what the picture leaves out, such as the interface, until the box closes. */
    mention(text: string): void;
}

/** Where a note being written is kept, so that a reload of the page doesn't lose it. */
const DRAFT_KEY = 'entailorment-report-draft';

/**
 * A small box at the bottom of the screen, opened with `REPORT`, for a note on a problem. Enter sends
 * and Escape cancels. Keys typed into it go nowhere else, so they neither move the player nor close
 * the menu.
 */
export function createReportBox(host: HTMLElement, onClose: () => void): ReportBox {
    const box = create('', host);
    box.id = 'report';
    box.dataset.ui = '';
    box.hidden = true;
    markAsTool(box);
    create('title', box, 'Report a problem');
    const field = document.createElement('input');
    markAsPrivate(field);
    field.type = 'text';
    field.placeholder = 'What happened?';
    field.spellcheck = false;
    box.append(field);
    const mentioned = create('mentioned', box);
    mentioned.hidden = true;
    create('keys', box, 'Enter sends · Esc cancels');
    let send: ((note: string) => void) | undefined;
    let giveFocusBack = () => {};

    const close = () => {
        box.hidden = true;
        mentioned.hidden = true;
        send = undefined;
        sessionStorage.removeItem(DRAFT_KEY);
        giveFocusBack();
        onClose();
    };
    field.addEventListener('input', () => sessionStorage.setItem(DRAFT_KEY, field.value));
    field.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.repeat) return;
        if (event.code === 'Enter' || event.code === 'NumpadEnter') {
            // Or it would also press the button that gets the focus back.
            event.preventDefault();
            // Before closing, which may let the game go on.
            send?.(field.value.trim());
            close();
        } else if (event.code === 'Escape' || event.code === REPORT.code) {
            close();
        }
    });
    // Leaving it open without a way to type into it would keep the player standing still.
    field.addEventListener('blur', () => {
        if (!box.hidden) field.focus();
    });

    return {
        get isOpen() {
            return !box.hidden;
        },
        get hasDraft() {
            return sessionStorage.getItem(DRAFT_KEY) !== null;
        },
        open(onSend, note) {
            send = onSend;
            field.value = note ?? sessionStorage.getItem(DRAFT_KEY) ?? '';
            // Kept from the start, so that a reload brings the box back even before anything is typed.
            sessionStorage.setItem(DRAFT_KEY, field.value);
            box.hidden = false;
            giveFocusBack = borrowFocus(field);
        },
        mention(text) {
            if (box.hidden) return;
            mentioned.textContent = text;
            mentioned.hidden = false;
        },
    };
}
