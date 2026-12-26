// Small helpers for the pages of the workshops.

/** A part of the page that shows something which can change. */
export interface Part {
    element: HTMLElement;
    /** Shows what it is about as it is now. */
    refresh(): void;
}

export type Child = Node | string | undefined | false;

type Props<Tag extends keyof HTMLElementTagNameMap> = Partial<
    Omit<HTMLElementTagNameMap[Tag], 'dataset' | 'style' | 'attributes'>
> & {
    dataset?: Readonly<Record<string, string>>;
    /** Attributes that aren't properties too. */
    attributes?: Readonly<Record<string, string>>;
};

/** An element with these properties and children, such as `make('a', { href }, 'Back')`. */
export function make<Tag extends keyof HTMLElementTagNameMap>(
    tag: Tag,
    { dataset = {}, attributes = {}, ...props }: Props<Tag> = {},
    ...children: readonly Child[]
): HTMLElementTagNameMap[Tag] {
    const element = document.createElement(tag);
    Object.assign(element, props);
    Object.assign(element.dataset, dataset);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    element.append(...children.filter((child) => child !== undefined && child !== false));
    return element;
}

/**
 * Replaces what is in an element. What had the focus in it has it again afterwards, if it has the same
 * `data-key` as something new.
 */
export function fill(host: HTMLElement, ...children: readonly Child[]): void {
    const focused = document.activeElement;
    const key =
        focused instanceof HTMLElement && host.contains(focused) ? focused.dataset.key : undefined;
    host.replaceChildren(...children.filter((child) => child !== undefined && child !== false));
    if (key === undefined) return;
    host.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({
        preventScroll: true,
    });
}

/** A button that does something, rather than send a form. */
export const makeButton = (
    text: Child,
    onclick: () => void,
    props: Props<'button'> = {},
): HTMLButtonElement => make('button', { type: 'button', onclick, ...props }, text);

/** Buttons of which one is chosen, or as many as `isChosen` says. */
export const makeChoices = <Value extends string | number>(
    label: string,
    values: readonly Value[],
    isChosen: (value: Value) => boolean,
    onChoose: (value: Value) => void,
    toText: (value: Value) => string | Node = String,
): HTMLElement =>
    make(
        'div',
        { className: 'choices', attributes: { role: 'group', 'aria-label': label } },
        ...values.map((value) =>
            make(
                'button',
                {
                    type: 'button',
                    onclick: () => onChoose(value),
                    dataset: { key: `${label} ${value}`, value: `${value}` },
                    attributes: { 'aria-pressed': `${isChosen(value)}` },
                },
                toText(value),
            ),
        ),
    );

/** Whether someone types into it. */
export const isField = (target: EventTarget | null): target is HTMLElement =>
    target instanceof HTMLElement && target.matches('input:not([type=checkbox]), textarea, select');

/** Whether it takes back by itself what is typed there. Sliders and lists to choose from don't. */
export const isTypedIn = (target: EventTarget | null): boolean =>
    isField(target) && !target.matches('[type=range], select');
