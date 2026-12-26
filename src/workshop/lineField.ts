import { getKeyword, getKeywords, listMarkedWords } from '../client/keywords.ts';
import type { LineNumber, NumberRule } from '../net/lineTemplate.ts';
import {
    editTemplate,
    listNumbers,
    mapNumbers,
    readTemplate,
    writeNumber,
} from '../net/lineTemplate.ts';
import { fill, make, makeChoices } from '../workshopKit/pageParts.ts';
import type { Workshop } from './workshopState.ts';
import { addKeyword } from './workshopState.ts';

/** What an affix comes to at the level that is shown. The lines are shown for the most. */
export interface ValueRange {
    least: number;
    most: number;
}

const describeSpan = (first: string, last: string) =>
    first === last ? `rolls ${last}` : `rolls ${first}–${last}`;

/**
 * Lines of an affix to edit as they read, whoever they belong to: below them is each of their numbers, to
 * say whether it goes with what the affix rolls, and each marked word that nothing explains yet. `onEdit`
 * gets them as a template, see `lineTemplate.ts`.
 */
export function createLineField(
    workshop: Workshop,
    options: { label: string; rows: number; placeholder?: string },
    onEdit: (template: string) => void,
) {
    const { label, rows, placeholder = '' } = options;
    const field = make('textarea', { name: 'line', ariaLabel: label, rows, placeholder });
    const numbers = make('div', { className: 'numbers' });
    const words = make('div', { className: 'unknown-words' });
    let template = '';
    let range: ValueRange = { least: 0, most: 0 };

    const edit = (next: string) => {
        template = next;
        onEdit(next);
    };
    field.oninput = () => edit(editTemplate(template, field.value, range.most));

    const makeNumber = ({ text, rule }: LineNumber, at: number) => {
        const { least, most } = range;
        const isTop = Number(text) === most;
        const reads = (as: NumberRule, value: number) =>
            readTemplate(writeNumber(text, as, most), value);
        const texts: Record<NumberRule, string> = {
            fixed: 'fixed',
            value: describeSpan(reads('value', least), reads('value', most)),
            share: describeSpan(reads('share', least), reads('share', most)),
        };
        const titles: Record<NumberRule, string> = {
            fixed: 'Always what it says',
            value: 'What the affix rolls',
            share: `Grows along with what the affix rolls, and is ${text} at the most`,
        };
        const rules: NumberRule[] = isTop ? ['fixed', 'value'] : ['fixed', 'value', 'share'];
        const choices = makeChoices(
            `${label}, number ${at + 1}`,
            rules,
            (one) => one === rule,
            (one) => {
                workshop.draft.settle();
                edit(
                    mapNumbers(template, most, (number, index) =>
                        index === at ? writeNumber(number.text, one, most) : number.source,
                    ),
                );
            },
            (one) => texts[one],
        );
        for (const button of choices.querySelectorAll('button'))
            button.title = titles[button.dataset.value as NumberRule];
        return make('div', { className: 'number-rule' }, make('b', {}, text), choices);
    };

    return {
        element: make('div', { className: 'control line-field' }, field, numbers, words),
        field,
        show(next: string, shown: ValueRange) {
            [template, range] = [next, shown];
            const text = readTemplate(template, range.most);
            if (document.activeElement !== field && field.value !== text) field.value = text;
            fill(numbers, ...listNumbers(template, range.most).map(makeNumber));
            const keywords = getKeywords(workshop.drafted.content);
            const unknown = [...new Set(listMarkedWords(text))].filter(
                (word) => !getKeyword(keywords, word),
            );
            fill(
                words,
                ...unknown.map((word) =>
                    make(
                        'button',
                        {
                            ...{ type: 'button', className: 'quiet' },
                            dataset: { key: `explain ${word}` },
                            title: 'Nothing explains this word yet',
                            onclick: () => addKeyword(workshop, word),
                        },
                        `Make “${word}” a keyword`,
                    ),
                ),
            );
        },
    };
}
