import { make } from '../workshopKit/pageParts.ts';

/**
 * Asks for the name and the meaning of something new that is little more than these, such as a tag. `add`
 * adds it, or says why it can't.
 */
export function createWordForm(
    noun: string,
    example: string,
    add: (name: string, meaning: string) => { added: string } | { refused: string },
): HTMLElement {
    const name = make('input', {
        ...{ type: 'text', name: 'new-name', ariaLabel: `Name of the new ${noun}`, required: true },
        ...{ autocomplete: 'off', placeholder: `Name, such as ${example}` },
    });
    const meaning = make('input', {
        ...{ type: 'text', name: 'new-meaning', ariaLabel: `Meaning of the new ${noun}` },
        ...{ required: true, autocomplete: 'off', placeholder: 'What it means, in a few words' },
    });
    const answer = make('p', { className: 'answer', attributes: { role: 'status' } });
    const form = make(
        'form',
        { className: 'new-word' },
        name,
        meaning,
        make('button', {}, `Add ${noun}`),
    );
    form.onsubmit = (event) => {
        event.preventDefault();
        const result = add(name.value.trim(), meaning.value.trim());
        answer.textContent = 'added' in result ? result.added : result.refused;
        if ('refused' in result) return;
        form.reset();
        name.focus();
    };
    return make('div', {}, form, answer);
}
