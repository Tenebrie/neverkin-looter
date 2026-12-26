import { create, markAsValue } from './elements.ts';
import type { MenuAct, MenuTier } from './entityMenu.ts';

/** The level that someone gets to from another, among those that are open. */
export function slideLevel(levels: MenuTier['levels'], from: number, by: number): number {
    const to = Math.max(0, Math.min(levels.length - 1, from + by));
    return levels[to]?.isOpen ? to : from;
}

/**
 * An entry of the choice box for rifts of several levels: how much of what drops there is collected, and a slider
 * with a step for each level. A click on a step chooses it, and one anywhere else opens the chosen one.
 */
export function createTierEntry(
    { label, progress, levels, start }: MenuTier,
    digit: string,
    { chosen, onSlide }: { chosen: number | undefined; onSlide: (level: number) => void },
) {
    const isOpen = 'level' in start;
    let level = isOpen ? (chosen ?? start.level) : -1;
    const button = document.createElement('button');
    button.className = 'tier';
    button.setAttribute('aria-disabled', `${!isOpen}`);
    const swipe = create('swipe', button);
    swipe.dataset.spot = 'swipe';
    const key = document.createElement('kbd');
    key.textContent = digit;
    swipe.append(key);
    create('label', swipe, label);
    const count = create('count', swipe);
    markAsValue(count);
    count.textContent = `${progress.have} of ${progress.all}`;
    const bar = create('bar', swipe);
    const share = progress.all > 0 ? progress.have / progress.all : 0;
    create('fill', bar).style.width = `${share * 100}%`;
    const slider = create('steps', swipe);
    slider.setAttribute('role', 'slider');
    slider.setAttribute('aria-label', 'Level');
    const steps = levels.map(({ value, isOpen }) => {
        const step = create('step', slider, `${value}`);
        step.dataset.open = `${isOpen}`;
        return step;
    });
    const note = create('note', swipe);

    const draw = () => {
        const now = levels[level];
        steps.forEach((step, index) => {
            step.dataset.state = index === level ? 'chosen' : index < level ? 'below' : 'above';
        });
        if (now) slider.setAttribute('aria-valuenow', `${now.value}`);
        note.textContent = now ? now.note : 'opensBy' in start ? start.opensBy : '';
    };
    const slide = (by: number) => {
        level = slideLevel(levels, level, by);
        onSlide(level);
        draw();
    };
    const slideTo = ({ clientX }: PointerEvent) => {
        const { left, width } = slider.getBoundingClientRect();
        const at = Math.floor(((clientX - left) / width) * levels.length);
        if (isOpen) slide(at - level);
    };
    slider.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        slider.setPointerCapture(event.pointerId);
        slideTo(event);
    });
    slider.addEventListener('pointermove', (event) => {
        if (slider.hasPointerCapture(event.pointerId)) slideTo(event);
    });
    // Choosing a level doesn't open it yet.
    slider.addEventListener('click', (event) => event.stopPropagation());
    draw();
    return {
        button,
        slide,
        getAct: (): MenuAct | undefined => {
            const now = levels[level];
            return now && { type: 'use', choice: now.value };
        },
    };
}
