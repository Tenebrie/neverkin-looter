import type { SkillSlot, Vec2 } from '../sim/world.ts';
import type { SkillBinding } from './bindings.ts';
import { isPanelLike } from './elements.ts';
import {
    INTERACT,
    INVENTORY,
    ITEM_NAMES,
    MOVE_KEYS,
    RECALL,
    REPORT,
    SKILLS,
    SLOTS,
} from './bindings.ts';
import { createSkillPresses } from './skillPresses.ts';

const SKILL_KEYS: readonly SkillBinding[] = [...SLOTS, RECALL];

const codesOf = ({ code, otherCodes = [] }: SkillBinding) => [code, ...otherCodes];

/** Whether a key goes into a text box, such as the report's, rather than to the game. */
export const isTyping = ({ target }: Event): boolean =>
    target instanceof HTMLElement &&
    ((target instanceof HTMLInputElement && target.type !== 'range') ||
        target instanceof HTMLTextAreaElement ||
        target.isContentEditable);

/** The number of each mouse button, and its bit in `MouseEvent.buttons`. */
const BUTTON_BITS = [
    [0, 1],
    [1, 4],
    [2, 2],
] as const;

/** What of the player decides which of the keys counts, see `skillReadiness.ts`. */
export interface SkillRules {
    isReady: (slot: SkillSlot) => boolean;
    mustWait: (slot: SkillSlot) => boolean;
    /** Whether holding the key uses it again. */
    repeats: (slot: SkillSlot) => boolean;
}

export interface Input {
    /** The direction held right now. Opposite keys cancel out. */
    move(): Vec2;
    /** The mouse position in the window. */
    pointer(): Vec2;
    /** Moves it there, for a move that nothing else hears of, such as while the terminal is open. */
    movePointer: (to: Vec2) => void;
    /** Whether any of these keys or buttons is held down, by `Binding.code`. */
    isHeld(codes: readonly string[]): boolean;
    /**
     * The skill slot wanted this tick, if any. Of several, the one pressed last that is ready. So a
     * held attack goes on by itself after another skill, and a tap waits for the one that goes on, which
     * `mustWait` says. Call once per tick.
     */
    skill(by: SkillRules): SkillSlot | undefined;
    /** Whether the key of a slot is down. */
    isSlotHeld(slot: SkillSlot): boolean;
    /** Call when a slot's skill has started, so that one press never starts it twice. */
    used(slot: SkillSlot): void;
    /** The skill slots whose keys went down since the last call, whether they can be used or not. */
    presses(): SkillSlot[];
    /** Whether the key for using objects was just pressed. Call once per tick. */
    interact(): boolean;
    /** Whether the key for the inventory was just pressed. Call once per frame. */
    inventory(): boolean;
    /** Whether the key for the names of items was just pressed. Call once per frame. */
    /** Whether the key for the skills was just pressed. Call once per frame. */
    skills(): boolean;
    itemNames(): boolean;
    /** Whether the key for reporting a problem was just pressed. Call once per frame. */
    report(): boolean;
    /**
     * Drops anything remembered or held, for presses that were meant for a menu. Only keys that move go
     * on, so that players can run as soon as it closes.
     */
    forget(): void;
}

/**
 * `takesClick` is asked about every click on the world, and keeps those it says yes to from the skills.
 * `onSkill` hears of each skill's key as it goes down, while the pointer is still where it was meant.
 */
