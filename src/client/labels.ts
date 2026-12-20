import type { Vec2 } from '../sim/world.ts';

interface Label {
    /** Whose it is. */
    id: number;
    text: string;
    /** The window position of its bottom centre. */
    at: Vec2;
}

/** Texts above actors' heads. Touches the page only for what changed. */
export function createLabels(host: HTMLElement): { show(labels: readonly Label[]): void } {
    const elements = new Map<number, HTMLElement>();
    return {
        show(labels) {
            const unused = new Set(elements.keys());
            for (const { id, text, at } of labels) {
                unused.delete(id);
                let element = elements.get(id);
                if (!element) {
                    element = document.createElement('div');
                    element.className = 'overhead';
                    host.append(element);
                    elements.set(id, element);
                }
                if (element.textContent !== text) element.textContent = text;
                const transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
                if (element.style.transform !== transform) element.style.transform = transform;
            }
            for (const id of unused) {
                elements.get(id)?.remove();
                elements.delete(id);
            }
        },
    };
}
