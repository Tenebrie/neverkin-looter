import { REPORT } from './bindings.ts';
import { create } from './elements.ts';

export interface ReportBox {
    readonly isOpen: boolean;
    /** Asks what happened, and calls `onSend` with the answer unless the player cancels. */
    open(onSend: (note: string) => void): void;
}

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
    create('title', box, 'Report a problem');
    const field = document.createElement('input');
    field.type = 'text';
    field.placeholder = 'What happened?';
    field.autocomplete = 'off';
    field.spellcheck = false;
    box.append(field);
    create('keys', box, 'Enter sends · Esc cancels');
    let send: ((note: string) => void) | undefined;

    const close = () => {
        box.hidden = true;
        send = undefined;
        field.blur();
        onClose();
    };
    field.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.repeat) return;
        if (event.code === 'Enter' || event.code === 'NumpadEnter') {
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
        open(onSend) {
            send = onSend;
            field.value = '';
            box.hidden = false;
            field.focus();
        },
    };
}