export function createInput({
    takesClick,
    onSkill,
}: {
    takesClick: () => boolean;
    onSkill: (slot: SkillSlot) => void;
}): Input {
    /** Keys and buttons, by `Binding.code`. */
    const held = new Set<string>();
    const pressed = new Set<string>();
    const skillPresses = createSkillPresses();
    let newPresses: SkillSlot[] = [];
    let pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    /**
     * Pointing at a panel, keys only move, so Shift-clicks and such use no skills. Asked anew each time,
     * as browsers don't tell when a panel opens or closes under a pointer that rests.
     */
    const isOverUi = () => isPanelLike(document.elementFromPoint(pointer.x, pointer.y));
    const isUi = (target: EventTarget | null) =>
        target instanceof Element && target.closest('[data-ui]') !== null;

    const isSlotHeld = (slot: SkillSlot) =>
        SKILL_KEYS.some(
            (binding) => binding.slot === slot && codesOf(binding).some((code) => held.has(code)),
        );

    const press = (code: string) => {
        held.add(code);
        pressed.add(code);
        const binding = SKILL_KEYS.find((other) => codesOf(other).includes(code));
        if (!binding || isOverUi()) return;
        newPresses.push(binding.slot);
        skillPresses.add(binding.slot);
        onSkill(binding.slot);
    };

    window.addEventListener('keydown', (event) => {
        // Leave shortcuts alone. macOS also never reports keyup for keys held with Cmd.
        if (event.metaKey || event.ctrlKey || event.repeat) return;
        // Reporting a problem types nothing, so it works from a text field as well.
        if (isTyping(event) && event.code !== REPORT.code) return;
        // Held in play, Alt would open the browser's menus, and with a letter do other things there.
        if (event.altKey) event.preventDefault();
        press(event.code);
    });
    window.addEventListener('keyup', (event) => {
        if (event.key === 'Alt' && !isTyping(event)) event.preventDefault();
        held.delete(event.code);
    });
    // The window misses keyup while unfocused, which would leave the player running.
    window.addEventListener('blur', () => held.clear());
    window.addEventListener('contextmenu', (event) => event.preventDefault());
    // Mouse events rather than pointer events, which tell only of the first button that goes down and
    // the last that comes up, so that a second one would be missed, or stay held forever.
    window.addEventListener('mousedown', (event) => {
        pointer = { x: event.clientX, y: event.clientY };
        // Panels and labels on top of the game handle their own clicks.
        const isTaken = event.button === 0 ? isUi(event.target) : isPanelLike(event.target);
        if (isTaken || (event.button === 0 && takesClick())) return;
        press(`Mouse${event.button}`);
    });
    window.addEventListener('mouseup', (event) => held.delete(`Mouse${event.button}`));
    // One let go where nothing heard of it, such as outside the window.
    window.addEventListener('mousemove', ({ buttons }) => {
        for (const [button, bit] of BUTTON_BITS)
            if ((buttons & bit) === 0) held.delete(`Mouse${button}`);
    });
    window.addEventListener('pointermove', (event) => {
        pointer = { x: event.clientX, y: event.clientY };
    });

    return {
        move() {
            const move = { x: 0, y: 0 };
            for (const [code, direction] of Object.entries(MOVE_KEYS)) {
                if (!held.has(code)) continue;
                move.x += direction.x;
                move.y += direction.y;
            }
            return move;
        },
        pointer: () => pointer,
        movePointer(to) {
            pointer = to;
        },
        isHeld: (codes) => codes.some((code) => held.has(code)),
        isSlotHeld,
        skill({ isReady, mustWait, repeats }) {
            const goesOn = (slot: SkillSlot) => isSlotHeld(slot) && repeats(slot);
            const wanted = skillPresses.take(isReady, goesOn, mustWait);
            return isOverUi() ? undefined : wanted;
        },
        used: (slot) => skillPresses.used(slot),
        presses() {
            const presses = newPresses;
            newPresses = [];
            return presses;
        },
        interact: () => pressed.delete(INTERACT.code),
        // Both are forgotten, so pressing both at once toggles only once.
        inventory: () => INVENTORY.filter(({ code }) => pressed.delete(code)).length > 0,
        skills: () => pressed.delete(SKILLS.code),
        itemNames: () => pressed.delete(ITEM_NAMES.code),
        report: () => pressed.delete(REPORT.code),
        forget() {
            for (const code of held) if (!(code in MOVE_KEYS)) held.delete(code);
            skillPresses.forget();
            newPresses = [];
            pressed.clear();
        },
    };
}
