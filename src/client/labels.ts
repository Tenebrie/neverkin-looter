import type { Vec2 } from '../sim/world.ts';
import { create } from './elements.ts';

export interface Label {
    /** Whose it is, or something else that no other label has. */
    id: number | string;
    text: string;
    /** What they are saying, below their name. */
    says?: string | undefined;
    /** Whether it is our player whom they talk to, in a menu that may be close to them. */
    isTalking?: boolean;
    /** The window position of its bottom centre. */
    at: Vec2;
}

/** Texts above actors' heads. Touches the page only for what changed. */
export function createLabels(host: HTMLElement): { show(labels: readonly Label[]): void } {
    const elements = new Map<Label['id'], HTMLElement>();
    return {
        show(labels) {
            const unused = new Set(elements.keys());
            for (const { id, text, says, isTalking = false, at } of labels) {
                unused.delete(id);
                let element = elements.get(id);
                if (!element) {
                    element = document.createElement('div');
                    element.className = 'overhead';
                    host.append(element);
                    elements.set(id, element);
                }
                const state = JSON.stringify([text, says, isTalking]);
                if (element.dataset.state !== state) {
                    element.dataset.state = state;
                    element.textContent = text;
                    element.toggleAttribute('data-talking', isTalking);
                    if (says !== undefined) create('says', element, says);
                }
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
