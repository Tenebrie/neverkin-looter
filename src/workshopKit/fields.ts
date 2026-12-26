import { make } from './pageParts.ts';

/** A field with its name beside it, or above it where fields stand next to each other. */
export const makeLabelled = (
    name: string,
    control: HTMLElement,
    label: 'beside' | 'above' = 'beside',
): HTMLLabelElement => make('label', { className: 'labelled', dataset: { label } }, name, control);

export interface SelectOption {
    value: string;
    text: string;
}

export const makeOptions = (options: readonly SelectOption[]): HTMLOptionElement[] =>
    options.map(({ value, text }) => make('option', { value }, text));

export const makeSelect = (
    options: readonly SelectOption[],
    onChoose?: (value: string) => void,
): HTMLSelectElement => {
    const select = make('select', {}, ...makeOptions(options));
    if (onChoose) select.addEventListener('change', () => onChoose(select.value));
    return select;
};
