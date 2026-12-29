import type { IconPath } from '../sim/iconPath.ts';

/** Small helpers for what is drawn as part of the page. */

export const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

export function create(className: string, parent: HTMLElement, text = ''): HTMLElement {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
}

/**
 * The `data-ui` of what takes only clicks with the left button. Everything else, such as skills and the
 * wheel, goes on to the game.
 */
export const ONLY_CLICKS = 'clicks';

/** Whether this is part of the interface, and takes keys, other buttons and the wheel for itself. */
export const isPanelLike = (target: EventTarget | null): boolean =>
    target instanceof Element &&
    target.closest(`[data-ui]:not([data-ui='${ONLY_CLICKS}'])`) !== null;

/** What `markAsGround` marks. */
const GROUND_SELECTOR = '[data-ground]';

/** Marks what belongs to the world though it is on the page, such as the names of items on the ground. */
export function markAsGround(element: HTMLElement): void {
    element.dataset.ground = '';
}

/** Whether nothing of the interface takes the pointer here, so that it is on the world. */
export const isGroundAt = ({ x, y }: { x: number; y: number }): boolean => {
    const under = document.elementFromPoint(x, y);
    return !under || under.matches('html, body, body > canvas') || !!under.closest(GROUND_SELECTOR);
};

/** What `markAsPanel` marks. */
export const PANEL_SELECTOR = '[data-panel]';

/**
 * Marks a panel or tooltip of the interface, under which nothing on the ground can be pointed at
 * while it can be seen, even where it lets the pointer through. Whatever takes the pointer needs no mark
 * for that, see `isGroundAt`.
 */
export function markAsPanel(element: HTMLElement): void {
    element.dataset.panel = '';
}

/** What `markAsTool` marks. */
export const TOOL_SELECTOR = '[data-tool]';

/** Marks something for working on the game, such as the terminal, which edit mode leaves alone. */
export function markAsTool(element: HTMLElement): void {
    element.dataset.tool = '';
}

/** Keeps password managers and the browser from offering names and passwords in a text field. */
export function markAsPrivate(field: HTMLInputElement): void {
    field.autocomplete = 'off';
    // 1Password, Bitwarden, LastPass, Dashlane and Proton Pass, in this order.
    for (const name of ['1pIgnore', 'bwignore', 'lpignore', 'formType', 'protonpassIgnore'])
        field.dataset[name] = name === 'formType' ? 'other' : 'true';
}

/** What `markAsValue` marks. */
export const VALUE_SELECTOR = '[data-value]';

/**
 * Marks a part of a text that comes from the rules, such as a key, so that edit mode doesn't let it be
 * reworded. Numbers in a text need no mark.
 */
export function markAsValue(element: HTMLElement): void {
    element.dataset.value = '';
}

/** What a panel or tooltip can be about, as `data-` names. */
export const SUBJECTS = ['skill', 'item', 'buff', 'class', 'explains'] as const;

/**
 * Says what a tile or tooltip is about, by its name in the content, so that the notes and edits made in
 * the game say it too.
 */
export function markAsAbout(
    element: HTMLElement,
    subject: 'skill' | 'item' | 'buff' | 'class',
    name: string,
): void {
    element.dataset[subject] = name;
}

export function createIcon(path: IconPath): SVGElement {
    const space = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(space, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    const shape = document.createElementNS(space, 'path');
    shape.setAttribute('d', path);
    shape.setAttribute('fill-rule', 'evenodd');
    icon.append(shape);
    return icon;
}

/** What each icon draws of its 24 by 24 units, as a `viewBox`. */
const drawnParts = new Map<IconPath, string>();

/** Asks the page, which only knows it of what is on it. */
function measureDrawn(path: IconPath): string {
    const icon = createIcon(path);
    icon.style.cssText = 'position: fixed; visibility: hidden; width: 24px; height: 24px';
    document.body.append(icon);
    const { x, y, width, height } = (icon.firstElementChild as SVGPathElement).getBBox();
    icon.remove();
    return [x, y, width, height].join(' ');
}

/** An icon whose box ends where it is drawn, so that it can be as tall as the digits beside it and stand on one line with them. */
export function createDigitIcon(path: IconPath): SVGElement {
    const drawn = drawnParts.get(path) ?? measureDrawn(path);
    drawnParts.set(path, drawn);
    const icon = createIcon(path);
    icon.classList.add('digit-icon');
    icon.setAttribute('viewBox', drawn);
    return icon;
}

/** Gives a field the focus. Call what it returns to give it back to whatever had it. */
export function borrowFocus(field: HTMLElement): () => void {
    const before = document.activeElement;
    field.focus();
    return () => {
        field.blur();
        if (before instanceof HTMLElement && before !== field && before.isConnected) before.focus();
    };
}
