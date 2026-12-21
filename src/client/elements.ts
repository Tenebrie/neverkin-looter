/** Small helpers for what is drawn as part of the page. */

export const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

export function create(className: string, parent: HTMLElement, text = ''): HTMLElement {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
}

/** What `markAsPanel` marks. */
export const PANEL_SELECTOR = '[data-panel]';

/**
 * Marks a panel or tooltip of the interface, which labels of items on the ground never show
 * through: those under it are hidden while it can be seen.
 */
export function markAsPanel(element: HTMLElement): void {
    element.dataset.panel = '';
}

/** Draws an SVG path in a square from 0 to 24. */
export function createIcon(path: string): SVGElement {
    const space = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(space, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    const shape = document.createElementNS(space, 'path');
    shape.setAttribute('d', path);
    shape.setAttribute('fill-rule', 'evenodd');
    icon.append(shape);
    return icon;
}
