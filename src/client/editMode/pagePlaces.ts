import { SUBJECTS, TOOL_SELECTOR } from '../elements.ts';
import type { Place } from './editLog.ts';

// Finding elements of the interface, and saying where they are.

/** What tells elements of the same class apart, by their `data-` names. */
const TELLING = [...SUBJECTS, 'slot'];

/** Not the game's canvases, the page itself or tools such as the terminal. */
export const isInterface = (element: Element): element is HTMLElement =>
    element instanceof HTMLElement &&
    element !== document.body &&
    document.body.contains(element) &&
    !element.matches('canvas, script, style') &&
    element.closest(TOOL_SELECTOR) === null;

export const isShown = (element: Element): boolean =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true });

const describeTelling = (element: Element): string =>
    TELLING.flatMap((name) => {
        const value = element.getAttribute(`data-${name}`);
        return value === null ? [] : [`[data-${name}="${CSS.escape(value)}"]`];
    }).join('');

/** One element of a path without an id, as a CSS selector. */
function describeStep(element: Element): string {
    const classes = [...element.classList].map((name) => `.${CSS.escape(name)}`).join('');
    const step = `${classes || element.tagName.toLowerCase()}${describeTelling(element)}`;
    const siblings = [...(element.parentElement?.children ?? [])];
    const isAlone = siblings.filter((other) => other.matches(step)).length === 1;
    return isAlone ? step : `${step}:nth-child(${siblings.indexOf(element) + 1})`;
}

/**
 * The way to an element from the closest id, as a CSS selector that finds it again. Also says what that
 * is about, such as which item the one item tooltip shows.
 */
export function describePath(element: Element): string {
    const steps: string[] = [];
    for (let at: Element | null = element; at && at !== document.body; at = at.parentElement) {
        if (at.id !== '') {
            steps.unshift(`#${CSS.escape(at.id)}${describeTelling(at)}`);
            break;
        }
        steps.unshift(describeStep(at));
    }
    return steps.join(' > ');
}

/** Whose it is, as `markAsAbout` says. */
function findSubject(element: Element): string | undefined {
    const owner = element.closest(SUBJECTS.map((name) => `[data-${name}]`).join());
    const name = SUBJECTS.find((one) => owner?.hasAttribute(`data-${one}`));
    return (
        name && `${name === 'explains' ? 'keyword' : name} ${owner?.getAttribute(`data-${name}`)}`
    );
}

export function describePlace(element: Element, box = element.getBoundingClientRect()): Place {
    const about = findSubject(element);
    const [x, y, width, height] = [box.x, box.y, box.width, box.height].map(Math.round);
    return {
        where: describePath(element),
        ...(about !== undefined && { about }),
        rect: { x: x ?? 0, y: y ?? 0, width: width ?? 0, height: height ?? 0 },
    };
}

/** The element a path leads to, if it can be seen now. */
export function findShown(where: string): HTMLElement | undefined {
    try {
        return [...document.querySelectorAll<HTMLElement>(where)].find(isShown);
    } catch {
        // From another build, whose paths may read differently.
        return undefined;
    }
}
