import type { EntityDifficulty } from '../sim/entities.ts';
import { DIFFICULTY, INTERACT } from './bindings.ts';
import { create, markAsPanel, markAsValue } from './elements.ts';
import type { MenuAct, MenuControls, MenuTier } from './entityMenu.ts';
import {
    findLevel,
    getHighestIn,
    getNextDifficulty,
    getNote,
    slideLevel,
    startDifficulty,
} from './levelChoice.ts';

/** Makes a panel of the choice box, painted at once. */
export function createChoicePanel(name: string, host: HTMLElement): HTMLElement {
    const panel = create(`panel ${name}`, host);
    Object.assign(panel.dataset, { paint: '', quick: '', ui: '', calm: '' });
    markAsPanel(panel);
    return panel;
}

/** One tier: how much of what drops there is collected, and a step for each level, which is all one can press. */
function addTier(
    host: HTMLElement,
    { label, progress, levels, opensBy }: MenuTier,
    digit: number,
    onChoose: (value: number) => void,
) {
    const tier = create('tier', host);
    tier.toggleAttribute('data-locked', !levels.some(({ isOpen }) => isOpen));
    const key = document.createElement('kbd');
    key.textContent = `${digit}`;
    tier.append(key);
    create('label', tier, label);
    const count = create('count', tier, `${progress.have} of ${progress.all}`);
    markAsValue(count);
    const share = progress.all > 0 ? progress.have / progress.all : 0;
    create('fill', create('bar', tier)).style.width = `${share * 100}%`;
    const row = create('steps', tier);
    row.setAttribute('role', 'radiogroup');
    row.setAttribute('aria-label', label);
    const steps = levels.map(({ value, isOpen }) => {
        const button = document.createElement('button');
        button.className = 'step';
        button.textContent = `${value}`;
        button.disabled = !isOpen;
        button.setAttribute('role', 'radio');
        button.addEventListener('click', () => onChoose(value));
        row.append(button);
        return { button, value };
    });
    if (levels.some(({ worth }) => worth)) {
        // Right below the steps, so that nobody has to choose a level to hear of it.
        const worths = create('worths', tier);
        for (const { worth } of levels) {
            const short = create('worth', worths, worth?.short ?? '');
            if (worth) short.dataset.is = worth.is;
        }
    }
    if (opensBy !== undefined) create('note', tier, opensBy);
    return steps;
}

/** A switch between all difficulties, with what to know about the chosen one below it. */
function addDifficulties(
    host: HTMLElement,
    all: readonly EntityDifficulty[],
    onChoose: (value: string) => void,
) {
    const row = create('difficulty', host);
    const key = document.createElement('kbd');
    key.textContent = DIFFICULTY.label;
    row.append(key);
    const options = create('options', row);
    options.setAttribute('role', 'group');
    options.setAttribute('aria-label', 'Difficulty');
    const buttons = all.map(({ value, label }) => {
        const button = document.createElement('button');
        button.className = 'option';
        button.textContent = label;
        button.addEventListener('click', () => onChoose(value));
        options.append(button);
        return { button, value };
    });
    const note = create('note', row);
    return {
        mark(chosen: string | undefined): void {
            for (const { button, value } of buttons)
                button.setAttribute('aria-pressed', `${value === chosen}`);
            note.textContent = all.find(({ value }) => value === chosen)?.note ?? '';
        },
    };
}

/** What outlives the panel, for as long as the page is open. */
export interface ControlMemory {
    /** The `value` of the difficulty that was chosen last. */
    difficulty?: string | undefined;
}

/**
 * What there is to do with a thing: something to choose or to know, and below it the one button that does it.
 * One level is chosen in all, whichever tier it is in.
 */
export function createControlPanel(
    host: HTMLElement,
    { memory, onUse, onChoose }: { memory: ControlMemory; onUse: () => void; onChoose: () => void },
) {
    const panel = createChoicePanel('controls', host);
    const about = create('about', panel);
    const note = create('note', panel);
    const worth = create('worth', panel);
    const use = document.createElement('button');
    use.className = 'use';
    use.dataset.spot = 'button';
    const key = document.createElement('kbd');
    key.textContent = INTERACT.label;
    use.append(key);
    const does = create('does', use);
    use.addEventListener('click', onUse);
    panel.append(use);

    let controls: MenuControls | undefined;
    let steps: ReturnType<typeof addTier> = [];
    /** The `value` of the chosen level. */
    let chosen: number | undefined;
    let difficulties: ReturnType<typeof addDifficulties> | undefined;

    const getDifficulty = () =>
        controls?.asks === 'level'
            ? startDifficulty(controls.difficulties, memory.difficulty)
            : undefined;

    const getChosen = () => {
        if (controls?.asks !== 'level') return controls;
        return chosen === undefined ? undefined : findLevel(controls.tiers, chosen);
    };
    const choose = (value: number | undefined) => {
        chosen = value;
        for (const step of steps)
            step.button.setAttribute('aria-checked', `${step.value === chosen}`);
        const now = getChosen();
        const difficulty = getDifficulty();
        difficulties?.mark(difficulty);
        note.textContent = now ? getNote(now, difficulty) : '';
        const its = now && 'worth' in now ? now.worth : undefined;
        worth.hidden = its === undefined;
        worth.textContent = its?.text ?? '';
        worth.dataset.is = its?.is ?? 'usual';
        does.textContent = now?.does ?? '';
        use.disabled = !now;
    };
    const chooseByHand = (value: number | undefined) => {
        if (value === undefined) return;
        choose(value);
        onChoose();
    };

    const chooseDifficulty = (value: string | undefined) => {
        if (value === undefined) return;
        memory.difficulty = value;
        chooseByHand(chosen);
    };

    return {
        /** Shows what it is by now. What was chosen stays so, as long as it is open. */
        show(now: MenuControls): void {
            controls = now;
            about.replaceChildren();
            steps = [];
            difficulties = undefined;
            if (now.asks === 'once') {
                create('title', about, now.title);
                choose(undefined);
                return;
            }
            if (now.difficulties.length > 0) {
                difficulties = addDifficulties(about, now.difficulties, chooseDifficulty);
                create('line', about).dataset.spot = 'rule';
            }
            now.tiers.forEach((tier, index) => {
                if (index > 0) create('line', about).dataset.spot = 'rule';
                steps.push(...addTier(about, tier, index + 1, chooseByHand));
            });
            choose(getChosen() ? chosen : now.start);
        },
        slide(by: number): void {
            if (controls?.asks !== 'level' || chosen === undefined) return;
            chooseByHand(slideLevel(controls.tiers, chosen, by));
        },
        /** Goes on to the next difficulty, or from the last to the first. */
        switchDifficulty(): void {
            if (controls?.asks === 'level')
                chooseDifficulty(getNextDifficulty(controls.difficulties, getDifficulty()));
        },
        /** Goes to the highest open level of a tier, if there is one. */
        goToTier(index: number): void {
            if (controls?.asks === 'level') chooseByHand(getHighestIn(controls.tiers, index));
        },
        /** What the button does now. */
        getAct(): MenuAct | undefined {
            const now = getChosen();
            const difficulty = getDifficulty();
            return (
                now && {
                    type: 'use',
                    chosen: { choice: now.value, ...(difficulty !== undefined && { difficulty }) },
                }
            );
        },
        remove: () => panel.remove(),
    };
}
