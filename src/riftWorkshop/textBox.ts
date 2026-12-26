import { createBox } from '../workshopKit/box.ts';
import { make, makeButton } from '../workshopKit/pageParts.ts';

/** The drawing as text, to copy it elsewhere. */
export function createTextBox() {
    const text = make('pre', { tabIndex: 0 });
    const answer = make('p', { className: 'about', attributes: { role: 'status' } });
    const copy = makeButton('Copy', () => {
        navigator.clipboard.writeText(text.textContent).then(
            () => (answer.textContent = 'Copied'),
            // It can still be copied by hand.
            () => {
                getSelection()?.selectAllChildren(text);
                answer.textContent = 'Selected, to copy yourself';
            },
        );
    });
    const box = createBox('As text', text, make('div', { className: 'copying' }, copy, answer));
    return {
        element: box.element,
        open(lines: readonly string[]): void {
            answer.textContent = '';
            text.textContent = lines.join('\n');
            box.open(copy);
        },
    };
}
