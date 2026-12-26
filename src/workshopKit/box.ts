import { make, makeButton } from './pageParts.ts';

/** A box over the page, which stays until it is closed. */
export function createBox(title: string, ...children: readonly HTMLElement[]) {
    const element = make(
        'dialog',
        { className: 'box', ariaLabel: title },
        make(
            'header',
            {},
            make('h2', {}, title),
            makeButton('Close', () => element.close(), { className: 'quiet' }),
        ),
        ...children,
    );
    return {
        element,
        /** Opens it, with the focus on what it is for. */
        open(focused: HTMLElement): void {
            element.showModal();
            focused.focus();
        },
    };
}
