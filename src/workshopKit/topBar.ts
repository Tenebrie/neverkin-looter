import type { WorkshopPage } from '../client/workshopPages.ts';
import { WORKSHOP_PAGES } from '../client/workshopPages.ts';
import type { Child } from './pageParts.ts';
import { fill, make, makeButton } from './pageParts.ts';

/** Steps to take back and to make again, such as those of `createChangeDraft`. */
export interface Steps {
    undo(): void;
    redo(): void;
    readonly canUndo: boolean;
    readonly canRedo: boolean;
}

/** The name of a workshop, which opens a list of all of them. */
function makeWorkshopMenu(open: WorkshopPage): readonly HTMLElement[] {
    const { name } = WORKSHOP_PAGES[open];
    const menu = make(
        'nav',
        { className: 'workshop-menu', popover: 'auto', ariaLabel: 'Workshops' },
        ...Object.entries(WORKSHOP_PAGES).map(([page, { name: title, address }]) =>
            make(
                'a',
                { href: address, attributes: page === open ? { 'aria-current': 'page' } : {} },
                title,
            ),
        ),
    );
    const button = make('button', { type: 'button', className: 'workshops' }, name);
    button.popoverTargetElement = menu;
    button.ariaExpanded = 'false';
    menu.addEventListener('toggle', ({ newState }) => {
        button.ariaExpanded = `${newState === 'open'}`;
    });
    // The page has other uses for Escape.
    for (const element of [button, menu])
        element.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape' || !menu.matches(':popover-open')) return;
            event.preventDefault();
            event.stopPropagation();
            menu.hidePopover();
            button.focus();
        });
    return [button, menu];
}

/** The bar along the top of every workshop. What a workshop doesn't have is missing there. */
export function createTopBar({
    workshop,
    parts = [],
    steps,
    onSend,
}: {
    workshop: WorkshopPage;
    /** Beside the name, such as tabs, or what the whole page is about. */
    parts?: readonly HTMLElement[];
    steps?: Steps;
    /** Opens what sends the draft. */
    onSend?: () => void;
}) {
    const said = make('p', { className: 'said', attributes: { 'aria-live': 'polite' } });
    const undo = steps && makeButton('Undo', () => steps.undo());
    const redo = steps && makeButton('Redo', () => steps.redo());
    const send = onSend && makeButton('Send to Claude', onSend);
    const element = make(
        'header',
        { className: 'top' },
        ...makeWorkshopMenu(workshop),
        ...parts,
        said,
        (undo ?? send) && make('div', { className: 'steps' }, undo, redo, send),
    );
    return {
        element,
        /** Shows how something went, or what else there is to know. */
        say: (...what: readonly Child[]): void => fill(said, ...what),
        refresh(): void {
            if (undo) undo.disabled = !steps?.canUndo;
            if (redo) redo.disabled = !steps?.canRedo;
        },
    };
}
