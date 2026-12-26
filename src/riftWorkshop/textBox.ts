import { make } from '../workshop/pageParts.ts';

/** The drawing as text, to copy it elsewhere. */
export function createTextBox() {
    const text = make('pre', { tabIndex: 0 });
    const copy = make('button', { type: 'button', className: 'main' }, 'Copy');
    const answer = make('p', { className: 'answer', attributes: { role: 'status' } });
    const box = make(
        'dialog',
        { className: 'text' },
        make('h2', {}, 'As text'),
        text,
        make(
            'div',
            { className: 'buttons' },
            answer,
            make('button', { type: 'button', onclick: () => box.close() }, 'Close'),
            copy,
        ),
    );
    copy.addEventListener('click', () => {
        navigator.clipboard.writeText(text.textContent).then(
            () => (answer.textContent = 'Copied'),
            // It can still be copied by hand.
            () => {
                getSelection()?.selectAllChildren(text);
                answer.textContent = 'Selected, to copy yourself';
            },
        );
    });
    return {
        element: box,
        open(lines: readonly string[]): void {
            answer.textContent = '';
            text.textContent = lines.join('\n');
            box.showModal();
            copy.focus();
        },
    };
}
