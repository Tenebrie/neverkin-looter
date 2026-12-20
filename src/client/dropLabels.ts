import type { Vec2 } from '../sim/world.ts';

export interface DropLabel {
    id: number;
    text: string;
    /** The window position of its bottom centre. */
    at: Vec2;
    /** Somebody else's for now. */
    isReserved: boolean;
}

/** The gap between labels that would cover each other. */
const GAP = 2;

/**
 * Names of items on the ground, as in other games of the kind. Clicking one picks it up. Those that
 * would cover each other are moved up until they don't.
 */
export function createDropLabels(
    host: HTMLElement,
    onClick: (id: number) => void,
): { show(labels: readonly DropLabel[]): void } {
    const elements = new Map<number, HTMLButtonElement>();
    const layer = document.createElement('div');
    layer.id = 'drop-labels';
    host.append(layer);
    return {
        show(labels) {
            const unused = new Set(elements.keys());
            const placed: { left: number; right: number; top: number; bottom: number }[] = [];
            // From the bottom of the screen up, so the nearest stay where they belong.
            for (const { id, text, at, isReserved } of [...labels].sort(
                (a, b) => b.at.y - a.at.y,
            )) {
                unused.delete(id);
                let element = elements.get(id);
                if (!element) {
                    element = document.createElement('button');
                    element.className = 'drop-label';
                    element.dataset.ui = '';
                    element.addEventListener('pointerdown', (event) => {
                        if (event.button === 0) onClick(id);
                    });
                    layer.append(element);
                    elements.set(id, element);
                }
                if (element.textContent !== text) element.textContent = text;
                const state = isReserved ? 'reserved' : 'free';
                if (element.dataset.state !== state) element.dataset.state = state;
                const [width, height] = [element.offsetWidth, element.offsetHeight];
                const box = {
                    left: at.x - width / 2,
                    right: at.x + width / 2,
                    top: 0,
                    bottom: at.y,
                };
                box.top = box.bottom - height;
                for (const other of placed) {
                    const isOver =
                        box.left < other.right &&
                        box.right > other.left &&
                        box.top < other.bottom &&
                        box.bottom > other.top;
                    if (!isOver) continue;
                    box.bottom = other.top - GAP;
                    box.top = box.bottom - height;
                }
                placed.push(box);
                const transform = `translate(${box.left.toFixed(1)}px, ${box.top.toFixed(1)}px)`;
                if (element.style.transform !== transform) element.style.transform = transform;
            }
            for (const id of unused) {
                elements.get(id)?.remove();
                elements.delete(id);
            }
        },
    };
}
